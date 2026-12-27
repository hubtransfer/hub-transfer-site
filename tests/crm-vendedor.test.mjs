// 26/12: as regras de «Em chamada com…», do limite do vendedor e do botão «Equipa». Correr: node --import ./tests/apoio/resolver-ts.mjs --test tests/crm-vendedor.test.mjs
import "./apoio/rede-fechada.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { avisoLimite, decidir, fraseLimite, iguais, limiteDe, marcaDe, vivas } from "../src/lib/crm/emChamada.ts";
import { equipaLimpa } from "../src/lib/reserva/equipa.ts";

test("na dúvida a chamada abre; só não abre com outra pessoa, sem permissão ou sem sessão", () => {
  assert.equal(decidir({ ok: true, reservado: true }), "abrir");
  assert.equal(decidir(null), "abrir-com-aviso");
  for (const motivo of ["ocupado", "erro", "rede", "tempo", "acao_desconhecida", "cliente_nao_encontrado", "coisa_nova"]) assert.equal(decidir({ ok: false, motivo }), "abrir-com-aviso", motivo);
  assert.equal(decidir({ ok: false, motivo: "em_chamada" }), "em-chamada");
  assert.equal(decidir({ ok: false, motivo: "cracha" }), "sessao");
  for (const motivo of ["fora_da_lista", "sem_permissao"]) assert.equal(decidir({ ok: false, motivo }), "recusado");
});
test("a marca conta o «restaS» desde o pedido e acaba sozinha", () => {
  const m = marcaDe({ com: "Vendedor 2", restaS: 60, message: "Em chamada com Vendedor 2" }, 1000, 2000);
  assert.deepEqual(m, { message: "Em chamada com Vendedor 2", fim: 61_000 });
  assert.equal(marcaDe({ restaS: 60 }, 1000, 61_000), null, "já acabou");
  for (const x of [null, undefined, {}, { restaS: 0 }]) assert.equal(marcaDe(x, 1000, 1000), null);
  const l = { A: m };
  assert.equal(vivas(l, 60_000), l, "nada mudou: a mesma lista");
  assert.deepEqual(vivas(l, 61_000), {});
  assert.ok(iguais(l, { A: { ...m, fim: m.fim + 900 } }));
  assert.ok(!iguais(l, {}) && !iguais(l, { B: m }));
});
test("o limite vem do servidor, sem contas no site", () => {
  const l = limiteDe({ limite: { dias: 3, desde: "2026-12-24" } });
  assert.equal(fraseLimite(l), "Clientes com viagem nos últimos 3 dias, a contar com hoje.");
  assert.equal(fraseLimite(limiteDe({ limite: { dias: 5, desde: "2026-12-22" } })), "Clientes com viagem nos últimos 5 dias, a contar com hoje.");
  assert.equal(avisoLimite(l), "Só pode ver as viagens desde 24/12.");
  for (const r of [null, {}, { limite: null }, { limite: { dias: 3 } }]) assert.equal(limiteDe(r), null);
});
test("a ponte da «Equipa» deixa passar soVer, estado e message", () => {
  assert.equal(equipaLimpa({ ok: true, equipa: "ligada", soVer: true }).soVer, true);
  assert.equal(equipaLimpa({ ok: true, equipa: "ligada" }).soVer, undefined);
  assert.deepEqual(equipaLimpa({ ok: false, estado: "so_ver", message: "Pode ver a equipa, mas não mudar." }), { ok: false, estado: "so_ver", message: "Pode ver a equipa, mas não mudar." });
});
