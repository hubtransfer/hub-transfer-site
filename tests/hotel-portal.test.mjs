// 18/12: o portal do hotel (Lioz) — a rota /api/hotel (src/lib/hotel/acao.ts), o bilhete H-… no link do site,
// o webhook com origem HOTEL e as cores/textos do portal (src/lib/hotel/portal.ts). Só dados inventados.
// Correr: node --test tests/hotel-portal.test.mjs
import "./apoio/rede-fechada.mjs";
import "./apoio/resolver-ts.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
const { acaoHotel, pedidoInvalido, ACCOES_HOTEL } = await import("../src/lib/hotel/acao.ts");
const { lerBilhete, formSessao, acaoLink } = await import("../src/lib/crm/linkSite.ts");
const { corpoDoEvento } = await import("../src/lib/pagamento/webhook.ts");
const P = await import("../src/lib/hotel/portal.ts");

const SEG = "segredo-do-link-teste";
const AGORA = Date.UTC(2026, 11, 18, 10, 0, 0);
const b64 = (s) => Buffer.from(s, "utf8").toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
/** um bilhete como o backend o assina (HOTEL_PORTAL.js · hubHotelBilhete_) */
function bilhete(o = {}, seg = SEG) {
  const c = b64(JSON.stringify({ v: "H-0001", o: "HOTEL", h: "LIOZ", c: 4500, L: "EN", n: "Tom", nc: "Tom Inventado", t: "447700900123", s: "TRANSFER_IDA",
    d: "2026-12-20 14:20", k: 0, x: 24, e: AGORA + 30 * 60000, ds: "Transfer aeroporto → Hotel Lioz · 20/12 14:20", ...o }));
  return c + "." + createHmac("sha256", seg).update(c).digest("hex");
}
const RESERVA = { id: "H-0001", ref: "LIOZ - 12", nome: "Tom Inventado", data: "2026-12-20", hora: "14:20", sentido: "chegada", origem: "Aeroporto de Lisboa",
  destino: "Hotel Lioz", pessoas: 2, malas: 2, voo: "TP1234", valor: 45, porConfirmar: false, pagamento: "espera", urgente: false,
  frase: "⏳ À espera do pagamento — link a criar", cor: { fundo: "#C5CAE9", letra: "#000000" }, link: "", expiraEm: "" };

function deps(resposta, link = { ok: true, url: "https://hubtransfer.pt/p/ABCDEF", expiraEm: "2026-12-19 10:00" }) {
  const chamadas = { backend: [], link: [] };
  return {
    chamadas,
    d: {
      backend: async (c) => { chamadas.backend.push(c); if (resposta instanceof Error) throw resposta; return resposta; },
      criarLink: async (b) => { chamadas.link.push(b); if (link instanceof Error) throw link; return link; },
      registar: () => {},
    },
  };
}

test("só passam as acções «hotel…» e sempre com crachá; um bilhete vindo do browser nunca segue", () => {
  assert.deepEqual([...ACCOES_HOTEL].sort(), ["hotelBalcao", "hotelCotar", "hotelNovoLink", "hotelReservar", "hotelReservas"]);
  assert.equal(pedidoInvalido({ action: "getAllData", cracha: "x" }), "pedido_invalido");
  assert.equal(pedidoInvalido({ action: "addTransfer", cracha: "x" }), "pedido_invalido");
  assert.equal(pedidoInvalido({ action: "hotelReservas" }), "cracha");
  assert.equal(pedidoInvalido({ action: "hotelReservas", cracha: " " }), "cracha");
  assert.equal(pedidoInvalido({ action: "hotelReservar", cracha: "x", bilhete: "a.b" }), "pedido_invalido");
  assert.equal(pedidoInvalido([]), "pedido_invalido");
  assert.equal(pedidoInvalido({ action: "hotelReservas", cracha: "x" }), null);
});

