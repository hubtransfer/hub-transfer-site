"use client";

// A escala no painel do gestor (/admin/trips, papel admin). Estrutura e classes do desenho de 28/12 (escala-desenho.html); os cantos vão em px porque os do site são mais redondos.
// A app do motorista e o CRM não importam nada daqui; e a HUB-Central recusa a mudança a quem não for da gestão.
import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { CalendarCheck, Check, CircleAlert, Search, Smartphone, Star, TriangleAlert, Users, X, type LucideIcon } from "lucide-react";
import { nViagens, quando } from "@/lib/contagem";
import { chaveMotorista, dateToISO, todayStr } from "@/lib/trips";
import type { EscalaEstado, PorDar } from "@/hooks/useEscala";
import type { Linha } from "@/lib/escalaPreparar";

/** «hoje», «amanhã» ou «30/12» */
const nomeDoDia = (dia: string): string => { const q = quando(dia, todayStr()); return q.startsWith("em ") ? dia.slice(0, 5) : q; };
const noDia = (dia: string): string => { const n = nomeDoDia(dia); return /^\d/.test(n) ? `a ${n}` : n; };
const SEMANA = ["no domingo", "na segunda", "na terça", "na quarta", "na quinta", "na sexta", "no sábado"];
const diaDaSemana = (dia: string): string => `${SEMANA[new Date(`${dateToISO(dia)}T12:00:00Z`).getUTCDay()]}, ${dia.slice(0, 5)}`;
const NUMEROS = ["", "Uma", "Duas", "Três", "Quatro", "Cinco", "Seis", "Sete", "Oito", "Nove", "Dez"];
const quantasMpv = (mpv: number, todas: number): string =>
  !mpv ? "" : todas === 1 ? " É MPV." : mpv === todas ? " São todas MPV." : ` ${NUMEROS[mpv] ?? mpv} ${mpv === 1 ? "é" : "são"} MPV.`;

// ═════ A linha «Escala»
const LARGURA = "h-10 w-[108px] shrink-0 min-[380px]:w-[124px]";
const METADE = "flex items-center justify-between gap-3 px-4 py-3 lg:gap-6 lg:p-0";
const ACAO = {
  automatico: "bg-hub-gold text-black hover:bg-hub-gold-light",
  refazer: "border border-[#3A3A3A] text-white hover:border-zinc-500",
  apagado: "border border-[#3A3A3A] text-texto-2 cursor-not-allowed",   // o zinc-500 do desenho não chega aos 7:1 do site
};

