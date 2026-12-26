"use client";

// 26/12: a recolha já não é a morada do cliente: um toque repõe-a, com a zona e o preço que tinha.
import { Undo2 } from "lucide-react";
import { BOTAO_LINHA } from "./estilo";

export function VoltarMorada({ texto, onClick }: { texto: string; onClick: () => void }) {
  return (
    <button type="button" data-testid="voltar-morada" onClick={onClick} className={`${BOTAO_LINHA} h-auto min-h-12 justify-start gap-3 border-[var(--ouro)]/50 px-3 py-2 text-left`}>
      <Undo2 aria-hidden className="size-5 shrink-0 text-[var(--ouro)]" />
      <span className="min-w-0">
        <span className="block text-sm font-bold text-[var(--ouro)]">Voltar à morada do cliente</span>
        <span className="block truncate text-xs font-normal text-[var(--fraco)]">{texto}</span>
      </span>
    </button>
  );
}
