"use client";

// 22/12: a faixa de baixo — o que se está a guardar por trás, o que ficou guardado e o que falhou.
// «Guardado» só aparece com a resposta do servidor. O que falha não sai sozinho: «Tentar outra vez» ou «Voltar ao cliente».

import { useMemo } from "react";
import { Check, TriangleAlert } from "lucide-react";
import { primeiroNome, textoResultado } from "@/lib/crm/crm";
import type { PorGuardar } from "@/lib/crm/rapidez";
import { BOTAO_LINHA, BOTAO_OURO, CARTAO } from "./estilo";

export interface AvisoGuardado {
  chave: string;
  nome: string;
  resultado: string;
  ensaio: boolean;
  meta: boolean;
  link: string;
  avisos: string[];
}

const CORES_CONFETE = ["#f0d030", "#ffffff", "#f0d030", "#34d399", "#d4b828"];

/** Os confetes caem por cima do ecrã sem tapar nada: a assistente já está no cliente seguinte. */
function Confetes() {
  const confetes = useMemo(
    () =>
      Array.from({ length: 36 }, (_, i) => ({
        left: `${(i * 97) % 100}%`,
        cor: CORES_CONFETE[i % CORES_CONFETE.length],
        atraso: `${(i % 9) * 0.06}s`,
        dx: `${((i * 37) % 120) - 60}px`,
        rot: `${360 + ((i * 53) % 540)}deg`,
      })),
    [],
  );
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-50 overflow-hidden">
      {confetes.map((c, i) => (
        <span
          key={i}
          className="crm-confete"
          style={{ left: c.left, background: c.cor, animationDelay: c.atraso, ["--dx" as string]: c.dx, ["--rot" as string]: c.rot }}
        />
      ))}
    </div>
  );
}

const tituloDe = (g: AvisoGuardado) =>
  g.ensaio ? "Ensaio: nada foi gravado" : g.meta ? "Meta cumprida 🎉" : g.resultado === "COMPROU" ? "Venda feita! 🎉" : "Chamada gravada";

export default function FaixaGuardar({
  porGuardar,
  guardadas,
  onTentar,
  onVoltar,
  onFechar,
}: {
  porGuardar: PorGuardar[];
  guardadas: AvisoGuardado[];
  onTentar: (x: PorGuardar) => void;
  onVoltar: (x: PorGuardar) => void;
  onFechar: (chave: string) => void;
}) {
  if (!porGuardar.length && !guardadas.length) return null;
  const festa = guardadas.find((g) => !g.ensaio && (g.meta || g.resultado === "COMPROU"));
  const quem = (nome: string, resultado: string) => `${nome || "Cliente sem nome"} · ${textoResultado(resultado)}`;
  return (
    <>
      {/* o espaço da faixa no fim da página, para não tapar o último botão */}
      <div aria-hidden className="h-24" />
      {festa && <Confetes key={festa.chave} />}
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex flex-col items-center gap-2 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        {porGuardar.map((x) =>
          x.estado === "erro" ? (
            <div key={x.chave} data-testid="guardar-erro" data-ref={x.cartao.ref} role="alert" className={`${CARTAO} pointer-events-auto flex w-full max-w-md flex-col gap-2 p-3 shadow-lg`} style={{ borderColor: "#C06060", background: "#2a1414" }}>
              <p className="flex items-center gap-2 text-[15px] font-bold">
                <TriangleAlert aria-hidden className="size-5 shrink-0 text-[var(--erro)]" /> Não ficou guardado
              </p>
              <p className="text-sm">{quem(primeiroNome(x.cartao.nome), x.resultado)}</p>
              <p className="text-sm text-[var(--erro)]">{x.erro}</p>
              <div className="grid grid-cols-2 gap-2">
                <button type="button" data-testid="guardar-tentar" onClick={() => onTentar(x)} className={`${BOTAO_OURO} text-sm`}>
                  Tentar outra vez
                </button>
                <button type="button" data-testid="guardar-voltar" onClick={() => onVoltar(x)} className={`${BOTAO_LINHA} text-sm`}>
                  Voltar ao cliente
                </button>
              </div>
            </div>
          ) : (
            <p key={x.chave} data-testid="a-guardar" role="status" className={`${CARTAO} pointer-events-auto flex w-full max-w-md items-center gap-2 p-3 text-sm shadow-lg`}>
              <span aria-hidden className="size-4 shrink-0 animate-spin rounded-full border-2 border-[var(--linha)] border-t-[var(--ouro)]" />
              <span className="min-w-0 truncate">
                {x.estado === "a-confirmar" ? "Sem resposta: a confirmar se ficou guardado…" : "A guardar…"} {quem(primeiroNome(x.cartao.nome), x.resultado)}
              </span>
            </p>
          ),
        )}
        {guardadas.map((g) => (
          <button
            key={g.chave}
            type="button"
            data-testid="celebracao"
            data-resultado={g.resultado}
            onClick={() => onFechar(g.chave)}
            className={`${CARTAO} crm-celebrar pointer-events-auto flex w-full max-w-md cursor-pointer items-center gap-3 p-3 text-left shadow-lg ${g.ensaio ? "" : "border-[var(--ouro)]/60"}`}
          >
            <span aria-hidden className={`flex size-7 shrink-0 items-center justify-center rounded-full ${g.ensaio ? "bg-[var(--elevado)]" : "bg-[var(--ouro)]"}`}>
              {g.ensaio ? "⚠️" : <Check className="size-4 text-[#0a0a0a]" strokeWidth={3} />}
            </span>
            <span role="status" className="min-w-0">
              <span className="block text-[15px] font-bold">{tituloDe(g)}</span>
              <span className="block truncate text-sm text-[var(--fraco)]">{quem(g.nome, g.resultado)}</span>
              {[g.link, ...g.avisos].filter(Boolean).map((a, i) => (
                <span key={i} className="block text-sm text-[var(--fraco)]">
                  {a}
                </span>
              ))}
            </span>
          </button>
        ))}
      </div>
    </>
  );
}
