// 22/12: os textos do quadro dos ganhos e as recusas do HUB-Central no painel e no portal (funções puras).
// Correr: node --import ./tests/apoio/resolver-ts.mjs --test tests/crm-ganhos.test.mjs
import "./apoio/rede-fechada.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { euros, ganhoHoje, ganhoMes, textoMotivoMeta, textoPasseios, textoPorDefinir, bolinhas, fraseCurta, fraseMeta, opcoesDaChamada, passeiosHoje, textoEstrela } from "../src/lib/crm/ganhos.ts";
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
test("a frase da meta, com os números da resposta", () => {
  const f = (faltam, o) => fraseMeta(M({ faltam, feitas: 10 - faltam, ...o }));
  assert.deepEqual([f(10), f(3), f(2), f(1), f(0, { ganho: 10 }), f(0, { feitas: 12, ganho: 10 })],
    ["Faltam 10 trajetos para ganhar +10\u00a0€", "Faltam 3 trajetos para ganhar +10\u00a0€", "Um jantar com ida e volta e ganha +10\u00a0€", "Só mais 1 trajeto e ganha +10\u00a0€", "Meta batida! Prémio de 10\u00a0€ ganho", "Meta batida! Prémio de 10\u00a0€ ganho"]);
  assert.equal(f(4, { premio: 15 }), "Faltam 4 trajetos para ganhar +15\u00a0€");
  assert.equal(fraseMeta(M({ meta: null, faltam: null })), "Prémio do dia por definir");
  assert.equal(f(2, { premio: null }), "Faltam 2 trajetos para o prémio (valor por definir)");
  assert.deepEqual([fraseCurta(M({ faltam: 3 })), fraseCurta(M({ faltam: 1 })), fraseCurta(M({ faltam: 0, ganho: 10 }))], ["faltam 3", "falta 1", "meta batida"]);
  assert.equal(textoPasseios(M({ feitas: 4, premio: 75 })), "Passeios: 4 de 10 (+75\u00a0€)");
  assert.equal(textoPasseios(M({ feitas: 10, premio: 75, ganho: 75 })), "Passeios: 10. Prémio do mês ganho: +75\u00a0€");
});
test("as bolinhas: uma por trajeto da meta, qualquer que ela seja", () => {
  assert.deepEqual([0, 7, 8, 9, 10, 12].map((feitas) => bolinhas(M({ feitas })).pintadas), [0, 7, 8, 9, 10, 10]);
  assert.deepEqual([M({ meta: 6, feitas: 2 }), M({ meta: null, faltam: null }), M({ meta: 500 })].map((m) => bolinhas(m).total), [6, 0, 0]);
});
test("24/12: a estrela conta só os passeios de hoje, e o texto", () => {
  const n = (...tipos) => passeiosHoje(P({ lista: tipos.map((tipo) => ({ tipo, comissao: null })) }));
  assert.deepEqual([n(), n("transfer", "jantar", "outro"), n("passeio"), n("transfer", "passeio", "passeio")], [0, 0, 1, 2]);
  assert.deepEqual([0, 1, 2].map(textoEstrela), ["Passeio de hoje", "1 passeio vendido hoje", "2 passeios vendidos hoje"]);
});
test("o que pode ganhar com a chamada: valores só do HUB-Central, e sem volta a quem já a tem", () => {
  const S = [{ servico: "TRANSFER", comissao: 2, conta: 1 }, { servico: "MESA_IDA_VOLTA", comissao: 4, conta: 2 }, ...[[1, null], [2, 10], [4, 35]].map(([pessoas, comissao]) => ({ servico: "PASSEIO", pessoas, comissao, conta: 0 }))];
  const c = { tipoViagem: "CHEGADA" }, ver = (x, s) => opcoesDaChamada(x, s).map((o) => [o.servico, o.comissao, o.conta]);
  assert.deepEqual(ver(c, S), [["TRANSFER", "2\u00a0€", "Conta 1 trajeto"], ["MESA_IDA_VOLTA", "4\u00a0€", "Conta 2 trajetos"], ["PASSEIO", "10 a 35\u00a0€", "Conta para os passeios do mês"]]);
  assert.deepEqual(ver(c), [["TRANSFER", "", ""], ["MESA_IDA_VOLTA", "", ""], ["PASSEIO", "", ""]], "sem o campo, nenhum valor inventado");
  assert.equal(ver(c, [{ servico: "TRANSFER", comissao: null, conta: 1 }])[0][1], "por definir");
  for (const x of [{ ...c, voltaEm: "2026-12-30 10:00" }, { ...c, reservadas: [{ tipo: "PARTIDA", em: "2026-12-30 10:00" }] }, { tipoViagem: "PARTIDA" }]) assert.deepEqual(ver(x, S).map((o) => o[0]), ["MESA_IDA_VOLTA", "PASSEIO"]);
  assert.equal(ver({ ...c, reservadas: [{ tipo: "TOUR", em: "2026-12-30 10:00" }] }, S).length, 3);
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
