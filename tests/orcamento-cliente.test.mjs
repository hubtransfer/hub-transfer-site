// 15/12: «Fazer orçamento» a um cliente da fila — o que vem preenchido e o aviso do que ele já tem (src/lib/crm/orcamentoCliente.ts).
// Correr: node --import ./tests/apoio/resolver-ts.mjs --test tests/orcamento-cliente.test.mjs
import "./apoio/rede-fechada.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";

const O = await import("../src/lib/crm/orcamentoCliente.ts");
const base = { ref: "C-1", nome: "Ana", lingua: "PT", telefone: "351910000000" };

test("chegou e não tem a volta: De = onde o deixámos, Para = Aeroporto, as pessoas da chegada", () => {
  const c = { ...base, tipoViagem: "CHEGADA", chegada: { em: "2026-12-14 09:00", destino: " Hotel Avenida Palace, Lisboa ", pessoas: 3 } };
  assert.deepEqual(O.preenchidoDoCliente(c), { deTexto: "Hotel Avenida Palace, Lisboa", paraAeroporto: true, pessoas: 3 });
  assert.deepEqual(O.avisosJaTem(c), []);
});

test("sem os dados novos do backend: só o Para = Aeroporto e 1 pessoa", () => {
  assert.deepEqual(O.preenchidoDoCliente({ ...base, tipoViagem: "CHEGADA" }), { deTexto: "", paraAeroporto: true, pessoas: 1 });
  assert.deepEqual(O.preenchidoDoCliente({ ...base, regressoAeroporto: "por marcar" }), { deTexto: "", paraAeroporto: true, pessoas: 1 });
  assert.deepEqual(O.preenchidoDoCliente({ ...base, tipoViagem: "CHEGADA", chegada: { destino: "X", pessoas: "2" } }).pessoas, 2);
  assert.equal(O.preenchidoDoCliente({ ...base, tipoViagem: "CHEGADA", chegada: { destino: "X", pessoas: 0 } }).pessoas, 1);
});

test("já tem a volta (voltaEm ou reservadas): em branco e o aviso", () => {
  const c = { ...base, tipoViagem: "CHEGADA", chegada: { destino: "Hotel", pessoas: 2 }, voltaEm: "2026-12-18 10:00" };
  assert.equal(O.preenchidoDoCliente(c), null);
  assert.deepEqual(O.avisosJaTem(c), ["Já tem a volta: 18/12 às 10:00"]);
  const r = { ...base, tipoViagem: "CHEGADA", reservadas: [{ tipo: "TOUR", em: "2026-12-16 09:30" }, { tipo: "PARTIDA", em: "2026-12-18 10:00" }] };
  assert.equal(O.preenchidoDoCliente(r), null);
  assert.deepEqual(O.avisosJaTem(r), ["Já tem um passeio: 16/12 às 09:30", "Já tem a volta: 18/12 às 10:00"]);
  // um passeio marcado não é a volta: continua a sugerir a volta
  assert.ok(O.preenchidoDoCliente({ ...base, tipoViagem: "CHEGADA", reservadas: [{ tipo: "TOUR", em: "2026-12-16 09:30" }] }));
});

test("partiu, passeio ou sem viagem: não sugere a volta", () => {
  assert.equal(O.preenchidoDoCliente({ ...base, tipoViagem: "PARTIDA", chegada: { destino: "Hotel", pessoas: 2 } }), null);
  assert.equal(O.preenchidoDoCliente({ ...base, tipoViagem: "TOUR" }), null);
  assert.equal(O.preenchidoDoCliente({ ...base }), null);
  assert.equal(O.diaAsHora("2026-12-18"), "18/12");
});
