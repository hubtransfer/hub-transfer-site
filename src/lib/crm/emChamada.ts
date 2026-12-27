// 26/12 (pedido _pedidos/2026-12-26-crm-vendedor-e-em-chamada.md): «Ligar» reserva o cliente 15 minutos.
// Aqui só as regras (puras); o botão e os pedidos estão em src/app/assistente/Ligar.tsx.

import { diaHoraCurto, type RespostaBase } from "./crm";

/** Vem do servidor só quando a reserva é de OUTRA pessoa. */
export interface EmChamada {
  com?: string;
  ate?: string;
  restaS?: number;
  message?: string;
}
export interface Limite {
  dias: number;
  /** «yyyy-MM-dd»: o primeiro dia que o vendedor vê (usar tal e qual) */
  desde: string;
}
export interface Marca {
  message: string;
  /** ms: quando acaba (contado do «restaS», para não depender do relógio do telemóvel) */
  fim: number;
}
export type Marcas = Record<string, Marca>;

/** Mais do que isto sem resposta: a chamada abre na mesma. */
export const ESPERA_RESERVA_MS = 6_000;
export const LER_RESERVAS_MS = 30_000;
export const SEM_CONFIRMAR = "Não foi possível confirmar se há outra pessoa a ligar";

export function marcaDe(x: EmChamada | null | undefined, lidaEm: number, agora = Date.now()): Marca | null {
  const s = Number(x?.restaS);
  if (!x || !(s > 0)) return null;
  const fim = lidaEm + s * 1000;
  return fim > agora ? { message: x.message || (x.com ? `Em chamada com ${x.com}` : "Em chamada com outra pessoa"), fim } : null;
}

/** As marcas que ainda valem; a mesma referência se nada mudou (o ecrã não se redesenha à toa). */
export const vivas = <T extends { fim: number }>(m: Record<string, T>, agora = Date.now()): Record<string, T> => {
  const l = Object.entries(m).filter(([, x]) => x.fim > agora);
  return l.length === Object.keys(m).length ? m : Object.fromEntries(l);
};
export const iguais = (a: Marcas, b: Marcas) => {
  const k = Object.keys(a);
  return k.length === Object.keys(b).length && k.every((r) => b[r] && a[r].message === b[r].message && Math.abs(a[r].fim - b[r].fim) < 2000);
};

export type Decisao = "abrir" | "abrir-com-aviso" | "em-chamada" | "recusado" | "sessao";
/** O que fazer com a resposta do crmReservar (null = passaram 6 s). Na dúvida, a chamada abre sempre. */
export function decidir(r: RespostaBase | null): Decisao {
  if (!r) return "abrir-com-aviso";
  if (r.ok === true) return "abrir";
  const m = String(r.motivo || "erro");
  if (m === "em_chamada") return "em-chamada";
  if (m === "cracha" || m === "sem_cracha") return "sessao";
  if (m === "fora_da_lista" || m === "sem_permissao") return "recusado";
  return "abrir-com-aviso";
}

/** O limite do vendedor; null para o gestor e a assistente (não vem). */
export function limiteDe(r: { limite?: unknown } | null | undefined): Limite | null {
  const l = r?.limite as Partial<Limite> | null | undefined;
  return l && /^\d{4}-\d{2}-\d{2}$/.test(String(l.desde)) && Number(l.dias) >= 1 ? { dias: Number(l.dias), desde: String(l.desde) } : null;
}
export const fraseLimite = (l: Limite) => (l.dias === 1 ? "Clientes com viagem hoje." : `Clientes com viagem nos últimos ${l.dias} dias, a contar com hoje.`);
export const avisoLimite = (l: Limite) => `Só pode ver as viagens desde ${diaHoraCurto(l.desde)}.`;
