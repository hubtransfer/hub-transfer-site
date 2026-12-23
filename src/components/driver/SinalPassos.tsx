"use client";

// Os avisos dos passos do motorista (23/12): um sinal pequeno por baixo do cabeçalho e, se o servidor recusar, o porquê.
// Flutuam por cima da página: nada muda de sítio quando aparecem ou desaparecem.
import { Check, CloudOff, TriangleAlert } from "lucide-react";
import Icone from "@/components/shared/Icone";
import type { Recusa, Sinal, TipoPasso } from "@/lib/passos";

export function SinalPassos({ sinal }: { sinal: Sinal }) {
  return (
    <div className="sticky top-[72px] z-40 h-0 flex justify-center pointer-events-none" role="status" aria-live="polite">
      {sinal && (
        <span data-testid="sinal-passos" data-sinal={sinal}
          className={`mt-1 h-6 inline-flex items-center gap-1.5 rounded-full border bg-[#0A0A0A] px-3 font-mono text-[11px] font-semibold whitespace-nowrap shadow-lg ${
            sinal === "guardado" ? "border-[#22C55E]/50 text-txt-verde" : sinal === "sem_rede" ? "border-[#F0D030]/50 text-[#F0D030]" : "border-[#3A3A3A] text-[#D4D4D4]"}`}>
          {sinal === "a_guardar" && <span className="w-1.5 h-1.5 rounded-full bg-[#F0D030] animate-pulse" aria-hidden />}
          {sinal === "guardado" && <Icone de={Check} />}
          {sinal === "sem_rede" && <Icone de={CloudOff} />}
          {sinal === "a_guardar" ? "A guardar" : sinal === "guardado" ? "Guardado" : "Sem rede: guardamos assim que voltar"}
        </span>
      )}
    </div>
  );
}

// Os nomes dos passos, tal como já aparecem na linha dos estados
const NOME: Record<TipoPasso, string> = {
  A_CAMINHO: "A caminho", NO_LOCAL: "No local", EM_VIAGEM: "Cliente a bordo", FINALIZADO: "Concluída", CONCLUIR: "Concluída", NO_SHOW: "Cliente No-Show",
};

export function AvisoRecusa({ recusas, nome, onFechar }: { recusas: Recusa[]; nome: (r: Recusa) => string; onFechar: (idPedido: string) => void }) {
  if (!recusas.length) return null;
  return (
    <div className="fixed inset-x-0 bottom-0 z-[60] px-4 pb-[max(1rem,env(safe-area-inset-bottom))] space-y-2 pointer-events-none">
      {recusas.slice(-2).map((r) => (
        <div key={r.idPedido} role="alert" data-testid="passo-recusado"
          className="pointer-events-auto mx-auto max-w-md rounded-xl border border-[#EF4444]/50 bg-[#1A1111] px-4 py-3 shadow-2xl flex items-start gap-3">
          <span className="text-txt-vermelho mt-0.5"><Icone de={TriangleAlert} tamanho={18} /></span>
          <p className="flex-1 min-w-0 text-sm text-white">
            <span className="font-bold">«{NOME[r.tipo]}» não ficou guardado{nome(r) ? ` · ${nome(r)}` : ""}</span>
            <span className="block text-[#D4D4D4] break-words">{r.motivo}</span>
          </p>
          <button type="button" onClick={() => onFechar(r.idPedido)} className="h-11 -my-1 px-3 font-mono text-sm font-bold text-[#F0D030]">OK</button>
        </div>
      ))}
    </div>
  );
}
