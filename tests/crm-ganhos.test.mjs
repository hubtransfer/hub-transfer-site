// 22/12: os textos do quadro dos ganhos e as recusas do HUB-Central no painel e no portal (funções puras).
// Correr: node --import ./tests/apoio/resolver-ts.mjs --test tests/crm-ganhos.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { euros, ganhoHoje, ganhoMes, textoMotivoMeta, textoPasseios, textoPorDefinir, textoPremioHoje } from "../src/lib/crm/ganhos.ts";
import { SemAcessoErro, conferirLista, semAcesso } from "../src/lib/sessaoPainel.ts";
import { SessaoRecusadaErro } from "../src/lib/motoristaSessao.ts";

const M = (o) => ({ meta: 10, feitas: 0, faltam: 10, premio: 10, ganho: 0, ...o });
const P = (hoje, mes = {}, porDefinir = []) => ({ nome: "Ana", hoje: { ganho: 0, comissoes: 0, premio: 0, vendas: 0, meta: M(), lista: [], ...hoje }, mes: { ganho: 0, vendas: 0, meta: M(), ...mes }, porDefinir });

test("os valores: null é «por definir», nunca 0 €", () => {
  assert.deepEqual([10, 12.5, 0, null, undefined].map(euros), ["10\u00a0€", "12,50\u00a0€", "0\u00a0€", "por definir", "por definir"]);
  assert.equal(ganhoHoje(P({})), "0\u00a0€", "sem vendas é mesmo 0\u00a0€");
  assert.equal(ganhoHoje(P({ lista: [{ comissao: null }] })), "por definir");
  assert.equal(ganhoHoje(P({ ganho: 2, lista: [{ comissao: null }, { comissao: 2 }] })), "2\u00a0€");
  assert.equal(ganhoMes(P({}, { vendas: 2 }, [{ nome: "Jantar só ida", vendas: 2 }])), "por definir");
  assert.equal(ganhoMes(P({}, { vendas: 3, ganho: 2 }, [{ nome: "Jantar só ida", vendas: 2 }])), "2\u00a0€");
});
test("o prémio do dia e a meta dos passeios, com os números da resposta", () => {
  assert.equal(textoPremioHoje(M({ faltam: 3 })), "Faltam 3 trajetos para o prémio de 10\u00a0€");
  assert.equal(textoPremioHoje(M({ faltam: 1, premio: 15 })), "Falta 1 trajeto para o prémio de 15\u00a0€");
  assert.equal(textoPremioHoje(M({ faltam: 0, ganho: 10 })), "Prémio de hoje ganho: +10\u00a0€");
  assert.equal(textoPremioHoje(M({ meta: null, faltam: null })), "Prémio do dia por definir");
  assert.equal(textoPremioHoje(M({ faltam: 2, premio: null })), "Faltam 2 trajetos para o prémio (valor por definir)");
  assert.equal(textoPasseios(M({ feitas: 1, premio: 75 })), "Passeios: 1 de 10 (+75\u00a0€)");
  assert.equal(textoPasseios(M({ feitas: 10, premio: 75, ganho: 75 })), "Passeios: 10. Prémio do mês ganho: +75\u00a0€");
});
test("porque é que uma venda não conta, e o que está por definir", () => {
  const v = (motivoMeta, contaMeta = false) => textoMotivoMeta({ contaMeta, motivoMeta });
  assert.deepEqual([v("", true), v("desconto"), v("outro_tipo"), v("por_definir"), v("sem_tabela")], ["", "Com desconto: não conta para o prémio", "Não conta para o prémio do dia", "Comissão por definir", "Preço fora da tabela: não conta para o prémio"]);
  const c = (conta) => textoMotivoMeta({ contaMeta: true, motivoMeta: "", conta });
  assert.deepEqual([c(1), c(2), c(undefined)], ["Conta 1", "Conta 2", ""]);
  assert.equal(textoMotivoMeta({ contaMeta: false, motivoMeta: "desconto", conta: 0 }), "Com desconto: não conta para o prémio");
  assert.equal(textoPorDefinir([{ nome: "Jantar só ida", vendas: 2 }]), "Por definir: Jantar só ida (2)");
  assert.equal(textoPorDefinir([]), "");
});
test("uma recusa nunca passa por lista vazia", () => {
  const alvo = new EventTarget(); let avisos = 0;
  alvo.addEventListener("hub:sessao-recusada", () => avisos++);
  assert.throws(() => conferirLista({ ok: false, success: false, motivo: "sessao" }, alvo), SessaoRecusadaErro);
  assert.equal(avisos, 1);
  for (const motivo of ["outro_papel", "outro_motorista"]) assert.throws(() => conferirLista({ ok: false, success: false, motivo }, alvo), SemAcessoErro);
  assert.equal(avisos, 1, "«sem acesso» não tira ninguém da sessão");
  for (const bom of [[], { viagens: [] }, { success: true, data: [] }, null]) { conferirLista(bom, alvo); assert.equal(semAcesso(bom), false); }
});
