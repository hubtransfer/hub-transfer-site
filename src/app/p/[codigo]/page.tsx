import type { Metadata, Viewport } from "next";
import { Montserrat } from "next/font/google";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { HUB_CENTRAL_URL } from "@/lib/trips";
import { viewportLisboa } from "@/lib/lisboa/metadados";
import { Memoria, TEXTOS_CURTO, criarTabela, destinoCurto, linguaDoBrowser, precoTxt, type Destino, type Lingua } from "@/lib/crm/linkSite";
import PaginaOrcamento from "@/components/pagamento/PaginaOrcamento";
import { paginaDeEnsaio } from "@/lib/venda/orcamentoEnsaio";
import "@/components/lisboa/lisboa.css";
import "@/components/pagamento/pagamento.css";

/* 08/12 — o LINK CURTO da venda fechada na chamada: https://hubtransfer.pt/p/XXXXXX (src/lib/crm/linkSite.ts).
   Sessão aberta → vai já para a página de pagamento da Stripe. Já paga → «já está feito». Expirada (ou desconhecida) →
   «Este link expirou — peça um novo à sua consultora» e avisa o HUB-Central (a venda passa a «expirada» e o ecrã da
   assistente mostra «Gerar outro link»). Sempre na língua do cliente (a da sessão); sem sessão, a do browser; fora das 5, inglês.
   Nunca mostra preços nem dados do cliente. noindex. Variáveis: STRIPE_SECRET_KEY, HIBRIDO_PAGAR_SEGREDO, GAS_WEBAPP_URL. */

export const dynamic = "force-dynamic";
export const viewport: Viewport = viewportLisboa;
export const metadata: Metadata = {
  title: "HUB Transfer",
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
};

const montserrat = Montserrat({ subsets: ["latin"], variable: "--lx-font", display: "swap" });
const memoria = new Memoria();
const avisadas = new Set<string>();

/** Avisa o HUB-Central depois de responder (o link expirou, o desconto expirou, ou o link ao preço da tabela foi criado). */
function avisarBackend(corpo: Record<string, unknown>, chave: string, rotulo: string) {
  const segredo = process.env.HIBRIDO_PAGAR_SEGREDO || "";
  if (!segredo || avisadas.has(chave)) return;
  avisadas.add(chave);
  const sessao = chave;
  const venda = rotulo;
  after(async () => {
    try {
      const res = await fetch(process.env.GAS_WEBAPP_URL || HUB_CENTRAL_URL, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({ ...corpo, segredo }),
        redirect: "follow",
        cache: "no-store",
        signal: AbortSignal.timeout(50_000),
      });
      const r = (await res.json().catch(() => null)) as { ok?: boolean } | null;
      if (!r?.ok) avisadas.delete(sessao);
      console.log(`🔗 /p: ${venda} ${String(corpo.action)} → backend ${r?.ok ? "ok" : "recusou"}`);
    } catch {
      avisadas.delete(sessao);
      console.log(`🔗 /p: ${venda} ${String(corpo.action)} → backend falhou`);
    }
  });
}

