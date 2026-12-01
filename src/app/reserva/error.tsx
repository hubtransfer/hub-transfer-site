"use client";

import { useEffect, useState } from "react";
import * as E from "@/components/reserva/estilos";
import { Topo } from "@/components/reserva/Pecas";
import { linguaDoBrowser, textos } from "@/lib/reserva/textos";

/* Última rede da /reserva: se algum erro escapar às proteções dos ecrãs, o cliente vê uma mensagem simples e um botão,
   nunca o «This page couldn't load». O pedido feito continua guardado (sessionStorage) e é retomado ao tentar de novo. */

export default function ErroReserva({ error, reset }: { error: Error; reset: () => void }) {
  const [t, setT] = useState(textos("PT"));
  useEffect(() => {
    setT(textos(linguaDoBrowser()));
    console.error("[reserva] erro recuperado:", error?.message);
  }, [error]);
  return (
    <>
      <Topo />
      <main className="px-6 pt-8 pb-16 md:pt-12">
        <div className="max-w-[480px] mx-auto">
          <div className={E.cartao}>
            <h1 className="text-xl font-bold text-[var(--hub-white)] mb-5">{t.falha}</h1>
            <button type="button" onClick={reset} className={E.botao}>
              {t.tentarDeNovo}
            </button>
          </div>
        </div>
      </main>
    </>
  );
}
