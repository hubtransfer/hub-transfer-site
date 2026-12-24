"use client";

// 22/12: os ganhos e a meta do dia da assistente. Um só pedido (crmGanhos) para tudo: ao abrir, quando uma venda passa a «Pago» e, com a
// página à vista, no máximo de 2 em 2 minutos. Se falhar, fica o último valor. Todos os números vêm do HUB-Central.
//   MetaDoDia     o ecrã inicial: o ganho de hoje, uma bolinha por trajeto da meta e a frase
//   Estrela       24/12: os passeios vendidos hoje, ao lado das bolinhas (outra meta: não pinta bolinhas nem mexe nos ganhos)
//   FaixaMeta     a faixa pequena ao lado do «Voltar» (o cartão do cliente e o «Novo cliente»)
//   PodeGanhar    no cartão: a volta, o jantar e o passeio
// O estado vive no GanhosProvider: quando muda, só estas peças se desenham outra vez (nunca a página toda).

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ChevronDown, ChevronRight, MapPinned, Plane, Star, Trophy, UtensilsCrossed } from "lucide-react";
import { CrmErro, type Cartao, type RespostaBase } from "@/lib/crm/crm";
import {
  BOLA_MS,
  BOLA_PASSO_MS,
  ESTRELA_MS,
  EVENTO_VENDA_PAGA,
  bolinhas,
  euros,
  fraseCurta,
  fraseMeta,
  ganhoHoje,
  ganhoMes,
  opcoesDaChamada,
  passeiosHoje,
  semGanhos,
  textoEstrela,
  textoMotivoMeta,
  textoPasseios,
  textoPorDefinir,
  type GanhosPessoa,
  type RespostaGanhos,
  type ServicoAbrir,
} from "@/lib/crm/ganhos";
import { CARTAO, ROTULO } from "./estilo";

type Pedir = <T extends RespostaBase>(corpo: Record<string, unknown>) => Promise<T>;
const DE_QUANTO_EM_QUANTO = 120_000;
const semAnimacoes = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

interface Estado {
  r: RespostaGanhos | null;
  p: GanhosPessoa | null;
  falhou: boolean;
  escondido: boolean;
  /** quantas bolinhas já estão douradas no ecrã, e a partir de qual começa esta pintura */
  pintadas: number;
  desde: number;
  /** a estrela dos passeios já está dourada no ecrã */
  estrela: boolean;
}
const Ctx = createContext<Estado | null>(null);

