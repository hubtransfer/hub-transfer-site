// O histórico de trocas de motorista (pedido do backend de 14/12): a formatação de cada linha.
import "./apoio/rede-fechada.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
const { linhaDaMudanca, mudancasValidas } = await import("../src/lib/historicoTrocas.ts");

const DIA = "14/12/2026";

test("«14:02 · Lauber → Daniel, por Roberta» (primeiros nomes)", () => {
  assert.equal(linhaDaMudanca({ dia: DIA, hora: "14:02", de: "Lauber Costa", para: "Daniel Silva", quem: "Roberta" }, DIA), "14:02 · Lauber → Daniel, por Roberta");
});

test("ninguém: «—» à esquerda, «ninguém» à direita", () => {
  assert.equal(linhaDaMudanca({ dia: DIA, hora: "09:10", de: "ninguém", para: "Daniel Silva", quem: "Junior" }, DIA), "09:10 · — → Daniel, por Junior");
  assert.equal(linhaDaMudanca({ dia: DIA, hora: "16:40", de: "Daniel Silva", para: "ninguém", quem: "Roberta" }, DIA), "16:40 · Daniel → ninguém, por Roberta");
});

test("outro dia que não o do cartão: a data antes da hora", () => {
  assert.equal(linhaDaMudanca({ dia: "13/12/2026", hora: "22:15", de: "Lauber Costa", para: "Daniel Silva", quem: "Roberta" }, DIA), "13/12 22:15 · Lauber → Daniel, por Roberta");
});

test("sem campo, campo estragado ou lista vazia → nada; no máximo 5", () => {
  assert.deepEqual(mudancasValidas(undefined), []);
  assert.deepEqual(mudancasValidas("x"), []);
  assert.deepEqual(mudancasValidas([null, 3, {}]), []);
  const seis = Array.from({ length: 6 }, (_, i) => ({ hora: `1${i}:00`, de: "A", para: "B" }));
  assert.equal(mudancasValidas(seis).length, 5);
  assert.equal(mudancasValidas(seis)[0].hora, "11:00", "fica com as 5 mais recentes");
});