export default async function Page({ params, searchParams }: { params: Promise<{ codigo: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const codigo = String((await params).codigo || "").toUpperCase();
  const chave = process.env.STRIPE_SECRET_KEY || "";
  // 15/12: /p/ENSAIO — a página do orçamento com dados inventados, SÓ quando o servidor arranca com ORCAMENTO_ENSAIO=1 (os
  // testes e as capturas). Na Vercel a variável não existe: /p/ENSAIO é um código como outro qualquer (não existe → «expirou»).
  if (process.env.ORCAMENTO_ENSAIO === "1" && codigo === "ENSAIO") {
    const e = paginaDeEnsaio(await searchParams);
    return <PaginaOrcamento url="#pagar" L={e.L} p={e.p} classe={montserrat.variable} />;
  }
  let d: Destino | null = null;
  // o botão «Pagar ao preço da tabela» (só depois de o desconto expirar): sessão nova, o mesmo código curto
  if (chave && (await searchParams).tabela === "1") {
    let destino = "";
    try {
      const tb = await criarTabela(codigo, { chave, busca: (u, i) => fetch(u, i), agoraMs: Date.now(), memoria });
      if (tb) {
        if (tb.nova) avisarBackend({ action: "vendaLinkCriado", venda: tb.venda, sessao: tb.sessao, curto: tb.curto, expira: tb.expiraMs, k: tb.k, tabela: 1 }, tb.sessao, tb.venda);
        destino = tb.stripe;
      }
    } catch {
      destino = "";
    }
    if (destino) redirect(destino);
  }
  if (chave) {
    try {
      d = await destinoCurto(codigo, { chave, busca: (u, i) => fetch(u, i), agoraMs: Date.now(), memoria });
    } catch {
      d = null;
    }
  }
  // 14/12: com ORCAMENTO_PAGINA=1 (só depois da venda de teste de 1 €), o link mostra primeiro a PÁGINA DO ORÇAMENTO
  // (a viagem, o preço, a nota) com o botão de pagar; sem a variável, vai direto à Stripe, como antes.
  // ?orcamento=1 mostra a página só a quem abrir o link assim (a venda de teste de 1 €), sem a trocar para os clientes
  const verPagina = process.env.ORCAMENTO_PAGINA === "1" || (await searchParams).orcamento === "1";
  if (d?.tipo === "stripe" && !verPagina) redirect(d.url);
  if (d?.tipo === "stripe") return <PaginaOrcamento url={d.url} L={d.L} p={d.pagina} classe={montserrat.variable} />;
  if (d?.tipo === "expirado" && d.venda && d.sessao) avisarBackend({ action: "vendaLinkExpirou", venda: d.venda, sessao: d.sessao }, d.sessao, d.venda);
  if (d?.tipo === "desconto") avisarBackend({ action: "vendaLinkExpirou", motivo: "desconto", venda: d.venda, sessao: d.sessao }, "desc:" + d.sessao, d.venda);

  const L: Lingua = (d && d.L) || linguaDoBrowser((await headers()).get("accept-language"));
  const t = TEXTOS_CURTO[L];
  const estado = !d ? "erro" : d.tipo === "pago" ? "pago" : d.tipo === "desconto" ? "desconto" : "expirado";
  const preco = d?.tipo === "desconto" ? precoTxt(L, d.ct) : "";

  return (
    <div lang={L.toLowerCase()} className={`lx ${montserrat.variable}`} data-curto={estado}>
      <main className="lx-wrap pg-main">
        <section className={`pg-cartao ${estado === "pago" ? "pg-cartao--ok" : "pg-cartao--ko"}`} aria-labelledby="pg-titulo">
          <span className="pg-icone" aria-hidden="true">
            {estado === "pago" ? (
              <svg viewBox="0 0 24 24" width="28" height="28">
                <path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" width="28" height="28">
                <path d="M12 7v6M12 17h.01" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
              </svg>
            )}
          </span>
          <h1 id="pg-titulo" className="pg-titulo" data-testid="curto-texto">
            {estado === "pago" ? t.pago : estado === "erro" ? t.erro : estado === "desconto" ? t.desconto.replace("{preco}", preco) : t.expirado}
          </h1>
          {estado === "expirado" && <p className="pg-texto">{t.expiradoSub}</p>}
          {estado === "desconto" && (
            <>
              <p className="pg-texto">{t.descontoSub}</p>
              <a className="pg-whats" href={`/p/${encodeURIComponent(codigo)}?tabela=1`} rel="nofollow" data-testid="curto-tabela">
                <span>{t.descontoBotao.replace("{preco}", preco)}</span>
              </a>
            </>
          )}
          {estado === "erro" && (
            <a className="pg-whats" href={`/p/${encodeURIComponent(codigo)}`} data-testid="curto-tentar">
              <span>{t.tentar}</span>
            </a>
          )}
          <p className="pg-texto">HUB Transfer</p>
        </section>
      </main>
    </div>
  );
}
