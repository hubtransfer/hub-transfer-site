// 26/12: as regras puras do «Fechar a venda»: vender só com a criação de viagens ligada, as malas da última viagem e a morada do cliente.
import "./apoio/rede-fechada.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { mesmoLugar, podeVender } from "../src/lib/crm/venda.ts";
import { malasDaUltima } from "../src/lib/crm/orcamentoCliente.ts";
import { comPreparacao } from "../src/lib/crm/rapidez.ts";

test("só se vende quando o servidor diz que cria as viagens; na dúvida, não", () => {
  assert.equal(podeVender({ ensaio: false, modos: { VIAGEM: "age" } }), "pode");
  for (const v of ["regista", "nada", "outra"]) assert.equal(podeVender({ ensaio: false, modos: { VIAGEM: v } }), "nao", v);
  for (const r of [null, undefined, {}, { ensaio: false }, { ensaio: false, modos: null }, { ensaio: false, modos: {} }, { ensaio: true, modos: null }, { modos: { VIAGEM: "age" } }]) assert.equal(podeVender(r), "nao-sei", JSON.stringify(r));
  for (const v of ["age", "regista", "nada"]) assert.equal(podeVender({ ensaio: true, modos: { VIAGEM: v } }), "ensaio", "em ensaio treina-se sempre");
});

test("as malas da última viagem: só um número certo do servidor; nunca se inventa", () => {
  for (const [x, n] of [[3, 3], ["2", 2], [0, 0], ["0", 0], [20, 20]]) assert.equal(malasDaUltima({ malasUltima: x }), n);
  for (const x of [undefined, null, "", "2 (até 6)", "duas", -1, 2.5, 21, 100]) assert.equal(malasDaUltima({ malasUltima: x }), undefined, String(x));
});

test("a mesma morada: o texto e o lugar do Google", () => {
  const g = { texto: "Hotel Inventado", placeId: "p1", lat: 1, lng: 2 };
  assert.ok(mesmoLugar(g, { ...g }));
  assert.ok(!mesmoLugar(g, { texto: "Hotel Inventado" }), "escrita à mão perdeu a zona");
  assert.ok(!mesmoLugar(g, null));
});

test("«semMemoria» não usa o que está em memória, não vai no pedido e passa a ser o guardado", async () => {
  const idos = [];
  const { pedir } = comPreparacao(async (c) => (idos.push(c), { ok: true, n: idos.length }));
  const c = { action: "crmVendaServicos", ref: "C-1", telefone: "+351" };
  assert.equal((await pedir(c)).n, 1);
  assert.equal((await pedir(c)).n, 1);
  assert.equal((await pedir({ ...c, semMemoria: true })).n, 2);
  assert.equal((await pedir(c)).n, 2);
  assert.deepEqual(idos, [c, c]);
  await pedir({ action: "crmFila", fresco: 1 });
  assert.deepEqual(idos[2], { action: "crmFila", fresco: 1 }, "o «fresco» da fila vai ao servidor");
});
