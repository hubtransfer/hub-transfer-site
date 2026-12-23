// 08/12: o cartão do CRM de quem veio do chat (pediu o preço / fez a /reserva pelo link da Roberta): o guião da venda e a abertura
// na língua do cliente. Dados inventados. Correr: node --test tests/crm-reserva-chat.test.mjs
import "./apoio/rede-fechada.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { aberturaReservaChat, ehReservaChat, guiaoReservaChat } from "../src/lib/crm/crm.ts";

const base = { ref: "C-0001", nome: "Ana Exemplo", lingua: "PT", telefone: "", viagens: 0, ultimaViagem: "", canal: "", etiqueta: "LIGAR_AGORA", nota: null, notaEm: "",
  motivo: "", produtos: [], ultimasOfertas: [], ultimaChamada: "", resultadoChamada: "", ligarEm: "", aSeguir: { ofertas: [], presente: null } };
const chat = (x) => ({ ...base, ligarAgora: { em: "", motivo: "reserva do WhatsApp", esperaMin: 2, reservaChat: true, destino: "Sintra", pessoas: 3, pedido: "", ...x } });

test("só os cartões do chat levam o guião da venda", () => {
  assert.equal(ehReservaChat(chat()), true);
  assert.equal(ehReservaChat({ ...base, ligarAgora: { em: "", motivo: "pediu uma chamada", esperaMin: 1 } }), false);
  assert.equal(ehReservaChat(base), false);
});

test("o guião: 7 passos, com o nome, a consultora e o destino", () => {
  const g = guiaoReservaChat(chat(), "Rita");
  assert.equal(g.passos.length, 7);
  assert.equal(g.passos[0], "Apresentação: «Olá Ana, é a Rita, da HUB Transfer. Vi o seu pedido para Sintra. Tem 2 minutos?»");
  assert.match(g.passos[4], /^Dizer o preço e ficar em silêncio\.$/);
  assert.match(g.passos[5], /Fechar a venda agora/);
  assert.match(g.seLogoPreco, /^Se pedir o preço logo no início: «Já lhe digo, é preço fixo/);
});

test("sem destino nem nome: «Vi o seu pedido de transfer» e «Olá, é a …»", () => {
  const g = guiaoReservaChat({ ...chat({ destino: "" }), nome: "" }, "Rita");
  assert.equal(g.passos[0], "Apresentação: «Olá, é a Rita, da HUB Transfer. Vi o seu pedido de transfer. Tem 2 minutos?»");
});

test("a abertura na língua do cliente", () => {
  assert.equal(aberturaReservaChat({ ...chat(), lingua: "EN" }, "Rita").frase, "Hello Ana, this is Rita from HUB Transfer. I saw your request for Sintra. Do you have 2 minutes?");
  assert.equal(aberturaReservaChat({ ...chat({ destino: "" }), lingua: "FR" }, "Rita").frase, "Bonjour Ana, c'est Rita, de HUB Transfer. J'ai vu votre demande de transfert. Avez-vous 2 minutes ?");
  for (const l of ["PT", "ES", "IT", "DE"]) assert.doesNotMatch(aberturaReservaChat({ ...chat(), lingua: l }, "Rita").frase, /\{|\}/);
});
