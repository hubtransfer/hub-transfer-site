// 14/12: o ORÇAMENTO RÁPIDO (desenho v2) — as contas do ecrã (zonas, carro, preços, horas de 5 em 5, desconto, a viagem
// para a IA) e o passe da IA na rota /api/assistente. Sem rede: o Gemini é simulado.
// Correr: node --test tests/orcamento-rapido.test.mjs
import "./apoio/rede-fechada.mjs";
import "./apoio/resolver-ts.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";

const O = await import("../src/lib/venda/orcamento.ts");
const { acaoIA, fazerPasse, lerPasse, viagemDoPedido } = await import("../src/lib/venda/acaoIA.ts");
const { notaParaPagina } = await import("../src/lib/venda/vigia.ts");

test("o carro: Sedan até 3 e 3 (provisório), MPV até 4 pessoas e 4 malas, mais do que isso → HUB Preços (null)", () => {
  assert.equal(O.categoriaPara(1, 0), "Sedan");
  assert.equal(O.categoriaPara(3, 3), "Sedan");
  assert.equal(O.categoriaPara(4, 2), "MPV");
  assert.equal(O.categoriaPara(2, 4), "MPV");
  assert.equal(O.categoriaPara(4, 4), "MPV");
  assert.equal(O.categoriaPara(5, 0), null, "5 pessoas não cabem num carro");
  assert.equal(O.categoriaPara(6, 2), null, "o caso do ensaio: 6 amigos → HUB Preços");
  assert.equal(O.categoriaPara(2, 5), null);
});

test("os preços da tabela, como o servidor os dá hoje (1 a 4 pessoas, qualquer carro): 22 / 35 / 35 / 42", () => {
  assert.deepEqual(O.ZONAS.map((z) => O.precoDaZona(z, "Sedan")), [22, 35, 35, 42]);
  assert.deepEqual(O.ZONAS.map((z) => O.precoDaZona(z, "MPV")), [22, 35, 35, 42], "decisão de 14/12: o MPV não bloqueia");
  assert.equal(O.precoDaZona("LISBOA", null), null);
  const v = (o) => O.precoDaTabela({ origemAero: false, destinoAero: false, origemZona: null, destinoZona: null, categoria: "Sedan", ...o });
  assert.equal(v({ origemAero: true, destinoZona: "SINTRA" }), 35, "chegada");
  assert.equal(v({ destinoAero: true, origemZona: "CAPARICA" }), 42, "partida");
  assert.equal(v({ origemZona: "LISBOA", destinoZona: "SINTRA" }), null, "entre moradas: fora da tabela");
  assert.equal(v({ origemAero: true, destinoAero: true }), null);
  assert.equal(v({ origemAero: true, destinoZona: null }), null, "fora das zonas: pede preço");
  assert.equal(v({ origemAero: true, destinoZona: "LISBOA", categoria: "MPV" }), 22, "4 pessoas: o preço da tabela");
  assert.equal(v({ origemAero: true, destinoZona: "LISBOA", categoria: null }), null, "mais de 4: HUB Preços");
});

test("a zona pelo Google (a mesma regra do servidor): concelhos, nomes em inglês, a Caparica só na costa", () => {
  assert.equal(O.zonaDe({ texto: "Hotel", concelho: "Lisboa" }), "LISBOA");
  assert.equal(O.zonaDe({ texto: "Hotel", concelho: "Lisbon" }), "LISBOA");
  assert.equal(O.zonaDe({ texto: "x", concelho: "Sintra" }), "SINTRA");
  assert.equal(O.zonaDe({ texto: "x", concelho: "Cascais" }), "CASCAIS");
  assert.equal(O.zonaDe({ texto: "x", concelho: "Almada", freguesia: "Costa da Caparica" }), "CAPARICA");
  assert.equal(O.zonaDe({ texto: "x", concelho: "Almada", localidade: "Trafaria" }), "CAPARICA");
  assert.equal(O.zonaDe({ texto: "x", concelho: "Almada", freguesia: "Laranjeiro e Feijó" }), null);
  assert.equal(O.zonaDe({ texto: "x", concelho: "Almada" }), null, "sem a certeza → para o servidor");
  assert.equal(O.zonaDe({ texto: "Lisboa" }), null, "só texto → sem preço automático");
  assert.equal(O.zonaDe(null), null);
});

