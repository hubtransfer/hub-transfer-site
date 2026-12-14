// ─────────────────────────────────────────────────────────────
//  ordemDoDia.ts — a hora que vale e a ordem das listas (14/12/2026).
//  Funções puras, sem imports: os testes em tests/ordem-do-dia.test.mjs
//  correm-nas com o node, sem build.
//
//  «A hora que vale» é a hora grande do cartão (DriverTripCard):
//    · hora fixa (Talixo): a recolha, tal como vem (a hora da Talixo);
//    · com voo: a aterragem real, senão a previsão (ETA), senão a programada;
//    · sem voo: a recolha.
//  O Plano do Dia e a lista do motorista ordenam por ela: quando chega uma
//  hora nova do voo, a viagem muda de lugar sozinha no próximo refresh.
// ─────────────────────────────────────────────────────────────

/** Os campos da viagem que contam para a hora (subconjunto de HubViagem). */
export interface ViagemComHora {
  id?: string;
  pickupTime?: string;
  pickupOriginal?: string;
  flight?: string;
  arrTime?: string;
  etaChegada?: string;
  arrOriginal?: string;
  statusVoo?: string;
  depAirport?: string;
  depIata?: string;
}

/** «9h30», «09:30:00», «0930» → «09:30». Igual ao cleanHora de trips.ts. */
export function limparHora(h: string | undefined): string {
  if (!h) return "";
  const m = h.match(/(\d{1,2})[:\-hH.](\d{2})/);
  if (m) return `${m[1].padStart(2, "0")}:${m[2]}`;
  const d = h.replace(/\D/g, "");
  if (d.length === 4) return `${d.slice(0, 2)}:${d.slice(2)}`;
  if (d.length === 3) return `0${d[0]}:${d.slice(1)}`;
  return h.trim();
}

/** «HH:mm» → minutos desde a meia-noite; null se não for uma hora. */
export function emMinutos(h: string | undefined): number | null {
  const m = limparHora(h).match(/^(\d{2}):(\d{2})$/);
  if (!m) return null;
  const hh = Number(m[1]);
  const mm = Number(m[2]);
  if (hh > 23 || mm > 59) return null;
  return hh * 60 + mm;
}

/** O cartão mostra a linha do voo? (mesma regra do DriverTripCard) */
export function temVooNoCartao(v: ViagemComHora, tipo: string): boolean {
  const numero = !!(v.flight && v.flight.trim());
  return tipo !== "TRANSFER" && numero && (tipo === "CHEGADA" || !!(v.depAirport || v.depIata || v.arrTime));
}

function aterrou(statusVoo: string | undefined): boolean {
  const s = String(statusVoo || "").toUpperCase();
  return s.replace(/[_\s]+/g, " ").includes("ATERRISADO") || s.includes("LANDED");
}

/**
 * A hora grande do cartão («atual») e a hora com que se compara («original»,
 * a que aparece riscada quando difere).
 * @param tipo  o tipo da viagem (detectTipo): CHEGADA, RECOLHA, TRANSFER…
 * @param horaFixa  viagem de hora fixa (Talixo): a recolha manda, crua
 */
export function horaDoCartao(v: ViagemComHora, tipo: string, horaFixa: boolean): { atual: string; original: string } {
  const recolha = limparHora(v.pickupTime);
  const recolhaOriginal = limparHora(v.pickupOriginal);
  if (horaFixa || !temVooNoCartao(v, tipo)) return { atual: recolha, original: recolhaOriginal };
  const eta = (v.etaChegada || "").trim();
  const programada = (v.arrOriginal || "").trim();
  let atual = recolha;
  if (aterrou(v.statusVoo)) atual = v.arrTime || eta || recolha;
  else if (eta) atual = eta;
  else if (programada) atual = programada;
  else if (v.arrTime) atual = v.arrTime;
  return { atual, original: programada };
}

/** A hora mudou? (as duas são horas e diferem pelo menos 1 minuto) */
export function horaMudou(original: string | undefined, atual: string | undefined): boolean {
  const o = emMinutos(original);
  const a = emMinutos(atual);
  return o !== null && a !== null && o !== a;
}

/**
 * Chave de ordem em minutos. A hora que vale é lida perto da recolha: um voo
 * das 23:50 que passa para as 00:40 fica DEPOIS das 23:55, não no início do
 * dia (e o contrário para uma recolha logo a seguir à meia-noite).
 * Sem hora nenhuma → fim da lista.
 */
export function chaveDeOrdem(atual: string | undefined, recolha: string | undefined): number {
  const a = emMinutos(atual);
  const r = emMinutos(recolha);
  if (a === null) return r === null ? Number.MAX_SAFE_INTEGER : r;
  if (r === null) return a;
  const d = a - r;
  if (d < -720) return a + 1440;
  if (d > 720) return a - 1440;
  return a;
}

/**
 * Ordena pela hora que vale. Empates: a recolha, depois o id — a ordem fica
 * estável entre refreshes. Devolve uma lista nova.
 */
export function ordenarPelaHora<T extends ViagemComHora>(
  lista: readonly T[],
  tipoDe: (v: T) => string,
  horaFixaDe: (v: T) => boolean,
): T[] {
  const chaves = new Map<T, [number, number]>();
  for (const v of lista) {
    const { atual } = horaDoCartao(v, tipoDe(v), horaFixaDe(v));
    const r = emMinutos(v.pickupTime);
    chaves.set(v, [chaveDeOrdem(atual, v.pickupTime), r === null ? Number.MAX_SAFE_INTEGER : r]);
  }
  return [...lista].sort((a, b) => {
    const [ka, ra] = chaves.get(a)!;
    const [kb, rb] = chaves.get(b)!;
    if (ka !== kb) return ka - kb;
    if (ra !== rb) return ra - rb;
    return String(a.id ?? "").localeCompare(String(b.id ?? ""));
  });
}