export function EscalaBarra({ escala: e }: { escala: EscalaEstado }) {
  if (e.passado) return null;   // um dia que já passou não tem escala para mostrar nem para esconder
  const parado = e.ligado === null || e.aMudar || e.mudaOutro || e.aTrabalhar;
  const frase = e.eHoje ? "Os motoristas veem sempre" : e.aMudar ? "A mudar…" : e.erro || (e.ligado === null ? "A ler…" : e.ligado ? "Os motoristas já veem" : "Os motoristas não veem");
  const comErro = !e.aMudar && !!e.erro;
  const [titulo, sub] = e.aTrabalhar && !e.janela ? ["A dar motoristas", e.fase === "contas" ? "A fazer as contas" : e.progresso.deUmaVez ? `${nViagens(e.progresso.total)} de uma vez` : `${e.progresso.feitas} de ${e.progresso.total}`]
    : e.porLer ? ["Viagens por ler", noDia(e.diaNoEcra)]
    : !e.total ? ["Sem viagens", noDia(e.diaNoEcra)]
    : e.semMotorista ? [`${e.semMotorista} sem motorista`, `de ${nViagens(e.total)} ${noDia(e.diaNoEcra)}`]
    // hoje pode haver uma sem motorista cuja hora já passou: não se diz que estão todas
    : [e.algumaSem ? "Nenhuma por dar" : "Todas com motorista", `${nViagens(e.total)} ${noDia(e.diaNoEcra)}`];
  const acao = e.aTrabalhar ? "apagado" : e.semMotorista ? "automatico" : e.podeRefazer ? "refazer" : "apagado";
  return (
    <section data-testid="escala-barra" aria-label="Escala" className="rounded-[12px] border border-zinc-800 bg-hub-black-card font-display lg:flex lg:items-center lg:justify-between lg:px-4 lg:py-3">
      <div className={`${METADE} lg:justify-start`}>
        <div className="min-w-0 lg:w-[188px]">
          <p className="text-[15px] font-bold leading-5 text-white" data-testid="escala-titulo">Escala de {nomeDoDia(e.diaNoEcra)}</p>
          <p data-testid="escala-estado" role={comErro ? "alert" : "status"} className={`text-[13px] leading-5 ${comErro ? "text-txt-vermelho" : "text-texto-2"}`}>
            {frase}
            {comErro && e.ligado === null && <button type="button" onClick={() => void e.lerEstado()} className="block font-bold underline underline-offset-2">Ler outra vez</button>}
          </p>
        </div>
        {e.eHoje ? (
          <div data-testid="escala-interruptor" className={`grid ${LARGURA} rounded-[8px] border border-[#3A3A3A] bg-hub-black p-[3px] text-[13px] font-bold`}>
            <span className="grid cursor-default place-items-center rounded-[6px] bg-green-700 text-white">ON</span>
          </div>
        ) : <div role="radiogroup" aria-label={`Escala de ${nomeDoDia(e.diaNoEcra)}`} aria-busy={e.aMudar} data-testid="escala-interruptor"
          className={`grid ${LARGURA} grid-cols-2 gap-1 rounded-[8px] border border-[#3A3A3A] bg-hub-black p-[3px] text-[13px] font-bold ${parado ? "pointer-events-none" : ""} ${e.aMudar || e.aTrabalhar ? "opacity-60" : ""}`}>
          {([false, true] as const).map((on) => {
            const posto = e.ligado === on;
            return (
              <button key={String(on)} type="button" role="radio" aria-checked={posto} disabled={parado} onClick={() => void e.mudarPara(on)}
                className={`rounded-[6px] ${posto ? (on ? "bg-green-700 text-white" : "bg-zinc-200 text-black") : "text-texto-2 hover:text-white"}`}>{on ? "ON" : "OFF"}</button>
            );
          })}
        </div>}
      </div>
      <div className="mx-4 border-t border-zinc-800 lg:hidden" />
      <div className={METADE}>
        <div data-testid="escala-conta" className="min-w-0 lg:text-right">
          <p className="text-[15px] font-bold leading-5 text-white">{titulo}</p>
          <p className="text-[13px] leading-5 text-texto-2">{sub}</p>
        </div>
        <button type="button" data-testid="escala-automatico" disabled={acao === "apagado"} onClick={e.abrir} className={`${LARGURA} rounded-[8px] text-[14px] font-bold ${ACAO[acao]}`}>
          {acao === "refazer" ? "Refazer" : "Automático"}
        </button>
      </div>
    </section>
  );
}

// ═════ As janelas
const FUNDO = "fixed inset-0 flex items-end justify-center bg-black/80 sm:items-center sm:p-4";
const JANELA = "flex max-h-[94dvh] w-full flex-col overflow-hidden rounded-t-[16px] border border-[#2A2A2A] bg-[#1A1A1A] font-display outline-none sm:max-w-2xl sm:rounded-[16px]";
const PE = "border-t border-[#2A2A2A] px-5 pb-[max(20px,env(safe-area-inset-bottom))] pt-3";
const CINZA = "h-12 rounded-[12px] bg-zinc-800 text-[15px] font-bold text-zinc-100 hover:bg-zinc-700";
const DOURADO = "h-12 rounded-[12px] bg-hub-gold text-[15px] font-bold text-black hover:bg-hub-gold-light disabled:bg-zinc-800 disabled:text-texto-2";
const CAMPO = "flex items-center rounded-[8px] border border-[#3A3A3A] bg-hub-black px-3 focus-within:border-hub-gold/60";
const ESCRITA = "min-w-0 flex-1 bg-transparent text-base text-white outline-none placeholder:text-[#9A9A9A]";
/** Ao abrir, o teclado passa para a janela (o Esc fecha-a e o Tab começa lá dentro) */
const focar = (el: HTMLDivElement | null) => { if (el && !el.contains(document.activeElement)) el.focus({ preventScroll: true }); };

