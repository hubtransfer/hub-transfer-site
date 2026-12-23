// Testes da hora que vale e da ordem das listas (src/lib/ordemDoDia.ts). Dados inventados.
// Correr: node --test tests/ordem-do-dia.test.mjs
import "./apoio/rede-fechada.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { horaDoCartao, horaMudou, chaveDeOrdem, ordenarPelaHora, limparHora } from "../src/lib/ordemDoDia.ts";

const chegada = (o) => ({ flight: "TP1234", pickupTime: "10:00", ...o });

test("chegada com voo: a ETA manda e a programada é a original", () => {
  const h = horaDoCartao(chegada({ arrOriginal: "09:45", etaChegada: "11:20" }), "CHEGADA", false);
  assert.deepEqual(h, { atual: "11:20", original: "09:45" });
  assert.equal(horaMudou(h.original, h.atual), true);
});

test("chegada aterrada: a hora real manda", () => {
  const h = horaDoCartao(chegada({ arrOriginal: "09:45", etaChegada: "11:20", arrTime: "11:12", statusVoo: "ATERRISADO" }), "CHEGADA", false);
  assert.equal(h.atual, "11:12");
});

test("chegada sem ETA: a programada; sem nada do voo: a recolha", () => {
  assert.equal(horaDoCartao(chegada({ arrOriginal: "09:45" }), "CHEGADA", false).atual, "09:45");
  assert.equal(horaDoCartao(chegada({}), "CHEGADA", false).atual, "10:00");
});

test("hora fixa (Talixo): a recolha crua manda, mesmo com voo atrasado; a K é a original", () => {
  const h = horaDoCartao(chegada({ pickupTime: "11:35", pickupOriginal: "10:00", etaChegada: "11:20", arrOriginal: "09:45" }), "CHEGADA", true);
  assert.deepEqual(h, { atual: "11:35", original: "10:00" });
  assert.equal(horaMudou(h.original, h.atual), true);
});

test("recolha e transfer sem voo: a recolha; sem original não há «mudou»", () => {
  const h = horaDoCartao({ pickupTime: "8h05" }, "RECOLHA", false);
  assert.deepEqual(h, { atual: "08:05", original: "" });
  assert.equal(horaMudou(h.original, h.atual), false);
  assert.equal(horaDoCartao({ pickupTime: "14:00", flight: "TP1", etaChegada: "15:00" }, "TRANSFER", false).atual, "14:00");
});

test("horas iguais ou inválidas nunca dão «mudou»", () => {
  assert.equal(horaMudou("09:45", "09:45"), false);
  assert.equal(horaMudou("", "09:45"), false);
  assert.equal(horaMudou("09:45", "—"), false);
  assert.equal(limparHora("0930"), "09:30");
});

test("a viagem cujo voo atrasou muda de lugar na lista", () => {
  const lista = [
    { id: "A", ...chegada({ pickupTime: "10:00", arrOriginal: "09:45", etaChegada: "12:10" }) },
    { id: "B", pickupTime: "11:00" },
    { id: "C", pickupTime: "12:00" },
    { id: "D", pickupTime: "09:30" },
  ];
  const tipo = (v) => (v.flight ? "CHEGADA" : "RECOLHA");
  const ordem = ordenarPelaHora(lista, tipo, () => false).map((v) => v.id);
  assert.deepEqual(ordem, ["D", "B", "C", "A"]);
  // a lista original não é mexida
  assert.deepEqual(lista.map((v) => v.id), ["A", "B", "C", "D"]);
});

test("Talixo fica na hora da Talixo, não na do voo", () => {
  const lista = [
    { id: "T", ...chegada({ pickupTime: "10:00", etaChegada: "12:10" }) },
    { id: "B", pickupTime: "11:00" },
  ];
  const ordem = ordenarPelaHora(lista, (v) => (v.flight ? "CHEGADA" : "RECOLHA"), (v) => v.id === "T").map((v) => v.id);
  assert.deepEqual(ordem, ["T", "B"]);
});

test("meia-noite: um voo das 23:50 que passa para as 00:40 fica no fim", () => {
  assert.equal(chaveDeOrdem("00:40", "23:55"), 40 + 1440);
  assert.equal(chaveDeOrdem("23:50", "00:10"), 23 * 60 + 50 - 1440);
  const lista = [
    { id: "late", ...chegada({ pickupTime: "23:55", arrOriginal: "23:50", etaChegada: "00:40" }) },
    { id: "x", pickupTime: "23:58" },
  ];
  assert.deepEqual(ordenarPelaHora(lista, (v) => (v.flight ? "CHEGADA" : "RECOLHA"), () => false).map((v) => v.id), ["x", "late"]);
});

test("empates: pela recolha e depois pelo id (estável); sem hora vai para o fim", () => {
  const lista = [
    { id: "2", pickupTime: "10:00" },
    { id: "semhora", pickupTime: "" },
    { id: "1", pickupTime: "10:00" },
  ];
  assert.deepEqual(ordenarPelaHora(lista, () => "RECOLHA", () => false).map((v) => v.id), ["1", "2", "semhora"]);
});
