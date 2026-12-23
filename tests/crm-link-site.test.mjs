// 08/12: o link da venda sai do SITE — o bilhete, o código curto, a sessão da Stripe, a página /p/XXXXXX e o aviso ao backend.
// Correr: node --test tests/crm-link-site.test.mjs   (tudo local: a Stripe e o HUB-Central simulados)
import "./apoio/rede-fechada.mjs";
import "./apoio/resolver-ts.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
const {
  paginaDaSessao, CURTO_RE, Memoria, TEXTOS_CURTO, acaoLink, codigoCurto, criarLink, criarTabela, destinoCurto, fimSessao, formSessao, lerBilhete, linguaDe, linguaDoBrowser, precoTxt,
} = await import("../src/lib/crm/linkSite.ts");
const { juntarVenda, linkSiteIndisponivel } = await import("../src/lib/crm/venda.ts");
const { corpoDoEvento } = await import("../src/lib/pagamento/webhook.ts");

const SEG = "segredo-do-link-teste";
const AGORA = Date.UTC(2026, 11, 8, 18, 0, 0);
const b64 = (s) => Buffer.from(s, "utf8").toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
/** um bilhete como o backend o assina (CRM_LINK_SITE.js · hubCrmlBilhete_) */
function bilhete(o = {}, seg = SEG) {
  const c = b64(JSON.stringify({ v: "V-0007", c: 2200, L: "FR", n: "Ana", nc: "Ana Inventada", t: "33600000123", s: "TRANSFER_IDA", d: "2026-12-12 14:20", k: 0, x: 23, e: AGORA + 30 * 60000, ds: "Transfert · 12/12 14:20", ...o }));
  return c + "." + createHmac("sha256", seg).update(c).digest("hex");
}

/** uma Stripe simulada: guarda as sessões criadas e responde à lista, ao GET e aos customers */
function stripe(o = {}) {
  const sessoes = [...(o.sessoes || [])], pedidos = [];
  let n = 0;
  const busca = async (url, init) => {
    pedidos.push({ url, init });
    const resp = (status, j) => new Response(JSON.stringify(j), { status });
    if (url.endsWith("/v1/customers")) return o.semCliente ? resp(400, {}) : resp(200, { id: "cus_T1" });
    if (url.endsWith("/v1/checkout/sessions") && init.method === "POST") {
      if (o.recusa) return resp(400, { error: { message: "x" } });
      if (o.recusaCliente && /customer=/.test(init.body)) return resp(400, { error: { message: "customer" } });
      const f = new URLSearchParams(init.body), meta = {};
      for (const [k, v] of f) { const m = /^metadata\[(.+)\]$/.exec(k); if (m) meta[m[1]] = v; }
      const s = { id: "cs_test_N" + ++n, url: "https://checkout.stripe.com/c/pay/cs_test_N" + n, status: "open", payment_status: "unpaid", expires_at: Number(f.get("expires_at")), metadata: meta, locale: f.get("locale") };
      sessoes.unshift(s);
      return resp(200, s);
    }
    if (/\/v1\/checkout\/sessions\?/.test(url)) return resp(200, { data: sessoes, has_more: false });
    const m = /\/v1\/checkout\/sessions\/(cs_[A-Za-z0-9_]+)$/.exec(url);
    if (m) { const s = sessoes.find((x) => x.id === m[1]); return s ? resp(200, s) : resp(404, {}); }
    return resp(404, {});
  };
  return { busca, sessoes, pedidos };
}

test("o bilhete: assinatura certa e dentro da validade → aceite; estragado, outro segredo ou vencido → recusado", () => {
  const b = lerBilhete(bilhete(), SEG, AGORA);
  assert.equal(b.v, "V-0007");
  assert.equal(b.c, 2200);
  assert.equal(b.L, "FR");
  assert.equal(lerBilhete(bilhete({}, "outro"), SEG, AGORA), null);
  assert.equal(lerBilhete(bilhete().replace(/.$/, (x) => (x === "0" ? "1" : "0")), SEG, AGORA), null);
  assert.equal(lerBilhete(bilhete({ e: AGORA - 1 }), SEG, AGORA), null);
  assert.equal(lerBilhete(bilhete({ c: 2200 }).replace(/^[^.]+/, b64(JSON.stringify({ v: "V-0007", c: 1 }))), SEG, AGORA), null, "trocar o valor parte a assinatura");
  assert.equal(lerBilhete("", SEG, AGORA), null);
  assert.equal(lerBilhete(bilhete(), "", AGORA), null);
});

