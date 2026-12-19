"use client";
// As chamadas do portal do hotel à rota /api/hotel (que fala com o HUB-Central e cria o link da Stripe).
import { crachaAtual } from "@/lib/cracha";
import type { ReservaHotel } from "@/lib/hotel/portal";

export type RespostaApi = {
  ok: boolean;
  motivo?: string;
  message?: string;
  erros?: { campo: string; motivo: string }[];
  reserva?: ReservaHotel;
  reservas?: ReservaHotel[];
  valor?: number | null;
  porConfirmar?: boolean;
  link?: { url: string; expiraEm: string };
  linkErro?: string;
  repetido?: boolean;
  /** A mesma reserva carregada outra vez (mesma chave, ou mesmo telefone/dia/hora/sentido em 15 min). */
  repetida?: boolean;
};

export async function chamarHotel(action: string, extra: Record<string, unknown> = {}): Promise<RespostaApi> {
  try {
    const r = await fetch("/api/hotel", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...extra, action, cracha: crachaAtual() }),
      cache: "no-store",
    });
    return (await r.json()) as RespostaApi;
  } catch {
    return { ok: false, motivo: "rede" };
  }
}
