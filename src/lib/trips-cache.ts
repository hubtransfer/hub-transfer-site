// As viagens do motorista guardadas no telemóvel, POR DIA (vários dias), para aparecerem logo ao abrir ou ao trocar de dia.
// A chave continua a ser «hub_trips_cache»: o sair da app e a troca de motorista apagam-na (CHAVES_DADOS_MOTORISTA, clearCachedTrips).
import { lerDia, guardarDia, idadeTexto } from "./listaDoDia";

const CACHE_KEY = "hub_trips_cache";
const CACHE_TTL = 12 * 60 * 60 * 1000; // mostra-se até 12 h (e actualiza-se sempre por trás)

/** dia = «dd/mm/aaaa:<chave do motorista>» */
export function getCachedTrips<T>(dia: string): { data: T; age: string } | null {
  const r = lerDia<T>(CACHE_KEY, dia, CACHE_TTL);
  return r ? { data: r.data, age: idadeTexto(r.idadeMs) } : null;
}

export function setCachedTrips<T>(data: T, dia: string): void {
  guardarDia(CACHE_KEY, dia, data);
}

/** Limpa o cache de viagens — obrigatório ao trocar/limpar a identidade do motorista */
export function clearCachedTrips(): void {
  try {
    localStorage.removeItem(CACHE_KEY);
  } catch {
    // ignore
  }
}