test("pedido recusado não chega ao backend", async () => {
  const { d, chamadas } = deps({ ok: true });
  const r = await acaoHotel({ action: "getAllData", cracha: "x" }, d);
  assert.equal(r.ok, false);
  assert.equal(chamadas.backend.length, 0);
});

test("hotelReservar com link: o link sai do site, o bilhete não volta ao browser e a reserva leva o link (para o QR)", async () => {
  const { d, chamadas } = deps({ ok: true, reserva: RESERVA, bilhete: "corpo.assin" });
  const r = await acaoHotel({ action: "hotelReservar", cracha: "c1", nome: "Tom Inventado" }, d);
  assert.equal(r.ok, true);
  assert.equal(chamadas.backend[0].cracha, "c1");
  assert.deepEqual(chamadas.link, ["corpo.assin"]);
  assert.equal("bilhete" in r, false);
  assert.deepEqual(r.link, { url: "https://hubtransfer.pt/p/ABCDEF", expiraEm: "2026-12-19 10:00" });
  assert.equal(r.reserva.link, "https://hubtransfer.pt/p/ABCDEF");
  assert.equal(r.reserva.expiraEm, "2026-12-19 10:00");
});

test("balcão ou sem preço (bilhete vazio): não se cria link", async () => {
  for (const reserva of [{ ...RESERVA, pagamento: "balcao" }, { ...RESERVA, valor: null, porConfirmar: true }]) {
    const { d, chamadas } = deps({ ok: true, reserva, bilhete: "" });
    const r = await acaoHotel({ action: "hotelReservar", cracha: "c1" }, d);
    assert.equal(r.ok, true);
    assert.equal(chamadas.link.length, 0);
    assert.equal(r.link, undefined);
  }
});

test("a Stripe falha: a reserva fica feita e o portal sabe porquê (linkErro)", async () => {
  const { d } = deps({ ok: true, reserva: RESERVA, bilhete: "x.y" }, { ok: false, motivo: "stripe" });
  const r = await acaoHotel({ action: "hotelNovoLink", cracha: "c1", id: "H-0001" }, d);
  assert.equal(r.ok, true);
  assert.equal(r.linkErro, "stripe");
  assert.equal(r.reserva.link, "");
  const { d: d2 } = deps({ ok: true, reserva: RESERVA, bilhete: "x.y" }, new Error("rede"));
  assert.equal((await acaoHotel({ action: "hotelNovoLink", cracha: "c1", id: "H-0001" }, d2)).linkErro, "stripe");
});

test("erros do backend passam tal e qual; sem ligação → rede/tempo", async () => {
  const erros = [{ campo: "telefone", motivo: "indicativo" }];
  const { d } = deps({ ok: false, motivo: "dados", erros });
  assert.deepEqual(await acaoHotel({ action: "hotelReservar", cracha: "c" }, d), { ok: false, motivo: "dados", erros });
  const { d: d2 } = deps(new Error("x"));
  assert.equal((await acaoHotel({ action: "hotelReservas", cracha: "c" }, d2)).motivo, "rede");
  const { d: d3 } = deps(Object.assign(new Error("t"), { name: "TimeoutError" }));
  assert.equal((await acaoHotel({ action: "hotelReservas", cracha: "c" }, d3)).motivo, "tempo");
});

test("o bilhete H-…: aceite (telefone de 8 a 15 algarismos), metadata origem HOTEL e o hotel; a recolha «o» não vai para a página", () => {
  const b = lerBilhete(bilhete(), SEG, AGORA);
  assert.equal(b.v, "H-0001");
  assert.ok(lerBilhete(bilhete({ t: "35191234" }), SEG, AGORA), "8 algarismos chegam no hotel");
  assert.equal(lerBilhete(bilhete({ t: "1234567" }), SEG, AGORA), null);
  assert.equal(lerBilhete(bilhete({ v: "X-0001" }), SEG, AGORA), null);
  const f = new URLSearchParams(formSessao(b, "ABCDEF", AGORA, ""));
  assert.equal(f.get("metadata[origem]"), "HOTEL");
  assert.equal(f.get("metadata[venda]"), "H-0001");
  assert.equal(f.get("metadata[hotel]"), "LIOZ");
  assert.equal(f.get("metadata[o]"), null);
  assert.equal(f.get("payment_intent_data[metadata][origem]"), "HOTEL");
});