function Janela({ id, icone: Icone, titulo, onFechar, frente = false, children }: { id: string; icone: LucideIcon; titulo: string; onFechar: () => void; frente?: boolean; children: ReactNode }) {
  return (
    <div data-testid={id} className={`${FUNDO} ${frente ? "z-[99997]" : "z-[99996]"}`} onKeyDown={(x) => { if (x.key === "Escape") onFechar(); }}>
      <div ref={focar} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby={`${id}-titulo`} className={JANELA}>
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-[#2A2A2A] py-2 pl-5 pr-2">
          <h3 id={`${id}-titulo`} className="flex items-center gap-2.5 text-lg font-bold text-white"><Icone size={18} className="shrink-0 text-hub-gold" aria-hidden="true" /> {titulo}</h3>
          <button type="button" onClick={onFechar} aria-label="Fechar" className="grid size-11 place-items-center text-texto-2 hover:text-white"><X size={20} className="shrink-0" aria-hidden="true" /></button>
        </header>
        {children}
      </div>
    </div>
  );
}
const Visto = ({ posto }: { posto: boolean }) => posto
  ? <span className="grid size-[22px] shrink-0 place-items-center rounded-[6px] bg-hub-gold text-black"><Check size={16} strokeWidth={3} className="shrink-0" aria-hidden="true" /></span>
  : <span className="grid size-[22px] shrink-0 place-items-center rounded-[6px] border-2 border-zinc-600" />;
const Aviso = ({ children, id, mau = false }: { children: ReactNode; id: string; mau?: boolean }) => (
  <p role={mau ? "alert" : undefined} data-testid={id} className={`flex items-start gap-2 pb-3 text-[13px] leading-5 ${mau ? "text-txt-vermelho" : "text-hub-gold"}`}>
    {mau ? <CircleAlert size={16} className="mt-0.5 shrink-0" aria-hidden="true" /> : <TriangleAlert size={16} className="mt-0.5 shrink-0" aria-hidden="true" />}<span>{children}</span>
  </p>
);

export function EscalaJanelas({ escala: e }: { escala: EscalaEstado }) {
  const aberta = e.janela && e.fase !== "fechada";
  useEffect(() => {
    if (!aberta) return;
    const antes = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = antes; };
  }, [aberta]);
  if (typeof document === "undefined") return null;
  return createPortal(
    <>
      {aberta && e.fase === "escolher" && <QuemTrabalha e={e} />}
      {aberta && e.aTrabalhar && <AGravar e={e} />}
      {aberta && e.fase === "fim" && e.fim && <Resultado e={e} />}
      {e.pedeTel && <PedeTelemovel aviso={e.pedeTel.aviso} onResposta={e.responderTel} />}
    </>, document.body);
}

