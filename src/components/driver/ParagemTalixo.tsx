"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

/* Ecrã de paragem da Talixo (14/12/2026) — SÓ no motorista. Ao abrir uma viagem da Talixo, antes de
   tudo, um ecrã cheio: para passar, SEGURAR «Entendi» durante 2 s (a barra enche; largar antes volta
   a zero). Aparece uma vez por viagem (o cartão guarda no telemóvel) e volta se o motorista tocar na
   zona onde estava a barra de passos.
   Portal para o <body>: o cartão tem transform (framer-motion) e um «fixed» lá dentro ficaria preso a ele. */

export const SEGURAR_MS = 2000;

export default function ParagemTalixo({ onEntendi }: { onEntendi: () => void }) {
  const [progresso, setProgresso] = useState(0);
  const inicio = useRef<number | null>(null);
  const raf = useRef<number | null>(null);
  const botao = useRef<HTMLButtonElement | null>(null);
  const feito = useRef(false);

  const parar = useCallback(() => {
    if (raf.current !== null) cancelAnimationFrame(raf.current);
    raf.current = null;
    inicio.current = null;
    if (!feito.current) setProgresso(0);
  }, []);

  const passo = useCallback(() => {
    if (inicio.current === null) return;
    const p = Math.min(1, (performance.now() - inicio.current) / SEGURAR_MS);
    setProgresso(p);
    if (p >= 1) {
      feito.current = true;
      raf.current = null;
      inicio.current = null;
      try { navigator.vibrate?.(60); } catch { /* sem vibração */ }
      onEntendi();
      return;
    }
    raf.current = requestAnimationFrame(passo);
  }, [onEntendi]);

  const comecar = useCallback(() => {
    if (feito.current || inicio.current !== null) return;
    inicio.current = performance.now();
    raf.current = requestAnimationFrame(passo);
  }, [passo]);

  // ecrã cheio: a página por baixo não rola; o foco vai para o «Entendi»
  useEffect(() => {
    const antes = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    botao.current?.focus();
    return () => {
      document.body.style.overflow = antes;
      if (raf.current !== null) cancelAnimationFrame(raf.current);
    };
  }, []);

  const segundos = Math.max(0, Math.ceil((1 - progresso) * (SEGURAR_MS / 1000)));

  return createPortal(
    <div
      data-testid="paragem-talixo"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="paragem-talixo-titulo"
      aria-describedby="paragem-talixo-texto"
      className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[var(--hub-gold)] px-6 text-center text-[#0A0A0A]"
      style={{ paddingTop: "max(1.5rem, env(safe-area-inset-top))", paddingBottom: "max(1.5rem, env(safe-area-inset-bottom))" }}
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div aria-hidden className="mb-6 flex h-24 w-24 items-center justify-center rounded-full border-[6px] border-[#0A0A0A] text-5xl font-black">!</div>
      <h2 id="paragem-talixo-titulo" className="text-[2rem] font-black leading-tight tracking-tight">
        PARE<br />ESTA VIAGEM É DA TALIXO
      </h2>
      <p id="paragem-talixo-texto" className="mt-4 max-w-xs text-lg font-bold leading-snug">
        Faça tudo na app da Talixo: chegada, cliente a bordo e fim.
      </p>

      <button
        ref={botao}
        type="button"
        data-testid="paragem-entendi"
        aria-label="Entendi — segure 2 segundos"
        className="relative mt-10 h-16 w-full max-w-xs touch-none select-none overflow-hidden rounded-2xl bg-[#0A0A0A] font-mono text-lg font-bold text-[var(--hub-gold)] outline-offset-4 focus-visible:outline focus-visible:outline-4 focus-visible:outline-[#0A0A0A]"
        style={{ WebkitTouchCallout: "none", WebkitUserSelect: "none" }}
        onPointerDown={(e) => { e.preventDefault(); e.currentTarget.setPointerCapture?.(e.pointerId); comecar(); }}
        onPointerUp={parar}
        onPointerCancel={parar}
        onLostPointerCapture={parar}
        onContextMenu={(e) => e.preventDefault()}
        onKeyDown={(e) => { if ((e.key === " " || e.key === "Enter") && !e.repeat) { e.preventDefault(); comecar(); } }}
        onKeyUp={(e) => { if (e.key === " " || e.key === "Enter") parar(); }}
      >
        <span aria-hidden data-testid="paragem-barra" className="absolute inset-y-0 left-0 bg-[#FFFFFF]/30" style={{ width: `${progresso * 100}%` }} />
        <span className="relative">{progresso > 0 && progresso < 1 ? `A segurar… ${segundos} s` : "Entendi"}</span>
      </button>
      <p className="mt-3 text-sm font-semibold">Segure o botão 2 segundos</p>
    </div>,
    document.body,
  );
}
