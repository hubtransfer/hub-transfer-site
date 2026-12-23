// Testes das viagens da Talixo (src/lib/talixo.ts) e dos totais por categoria (src/lib/rotuloViagem.ts). Dados inventados.
// Correr: node --test tests/talixo.test.mjs
import "./apoio/rede-fechada.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { ehViagemTalixo, chaveParagem, paragemJaVista, marcarParagemVista } from "../src/lib/talixo.ts";
import { contarCategorias } from "../src/lib/rotuloViagem.ts";

test("a marca própria do backend manda sempre", () => {
  assert.equal(ehViagemTalixo({ appTalixo: true }), true);
  assert.equal(ehViagemTalixo({ appTalixo: false, sourceLabel: "TLX", horaFixa: true }), false);
  assert.equal(ehViagemTalixo({ appTalixo: true, sourceLabel: "HEY" }), true);
});

test("gestor: pelo código, sigla ou nome da operadora", () => {
  assert.equal(ehViagemTalixo({ platformCode: "TALIXO" }), true);
  assert.equal(ehViagemTalixo({ sourceLabel: "TLX" }), true);
  assert.equal(ehViagemTalixo({ platform: "Talixo" }), true);
  assert.equal(ehViagemTalixo({ sourceLabel: "HEY", platform: "Heycars" }), false);
  assert.equal(ehViagemTalixo({ sourceLabel: "WT" }), false);
  // com operadora conhecida, o horaFixa não conta
  assert.equal(ehViagemTalixo({ sourceLabel: "HEY", horaFixa: true }), false);
});

test("motorista com o backend antigo: horaFixa", () => {
  assert.equal(ehViagemTalixo({ horaFixa: true }), true);
  assert.equal(ehViagemTalixo({ horaFixa: false }), false);
  assert.equal(ehViagemTalixo({}), false);
});

test("totais por categoria: Sedan, MPV e o resto à parte", () => {
  const t = contarCategorias([
    { categoriaNome: "Sedan" }, { categoriaNome: "sedan" }, { categoriaNome: "MPV" },
    { categoriaNome: "Business" }, { categoriaNome: "" }, {}, { categoriaNome: "Talixo" },
  ]);
  assert.deepEqual(t, { Sedan: 2, MPV: 1, Business: 1, Luxo: 0, semCategoria: 3 });
  assert.deepEqual(contarCategorias([]), { Sedan: 0, MPV: 0, Business: 0, Luxo: 0, semCategoria: 0 });
});

function guardarFalso() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), m };
}

test("ecrã de paragem: uma vez por viagem (id + dia)", () => {
  const g = guardarFalso();
  const a = chaveParagem({ id: "801", date: "14/12/2026" });
  const b = chaveParagem({ id: "801", date: "15/12/2026" });
  assert.notEqual(a, b);
  assert.equal(paragemJaVista(a, g), false);
  marcarParagemVista(a, g);
  assert.equal(paragemJaVista(a, g), true);
  assert.equal(paragemJaVista(b, g), false);
  marcarParagemVista(a, g); // repetir não duplica
  assert.equal(JSON.parse(g.m.get("hub_talixo_paragem_vista")).length, 1);
});

test("ecrã de paragem: sem armazenamento ou armazenamento estragado → volta a aparecer, sem erro", () => {
  assert.equal(paragemJaVista("x|d", null), false);
  marcarParagemVista("x|d", null);
  const estragado = { getItem: () => "{lixo", setItem: () => { throw new Error("cheio"); } };
  assert.equal(paragemJaVista("x|d", estragado), false);
  assert.doesNotThrow(() => marcarParagemVista("x|d", estragado));
});

test("ecrã de paragem: guarda no máximo 300 viagens (as mais recentes)", () => {
  const g = guardarFalso();
  for (let i = 0; i < 310; i++) marcarParagemVista(`v${i}|d`, g);
  assert.equal(paragemJaVista("v0|d", g), false);
  assert.equal(paragemJaVista("v309|d", g), true);
  assert.equal(JSON.parse(g.m.get("hub_talixo_paragem_vista")).length, 300);
});
