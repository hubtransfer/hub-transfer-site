// As viagens do motorista guardadas no telemóvel, POR DIA (vários dias), para aparecerem logo ao abrir ou ao trocar de dia.
// A chave continua a ser «hub_trips_cache»: o sair da app e a troca de motorista apagam-na (CHAVES_DADOS_MOTORISTA, clearCachedTrips).
import { lerDia, guardarDia, idadeTexto } from "./listaDoDia";

const CACHE_KEY = "hub_trips_cache";
// 23/12: 36 h (eram 12): o dia de amanhã guardado à tarde ainda abre logo na manhã seguinte. A chave leva o dia: nunca se mostra
// a lista de outro dia; a hora da actualização vai no cabeçalho e actualiza-se sempre por trás.
const CACHE_TTL = 36 * 60 * 60 * 1000;

/** dia = «dd/mm/aaaa:<chave do motorista>» */
export function getCachedTrips<T>(dia: string): { data: T; age: string; ts: number } | null {
  const r = lerDia<T>(CACHE_KEY, dia, CACHE_TTL);
  return r ? { data: r.data, age: idadeTexto(r.idadeMs), ts: Date.now() - r.idadeMs } : null;
}

/** pedida = quando saiu o pedido desta lista. Sem espaço, a cópia antiga não fica para trás (ao abrir mostrava estados já passados):
 *  apagam-se as listas e guarda-se só esta. */
export function setCachedTrips<T>(data: T, dia: string, pedida: number): void {
  if (guardarDia(CACHE_KEY, dia, data, pedida)) return;
  clearCachedTrips();
  guardarDia(CACHE_KEY, dia, data, pedida);
}

/** Limpa o cache de viagens — obrigatório ao trocar/limpar a identidade do motorista */
export function clearCachedTrips(): void {
  try {
    localStorage.removeItem(CACHE_KEY);
  } catch {
    // ignore
  }
}
