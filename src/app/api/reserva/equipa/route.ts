import { NextResponse } from "next/server";
import { HUB_CENTRAL_URL } from "@/lib/trips";
import { equipaLimpa, type RespostaEquipa } from "@/lib/reserva/equipa";

/* A ponte do botão «Equipa a trabalhar» (painel admin e CRM da assistente) para o HUB-Central: reservaAEquipa.
   Vai com o CRACHÁ de quem está no painel (papel admin ou assistente); NÃO usa o segredo do site.
   POST { cracha }                                  → ler
   POST { cracha, equipa: "ligada"|"desligada", volta?: 0–23 | "" } → mudar (a hora só conta ao desligar)
   Registos: só a acção e o estado; nunca o crachá. */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const responder = (r: RespostaEquipa) => NextResponse.json(r, { headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" } });

export async function POST(req: Request) {
  let b: Record<string, unknown>;
  try {
    const t = await req.text();
    if (t.length > 2000) return responder({ ok: false, estado: "invalido" });
    b = JSON.parse(t);
  } catch {
    return responder({ ok: false, estado: "invalido" });
  }
  const cracha = typeof b?.cracha === "string" ? b.cracha.trim() : "";
  if (!cracha || cracha.length > 300 || /\s/.test(cracha)) return responder({ ok: false, estado: "sem_acesso" });

  const corpo: Record<string, unknown> = { action: "reservaAEquipa", cracha };
  if (b.equipa !== undefined) {
    if (b.equipa !== "ligada" && b.equipa !== "desligada") return responder({ ok: false, estado: "invalido" });
    corpo.equipa = b.equipa;
    if (b.equipa === "desligada" && b.volta !== undefined && b.volta !== "") {
      const v = Number(b.volta);
      if (!Number.isInteger(v) || v < 0 || v > 23) return responder({ ok: false, estado: "invalido" });
      corpo.volta = v;
    } else if (b.equipa === "desligada") corpo.volta = "";
  }

  let r: RespostaEquipa;
  try {
    const res = await fetch(process.env.GAS_WEBAPP_URL || HUB_CENTRAL_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(corpo),
      redirect: "follow",
      cache: "no-store",
      signal: AbortSignal.timeout(25_000),
    });
    const texto = await res.text();
    try {
      r = equipaLimpa(JSON.parse(texto));
    } catch {
      r = { ok: false, estado: "erro" };
    }
  } catch {
    r = { ok: false, estado: "ocupado" };
  }
  console.log(`[equipa] ${corpo.equipa ? "mudar" : "ler"} → ${r.ok ? r.equipa : r.estado}`);
  return responder(r);
}
