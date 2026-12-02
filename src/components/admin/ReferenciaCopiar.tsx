"use client";

import { useEffect, useRef, useState } from "react";
import VooLink, { urlVoo } from "./VooLink";

/* A referência da reserva (Talixo, Heycars, World Transfer… e as nossas W-…, M-…) com um botão para copiar.
   SÓ no painel do gestor (/admin/trips, papel admin): quem a usa tem de garantir isso. O motorista nunca vê a referência
   nem o nome da operadora (o cartão partilhado só a mostra com mode === "admin"). */

async function copiarTexto(t: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(t);
    return true;
  } catch {
    // sem a API (http, browser antigo): o truque da caixa de texto escondida
    try {
      const a = document.createElement("textarea");
      a.value = t;
      a.setAttribute("readonly", "");
      a.style.cssText = "position:fixed;opacity:0;left:-9999px";
      document.body.appendChild(a);
      a.select();
      const ok = document.execCommand("copy");
      a.remove();
      return ok;
    } catch {
      return false;
    }
  }
}

/** Só para o ecrã: «HEY - AT0001» → «HEY-AT0001». Copia-se SEMPRE a referência tal como está. */
export const refParaEcra = (r: string) => r.replace(/\s*([-–—/])\s*/g, "$1").replace(/\s+/g, " ").trim();

function IconeCopiar() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="w-3.5 h-3.5">
      <rect x="9" y="9" width="12" height="12" rx="2" />
      <path d="M5 15V5a2 2 0 0 1 2-2h10" />
    </svg>
  );
}

/** Uma só linha, letra pequena mono e cinzenta: «REF HEY-AT0001» + ícone de copiar (✓ durante 2 s) + o voo à direita.
 *  Referência comprida demais: corta no fim com «…» no ecrã, mas copia-se inteira. */
export default function ReferenciaCopiar({ referencia, voo, className = "" }: { referencia?: string; voo?: string; className?: string }) {
  const ref = String(referencia || "").trim();
  const [estado, setEstado] = useState<"" | "ok" | "falhou">("");
  const relogio = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (relogio.current) clearTimeout(relogio.current);
  }, []);
  const temVoo = !!urlVoo(voo);
  if (!ref && !temVoo) return null;

  const copiar = async (e: React.MouseEvent) => {
    e.stopPropagation(); // o cartão abre/fecha ao clicar: copiar não mexe nele
    const ok = await copiarTexto(ref);
    setEstado(ok ? "ok" : "falhou");
    if (relogio.current) clearTimeout(relogio.current);
    relogio.current = setTimeout(() => setEstado(""), 2000);
  };

  return (
    <div className={`flex items-center gap-1.5 min-w-0 whitespace-nowrap font-mono text-[11px] leading-5 text-zinc-500 ${className}`} data-testid="referencia">
      {ref && (
        <>
          <span className="flex-shrink-0 text-[10px] uppercase tracking-wider text-zinc-600">Ref</span>
          <span className="min-w-0 truncate text-zinc-400 select-all" title={ref}>
            {refParaEcra(ref)}
          </span>
          <button
            type="button"
            onClick={copiar}
            aria-label={`Copiar a referência ${ref}`}
            title="Copiar a referência"
            className={`flex-shrink-0 -my-1 inline-flex items-center justify-center w-7 h-7 rounded transition-colors ${
              estado === "ok" ? "text-[#22C55E]" : estado === "falhou" ? "text-[#F87171]" : "text-zinc-500 hover:text-[#D4A017]"
            }`}
          >
            {estado === "ok" ? <span aria-hidden="true" className="text-sm leading-none">✓</span> : estado === "falhou" ? <span aria-hidden="true" className="text-sm leading-none">!</span> : <IconeCopiar />}
          </button>
          <span className="sr-only" aria-live="polite">
            {estado === "ok" ? "Referência copiada" : estado === "falhou" ? "Não foi possível copiar" : ""}
          </span>
        </>
      )}
      {temVoo && <VooLink voo={voo} className="ml-auto flex-shrink-0 text-[11px]" />}
    </div>
  );
}
