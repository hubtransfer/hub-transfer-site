"use client";

// 22/12 — a mesa de cortesia (_pedidos/2026-12-22-mesa-de-cortesia.md): quem compra um transfer ou um passeio pode levar a marcação de um
// restaurante, a 0 €. Só aparece quando o HUB-Central diz `cortesia: true` no serviço. Não mexe no preço, no desconto nem no link.

import { Gift, X } from "lucide-react";
import { MAX_PAX, MESA_VAZIA, diaDaMesa, pessoasDaMesa, textoMesa, type FormVenda, type MesaForm, type Venda } from "@/lib/crm/venda";
import { LugarCampo, Numero, SeletorHora } from "./CamposVenda";
import { BOTAO_LINHA, BOTAO_PEQUENO, CAMPO } from "./estilo";

export function MesaCortesia({ f, hoje, muda, erroDe }: { f: FormVenda; hoje: string; muda: (o: Partial<FormVenda>) => void; erroDe: (campo: string) => string | undefined }) {
  const m = f.cortesia;
  if (!m)
    return (
      <button type="button" data-testid="cortesia-juntar" onClick={() => muda({ cortesia: MESA_VAZIA })} className={`${BOTAO_LINHA} h-12 w-full justify-between px-4 text-sm font-semibold`}>
        <span className="flex items-center gap-2">
          <Gift aria-hidden className="size-4 text-[var(--ouro)]" />
          Juntar mesa de cortesia
        </span>
        <span className="font-bold text-[var(--ouro)]">0 €</span>
      </button>
    );
  const mesa = (o: Partial<MesaForm>) => muda({ cortesia: { ...m, ...o } });
  const avisoDe = (campo: string) =>
    erroDe(campo) ? (
      <p role="alert" className="text-xs text-[var(--erro)]">
        {erroDe(campo)}
      </p>
    ) : null;
  return (
    <section data-testid="cortesia" aria-label="Mesa de cortesia" className="flex flex-col gap-3 rounded-lg border border-[var(--ouro)]/40 p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-2 text-sm font-semibold whitespace-nowrap">
          <Gift aria-hidden className="size-4 shrink-0 text-[var(--ouro)]" />
          Mesa de cortesia <b className="text-[var(--ouro)]">0 €</b>
        </span>
        <button type="button" data-testid="cortesia-tirar" onClick={() => muda({ cortesia: null })} className={`${BOTAO_PEQUENO} shrink-0 px-2 whitespace-nowrap`}>
          <X aria-hidden className="size-4" />
          Tirar a mesa
        </button>
      </div>
      <LugarCampo
        id="mesa"
        rotulo="Restaurante"
        semAtalho
        valor={m.restaurante}
        onEscolher={(l) => mesa({ restaurante: l })}
        erro={erroDe("cortesia.restaurante")}
        exemplo="Nome do restaurante"
        dica="Escolha a sugestão do Google, se aparecer."
      />
      <div className="grid grid-cols-2 gap-2">
        <label className="flex min-w-0 flex-col gap-1 text-sm font-semibold">
          Dia da mesa
          <input type="date" data-testid="cortesia-data" min={hoje} value={diaDaMesa(f)} onChange={(e) => mesa({ data: e.target.value })} className={`${CAMPO} h-11`} />
        </label>
        <label className="flex min-w-0 flex-col gap-1 text-sm font-semibold">
          Hora da mesa
          <SeletorHora valor={m.horaMesa} onValor={(h) => mesa({ horaMesa: h })} testid="cortesia-hora" />
        </label>
      </div>
      {avisoDe("cortesia.data")}
      {avisoDe("cortesia.horaMesa")}
      <Numero rotulo="Pessoas na mesa" valor={pessoasDaMesa(f)} min={1} max={MAX_PAX} onValor={(n) => mesa({ pessoas: n })} testid="cortesia-pessoas" />
      {avisoDe("cortesia.pessoas")}
      <p className="text-sm text-[var(--fraco)]">A equipa só pede a mesa depois de o cliente pagar. Não prometa que está garantida.</p>
    </section>
  );
}

/** Depois da venda feita: a mesa que o HUB-Central guardou. */
export function ResumoMesa({ venda }: { venda: Venda }) {
  if (!venda.cortesia) return null;
  return (
    <div data-testid="venda-cortesia" className="mt-2 border-t border-[var(--linha)] pt-2 text-sm">
      <p className="flex items-center gap-2 font-semibold">
        <Gift aria-hidden className="size-4 shrink-0 text-[var(--ouro)]" />
        Mesa de cortesia · 0 €
      </p>
      <p className="mt-0.5">{textoMesa(venda.cortesia)}</p>
      <p className="text-xs text-[var(--fraco)]">Ainda não está garantida: a equipa só pede a mesa depois de o cliente pagar.</p>
    </div>
  );
}
