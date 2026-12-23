// 08/12: o link do preço da Roberta (o chat) pré-preenche a gaveta com &d=<destino> &n=<pessoas>, validados.
// Correr: node --test tests/reserva-chat.test.mjs
import "./apoio/rede-fechada.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { DESTINOS_CHAT, prefillChat } from "../src/lib/reserva/contrato.ts";

test("destino conhecido e pessoas 1–16 passam", () => {
  assert.deepEqual(prefillChat("sintra", "3"), { d: "sintra", n: 3 });
  assert.deepEqual(prefillChat("caparica", "16"), { d: "caparica", n: 16 });
});

test("o resto é ignorado (nada inventado no formulário)", () => {
  assert.deepEqual(prefillChat("madrid", "3"), { d: "", n: 3 });
  assert.deepEqual(prefillChat("sintra", "0"), { d: "sintra", n: 0 });
  assert.deepEqual(prefillChat("sintra", "17"), { d: "sintra", n: 0 });
  assert.deepEqual(prefillChat("sintra", "3a"), { d: "sintra", n: 0 });
  assert.deepEqual(prefillChat("toString", ""), { d: "", n: 0 });
  assert.deepEqual(prefillChat("", ""), { d: "", n: 0 });
});

test("os códigos são os do backend (HUB_HIB_AUTO.DESTINOS)", () => {
  assert.deepEqual(Object.keys(DESTINOS_CHAT).sort(), ["caparica", "cascais", "estoril", "evora", "faro", "fatima", "lisboa", "obidos", "porto", "setubal", "sintra"]);
  for (const k of Object.keys(DESTINOS_CHAT)) assert.match(DESTINOS_CHAT[k].v, /, Portugal$/);
});