function QuemTrabalha({ e }: { e: EscalaEstado }) {
  const [procura, setProcura] = useState("");
  const vistos = e.linhas.filter((l) => l.visto), lista = e.aVista(procura), n = e.aDistribuir;
  return (
    <Janela id="escala-janela" icone={Users} titulo={`Quem trabalha ${noDia(e.dia)}`} onFechar={e.fechar}>
      <div className="shrink-0 space-y-3 border-b border-[#2A2A2A] px-5 pb-4 pt-4">
        <p data-testid="escala-quantas" className="text-pretty text-[14px] leading-5 text-texto-2">
          <b className="font-bold text-white">{!n ? "Nenhuma viagem por dar" : `${nViagens(n)} ${e.refazer ? "para distribuir" : "por dar"}`}</b> {diaDaSemana(e.dia)}.{quantasMpv(e.mpvADistribuir, n)}
        </p>
        <label className={`${CAMPO} h-11 gap-2.5 text-base text-[#9A9A9A]`}>
          <Search size={16} className="shrink-0" aria-hidden="true" />
          <input type="text" inputMode="search" autoComplete="off" data-testid="escala-procura" aria-label="Procurar outro motorista" placeholder="Procurar outro motorista" value={procura} onChange={(x) => setProcura(x.target.value)} className={ESCRITA} />
        </label>
      </div>
      <ul className="min-h-0 flex-1 divide-y divide-[#2A2A2A] overflow-y-auto overscroll-contain [scrollbar-width:none]">
        {lista.map((l) => <LinhaMotorista key={l.nome} l={l} mpv={e.fazMpv(l)} jaTem={e.jaTem[chaveMotorista(l.nome)] ?? 0} mudar={(x) => e.mudarLinha(l.nome, x)} />)}
        {!lista.length && <li className="px-5 py-4 text-[14px] leading-5 text-texto-2">{e.listaFalhou ? "A lista de motoristas não chegou. Fecha, espera um pouco e abre outra vez." : procura ? "Nenhum motorista com esse nome." : "Procura pelo nome quem trabalha."}</li>}
      </ul>
      <footer className={`${PE} shrink-0`}>
        {e.dia === todayStr() && <Aviso id="escala-aviso-hoje">Hoje os motoristas veem logo.</Aviso>}
        {vistos.length > 0 && e.mpvADistribuir > 0 && !vistos.some(e.fazMpv) && (
          <Aviso id="escala-aviso-mpv">Falta marcar quem faz MPV. Sem isso, {e.mpvADistribuir === 1 ? "1 viagem fica" : `${e.mpvADistribuir} viagens ficam`} por dar.</Aviso>
        )}
        {e.recusa && <Aviso id="escala-recusa" mau>{e.recusa}</Aviso>}
        {e.doAutomatico > 0 && (
          <button type="button" role="checkbox" aria-checked={e.refazer} data-testid="escala-refazer" onClick={() => e.setRefazer(!e.refazer)} className="mb-2 flex h-10 w-full items-center gap-3 text-left text-[14px] text-white">
            <Visto posto={e.refazer} /> Distribuir outra vez {e.doAutomatico === 1 ? "a" : `as ${e.doAutomatico}`} do Automático
          </button>
        )}
        <div className="grid grid-cols-[2fr_3fr] gap-2">
          <button type="button" onClick={e.fechar} className={CINZA}>Fechar</button>
          <button type="button" data-testid="escala-distribuir" disabled={!vistos.length || !n} onClick={() => void e.distribuirDia()} className={DOURADO}>Distribuir {nViagens(n)}</button>
        </div>
      </footer>
    </Janela>
  );
}

const opcao = (posta: boolean) => `flex h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-[8px] border px-2 text-[13px] font-semibold ${posta ? "border-hub-gold/60 bg-hub-gold/15 text-hub-gold" : "border-[#3A3A3A] text-texto-2 hover:text-white"}`;

function LinhaMotorista({ l, mpv, jaTem, mudar }: { l: Linha; mpv: boolean; jaTem: number; mudar: (x: Partial<Linha>) => void }) {
  const hora = (rotulo: string, campo: "das" | "as") => (
    <label className={`${CAMPO} h-10 min-w-0 justify-between gap-2 text-[13px] text-texto-2`}>
      {rotulo}
      <input type="time" value={l[campo]} onChange={(x) => mudar({ [campo]: x.target.value })} className="min-w-0 appearance-none bg-transparent text-right text-base font-semibold tabular-nums text-white outline-none [color-scheme:dark] [&::-webkit-calendar-picker-indicator]:hidden [&::-webkit-date-and-time-value]:text-right" />
    </label>
  );
  return (
    <li data-testid="escala-linha" data-nome={l.nome} className="px-5 sm:grid sm:grid-cols-[minmax(0,1fr)_312px] sm:items-center sm:gap-x-4">
      <button type="button" role="checkbox" aria-checked={l.visto} onClick={() => mudar({ visto: !l.visto })} className={`flex h-[52px] w-full min-w-0 items-center gap-3 text-left sm:h-14 ${l.visto ? "" : "sm:col-span-2"}`}>
        <Visto posto={l.visto} />
        <span className={`min-w-0 truncate text-[15px] ${l.visto ? "font-bold text-white" : "font-medium text-zinc-200"}`}>{l.nome}</span>
        {jaTem > 0 && <span className="ml-auto shrink-0 text-[13px] text-texto-2 sm:ml-0">já tem {jaTem}</span>}
      </button>
      {l.visto && (
        <div data-testid="escala-opcoes" className="mb-3.5 ml-[34px] grid grid-cols-[minmax(0,1.32fr)_minmax(0,.6fr)_minmax(0,1.08fr)] gap-2 sm:m-0 sm:grid-cols-[116px_64px_116px]">
          <button type="button" data-testid="escala-estrela" aria-pressed={l.prioridade} onClick={() => mudar({ prioridade: !l.prioridade })} className={opcao(l.prioridade)}>
            <Star size={14} className={`shrink-0 ${l.prioridade ? "fill-current" : ""}`} aria-hidden="true" /> Prioridade
          </button>
          <button type="button" data-testid="escala-mpv" aria-pressed={mpv} onClick={() => mudar({ mpv: !mpv })} className={opcao(mpv)}>MPV</button>
          <button type="button" data-testid="escala-com-horas" aria-pressed={l.comHoras} onClick={() => mudar({ comHoras: !l.comHoras })} className={opcao(l.comHoras)}>{l.comHoras ? "Com horas" : "O dia todo"}</button>
        </div>
      )}
      {l.visto && l.comHoras && (
        <div data-testid="escala-horas" className="-mt-1.5 mb-3.5 ml-[34px] grid grid-cols-2 gap-2 sm:col-start-2 sm:-mt-0.5 sm:mb-2.5 sm:ml-0">{hora("Das", "das")}{hora("Às", "as")}</div>
      )}
    </li>
  );
}

