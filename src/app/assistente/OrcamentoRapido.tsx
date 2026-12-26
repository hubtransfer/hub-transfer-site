"use client";

// 14/12 — o ORÇAMENTO RÁPIDO (desenho v2, aprovado pelo Junior): o modo «Rápido» do «Fechar a venda».
// «De» e «Para» com o campo do Google sempre à vista e os botões das zonas com os preços da tabela (Sedan); o MPV ainda sem
// preço (vai ao grupo HUB Preços); a hora de 5 em 5 minutos; o desconto em botões; e a «Nota sobre o local» com o «Melhorar»
// (a IA, opcional), a língua do cliente, a tradução que o cliente vai ver e os avisos do vigia em português simples.
// Quem decide o preço e a aprovação é sempre o servidor (crmVendaCotar / crmVendaCriar): o resto do caminho (aprovação, link,
// WhatsApp, «Pago») é o mesmo do modo completo.

import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { AlertTriangle, CheckCircle2, Globe, Sparkles } from "lucide-react";
import { CrmErro, ehSessaoRecusada, type RespostaBase } from "@/lib/crm/crm";
import { procurarSitio } from "@/lib/reserva/google";
import { useGoogleMaps } from "@/hooks/useGoogleMaps";
import type { Preenchido } from "@/lib/crm/orcamentoCliente";
import { descontoPct, eur, lerEuros, sentidoDe, type FormVenda, type LugarVenda, type RespostaCotar, type RespostaServicos } from "@/lib/crm/venda";
import {
  DESCONTOS,
  ZONAS,
  ZONA_GOOGLE,
  ZONA_TXT,
  categoriaPara,
  comDesconto,
  diaTexto,
  precoCampo,
  precoDaTabela,
  precoDaZona,
  viagemDaVenda,
  zonaDe,
  type LugarZona,
  type Zona,
} from "@/lib/venda/orcamento";
import { avisosDaNota, type Lingua } from "@/lib/venda/vigia";
import { VoltarMorada } from "./VoltarMorada";
import { LugarCampo, Numero, SeletorHora } from "./CamposVenda";
import { BOTAO_LINHA, BOTAO_OURO, BOTAO_PEQUENO, CAMPO, ESCOLHA } from "./estilo";

type Pedir = <T extends RespostaBase>(corpo: Record<string, unknown>) => Promise<T>;

export const LINGUAS: Lingua[] = ["PT", "EN", "ES", "FR", "IT"];
const LINGUA_NOME: Record<Lingua, string> = { PT: "português", EN: "inglês", ES: "espanhol", FR: "francês", IT: "italiano" };

/** A nota do orçamento rápido (vive no «Fechar a venda»: o link precisa dela). */
export interface NotaRapida {
  /** a nota em português (a dela, ou a sugestão que ela aceitou) */
  pt: string;
  L: Lingua;
  /** a tradução conferida ("" = sem tradução) */
  traducao: string;
  /** 15/12: o texto português EXACTO que foi traduzido — a tradução só vale enquanto `pt` for igual a este */
  de: string;
  /** a tradução de volta para português (o que o cliente vai ler, para a assistente confirmar o sentido) */
  volta: string;
  /** "" nada pedido · a-traduzir · ok · falhou (a tradução não passou: a nota não vai) · sem (ela escolheu enviar sem a nota) */
  estado: "" | "a-traduzir" | "ok" | "falhou" | "sem";
}

/** PURA: o que vai no link (crmLinkCriar): a nota em PT e a tradução; vazio = o link sai sem nota. */
export function notaParaLink(n: NotaRapida): { nota: string; notaCliente: string } {
  const pt = n.pt.trim();
  if (!pt || avisosDaNota(pt).length) return { nota: "", notaCliente: "" };
  if (n.L === "PT") return { nota: pt, notaCliente: "" };
  return n.estado === "ok" && n.traducao && n.de.trim() === pt ? { nota: pt, notaCliente: n.traducao } : { nota: "", notaCliente: "" };
}

interface RespostaIA extends RespostaBase {
  texto: string;
  daIA: boolean;
  sugestao: string;
  /** a tradução de volta (só na tradução que passou) */
  deVolta?: string;
  avisos: string[];
  aviso?: string;
}

