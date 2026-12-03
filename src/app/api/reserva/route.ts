import { NextResponse } from "next/server";
import { HUB_CENTRAL_URL } from "@/lib/trips";
import { corpoCredencial, corpoPedido, respostaLimpa, type Resposta } from "@/lib/reserva/contrato";

/* A ponte da /reserva para o HUB-Central (Frente A). Quem chama o Apps Script é este servidor, nunca o browser.
   POST { acao: "pedido", pedido }         → reservaAPedido
   POST { acao: "estado", token | codigo } → reservaAEstado
   POST { acao: "revelar", token | codigo, telefone? } → reservaARevelar (o cliente carregou em «Revelar o meu valor»;
        o telefone só vem depois de um «falta_telefone», quando o cliente o escreveu na página)
   POST { acao: "pagar",  token | codigo } → reservaAPagar (pedidos repetidos, depois de revelar)
   POST { acao: "prioridade", token | codigo } → reservaAPrioridade (na fila: «quero ser o primeiro a receber o valor»)
   Variáveis: HIBRIDO_PAGAR_SEGREDO (o mesmo do pagamentoConfirmado) e GAS_WEBAPP_URL (opcional).
   O browser só recebe os campos de respostaLimpa(). Registos: a acção, o estado e os 6 primeiros caracteres do id; nunca o segredo,
   o token nem dados pessoais. */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const ACOES = { pedido: "reservaAPedido", estado: "reservaAEstado", revelar: "reservaARevelar", pagar: "reservaAPagar", prioridade: "reservaAPrioridade" } as const;
type Acao = keyof typeof ACOES;

const responder = (r: Resposta) => NextResponse.json(r, { headers: { "Cache-Control": "no-store" } });

export async function POST(req: Request) {
  let b: Record<string, unknown>;
  try {
    const t = await req.text();
    if (t.length > 8000) return responder({ ok: false, estado: "erro" });
    b = JSON.parse(t);
  } catch {
    return responder({ ok: false, estado: "erro" });
  }
  const acao = String(b?.acao || "") as Acao;
  if (!(acao in ACOES)) return responder({ ok: false, estado: "erro" });

  const segredo = process.env.HIBRIDO_PAGAR_SEGREDO || "";
  if (!segredo) {
    console.error("[reserva] falta HIBRIDO_PAGAR_SEGREDO");
    return responder({ ok: false, estado: "erro" });
  }

  let corpo: Record<string, unknown>;
  if (acao === "pedido") {
    const p = corpoPedido(b.pedido);
    if (!p) return responder({ ok: false, estado: "erro" });
    corpo = p;
  } else {
    const c = corpoCredencial(b);
    if (!c) return responder({ ok: false, estado: "invalido" });
    // o telefone só segue no Revelar/pagar (o cliente escreveu-o depois de «falta_telefone»)
    if (acao !== "revelar" && acao !== "pagar") delete c.telefone;
    corpo = c;
  }

  const url = process.env.GAS_WEBAPP_URL || HUB_CENTRAL_URL;
  let r: Resposta;
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: ACOES[acao], segredo, ...corpo }),
      redirect: "follow",
      cache: "no-store",
      signal: AbortSignal.timeout(25_000),
    });
    const texto = await res.text();
    try {
      r = respostaLimpa(JSON.parse(texto));
    } catch {
      r = { ok: false, estado: "erro" };
    }
  } catch {
    r = { ok: false, estado: "ocupado" }; // o servidor não respondeu a tempo: a página tenta de novo
  }

  console.log(`[reserva] ${acao} → ${r.estado}${r.id ? " " + r.id.slice(0, 6) : ""}`);
  return responder(r);
}
