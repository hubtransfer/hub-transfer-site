"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Armchair, Clock, Radar, Receipt, Signpost } from "lucide-react";
import type { StripeEmbeddedCheckout } from "@stripe/stripe-js";
import * as E from "./estilos";
import { Confianca, Percurso, type DadosPercurso } from "./Pecas";
import { esperar, pedirPagamento, type Credencial } from "./api";
import { CONFIG_RESERVA } from "@/lib/reserva/config";
import { LOCALE, fmt, type Textos } from "@/lib/reserva/textos";
import type { Lingua, Resposta } from "@/lib/reserva/contrato";

/* Valor e pagamento na mesma tela. Ao chegar, pede logo o reservaAPagar e monta o Stripe Embedded Checkout (sem botão para abrir).
   Telemóvel: valor e relógio → a viagem → Stripe → confiança. Computador: à esquerda valor e viagem; à direita Stripe e confiança, fixas.
   O relógio conta até ao expiraEm do servidor; em zero, o pagamento fecha e a página pede para confirmar de novo.
   Sem expiraEm não há relógio (nunca um relógio decorativo). Em ensaio, sem Stripe: «Pagamento em teste». */

const CHAVE_STRIPE = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY || "";

type EstadoPag = "a_preparar" | "stripe" | "ensaio" | "esgotado" | "indisponivel";

