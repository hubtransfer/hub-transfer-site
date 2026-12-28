"use client";

// 28/12: a escala no painel do gestor (/admin/trips, papel admin). A barra: ON/OFF e «Automático». As janelas: quem trabalha, o progresso e o resumo.
// A app do motorista e o CRM não importam nada daqui; e a HUB-Central recusa a mudança a quem não for da gestão.
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Check, LoaderCircle, Star, TriangleAlert, Users, X, Zap } from "lucide-react";
import Icone from "@/components/shared/Icone";
import { quando } from "@/lib/contagem";
import { chaveMotorista, todayStr } from "@/lib/trips";
import type { EscalaEstado, PorDar } from "@/hooks/useEscala";

const BOTAO = "min-h-[48px] rounded-lg px-4 text-sm font-bold transition-colors disabled:cursor-not-allowed";
const DOURADO = `${BOTAO} bg-hub-gold text-black hover:bg-hub-gold-light disabled:bg-zinc-800 disabled:text-[#BDBDBD]`;
const CINZA = `${BOTAO} bg-zinc-800 text-zinc-100 hover:bg-zinc-700`;
// 16 px nos campos: abaixo disso o iPhone aumenta a página ao tocar
const CAIXA = "min-w-0 rounded-lg border border-[#3A3A3A] bg-[#0A0A0A] px-2 text-base text-white focus:outline-none focus:border-hub-gold [color-scheme:dark]";
const FUNDO = "outline-none fixed inset-0 flex items-end justify-center bg-black/80 sm:items-center sm:p-4";
const JANELA = "flex max-h-[94dvh] w-full flex-col overflow-hidden rounded-t-2xl border border-[#2A2A2A] bg-[#1A1A1A] sm:max-w-xl sm:rounded-2xl";
const PE = "border-t border-[#2A2A2A] px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]";

export function EscalaBarra({ escala: e }: { escala: EscalaEstado }) {
  const parado = e.ligado === null || e.aMudar || e.aTrabalhar;
  return (
    <div data-testid="escala-barra" className="space-y-1.5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-texto-2">
        <div className="flex min-w-0 items-center gap-2">
          <button type="button" role="switch" data-testid="escala-interruptor" aria-checked={e.ligado === true} aria-label="Escala: os motoristas veem os dias seguintes"
            disabled={parado} onClick={() => void e.alternar()} className="-my-2 flex h-11 shrink-0 items-center disabled:cursor-not-allowed disabled:opacity-60">
            <span className={`relative h-6 w-11 rounded-full border transition-colors ${e.ligado ? "border-hub-gold bg-hub-gold/30" : "border-zinc-600 bg-zinc-800"}`}>
              <span className={`absolute left-0.5 top-0.5 h-[18px] w-[18px] rounded-full transition-transform ${e.ligado ? "translate-x-5 bg-hub-gold" : "bg-zinc-300"}`} />
            </span>
          </button>
          <span data-testid="escala-estado" role="status" className="min-w-0">
            {e.aMudar ? "A mudar a escala…" : e.ligado === null ? (e.erro ? "Escala sem leitura" : "A ler a escala…")
              : <><b className={e.ligado ? "text-hub-gold" : "text-white"}>Escala {e.ligado ? "ON" : "OFF"}</b> · {e.ligado ? "os motoristas veem tudo" : "os motoristas só veem hoje"}</>}
          </span>
        </div>
        <button type="button" data-testid="escala-automatico" disabled={!e.semMotorista || e.aTrabalhar} onClick={e.abrir}
          className="inline-flex min-h-[36px] items-center gap-1.5 rounded bg-hub-gold/20 px-3 py-1.5 text-xs font-bold text-hub-gold transition-colors hover:bg-hub-gold/30 disabled:cursor-not-allowed disabled:bg-zinc-800 disabled:text-texto-2 disabled:hover:bg-zinc-800">
          <Icone de={Zap} /> Automático{e.semMotorista ? ` · ${e.semMotorista} sem motorista` : ""}
        </button>
      </div>
      {e.erro && (
        <p role="alert" data-testid="escala-erro" className="text-xs text-txt-vermelho">
          {e.erro}{e.ligado === null && <button type="button" onClick={() => void e.lerEstado()} className="ml-2 min-h-[36px] font-bold text-hub-gold underline underline-offset-2">Tentar outra vez</button>}
        </p>
      )}
    </div>
  );
}

