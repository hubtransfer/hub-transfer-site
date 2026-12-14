import type React from "react";

/* Aviso da Talixo (14/12/2026, 4.ª versão) — motorista E gestor, no lugar da barra de passos.
   «INICIE NA APP TALIXO» em letras maiores do que a hora, fundo branco com texto preto
   (≈ 19:1, legível ao sol) e contorno preto em cima e em baixo, com a luz a passar por trás do texto; ocupa a largura toda do cartão. Sem botão nem link.
   No motorista, tocar ou arrastar em cima dele (no cartão aberto) volta o ecrã de paragem: o cartão
   passa onPointerDown. Com as animações desligadas, fica parado (a cor fica).
   .talixo-painel: a regra «texto preto no cartão laranja» não lhe toca. */

export default function AvisoTalixo({
  className = "",
  zona = false,
  onPointerDown,
}: {
  className?: string;
  /** no cartão aberto do motorista: a zona onde estava a barra de passos */
  zona?: boolean;
  onPointerDown?: (e: React.PointerEvent) => void;
}) {
  return (
    <div
      data-testid="aviso-talixo"
      data-zona={zona ? "1" : undefined}
      role="note"
      onPointerDown={onPointerDown}
      onClick={onPointerDown ? (e) => e.stopPropagation() : undefined}
      className={`aviso-talixo talixo-painel px-3 py-4 text-center select-none ${zona ? "touch-none" : ""} ${className}`}
    >
      <p className="relative font-black leading-[1.05] tracking-tight text-[#0A0A0A]" style={{ fontSize: "1.85rem" }}>
        INICIE NA APP TALIXO
      </p>
    </div>
  );
}