test("o CRM continua igual: V-… com origem CRM e o telefone de 10+ algarismos", () => {
  const b = lerBilhete(bilhete({ v: "V-0007", o: "Aeroporto de Lisboa", h: undefined, t: "33600000123" }), SEG, AGORA);
  const f = new URLSearchParams(formSessao(b, "ABCDEF", AGORA, ""));
  assert.equal(f.get("metadata[origem]"), "CRM");
  assert.equal(f.get("metadata[o]"), "Aeroporto de Lisboa");
  assert.equal(lerBilhete(bilhete({ v: "V-0007", t: "35191234" }), SEG, AGORA), null);
});

test("acaoLink com bilhete H-…: cria a sessão e avisa o backend com vendaLinkCriado e venda H-0001", async () => {
  const avisos = [], tarefas = [];
  const busca = async (url, init) => {
    const resp = (s, j) => new Response(JSON.stringify(j), { status: s });
    if (url.endsWith("/v1/customers")) return resp(200, { id: "cus_T1" });
    if (url.endsWith("/v1/checkout/sessions") && init.method === "POST") {
      const f = new URLSearchParams(init.body);
      return resp(200, { id: "cs_test_H1", url: "https://checkout.stripe.com/c/pay/cs_test_H1", status: "open", expires_at: Number(f.get("expires_at")) });
    }
    if (/\/v1\/checkout\/sessions\?/.test(url)) return resp(200, { data: [], has_more: false });
    return resp(404, {});
  };
  const r = await acaoLink({ action: "crmLinkCriar", bilhete: bilhete() }, {
    env: { segredo: SEG, chave: "rk_test_x", segredoHub: "hub-seg", urlBackend: "http://backend.falso/exec" },
    busca, agoraMs: () => AGORA, agendar: (t) => tarefas.push(t), avisar: async (u, c) => { avisos.push(c); return { ok: true }; }, registar: () => {},
  });
  assert.equal(r.ok, true);
  assert.match(r.url, /^https:\/\/hubtransfer\.pt\/p\/[A-HJ-NP-Z2-9]{6}$/);
  for (const t of tarefas) await t();
  assert.equal(avisos[0].action, "vendaLinkCriado");
  assert.equal(avisos[0].venda, "H-0001");
});

test("webhook: origem HOTEL e venda H-… → manda a venda; outra origem ou formato → não", () => {
  const ev = (meta) => ({ id: "evt_1", type: "checkout.session.completed", data: { object: { id: "cs_1", payment_status: "paid", amount_total: 4500, currency: "eur", metadata: meta } } });
  assert.equal(corpoDoEvento(ev({ origem: "HOTEL", venda: "H-0001", curto: "ABCDEF" }), "s").venda, "H-0001");
  assert.equal(corpoDoEvento(ev({ origem: "HOTEL", venda: "H-12345" }), "s").venda, "H-12345");
  assert.equal(corpoDoEvento(ev({ origem: "CRM", venda: "H-0001", curto: "ABCDEF" }), "s").venda, undefined);
  assert.equal(corpoDoEvento(ev({ origem: "HOTEL", venda: "V-0001" }), "s").venda, undefined);
  assert.equal(corpoDoEvento(ev({ origem: "CRM", venda: "V-0007", curto: "ABCDEF" }), "s").venda, "V-0007");
});

