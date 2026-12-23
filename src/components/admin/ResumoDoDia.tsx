"use client";

// O total do dia e as partes dele (23/12/2026): por estado e por motorista. Os números são sempre os do dia inteiro
// (src/lib/contagem.ts); tocar numa parte filtra a lista de baixo, sem mexer nos números.
import { ESTADOS, nomeEstado, nViagens, type Contagem, type EstadoViagem } from "@/lib/contagem";

const COR: Record<string, string> = { por_fazer: "text-white", em_curso: "text-txt-azul", concluida: "text-txt-verde", noshow: "text-txt-vermelho" };
const ROTULO: Record<string, string> = { por_fazer: "Por fazer", em_curso: "Em curso", concluida: "Concluídas", noshow: "No-show" };

export default function ResumoDoDia({ contagem: c, quando, euros, estado, motorista, onEstado, onMotorista, onTudo }: {
  contagem: Contagem;
  quando: string;
  /** O valor de cada motorista (as contas de sempre) */
  euros: Record<string, number>;
  estado: EstadoViagem | "";
  motorista: string;
  onEstado: (e: EstadoViagem) => void;
  onMotorista: (chave: string) => void;
  onTudo: () => void;
}) {
  return (
    <section data-testid="resumo-do-dia" aria-label="Viagens do dia" className="bg-hub-black-card border border-hub-gold/10 rounded-lg p-3 space-y-3">
      <div className="flex items-center justify-between gap-3">
        <button type="button" onClick={onTudo} data-testid="resumo-total" className="min-h-[36px] text-left text-lg font-bold text-hub-gold">
          {nViagens(c.total)} {quando}
        </button>
        {c.canceladas > 0 && (
          <button type="button" onClick={() => onEstado("cancelada")} aria-pressed={estado === "cancelada"} data-testid="resumo-canceladas"
            className={`min-h-[36px] shrink-0 rounded px-2 text-xs ${estado === "cancelada" ? "border border-hub-gold text-white" : "text-texto-2 underline underline-offset-2"}`}>
            {c.canceladas} {nomeEstado("cancelada", c.canceladas)}
          </button>
        )}
      </div>
      <div className="grid grid-cols-4 gap-1.5">
        {ESTADOS.map((e) => (
          <button key={e} type="button" disabled={c.porEstado[e] === 0 && estado !== e} onClick={() => onEstado(e)} aria-pressed={estado === e} data-testid={`resumo-estado-${e}`}
            className={`min-w-0 rounded-lg border px-1 py-2 text-center transition-colors ${estado === e ? "border-hub-gold bg-hub-gold/10" : "border-zinc-700 bg-[#141414]"}`}>
            <span className={`block text-lg font-bold leading-tight ${c.porEstado[e] ? COR[e] : "text-texto-2"}`}>{c.porEstado[e]}</span>
            <span className="block text-[10px] text-texto-2">{ROTULO[e]}</span>
          </button>
        ))}
      </div>
      {c.porMotorista.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
          {c.porMotorista.map((m) => (
            <button key={m.chave} type="button" onClick={() => onMotorista(m.chave)} aria-pressed={motorista === m.chave} data-testid="resumo-motorista"
              className={`flex min-h-[34px] items-center justify-between gap-2 rounded border px-2 text-xs transition-colors ${motorista === m.chave ? "border-hub-gold bg-hub-gold/10" : "border-transparent hover:bg-zinc-800/50"}`}>
              <span className="truncate font-medium text-white">{m.nome}</span>
              <span className="shrink-0 text-texto-2">
                {nViagens(m.n)}
                {m.chave in euros && <> &middot; <span className="text-hub-gold">€{euros[m.chave].toFixed(0)}</span></>}
              </span>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
