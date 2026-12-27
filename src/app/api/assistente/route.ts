// Rota de servidor do CRM da assistente (E20). O browser fala com esta rota; a rota fala
// com o HUB-Central (CRM_ASSISTENTE.js) por POST com corpo JSON — o mesmo endereço que o
// resto do site usa (GAS_WEBAPP_URL, ou o HUB_CENTRAL_URL de sempre).
//
// Só passam as acções do CRM. Nada do corpo é escrito nos registos (o código de entrada,
// as notas das chamadas e o áudio da nota por voz nunca aparecem nos logs da Vercel).
// 06/12: a nota por voz — o crmTranscrever leva o áudio (WAV em base64, uns 3 MB no máximo;
// as outras acções continuam limitadas a 16 kB — a nota ditada de 5 min) e o crmNotaVoz o texto já corrigido.

import { after } from "next/server";
import { HUB_CENTRAL_URL } from "@/lib/trips";
import { ACCOES_LINK, Memoria, acaoLink } from "@/lib/crm/linkSite";
import { ACCOES_IA, acaoIA } from "@/lib/venda/acaoIA";

const GAS_URL = process.env.GAS_WEBAPP_URL || HUB_CENTRAL_URL;
const ACCOES = new Set([
  "crmEntrar", "crmFila", "crmCliente", "crmRegistar", "crmCarrinho", "crmTranscrever", "crmNotaVoz",
  // 07/12: fechar a venda durante a chamada (CRM_VENDA.js)
  "crmVendaServicos", "crmVendaCotar", "crmVendaCriar", "crmVendaLink", "crmVendaEnviar", "crmVendaEstado", "crmNovoCliente",
  // 16/12: a avaliação no Google pelo cartão (pedido _pedidos/2026-12-16-avaliacao-google.md)
  "crmGooglePedir", "crmGoogleAvaliou",
  // 22/12: os ganhos da assistente (só leitura)
  "crmGanhos",
  // 26/12: «Em chamada com…» — reservar o cliente ao ligar e ver as reservas dos outros
  "crmReservar", "crmReservas",
]);
const MAX_CORPO = 16_000; // 06/12 (2): a nota ditada pode ter até 4000 caracteres
const MAX_AUDIO = 4_300_000; // a Vercel aceita até 4,5 MB por pedido
// 08/12: o link da venda sai do site (src/lib/crm/linkSite.ts): crmLinkCriar e crmLinkPago ficam aqui, sem ir ao Apps Script.
// Variáveis: CRM_LINK_SEGREDO, STRIPE_SECRET_KEY (a chave restrita rk_…), HIBRIDO_PAGAR_SEGREDO.
const memoria = new Memoria();

async function avisar(url: string, corpo: Record<string, unknown>) {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(corpo), redirect: "follow", cache: "no-store", signal: AbortSignal.timeout(50_000) });
  try {
    return (await res.json()) as { ok?: boolean; motivo?: string };
  } catch {
    return { ok: false, motivo: `HTTP ${res.status}` };
  }
}

export const dynamic = "force-dynamic";
// 05/12: o crmFila pode levar mais de 30 s; a função espera até 60 s (o pedido ao Apps Script corta aos 55 s).
export const maxDuration = 60;

// 22/12: quanto demorou o HUB-Central (ms) — no cabeçalho Server-Timing e nos registos: só a acção e o tempo, nunca dados do pedido
const responder = (o: unknown, status = 200, backendMs?: number) =>
  Response.json(o, {
    status,
    headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow", ...(backendMs === undefined ? {} : { "Server-Timing": `backend;dur=${backendMs}` }) },
  });

export async function POST(req: Request) {
  let corpo: Record<string, unknown>;
  try {
    const texto = await req.text();
    if (texto.length > MAX_AUDIO) return responder({ ok: false, motivo: "audio_longo" }, 413);
    corpo = JSON.parse(texto);
    if (texto.length > MAX_CORPO && (corpo as { action?: unknown } | null)?.action !== "crmTranscrever") {
      return responder({ ok: false, motivo: "pedido_invalido" }, 400);
    }
  } catch {
    return responder({ ok: false, motivo: "pedido_invalido" }, 400);
  }
  if (!corpo || typeof corpo !== "object" || Array.isArray(corpo)) return responder({ ok: false, motivo: "pedido_invalido" }, 400);
  if (ACCOES_LINK.has(String(corpo.action))) {
    const r = await acaoLink(corpo, {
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
      avisar,
      registar: (l) => console.log(l),
    });
    return responder(r);
  }
  // 14/12: o «Melhorar» e a tradução da nota (orçamento rápido) correm aqui, com a GEMINI_API_KEY; só com o passe do crmEntrar
  if (ACCOES_IA.has(String(corpo.action))) {
    return responder(await acaoIA(corpo, { segredo: process.env.CRM_LINK_SEGREDO || "", chave: process.env.GEMINI_API_KEY || "", agoraMs: Date.now() }));
  }
  if (!ACCOES.has(String(corpo.action))) return responder({ ok: false, motivo: "pedido_invalido" }, 400);

  const t0 = Date.now();
  try {
    // text/plain como o resto do site; o Apps Script responde 302 antes do JSON — seguir.
    const res = await fetch(GAS_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(corpo),
      redirect: "follow",
      cache: "no-store",
      signal: AbortSignal.timeout(55_000),
    });
    const texto = await res.text();
    const ms = Date.now() - t0;
    console.log(`[assistente] ${String(corpo.action)}: ${ms} ms no HUB-Central`);
    try {
      return responder(JSON.parse(texto), 200, ms);
    } catch {
      console.error(`[assistente] ${String(corpo.action)}: o HUB-Central não respondeu JSON (HTTP ${res.status})`);
      return responder({ ok: false, motivo: "rede" }, 502);
    }
  } catch (e) {
    // 05/12: separar «demorou demais» de «sem ligação», para se saber o que falhou
    const tempo = e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError");
    console.error(`[assistente] ${String(corpo.action)}: ${tempo ? "o HUB-Central demorou mais de 55 s" : "sem ligação ao HUB-Central"}`);
    return responder({ ok: false, motivo: tempo ? "tempo" : "rede" }, tempo ? 504 : 502);
  }
}
