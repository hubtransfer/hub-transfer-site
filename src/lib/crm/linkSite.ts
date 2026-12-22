// ───────────────────────────────────────────────────────────────
//  crm/linkSite.ts — o link da venda sai do SITE (08/12, decisão do Junior).
//
//  1. O HUB-Central (CRM_LINK_SITE.js) dá ao ecrã um BILHETE assinado
//     (HMAC-SHA256 com CRM_LINK_SEGREDO) só para vendas aprovadas.
//  2. A rota /api/assistente (acção «crmLinkCriar») confere o bilhete e cria
//     a sessão NORMAL da Stripe (as formas de pagamento activas na conta, a
//     língua do cliente, nome e telefone já escritos) e o LINK CURTO
//     https://hubtransfer.pt/p/XXXXXX — em 1–2 s, sem a tranca do Apps Script.
//  3. A página /p/XXXXXX procura a sessão pelo código (metadata «curto»):
//     aberta → vai para a Stripe; expirada → «Este link expirou…» (5 línguas)
//     e avisa o HUB-Central.
//  O código curto é um HMAC da venda e da versão do link: parece aleatório,
//  não leva dados pessoais e é sempre o mesmo para a mesma sessão.
//  Nada aqui escreve dados pessoais nos registos.
// ───────────────────────────────────────────────────────────────

import { createHmac, timingSafeEqual } from "node:crypto";
import { notaParaPagina } from "../venda/vigia";

export const SITE = "https://hubtransfer.pt";
export const LINGUAS = ["PT", "EN", "ES", "FR", "IT"] as const;
export type Lingua = (typeof LINGUAS)[number];
/** 32 letras e algarismos sem os que se confundem (I, O, 0, 1). */
export const ALFABETO = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const CURTO_RE = /^[A-HJ-NP-Z2-9]{6}$/;
/** O link vale 24 h (o máximo da Stripe; 2 min de folga para a Stripe aceitar). Com desconto, só até às 23:59 do dia da venda. */
export const HORAS_MAX = 24;
export const FOLGA_S = 120;
/** A Stripe só aceita sessões com pelo menos 30 min. */
export const MIN_S = 31 * 60;

/** O bilhete, como o backend o assina (CRM_LINK_SITE.js · hubCrmlBilhete_). */
export interface Bilhete {
  v: string; // V-0001 (CRM) ou H-0001 (portal do hotel, 18/12)
  c: number; // cêntimos
  L: Lingua;
  n: string; // o primeiro nome (para a mensagem)
  nc: string; // o nome completo (para a Stripe)
  t: string; // o telefone, só algarismos
  s: string; // o serviço
  d: string; // «2026-12-12 14:20»
  k: number; // a versão do link (sobe quando expira)
  x: number; // horas de validade
  e: number; // o bilhete vale até (ms)
  ds?: string; // a descrição na página da Stripe (na língua do cliente)
  dl?: number; // com desconto: o desconto vale até (ms) — as 23:59 de Lisboa do dia da venda
  ct?: number; // com desconto: o preço da tabela (cêntimos), o que vale depois do prazo
  // 14/12 (orçamento rápido; pedido ao backend em _pedidos/2026-12-14-orcamento-rapido.md): a viagem para a página do orçamento.
  // Sem eles a página mostra só a descrição (ds). Nunca o nome nem o telefone.
  o?: string; // a recolha («Aeroporto de Lisboa»)
  de?: string; // o destino («Hotel Avenida Palace, Lisboa»)
  p?: number; // pessoas
  cat?: string; // o carro («Sedan»)
  // 18/12 (portal do hotel, _pedidos/2026-12-17-portal-hotel-lioz-backend.md): o bilhete de uma reserva H-… traz o: "HOTEL"
  // (a origem, não a recolha) e h: o código do hotel ("LIOZ").
  h?: string;
}

/** 18/12: a reserva do portal do hotel (H-0001…), o mesmo bilhete do CRM com «o: HOTEL». */
export const VENDA_HOTEL_RE = /^H-\d{4,}$/;
export const ehBilheteHotel = (b: Pick<Bilhete, "v">) => VENDA_HOTEL_RE.test(String(b.v));