test("a hora: seletor de 5 em 5 minutos (288 opções) e arredondar", () => {
  assert.equal(O.HORAS_5MIN.length, 288);
  assert.deepEqual([O.HORAS_5MIN[0], O.HORAS_5MIN[1], O.HORAS_5MIN[287]], ["00:00", "00:05", "23:55"]);
  assert.ok(O.HORAS_5MIN.every((h) => /^\d{2}:[0-5][05]$/.test(h)));
  assert.deepEqual(["10:32", "10:33", "23:58", "7:01", "x"].map(O.hora5), ["10:30", "10:35", "23:55", "07:00", ""]);
});

test("o desconto: 0/5/10/15 % sobre a tabela, ao cêntimo; o campo do preço em vírgula", () => {
  assert.deepEqual(O.DESCONTOS, [0, 5, 10, 15]);
  assert.deepEqual(O.DESCONTOS.map((p) => O.comDesconto(22, p)), [22, 20.9, 19.8, 18.7]);
  assert.deepEqual([O.precoCampo(19.8), O.precoCampo(22), O.precoCampo(18.7)], ["19,80", "22", "18,70"]);
});

test("a viagem para a IA: sem nome, telefone nem preço; o dia por extenso; o carro ou «a definir»", () => {
  const v = O.viagemDaVenda({ origem: "Aeroporto de Lisboa", destino: "Sintra", data: "2026-12-15", hora: "10:30", hoje: "2026-12-14", pessoas: 2, categoria: "Sedan", lingua: "EN" });
  assert.deepEqual(v, { origem: "Aeroporto de Lisboa", destino: "Sintra", dataHora: "amanhã, terça-feira, 15/12, 10:30", pessoas: 2, categoria: "Sedan", lingua: "EN" });
  assert.equal(O.viagemDaVenda({ origem: "a", destino: "b", data: "2026-12-19", hora: "", hoje: "2026-12-14", pessoas: 6, categoria: null, lingua: "PT" }).categoria, "a definir pela HUB");
  assert.equal(O.diaTexto("2026-12-19", "2026-12-14"), "sábado, 19/12");
  assert.equal(O.diaTexto("2026-12-14", "2026-12-14"), "hoje, segunda-feira, 14/12");
  assert.equal(O.diaTexto("2026-12-21", "2026-12-14"), "segunda-feira, 21/12");
  // o que vem do ecrã é limpo: campos a mais (nome, telefone, preço) ficam de fora
  const limpa = viagemDoPedido({ ...v, nome: "Maria", telefone: "+447700900123", preco: 19.8 });
  assert.deepEqual(Object.keys(limpa).sort(), ["categoria", "dataHora", "destino", "lingua", "origem", "pessoas"]);
  assert.equal(viagemDoPedido(null), null);
  assert.deepEqual(["+351912", "+5511", "+34600", "+33600", "+39333", "+447700", "+4915"].map(O.linguaDoTelefone), ["PT", "PT", "ES", "FR", "IT", "EN", "EN"]);
});

const SEG = "segredo-teste";
const AGORA = Date.UTC(2026, 11, 14, 18, 0, 0);
const gemini = (texto) => async () => new Response(JSON.stringify({ modelVersion: "gemini-3.5-flash-lite", candidates: [{ content: { parts: [{ text: texto }] } }], usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 5 } }));

test("o passe da IA: só com o passe do crmEntrar (assinado, dentro da validade); sem segredo ou sem chave → desligada", async () => {
  const passe = fazerPasse({ n: "Rita", e: AGORA + 3600e3 }, SEG);
  assert.deepEqual(lerPasse(passe, SEG, AGORA), { n: "Rita", e: AGORA + 3600e3 });
  assert.equal(lerPasse(passe, "outro", AGORA), null);
  assert.equal(lerPasse(fazerPasse({ n: "Rita", e: AGORA - 1 }, SEG), SEG, AGORA), null, "vencido");
  assert.equal(lerPasse(passe.replace(/.$/, (x) => (x === "0" ? "1" : "0")), SEG, AGORA), null);
  assert.equal(lerPasse("", SEG, AGORA), null);
  const d = { segredo: SEG, chave: "k", agoraMs: AGORA, fazerPedido: gemini("O transporte fica tratado.") };
  const pedido = { action: "vendaMelhorar", nota: "casal em lua de mel" };
  assert.deepEqual(await acaoIA(pedido, d), { ok: false, motivo: "ia_desligada" }, "sem passe");
  assert.deepEqual(await acaoIA({ ...pedido, passeIA: passe }, { ...d, chave: "" }), { ok: false, motivo: "ia_desligada" });
  assert.deepEqual(await acaoIA({ ...pedido, passeIA: passe }, { ...d, segredo: "" }), { ok: false, motivo: "ia_desligada" });
  const r = await acaoIA({ ...pedido, passeIA: passe }, d);
  assert.equal(r.ok, true);
  assert.equal(r.daIA, true);
  assert.equal(r.sugestao, "O transporte fica tratado.");
});