test("as cores: as mesmas da folha; a do backend manda se for válida", () => {
  assert.deepEqual(P.COR_HOTEL, {
    pago: { fundo: "#C6E03A", letra: "#000000" }, espera: { fundo: "#C5CAE9", letra: "#000000" },
    urgente: { fundo: "#CC0000", letra: "#FFFFFF" }, balcao: { fundo: "#F08BD6", letra: "#000000" },
  });
  assert.deepEqual(P.corDaReserva({ pagamento: "espera", urgente: true }), P.COR_HOTEL.urgente);
  assert.deepEqual(P.corDaReserva({ pagamento: "pago", urgente: false }), P.COR_HOTEL.pago);
  assert.deepEqual(P.corDaReserva({ pagamento: "balcao", urgente: false, cor: { fundo: "red", letra: "x" } }), P.COR_HOTEL.balcao);
  assert.deepEqual(P.corDaReserva({ pagamento: "espera", urgente: true, cor: { fundo: "#cc0000", letra: "#ffffff" } }), P.COR_HOTEL.urgente);
  assert.equal(P.rotuloEstado({ pagamento: "espera", urgente: true }), "⏳ Menos de 12 h");
});

test("botões: balcão só à espera; outro link só à espera e sem link válido", () => {
  assert.equal(P.podeBalcao({ pagamento: "espera" }), true);
  assert.equal(P.podeBalcao({ pagamento: "pago" }), false);
  assert.equal(P.podeNovoLink({ pagamento: "espera", link: "" }), true);
  assert.equal(P.podeNovoLink({ pagamento: "espera", link: "https://hubtransfer.pt/p/ABCDEF" }), false);
  assert.equal(P.podeNovoLink({ pagamento: "balcao", link: "" }), false);
});

test("formulário: telefone com indicativo, voo nas chegadas, como se paga; o corpo sem preço nem «pago para»", () => {
  const f = { nome: "Tom Inventado", telefone: "+44 7700 900123", data: "2026-12-20", hora: "14:20", sentido: "chegada", origem: "Aeroporto de Lisboa",
    destino: "Hotel Lioz", pessoas: 2, malas: 2, voo: "tp 1234", observacoes: "", pagamento: "link" };
  assert.deepEqual(P.errosLocais(f), []);
  assert.deepEqual(P.errosLocais({ ...f, telefone: "912345678" }).map((e) => e.motivo), ["indicativo"]);
  assert.deepEqual(P.errosLocais({ ...f, voo: "" }).map((e) => e.campo), ["voo"]);
  assert.deepEqual(P.errosLocais({ ...f, sentido: "partida", voo: "" }), []);
  assert.deepEqual(P.errosLocais({ ...f, pagamento: "" }).map((e) => e.campo), ["pagamento"]);
  const c = P.corpoReservar(f);
  assert.equal(c.telefone, "+447700900123");
  assert.equal(c.voo, "TP1234");
  assert.equal(c.pagamento, "link");
  for (const k of ["valor", "pagoPara", "pagoParaQuem", "valorTotal"]) assert.equal(k in c, false);
  assert.deepEqual(P.rotaDoSentido("partida", "Hotel Lioz"), { origem: "Hotel Lioz", destino: "Aeroporto de Lisboa" });
  assert.equal(P.textoErroCampo("telefone", "indicativo"), "O telefone tem de começar por + ou 00 (com o indicativo do país).");
  assert.equal(P.precoTxt(null), "Preço por confirmar");
  assert.equal(P.precoTxt(45).replace(/\s/g, " "), "45,00 €");
});