test("a língua: as 5 ficam; fora delas (DE, vazio) → inglês", () => {
  assert.deepEqual(["PT", "EN", "ES", "FR", "IT", "DE", ""].map(linguaDe), ["PT", "EN", "ES", "FR", "IT", "EN", "EN"]);
  assert.equal(lerBilhete(bilhete({ L: "DE" }), SEG, AGORA).L, "EN");
  assert.equal(linguaDoBrowser("de-DE,it;q=0.8"), "IT");
  assert.equal(linguaDoBrowser("de-DE,ja"), "EN");
  assert.equal(linguaDoBrowser(null), "EN");
});

test("o código curto: 6 caracteres sem I, O, 0, 1; o mesmo para a mesma venda e versão; outro para o link seguinte", () => {
  const a = codigoCurto(SEG, "V-0007", 0);
  assert.match(a, CURTO_RE);
  assert.equal(codigoCurto(SEG, "V-0007", 0), a);
  assert.notEqual(codigoCurto(SEG, "V-0007", 1), a);
  assert.notEqual(codigoCurto(SEG, "V-0008", 0), a);
  assert.ok(!/[IO01]/.test(a));
});

test("a sessão: página normal (sem payment_method_types), língua do cliente, nome e telefone, metadados da venda, voltar na língua", () => {
  const b = lerBilhete(bilhete(), SEG, AGORA);
  const f = new URLSearchParams(formSessao(b, "ABCDEF", AGORA, "cus_T1"));
  assert.equal(f.get("mode"), "payment");
  assert.equal(f.get("locale"), "fr");
  assert.equal([...f.keys()].some((k) => k.startsWith("payment_method_types")), false);
  assert.equal(f.get("line_items[0][price_data][unit_amount]"), "2200");
  assert.equal(f.get("line_items[0][price_data][currency]"), "eur");
  assert.equal(f.get("line_items[0][price_data][product_data][name]"), "Transfert · 12/12 14:20");
  assert.equal(f.get("customer"), "cus_T1");
  assert.equal(f.get("metadata[venda]"), "V-0007");
  assert.equal(f.get("metadata[curto]"), "ABCDEF");
  assert.equal(f.get("metadata[origem]"), "CRM");
  assert.equal(f.get("success_url"), "https://hubtransfer.pt/fr/pagamento/obrigado");
  assert.equal(f.get("cancel_url"), "https://hubtransfer.pt/fr/pagamento/cancelado");
  assert.equal(Number(f.get("expires_at")), AGORA / 1000 + 24 * 3600 - 120, "o link vale 24 h (o máximo da Stripe, com 2 min de folga)");
  assert.equal(f.get("metadata[dl]"), null, "sem desconto, sem prazo");
  const en = new URLSearchParams(formSessao(lerBilhete(bilhete({ L: "EN" }), SEG, AGORA), "ABCDEF", AGORA, ""));
  assert.equal(en.get("success_url"), "https://hubtransfer.pt/pagamento/obrigado");
  assert.equal(en.get("customer"), null);
});

test("criar o link: cliente + sessão na Stripe, devolve o link curto; pedir outra vez reaproveita (nenhuma sessão nova)", async () => {
  const S = stripe(), mem = new Memoria(), b = lerBilhete(bilhete(), SEG, AGORA);
  const l = await criarLink(b, { chave: "rk_test", segredo: SEG, busca: S.busca, agoraMs: AGORA, memoria: mem });
  assert.equal(l.url, "https://hubtransfer.pt/p/" + codigoCurto(SEG, "V-0007", 0));
  assert.equal(l.sessao, "cs_test_N1");
  assert.equal(l.nova, true);
  assert.equal(S.pedidos.filter((p) => p.init.method === "POST").length, 2, "customer + sessão");
  assert.ok(S.pedidos.every((p) => !/payment_links|\/prices|\/products/.test(p.url)));
  const l2 = await criarLink(b, { chave: "rk_test", segredo: SEG, busca: S.busca, agoraMs: AGORA + 5000, memoria: new Memoria() });
  assert.equal(l2.sessao, "cs_test_N1");
  assert.equal(l2.nova, false);
  assert.equal(S.sessoes.length, 1);
});

