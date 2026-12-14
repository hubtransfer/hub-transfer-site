"use client";

// Pastilha do topo do Plano do Dia (14/12/2026): ícone de traço (lucide-react) + número, com uma dica com o
// nome («Chegadas», «Recolhas»…) ao passar o rato, ao ganhar o foco do teclado ou ao tocar (some ao fim de
// 1,6 s). O ícone usa a cor do texto da pastilha (currentColor): a mesma regra de contraste de 7:1.
// Com onClick é um botão (filtro); sem onClick é só informação.

import { useEffect, useRef, useState, type ComponentType } from "react";

export interface Icone {
  size?: number;
  strokeWidth?: number;
  className?: string;
  "aria-hidden"?: boolean;
}

const TAM_ICONE = 14;
const TRACO = 2;
const DICA_MS = 1600;

export default function PastilhaTopo({
  nome,
  Icone,
  texto,
  className,
  onClick,
  ativa,
  testId,
}: {
  /** O nome da pastilha: vai para a dica e para os leitores de ecrã */
  nome: string;
  Icone: ComponentType<Icone>;
  /** O que se lê na pastilha a seguir ao ícone (ex.: «3» ou «Sedan 2») */
  texto: string;
  className: string;
  onClick?: () => void;
  ativa?: boolean;
  testId?: string;
}) {
  const [dica, setDica] = useState(false);
  const relogio = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (relogio.current) clearTimeout(relogio.current); }, []);

  const mostrarPorUmTempo = () => {
    setDica(true);
    if (relogio.current) clearTimeout(relogio.current);
    relogio.current = setTimeout(() => setDica(false), DICA_MS);
  };

  const comum = {
    "data-testid": testId,
    "aria-label": `${nome}: ${texto}`,
    title: nome,
    onPointerEnter: (e: React.PointerEvent) => { if (e.pointerType === "mouse") setDica(true); },
    onPointerLeave: (e: React.PointerEvent) => { if (e.pointerType === "mouse") setDica(false); },
    onPointerDown: (e: React.PointerEvent) => { if (e.pointerType !== "mouse") mostrarPorUmTempo(); },
    // Só o foco do teclado abre a dica (no Safari, tocar também dá foco: aí manda o temporizador do toque)
    onFocus: (e: React.FocusEvent<HTMLElement>) => { let teclado = false; try { teclado = e.currentTarget.matches(":focus-visible"); } catch { /* */ } if (teclado) setDica(true); },
    onBlur: () => setDica(false),
    className: `relative inline-flex items-center gap-1.5 ${className}`,
  };

  const conteudo = (
    <>
      <Icone size={TAM_ICONE} strokeWidth={TRACO} aria-hidden className="shrink-0" />
      <span aria-hidden>{texto}</span>
      {dica && (
        <span
          role="tooltip"
          data-testid="pastilha-dica"
          className="pointer-events-none absolute left-1/2 top-full z-30 mt-1.5 -translate-x-1/2 whitespace-nowrap rounded-md border border-[#3A3A3A] bg-[#0A0A0A] px-2 py-1 font-mono text-[11px] font-bold text-white shadow-lg"
        >
          {nome}
        </span>
      )}
    </>
  );

  if (onClick) {
    return (
      <button type="button" aria-pressed={ativa} onClick={onClick} {...comum}>
        {conteudo}
      </button>
    );
  }
  return (
    <span tabIndex={0} {...comum}>
      {conteudo}
    </span>
  );
}
