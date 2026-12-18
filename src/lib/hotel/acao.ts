// ───────────────────────────────────────────────────────────────
//  hotel/acao.ts — o portal do hotel (Lioz) fala com esta lógica pela rota /api/hotel (18/12).
//  Contrato: _pedidos/2026-12-17-portal-hotel-lioz-backend.md
//
//  1. Só passam as acções «hotel…» do contrato; o crachá (papel hotel) segue para o HUB-Central, que decide tudo.
//  2. hotelReservar / hotelNovoLink com «bilhete» → o link sai do SITE, como no CRM (crm/linkSite.ts · acaoLink):
//     a sessão da Stripe, o /p/XXXXXX e o aviso vendaLinkCriado (é aí que o backend envia o WhatsApp ao hóspede).
//  3. O bilhete nunca volta ao browser: a resposta leva o link já feito (para o QR) ou o motivo de não haver link.
//  Nada do corpo é escrito nos registos (nomes e telefones nunca aparecem nos logs da Vercel).
// ───────────────────────────────────────────────────────────────

export const ACCOES_HOTEL = new Set(["hotelCotar", "hotelReservar", "hotelReservas", "hotelBalcao", "hotelNovoLink"]);
/** As acções cuja resposta pode trazer um bilhete (o link a criar). */
export const ACCOES_COM_LINK = new Set(["hotelReservar", "hotelNovoLink"]);
export const MAX_CORPO_HOTEL = 8_000;

export type RespostaHotel = Record<string, unknown> & { ok: boolean };

export interface DepHotel {
  /** POST JSON ao HUB-Central; devolve o JSON (ou lança). */
  backend: (corpo: Record<string, unknown>) => Promise<Record<string, unknown>>;
  /** Cria o link a partir do bilhete (na rota: acaoLink de crm/linkSite.ts, acção crmLinkCriar). */
  criarLink: (bilhete: string) => Promise<Record<string, unknown> & { ok: boolean }>;
  registar: (linha: string) => void;
}

/** Confere o pedido do browser. null = pode seguir. */
export function pedidoInvalido(corpo: unknown): string | null {
  if (!corpo || typeof corpo !== "object" || Array.isArray(corpo)) return "pedido_invalido";
  const c = corpo as Record<string, unknown>;
  if (!ACCOES_HOTEL.has(String(c.action))) return "pedido_invalido";
  if (typeof c.cracha !== "string" || !c.cracha.trim()) return "cracha";
  // o bilhete só nasce no backend: um bilhete vindo do browser nunca segue
  if ("bilhete" in c) return "pedido_invalido";
  return null;
}

export async function acaoHotel(corpo: Record<string, unknown>, d: DepHotel): Promise<RespostaHotel> {
  const inval = pedidoInvalido(corpo);
  if (inval) return { ok: false, motivo: inval };
  const accao = String(corpo.action);
  let r: Record<string, unknown>;
  try {
    r = await d.backend(corpo);
  } catch (e) {
    const tempo = e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError");
    d.registar(`🏨 ${accao}: ${tempo ? "o HUB-Central demorou demais" : "sem ligação ao HUB-Central"}`);
    return { ok: false, motivo: tempo ? "tempo" : "rede" };
  }
  if (!r || typeof r !== "object") return { ok: false, motivo: "rede" };
  const out: RespostaHotel = { ...r, ok: r.ok === true };
  const bilhete = typeof r.bilhete === "string" ? r.bilhete : "";
  delete out.bilhete;
  if (!out.ok || !ACCOES_COM_LINK.has(accao) || !bilhete) return out;

  let l: Record<string, unknown> & { ok: boolean };
  try {
    l = await d.criarLink(bilhete);
  } catch {
    l = { ok: false, motivo: "stripe" };
  }
  if (l.ok && typeof l.url === "string") {
    const expiraEm = typeof l.expiraEm === "string" ? l.expiraEm : "";
    out.link = { url: l.url, expiraEm };
    const res = out.reserva as Record<string, unknown> | undefined;
    if (res && typeof res === "object") out.reserva = { ...res, link: l.url, expiraEm };
  } else {
    out.linkErro = String(l.motivo || "stripe");
  }
  return out;
}