export function GanhosProvider({ pedir, children }: { pedir: Pedir; children: ReactNode }) {
  const [r, setR] = useState<RespostaGanhos | null>(null);
  const [falhou, setFalhou] = useState(false);
  const [escondido, setEscondido] = useState(false);
  const [bolas, setBolas] = useState({ pintadas: 0, desde: 0 });
  const [estrela, setEstrela] = useState(false);
  const [festa, setFesta] = useState("");
  const ultimo = useRef(0);
  const aPedir = useRef(false);
  const outraVez = useRef(false);

  const ver = useCallback(async () => {
    if (aPedir.current) {
      outraVez.current = true;
      return;
    }
    aPedir.current = true;
    do {
      outraVez.current = false;
      ultimo.current = Date.now();
      try {
        const nova = await pedir<RespostaGanhos>({ action: "crmGanhos" });
        setR((x) => (JSON.stringify(x) === JSON.stringify(nova) ? x : nova)); // igual: nada se desenha outra vez
        setFalhou(false);
      } catch (e) {
        if (e instanceof CrmErro && semGanhos(e.motivo)) setEscondido(true);
        else setFalhou(true); // fica o último valor; tenta-se mais tarde
      }
    } while (outraVez.current);
    aPedir.current = false;
  }, [pedir]);

  useEffect(() => {
    if (escondido) return;
    const seForHora = () => {
      if (document.visibilityState === "visible" && Date.now() - ultimo.current >= DE_QUANTO_EM_QUANTO) void ver();
    };
    // o site sabe do pagamento antes do HUB-Central (uns segundos): pede já e outra vez pouco depois
    let depois: ReturnType<typeof setTimeout> | undefined;
    const paga = () => {
      void ver();
      clearTimeout(depois);
      depois = setTimeout(() => void ver(), 20_000);
    };
    seForHora();
    const t = setInterval(seForHora, 10_000);
    document.addEventListener("visibilitychange", seForHora);
    window.addEventListener(EVENTO_VENDA_PAGA, paga);
    return () => {
      clearInterval(t);
      clearTimeout(depois);
      document.removeEventListener("visibilitychange", seForHora);
      window.removeEventListener(EVENTO_VENDA_PAGA, paga);
    };
  }, [ver, escondido]);

  const p = useMemo(() => (r?.configurado && !r.admin && r.hoje && r.mes ? ({ nome: r.nome || "", hoje: r.hoje, mes: r.mes, porDefinir: r.porDefinir || [] } satisfies GanhosPessoa) : null), [r]);

  // as bolinhas: primeiro desenham-se como estavam e só depois pintam as novas, uma a uma
  const jaPintadas = useRef(0);
  const alvo = p ? bolinhas(p.hoje.meta).pintadas : 0;
  const ganhouPremio = p && p.hoje.meta.ganho > 0 ? euros(p.hoje.meta.ganho) : "";
  const dia = p?.hoje.dia || "";
  const nome = p?.nome || "";
  useEffect(() => {
    if (!dia) return;
    const desde = alvo > jaPintadas.current ? jaPintadas.current : alvo;
    const quieto = semAnimacoes();
    const espera = quieto || alvo === desde ? 0 : (alvo - desde - 1) * BOLA_PASSO_MS + BOLA_MS;
    const t1 = setTimeout(() => {
      jaPintadas.current = alvo;
      setBolas({ pintadas: alvo, desde });
    }, quieto ? 0 : 60);
    // a meta batida: um destaque curto, uma vez por dia (e por pessoa) neste aparelho
    let t2: ReturnType<typeof setTimeout> | undefined;
    if (ganhouPremio)
      t2 = setTimeout(() => {
        const k = `crm-meta-batida:${nome}`;
        try {
          if (localStorage.getItem(k) === dia) return;
          localStorage.setItem(k, dia);
        } catch {
          return; // sem memória no aparelho repetia-se a cada leitura: antes não mostrar
        }
        setFesta(ganhouPremio);
      }, espera + 150);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [alvo, dia, nome, ganhouPremio]);
  // a estrela: desenha-se vazia e só depois se pinta, como as bolinhas
  const temPasseio = !!p && passeiosHoje(p) > 0;
  useEffect(() => {
    const t = setTimeout(() => setEstrela(temPasseio), semAnimacoes() ? 0 : 60);
    return () => clearTimeout(t);
  }, [temPasseio]);
  useEffect(() => {
    if (!festa) return;
    const t = setTimeout(() => setFesta(""), 4500);
    return () => clearTimeout(t);
  }, [festa]);

  const valor = useMemo<Estado>(() => ({ r, p, falhou, escondido, ...bolas, estrela }), [r, p, falhou, escondido, bolas, estrela]);
  return (
    <Ctx.Provider value={valor}>
      {children}
      {festa && (
        <div className="pointer-events-none fixed inset-x-0 bottom-0 z-50 flex justify-center px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
          <div data-testid="meta-batida" role="status" className="crm-meta-batida flex w-full max-w-sm items-center gap-4 rounded-2xl border border-[var(--ouro)] bg-[#17150a] px-5 py-4 shadow-2xl">
            <Trophy aria-hidden className="size-8 shrink-0 text-[var(--ouro)]" strokeWidth={1.75} />
            <p>
              <span className="block text-lg leading-tight font-bold">Meta batida!</span>
              <span className="text-[15px] text-[var(--ouro)]">Prémio de {festa} ganho</span>
            </p>
          </div>
        </div>
      )}
    </Ctx.Provider>
  );
}

/** O valor sobe até ao novo (só quando já havia um antes); sem animações, muda logo. */
function ValorQueSobe({ valor, texto }: { valor: number; texto: string }) {
  const [v, setV] = useState(valor);
  const atual = useRef(valor);
  useEffect(() => {
    const de = atual.current;
    if (de === valor) return;
    if (valor < de || semAnimacoes()) {
      atual.current = valor;
      setV(valor);
      return;
    }
    const inicio = performance.now();
    let q = 0;
    const passo = (agora: number) => {
      const x = Math.min(1, Math.max(0, (agora - inicio) / 1200));
      const n = x === 1 ? valor : Math.floor(de + (valor - de) * (1 - (1 - x) ** 3));
      if (n !== atual.current) {
        atual.current = n;
        setV(n);
      }
      if (x < 1) q = requestAnimationFrame(passo);
    };
    q = requestAnimationFrame(passo);
    return () => cancelAnimationFrame(q);
  }, [valor]);
  return <>{v === valor ? texto : euros(v)}</>;
}

function Bolinhas({ p, pintadas, desde, pequenas = false }: { p: GanhosPessoa; pintadas: number; desde: number; pequenas?: boolean }) {
  const { total } = bolinhas(p.hoje.meta);
  if (!total) return null;
  const premio = p.hoje.meta.premio;
  return (
    <div
      data-testid={pequenas ? "faixa-bolinhas" : "bolinhas"}
      role="img"
      aria-label={`${Math.min(p.hoje.meta.feitas, total)} de ${total} trajetos da meta de hoje`}
      className={pequenas ? "flex w-full max-w-[150px] items-center justify-end gap-[3px]" : `flex w-full items-center justify-center ${total > 12 ? "flex-wrap gap-1.5" : "gap-1.5"}`}
    >
      {Array.from({ length: total }, (_, i) => {
        const ultima = i === total - 1;
        const tamanho = pequenas ? (ultima ? "size-3 shrink-0" : "aspect-square min-w-0 max-w-2 flex-1") : ultima ? "size-11 shrink-0 max-sm:size-10" : total > 12 ? "size-4" : "aspect-square min-w-0 max-w-[22px] flex-1";
        return (
          <span key={i} data-pintada={i < pintadas ? "1" : "0"} style={{ "--atraso": `${Math.max(0, i - desde) * BOLA_PASSO_MS}ms`, "--dura": `${BOLA_MS}ms` } as CSSProperties} className={`crm-bola ${tamanho}`}>
            {ultima && !pequenas && premio !== null && <b className={`relative z-10 font-extrabold whitespace-nowrap text-[#0a0a0a] ${euros(premio).length > 4 ? "text-[10px]" : "text-[13px] max-sm:text-xs"}`}>+{euros(premio)}</b>}
          </span>
        );
      })}
    </div>
  );
}

/** O contorno e, por cima, a mesma estrela dourada que cresce do centro. O texto ao lado diz o mesmo: para o leitor de ecrã é só desenho. */
function Estrela({ pintada, className }: { pintada: boolean; className: string }) {
  return (
    <span aria-hidden data-testid="estrela" data-pintada={pintada ? "1" : "0"} style={{ "--dura": `${ESTRELA_MS}ms` } as CSSProperties} className={`crm-estrela ${className}`}>
      <Star className="size-full text-[#f4f4f2]" strokeWidth={1.5} />
      <Star className="crm-estrela-ouro size-full fill-current text-[var(--ouro)]" strokeWidth={1.5} />
    </span>
  );
}

/** 23/12: no telemóvel a meta, a equipa e os números do dia são um só quadro (a moldura é a de fora, na página). */
const NO_QUADRO = "max-sm:border-0 max-sm:bg-transparent";

/** O ecrã inicial. A altura é a mesma antes e depois de os valores chegarem. */
export function MetaDoDia({ mais }: { /** no telemóvel: mostrar também o mês, os passeios e as vendas (no computador estão sempre) */ mais: boolean }) {
  const { r, p, falhou, escondido, pintadas, desde, estrela } = useContext(Ctx)!;
  const [aberto, setAberto] = useState(false);

  if (escondido) return null;
  if (r && !r.configurado)
    return (
      <section data-testid="ganhos" aria-label="Os meus ganhos" className={`${CARTAO} ${NO_QUADRO} flex flex-col gap-1 p-4 max-sm:pb-0`}>
        <p data-testid="ganhos-por-configurar" className="font-semibold">
          Comissões por configurar
        </p>
        <p className="text-sm text-[var(--fraco)]">Quando os valores estiverem definidos, os ganhos aparecem aqui.</p>
      </section>
    );
  if (r?.admin) return <Equipa pessoas={r.pessoas || []} mais={mais} />;
  const m = p?.hoje.meta;
  const batida = !!m && m.ganho > 0;
  return (
    <section data-testid="ganhos" aria-label="A minha meta de hoje" data-batida={batida || undefined} className={`${CARTAO} ${NO_QUADRO} ${batida ? "border-[var(--ouro)]/60" : ""}`}>
      {/* baixa: no telemóvel o valor por cima das bolinhas, a estrela ao lado dos dois e a frase por baixo; no computador tudo numa linha */}
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 px-4 pt-1.5 text-center sm:grid-cols-[auto_minmax(0,20rem)_auto] sm:justify-center sm:gap-x-8 sm:pt-3">
        <div className="flex items-center justify-center gap-2.5 sm:row-span-2 sm:block">
          <p className={`${ROTULO} max-[379px]:tracking-normal!`}>Ganho de hoje</p>
          <p data-testid="ganho-hoje" className="text-[28px] leading-none font-extrabold tracking-tight text-[var(--ouro)] tabular-nums sm:mt-0.5 sm:text-[40px]">
            {p ? <ValorQueSobe valor={p.hoje.ganho} texto={ganhoHoje(p)} /> : "–"}
          </p>
        </div>
        <div className="col-start-1 flex min-h-10 w-full items-center sm:col-start-2 sm:row-start-1 sm:min-h-11">{p && <Bolinhas p={p} pintadas={pintadas} desde={desde} />}</div>
        {/* outra meta: um traço separa-a das bolinhas */}
        <div data-testid="passeios-hoje" className="col-start-2 row-span-2 row-start-1 flex w-24 flex-col items-center justify-center gap-0.5 border-l border-[var(--linha)] pl-3 sm:col-start-3 sm:w-36 sm:pl-8">
          <Estrela pintada={estrela} className="size-8 sm:size-9" />
          <p aria-live="polite" className="flex min-h-[30px] items-center text-xs leading-[15px] font-semibold text-balance sm:min-h-8 sm:text-[13px] sm:leading-4">
            {p ? textoEstrela(passeiosHoje(p)) : ""}
          </p>
        </div>
        <p data-testid="ganho-premio" aria-live="polite" className={`col-span-2 min-h-5 text-[15px] leading-5 font-semibold text-balance sm:col-span-1 sm:col-start-2 sm:row-start-2 sm:min-h-6 sm:leading-6 ${batida ? "text-[var(--ouro)]" : ""}`}>
          {m ? fraseMeta(m) : falhou ? "Os ganhos aparecem daqui a pouco." : "A ver os ganhos…"}
        </p>
      </div>
      <div className={`mt-1.5 flex flex-wrap items-center justify-between gap-x-3 px-4 pb-1 text-[13px] text-[var(--fraco)] ${mais ? "" : "max-sm:hidden"}`}>
        <p>
          Este mês: <span data-testid="ganho-mes" className="font-semibold text-[var(--texto)]">{p ? ganhoMes(p) : "–"}</span>
        </p>
        <p data-testid="ganho-passeios" className="min-h-5">{p ? textoPasseios(p.mes.meta) : ""}</p>
        <button type="button" data-testid="ganhos-abrir" aria-expanded={aberto} disabled={!p} onClick={() => setAberto((a) => !a)} className="flex h-9 w-full cursor-pointer items-center justify-center gap-1 hover:text-[var(--texto)] disabled:cursor-default sm:w-auto">
          {aberto ? "Fechar as vendas de hoje" : `Ver as vendas de hoje${p ? ` (${p.hoje.lista.length})` : ""}`}
          <ChevronDown aria-hidden className={`size-4 ${aberto ? "rotate-180" : ""}`} />
        </button>
      </div>
      {p && aberto && (
        <div data-testid="ganhos-lista" className={`flex flex-col gap-3 border-t border-[var(--linha)] p-4 ${mais ? "" : "max-sm:hidden"}`}>
          {p.hoje.premio > 0 && (
            <p className="text-sm">
              {euros(p.hoje.comissoes)} de comissões + {euros(p.hoje.premio)} de prémio
            </p>
          )}
          {p.hoje.lista.length === 0 && <p className="text-sm text-[var(--fraco)]">Ainda não há vendas pagas de hoje.</p>}
          <ul className="flex flex-col gap-3">
            {p.hoje.lista.map((v) => (
              <li key={v.id} className="flex items-baseline justify-between gap-3">
                <span className="flex flex-col">
                  <span className="font-semibold">{v.nome}</span>
                  {textoMotivoMeta(v) && <span className="text-sm text-[var(--fraco)]">{textoMotivoMeta(v)}</span>}
                </span>
                <span className="shrink-0 font-semibold text-[var(--ouro)]">{euros(v.comissao)}</span>
              </li>
            ))}
          </ul>
          {textoPorDefinir(p.porDefinir) && (
            <p data-testid="ganhos-por-definir" className="text-sm text-[var(--fraco)]">
              Este mês · {textoPorDefinir(p.porDefinir)}
            </p>
          )}
          <p className="text-sm text-[var(--fraco)]">Conta quando o cliente paga. O dia é o da venda. A ida e volta conta 2.</p>
        </div>
      )}
    </section>
  );
}

/** A faixa pequena, na linha do «Voltar» (a barra presa ao topo não cresce e nada fica tapado). */
export function FaixaMeta() {
  const { p, pintadas, desde, estrela } = useContext(Ctx)!;
  if (!p) return null;
  const n = passeiosHoje(p);
  return (
    <div data-testid="faixa-meta" className="flex h-10 min-w-0 flex-1 items-center justify-end gap-2.5">
      <div className="flex min-w-0 flex-1 flex-col items-end gap-1.5">
        <p className="flex max-w-full items-baseline gap-1.5 text-sm leading-none whitespace-nowrap">
          <b className="text-base leading-none text-[var(--ouro)] tabular-nums">
            <ValorQueSobe valor={p.hoje.ganho} texto={ganhoHoje(p)} />
          </b>
          <span className="min-w-0 truncate leading-4 text-[var(--fraco)]">{fraseCurta(p.hoje.meta)}</span>
        </p>
        <Bolinhas p={p} pintadas={pintadas} desde={desde} pequenas />
      </div>
      <div data-testid="faixa-passeios" role="img" aria-label={textoEstrela(n)} className="flex w-8 shrink-0 flex-col items-center gap-0.5 border-l border-[var(--linha)] pl-2 sm:w-[4.5rem]">
        <Estrela pintada={estrela} className="size-5" />
        <span className="text-[11px] leading-none whitespace-nowrap text-[var(--fraco)]">
          {/* no telemóvel não há lugar para a palavra: só o número (o leitor de ecrã ouve o texto todo) */}
          {n > 0 && n}
          <span className="max-sm:hidden">{n === 1 || !n ? " passeio" : " passeios"}</span>
        </span>
      </div>
    </div>
  );
}

const ICONES = { TRANSFER: Plane, MESA_IDA_VOLTA: UtensilsCrossed, PASSEIO: MapPinned };
/** No cartão: o que esta chamada pode dar. Os valores só aparecem quando o HUB-Central os mandar (`servicos` no crmGanhos). */
export function PodeGanhar({ cliente, onAbrir }: { cliente: Cartao; onAbrir: (s: ServicoAbrir) => void }) {
  const { r, p } = useContext(Ctx)!;
  if (!p) return null;
  return (
    <section data-testid="pode-ganhar" aria-label="O que pode ganhar com esta chamada" className="flex flex-col gap-2">
      <h2 className="text-sm font-semibold">O que pode ganhar com esta chamada</h2>
      {opcoesDaChamada(cliente, r?.servicos).map((o) => {
        const Icone = ICONES[o.servico];
        return (
          <button key={o.servico} type="button" data-testid={`pode-ganhar-${o.servico}`} onClick={() => onAbrir(o.servico)} className="flex min-h-12 w-full cursor-pointer items-center gap-3 rounded-lg border border-[var(--linha)] bg-white/[0.03] px-3 py-2 text-left transition hover:border-[var(--ouro)]/50 active:scale-[0.99]">
            <Icone aria-hidden className="size-4 shrink-0 text-[var(--ouro)]" />
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] leading-tight font-semibold">{o.nome}</span>
              {o.conta && <span className="text-xs text-[var(--fraco)]">{o.conta}</span>}
            </span>
            {o.comissao && <span className="shrink-0 text-base font-extrabold whitespace-nowrap text-[var(--ouro)]">{o.comissao}</span>}
            <ChevronRight aria-hidden className="size-4 shrink-0 text-[var(--fraco)]" />
          </button>
        );
      })}
    </section>
  );
}

