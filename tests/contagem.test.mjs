// A regra única de contagem (src/lib/contagem.ts). Viagens inventadas.
// Correr: node --import ./tests/apoio/resolver-ts.mjs --test tests/contagem.test.mjs
import "./apoio/rede-fechada.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { contarViagens, estadoDaViagem, semRepetidas, partesPorEstado, quando, nViagens, SEM_MOTORISTA } from "../src/lib/contagem.ts";

const v = (id, x = {}) => ({ id, rowIndex: id, driver: "Ana Inventada", status: "SOLICITADO", statusMotorista: "", concluida: false, ...x });
const soma = (o) => Object.values(o).reduce((a, b) => a + b, 0);
const bate = (c) => { assert.equal(soma(c.porEstado), c.total); assert.equal(c.porMotorista.reduce((a, m) => a + m.n, 0), c.total); };

test("o caso de hoje: 9 linhas, 2 canceladas sem motorista → 7 viagens e 2 canceladas à parte", () => {
  const c = contarViagens([
    v("1", { status: "CONCLUIDA", concluida: true, statusMotorista: "FINALIZADO" }), v("2", { status: "CANCELADO", driver: "" }), v("3", { status: "Cancelado", driver: "" }),
    v("4", { driver: "Rui Fictício" }), v("5"), v("6"), v("7"), v("8"), v("9"),
  ]);
  assert.equal(c.total, 7); assert.equal(c.canceladas, 2);
  assert.deepEqual(c.porEstado, { por_fazer: 6, em_curso: 0, concluida: 1, noshow: 0 });
  assert.deepEqual(c.porMotorista.map((m) => [m.nome, m.n]), [["Ana Inventada", 6], ["Rui Fictício", 1]]);
  bate(c);
});

test("cada viagem tem um só estado", () => {
  assert.equal(estadoDaViagem(v("1")), "por_fazer");
  assert.equal(estadoDaViagem(v("1", { statusMotorista: "AGUARDANDO" })), "por_fazer");
  for (const s of ["A_CAMINHO", "NO_LOCAL", "EM_VIAGEM"]) assert.equal(estadoDaViagem(v("1", { statusMotorista: s })), "em_curso");
  assert.equal(estadoDaViagem(v("1", { status: "CONCLUIDA" })), "concluida");
  assert.equal(estadoDaViagem(v("1", { concluida: true, statusMotorista: "NO_SHOW" })), "noshow");
  assert.equal(estadoDaViagem(v("1", { status: "Cancelado", statusMotorista: "NO_SHOW" })), "noshow", "as duas marcas: é no-show, dentro do total");
  assert.equal(estadoDaViagem(v("1", { status: "Cancelado", statusMotorista: "A_CAMINHO" })), "cancelada");
});

test("as partes somam sempre o total, com qualquer mistura de estados e motoristas", () => {
  const E = ["", "AGUARDANDO", "A_CAMINHO", "NO_LOCAL", "EM_VIAGEM", "FINALIZADO", "NO_SHOW", "lixo"], S = ["SOLICITADO", "CONCLUIDA", "Cancelado", "", "NO-SHOW", "FINALIZOU"], M = ["Ana Inventada", "ANA  inventáda", "", "  ", "Rui Fictício"];
  const l = []; let n = 0;
  for (const statusMotorista of E) for (const status of S) for (const driver of M) l.push(v(String(++n % 200), { statusMotorista, status, driver }));
  const c = contarViagens(l);
  bate(c);
  assert.equal(c.total + c.canceladas, new Set(l.map((x) => x.id)).size);
  assert.equal(c.porMotorista.length, 3, "o mesmo nome com acentos ou maiúsculas é a mesma pessoa");
  assert.equal(c.porMotorista.at(-1).chave, SEM_MOTORISTA);
});

test("a mesma viagem duas vezes conta uma; vale a que não está cancelada; sem ID vale a linha", () => {
  assert.equal(contarViagens([v("1"), v("1")]).total, 1);
  const c = contarViagens([v("1", { status: "Cancelado" }), v("1", { rowIndex: "8" })]);
  assert.deepEqual([c.total, c.canceladas], [1, 0]);
  assert.equal(contarViagens([v("", { rowIndex: "5" }), v("", { rowIndex: "6" }), v("", { rowIndex: "6" })]).total, 2);
  const l = [v("1"), v("2")];
  assert.equal(semRepetidas(l), l);
});

test("as frases", () => {
  const c = contarViagens([v("1"), v("2"), v("3", { concluida: true }), v("4", { concluida: true }), v("5", { status: "Cancelado" })]);
  assert.equal(partesPorEstado(c), "2 por fazer · 2 concluídas");
  assert.equal(nViagens(1), "1 viagem");
  assert.deepEqual(["23/12/2026", "", "24/12/2026", "22/12/2026", "02/01/2027"].map((d) => quando(d, "23/12/2026")), ["hoje", "hoje", "amanhã", "ontem", "em 02/01"]);
});
