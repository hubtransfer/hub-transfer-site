// 22/12: o jantar (hora da mesa + restaurante) e os passeios com o destino posto sozinho — as contas puras.
// Correr: node --import ./tests/apoio/resolver-ts.mjs --test tests/crm-jantar.test.mjs
import "./apoio/rede-fechada.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { chavePreco, chaveRecolha, corpoVenda, destinoDoPasseio, faltaNaVenda, foraDaTabela, minutosAntes, mudarServico, opcoesDoTipo, textoCampo, tipoDe } from "../src/lib/crm/venda.ts";
import { textoErro } from "../src/lib/crm/crm.ts";

const S = Object.fromEntries([["TRANSFER", "Transfer", 1, true], ["MESA", "Marcação de mesa", 0], ["MESA_IDA", "Mesa com ida", 1], ["MESA_IDA_VOLTA", "Mesa com ida e volta", 2],
  ["PASSEIO_SINTRA", "Passeio a Sintra", 1], ["PASSEIO_FATIMA_OBIDOS", "Passeio a Fátima e Óbidos", 1], ["PASSEIO_ARRABIDA", "Passeio à Arrábida", 1]]
  .map(([codigo, nome, viagens, transfer = false]) => [codigo, { codigo, nome, viagens, transfer }]));
const LISTA = Object.values(S), HOJE = "2026-12-22";
const base = { servico: "TRANSFER", data: "2026-12-30", hora: "", horaMesa: "", recolhaManual: false, origem: null, origemAero: false, destino: null, destinoAero: false, pessoas: 2, malasGrandes: 0, malasCabine: 0, criancas: [], voo: "", nome: "Cliente Exemplo", preco: "", nota: "" };
const REST = { texto: "Restaurante Exemplo, Lisboa" }, HOTEL = { texto: "Hotel Exemplo, Lisboa" };

test("mesa sozinha: envia o restaurante, a hora da mesa nas duas horas, e nunca a recolha", () => {
  const f = { ...base, servico: "MESA", destino: REST, horaMesa: "20:15" };
  const c = corpoVenda(f, LISTA);
  assert.deepEqual([c.destino, c.horaMesa, c.hora, "origem" in c], [REST, "20:15", "20:15", false]);
  assert.deepEqual(faltaNaVenda(f, LISTA, HOJE), []);
  assert.deepEqual(faltaNaVenda({ ...f, destino: null, horaMesa: "" }, LISTA, HOJE), ["a hora da mesa", "o restaurante"]);
});

test("mesa com transporte: as duas horas à parte; a hora da mesa vai mesmo vazia", () => {
  for (const servico of ["MESA_IDA", "MESA_IDA_VOLTA"]) {
    const f = { ...base, servico, origem: HOTEL, destino: REST, horaMesa: "20:00", hora: "19:30" };
    const c = corpoVenda(f, LISTA);
    assert.deepEqual([c.origem, c.destino, c.horaMesa, c.hora], [HOTEL, REST, "20:00", "19:30"]);
    assert.deepEqual(faltaNaVenda(f, LISTA, HOJE), []);
    assert.equal(corpoVenda({ ...f, horaMesa: "", hora: "" }, LISTA).horaMesa, "");
    assert.deepEqual(faltaNaVenda({ ...f, horaMesa: "", hora: "", origem: null, destino: null }, LISTA, HOJE), ["a hora da mesa", "a recolha", "a hora de recolha", "o restaurante"]);
    for (const hora of ["20:00", "20:30"]) assert.deepEqual(faltaNaVenda({ ...f, hora }, LISTA, HOJE), ["uma recolha antes da hora da mesa"]);
  }
});

test("transfers e passeios não enviam a hora da mesa", () => {
  for (const servico of ["TRANSFER", "PASSEIO_SINTRA"]) assert.ok(!("horaMesa" in corpoVenda({ ...base, servico, hora: "10:00", horaMesa: "20:00" }, LISTA)));
});

test("passeio: o destino entra sozinho, e vazio não impede a venda", () => {
  assert.equal(destinoDoPasseio("PASSEIO_SINTRA"), "Sintra e Cascais");
  assert.equal(destinoDoPasseio("PASSEIO_FATIMA_OBIDOS"), "Fátima e Óbidos");
  assert.equal(destinoDoPasseio("PASSEIO_ARRABIDA", S.PASSEIO_ARRABIDA.nome), "Arrábida");
  assert.equal(destinoDoPasseio("TRANSFER", "Transfer"), "");
  const f = { ...mudarServico({ ...base, origem: HOTEL }, S.PASSEIO_FATIMA_OBIDOS), hora: "09:00" };
  assert.deepEqual([f.destino, f.origem], [{ texto: "Fátima e Óbidos" }, HOTEL]);
  assert.deepEqual(faltaNaVenda(f, LISTA, HOJE), []);
  assert.deepEqual(faltaNaVenda({ ...f, destino: null }, LISTA, HOJE), []);
  assert.deepEqual(faltaNaVenda({ ...f, servico: "TRANSFER", destino: null }, LISTA, HOJE), ["o destino"]);
});

