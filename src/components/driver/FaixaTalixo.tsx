"use client";

import { useEffect, useState } from "react";
import { enderecoAppTalixo, sistemaDo, type Sistema } from "@/lib/talixo";

/* Faixa «Abrir app da Talixo» (14/12/2026) — SÓ no motorista, no lugar da barra
   de 4 passos e do gesto de concluir. Os passos destas viagens fazem-se na app
   da Talixo; a sincronização trá-los para o HUB-Central.
   Única exceção ao «o motorista nunca vê a operadora»: o nome aparece aqui.
   O brilho (.faixa-talixo) é uma luz que passa por trás do texto; o texto e o
   botão ficam sempre por cima, com contraste alto (preto sobre dourado).
   Com as animações desligadas no telemóvel, a faixa fica parada. */

export default function FaixaTalixo() {
  const [sistema, setSistema] = useState<Sistema>("outro");
  useEffect(() => {
    setSistema(sistemaDo(navigator.userAgent, navigator.maxTouchPoints || 0));
  }, []);
  const href = enderecoAppTalixo(sistema);
  const web = href.startsWith("http");

  return (
    <div
      data-testid="faixa-talixo"
      className="faixa-talixo mx-4 my-2 rounded-2xl px-4 py-3"
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <p className="relative text-center text-[13px] font-extrabold leading-snug text-[#0A0A0A]">
        Esta viagem faz-se na app da Talixo
      </p>
      <p className="relative text-center text-[11px] font-semibold leading-snug text-[#0A0A0A]/80">
        Todos os passos: chegada, cliente a bordo e fim.
      </p>
      <a
        href={href}
        {...(web ? { target: "_blank", rel: "noopener noreferrer" } : {})}
        data-testid="abrir-app-talixo"
        className="relative mt-2.5 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#0A0A0A] font-mono text-sm font-bold text-[var(--hub-gold)] active:opacity-80"
      >
        Abrir app da Talixo <span aria-hidden>↗</span>
      </a>
    </div>
  );
}
