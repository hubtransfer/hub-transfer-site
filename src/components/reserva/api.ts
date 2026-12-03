import type { PedidoReserva, Resposta } from "@/lib/reserva/contrato";

/* As chamadas da página à rota /api/reserva (nunca ao Apps Script). Sem rede = «ocupado» (a página tenta de novo). */

export type Credencial = { token: string } | { codigo: string };

async function chamar(corpo: Record<string, unknown>): Promise<Resposta> {
  try {
    const r = await fetch("/api/reserva", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(corpo),
      cache: "no-store",
    });
    const j = (await r.json()) as Resposta;
    return j && typeof j.estado === "string" ? j : { ok: false, estado: "erro" };
  } catch {
    return { ok: false, estado: "ocupado" };
  }
}

export const pedirValor = (pedido: PedidoReserva) => chamar({ acao: "pedido", pedido });
export const pedirEstado = (c: Credencial) => chamar({ acao: "estado", ...c });
export const pedirPagamento = (c: Credencial) => chamar({ acao: "pagar", ...c });

export const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));
export const pedirRevelar = (c: Credencial, telefone?: string) => chamar({ acao: "revelar", ...c, ...(telefone ? { telefone } : {}) });
export const pedirPrioridade = (c: Credencial) => chamar({ acao: "prioridade", ...c });