function AGravar({ e }: { e: EscalaEstado }) {
  const { feitas, total, deUmaVez } = e.progresso, contas = e.fase === "contas";
  return (
    <Janela id="escala-progresso" icone={CalendarCheck} titulo={`Escala de ${nomeDoDia(e.dia)}`} onFechar={e.fechar}>
      <div role="status" className="px-5 pb-6 pt-5">
        <div className="flex items-baseline justify-between">
          <p className="text-base font-bold text-white">{contas ? "A fazer as contas" : "A dar motoristas"}</p>
          {!contas && <p className="text-[14px] tabular-nums text-texto-2">{deUmaVez ? nViagens(total) : `${feitas} de ${total}`}</p>}
        </div>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-hub-black"><div className={`h-full rounded-full bg-hub-gold transition-[width] ${deUmaVez && !contas ? "animate-pulse" : ""}`} style={{ width: contas || !total ? "0%" : deUmaVez ? "50%" : `${(100 * feitas) / total}%` }} /></div>
      </div>
      <footer className={PE}><p className="text-center text-[13px] text-texto-2">{contas || deUmaVez ? "Podes fechar esta janela. Continua a gravar." : "Não saias desta página até acabar."}</p></footer>
    </Janela>
  );
}

const Bloco = ({ icone: Icone, cor, titulo, sub }: { icone: LucideIcon; cor: string; titulo: string; sub: string }) => (
  <div className="flex items-start gap-3">
    <Icone size={22} className={`mt-0.5 shrink-0 ${cor}`} aria-hidden="true" />
    <div className="min-w-0">
      <p className="text-base font-bold leading-6 text-white">{titulo}</p>
      <p className="text-[14px] leading-5 text-texto-2">{sub}</p>
    </div>
  </div>
);
const Horas = ({ id, linhas, borda }: { id: string; linhas: PorDar[]; borda: string }) => (
  <ul data-testid={id} className={`divide-y divide-[#2A2A2A] rounded-[8px] border bg-black/40 px-4 ${borda}`}>
    {linhas.map((l) => (
      <li key={l.id} className="grid min-h-12 grid-cols-[48px_minmax(0,1fr)] items-center gap-3 py-2 text-[14px]">
        <span className="text-[15px] font-semibold tabular-nums text-white">{l.hora}</span>
        <span className="break-words leading-5 text-texto-2">{l.texto}</span>
      </li>
    ))}
  </ul>
);