test("… a Stripe recusa o cliente pré-preenchido → cria sem ele; recusa tudo → erro «stripe»; já paga → «ja_paga»", async () => {
  const b = lerBilhete(bilhete(), SEG, AGORA);
  const S = stripe({ recusaCliente: true });
  const l = await criarLink(b, { chave: "k", segredo: SEG, busca: S.busca, agoraMs: AGORA });
  assert.equal(l.sessao, "cs_test_N1");
  await assert.rejects(criarLink(b, { chave: "k", segredo: SEG, busca: stripe({ recusa: true }).busca, agoraMs: AGORA }), (e) => e.motivo === "stripe");
  const paga = stripe({ sessoes: [{ id: "cs_x", status: "complete", payment_status: "paid", metadata: { venda: "V-0007", k: "0" } }] });
  await assert.rejects(criarLink(b, { chave: "k", segredo: SEG, busca: paga.busca, agoraMs: AGORA }), (e) => e.motivo === "ja_paga");
});

test("a página curta: aberta → a Stripe; paga → «já está feito»; expirada → «expirou» com a venda e a sessão; desconhecida → «expirou»", async () => {
  const cur = codigoCurto(SEG, "V-0007", 0);
  const base = { id: "cs_a", url: "https://checkout.stripe.com/c/pay/cs_a", expires_at: AGORA / 1000 + 3600, metadata: { curto: cur, venda: "V-0007", L: "IT" } };
  const ir = (s, c = cur) => destinoCurto(c, { chave: "k", busca: stripe({ sessoes: s }).busca, agoraMs: AGORA });
  const ab = await ir([{ ...base, status: "open" }]);
  assert.equal(ab.tipo, "stripe");
  assert.equal(ab.url, base.url);
  assert.deepEqual(await ir([{ ...base, status: "complete" }]), { tipo: "pago", L: "IT" });
  assert.deepEqual(await ir([{ ...base, status: "expired", url: null }]), { tipo: "expirado", L: "IT", venda: "V-0007", sessao: "cs_a" });
  assert.equal((await ir([{ ...base, status: "open", expires_at: AGORA / 1000 - 1 }])).tipo, "expirado", "passou a hora");
  assert.deepEqual(await ir([]), { tipo: "expirado", L: null });
  assert.deepEqual(await ir([{ ...base, status: "open" }], "abc"), { tipo: "expirado", L: null }, "código inválido nem pergunta à Stripe");
});

test("os textos da página curta existem nas 5 línguas (expirou, pago, erro)", () => {
  for (const L of ["PT", "EN", "ES", "FR", "IT"]) for (const k of ["expirado", "expiradoSub", "pago", "erro", "tentar"]) assert.ok(TEXTOS_CURTO[L][k].length > 3, L + k);
  assert.equal(TEXTOS_CURTO.PT.expirado, "Este link expirou — peça um novo à sua consultora.");
});

function dep(o = {}) {
  const avisos = [], registos = [], trabalhos = [];
  return {
    d: {
      env: { segredo: SEG, chave: "rk_test", segredoHub: "pagar", urlBackend: "https://gas.invalid/exec", ...(o.env || {}) },
      busca: (o.S || stripe()).busca,
      agoraMs: () => AGORA,
      agendar: (t) => trabalhos.push(t),
      avisar: async (url, corpo) => { avisos.push(corpo); return o.resp ? o.resp.shift() : { ok: true }; },
      registar: (l) => registos.push(l),
    },
    avisos, registos, trabalhos,
  };
}

test("a rota «crmLinkCriar»: sem variáveis → «nao_configurado» (o ecrã usa o backend); bilhete falso → «bilhete»", async () => {
  assert.equal((await acaoLink({ action: "crmLinkCriar", bilhete: bilhete() }, dep({ env: { segredo: "" } }).d)).motivo, "nao_configurado");
  assert.equal((await acaoLink({ action: "crmLinkCriar", bilhete: bilhete() }, dep({ env: { chave: "" } }).d)).motivo, "nao_configurado");
  assert.equal((await acaoLink({ action: "crmLinkCriar", bilhete: bilhete({}, "x") }, dep().d)).motivo, "bilhete");
  assert.equal(linkSiteIndisponivel("nao_configurado"), true);
  assert.equal(linkSiteIndisponivel("bilhete"), true);
  assert.equal(linkSiteIndisponivel("stripe"), false);
});

