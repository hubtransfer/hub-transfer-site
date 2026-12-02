"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import type { StripeEmbeddedCheckout } from "@stripe/stripe-js";

/* O Stripe Embedded Checkout (ui_mode embedded_page) com o clientSecret do reservaARevelar / reservaAPagar, montado com
   createEmbeddedCheckoutPage({ fetchClientSecret }) como pede o @stripe/stripe-js 10 (Stripe.js «endive»).
   A Stripe só aceita um checkout por página: ao mudar o segredo (sessão nova) ou ao sair, o anterior é destruído.
   O stripe-js só é carregado aqui (não pesa na página inicial).

   Nunca deixar o ecrã da Stripe sozinho:
   - a sessão e a chave publicável de modos diferentes (cs_test_ com pk_live_, ou o contrário) → nem se monta: onFalha;
   - a Stripe não carrega, dá erro ou não monta em 10 s → onFalha (a página mostra o nosso cartão de erro no lugar);
   - montou mas a Stripe não avisa que desenhou o formulário (checkoutRendered) em 10 s → o nosso cartão aparece por baixo
     (o formulário fica, para o caso de estar bom; o cliente tem sempre «Tentar de novo» e o WhatsApp). */

const CHAVE_STRIPE = (process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY || "").trim();
export const temChaveStripe = !!CHAVE_STRIPE;
const LIMITE_MS = 10_000;

/** "live" | "test" | null (desconhecido) — só pelo prefixo; nunca se mostra nem regista o resto. */
export function modoDe(valor: string, prefixo: "pk" | "cs"): "live" | "test" | null {
  const m = new RegExp(`^${prefixo}_(live|test)_`).exec(valor || "");
  return m ? (m[1] as "live" | "test") : null;
}

/** A sessão e a chave publicável são do mesmo modo? (desconhecido conta como sim: não se bloqueia por um formato novo) */
export function modosBatem(clientSecret: string, chave = CHAVE_STRIPE): boolean {
  const s = modoDe(clientSecret, "cs");
  const k = modoDe(chave, "pk");
  return !s || !k || s === k;
}

export default function StripeEmbutida({
  clientSecret,
  onFalha,
  onEnvio,
  semSinal,
}: {
  clientSecret: string;
  onFalha: () => void;
  /** o cliente carregou em pagar (true) ou o pagamento falhou (false) — para não fechar o prazo a meio de um pagamento */
  onEnvio?: (aPagar: boolean) => void;
  /** o nosso cartão, mostrado por baixo se a Stripe não confirmar que desenhou o formulário em 10 s */
  semSinal: ReactNode;
}) {
  const caixa = useRef<HTMLDivElement>(null);
  const falha = useRef(onFalha);
  const envio = useRef(onEnvio);
  const [desenhado, setDesenhado] = useState(false);
  const [mostrarAjuda, setMostrarAjuda] = useState(false);
  useEffect(() => {
    falha.current = onFalha;
    envio.current = onEnvio;
  }, [onFalha, onEnvio]);

  useEffect(() => {
    if (!clientSecret || !caixa.current) return;
    let vivo = true;
    let montado = false;
    let visto = false;
    let checkout: StripeEmbeddedCheckout | null = null;
    setDesenhado(false);
    setMostrarAjuda(false);
    const falhar = (motivo: string) => {
      if (!vivo) return;
      vivo = false;
      console.warn(`[reserva] pagamento: ${motivo}`);
      try {
        checkout?.destroy();
      } catch {
        /* já fechado */
      }
      falha.current();
    };
    if (!modosBatem(clientSecret)) {
      // sem mostrar nada das chaves: só os dois modos
      falhar(`a sessão da Stripe é de modo ${modoDe(clientSecret, "cs")} e a chave do site é de modo ${modoDe(CHAVE_STRIPE, "pk")}`);
      return;
    }
    const relogio = setTimeout(() => {
      if (!montado) falhar("a Stripe não montou em 10 s");
      else if (!visto && vivo) setMostrarAjuda(true);
    }, LIMITE_MS);
    (async () => {
      try {
        const { loadStripe } = await import("@stripe/stripe-js");
        const stripe = await loadStripe(CHAVE_STRIPE);
        if (!vivo) return;
        if (!stripe || !caixa.current) return falhar("a Stripe não carregou");
        const c = await stripe.createEmbeddedCheckoutPage({
          fetchClientSecret: async () => clientSecret,
          onAnalyticsEvent: (ev) => {
            if (!vivo) return;
            if (ev.eventType === "checkoutRendered") {
              visto = true;
              setDesenhado(true);
              setMostrarAjuda(false);
            } else if (ev.eventType === "checkoutSubmitted") envio.current?.(true);
            else if (ev.eventType === "checkoutSubmitFailed") envio.current?.(false);
          },
        });
        if (!vivo || !caixa.current) {
          c.destroy();
          return;
        }
        checkout = c;
        c.mount(caixa.current);
        montado = true;
      } catch {
        falhar("a Stripe deu erro ao montar");
      }
    })();
    return () => {
      vivo = false;
      clearTimeout(relogio);
      try {
        checkout?.destroy();
      } catch {
        /* já fechado */
      }
    };
  }, [clientSecret]);

  return (
    <>
      <div ref={caixa} className="min-h-[340px]" data-desenhado={desenhado ? "sim" : "nao"} />
      {mostrarAjuda && !desenhado && <div className="mt-4 border-t border-[var(--hub-line-campo)] pt-4">{semSinal}</div>}
    </>
  );
}
