"use client";

import { useEffect, useRef } from "react";
import type { StripeEmbeddedCheckout } from "@stripe/stripe-js";

/* O Stripe Embedded Checkout com o clientSecret do reservaARevelar / reservaAPagar. A Stripe só aceita um checkout por página:
   ao mudar o segredo (sessão nova) ou ao sair, o anterior é destruído. O stripe-js só é carregado aqui (não pesa na página inicial). */

const CHAVE_STRIPE = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY || "";
export const temChaveStripe = !!CHAVE_STRIPE;

export default function StripeEmbutida({ clientSecret, onFalha }: { clientSecret: string; onFalha: () => void }) {
  const caixa = useRef<HTMLDivElement>(null);
  const falha = useRef(onFalha);
  useEffect(() => {
    falha.current = onFalha;
  }, [onFalha]);

  useEffect(() => {
    if (!clientSecret || !caixa.current) return;
    let vivo = true;
    let checkout: StripeEmbeddedCheckout | null = null;
    (async () => {
      try {
        const { loadStripe } = await import("@stripe/stripe-js");
        const stripe = await loadStripe(CHAVE_STRIPE);
        if (!stripe || !vivo || !caixa.current) return;
        const c = await stripe.createEmbeddedCheckoutPage({ fetchClientSecret: async () => clientSecret });
        if (!vivo || !caixa.current) {
          c.destroy();
          return;
        }
        checkout = c;
        c.mount(caixa.current);
      } catch {
        if (vivo) falha.current();
      }
    })();
    return () => {
      vivo = false;
      try {
        checkout?.destroy();
      } catch {
        /* já fechado */
      }
    };
  }, [clientSecret]);

  return <div ref={caixa} className="min-h-[340px]" />;
}