test("… cria o link, devolve o curto e avisa o backend DEPOIS de responder («vendaLinkCriado» com o segredo); «ocupado» → tenta 2.ª vez", async () => {
  const D = dep({ resp: [{ ok: false, motivo: "ocupado" }, { ok: true }] });
  const r = await acaoLink({ action: "crmLinkCriar", bilhete: bilhete() }, D.d);
  assert.equal(r.ok, true);
  assert.match(r.url, /^https:\/\/hubtransfer\.pt\/p\/[A-Z2-9]{6}$/);
  assert.equal(r.sessao, "cs_test_N1");
  assert.equal(r.expiraEm, "2026-12-09 17:58");
  assert.equal(r.total, 22);
  assert.equal(D.avisos.length, 0, "ainda não: corre depois da resposta");
  for (const t of D.trabalhos) await t();
  assert.equal(D.avisos.length, 2);
  assert.deepEqual(D.avisos[1], { action: "vendaLinkCriado", venda: "V-0007", sessao: "cs_test_N1", curto: r.curto, expira: (AGORA / 1000 + 24 * 3600 - 120) * 1000, k: 0, segredo: "pagar" });
  assert.ok(D.registos.every((l) => !/Ana|33600000123|pagar/.test(l)), "os registos nunca têm o nome, o telefone nem o segredo");
});

test("a rota «crmLinkPago»: a Stripe diz «pago» só para a sessão desta venda", async () => {
  const S = stripe({ sessoes: [{ id: "cs_p", status: "complete", payment_status: "paid", metadata: { venda: "V-0007" } }, { id: "cs_o", status: "complete", payment_status: "paid", metadata: { venda: "V-0001" } }] });
  const D = dep({ S });
  assert.deepEqual(await acaoLink({ action: "crmLinkPago", bilhete: bilhete(), sessao: "cs_p" }, D.d), { ok: true, pago: true, estado: "complete" });
  assert.equal((await acaoLink({ action: "crmLinkPago", bilhete: bilhete(), sessao: "cs_o" }, D.d)).motivo, "sem_link");
});

test("o aviso da Stripe leva a venda ao backend só para os links do site (metadata origem=CRM + curto)", () => {
  const ev = (meta) => ({ id: "evt_1", type: "checkout.session.completed", data: { object: { id: "cs_1", payment_status: "paid", amount_total: 2200, currency: "eur", metadata: meta } } });
  assert.equal(corpoDoEvento(ev({ venda: "V-0007", curto: "ABCDEF", origem: "CRM" }), "s").venda, "V-0007");
  assert.equal(corpoDoEvento(ev({ pedido: "V-0007", hub: "P-0001", carrinho: "K-0001" }), "s").venda, undefined, "o link antigo do backend segue como antes");
});

test("o ecrã: um link que o site acabou de criar fica «link» enquanto o servidor ainda diz «aprovada»", () => {
  const v = { id: "V-0007", estado: "aprovada", servico: "", resumo: "", sugerido: 22, valor: 22, desconto: 0, aprovadoPor: "", carrinho: "", pagamento: "", enviado: false, reenvios: 3 };
  assert.equal(juntarVenda(v, "cs_1", "https://hubtransfer.pt/p/ABCDEF").estado, "link");
  assert.equal(juntarVenda(v, undefined, undefined).estado, "aprovada");
  assert.equal(juntarVenda({ ...v, estado: "expirada" }, "cs_1", "x").estado, "expirada");
  assert.equal(juntarVenda({ ...v, estado: "paga" }, "cs_1", "x").estado, "paga");
});

// ── o desconto só vale até às 23:59 (Lisboa) do dia da venda ──
const DL = Date.UTC(2026, 11, 8, 23, 59, 59); // 08/12 é Inverno: Lisboa = UTC

test("com desconto: a sessão acaba às 23:59 do dia da venda (nunca menos de 31 min, o mínimo da Stripe) e leva o prazo e o preço da tabela", () => {
  const b = lerBilhete(bilhete({ c: 2000, ct: 2200, dl: DL }), SEG, AGORA);
  const f = new URLSearchParams(formSessao(b, "ABCDEF", AGORA, ""));
  assert.equal(Number(f.get("expires_at")), Math.floor(DL / 1000));
  assert.equal(f.get("line_items[0][price_data][unit_amount]"), "2000");
  assert.equal(f.get("metadata[dl]"), String(DL));
  assert.equal(f.get("metadata[ct]"), "2200");
  assert.equal(fimSessao(DL - 10 * 60000, DL), Math.floor(DL / 1000) - 600 + 31 * 60, "às 23:50 a Stripe ainda exige 31 min");
  assert.equal(fimSessao(AGORA), AGORA / 1000 + 24 * 3600 - 120);
});

