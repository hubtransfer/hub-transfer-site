// Testes das viagens da Talixo (src/lib/talixo.ts) e dos totais por categoria (src/lib/rotuloViagem.ts). Dados inventados.
// Correr: node --test tests/talixo.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { ehViagemTalixo } from "../src/lib/talixo.ts";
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
