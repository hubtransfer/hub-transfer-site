import type { Lingua, Lugar, PedidoReserva, Via } from "./contrato";

/* O que a reserva guarda no browser — só em sessionStorage (este separador), nunca no endereço nem em localStorage.
   - o pedido feito (token, id, língua, via, hora do pedido e os dados da gaveta, para o «Reservar já o regresso»);
   - o regresso a abrir na gaveta da página inicial. */

const PEDIDO = "hub_reserva_a";
const REGRESSO = "hub_reserva_regresso";

export interface Guardado {
  token: string;
  id: string;
  nome: string;
  lingua: Lingua;
  via?: Via;
  criadoEm: number; // ms: a barra da via consultora conta a partir daqui
  pedido?: PedidoReserva;
}

export interface Regresso {
  origem: Lugar | null;
  destino: Lugar | null;
  origemTexto: string;
  destinoTexto: string;
  origemAeroporto: boolean;
  destinoAeroporto: boolean;
  nome: string;
  telefone: string;
  entrada: string;
  pessoas: number;
  malasGrandes: number;
}

function ler<T>(chave: string): T | null {
  try {
    const v = JSON.parse(sessionStorage.getItem(chave) || "null");
    return v && typeof v === "object" ? (v as T) : null;
  } catch {
    return null;
  }
}
function escrever(chave: string, v: unknown) {
  try {
    if (v === null) sessionStorage.removeItem(chave);
    else sessionStorage.setItem(chave, JSON.stringify(v));
  } catch {
    /* sem sessionStorage: a página funciona na mesma até fechar */
  }
}

export const lerPedido = () => {
  const g = ler<Guardado>(PEDIDO);
  return g && typeof g.token === "string" ? g : null;
};
export const guardarPedido = (g: Guardado | null) => escrever(PEDIDO, g);
export const atualizarPedido = (parcial: Partial<Guardado>) => {
  const g = lerPedido();
  if (g) escrever(PEDIDO, { ...g, ...parcial });
};

export const lerRegresso = () => ler<Regresso>(REGRESSO);
export const guardarRegresso = (r: Regresso | null) => escrever(REGRESSO, r);
