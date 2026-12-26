// ───────────────────────────────────────────────────────────────
//  crm/orcamentoCliente.ts — «Fazer orçamento» a um cliente da fila
//  (15/12, pedido do Junior). PURO: o que o orçamento traz já
//  preenchido e o aviso curto do que o cliente já tem marcado.
//  Os campos chegada/reservadas vêm do backend
//  (_pedidos/2026-12-15-orcamento-cliente-da-fila.md); sem eles,
//  usa-se o que o cartão já traz (tipoViagem, voltaEm).
// ───────────────────────────────────────────────────────────────

import type { Cartao } from "./crm";

export interface ChegadaCliente {
  em?: string;
  /** para onde o levámos (a coluna J), tal como está escrito */
  destino?: string;
  pessoas?: number | string;
}

export interface Reservada {
  tipo?: string;
  em?: string;
  de?: string;
  para?: string;
}

/** O que o orçamento traz preenchido além do nome, telefone e língua (que vêm sempre). null = em branco. */
export interface Preenchido {
  /** o hotel ou a morada onde o deixámos (texto; o ecrã procura-o no Google) */
  deTexto: string;
  /** o «Para» é o Aeroporto */
  paraAeroporto: boolean;
  pessoas: number;
}

type CartaoOrc = Cartao & { chegada?: ChegadaCliente | null; reservadas?: Reservada[] | null; regressoAeroporto?: string };

const ehPartida = (r: Reservada) => String(r.tipo || "").toUpperCase() === "PARTIDA";

/** «2026-12-18 10:00» → «18/12 às 10:00» (sem hora: «18/12»). */
export function diaAsHora(s: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}:\d{2}))?/.exec(String(s || ""));
  return m ? `${m[3]}/${m[2]}${m[4] ? ` às ${m[4]}` : ""}` : String(s || "");
}

/** As viagens marcadas: as do backend (reservadas) ou, sem elas, a volta do voltaEm. */
export function marcadas(c: CartaoOrc): Reservada[] {
  const r = Array.isArray(c.reservadas) ? c.reservadas.filter((x) => x && x.em) : [];
  if (r.length) return r;
  return c.voltaEm ? [{ tipo: "PARTIDA", em: c.voltaEm }] : [];
}

const NOME_TIPO: Record<string, string> = { PARTIDA: "a volta", CHEGADA: "a chegada", TOUR: "um passeio", TRANSFER: "um transfer" };

/** O aviso curto do cartão: «Já tem a volta: 18/12 às 10:00» (uma linha por viagem marcada). */
export function avisosJaTem(c: CartaoOrc): string[] {
  return marcadas(c).map((r) => `Já tem ${NOME_TIPO[String(r.tipo || "").toUpperCase()] || "uma viagem"}: ${diaAsHora(r.em || "")}`);
}

/** 26/12: as malas da última viagem. Sem um número inteiro de 0 a 20 vindo do servidor → undefined (nunca se inventa). */
export function malasDaUltima(c: Pick<Cartao, "malasUltima">): number | undefined {
  const s = String(c.malasUltima ?? "").trim();
  return /^\d{1,2}$/.test(s) && Number(s) <= 20 ? Number(s) : undefined;
}

/** O cliente chegou ao aeroporto e ainda não tem a volta → sugere a volta; senão null (o orçamento abre em branco). */
export function preenchidoDoCliente(c: CartaoOrc): Preenchido | null {
  if (marcadas(c).some(ehPartida)) return null;
  const ch = c.chegada && typeof c.chegada === "object" ? c.chegada : null;
  const tipo = String(c.tipoViagem || "").toUpperCase();
  // a última viagem tem de ser a chegada: quem já partiu não precisa de volta
  const chegou = tipo ? tipo === "CHEGADA" : !!ch || c.regressoAeroporto === "por marcar";
  if (!chegou) return null;
  const n = Math.round(Number(ch?.pessoas) || 0);
  return { deTexto: String(ch?.destino || "").trim(), paraAeroporto: true, pessoas: n >= 1 ? Math.min(n, 16) : 1 };
}