/** O Junior (ADMIN) vê todas as assistentes. */
function Equipa({ pessoas, mais }: { pessoas: GanhosPessoa[]; mais: boolean }) {
  return (
    <section data-testid="ganhos" aria-label="Os ganhos das assistentes" className={`${CARTAO} ${NO_QUADRO} flex flex-col gap-3 p-4 max-sm:gap-1 max-sm:px-3 max-sm:pt-3 max-sm:pb-0`}>
      <h2 className="font-semibold max-sm:text-center">Ganhos das assistentes</h2>
      {!mais && pessoas.length > 0 && <p data-testid="ganhos-equipa-curto" className="line-clamp-2 text-center text-sm text-[var(--fraco)] sm:hidden">Hoje: {pessoas.map((p) => `${p.nome} ${ganhoHoje(p)}`).join(" · ")}</p>}
      {pessoas.length === 0 ? (
        <p className="text-sm text-[var(--fraco)]">Ainda não há assistentes com vendas nem acesso ativo.</p>
      ) : (
        <table data-testid="ganhos-equipa" className={`w-full text-left text-sm ${mais ? "" : "max-sm:hidden"}`}>
          <thead className="text-[var(--fraco)]">
            <tr>
              <th className="pb-2 font-medium">Nome</th>
              <th className="pb-2 text-right font-medium">Hoje</th>
              <th className="pb-2 text-right font-medium">Faltam</th>
              <th className="pb-2 text-right font-medium">Mês</th>
            </tr>
          </thead>
          <tbody>
            {pessoas.map((p) => (
              <tr key={p.nome} className="border-t border-[var(--linha)]">
                <td className="py-2 pr-2 font-semibold">
                  {p.nome}
                  {textoPorDefinir(p.porDefinir) && <span className="block text-xs font-normal text-[var(--fraco)]">{textoPorDefinir(p.porDefinir)}</span>}
                </td>
                <td className="py-2 text-right">{ganhoHoje(p)}</td>
                <td className="py-2 text-right">{p.hoje.meta.ganho > 0 ? "Ganho" : (p.hoje.meta.faltam ?? "por definir")}</td>
                <td className="py-2 text-right">{ganhoMes(p)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className={`text-sm text-[var(--fraco)] ${mais ? "" : "max-sm:hidden"}`}>«Faltam»: trajetos para o prémio do dia. Conta quando o cliente paga.</p>
    </section>
  );
}