test("o Melhorar: a nota da assistente com avisos nem vai à IA; sugestão rejeitada → sem sugestão", async () => {
  const passeIA = fazerPasse({ n: "Rita", e: AGORA + 3600e3 }, SEG);
  let chamadas = 0;
  const conta = async (...a) => (chamadas++, gemini("x")(...a));
  const comPreco = await acaoIA({ action: "vendaMelhorar", passeIA, nota: "custa 10 euros" }, { segredo: SEG, chave: "k", agoraMs: AGORA, fazerPedido: conta });
  assert.equal(chamadas, 0);
  assert.deepEqual(comPreco.avisos, ["tire o preço da nota"]);
  assert.equal(comPreco.daIA, false);
  const mal = await acaoIA({ action: "vendaMelhorar", passeIA, nota: "casal em lua de mel" }, { segredo: SEG, chave: "k", agoraMs: AGORA, fazerPedido: gemini("Garantido: o motorista espera 60 minutos.") });
  assert.equal(mal.daIA, false);
  assert.equal(mal.sugestao, "", "o ecrã não mostra a sugestão rejeitada");
  assert.equal(mal.texto, "casal em lua de mel");
});

test("a tradução: aprovada → o texto na língua; rejeitada → vazio e o aviso; língua inválida → recusado", async () => {
  const passeIA = fazerPasse({ n: "Rita", e: AGORA + 3600e3 }, SEG);
  const boa = async (_u, o) => {
    const volta = JSON.parse(o.body).system_instruction.parts[0].text.startsWith("És um tradutor");
    return gemini(volta ? "O transporte fica tratado." : "Your transfer is taken care of.")();
  };
  const r = await acaoIA({ action: "vendaTraduzir", passeIA, nota: "O transporte fica tratado.", lingua: "EN" }, { segredo: SEG, chave: "k", agoraMs: AGORA, fazerPedido: boa });
  assert.equal(r.texto, "Your transfer is taken care of.");
  assert.equal(r.aviso, undefined);
  const mal = await acaoIA({ action: "vendaTraduzir", passeIA, nota: "O transporte fica tratado.", lingua: "EN" }, { segredo: SEG, chave: "k", agoraMs: AGORA, fazerPedido: gemini("Guaranteed transfer.") });
  assert.equal(mal.texto, "");
  assert.match(mal.aviso, /não vai na página do cliente/);
  assert.deepEqual(await acaoIA({ action: "vendaTraduzir", passeIA, nota: "x y", lingua: "DE" }, { segredo: SEG, chave: "k", agoraMs: AGORA }), { ok: false, motivo: "pedido_invalido" });
});

test("a nota na página: o servidor confere outra vez (PT como está; tradução na língua certa e sem nada vigiado)", () => {
  assert.equal(notaParaPagina("O transporte fica tratado.", "", "PT"), "O transporte fica tratado.");
  assert.equal(notaParaPagina("Custa 10 euros.", "", "PT"), "");
  assert.equal(notaParaPagina("O transporte fica tratado.", "Your transfer is taken care of.", "EN"), "Your transfer is taken care of.");
  assert.equal(notaParaPagina("O transporte fica tratado.", "", "EN"), "", "sem tradução, nunca em português");
  assert.equal(notaParaPagina("O transporte fica tratado.", "Il trasporto è organizzato.", "EN"), "", "língua errada");
  assert.equal(notaParaPagina("", "x", "EN"), "");
});