function sessaoDesconto(o = {}) {
  const cur = codigoCurto(SEG, "V-0007", 0);
  return { id: "cs_d", url: "https://checkout.stripe.com/c/pay/cs_d", status: "open", customer: "cus_T1", expires_at: Math.floor(DL / 1000), locale: "fr",
    metadata: { curto: cur, venda: "V-0007", k: "0", L: "FR", servico: "TRANSFER_IDA", data: "2026-12-12 14:20", ds: "Transfert · 12/12 14:20", dl: String(DL), ct: "2200", origem: "CRM" }, ...o };
}

test("a página curta: antes das 23:59 → a Stripe com desconto; depois → «O desconto expirou» com o preço da tabela (mesmo com a sessão ainda aberta)", async () => {
  const cur = codigoCurto(SEG, "V-0007", 0);
  const antes = await destinoCurto(cur, { chave: "k", busca: stripe({ sessoes: [sessaoDesconto()] }).busca, agoraMs: DL - 60000 });
  assert.equal(antes.tipo, "stripe");
  const depois = await destinoCurto(cur, { chave: "k", busca: stripe({ sessoes: [sessaoDesconto({ status: "expired", url: null })] }).busca, agoraMs: DL + 1000 });
  assert.deepEqual(depois, { tipo: "desconto", L: "FR", venda: "V-0007", sessao: "cs_d", ct: 2200 });
  const aberta = await destinoCurto(cur, { chave: "k", busca: stripe({ sessoes: [sessaoDesconto({ expires_at: Math.floor(DL / 1000) + 1800 })] }).busca, agoraMs: DL + 1000 });
  assert.equal(aberta.tipo, "desconto", "passados os 31 min mínimos da Stripe, o desconto já não vale");
  const paga = await destinoCurto(cur, { chave: "k", busca: stripe({ sessoes: [sessaoDesconto({ status: "complete" })] }).busca, agoraMs: DL + 1000 });
  assert.equal(paga.tipo, "pago", "pago antes das 23:59: vale");
  const semDesc = await destinoCurto(cur, { chave: "k", busca: stripe({ sessoes: [{ ...sessaoDesconto(), expires_at: Math.floor(DL / 1000) + 86000, metadata: { curto: cur, venda: "V-0007", L: "FR" } }] }).busca, agoraMs: DL + 1000 });
  assert.equal(semDesc.tipo, "stripe", "sem desconto o link vale as 24 h normais");
});

test("«Pagar ao preço da tabela»: sessão nova de 22 €, 24 h, o mesmo código curto, marcada «tabela»; outra vez → a mesma; sem desconto vencido → nada", async () => {
  const cur = codigoCurto(SEG, "V-0007", 0);
  const S = stripe({ sessoes: [sessaoDesconto({ status: "expired", url: null })] });
  const t1 = await criarTabela(cur, { chave: "k", busca: S.busca, agoraMs: DL + 60000 });
  assert.equal(t1.nova, true);
  assert.equal(t1.url, "https://hubtransfer.pt/p/" + cur);
  assert.equal(t1.venda, "V-0007");
  const f = new URLSearchParams(S.pedidos.find((p) => p.init.method === "POST").init.body);
  assert.equal(f.get("line_items[0][price_data][unit_amount]"), "2200");
  assert.equal(f.get("metadata[tabela]"), "1");
  assert.equal(f.get("metadata[curto]"), cur);
  assert.equal(f.get("metadata[dl]"), null);
  assert.equal(f.get("locale"), "fr");
  assert.equal(f.get("customer"), "cus_T1", "o mesmo cliente: nome e telefone já escritos");
  assert.equal(Number(f.get("expires_at")), Math.floor((DL + 60000) / 1000) + 24 * 3600 - 120);
  const t2 = await criarTabela(cur, { chave: "k", busca: S.busca, agoraMs: DL + 90000 });
  assert.equal(t2.nova, false);
  assert.equal(t2.sessao, t1.sessao);
  const dep = await destinoCurto(cur, { chave: "k", busca: S.busca, agoraMs: DL + 120000 });
  assert.equal(dep.tipo, "stripe", "o link curto passa a abrir a sessão ao preço da tabela");
  assert.equal(await criarTabela(cur, { chave: "k", busca: stripe({ sessoes: [sessaoDesconto()] }).busca, agoraMs: DL - 60000 }), null, "antes das 23:59 não");
});