export const AEROPORTO = "Aeroporto de Lisboa";

/** Um botão de lugar (Aeroporto ou zona): o texto já, e logo a seguir o lugar do Google (com o concelho, para o servidor dar o preço). */
function usarAtalho(z: Zona | "AERO", fim: (l: LugarVenda, aero: boolean) => void) {
  const texto = z === "AERO" ? AEROPORTO : ZONA_TXT[z];
  fim({ texto }, z === "AERO");
  void procurarSitio(z === "AERO" ? "Aeroporto Humberto Delgado Lisboa" : ZONA_GOOGLE[z], texto).then((e) => {
    if (e) fim(e.lugar, z === "AERO" || e.aeroporto);
  });
}

export function OrcamentoRapido({
  f,
  muda,
  hoje,
  cat,
  cot,
  setPrecoEditado,
  pedir,
  nota,
  setNota,
  confirmar,
  ocupado,
  falta,
  erro,
  preencher,
  morada,
  verMorada,
  confirmarMorada,
  voltarMorada,
  textoPode,
  precoPorVer,
  cotFalhou,
  tentarPreco,
  mesaCortesia,
}: {
  f: FormVenda;
  muda: (o: Partial<FormVenda>) => void;
  hoje: string;
  cat: RespostaServicos & { capacidades?: string[] };
  cot: RespostaCotar | null;
  setPrecoEditado: (b: boolean) => void;
  pedir: Pedir;
  nota: NotaRapida;
  setNota: (n: NotaRapida | ((x: NotaRapida) => NotaRapida)) => void;
  confirmar: () => void;
  ocupado: boolean;
  falta: string[];
  erro: string;
  /** 15/12: o cliente da fila — o que veio preenchido (o ecrã troca o texto pelo lugar do Google, para o preço) */
  preencher?: Preenchido | null;
  /** 26/12: a morada do cliente, quando a recolha já não é ela («» = nada para repor); verMorada muda quando o ecrã a repõe */
  morada: string;
  verMorada: number;
  confirmarMorada: (de: string) => void;
  voltarMorada: () => boolean;
  /** 26/12: porque é que não se pode vender agora («» = pode) */
  textoPode: string;
  /** 22/12: o preço do que está no ecrã ainda não chegou (o que houver é de outro destino ou de outras pessoas): não se confirma */
  precoPorVer: boolean;
  cotFalhou: boolean;
  tentarPreco: () => void;
  /** 22/12: o botão (ou os campos) da mesa de cortesia; null quando o serviço não a leva */
  mesaCortesia: ReactNode;
}) {
  const idNota = useId();
  // as versões dos campos do Google: um botão de atalho escreve no campo (o campo guarda o texto por dentro)
  const [verO, setVerO] = useState(0);
  const [verD, setVerD] = useState(0);
  const atalho = (lado: "origem" | "destino", z: Zona | "AERO") => {
    if (lado === "origem") setVerO((n) => n + 1);
    else setVerD((n) => n + 1);
    usarAtalho(z, (l, aero) => {
      if (lado === "origem") {
        muda({ origem: l, origemAero: aero });
        setVerO((n) => n + 1);
      } else {
        muda({ destino: l, destinoAero: aero });
        setVerD((n) => n + 1);
      }
    });
  };
  const outroDestino = useRef<HTMLDivElement>(null);

  // 15/12: o orçamento de um cliente da fila abre com o «De» (o hotel onde o deixámos) e o «Para» (o Aeroporto) em texto; com o
  // Google pronto, troca-se cada um pelo lugar do Google (o preço das zonas precisa dele) — só se a assistente ainda não lhe mexeu.
  const google = useGoogleMaps();
  const fAgora = useRef(f);
  useEffect(() => {
    fAgora.current = f;
  });
  const jaPreenchido = useRef(false);
  useEffect(() => {
    if (!preencher || !google || jaPreenchido.current) return;
    jaPreenchido.current = true;
    const soTexto = (l: LugarVenda | null) => !!l && !("placeId" in l && l.placeId);
    const de = preencher.deTexto;
    if (de) confirmarMorada(de);
    if (preencher.paraAeroporto && fAgora.current.destinoAero && soTexto(fAgora.current.destino))
      void procurarSitio("Aeroporto Humberto Delgado Lisboa", AEROPORTO).then((e) => {
        if (e && fAgora.current.destinoAero && soTexto(fAgora.current.destino)) {
          muda({ destino: e.lugar, destinoAero: true });
          setVerD((n) => n + 1);
        }
      });
  }, [preencher, google, muda, confirmarMorada]);

  // ── o carro e o preço ──
  const categoria = categoriaPara(f.pessoas, f.malasGrandes);
  const zO = f.origemAero ? null : zonaDe(f.origem as LugarZona | null);
  const zD = f.destinoAero ? null : zonaDe(f.destino as LugarZona | null);
  const local = precoDaTabela({ origemAero: f.origemAero, destinoAero: f.destinoAero, origemZona: zO, destinoZona: zD, categoria });
  // o servidor manda; o preço local só aparece enquanto ele não responde. Mais de 4 pessoas ou 4 malas → sem preço (HUB Preços).
  const tabela = !categoria ? null : cot && !precoPorVer ? cot.sugerido : local;
  const aEsperar = precoPorVer && !!categoria;
  // o carro ainda não tem nome certo (o Junior confirma Sedan/MPV): para a IA e para o ecrã, só «um carro»
  const carroTxt = categoria ? "um carro (até 4 pessoas e 4 malas)" : null;
  const [pct, setPct] = useState(0);
  const max = cat.descontoMax ?? 15;
  /** o valor que está no campo veio da tabela (e não da mão dela) */
  const daTabela = useRef(false);
  useEffect(() => {
    if (tabela === null || tabela === undefined) {
      // 22/12: o destino novo não tem preço na tabela: o desconto e o valor do anterior não passam por «preço a propor»
      if (!aEsperar && daTabela.current) {
        daTabela.current = false;
        muda({ preco: "" });
        setPrecoEditado(false);
      }
      return;
    }
    daTabela.current = true;
    muda({ preco: precoCampo(comDesconto(tabela, pct)) });
    setPrecoEditado(pct > 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tabela, pct, aEsperar]);
  // 26/12: o desconto que estava com a morada do cliente volta com ela
  const pctMorada = useRef(0);
  useEffect(() => {
    if (!morada) pctMorada.current = pct;
  }, [morada, pct]);
  const repor = () => {
    if (!voltarMorada()) return;
    daTabela.current = false; // o preço reposto fica, mesmo quando a morada não tem preço na tabela
    setPct(pctMorada.current);
  };
  const valor = lerEuros(f.preco);
  const pctReal = descontoPct(tabela ?? null, valor);
  const vaiAoGrupo = valor !== null && (tabela === null || tabela === undefined || (!cat.admin && pctReal > max));

  // ── a nota ──
  const avisos = useMemo(() => avisosDaNota(nota.pt), [nota.pt]);
  const notaOk = !!nota.pt.trim() && avisos.length === 0;
  const [sugestao, setSugestao] = useState("");
  const [iaMsg, setIaMsg] = useState("");
  const [iaDesligada, setIaDesligada] = useState(false);
  const [aMelhorar, setAMelhorar] = useState(false);
  const viagem = () =>
    viagemDaVenda({ origem: f.origem?.texto || "", destino: f.destino?.texto || "", data: f.data, hora: f.hora, hoje, pessoas: f.pessoas, categoria: carroTxt, lingua: nota.L });

  const falhaIA = (e: unknown) => {
    if (ehSessaoRecusada(e)) return;
    if (e instanceof CrmErro && e.motivo === "ia_desligada") {
      setIaDesligada(true);
      setIaMsg("O «Melhorar» e a tradução ainda não estão ligados.");
    } else setIaMsg("A IA não respondeu: fica a sua nota.");
  };
  // 15/12 (Junior): sem o «De» e o «Para» escolhidos, a IA inventava a rota («Do aeroporto») e o dia («hoje»)
  const rotaEscolhida = !!(f.origem?.texto?.trim() && f.destino?.texto?.trim());
  const melhorar = async () => {
    if (!notaOk || aMelhorar || !rotaEscolhida) return;
    setAMelhorar(true);
    setIaMsg("");
    setSugestao("");
    try {
      const r = await pedir<RespostaIA>({ action: "vendaMelhorar", nota: nota.pt, viagem: viagem() });
      if (r.daIA && r.sugestao && r.sugestao !== nota.pt) setSugestao(r.sugestao);
      else setIaMsg(r.avisos?.length ? "" : "Desta vez não houve sugestão segura: fica a sua nota.");
    } catch (e) {
      falhaIA(e);
    } finally {
      setAMelhorar(false);
    }
  };

  // a tradução: sozinha, 1,2 s depois de a nota ou a língua pararem de mudar
  const pedidoTraducao = useRef(0);
  const traduzir = async () => {
    const n = ++pedidoTraducao.current;
    // 15/12: a tradução é SEMPRE do texto que está no ecrã agora; se ele mudar entretanto, a resposta não serve
    const texto = nota.pt, L = nota.L;
    const aindaIgual = (x: NotaRapida) => n === pedidoTraducao.current && x.pt === texto && x.L === L;
    setNota((x) => ({ ...x, traducao: "", de: "", volta: "", estado: "a-traduzir" }));
    try {
      const r = await pedir<RespostaIA>({ action: "vendaTraduzir", nota: texto, lingua: L });
      setNota((x) => (aindaIgual(x) ? { ...x, traducao: r.texto || "", de: r.texto ? texto : "", volta: r.texto ? r.deVolta || "" : "", estado: r.texto ? "ok" : "falhou" } : x));
    } catch (e) {
      if (n !== pedidoTraducao.current) return;
      falhaIA(e);
      setNota((x) => (aindaIgual(x) ? { ...x, traducao: "", de: "", volta: "", estado: "falhou" } : x));
    }
  };
  const traduzirRef = useRef(traduzir);
  traduzirRef.current = traduzir;
  useEffect(() => {
    if (nota.L === "PT" || !notaOk || iaDesligada || nota.estado === "sem") return;
    if (nota.estado === "ok" && nota.de === nota.pt) return; // 22/12: voltou ao cartão — já está traduzida
    const t = setTimeout(() => void traduzirRef.current(), 1200);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nota.pt, nota.L, notaOk, iaDesligada]);

  const vaiSemNota = !!nota.pt.trim() && notaOk && nota.L !== "PT" && (nota.estado === "falhou" || nota.estado === "sem" || iaDesligada);
  const bloqueio = textoPode
    ? textoPode
    : avisos.length
    ? "Corrija a nota para enviar"
    : nota.estado === "a-traduzir"
        ? "A traduzir a nota…"
        : precoPorVer
          ? cotFalhou
            ? "Falta o preço da tabela"
            : "A confirmar o preço…"
          : "";
  const pode = !falta.length && !ocupado && valor !== null && !bloqueio;

  const sentido = sentidoDe(f.origemAero, f.destinoAero);
  const B = (sel: boolean) => `${BOTAO_LINHA} h-12 px-1 text-sm font-semibold ${ESCOLHA(sel)}`;

  return (
    <div data-testid="rapido" className="flex flex-col gap-4">
      {/* De */}
      <div className="flex flex-col gap-2">
        <LugarCampo key={`o${verO}-${verMorada}`} id="origem" rotulo="De" semAtalho valor={f.origem} onEscolher={(l, a) => muda({ origem: l, origemAero: a })} />
        {morada && <VoltarMorada texto={morada} onClick={repor} />}
        <div className="grid grid-cols-3 gap-1.5">
          <button type="button" data-testid="rapido-de-AERO" aria-pressed={f.origemAero} onClick={() => atalho("origem", "AERO")} className={B(f.origemAero)}>
            Aeroporto
          </button>
          {ZONAS.map((z) => (
            <button key={z} type="button" data-testid={`rapido-de-${z}`} aria-pressed={zO === z} onClick={() => atalho("origem", z)} className={B(zO === z)}>
              {ZONA_TXT[z]}
            </button>
          ))}
        </div>
      </div>

      {/* Para */}
      <div ref={outroDestino} className="flex flex-col gap-2">
        <LugarCampo key={`d${verD}`} id="destino" rotulo="Para" semAtalho valor={f.destino} onEscolher={(l, a) => muda({ destino: l, destinoAero: a })} />
        {(zD || zO) && (f.origemAero || f.destinoAero) && (
          <p data-testid="rapido-zona" className="text-xs text-[var(--fraco)]">
            Fica na zona <b className="text-[var(--ouro)]">{ZONA_TXT[(zD || zO) as Zona]}</b> — preço da tabela
          </p>
        )}
        <div className="grid grid-cols-3 gap-1.5">
          {ZONAS.map((z) => {
            const p = precoDaZona(z, categoria);
            return (
              <button key={z} type="button" data-testid={`rapido-para-${z}`} aria-pressed={zD === z} onClick={() => atalho("destino", z)} className={`${B(zD === z)} h-14 flex-col gap-0`}>
                <span>{ZONA_TXT[z]}</span>
                <span data-testid={`rapido-preco-${z}`} className="text-xs font-medium opacity-90">
                  {p === null ? "pede preço" : `${p} €`}
                </span>
              </button>
            );
          })}
          <button type="button" data-testid="rapido-para-AERO" aria-pressed={f.destinoAero} onClick={() => atalho("destino", "AERO")} className={`${B(f.destinoAero)} h-14`}>
            Aeroporto
          </button>
          <button
            type="button"
            data-testid="rapido-para-outro"
            onClick={() => outroDestino.current?.querySelector<HTMLInputElement>("input")?.focus()}
            className={`${BOTAO_LINHA} h-14 flex-col gap-0 px-1 text-[13px] leading-tight text-[var(--fraco)]`}
          >
            <span className="whitespace-nowrap">Outro sítio</span>
            <span className="text-xs whitespace-nowrap">pede preço</span>
          </button>
        </div>
      </div>

      {/* Dia e hora */}
      <div className="flex flex-col gap-2">
        <span className="text-sm font-semibold">Dia e hora</span>
        <div className="grid grid-cols-3 gap-1.5">
          <button type="button" data-testid="rapido-hoje" aria-pressed={f.data === hoje} onClick={() => muda({ data: hoje })} className={B(f.data === hoje)}>
            Hoje
          </button>
          <button type="button" data-testid="rapido-amanha" aria-pressed={f.data === diaSeguinte(hoje)} onClick={() => muda({ data: diaSeguinte(hoje) })} className={B(f.data === diaSeguinte(hoje))}>
            Amanhã
          </button>
          <input type="date" aria-label="Escolher o dia" data-testid="rapido-dia" min={hoje} value={f.data} onChange={(e) => muda({ data: e.target.value })} className={`${CAMPO} h-12 px-2 text-sm`} />
        </div>
        <label className="flex items-center gap-2 text-sm text-[var(--fraco)]">
          <span className="w-36 shrink-0">{sentido === "chegada" ? "Hora de aterragem" : "Hora de recolha"}</span>
          <SeletorHora valor={f.hora} onValor={(h) => muda({ hora: h })} testid="rapido-hora" />
        </label>
        {sentido === "chegada" && (
          <input data-testid="rapido-voo" value={f.voo} maxLength={12} placeholder="Voo (ex.: TP1234) — opcional" onChange={(e) => muda({ voo: e.target.value.toUpperCase() })} className={`${CAMPO} h-11`} />
        )}
      </div>

      {/* Pessoas e malas */}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <Numero rotulo="Pessoas" valor={f.pessoas} min={1} max={16} onValor={(n) => muda({ pessoas: n, criancas: f.criancas.slice(0, Math.max(0, n - 1)) })} testid="rapido-pessoas" />
        <Numero rotulo="Malas" valor={f.malasGrandes} min={0} max={20} onValor={(n) => muda({ malasGrandes: n })} testid="rapido-malas" />
      </div>

      {mesaCortesia}

      {/* O preço */}
      <div data-testid="rapido-preco-caixa" className="flex flex-col gap-2 rounded-lg bg-[var(--elevado)] p-3">
        {/* a caixa tem a mesma altura com e sem o preço: ao chegar, não empurra os botões de baixo (um toque a meio perdia-se) */}
        <div className="flex min-h-10 items-baseline justify-between gap-3">
          <span className="text-sm text-[var(--fraco)]">
            {tabela !== null && tabela !== undefined && pct > 0 ? (
              <>
                Tabela <s data-testid="rapido-tabela" className="text-base font-semibold text-[var(--texto)]">{eur(tabela)}</s>
              </>
            ) : tabela !== null && tabela !== undefined ? (
              "Preço da tabela"
            ) : aEsperar ? (
              cotFalhou ? "Não consegui ver o preço da tabela" : "A procurar o preço…"
            ) : (
              "Sem preço na tabela"
            )}
          </span>
          {valor !== null && !(aEsperar && (tabela === null || tabela === undefined)) && (
            <span data-testid="rapido-valor" className="text-3xl font-extrabold text-[var(--ouro)]">
              {eur(valor)}
            </span>
          )}
        </div>
        <p data-testid="rapido-carro" className="text-xs text-[var(--fraco)]">
          {categoria ? (
            <>
              Um carro ({f.pessoas} {f.pessoas === 1 ? "pessoa" : "pessoas"} + {f.malasGrandes} {f.malasGrandes === 1 ? "mala" : "malas"})
            </>
          ) : (
            "Mais de 4 pessoas ou 4 malas: não cabe num carro — vai ao grupo HUB Preços."
          )}
        </p>
        {tabela !== null && tabela !== undefined ? (
          <div className="grid grid-cols-4 gap-1.5">
            {DESCONTOS.map((p) => {
              const acima = !cat.admin && p > max;
              return (
                <button
                  key={p}
                  type="button"
                  data-testid={`rapido-desconto-${p}`}
                  aria-pressed={pct === p}
                  onClick={() => setPct(p)}
                  className={`${BOTAO_LINHA} h-11 px-0 text-sm font-semibold whitespace-nowrap ${ESCOLHA(pct === p)} ${acima && pct !== p ? "border-dashed text-[var(--fraco)]" : ""}`}
                >
                  {p === 0 ? "0 %" : `−${p} %`}
                </button>
              );
            })}
          </div>
        ) : aEsperar ? (
          <div className="flex h-11 items-center">
            {cotFalhou && (
              <button type="button" data-testid="rapido-preco-outra-vez" onClick={tentarPreco} className={BOTAO_PEQUENO}>
                Tentar outra vez
              </button>
            )}
          </div>
        ) : (
          (
            <label className="flex items-center gap-2 text-sm font-semibold">
              Preço a propor
              <input data-testid="rapido-preco" inputMode="decimal" value={f.preco} onChange={(e) => (muda({ preco: e.target.value }), setPrecoEditado(!!e.target.value.trim()))} className={`${CAMPO} h-11 w-28 text-right`} />€
            </label>
          )
        )}
        {vaiAoGrupo && !(aEsperar && (tabela === null || tabela === undefined)) && (
          <p data-testid="rapido-grupo" className="text-sm text-[var(--ouro)]">
            {tabela === null || tabela === undefined ? "Sem preço na tabela" : `Acima do seu máximo (${max} %)`}: o pedido vai ao grupo HUB Preços e o link só sai depois de aprovado.
          </p>
        )}
        {(aEsperar && tabela === null ? pct > 0 && (cat.admin || pct <= max) : pctReal > 0 && !vaiAoGrupo) && <p className="text-xs text-[var(--fraco)]">O desconto vale até às 23:59 de hoje.</p>}
      </div>

      {/* Nome (só se a ficha não o tiver) */}
      {f.nome.trim().length < 2 && (
        <label className="flex flex-col gap-1 text-sm font-semibold">
          Nome completo do cliente
          <input data-testid="rapido-nome" value={f.nome} maxLength={80} onChange={(e) => muda({ nome: e.target.value })} className={`${CAMPO} h-11`} />
        </label>
      )}

      {/* A nota sobre o local */}
      <div className="flex flex-col gap-2">
        <label htmlFor={idNota} className="text-sm font-semibold">
          Nota sobre o local <span className="font-normal text-[var(--fraco)]">(opcional)</span>
        </label>
        <textarea
          id={idNota}
          data-testid="rapido-nota"
          value={nota.pt}
          maxLength={400}
          rows={3}
          placeholder="Ex.: hotel perto do Rossio, vai a um casamento"
          onChange={(e) => {
            setSugestao("");
            setIaMsg("");
            setNota((x) => ({ ...x, pt: e.target.value, traducao: "", de: "", volta: "", estado: x.estado === "sem" ? "sem" : "" }));
          }}
          className={`${CAMPO} py-2 leading-snug ${avisos.length ? "border-2 border-[var(--erro)]" : ""}`}
        />
        {avisos.length > 0 ? (
          <div data-testid="rapido-avisos" role="alert" className="rounded-xl border-2 border-[var(--erro)] bg-[var(--erro)]/10 p-3">
            <p className="flex items-center gap-2 text-sm font-bold text-[var(--erro)]">
              <AlertTriangle aria-hidden className="size-4" />
              Antes de enviar, corrija a nota:
            </p>
            <ul className="mt-1 list-disc pl-5 text-[15px] leading-snug">
              {avisos.map((a) => (
                <li key={a}>{a}</li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-[var(--fraco)]">O preço e o que está incluído já aparecem sozinhos na página do cliente.</p>
          </div>
        ) : (
          notaOk && (
            <p data-testid="rapido-nota-ok" className="flex items-center gap-1.5 text-xs font-semibold text-[#7ee2a0]">
              <CheckCircle2 aria-hidden className="size-4" />A sua nota pode ir
            </p>
          )
        )}
        {notaOk && !iaDesligada && (
          <button type="button" data-testid="rapido-melhorar" disabled={aMelhorar || !rotaEscolhida} onClick={melhorar} className={`${BOTAO_LINHA} h-11 ${rotaEscolhida ? "border-[var(--ouro)]/50 text-[var(--ouro)]" : "text-[var(--fraco)]"}`}>
            <Sparkles aria-hidden className="size-4" />
            {!rotaEscolhida ? "Escolha primeiro o De e o Para" : aMelhorar ? "A melhorar…" : "Melhorar"}
          </button>
        )}
        {iaMsg && (
          <p data-testid="rapido-ia-msg" role="status" className="text-xs text-[var(--fraco)]">
            {iaMsg}
          </p>
        )}
        {sugestao && (
          <div data-testid="rapido-sugestao" className="rounded-xl border border-[var(--ouro)]/50 bg-[var(--ouro-suave)] p-3">
            <p className="crm-mono flex items-center gap-1.5 text-[11px] font-bold tracking-[0.08em] text-[var(--ouro)] uppercase">
              <Sparkles aria-hidden className="size-3.5" />
              Sugestão
            </p>
            <p className="mt-1 text-[15px] leading-snug">{sugestao}</p>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <button
                type="button"
                data-testid="rapido-usar"
                onClick={() => {
                  setNota((x) => ({ ...x, pt: sugestao, traducao: "", de: "", volta: "", estado: x.estado === "sem" ? "sem" : "" }));
                  setSugestao("");
                }}
                className={`${BOTAO_LINHA} h-11 ${ESCOLHA(true)}`}
              >
                Usar a sugestão
              </button>
              <button type="button" data-testid="rapido-minha" onClick={() => setSugestao("")} className={`${BOTAO_LINHA} h-11`}>
                Fica a minha
              </button>
            </div>
          </div>
        )}
      </div>

      {/* A língua do cliente e a tradução */}
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-semibold">Língua do cliente</legend>
        <div className="grid grid-cols-5 gap-1.5">
          {LINGUAS.map((x) => (
            <button key={x} type="button" data-testid={`rapido-lingua-${x}`} aria-pressed={nota.L === x} onClick={() => setNota((n) => ({ ...n, L: x, traducao: "", de: "", volta: "", estado: "" }))} className={`${BOTAO_LINHA} h-10 px-0 text-sm ${ESCOLHA(nota.L === x)}`}>
              {x}
            </button>
          ))}
        </div>
        {notaOk && nota.L !== "PT" && nota.estado === "a-traduzir" && (
          <p data-testid="rapido-a-traduzir" role="status" className="text-xs text-[var(--fraco)]">
            A traduzir para {LINGUA_NOME[nota.L]}…
          </p>
        )}
        {notaOk && nota.L !== "PT" && nota.estado === "ok" && nota.de === nota.pt && (
          <div data-testid="rapido-traducao" className="rounded-lg border border-[var(--linha)] bg-white/[0.03] p-3 text-[15px] leading-snug">
            <p className="mb-1 flex items-center gap-1.5 text-xs text-[var(--fraco)]">
              <Globe aria-hidden className="size-3.5" />
              Na página do cliente, em {LINGUA_NOME[nota.L]}:
            </p>
            <span lang={nota.L.toLowerCase()}>{nota.traducao}</span>
            {nota.volta && (
              <div data-testid="rapido-volta" className="mt-2 border-t border-[var(--linha)] pt-2">
                <p className="text-xs text-[var(--fraco)]">O cliente vai ler isto (em português):</p>
                <p lang="pt" className="mt-0.5 text-[15px] leading-snug">{nota.volta}</p>
              </div>
            )}
            <p className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-[#7ee2a0]">
              <CheckCircle2 aria-hidden className="size-4" />
              Tradução verificada
            </p>
          </div>
        )}
        {vaiSemNota && (
          <div data-testid="rapido-sem-traducao" role="status" className="rounded-xl border-2 border-[var(--ouro)] bg-[var(--ouro-suave)] p-3">
            <p className="flex items-center gap-2 text-sm font-bold text-[var(--ouro)]">
              <AlertTriangle aria-hidden className="size-4" />A nota não foi traduzida
            </p>
            <p className="mt-1 text-[15px] leading-snug">Não vai na página do cliente. {iaDesligada ? "" : "Pode tentar outra vez; "}o orçamento segue na mesma.</p>
            {!iaDesligada && (
              <div className="mt-2 grid grid-cols-2 gap-2">
                <button type="button" data-testid="rapido-tentar" onClick={() => void traduzir()} className={`${BOTAO_LINHA} h-11 ${ESCOLHA(true)}`}>
                  Tentar outra vez
                </button>
                <button type="button" data-testid="rapido-sem-nota" aria-pressed={nota.estado === "sem"} onClick={() => setNota((x) => ({ ...x, estado: "sem" }))} className={`${BOTAO_LINHA} h-11`}>
                  Enviar sem a nota
                </button>
              </div>
            )}
          </div>
        )}
      </fieldset>

      {erro && (
        <p role="alert" data-testid="venda-erro" className="text-sm text-[var(--erro)]">
          {erro}
        </p>
      )}
      {falta.length > 0 && (
        <p data-testid="venda-falta" className="text-xs text-[var(--fraco)]">
          Falta: {falta.join(", ")}.
        </p>
      )}
      <button type="button" data-testid="rapido-gerar" disabled={!pode} onClick={confirmar} className={`${BOTAO_OURO} h-14 w-full text-lg font-extrabold`}>
        {ocupado ? "A registar a venda…" : bloqueio || (vaiAoGrupo ? "Pedir aprovação ao HUB Preços" : vaiSemNota ? "Gerar o link (sem a nota) ›" : "Gerar o link ›")}
      </button>
      {ocupado && (
        <p data-testid="rapido-espera" role="status" className="text-center text-sm text-[var(--fraco)]">
          Já recebemos o pedido. O link aparece aqui quando estiver criado (uns 10 segundos).
        </p>
      )}
      {f.data && (
        <p className="sr-only" data-testid="rapido-dia-texto">
          {diaTexto(f.data, hoje)}
        </p>
      )}
    </div>
  );
}

/** PURA: o dia a seguir («2026-12-14» → «2026-12-15»). */
export function diaSeguinte(dia: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dia);
  if (!m) return "";
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3] + 1));
  return d.toISOString().slice(0, 10);
}
