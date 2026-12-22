"use client";

// 22/12 — o orçamento rápido: as escolhas do Jantar, do Passeio e do «Outro», cada uma com o preço da tabela à vista.
// O preço da escolhida é o da cotação da venda; o das outras pergunta-se ao HUB-Central (crmVendaCotar) e fica guardado enquanto o
// ecrã está aberto. Aqui nunca há preços escritos no código: sem resposta, não se inventa.

import { useEffect, useRef, useState } from "react";
import { Check } from "lucide-react";
import type { RespostaBase } from "@/lib/crm/crm";
import { ehJantar, eur, foraDaTabela, type Opcao, type RespostaCotar, type Servico, type Tipo } from "@/lib/crm/venda";
import { ESCOLHA } from "./estilo";

type Pedir = <T extends RespostaBase>(corpo: Record<string, unknown>) => Promise<T>;

export function OpcoesServico({
  tipo,
  opcoes,
  pessoas,
  escolhido,
  precoEscolhido,
  falhou,
  pedir,
  onEscolher,
}: {
  tipo: Tipo;
  opcoes: Opcao[];
  pessoas: number;
  escolhido: string;
  /** o preço da cotação da venda (null = sem preço na tabela; undefined = ainda não chegou) */
  precoEscolhido: number | null | undefined;
  falhou: boolean;
  pedir: Pedir;
  onEscolher: (s: Servico) => void;
}) {
  /** por «serviço|pessoas»: o preço, null (sem preço na tabela) ou "erro" */
  const [precos, setPrecos] = useState<Record<string, number | null | "erro">>({});
  const pedidos = useRef(new Set<string>());
  const porPedir = opcoes
    .filter((o) => o.servico && o.codigo !== escolhido)
    .map((o) => `${o.codigo}|${pessoas}`)
    .join(",");
  useEffect(() => {
    if (!porPedir) return;
    const t = setTimeout(() => {
      for (const k of porPedir.split(",")) {
        if (pedidos.current.has(k)) continue;
        pedidos.current.add(k);
        const servico = k.split("|")[0];
        pedir<RespostaCotar>({ action: "crmVendaCotar", servico, data: "", hora: "", pessoas, malasGrandes: 0, malasCabine: 0, criancas: [], nome: "", ...(ehJantar(servico) ? { horaMesa: "" } : {}) }).then(
          (r) => setPrecos((x) => ({ ...x, [k]: r.sugerido ?? null })),
          () => {
            pedidos.current.delete(k); // volta a tentar quando as pessoas ou a escolha mudarem
            setPrecos((x) => ({ ...x, [k]: "erro" }));
          },
        );
      }
    }, 400);
    return () => clearTimeout(t);
  }, [porPedir, pessoas, pedir]);

  if (!opcoes.length)
    return (
      <p data-testid="opcoes-vazio" className="rounded-lg bg-[var(--elevado)] p-3 text-sm text-[var(--fraco)]">
        De momento não há outros serviços na tabela.
      </p>
    );
  return (
    <div role="group" aria-label={tipo === "jantar" ? "Que jantar" : tipo === "passeio" ? "Que passeio" : "Que serviço"} className="flex flex-col gap-2">
      {opcoes.map((o) => {
        const sel = o.codigo === escolhido;
        const p = !o.servico ? null : sel ? (precoEscolhido === undefined && falhou ? "erro" : precoEscolhido) : precos[`${o.codigo}|${pessoas}`];
        const semPreco = !o.servico || !foraDaTabela(o.codigo, pessoas) ? "Preço por confirmar" : "pede preço ao grupo";
        return (
          <button
            key={o.codigo}
            type="button"
            data-testid={`opcao-${o.codigo}`}
            aria-pressed={sel}
            disabled={!o.servico}
            onClick={() => o.servico && onEscolher(o.servico)}
            className={`flex min-h-14 cursor-pointer items-center justify-between gap-3 rounded-lg border px-4 py-2 text-left transition disabled:cursor-not-allowed disabled:opacity-60 ${ESCOLHA(sel)}`}
          >
            <span className="flex items-center gap-2 text-[15px] font-semibold">
              {sel && <Check aria-hidden className="size-4 shrink-0" />}
              {o.texto}
            </span>
            <span data-testid={`opcao-preco-${o.codigo}`} className={typeof p === "number" ? "text-lg font-extrabold whitespace-nowrap text-[var(--ouro)]" : "text-right text-xs text-[var(--fraco)]"}>
              {typeof p === "number" ? eur(p) : p === "erro" ? "preço não chegou" : p === null ? semPreco : "a ver o preço…"}
            </span>
          </button>
        );
      })}
    </div>
  );
}
