// 08/12: «Gerar link» nunca mostra «ocupado» — o ecrã mostra «A preparar o link…» e tenta sozinho.
// Correr: node --test tests/crm-link-preparar.test.mjs
import "./apoio/rede-fechada.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { CrmErro, textoErro } from "../src/lib/crm/crm.ts";
import { LINK_TENTATIVAS, VENDA_POLL_MS, linkAPreparar } from "../src/lib/crm/venda.ts";

test("a_preparar, ocupado e tempo: o ecrã espera e tenta outra vez (sem erro)", () => {
  for (const m of ["a_preparar", "ocupado", "tempo"]) assert.equal(linkAPreparar(new CrmErro(m, "", { ok: false, motivo: m })), true, m);
});

test("os outros erros aparecem como sempre (a Stripe, a venda paga, sem chave…)", () => {
  for (const m of ["stripe", "ja_paga", "sem_chave", "nao_aprovada", "rede"]) assert.equal(linkAPreparar(new CrmErro(m, "", { ok: false, motivo: m })), false, m);
  assert.equal(linkAPreparar(new Error("x")), false);
  assert.equal(linkAPreparar(null), false);
});

test("tenta durante 3 minutos, de 5 em 5 s", () => {
  assert.equal(LINK_TENTATIVAS * VENDA_POLL_MS, 180_000);
});

test("o texto do servidor «a_preparar» nunca diz «ocupado»", () => {
  assert.equal(textoErro({ ok: false, motivo: "a_preparar" }), "A preparar o link…");
});
