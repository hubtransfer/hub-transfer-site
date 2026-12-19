// Rota de servidor do portal do hotel (Lioz, 18/12). O browser fala com esta rota; a rota fala com o HUB-Central
// (HOTEL_PORTAL.js) por POST com corpo JSON e cria o link da Stripe a partir do bilhete (como o CRM).
// Lógica em src/lib/hotel/acao.ts. Variáveis: CRM_LINK_SEGREDO, STRIPE_SECRET_KEY, HIBRIDO_PAGAR_SEGREDO, GAS_WEBAPP_URL (opcional).

import { after } from "next/server";
import { HUB_CENTRAL_URL } from "@/lib/trips";
import { Memoria, acaoLink } from "@/lib/crm/linkSite";
import { MAX_CORPO_HOTEL, acaoHotel } from "@/lib/hotel/acao";

const GAS_URL = process.env.GAS_WEBAPP_URL || HUB_CENTRAL_URL;
const memoria = new Memoria();

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const responder = (o: unknown, status = 200) =>
  Response.json(o, { status, headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" } });

async function postGas(corpo: Record<string, unknown>, ms: number): Promise<Record<string, unknown>> {
  // text/plain como o resto do site; o Apps Script responde 302 antes do JSON — seguir.
  const res = await fetch(GAS_URL, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify(corpo),
    redirect: "follow",
    cache: "no-store",
    signal: AbortSignal.timeout(ms),
  });
  const texto = await res.text();
  try {
    return JSON.parse(texto) as Record<string, unknown>;
  } catch {
    return { ok: false, motivo: `HTTP ${res.status}` };
  }
}

export async function POST(req: Request) {
  let corpo: Record<string, unknown>;
  try {
    const texto = await req.text();
    if (texto.length > MAX_CORPO_HOTEL) return responder({ ok: false, motivo: "pedido_invalido" }, 400);
    corpo = JSON.parse(texto);
  } catch {
    return responder({ ok: false, motivo: "pedido_invalido" }, 400);
  }
  const r = await acaoHotel(corpo, {
    // HOTEL_TEMPO_MS só para os testes (o e2e encurta-o para ver a mensagem «pode já estar registada»)
    backend: (c) => postGas(c, Number(process.env.HOTEL_TEMPO_MS) > 0 ? Number(process.env.HOTEL_TEMPO_MS) : 45_000),
    criarLink: (bilhete) =>
      acaoLink({ action: "crmLinkCriar", bilhete }, {
        env: {
          segredo: process.env.CRM_LINK_SEGREDO || "",
          chave: process.env.STRIPE_SECRET_KEY || "",
          segredoHub: process.env.HIBRIDO_PAGAR_SEGREDO || "",
          urlBackend: GAS_URL,
        },
        busca: (u, i) => fetch(u, i),
        agoraMs: () => Date.now(),
        memoria,
        agendar: (t) => after(t),
        avisar: async (_url, c) => postGas(c, 50_000) as Promise<{ ok?: boolean; motivo?: string }>,
        registar: (l) => console.log(l),
      }),
    registar: (l) => console.log(l),
  });
  return responder(r, r.motivo === "pedido_invalido" ? 400 : 200);
}
