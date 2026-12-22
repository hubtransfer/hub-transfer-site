"use client";
// As chamadas do portal do hotel à rota /api/hotel (que fala com o HUB-Central e cria o link da Stripe).
import { crachaAtual } from "@/lib/cracha";
import { avisarSeRecusada } from "@/lib/motoristaSessao";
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
    const j = (await r.json()) as RespostaApi;
    // 22/12: nas acções «hotel…» a sessão acabada vem como «cracha»: o portal vai para a entrada com o aviso
    if (j?.ok === false && (j.motivo === "cracha" || j.motivo === "sessao")) avisarSeRecusada({ ok: false, motivo: "sessao" });
    return j;
  } catch {
    return { ok: false, motivo: "rede" };
  }
}
