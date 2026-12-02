"use client";

import { useEffect, useRef, useState } from "react";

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

export default function ReferenciaCopiar({ referencia, compacta = false }: { referencia?: string; compacta?: boolean }) {
  const ref = String(referencia || "").trim();
  const [estado, setEstado] = useState<"" | "ok" | "falhou">("");
  const relogio = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (relogio.current) clearTimeout(relogio.current);
  }, []);
  if (!ref) return null;

  const copiar = async (e: React.MouseEvent) => {
    e.stopPropagation(); // o cartão abre/fecha ao clicar: copiar não mexe nele
    const ok = await copiarTexto(ref);
    setEstado(ok ? "ok" : "falhou");
    if (relogio.current) clearTimeout(relogio.current);
    relogio.current = setTimeout(() => setEstado(""), 1800);
  };

  return (
    <span className={`flex flex-wrap items-center gap-x-1.5 gap-y-0.5 min-w-0 ${compacta ? "" : "mt-1"}`} data-testid="referencia">
      <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-500 flex-shrink-0">Ref</span>
      <span className={`font-mono ${compacta ? "text-[10px]" : "text-xs"} text-zinc-200 break-all select-all`} title={ref}>
        {ref}
      </span>
      <button
        type="button"
        onClick={copiar}
        aria-label={`Copiar a referência ${ref}`}
        className={`flex-shrink-0 font-mono text-[10px] px-1.5 py-0.5 rounded border transition-colors ${
          estado === "ok"
            ? "border-[#22C55E]/50 text-[#22C55E]"
            : estado === "falhou"
              ? "border-red-400/50 text-red-400"
              : "border-zinc-700 text-zinc-400 hover:text-[#D4A017] hover:border-[#D4A017]/40"
        }`}
      >
        {estado === "ok" ? "Copiada ✓" : estado === "falhou" ? "Não copiou" : "Copiar"}
      </button>
      <span className="sr-only" aria-live="polite">
        {estado === "ok" ? "Referência copiada" : ""}
      </span>
    </span>
  );
}
