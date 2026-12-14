import type { LucideIcon } from "lucide-react";

/**
 * Ícone de traço (lucide-react) no lugar dos antigos emojis — 14/12/2026.
 * Uma só medida para todos: 14 px e traço 2, na cor do texto à volta
 * (currentColor), por isso segue a mesma regra de contraste de 7:1 do texto.
 * Só os ícones grandes dos ecrãs vazios e a barra de baixo usam `tamanho`.
 */
export const ICONE_TAMANHO = 14;
export const ICONE_TRACO = 2;

export default function Icone({
  de: De,
  tamanho = ICONE_TAMANHO,
  className = "",
}: {
  de: LucideIcon;
  tamanho?: number;
  className?: string;
}) {
  return (
    <De
      size={tamanho}
      strokeWidth={ICONE_TRACO}
      aria-hidden
      data-icone=""
      className={`inline-block shrink-0 align-[-0.15em] ${className}`}
    />
  );
}