function Resultado({ e }: { e: EscalaEstado }) {
  const { resumo, sobram, falharam, falharamCom, dadas } = e.fim!, s = sobram.length, f = falharam.length;
  return (
    <Janela id="escala-fim" icone={CalendarCheck} titulo={`Escala de ${nomeDoDia(e.dia)}`} onFechar={e.fechar}>
      <div className="space-y-4 overflow-y-auto overscroll-contain px-5 pb-5 pt-4">
        {dadas > 0 && (
          <>
            <Bloco icone={Check} cor="text-txt-verde" titulo={dadas === 1 ? "1 viagem dada" : `${dadas} viagens dadas`} sub={`Muda o que quiseres. ${e.dia === todayStr() ? "Os motoristas já veem." : "No fim, põe ON."}`} />
            <ul data-testid="escala-resumo" className="divide-y divide-[#2A2A2A] rounded-[8px] border border-[#3A3A3A] bg-black/40 px-4">
              {[...resumo].sort((a, b) => a.nome.localeCompare(b.nome, "pt")).map((r) => (
                <li key={r.nome} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 py-2.5 sm:h-12 sm:grid-cols-[minmax(0,1fr)_auto_72px] sm:gap-x-5 sm:py-0">
                  <span className="col-start-1 row-start-1 truncate text-[15px] font-semibold leading-5 text-white">{r.nome}</span>
                  {r.viagens > 0 && <span className="col-start-1 row-start-2 text-[13px] leading-5 tabular-nums text-texto-2 sm:col-start-2 sm:row-start-1 sm:text-[14px]">{r.das}–{r.as}</span>}
                  <span className={`col-start-2 row-start-1 ${r.viagens > 0 ? "row-span-2" : ""} text-right text-[14px] font-semibold tabular-nums text-white sm:col-start-3 sm:row-span-1`}>{nViagens(r.viagens)}</span>
                </li>
              ))}
            </ul>
          </>
        )}
        {s > 0 && (
          <>
            <Bloco icone={TriangleAlert} cor="text-hub-gold" titulo={s === 1 ? "1 ficou por dar" : `${s} ficaram por dar`} sub="Escolhe tu o motorista no cartão." />
            <Horas id="escala-sobram" linhas={sobram} borda="border-hub-gold/40" />
          </>
        )}
        {f > 0 && (
          <>
            <Bloco icone={CircleAlert} cor="text-txt-vermelho" titulo={f === 1 ? "1 não ficou gravada" : `${f} não ficaram gravadas`} sub={falharamCom ? "Ficou tudo como estava." : f === 1 ? "Continua sem motorista." : "Continuam sem motorista."} />
            <Horas id="escala-falharam" linhas={falharam} borda="border-txt-vermelho/40" />
          </>
        )}
      </div>
      <footer className={`${PE} shrink-0`}>
        {e.recusa && <Aviso id="escala-recusa" mau>{e.recusa}</Aviso>}
        <div className={`grid gap-2 ${f ? "grid-cols-[2fr_3fr]" : ""}`}>
          <button type="button" data-testid="escala-fechar" onClick={e.verEscala} className={f ? CINZA : DOURADO}>Ver a escala</button>
          {f > 0 && <button type="button" data-testid="escala-repetir" onClick={() => void e.tentarOutraVez()} className={DOURADO}>Tentar outra vez</button>}
        </div>
      </footer>
    </Janela>
  );
}

function PedeTelemovel({ aviso, onResposta }: { aviso: string; onResposta: (tel: string) => void }) {
  const [tel, setTel] = useState("");
  const certo = tel.replace(/\D/g, "").length >= 9;
  return (
    <Janela id="escala-telemovel" icone={Smartphone} titulo="O teu telemóvel" onFechar={() => onResposta("")} frente>
      <form onSubmit={(x) => { x.preventDefault(); if (certo) onResposta(tel); }}>
        <div className="space-y-3 px-5 pb-5 pt-4">
          <p className="text-[14px] leading-5 text-texto-2">Só é preciso uma vez neste aparelho. Serve para o sistema saber que és tu a mudar o ON e o OFF.</p>
          {aviso && <p role="alert" className="text-[14px] leading-5 text-txt-vermelho">{aviso}</p>}
          <label className={`${CAMPO} h-12 text-base text-[#9A9A9A]`}><input type="tel" inputMode="tel" autoComplete="tel" autoFocus aria-label="Número de telemóvel" placeholder="Número de telemóvel" value={tel} onChange={(x) => setTel(x.target.value)} className={ESCRITA} /></label>
        </div>
        <footer className={PE}>
          <div className="grid grid-cols-[2fr_3fr] gap-2">
            <button type="button" onClick={() => onResposta("")} className={CINZA}>Fechar</button>
            <button type="submit" disabled={!certo} className={DOURADO}>Guardar</button>
          </div>
        </footer>
      </form>
    </Janela>
  );
}