export function formatarValor(v: number, moeda: string | undefined, lingua: Lingua) {
  return new Intl.NumberFormat(LOCALE[lingua], {
    style: "currency",
    currency: moeda || "EUR",
    minimumFractionDigits: Number.isInteger(v) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(v);
}

function Relogio({ ate, t, onFim }: { ate: number; t: Textos; onFim: () => void }) {
  const [agora, setAgora] = useState(() => Date.now());
  const fim = useRef(onFim);
  fim.current = onFim;
  useEffect(() => {
    const id = setInterval(() => {
      const n = Date.now();
      setAgora(n);
      if (n >= ate) {
        clearInterval(id);
        fim.current();
      }
    }, 1000);
    return () => clearInterval(id);
  }, [ate]);
  const resta = Math.max(0, Math.round((ate - agora) / 1000));
  const h = Math.floor(resta / 3600);
  const mm = String(Math.floor((resta % 3600) / 60)).padStart(2, "0");
  const ss = String(resta % 60).padStart(2, "0");
  return (
    <p className="flex items-center gap-2 text-sm text-[var(--hub-muted)]">
      <Clock className="w-4 h-4 text-[var(--hub-gold-texto)]" strokeWidth={1.5} aria-hidden="true" />
      {t.valorReservado}{" "}
      {/* o leitor de ecrã não lê cada segundo */}
      <span className="font-mono text-[var(--hub-gold-texto)] tabular-nums" role="timer" aria-live="off">
        {h > 0 ? `${h}:` : ""}
        {mm}:{ss}
      </span>
    </p>
  );
}

export default function EcraValor({
  r,
  cred,
  t,
  lingua,
  whatsapp,
  onConfirmada,
  onEstado,
}: {
  r: Resposta; // a resposta do reservaAEstado com o valor e o resumo
  cred: Credencial;
  t: Textos;
  lingua: Lingua;
  whatsapp: boolean;
  onConfirmada: () => void;
  onEstado: (r: Resposta) => void; // o pedido já não está para pagar: a página decide o ecrã
}) {
  const [pag, setPag] = useState<EstadoPag>("a_preparar");
  const [segredo, setSegredo] = useState("");
  const [expira, setExpira] = useState<number | null>(null);
  const [valor, setValor] = useState(r.valor ?? 0);
  const caixaStripe = useRef<HTMLDivElement>(null);
  const checkout = useRef<StripeEmbeddedCheckout | null>(null);
  const s = r.resumo;
  const chegada = s?.sentido === "chegada";

  const fecharStripe = () => {
    try {
      checkout.current?.destroy();
    } catch {
      /* já fechado */
    }
    checkout.current = null;
  };

  const ultimo = useRef(0); // só a resposta do pedido mais recente conta

  const preparar = useCallback(async () => {
    const n = ++ultimo.current;
    fecharStripe();
    setPag("a_preparar");
    let x: Resposta = { ok: false, estado: "ocupado" };
    for (let k = 0; k < 4; k++) {
      x = await pedirPagamento(cred);
      if (n !== ultimo.current) return;
      if (x.estado !== "ocupado") break;
      await esperar(3000);
    }
    if (n !== ultimo.current) return;
    if (x.ok && x.estado === "a_pagar") {
      if (typeof x.valor === "number") setValor(x.valor);
      setExpira(x.expiraEm ? Date.parse(x.expiraEm) : null);
      if (x.ensaio) return setPag("ensaio");
      if (x.clientSecret && CHAVE_STRIPE) {
        setSegredo(x.clientSecret);
        return setPag("stripe");
      }
      if (!CHAVE_STRIPE) console.error("[reserva] falta NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY");
      return setPag("indisponivel");
    }
    if (x.estado === "pago" || x.estado === "confirmado") return onConfirmada();
    if (["espera", "confirmar_8h", "recusado", "expirado", "invalido"].includes(x.estado)) return onEstado(x);
    setPag("indisponivel");
  }, [cred, onConfirmada, onEstado]);

  useEffect(() => {
    preparar();
    return fecharStripe;
  }, [preparar]);

  // monta a Stripe quando a caixa existe; a Stripe só aceita um checkout por página
  useEffect(() => {
    if (pag !== "stripe" || !segredo || !caixaStripe.current) return;
    let vivo = true;
    (async () => {
      try {
        const { loadStripe } = await import("@stripe/stripe-js");
        const stripe = await loadStripe(CHAVE_STRIPE);
        if (!stripe || !vivo || !caixaStripe.current) return;
        fecharStripe();
        const c = await stripe.createEmbeddedCheckoutPage({ fetchClientSecret: async () => segredo });
        if (!vivo || !caixaStripe.current) {
          c.destroy();
          return;
        }
        checkout.current = c;
        c.mount(caixaStripe.current);
      } catch {
        if (vivo) setPag("indisponivel");
      }
    })();
    return () => {
      vivo = false;
    };
  }, [pag, segredo]);

  const tempoAcabou = useCallback(() => {
    fecharStripe();
    setPag("esgotado");
  }, []);

  const dados: DadosPercurso | null = s
    ? {
        sentido: s.sentido,
        data: s.data,
        hora: s.hora,
        voo: s.voo,
        origem: s.origem,
        destino: s.destino,
        pessoas: s.pessoas,
        malasGrandes: s.malasGrandes,
        malasCabine: s.malasCabine,
        criancas: s.criancas.length,
        viatura: s.viatura,
        tour: s.tour,
      }
    : null;

  const inc = CONFIG_RESERVA.incluido;
  const incluido = [
    ...(chegada && s?.voo ? [{ icone: <Radar className="w-5 h-5" strokeWidth={1.5} />, texto: t.incAcompanhamento }] : []),
    ...(chegada ? [{ icone: <Clock className="w-5 h-5" strokeWidth={1.5} />, texto: t.incEsperamos }] : []),
    ...(inc.placaComNome ? [{ icone: <Signpost className="w-5 h-5" strokeWidth={1.5} />, texto: t.incPlaca }] : []),
    ...(inc.cadeiraCrianca && s?.criancas.length ? [{ icone: <Armchair className="w-5 h-5" strokeWidth={1.5} />, texto: t.incCadeira }] : []),
    ...(inc.ivaIncluido ? [{ icone: <Receipt className="w-5 h-5" strokeWidth={1.5} />, texto: t.incIva }] : []),
  ];

  const temDesconto = typeof r.valorNormal === "number" && r.valorNormal > valor;
  const mostraRelogio = expira !== null && (pag === "stripe" || pag === "ensaio");

  return (
    <div className="max-w-[480px] lg:max-w-5xl mx-auto">
      <h1 className="text-2xl md:text-4xl font-bold leading-tight text-[var(--hub-white)] mb-6 lg:mb-8 max-w-2xl" style={E.letraTitulo}>
        {chegada ? t.fraseChegada : t.fraseOutros}
      </h1>
      {/* computador: à esquerda valor e viagem; à direita a Stripe e a confiança, fixas ao rolar. Telemóvel: valor → viagem → Stripe → confiança */}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_440px] lg:gap-8 lg:items-start">
        <div className="flex flex-col gap-5">
          <div className={`${E.cartao} res-entrar`}>
            <p className={E.rotuloSeccao}>{t.oSeuValor}</p>
            {temDesconto && (
              <p className="text-[var(--hub-muted)] text-sm mb-1">
                <s>{fmt(t.precoNormal, { v: formatarValor(r.valorNormal as number, r.moeda, lingua) })}</s> · {t.descontoPrimeira}
              </p>
            )}
            <p className="font-bold text-[var(--hub-white)] leading-none" style={{ ...E.letraTitulo, fontSize: "clamp(3.25rem, 12vw, 4.5rem)", letterSpacing: "-0.02em" }}>
              {formatarValor(valor, r.moeda, lingua)}
            </p>
            {mostraRelogio && (
              <div className="mt-5">
                <Relogio ate={expira as number} t={t} onFim={tempoAcabou} />
              </div>
            )}
          </div>

          {dados && (
            <div className={E.cartao}>
              <p className={E.rotuloSeccao}>{t.aViagem}</p>
              <Percurso p={dados} t={t} lingua={lingua} />
              {incluido.length > 0 && (
                <div className="mt-6 pt-5 border-t border-[var(--hub-line)]">
                  <p className={E.rotuloCampo}>{t.incluido}</p>
                  <div className="flex flex-col gap-3 mt-3">
                    {incluido.map((x) => (
                      <div key={x.texto} className={E.vantagem}>
                        <span className={E.vantagemIcone}>{x.icone}</span>
                        <span className={E.vantagemTexto}>{x.texto}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="lg:sticky lg:top-6 flex flex-col gap-5">
          <div className={E.cartao}>
            <p className={E.rotuloSeccao}>{t.pagamento}</p>
            {pag === "a_preparar" && (
              <div className="grid place-items-center min-h-[340px] text-center" role="status">
                <p className="text-[var(--hub-muted)] text-sm">{t.aPreparar}</p>
              </div>
            )}
            {pag === "stripe" && <div ref={caixaStripe} className="min-h-[340px]" />}
            {pag === "ensaio" && (
              <div className="rounded-xl border border-dashed border-[var(--hub-line-campo)] bg-[var(--hub-black)] px-6 py-10 text-center">
                <p className="text-[var(--hub-white)] text-base font-semibold">{t.ensaio}</p>
                <p className="text-[var(--hub-muted)] text-sm mt-1">{t.ensaioNota}</p>
              </div>
            )}
            {pag === "esgotado" && (
              <div className="text-center py-6" role="status">
                <p className="text-[var(--hub-white)] text-base font-semibold">{t.tempoAcabou}</p>
                <p className="text-[var(--hub-muted)] text-sm mt-1 mb-5">{t.tempoAcabouNota}</p>
                <button type="button" onClick={preparar} className={E.botao}>
                  {t.confirmarDeNovo}
                </button>
              </div>
            )}
            {pag === "indisponivel" && (
              <div className="text-center py-6" role="status">
                <p className="text-[var(--hub-muted)] text-sm mb-5">{t.pagIndisponivel}</p>
                <button type="button" onClick={preparar} className={E.botao}>
                  {t.tentarDeNovo}
                </button>
              </div>
            )}
          </div>
          <Confianca t={t} whatsapp={whatsapp} />
        </div>
      </div>
    </div>
  );
}
