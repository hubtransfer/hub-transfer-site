// 23/12: no CRM nunca se lê um código do sistema em bruto. Os códigos (chaves) não mudam; só o texto do ecrã.
import "./apoio/rede-fechada.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { ETIQUETAS, etiquetaUI, eventoSimples, textoResultado, semCodigos } from "../src/lib/crm/crm.ts";

const ev = (tipo, produto = "", resultado = "") => ({ quando: "", viagem: "", tipo, produto, resultado, quem: "", resumo: "" });

test("as etiquetas: o código fica igual, o texto lê-se bem", () => {
  assert.deepEqual(Object.keys(ETIQUETAS), ["LIGAR_AGORA", "QUENTE", "RECUPERAR", "AVALIAR_CHAMADA", "MORNO"]);
  assert.deepEqual(Object.keys(ETIQUETAS).map((e) => etiquetaUI(e).texto), ["Ligar agora", "Quente", "Recuperar", "Avaliar chamada", "Morno"]);
  assert.equal(etiquetaUI("").texto, "Sem temperatura");
});

test("o histórico: os registos do backend em português simples", () => {
  assert.equal(eventoSimples(ev("OFERTA", "MESA_IDA_VOLTA")), "Recebeu uma oferta · Jantar ida e volta");
  assert.equal(eventoSimples(ev("RESPOSTA_OFERTA", "TOUR_SINTRA", "interesse → LIGAR_AGORA")), "Respondeu a uma oferta · Tour sintra · interesse → Ligar agora");
  assert.equal(eventoSimples(ev("CHAMADA", "", "NAO_ATENDEU")), "Chamada da assistente · Não atendeu");
  for (const t of ["LIGAR_AGORA", "ORIGEM", "TAREFA", "VOO_PEDIDO", "VOO_RECEBIDO", "CODIGO_NOVO_1"]) assert.doesNotMatch(eventoSimples(ev(t)), /_|[A-Z]{3}/, t);
  assert.equal(textoResultado("CODIGO_NOVO"), "Codigo novo");
  assert.equal(semCodigos("TP1234 confirmado"), "TP1234 confirmado");
});