/** Ao abrir, o teclado passa para a janela (o Esc fecha-a e o Tab começa lá dentro) */
const focar = (el: HTMLDivElement | null) => { el?.focus({ preventScroll: true }); };

const Titulo = ({ id, texto, onFechar }: { id: string; texto: string; onFechar: () => void }) => (
  <header className="flex items-center justify-between gap-3 border-b border-[#2A2A2A] py-2 pl-5 pr-2">
    <h3 id={id} className="flex min-w-0 items-center gap-2 text-lg font-bold text-white"><Icone de={Users} tamanho={18} className="shrink-0 text-hub-gold" /> {texto}</h3>
    <button type="button" onClick={onFechar} aria-label="Fechar" className="flex h-11 w-11 shrink-0 items-center justify-center text-texto-2 hover:text-white"><Icone de={X} tamanho={20} /></button>
  </header>
);
const Recusa = ({ texto }: { texto: string }) => (
  <p role="alert" data-testid="escala-recusa" className="rounded-lg border border-[#FF8A8A]/60 bg-[#2A1414] px-4 py-3 text-sm text-txt-vermelho">{texto}</p>
);
const Lista = ({ titulo, linhas, id }: { titulo: string; linhas: PorDar[]; id: string }) => (
  <section data-testid={id}>
    <h4 className="mb-1.5 flex items-center gap-2 text-sm font-bold text-white"><Icone de={TriangleAlert} className="text-hub-gold" /> {titulo}</h4>
    <ul className="space-y-1.5 text-sm">
      {linhas.map((l) => <li key={l.id} className="min-w-0 break-words text-texto-2"><b className="text-white">{l.hora}</b> · {l.cliente} · {l.porque}</li>)}
    </ul>
  </section>
);

