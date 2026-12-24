/* As listas de viagens por DIA, no painel do gestor e na app do motorista:
   · memória no telemóvel com vários dias (mostra-se logo a última lista guardada desse dia e actualiza-se por trás);
   · um só pedido de cada vez para o mesmo dia (dois toques, o polling e o pré-carregamento juntam-se no mesmo pedido);
   · o dia seguinte de uma data «dd/mm/aaaa». */

export const MAX_DIAS_GUARDADOS = 7;

/** pedida = quando saiu o pedido desta lista (só na app do motorista) */
type Registo<T> = { data: T; ts: number; pedida?: number };
type Arquivo<T> = { v: 2; dias: Record<string, Registo<T>> };

function lerArquivo<T>(chave: string): Arquivo<T> | null {
  try {
    const raw = localStorage.getItem(chave);
    if (!raw) return null;
    const a = JSON.parse(raw) as Arquivo<T>;
    // o formato antigo (um só dia, sem «v») não serve: começa-se de novo
    if (!a || a.v !== 2 || typeof a.dias !== "object" || !a.dias) return null;
    return a;
  } catch {
    return null;
  }
}

/** A lista guardada desse dia (e a idade em ms), ou null se não houver ou se já for mais velha do que maxIdadeMs. */
export function lerDia<T>(chave: string, dia: string, maxIdadeMs: number): { data: T; idadeMs: number } | null {
  const r = lerArquivo<T>(chave)?.dias[dia];
  if (!r || typeof r.ts !== "number") return null;
  const idadeMs = Date.now() - r.ts;
  if (idadeMs < 0 || idadeMs > maxIdadeMs) return null;
  return { data: r.data, idadeMs };
}

/** Guarda a lista desse dia; ficam só os MAX_DIAS_GUARDADOS dias mais recentes. false = o telemóvel não deixou (sem espaço).
 *  Com «pedida», uma resposta que chega atrasada nunca passa por cima de uma lista pedida depois dela. */
export function guardarDia<T>(chave: string, dia: string, data: T, pedida?: number): boolean {
  try {
    const a = lerArquivo<T>(chave) ?? { v: 2 as const, dias: {} };
    const la = a.dias[dia]?.pedida;
    if (pedida !== undefined && la !== undefined && la > pedida && la <= Date.now()) return true;
    a.dias[dia] = { data, ts: Date.now(), ...(pedida !== undefined ? { pedida } : {}) };
    const dias = Object.entries(a.dias).sort((x, y) => y[1].ts - x[1].ts).slice(0, MAX_DIAS_GUARDADOS);
    localStorage.setItem(chave, JSON.stringify({ v: 2, dias: Object.fromEntries(dias) }));
    return true;
  } catch {
    return false;
  }
}

/** «12 s» / «3 min» */
export function idadeTexto(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  return s < 60 ? `${s}s` : `${Math.round(s / 60)}min`;
}

const emCurso = new Map<string, Promise<unknown>>();

/** Um só pedido de cada vez por chave: quem chega enquanto o primeiro corre recebe a mesma resposta. */
export function pedidoUnico<T>(chave: string, fazer: () => Promise<T>): Promise<T> {
  const ja = emCurso.get(chave) as Promise<T> | undefined;
  if (ja) return ja;
  const p = fazer().finally(() => emCurso.delete(chave));
  emCurso.set(chave, p);
  return p;
}

/** «31/12/2026» → «01/01/2027» (conta em UTC: sem saltos da hora de Verão). «» se a data não se ler. */
export function diaSeguinte(dia: string): string {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(dia || "").trim());
  if (!m) return "";
  const d = new Date(Date.UTC(Number(m[3]), Number(m[2]) - 1, Number(m[1]) + 1));
  return `${String(d.getUTCDate()).padStart(2, "0")}/${String(d.getUTCMonth() + 1).padStart(2, "0")}/${d.getUTCFullYear()}`;
}