test("o aviso da página do desconto, nas 5 línguas, com o preço escrito à maneira de cada língua", () => {
  const nbsp = (x) => x.replace(/\u00a0|\u202f/g, " ");
  const v = (L) => nbsp(TEXTOS_CURTO[L].desconto.replace("{preco}", precoTxt(L, 2200)));
  assert.equal(v("PT"), "O desconto expirou — o valor passa a ser o da tabela: 22,00 €");
  assert.equal(v("EN"), "The discount has expired — the price is now the standard rate: €22.00");
  assert.equal(v("ES"), "El descuento ha caducado: el precio pasa a ser el de tarifa: 22,00 €");
  assert.equal(v("FR"), "La remise a expiré — le prix devient celui du tarif : 22,00 €");
  assert.equal(v("IT"), "Lo sconto è scaduto: il prezzo torna a quello di listino: 22,00 €");
  assert.equal(TEXTOS_CURTO.PT.descontoSub, "O desconto era válido até às 23:59 do dia em que foi oferecido.");
  for (const L of ["PT", "EN", "ES", "FR", "IT"]) assert.match(TEXTOS_CURTO[L].descontoBotao, /\{preco\}/);
});

// ── 14/12: o orçamento rápido — a nota e a viagem vão na sessão; o servidor confere a nota outra vez ──

test("orçamento rápido: a nota (já traduzida) e a viagem vão na sessão; a página lê-as de lá", async () => {
  const st = stripe();
  const corpo = { action: "crmLinkCriar", bilhete: bilhete({ L: "EN", o: "Aeroporto de Lisboa", de: "Hotel Avenida Palace, Lisboa", p: 2, cat: "Sedan", c: 1980, ct: 2200, dl: AGORA + 5 * 3600e3 }),
    nota: "Do aeroporto à porta do seu hotel, junto ao Rossio: o transporte fica tratado.", notaCliente: "From the airport to the door of your hotel, near Rossio: your transfer is taken care of." };
  const d = { env: { segredo: SEG, chave: "rk_test", segredoHub: "", urlBackend: "" }, busca: st.busca, agoraMs: () => AGORA, memoria: new Memoria(), agendar: () => {}, avisar: async () => ({ ok: true }), registar: () => {} };
  const r = await acaoLink(corpo, d);
  assert.equal(r.ok, true);
  assert.equal(r.nota, "foi");
  const m = st.sessoes[0].metadata;
  assert.equal(m.nota, corpo.notaCliente);
  assert.deepEqual([m.o, m.de, m.p, m.cat], ["Aeroporto de Lisboa", "Hotel Avenida Palace, Lisboa", "2", "Sedan"]);
  const pg = paginaDaSessao({ ...st.sessoes[0], amount_total: 1980 });
  assert.deepEqual([pg.cent, pg.tabela, pg.nota, pg.carro, pg.pessoas], [1980, 2200, corpo.notaCliente, "Sedan", 2]);
  assert.ok(pg.ate > AGORA);
  // sem desconto: nada riscado
  assert.equal(paginaDaSessao({ amount_total: 2200, metadata: {} }).tabela, 0);
});

test("orçamento rápido: uma nota que não passa no vigia (preço, outra língua…) não vai — o link sai na mesma", async () => {
  const casos = [
    [{ nota: "O transporte custa 10 euros.", notaCliente: "The transfer costs 10 euros." }, "fora"],
    [{ nota: "O transporte fica tratado.", notaCliente: "Le transfert est réglé." }, "fora"], // a tradução na língua errada (o bilhete é EN)
    [{ nota: "O transporte fica tratado.", notaCliente: "" }, "fora"], // sem tradução: não vai em português
    [{ nota: "O transporte fica tratado, garantido.", notaCliente: "Your transfer is sorted, guaranteed." }, "fora"],
    [{}, "sem"],
  ];
  for (const [extra, esperado] of casos) {
    const st = stripe();
    const d = { env: { segredo: SEG, chave: "rk_test", segredoHub: "", urlBackend: "" }, busca: st.busca, agoraMs: () => AGORA, memoria: new Memoria(), agendar: () => {}, avisar: async () => ({ ok: true }), registar: () => {} };
    const r = await acaoLink({ action: "crmLinkCriar", bilhete: bilhete({ L: "EN" }), ...extra }, d);
    assert.equal(r.ok, true, JSON.stringify(extra));
    assert.equal(r.nota, esperado, JSON.stringify(extra));
    assert.equal(st.sessoes[0].metadata.nota, undefined, JSON.stringify(extra));
  }
});