test("ecrã do portal antigo: chegada/partida sai da rota; a referência vai nas observações", () => {
  assert.equal(P.sentidoDaRota("Aeroporto de Lisboa, 1700-008 Lisboa, Portugal", "LIOZ Lisboa, Campo das Cebolas 24"), "chegada");
  assert.equal(P.sentidoDaRota("LIOZ Lisboa, Campo das Cebolas 24", "Lisbon Airport"), "partida");
  assert.equal(P.sentidoDaRota("LIOZ Lisboa", "Rua Augusta 1"), "");
  assert.equal(P.sentidoDaRota("Aeroporto de Lisboa", "Aeroporto do Porto"), "");
  const f = { nome: "Tom Inventado", telefone: "+44 7700 900123", data: "2026-12-20", hora: "14:20", sentido: "", origem: "LIOZ Lisboa",
    destino: "Rua Augusta 1", pessoas: 2, malas: 2, voo: "", observacoes: "VIP", pagamento: "balcao", referencia: "BK-998877" };
  assert.deepEqual(P.errosLocais(f).map((e) => e.campo), ["sentido"]);
  assert.match(P.textoErroCampo("sentido", "aeroporto"), /aeroporto/);
  assert.equal(P.corpoReservar({ ...f, sentido: "partida" }).observacoes, "Ref.: BK-998877 · VIP");
  assert.equal(P.corpoReservar({ ...f, sentido: "partida", referencia: "", observacoes: "" }).observacoes, undefined);
  for (const k of ["referencia", "ref"]) assert.equal(k in P.corpoReservar({ ...f, sentido: "partida" }), false);
});

test("lista «Viagens»: filtros (À espera inclui as de menos de 12 h) e os números do topo", () => {
  const r = (id, pagamento, urgente, data, valor, sentido = "chegada", nome = "Ana Inventada") => ({ id, nome, data, hora: "10:00", sentido, pagamento, urgente, valor });
  const L = [r("H-1", "pago", false, "2026-12-20", 40), r("H-2", "espera", true, "2026-12-18", 45, "partida", "Bruno Ficticio"),
    r("H-3", "espera", false, "2026-12-22", null), r("H-4", "balcao", false, "2026-12-25", 45)];
  const V = P.FILTROS_VAZIOS;
  assert.equal(P.filtrarReservas(L, V).length, 4);
  assert.deepEqual(P.filtrarReservas(L, { ...V, estado: "espera" }).map((x) => x.id), ["H-2", "H-3"]);
  assert.deepEqual(P.filtrarReservas(L, { ...V, estado: "urgente" }).map((x) => x.id), ["H-2"]);
  assert.deepEqual(P.filtrarReservas(L, { ...V, ini: "2026-12-19", fim: "2026-12-22" }).map((x) => x.id), ["H-1", "H-3"]);
  assert.deepEqual(P.filtrarReservas(L, { ...V, sentido: "partida" }).map((x) => x.id), ["H-2"]);
  assert.deepEqual(P.filtrarReservas(L, { ...V, cliente: "bruno" }).map((x) => x.id), ["H-2"]);
  assert.deepEqual(P.resumoReservas(L), { total: 4, espera: 2, pagas: 1, balcao: 1, receita: 130, receitaEspera: 45, receitaPaga: 40, receitaBalcao: 45 });
});

test("a chave do formulário (pedido do backend de 19/12): segue no hotelReservar só se for válida", () => {
  const f = { nome: "Tom Inventado", telefone: "+44 7700 900123", data: "2026-12-20", hora: "14:20", sentido: "partida", origem: "LIOZ Lisboa",
    destino: "Aeroporto de Lisboa", pessoas: 2, malas: 2, voo: "", observacoes: "", pagamento: "link" };
  const k = P.novaChave();
  assert.match(k, P.CHAVE_RE);
  assert.notEqual(k, P.novaChave());
  assert.equal(P.corpoReservar(f, k).chave, k);
  assert.equal("chave" in P.corpoReservar(f), false);
  assert.equal("chave" in P.corpoReservar(f, "curta"), false);
  assert.equal("chave" in P.corpoReservar(f, "com espaços e acentos à toa"), false);
  assert.equal(P.TEXTO_TALVEZ_REGISTADA, "A reserva pode já estar registada. Veja as Viagens antes de tentar outra vez.");
});