export function EscalaJanelas({ escala: e }: { escala: EscalaEstado }) {
  const janela = e.fase === "escolher" || e.fase === "fim";
  useEffect(() => {
    if (!janela) return;
    const antes = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = antes; };
  }, [janela]);
  if (typeof document === "undefined") return null;

  const q = quando(e.dia, todayStr()), curto = e.dia.slice(0, 5);
  const titulo = q.startsWith("em ") ? `Quem trabalha a ${curto}` : `Quem trabalha ${q}, ${curto}`;
  const vistos = e.linhas.filter((l) => l.visto).length;

  return createPortal(
    <>
      {e.fase === "escolher" && (
        <div ref={focar} tabIndex={-1} data-testid="escala-janela" role="dialog" aria-modal="true" aria-labelledby="escala-titulo" className={`${FUNDO} z-[99996]`} onKeyDown={(x) => { if (x.key === "Escape") e.fechar(); }}>
          <div className={JANELA}>
            <Titulo id="escala-titulo" texto={titulo} onFechar={e.fechar} />
            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-5 py-4">
              {e.recusa && <Recusa texto={e.recusa} />}
              {q === "hoje" && <p data-testid="escala-aviso-hoje" className="rounded-lg border border-hub-gold/50 bg-hub-gold/10 px-4 py-3 text-sm font-semibold text-white">Hoje os motoristas veem logo.</p>}
              {e.doAutomatico > 0 && (
                <label className="flex min-h-[44px] cursor-pointer items-center gap-3 text-sm text-white">
                  <input type="checkbox" data-testid="escala-refazer" checked={e.refazer} onChange={(x) => e.setRefazer(x.target.checked)} className="h-5 w-5 shrink-0 accent-[#D4A017]" />
                  {e.doAutomatico === 1 ? "Voltar a distribuir também a que o Automático deu" : `Voltar a distribuir também as ${e.doAutomatico} que o Automático deu`}
                </label>
              )}
              {!e.linhas.length && <p className="text-sm text-texto-2">{e.listaFalhou ? "A lista de motoristas não chegou. Fecha, espera um pouco e abre outra vez." : "Ainda não há motoristas na lista."}</p>}
              {vistos > 0 && <p className="text-xs text-texto-2">Estrela: prioridade. MPV: faz viagens MPV. Sem horas: o dia todo.</p>}
              <ul className="divide-y divide-[#2A2A2A]">
                {e.linhas.map((l) => {
                  const n = e.jaTem[chaveMotorista(l.nome)] ?? 0;
                  return (
                    <li key={l.nome} data-testid="escala-linha" data-nome={l.nome} className="py-1">
                      <label className="flex min-h-[44px] cursor-pointer items-center gap-3">
                        <input type="checkbox" checked={l.visto} onChange={(x) => e.mudarLinha(l.nome, { visto: x.target.checked })} className="h-5 w-5 shrink-0 accent-[#D4A017]" />
                        <span className="min-w-0 flex-1 break-words text-base text-white">{l.nome}</span>
                        {n > 0 && <span className="shrink-0 text-xs text-texto-2">já tem {n}</span>}
                      </label>
                      {l.visto && (
                        <div className="flex flex-wrap items-center gap-2 pb-2 pl-8">
                          <button type="button" data-testid="escala-estrela" aria-pressed={l.prioridade} aria-label={`Prioridade a ${l.nome}`} onClick={() => e.mudarLinha(l.nome, { prioridade: !l.prioridade })}
                            className={`flex h-11 w-11 items-center justify-center rounded-lg border ${l.prioridade ? "border-hub-gold bg-hub-gold/20 text-hub-gold" : "border-[#3A3A3A] text-texto-2"}`}>
                            <Star size={18} fill={l.prioridade ? "currentColor" : "none"} aria-hidden="true" />
                          </button>
                          <button type="button" data-testid="escala-mpv" aria-pressed={l.mpv} aria-label={`${l.nome} faz viagens MPV`} onClick={() => e.mudarLinha(l.nome, { mpv: !l.mpv })}
                            className={`h-11 rounded-lg border px-3 text-sm font-bold ${l.mpv ? "border-hub-gold bg-hub-gold/20 text-hub-gold" : "border-[#3A3A3A] text-texto-2"}`}>MPV</button>
                          <span className="flex min-w-0 items-center gap-1.5 text-sm text-texto-2">
                            das <input type="time" aria-label={`${l.nome}: das`} value={l.das} onChange={(x) => e.mudarLinha(l.nome, { das: x.target.value })} className={`${CAIXA} h-11 w-[5.75rem]`} />
                            às <input type="time" aria-label={`${l.nome}: às`} value={l.as} onChange={(x) => e.mudarLinha(l.nome, { as: x.target.value })} className={`${CAIXA} h-11 w-[5.75rem]`} />
                          </span>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
            <footer className={PE}>
              <button type="button" data-testid="escala-distribuir" disabled={!vistos || !e.aDistribuir} onClick={() => void e.distribuirDia()} className={`${DOURADO} w-full`}>
                {!e.aDistribuir ? "Já estão todas dadas" : e.aDistribuir === 1 ? "Distribuir a que falta" : `Distribuir as ${e.aDistribuir}`}
              </button>
            </footer>
          </div>
        </div>
      )}

      {/* Uma faixa, e não uma janela: os nomes vão aparecendo nos cartões por trás */}
      {e.aTrabalhar && (
        <div role="status" data-testid="escala-progresso" className="fixed bottom-[68px] left-1/2 z-[9998] flex w-[min(92vw,30rem)] -translate-x-1/2 items-center gap-3 rounded-lg border border-hub-gold/50 bg-[#1A1A1A] px-4 py-3 text-sm text-white shadow-lg lg:bottom-5">
          <Icone de={LoaderCircle} tamanho={18} className="shrink-0 animate-spin text-hub-gold" />
          <span className="min-w-0 flex-1">{e.fase === "contas" ? "A fazer as contas…" : <>A dar motorista: <b>{e.progresso.feitas} de {e.progresso.total}</b>. Não feches a página.</>}</span>
        </div>
      )}

      {e.fase === "fim" && e.fim && (
        <div ref={focar} tabIndex={-1} data-testid="escala-fim" role="dialog" aria-modal="true" aria-labelledby="escala-fim-titulo" className={`${FUNDO} z-[99996]`} onKeyDown={(x) => { if (x.key === "Escape") e.fechar(); }}>
          <div className={JANELA}>
            <Titulo id="escala-fim-titulo" texto={`Escala de ${curto}`} onFechar={e.fechar} />
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-5 py-4">
              {e.recusa && <Recusa texto={e.recusa} />}
              <p className="flex items-center gap-2 text-base font-bold text-white"><Icone de={Check} tamanho={20} className="text-txt-verde" /> {e.fim.dadas === 1 ? "1 viagem com motorista" : `${e.fim.dadas} viagens com motorista`}</p>
              <p data-testid="escala-resumo" className="break-words text-sm leading-relaxed text-texto-2">
                {e.fim.resumo.map((r, i) => <span key={r.nome}>{i > 0 && " · "}<b className="text-white">{r.nome} {r.viagens}</b>{r.viagens > 0 && `, das ${r.das} às ${r.as}`}</span>)}
              </p>
              {e.fim.falharam.length > 0 && <Lista id="escala-falharam" titulo="Não ficaram gravadas" linhas={e.fim.falharam} />}
              {e.fim.sobram.length > 0 && <Lista id="escala-sobram" titulo="Ficaram por dar" linhas={e.fim.sobram} />}
            </div>
            <footer className={`${PE} grid gap-2 ${e.fim.falharam.length ? "grid-cols-[auto_1fr]" : ""}`}>
              <button type="button" data-testid="escala-fechar" onClick={e.fechar} className={e.fim.falharam.length ? CINZA : DOURADO}>Fechar</button>
              {e.fim.falharam.length > 0 && <button type="button" data-testid="escala-repetir" onClick={() => void e.tentarOutraVez()} className={DOURADO}>Tentar outra vez</button>}
            </footer>
          </div>
        </div>
      )}

      {e.pedeTel && <PedeTelemovel aviso={e.pedeTel.aviso} onResposta={e.responderTel} />}
    </>, document.body);
}

function PedeTelemovel({ aviso, onResposta }: { aviso: string; onResposta: (tel: string) => void }) {
  const [tel, setTel] = useState("");
  const certo = tel.replace(/\D/g, "").length >= 9;
  return (
    <div data-testid="escala-telemovel" role="dialog" aria-modal="true" aria-labelledby="escala-tel-titulo" className={`${FUNDO} z-[99997]`} onKeyDown={(x) => { if (x.key === "Escape") onResposta(""); }}>
      <form className={JANELA} onSubmit={(x) => { x.preventDefault(); if (certo) onResposta(tel); }}>
        <Titulo id="escala-tel-titulo" texto="O teu telemóvel" onFechar={() => onResposta("")} />
        <div className="space-y-3 px-5 py-4 text-sm text-texto-2">
          <p>{aviso} Serve para mudar a escala e fica guardado só neste aparelho.</p>
          <input type="tel" autoFocus autoComplete="tel" aria-label="O teu telemóvel" value={tel} onChange={(x) => setTel(x.target.value)} className={`${CAIXA} h-12 w-full px-3`} />
        </div>
        <footer className={PE}><button type="submit" disabled={!certo} className={`${DOURADO} w-full`}>Guardar e continuar</button></footer>
      </form>
    </div>
  );
}
