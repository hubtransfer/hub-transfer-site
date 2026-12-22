// 22/12: a etiqueta «Cadeirinha» do cartão da viagem (gestor e motorista).
// O dado vem do backend no campo «cadeirinha» do action=viagens (pedido _pedidos/2026-12-22-cadeirinha-e-lentidao.md):
//   ausente / null              → não foi pedida: não aparece nada
//   estado «SIM»                → «Cadeirinha», com a quantidade e o tipo quando existem
//   estado «CONFIRMAR»          → «Confirmar cadeirinha»
// Na dúvida (estado desconhecido, tipo desconhecido, contas que não batem) é sempre «Confirmar cadeirinha»: nunca se inventa.

export type TipoCadeirinha = "BEBE" | "CRIANCA" | "ELEVATORIO";
export interface CadeirinhaViagem {
  estado: "SIM" | "CONFIRMAR";
  /** quantas ao todo; null = pedida mas sem número */
  quantidade?: number | null;
  /** por tipo, quando se sabe */
  itens?: { tipo: TipoCadeirinha; quantidade: number }[];
}

const NOMES: Record<TipoCadeirinha, (n: number) => string> = {
  BEBE: () => "de bebé",
  CRIANCA: () => "de criança",
  ELEVATORIO: (n) => (n === 1 ? "banco elevatório" : "bancos elevatórios"),
};
const CONFIRMAR = { texto: "Confirmar cadeirinha", confirmar: true } as const;
const conta = (n: unknown): n is number => typeof n === "number" && Number.isInteger(n) && n >= 1 && n <= 8;
const vazio = (x: unknown) => x === undefined || x === null || x === "";

export function etiquetaCadeirinha(c: unknown): { texto: string; confirmar: boolean } | null {
  if (vazio(c) || c === false) return null;
  if (typeof c !== "object" || Array.isArray(c)) return CONFIRMAR;
  const { estado, quantidade, itens } = c as Record<string, unknown>;
  if (estado !== "SIM") return CONFIRMAR;
  if (!vazio(quantidade) && !conta(quantidade)) return CONFIRMAR;
  if (!vazio(itens) && !Array.isArray(itens)) return CONFIRMAR;
  const lista = (itens || []) as { tipo?: unknown; quantidade?: unknown }[];
  if (lista.some((i) => !i || typeof i.tipo !== "string" || !Object.hasOwn(NOMES, i.tipo) || !conta(i.quantidade))) return CONFIRMAR;
  if (lista.length) {
    const soma = lista.reduce((s, i) => s + (i.quantidade as number), 0);
    if (!vazio(quantidade) && soma !== quantidade) return CONFIRMAR;
    return { texto: `Cadeirinha: ${lista.map((i) => `${i.quantidade} ${NOMES[i.tipo as TipoCadeirinha](i.quantidade as number)}`).join(" + ")}`, confirmar: false };
  }
  return { texto: vazio(quantidade) ? "Cadeirinha" : `Cadeirinha: ${quantidade}`, confirmar: false };
}