test("mudar de serviço: nada do serviço anterior fica no sítio errado", () => {
  const aero = { ...base, destino: { texto: "Aeroporto de Lisboa" }, destinoAero: true, origem: HOTEL, hora: "10:00" };
  const mesa = mudarServico(aero, S.MESA_IDA);
  assert.deepEqual([mesa.destino, mesa.destinoAero, mesa.hora, mesa.origem], [null, false, "", HOTEL], "o aeroporto não é o restaurante");
  const cheia = { ...mesa, destino: REST, horaMesa: "20:00", hora: "19:00", recolhaManual: true };
  const outra = mudarServico(cheia, S.MESA);
  assert.deepEqual([outra.destino, outra.horaMesa, outra.recolhaManual], [REST, "20:00", true], "entre jantares fica tudo");
  assert.deepEqual([mudarServico(cheia, S.PASSEIO_SINTRA).destino, mudarServico(cheia, S.PASSEIO_SINTRA).hora], [{ texto: "Sintra e Cascais" }, ""]);
  assert.equal(mudarServico(mudarServico(base, S.PASSEIO_SINTRA), S.PASSEIO_FATIMA_OBIDOS).destino.texto, "Fátima e Óbidos");
  assert.equal(mudarServico(mudarServico(base, S.PASSEIO_SINTRA), S.TRANSFER).destino, null);
  assert.deepEqual(mudarServico({ ...aero, servico: "" }, S.TRANSFER).destino, aero.destino, "o que veio preenchido da fila fica");
});

test("a sugestão e o preço só valem para o que foi perguntado", () => {
  const f = { ...base, servico: "MESA_IDA", horaMesa: "20:00", destino: REST };
  assert.notEqual(chaveRecolha(f), chaveRecolha({ ...f, horaMesa: "21:00" }));
  assert.notEqual(chaveRecolha(f), chaveRecolha({ ...f, destino: HOTEL }));
  assert.equal(chaveRecolha(f), chaveRecolha({ ...f, pessoas: 3, nome: "Outro" }));
  assert.notEqual(chavePreco(f), chavePreco({ ...f, pessoas: 3 }));
  assert.equal(chavePreco(f), chavePreco({ ...f, nome: "Outro" }));
  const tr = { ...base, destino: REST };
  assert.notEqual(chavePreco(tr), chavePreco({ ...tr, destino: HOTEL }), "num transfer, o destino muda o preço");
  assert.equal(chavePreco(tr), chavePreco({ ...tr, hora: "10:00", voo: "TP1", nome: "Outro" }), "a hora e o nome não");
  assert.deepEqual([minutosAntes("19:15", "20:00"), minutosAntes("", "20:00")], [45, null]);
});

test("os quatro botões: cada serviço num só, as escolhas combinadas mesmo que faltem na tabela, e o resto em «Outro»", () => {
  assert.deepEqual(["TRANSFER", "TRANSFER_IDA", "MESA", "MESA_IDA", "PASSEIO_SINTRA", "TOUR"].map(tipoDe), ["transfer", "transfer", "jantar", "jantar", "passeio", "outro"]);
  const o = opcoesDoTipo("passeio", [S.PASSEIO_SINTRA, S.PASSEIO_ARRABIDA]);
  assert.deepEqual(o.map((x) => [x.texto, !!x.servico]), [["Sintra e Cascais", true], ["Fátima e Óbidos", false], ["Passeio à Arrábida", true]]);
  assert.deepEqual(opcoesDoTipo("jantar", LISTA).map((x) => x.texto), ["Ida e volta", "Só ida", "Só marcação de mesa"]);
  assert.deepEqual(opcoesDoTipo("outro", LISTA), []);
  assert.deepEqual([1, 2, 4, 5].map((n) => foraDaTabela("PASSEIO_SINTRA", n)), [true, false, false, true]);
  assert.deepEqual([1, 4, 5].map((n) => foraDaTabela("MESA_IDA", n)), [false, false, true]);
});

test("os erros novos do servidor em português", () => {
  assert.equal(textoCampo({ campo: "horaMesa", motivo: "formato" }), "Escolha a hora da mesa.");
  assert.equal(textoCampo({ campo: "hora", motivo: "depois_da_mesa" }), "A recolha tem de ser antes da hora da mesa.");
  assert.equal(textoCampo({ campo: "destino", motivo: "invalido" }, "MESA"), "Escolha o restaurante.");
  assert.equal(textoCampo({ campo: "destino", motivo: "invalido" }, "TRANSFER"), "Escolha o destino.");
  assert.equal(textoErro({ ok: false, motivo: "dados", erros: [{ campo: "horaMesa", motivo: "formato" }] }), "Escolha a hora da mesa.");
});
