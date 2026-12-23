// 22/12: a etiqueta «Cadeirinha» (src/lib/cadeirinha.ts). Dados inventados.
// Correr: node --import ./tests/apoio/resolver-ts.mjs --test tests/cadeirinha.test.mjs
import "./apoio/rede-fechada.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
const { etiquetaCadeirinha: e } = await import("../src/lib/cadeirinha.ts");
const t = (c) => e(c)?.texto ?? null;

test("sem pedido (ou backend antigo): nada", () => {
  for (const c of [undefined, null, "", false]) assert.equal(e(c), null);
});
test("com quantidade e tipo, só o que existe", () => {
  assert.equal(t({ estado: "SIM" }), "Cadeirinha");
  assert.equal(t({ estado: "SIM", quantidade: 2 }), "Cadeirinha: 2");
  assert.equal(t({ estado: "SIM", quantidade: 1, itens: [{ tipo: "BEBE", quantidade: 1 }] }), "Cadeirinha: 1 de bebé");
  assert.equal(t({ estado: "SIM", quantidade: 3, itens: [{ tipo: "CRIANCA", quantidade: 2 }, { tipo: "ELEVATORIO", quantidade: 1 }] }), "Cadeirinha: 2 de criança + 1 banco elevatório");
  assert.equal(t({ estado: "SIM", quantidade: null, itens: [] }), "Cadeirinha");
});
test("na dúvida: «Confirmar cadeirinha», nunca um número inventado", () => {
  for (const c of [{ estado: "CONFIRMAR" }, { estado: "CONFIRMAR", quantidade: 2 }, { estado: "talvez" }, {}, true, "Com Criança", [1], { estado: "SIM", quantidade: 0 }, { estado: "SIM", quantidade: "2" },
    { estado: "SIM", quantidade: 1, itens: [{ tipo: "BEBE", quantidade: 2 }] }, { estado: "SIM", itens: [{ tipo: "OUTRO", quantidade: 1 }] }, { estado: "SIM", itens: [{ tipo: "toString", quantidade: 1 }] }])
    assert.deepEqual(e(c), { texto: "Confirmar cadeirinha", confirmar: true }, JSON.stringify(c));
});