export const linguaDe = (L: unknown): Lingua => {
  const l = String(L || "").toUpperCase().slice(0, 2);
  return (LINGUAS as readonly string[]).includes(l) ? (l as Lingua) : "EN";
};

const hexIgual = (a: string, b: string) => {
  const x = Buffer.from(a, "utf8"), y = Buffer.from(b, "utf8");
  return x.length === y.length && x.length > 0 && timingSafeEqual(x, y);
};

/** Confere a assinatura e a validade; null = bilhete falso, estragado ou vencido. */
export function lerBilhete(bilhete: unknown, segredo: string, agoraMs: number): Bilhete | null {
  if (!segredo || typeof bilhete !== "string" || bilhete.length > 4000) return null;
  const i = bilhete.lastIndexOf(".");
  if (i <= 0) return null;
  const corpo = bilhete.slice(0, i), assin = bilhete.slice(i + 1);
  if (!/^[A-Za-z0-9_-]+$/.test(corpo) || !/^[0-9a-f]{64}$/.test(assin)) return null;
  if (!hexIgual(createHmac("sha256", segredo).update(corpo, "utf8").digest("hex"), assin)) return null;
  let o: Bilhete;
  try {
    o = JSON.parse(Buffer.from(corpo.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8")) as Bilhete;
  } catch {
    return null;
  }
  const hotel = !!o && VENDA_HOTEL_RE.test(String(o.v));
  if (!o || !(/^V-\d{4}$/.test(String(o.v)) || hotel) || !(Number(o.e) > agoraMs)) return null;
  // o hotel aceita os telefones que o backend aceita (8 a 15 algarismos, com o indicativo)
  if (!Number.isInteger(o.c) || o.c < 50 || !(hotel ? /^\d{8,15}$/ : /^\d{10,15}$/).test(String(o.t))) return null;
  return { ...o, L: linguaDe(o.L), k: Number(o.k) || 0, x: Number(o.x) || HORAS_MAX };
}

/** O código curto da venda V na versão k: 6 caracteres do ALFABETO, tirados de um HMAC. */
export function codigoCurto(segredo: string, venda: string, k: number): string {
  const h = createHmac("sha256", segredo).update(`curto:${venda}:${k}`, "utf8").digest();
  let s = "";
  for (let i = 0; i < 6; i++) s += ALFABETO[h[i] % 32];
  return s;
}

export const urlCurto = (curto: string) => `${SITE}/p/${curto}`;

const prefixo = (L: Lingua) => (L === "EN" ? "" : "/" + L.toLowerCase());
const LOCALE: Record<Lingua, string> = { PT: "pt", EN: "en", ES: "es", FR: "fr", IT: "it" };

/** Quando a sessão acaba (s): 24 h; com desconto, às 23:59 do dia da venda (mas nunca menos de 31 min, o mínimo da Stripe). */
export function fimSessao(agoraMs: number, dl?: number): number {
  const agora = Math.floor(agoraMs / 1000), max = agora + HORAS_MAX * 3600 - FOLGA_S;
  if (!dl) return max;
  return Math.min(max, Math.max(Math.floor(dl / 1000), agora + MIN_S));
}

/** O formulário da sessão de pagamento (sem «payment_method_types»: a Stripe mostra todas as formas activas na conta).
 *  tabela = o link ao preço da tabela, pedido na página curta depois de o desconto expirar. */
export function formSessao(b: Bilhete, curto: string, agoraMs: number, cliente: string, tabela = false, nota = ""): string {
  const f = new URLSearchParams();
  f.set("mode", "payment");
  f.set("locale", LOCALE[b.L]);
  f.set("client_reference_id", b.v);
  f.set("expires_at", String(fimSessao(agoraMs, tabela ? undefined : b.dl)));
  f.set("success_url", `${SITE}${prefixo(b.L)}/pagamento/obrigado`);
  f.set("cancel_url", `${SITE}${prefixo(b.L)}/pagamento/cancelado`);
  f.set("line_items[0][quantity]", "1");
  f.set("line_items[0][price_data][currency]", "eur");
  f.set("line_items[0][price_data][unit_amount]", String(b.c));
  f.set("line_items[0][price_data][product_data][name]", (b.ds || b.s || "HUB Transfer").slice(0, 120));
  // 18/12: a reserva do hotel (H-…) vai com origem «HOTEL» — é por ela que o webhook manda a venda ao backend
  const hotel = ehBilheteHotel(b);
  const meta: Record<string, string> = { venda: b.v, curto, k: String(b.k), origem: hotel ? "HOTEL" : "CRM", L: b.L, servico: b.s, data: b.d, ds: (b.ds || "").slice(0, 120) };
  if (hotel && b.h) meta.hotel = String(b.h).slice(0, 20);
  // 14/12: a viagem e a nota da página do orçamento (a Stripe aceita até 500 caracteres por valor)
  if (b.o && !hotel) meta.o = String(b.o).slice(0, 120);
  if (b.de) meta.de = String(b.de).slice(0, 120);
  if (Number(b.p) > 0) meta.p = String(Math.round(Number(b.p)));
  if (b.cat) meta.cat = String(b.cat).slice(0, 20);
  if (nota) meta.nota = nota.slice(0, 400);
  if (tabela) meta.tabela = "1";
  else if (b.dl && b.ct) {
    meta.dl = String(b.dl);
    meta.ct = String(b.ct);
  }
  for (const [k, v] of Object.entries(meta)) {
    f.set(`metadata[${k}]`, v);
    f.set(`payment_intent_data[metadata][${k}]`, v);
  }
  if (cliente) {
    f.set("customer", cliente);
    f.set("phone_number_collection[enabled]", "true");
  }
  return f.toString();
}

// ── A Stripe (com fetch injectável, para os testes) ──────────────

export type Busca = (url: string, init: RequestInit) => Promise<Response>;
export interface SessaoStripe {
  id: string;
  url?: string | null;
  status?: string;
  payment_status?: string;
  expires_at?: number;
  amount_total?: number | null;
  metadata?: Record<string, string> | null;
  locale?: string | null;
  customer?: string | null;
}

const API = "https://api.stripe.com/v1";
const cab = (chave: string, extra?: Record<string, string>) => ({
  Authorization: `Bearer ${chave}`,
  "Content-Type": "application/x-www-form-urlencoded",
  ...(extra || {}),
});

async function json(r: Response): Promise<Record<string, unknown>> {
  try {
    return (await r.json()) as Record<string, unknown>;
  } catch {
    return {};
  }
}

/** As sessões das últimas `horas`, a mais recente primeiro (até 5 páginas de 100). */
export async function sessoesRecentes(chave: string, busca: Busca, agoraMs: number, horas = 25): Promise<SessaoStripe[]> {
  const desde = Math.floor(agoraMs / 1000) - horas * 3600;
  const out: SessaoStripe[] = [];
  let depois = "";
  for (let p = 0; p < 5; p++) {
    const q = new URLSearchParams({ limit: "100", "created[gte]": String(desde) });
    if (depois) q.set("starting_after", depois);
    const r = await busca(`${API}/checkout/sessions?${q}`, { method: "GET", headers: cab(chave), cache: "no-store", signal: AbortSignal.timeout(8000) });
    if (!r.ok) throw new Error(`stripe ${r.status}`);
    const j = await json(r);
    const lista = (Array.isArray(j.data) ? j.data : []) as SessaoStripe[];
    out.push(...lista);
    if (!j.has_more || !lista.length) break;
    depois = lista[lista.length - 1].id;
  }
  return out;
}

export async function sessaoPorId(chave: string, busca: Busca, id: string): Promise<SessaoStripe | null> {
  if (!/^cs_[A-Za-z0-9_]+$/.test(id)) return null;
  const r = await busca(`${API}/checkout/sessions/${encodeURIComponent(id)}`, { method: "GET", headers: cab(chave), cache: "no-store", signal: AbortSignal.timeout(8000) });
  if (!r.ok) return null;
  return (await json(r)) as unknown as SessaoStripe;
}

/** Uma memória curta por instância (venda:k → sessão; código → sessão), para não perguntar à Stripe a cada clique. */
export class Memoria {
  private m = new Map<string, { s: SessaoStripe; ate: number }>();
  get(k: string, agoraMs: number) {
    const x = this.m.get(k);
    if (!x || x.ate < agoraMs) return null;
    return x.s;
  }
  set(k: string, s: SessaoStripe, agoraMs: number, ms = 10 * 60000) {
    this.m.set(k, { s, ate: agoraMs + ms });
    if (this.m.size > 500) this.m.delete(this.m.keys().next().value as string);
  }
}

export interface LinkCriado {
  url: string; // o link curto
  curto: string;
  sessao: string;
  expiraMs: number;
}

/** O cliente da Stripe (nome e telefone já escritos na página); "" se falhar. Nunca lança. */
async function criarCliente(b: Bilhete, o: { chave: string; busca: Busca }): Promise<string> {
  try {
    const fc = new URLSearchParams({ name: b.nc || b.n || "", phone: "+" + b.t, "metadata[venda]": b.v });
    const rc = await o.busca(`${API}/customers`, { method: "POST", headers: cab(o.chave, { "Idempotency-Key": `crm-cus-${b.v}-${b.k}` }), body: fc.toString(), cache: "no-store", signal: AbortSignal.timeout(8000) });
    const jc = await json(rc);
    return rc.ok && typeof jc.id === "string" ? jc.id : "";
  } catch {
    return "";
  }
}

/** Cria (ou reaproveita) a sessão da Stripe desta venda e versão. Lança se a Stripe recusar. */
export async function criarLink(b: Bilhete, o: { chave: string; segredo: string; busca: Busca; agoraMs: number; memoria?: Memoria; nota?: string }): Promise<LinkCriado & { nova: boolean }> {
  const curto = codigoCurto(o.segredo, b.v, b.k);
  const chaveMem = `${b.v}:${b.k}`;
  const daSessao = (s: SessaoStripe, nova: boolean) => ({ url: urlCurto(curto), curto, sessao: s.id, expiraMs: Number(s.expires_at || 0) * 1000, nova });
  // 1. já existe? (o mesmo link pedido duas vezes, ou outra instância)
  const mem = o.memoria?.get(chaveMem, o.agoraMs);
  if (mem && mem.status === "open") return daSessao(mem, false);
  // 22/12: o cliente da Stripe pede-se ao mesmo tempo que a procura (tem Idempotency-Key: repetido, é o mesmo cliente); a sessão só se
  // cria depois de saber que ainda não há nenhuma
  const pedidoCliente = criarCliente(b, o);
  const ja = (await sessoesRecentes(o.chave, o.busca, o.agoraMs)).find((s) => s.metadata?.venda === b.v && s.metadata?.k === String(b.k));
  if (ja && ja.status === "open") {
    o.memoria?.set(chaveMem, ja, o.agoraMs);
    o.memoria?.set(`curto:${curto}`, ja, o.agoraMs);
    return daSessao(ja, false);
  }
  if (ja && ja.status === "complete") throw Object.assign(new Error("ja_paga"), { motivo: "ja_paga" });
  // 2. o cliente da Stripe (nome e telefone já escritos na página); se falhar, segue sem ele
  const cliente = await pedidoCliente;
  // 3. a sessão (com o cliente; se a Stripe o recusar, sem ele)
  const pedir = async (cli: string) => {
    const r = await o.busca(`${API}/checkout/sessions`, {
      method: "POST",
      headers: cab(o.chave, { "Idempotency-Key": `crm-ses-${b.v}-${b.k}-${Math.floor(o.agoraMs / 60000)}${cli ? "-c" : ""}` }),
      body: formSessao(b, curto, o.agoraMs, cli, false, o.nota || ""),
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });
    return { r, j: await json(r) };
  };
  let { r, j } = await pedir(cliente);
  if (cliente && (!r.ok || typeof j.id !== "string")) ({ r, j } = await pedir(""));
  if (!r.ok || typeof j.id !== "string" || typeof j.url !== "string") throw Object.assign(new Error(`stripe ${r.status}`), { motivo: "stripe" });
  const s = j as unknown as SessaoStripe;
  o.memoria?.set(chaveMem, s, o.agoraMs);
  o.memoria?.set(`curto:${curto}`, s, o.agoraMs);
  return daSessao(s, true);
}

/** 14/12: o que a página do orçamento mostra (tudo vem da sessão da Stripe; nada pessoal). */
export interface PaginaOrcamento {
  /** o que se paga (cêntimos) */
  cent: number;
  /** com desconto: o preço da tabela (cêntimos), riscado; 0 = sem desconto */
  tabela: number;
  /** com desconto: até quando vale (ms) */
  ate: number;
  /** a descrição da venda (ds) e a data («2026-12-15 10:30») */
  ds: string;
  data: string;
  origem: string;
  destino: string;
  pessoas: number;
  carro: string;
  /** a nota, já na língua do cliente e conferida pelo vigia ("" = sem nota) */
  nota: string;
}

export function paginaDaSessao(s: SessaoStripe): PaginaOrcamento {
  const m = s.metadata || {};
  const ct = Number(m.ct) || 0, cent = Number(s.amount_total) || 0;
  return {
    cent,
    tabela: ct > cent ? ct : 0,
    ate: ct > cent ? Number(m.dl) || 0 : 0,
    ds: String(m.ds || ""),
    data: String(m.data || ""),
    origem: String(m.o || ""),
    destino: String(m.de || ""),
    pessoas: Number(m.p) || 0,
    carro: String(m.cat || ""),
    nota: String(m.nota || ""),
  };
}

export type Destino =
  | { tipo: "stripe"; url: string; L: Lingua; pagina: PaginaOrcamento }
  | { tipo: "pago"; L: Lingua }
  | { tipo: "expirado"; L: Lingua | null; venda?: string; sessao?: string }
  | { tipo: "desconto"; L: Lingua; venda: string; sessao: string; ct: number };

/** O desconto desta sessão já passou do prazo? (só nas sessões com desconto, não pagas) */
const descontoVencido = (s: SessaoStripe, agoraMs: number) =>
  s.metadata?.tabela !== "1" && Number(s.metadata?.dl) > 0 && Number(s.metadata?.ct) >= 50 && agoraMs > Number(s.metadata?.dl) && s.status !== "complete";

/** Para onde vai o link curto. A sessão mais recente com esse código manda. */
export async function destinoCurto(curto: string, o: { chave: string; busca: Busca; agoraMs: number; memoria?: Memoria }): Promise<Destino> {
  if (!CURTO_RE.test(curto)) return { tipo: "expirado", L: null };
  let s = o.memoria?.get(`curto:${curto}`, o.agoraMs) || null;
  if (!s) {
    s = (await sessoesRecentes(o.chave, o.busca, o.agoraMs)).find((x) => x.metadata?.curto === curto) || null;
    if (s) o.memoria?.set(`curto:${curto}`, s, o.agoraMs, 60000);
  }
  if (!s) return { tipo: "expirado", L: null };
  const L = linguaDe(s.metadata?.L || s.locale);
  if (descontoVencido(s, o.agoraMs)) return { tipo: "desconto", L, venda: String(s.metadata?.venda || ""), sessao: s.id, ct: Number(s.metadata?.ct) };
  const aberta = s.status === "open" && !!s.url && !(s.expires_at && s.expires_at * 1000 <= o.agoraMs);
  if (aberta) return { tipo: "stripe", url: String(s.url), L, pagina: paginaDaSessao(s) };
  if (s.status === "complete") return { tipo: "pago", L };
  return { tipo: "expirado", L, venda: s.metadata?.venda, sessao: s.id };
}

/** O botão «Pagar ao preço da tabela» da página curta: uma sessão nova (o mesmo código curto) ao preço da tabela.
 *  Só depois de o desconto expirar; carregar duas vezes reaproveita a mesma sessão. null = não é o caso (o link não tinha desconto, etc.). */
export async function criarTabela(curto: string, o: { chave: string; busca: Busca; agoraMs: number; memoria?: Memoria }): Promise<(LinkCriado & { venda: string; k: number; nova: boolean; stripe: string }) | null> {
  if (!CURTO_RE.test(curto)) return null;
  const doCodigo = (await sessoesRecentes(o.chave, o.busca, o.agoraMs)).filter((x) => x.metadata?.curto === curto);
  const ja = doCodigo.find((x) => x.metadata?.tabela === "1" && x.status === "open" && x.url);
  if (ja) return { url: urlCurto(curto), curto, sessao: ja.id, expiraMs: Number(ja.expires_at || 0) * 1000, venda: String(ja.metadata?.venda), k: Number(ja.metadata?.k) || 0, nova: false, stripe: String(ja.url) };
  const s = doCodigo.find((x) => x.metadata?.tabela !== "1");
  if (!s || !descontoVencido(s, o.agoraMs)) return null;
  const m = s.metadata || {};
  const b: Bilhete = { v: String(m.venda), c: Number(m.ct), L: linguaDe(m.L || s.locale), n: "", nc: "", t: "", s: String(m.servico || ""), d: String(m.data || ""), k: Number(m.k) || 0, x: HORAS_MAX, e: 0, ds: m.ds || undefined,
    o: m.o || undefined, de: m.de || undefined, p: Number(m.p) || undefined, cat: m.cat || undefined };
  const pedir = async (cli: string) => {
    const r = await o.busca(`${API}/checkout/sessions`, {
      method: "POST",
      headers: cab(o.chave, { "Idempotency-Key": `crm-tab-${b.v}-${b.k}-${Math.floor(o.agoraMs / 60000)}${cli ? "-c" : ""}` }),
      body: formSessao(b, curto, o.agoraMs, cli, true, m.nota || ""),
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });
    return { r, j: await json(r) };
  };
  const cli = typeof s.customer === "string" ? s.customer : "";
  let { r, j } = await pedir(cli);
  if (cli && (!r.ok || typeof j.id !== "string")) ({ r, j } = await pedir(""));
  if (!r.ok || typeof j.id !== "string" || typeof j.url !== "string") throw Object.assign(new Error(`stripe ${r.status}`), { motivo: "stripe" });
  const nova = j as unknown as SessaoStripe;
  o.memoria?.set(`curto:${curto}`, nova, o.agoraMs, 60000);
  return { url: urlCurto(curto), curto, sessao: nova.id, expiraMs: Number(nova.expires_at || 0) * 1000, venda: b.v, k: b.k, nova: true, stripe: String(nova.url) };
}

/** O preço como o cliente o lê, na língua dele («22,00 €», «€22.00»). */
export function precoTxt(L: Lingua, cent: number): string {
  const loc: Record<Lingua, string> = { PT: "pt-PT", EN: "en-IE", ES: "es-ES", FR: "fr-FR", IT: "it-IT" };
  return new Intl.NumberFormat(loc[L], { style: "currency", currency: "EUR" }).format(cent / 100);
}

/** A língua da página curta quando não há sessão: a do browser, dentro das 5; senão inglês. */
export function linguaDoBrowser(acceptLanguage: string | null): Lingua {
  for (const parte of String(acceptLanguage || "").split(",")) {
    const l = parte.trim().slice(0, 2).toUpperCase();
    if ((LINGUAS as readonly string[]).includes(l)) return l as Lingua;
  }
  return "EN";
}

// ── As acções da rota /api/assistente: «crmLinkCriar» {bilhete} e «crmLinkPago» {bilhete, sessao} ──
// O bilhete assinado pelo HUB-Central é a autorização (só o ecrã de uma assistente com crachá o recebe).

export const ACCOES_LINK = new Set(["crmLinkCriar", "crmLinkPago"]);

export interface AmbienteLink {
  /** CRM_LINK_SEGREDO (o mesmo valor da propriedade no HUB-Central) */
  segredo: string;
  /** STRIPE_SECRET_KEY (a chave restrita rk_… da Stripe) */
  chave: string;
  /** HIBRIDO_PAGAR_SEGREDO, para avisar o HUB-Central */
  segredoHub: string;
  urlBackend: string;
}

export interface DepLink {
  env: AmbienteLink;
  busca: Busca;
  agoraMs: () => number;
  memoria?: Memoria;
  /** corre depois de responder (na rota: after() do Next) */
  agendar: (trabalho: () => Promise<void>) => void;
  /** POST JSON ao HUB-Central */
  avisar: (url: string, corpo: Record<string, unknown>) => Promise<{ ok?: boolean; motivo?: string } | null>;
  registar: (linha: string) => void;
}

export type RespostaLinkSite = Record<string, unknown> & { ok: boolean };

/** Avisa o HUB-Central (2 tentativas: a venda pode estar ocupada uns segundos). */
export function avisarBackend(d: DepLink, corpo: Record<string, unknown>, rotulo: string) {
  if (!d.env.segredoHub) {
    d.registar(`🔗 ${rotulo}: falta HIBRIDO_PAGAR_SEGREDO (o backend fica a saber pelo envio ou pela volta)`);
    return;
  }
  d.agendar(async () => {
    for (let i = 0; i < 2; i++) {
      try {
        const r = await d.avisar(d.env.urlBackend, { ...corpo, segredo: d.env.segredoHub });
        if (r?.ok) {
          d.registar(`🔗 ${rotulo} → backend ok`);
          return;
        }
        d.registar(`🔗 ${rotulo} → backend recusou (${String(r?.motivo || "?").slice(0, 40)})`);
        if (r?.motivo !== "ocupado") return;
      } catch (e) {
        d.registar(`🔗 ${rotulo} → backend falhou (${e instanceof Error ? e.name : "erro"})`);
      }
    }
  });
}

export async function acaoLink(corpo: Record<string, unknown>, d: DepLink): Promise<RespostaLinkSite> {
  const { env } = d;
  if (!env.segredo || !env.chave) return { ok: false, motivo: "nao_configurado" };
  const agora = d.agoraMs();
  const b = lerBilhete(corpo.bilhete, env.segredo, agora);
  if (!b) return { ok: false, motivo: "bilhete" };

  if (corpo.action === "crmLinkPago") {
    const s = await sessaoPorId(env.chave, d.busca, String(corpo.sessao || "")).catch(() => null);
    if (!s || s.metadata?.venda !== b.v) return { ok: false, motivo: "sem_link" };
    return { ok: true, pago: s.payment_status === "paid", estado: s.status || "" };
  }

  try {
    // 14/12: a nota do orçamento rápido — o servidor confere-a outra vez (vigia); se não passar, o link sai sem ela
    const nota = corpo.nota ? notaParaPagina(corpo.nota, corpo.notaCliente, b.L) : "";
    const l = await criarLink(b, { chave: env.chave, segredo: env.segredo, busca: d.busca, agoraMs: agora, memoria: d.memoria, nota });
    d.registar(`🔗 link ${b.v} (n.º ${b.k}) ${l.nova ? "criado" : "reaproveitado"} · ses ${l.sessao.slice(0, 8)}… · /p/${l.curto}`);
    avisarBackend(d, { action: "vendaLinkCriado", venda: b.v, sessao: l.sessao, curto: l.curto, expira: l.expiraMs, k: b.k }, `link criado ${b.v}`);
    const exp = new Date(l.expiraMs);
    // a hora de Lisboa, como o backend a escreve («2026-12-08 18:30»)
    const lis = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Lisbon", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(exp);
    const g = (t: string) => lis.find((x) => x.type === t)?.value || "";
    const expiraEm = l.expiraMs ? `${g("year")}-${g("month")}-${g("day")} ${g("hour")}:${g("minute")}` : "";
    return { ok: true, url: l.url, curto: l.curto, sessao: l.sessao, expiraEm, total: b.c / 100, nota: !corpo.nota ? "sem" : nota ? (l.nova ? "foi" : "ja_havia_link") : "fora" };
  } catch (e) {
    const motivo = (e as { motivo?: string })?.motivo;
    if (motivo === "ja_paga") return { ok: false, motivo: "ja_paga" };
    const tempo = e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError");
    d.registar(`🔗 link ${b.v}: a Stripe ${tempo ? "demorou" : "recusou"} (${e instanceof Error ? e.message.slice(0, 40) : "erro"})`);
    return { ok: false, motivo: tempo ? "tempo" : "stripe", message: tempo ? undefined : "A Stripe recusou o link. Tente outra vez daqui a pouco." };
  }
}

// ── Os textos da página curta (5 línguas; aprovados pelo Junior antes do commit) ──
export const TEXTOS_CURTO: Record<Lingua, { expirado: string; expiradoSub: string; pago: string; erro: string; tentar: string; titulo: string; desconto: string; descontoSub: string; descontoBotao: string }> = {
  PT: {
    titulo: "Pagamento · HUB Transfer",
    expirado: "Este link expirou — peça um novo à sua consultora.",
    expiradoSub: "Por segurança, cada link de pagamento só vale durante algumas horas.",
    pago: "Este pagamento já está feito. Obrigado!",
    erro: "Não conseguimos abrir a página de pagamento. Tente daqui a um minuto.",
    tentar: "Tentar outra vez",
    desconto: "O desconto expirou — o valor passa a ser o da tabela: {preco}",
    descontoSub: "O desconto era válido até às 23:59 do dia em que foi oferecido.",
    descontoBotao: "Pagar {preco}",
  },
  EN: {
    titulo: "Payment · HUB Transfer",
    expirado: "This link has expired — please ask your consultant for a new one.",
    expiradoSub: "For your security, each payment link is only valid for a few hours.",
    pago: "This payment has already been made. Thank you!",
    erro: "We couldn't open the payment page. Please try again in a minute.",
    tentar: "Try again",
    desconto: "The discount has expired — the price is now the standard rate: {preco}",
    descontoSub: "The discount was valid until 23:59 on the day it was offered.",
    descontoBotao: "Pay {preco}",
  },
  ES: {
    titulo: "Pago · HUB Transfer",
    expirado: "Este enlace ha caducado: pida uno nuevo a su asesora.",
    expiradoSub: "Por seguridad, cada enlace de pago solo es válido durante unas horas.",
    pago: "Este pago ya está hecho. ¡Gracias!",
    erro: "No hemos podido abrir la página de pago. Inténtelo de nuevo en un minuto.",
    tentar: "Intentar de nuevo",
    desconto: "El descuento ha caducado: el precio pasa a ser el de tarifa: {preco}",
    descontoSub: "El descuento era válido hasta las 23:59 del día en que se ofreció.",
    descontoBotao: "Pagar {preco}",
  },
  FR: {
    titulo: "Paiement · HUB Transfer",
    expirado: "Ce lien a expiré — demandez-en un nouveau à votre conseillère.",
    expiradoSub: "Pour votre sécurité, chaque lien de paiement n'est valable que quelques heures.",
    pago: "Ce paiement a déjà été effectué. Merci !",
    erro: "Nous n'avons pas pu ouvrir la page de paiement. Réessayez dans une minute.",
    tentar: "Réessayer",
    desconto: "La remise a expiré — le prix devient celui du tarif : {preco}",
    descontoSub: "La remise était valable jusqu'à 23 h 59 le jour où elle a été proposée.",
    descontoBotao: "Payer {preco}",
  },
  IT: {
    titulo: "Pagamento · HUB Transfer",
    expirado: "Questo link è scaduto: ne chieda uno nuovo alla sua consulente.",
    expiradoSub: "Per sicurezza, ogni link di pagamento è valido solo per alcune ore.",
    pago: "Questo pagamento è già stato effettuato. Grazie!",
    erro: "Non siamo riusciti ad aprire la pagina di pagamento. Riprovi tra un minuto.",
    tentar: "Riprova",
    desconto: "Lo sconto è scaduto: il prezzo torna a quello di listino: {preco}",
    descontoSub: "Lo sconto era valido fino alle 23:59 del giorno in cui è stato offerto.",
    descontoBotao: "Paga {preco}",
  },
};
