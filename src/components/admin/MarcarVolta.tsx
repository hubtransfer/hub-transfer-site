"use client";

// 26/12: «Marcar volta» — o botão do cartão e a janela, SÓ no painel do gestor (/admin/trips, papel admin). A app do motorista não importa
// nada daqui; e a HUB-Central recusa o pedido a quem não for administrador.
import React, { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { CalendarDays, Check, Clock, LoaderCircle, TriangleAlert, Undo2, X } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import Icone from "@/components/shared/Icone";
import { PAGAMENTOS, agoraLisboa, quandoVolta, type CampoVolta } from "@/lib/marcarVolta";
import type { MarcarVoltaEstado } from "@/hooks/useMarcarVolta";

export function BotaoMarcarVolta({ onClick, linha = false }: { onClick: () => void; linha?: boolean }) {
  return linha ? (
    <button type="button" data-testid="marcar-volta" onClick={onClick}
      className="text-[10px] font-mono bg-hub-gold/10 border border-hub-gold/40 text-hub-gold hover:bg-hub-gold/20 px-2 py-0.5 rounded cursor-pointer transition-colors">
      <span className="inline-flex items-center gap-1"><Icone de={Undo2} /> Marcar volta</span>
    </button>
  ) : (
    <button type="button" data-testid="marcar-volta" onClick={onClick}
      className="w-full h-14 rounded-xl border border-hub-gold/40 bg-hub-gold/10 text-hub-gold font-mono text-base font-bold hover:bg-hub-gold/20 transition-colors">
      <span className="inline-flex items-center gap-2"><Icone de={Undo2} /> Marcar volta</span>
    </button>
  );
}

// 16 px nos campos: abaixo disso o iPhone aumenta a página ao tocar
const CAIXA = "w-full min-w-0 rounded-lg border bg-[#0A0A0A] px-3 text-base text-white placeholder-[#9A9A9A] focus:outline-none focus:border-hub-gold disabled:opacity-70 [color-scheme:dark]";
const BOTAO = "min-h-[48px] rounded-lg px-4 text-sm font-bold transition-colors";
const DOURADO = `${BOTAO} bg-hub-gold text-black hover:bg-hub-gold-light`;
const CINZA = `${BOTAO} bg-zinc-800 text-zinc-100 hover:bg-zinc-700`;

export default function MarcarVolta({ volta, onVerDia }: { volta: MarcarVoltaEstado; onVerDia: (dataIso: string) => void }) {
  const { aberta, fase, form, erros, recusa, insiste, referencia } = volta;
  const corpo = useRef<HTMLFormElement>(null);

  // Um erro pode estar fora do ecrã: leva até ao primeiro
  useEffect(() => {
    if (Object.values(erros).some(Boolean)) corpo.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [erros]);
  useEffect(() => { if (recusa.length) corpo.current?.scrollTo({ top: 0 }); }, [recusa]);
  useEffect(() => {
    if (!aberta) return;
    const antes = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = antes; };
  }, [aberta]);

  if (!form || fase === "nada" || typeof document === "undefined") return null;
  const quando = quandoVolta(form);

  if (!aberta) {
    if (fase === "formulario" && !recusa.length) return null;
    const texto = fase === "a_guardar" ? "A guardar a volta de" : fase === "marcada" ? "Volta marcada:" : fase === "formulario" ? "Não ficou marcada a volta de" : "Por confirmar: a volta de";
    return createPortal(
      <div role="status" data-testid="volta-faixa" data-fase={fase}
        className="fixed bottom-[68px] lg:bottom-5 left-1/2 z-[9998] flex w-[min(92vw,30rem)] -translate-x-1/2 items-center gap-3 rounded-lg border border-hub-gold/50 bg-[#1A1A1A] px-4 py-3 text-sm text-white shadow-lg">
        <Icone de={fase === "a_guardar" ? LoaderCircle : fase === "marcada" ? Check : TriangleAlert} tamanho={18} className={fase === "a_guardar" ? "animate-spin text-hub-gold" : "text-hub-gold"} />
        <span className="min-w-0 flex-1 truncate">{texto} {form.nomeCliente}</span>
        <button type="button" onClick={volta.mostrar} className="min-h-[36px] shrink-0 font-bold text-hub-gold underline underline-offset-2">Ver</button>
      </div>, document.body);
  }

  const campo = (c: CampoVolta, rotulo: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}, largo = false, icone?: LucideIcon) => (
    <div className={`min-w-0 ${largo ? "col-span-2" : ""}`}>
      <label htmlFor={`volta-${c}`} className="mb-1 block text-xs font-semibold text-texto-2">{rotulo}</label>
      <div className="relative">
      <input id={`volta-${c}`} data-testid={`volta-${c}`} value={form[c]} autoComplete="off" onChange={(e) => volta.mudar(c, e.target.value)}
        aria-invalid={!!erros[c]} aria-describedby={erros[c] ? `volta-${c}-erro` : undefined}
        className={`${CAIXA} h-12 ${icone ? "appearance-none pr-10 text-left [&::-webkit-calendar-picker-indicator]:opacity-0" : ""} ${erros[c] ? "border-[#FF8A8A]" : "border-[#3A3A3A]"}`} {...props} />
      {/* O iPhone mostra a caixa vazia enquanto não se escolhe: o ícone diz o que ali está */}
      {icone && <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-hub-gold"><Icone de={icone} tamanho={18} /></span>}
      </div>
      {erros[c] && <p id={`volta-${c}-erro`} data-testid={`volta-${c}-erro`} className="mt-1 text-xs text-txt-vermelho">{erros[c]}</p>}
    </div>
  );
  // No computador, tocar em qualquer parte do campo abre o calendário (e não só o ícone)
  const abreEscolha = (e: React.MouseEvent<HTMLInputElement>) => { try { e.currentTarget.showPicker?.(); } catch { /* abre pelo ícone */ } };

  const resumo = (
    <dl data-testid="volta-resumo" className="space-y-2 rounded-lg border border-[#3A3A3A] bg-black/40 px-4 py-3 text-sm">
      {([["Cliente", form.nomeCliente], ["Quando", quando], ["Recolha", form.origem], ["Destino", form.destino], ["Pessoas", form.numeroPessoas], ["Preço", `${form.valorTotal.replace(/[\s€]/g, "").replace(".", ",")} €`], ["Pagamento", form.modoPagamento]] as const).map(([k, v]) => (
        <div key={k} className="flex gap-3"><dt className="w-[5.5rem] shrink-0 text-texto-2">{k}</dt><dd className="min-w-0 break-words text-white">{v}</dd></div>
      ))}
    </dl>
  );

  return createPortal(
    <div data-testid="volta-janela" data-fase={fase} role="dialog" aria-modal="true" aria-labelledby="volta-titulo"
      className="fixed inset-0 z-[99996] flex items-end justify-center bg-black/80 sm:items-center sm:p-4"
      onKeyDown={(e) => { if (e.key === "Escape") volta.fechar(); }}>
      <div className="flex max-h-[94dvh] w-full flex-col overflow-hidden rounded-t-2xl border border-[#2A2A2A] bg-[#1A1A1A] sm:max-w-xl sm:rounded-2xl">
        <header className="flex items-center justify-between gap-3 border-b border-[#2A2A2A] py-2 pl-5 pr-2">
          <h3 id="volta-titulo" className="flex items-center gap-2 text-lg font-bold text-white"><Icone de={Undo2} tamanho={18} className="text-hub-gold" /> Marcar volta</h3>
          <button type="button" onClick={volta.fechar} aria-label="Fechar" className="flex h-11 w-11 items-center justify-center text-texto-2 hover:text-white"><Icone de={X} tamanho={20} /></button>
        </header>

        {fase === "formulario" ? (
          <form ref={corpo} noValidate onSubmit={(e) => { e.preventDefault(); volta.confirmar(); }} className="flex min-h-0 flex-1 flex-col">
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4">
              {recusa.length > 0 && (
                <div role="alert" data-testid="volta-recusa" className="mb-4 rounded-lg border border-[#FF8A8A]/60 bg-[#2A1414] px-4 py-3 text-sm text-txt-vermelho">
                  <p className="font-bold">A volta não ficou marcada.</p>
                  {recusa.map((x) => <p key={x}>{x}</p>)}
                </div>
              )}
              <div className="grid grid-cols-2 gap-x-3 gap-y-3.5">
                {campo("data", "Dia", { type: "date", min: agoraLisboa().slice(0, 10), onClick: abreEscolha }, false, CalendarDays)}
                {campo("horaPickup", "Hora da recolha", { type: "time", onClick: abreEscolha }, false, Clock)}
                {quando && <p data-testid="volta-quando" className="col-span-2 -mt-1 text-sm font-semibold text-hub-gold">{quando[0].toUpperCase() + quando.slice(1)}</p>}
                {campo("origem", "Recolha", {}, true)}
                {campo("destino", "Destino", {}, true)}
                {campo("nomeCliente", "Nome do cliente", {}, true)}
                {campo("contacto", "Contacto", { type: "tel" }, true)}
                {campo("numeroPessoas", "Pessoas", { inputMode: "numeric" })}
                {campo("numeroBagagens", "Malas", { inputMode: "numeric" })}
                {campo("valorTotal", "Preço (€)", { inputMode: "decimal", placeholder: "Obrigatório" })}
                <div className="min-w-0">
                  <label htmlFor="volta-modoPagamento" className="mb-1 block text-xs font-semibold text-texto-2">Pagamento</label>
                  <select id="volta-modoPagamento" data-testid="volta-modoPagamento" value={form.modoPagamento} onChange={(e) => volta.mudar("modoPagamento", e.target.value)} aria-invalid={!!erros.modoPagamento} aria-describedby={erros.modoPagamento ? "volta-modoPagamento-erro" : undefined}
                    className={`${CAIXA} h-12 ${erros.modoPagamento ? "border-[#FF8A8A]" : "border-[#3A3A3A]"}`}>
                    <option value="" disabled>Escolher</option>
                    {PAGAMENTOS.map((p) => <option key={p}>{p}</option>)}
                  </select>
                  {erros.modoPagamento && <p id="volta-modoPagamento-erro" data-testid="volta-modoPagamento-erro" className="mt-1 text-xs text-txt-vermelho">{erros.modoPagamento}</p>}
                </div>
                {campo("numeroVoo", "Voo (opcional)", {}, true)}
                <div className="col-span-2">
                  <label htmlFor="volta-observacoes" className="mb-1 block text-xs font-semibold text-texto-2">Observações (opcional)</label>
                  <textarea id="volta-observacoes" data-testid="volta-observacoes" rows={2} value={form.observacoes} onChange={(e) => volta.mudar("observacoes", e.target.value)} className={`${CAIXA} border-[#3A3A3A] py-2.5`} />
                </div>
              </div>
            </div>
            <footer className="grid grid-cols-[auto_1fr] gap-2 border-t border-[#2A2A2A] px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
              <button type="button" onClick={volta.fechar} className={CINZA}>Cancelar</button>
              <button type="submit" data-testid="volta-confirmar" className={DOURADO}>Marcar volta</button>
            </footer>
          </form>
        ) : (
          <div className="space-y-4 overflow-y-auto px-5 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
            <div role="status" aria-live="polite" data-testid="volta-estado" className="flex items-start gap-3">
              <Icone de={fase === "a_guardar" ? LoaderCircle : fase === "marcada" ? Check : TriangleAlert} tamanho={24}
                className={`mt-0.5 ${fase === "a_guardar" ? "animate-spin text-hub-gold" : fase === "marcada" ? "text-txt-verde" : "text-hub-gold"}`} />
              <div className="min-w-0 space-y-1">
                <p className="text-base font-bold text-white">{fase === "a_guardar" ? "A guardar" : fase === "marcada" ? "Volta marcada" : "Ainda sem confirmação"}</p>
                <p className="text-sm text-texto-2">
                  {fase === "marcada" ? (referencia ? `Referência ${referencia}. Falta atribuir o motorista.` : "Falta atribuir o motorista.")
                    : fase === "sem_confirmacao" ? "O servidor não respondeu. Tente outra vez: é o mesmo pedido e não cria outra viagem."
                    : insiste ? "O servidor ainda não confirmou. Estamos a perguntar outra vez, com o mesmo pedido."
                    : "Pode demorar mais de 30 segundos."}
                </p>
              </div>
            </div>
            {resumo}
            {fase === "marcada" ? (
              <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={volta.fechar} className={CINZA}>Fechar</button>
                <button type="button" data-testid="volta-ver-dia" onClick={() => { volta.fechar(); onVerDia(form.data); }} className={DOURADO}>Ver esse dia</button>
              </div>
            ) : fase === "sem_confirmacao" ? (
              <div className="space-y-2">
                <button type="button" data-testid="volta-repetir" onClick={volta.confirmar} className={`${DOURADO} w-full`}>Tentar outra vez</button>
                <button type="button" data-testid="volta-desistir" onClick={() => { volta.desistir(); onVerDia(form.data); }} className={`${CINZA} w-full`}>Desistir e ver esse dia</button>
                <p className="text-xs text-texto-2">Se desistir, veja nesse dia se a volta lá está antes de a marcar de novo.</p>
              </div>
            ) : (
              <button type="button" onClick={volta.fechar} className={`${CINZA} w-full`}>Continuar no painel</button>
            )}
          </div>
        )}
      </div>
    </div>, document.body);
}
