"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Car, Map as IconeMapa, Plane, PlaneTakeoff, Route } from "lucide-react";
import * as E from "./estilos";
import MoradaGoogle from "./MoradaGoogle";
import Protecao from "./Protecao";
import { Percurso, type DadosPercurso } from "./Pecas";
import { TOURS_DATA } from "@/lib/transfers";
import {
  LIMITES,
  normalizarVoo,
  validarPedido,
  viaturaPara,
  type Campo,
  type ErroCampo,
  type Lingua,
  type Lugar,
  type PedidoReserva,
  type Sentido,
} from "@/lib/reserva/contrato";
import { fmt, type Textos } from "@/lib/reserva/textos";

/* O formulário passo a passo da /reserva. Os passos dependem do sentido. Cada «Continuar» valida o passo (as regras do
   servidor, em contrato.ts); os erros que o servidor devolver aparecem junto ao campo certo, no passo certo. */

export interface EstadoForm {
  sentido: Sentido | "";
  tour: string;
  voo: string;
  dataVoo: string; // chegada: data de chegada; partida: data do voo
  horaVoo: string; // chegada: aterragem; partida: hora do voo
  dataRecolha: string; // entre moradas e passeio
  horaRecolha: string; // partida (proposta: voo − 3 h) · entre moradas · passeio
  recolhaMexida: boolean;
  origem: Lugar | null;
  destino: Lugar | null;
  pessoas: number;
  malasGrandes: number;
  malasCabine: number;
  temCriancas: boolean;
  criancas: (number | null)[];
  nome: string;
}

export const FORM_VAZIO: EstadoForm = {
  sentido: "",
  tour: "",
  voo: "",
  dataVoo: "",
  horaVoo: "",
  dataRecolha: "",
  horaRecolha: "",
  recolhaMexida: false,
  origem: null,
  destino: null,
  pessoas: 1,
  malasGrandes: 0,
  malasCabine: 0,
  temCriancas: false,
  criancas: [],
  nome: "",
};

type Passo = "sentido" | "tour" | "quando" | "moradas" | "pessoas" | "criancas" | "nome" | "resumo";
const CAMPOS_DO_PASSO: Record<Passo, Campo[]> = {
  sentido: ["sentido"],
  tour: ["tour"],
  quando: ["voo", "data"],
  moradas: ["origem", "destino"],
  pessoas: ["pessoas", "malasGrandes", "malasCabine"],
  criancas: ["criancas"],
  nome: ["nome"],
  resumo: [],
};
const passosDe = (s: Sentido | ""): Passo[] =>
  s === "passeio"
    ? ["sentido", "tour", "quando", "moradas", "pessoas", "criancas", "nome", "resumo"]
    : ["sentido", "quando", "moradas", "pessoas", "criancas", "nome", "resumo"];

/* ── horas ── */
const minutosDe = (h: string) => (/^\d{2}:\d{2}$/.test(h) ? Number(h.slice(0, 2)) * 60 + Number(h.slice(3)) : NaN);
const horaDe = (m: number) => {
  const x = ((m % 1440) + 1440) % 1440;
  return `${String(Math.floor(x / 60)).padStart(2, "0")}:${String(x % 60).padStart(2, "0")}`;
};
function diaAnterior(d: string): string {
  const m = d.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return d;
  const x = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) - 1));
  return x.toISOString().slice(0, 10);
}
/** Na partida, a recolha fica no dia anterior quando a hora de recolha é depois da hora do voo (ex.: voo 01:30, recolha 22:30). */
const recolhaNoDiaAnterior = (f: EstadoForm) => f.sentido === "partida" && minutosDe(f.horaRecolha) > minutosDe(f.horaVoo);

/** O pedido do contrato a partir do formulário. */
export function paraPedido(f: EstadoForm, lingua: Lingua, entrada: string): PedidoReserva {
  const s = f.sentido as Sentido;
  const data = s === "chegada" ? f.dataVoo : s === "partida" ? (recolhaNoDiaAnterior(f) ? diaAnterior(f.dataVoo) : f.dataVoo) : f.dataRecolha;
  const hora = s === "chegada" ? f.horaVoo : f.horaRecolha;
  return {
    sentido: s,
    voo: s === "chegada" || s === "partida" ? normalizarVoo(f.voo) || f.voo.trim() : "",
    data,
    hora,
    origem: f.origem as Lugar,
    destino: f.destino,
    pessoas: f.pessoas,
    malasGrandes: f.malasGrandes,
    malasCabine: f.malasCabine,
    criancas: f.temCriancas ? f.criancas.map((x) => (x === null ? -1 : x)) : [],
    nome: f.nome.trim(),
    tour: s === "passeio" ? f.tour : "",
    lingua,
    entrada,
  };
}

/** O texto do erro de um campo (sem detalhe técnico). */
export function textoErro(e: ErroCampo, t: Textos): string {
  switch (e.campo) {
    case "voo":
      return e.motivo === "falta" ? t.e_voo_falta : t.e_voo_formato;
    case "data":
      return e.motivo === "passado" ? t.e_data_passado : e.motivo === "longe" ? t.e_data_longe : t.e_data_formato;
    case "origem":
      return t.e_origem;
    case "destino":
      return t.e_destino;
    case "pessoas":
      return t.e_pessoas;
    case "malasGrandes":
    case "malasCabine":
      return t.e_malas;
    case "criancas":
      return e.motivo === "idade" ? t.e_criancas_idade : e.motivo === "mais_que_pessoas" ? t.e_criancas_mais_que_pessoas : t.e_criancas;
    case "nome":
      return t.e_nome;
    case "tour":
      return t.e_tour;
    default:
      return t.e_sentido;
  }
}

/** Os passeios (os do portal), só pelo nome: o valor vem sempre da equipa. */
const TOURS = Object.values(TOURS_DATA).map((x) => ({ nome: x.name.replace(/\s*\(\d+h\)\s*$/, ""), tipo: x.type }));

/* ── peças do formulário ── */

function Erro({ id, texto }: { id: string; texto?: string }) {
  if (!texto) return null;
  return (
    <p id={id} role="alert" className={E.erro}>
      {texto}
    </p>
  );
}

function Hora({ id, rotulo, valor, onChange, t }: { id: string; rotulo: string; valor: string; onChange: (h: string) => void; t: Textos }) {
  const [h, m] = valor ? valor.split(":") : ["", "00"];
  const sel =
    "flex-1 min-w-0 h-[44px] bg-[var(--hub-graphite)] border border-[var(--hub-line-campo)] rounded-lg px-2 text-center text-[var(--hub-white)] text-base focus:outline-none focus:border-[var(--hub-gold-texto)] transition-colors cursor-pointer";
  return (
    <div className="min-w-0">
      <label htmlFor={id} className={E.rotuloCampo}>
        {rotulo}
      </label>
      <div className="flex items-center gap-1">
        <select id={id} value={h} aria-label={`${rotulo} · ${t.hora}`} onChange={(e) => onChange(e.target.value ? `${e.target.value}:${m || "00"}` : "")} className={sel}>
          <option value="">--</option>
          {Array.from({ length: 24 }, (_, x) => String(x).padStart(2, "0")).map((x) => (
            <option key={x} value={x}>
              {x}
            </option>
          ))}
        </select>
        <span className="text-[var(--hub-dim)] text-sm">:</span>
        <select value={m} aria-label={`${rotulo} · ${t.minutos}`} onChange={(e) => onChange(`${h || "00"}:${e.target.value}`)} className={sel}>
          {Array.from({ length: 12 }, (_, x) => String(x * 5).padStart(2, "0")).map((x) => (
            <option key={x} value={x}>
              {x}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}

function Data({ id, rotulo, valor, onChange }: { id: string; rotulo: string; valor: string; onChange: (d: string) => void }) {
  const hoje = new Date();
  const min = `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, "0")}-${String(hoje.getDate()).padStart(2, "0")}`;
  return (
    <div className="min-w-0">
      <label htmlFor={id} className={E.rotuloCampo}>
        {rotulo}
      </label>
      <input
        id={id}
        type="date"
        min={min}
        value={valor}
        onChange={(e) => onChange(e.target.value)}
        className={`${E.campo} block min-w-0 appearance-none text-left [&::-webkit-date-and-time-value]:text-left`}
      />
    </div>
  );
}

/** Contagem com os botões da gaveta da página inicial (1…7) e «8+» para um número maior. */
function Contagem({
  rotulo,
  nota,
  de,
  max,
  valor,
  onChange,
  t,
  idErro,
}: {
  rotulo: string;
  nota?: string;
  de: number;
  max: number;
  valor: number;
  onChange: (n: number) => void;
  t: Textos;
  idErro?: string;
}) {
  const [maisAberto, setMaisAberto] = useState(valor >= 8);
  const grande = maisAberto || valor >= 8;
  return (
    <fieldset aria-describedby={idErro}>
      <legend className={E.rotuloCampo}>{rotulo}</legend>
      <div className="flex gap-1.5">
        {Array.from({ length: 8 - de }, (_, i) => de + i).map((n) => (
          <button
            key={n}
            type="button"
            aria-pressed={valor === n && !grande}
            onClick={() => {
              setMaisAberto(false);
              onChange(n);
            }}
            className={E.escolha(valor === n && !grande)}
          >
            {n}
          </button>
        ))}
        <button
          type="button"
          aria-pressed={grande}
          onClick={() => {
            setMaisAberto(true);
            if (valor < 8) onChange(8);
          }}
          className={E.escolha(grande)}
        >
          8+
        </button>
      </div>
      {grande && (
        <input
          type="number"
          inputMode="numeric"
          min={8}
          max={max}
          aria-label={`${rotulo} · ${t.outroNumero}`}
          value={valor}
          onChange={(e) => onChange(Math.max(8, Math.min(max, Math.floor(Number(e.target.value) || 8))))}
          className={`${E.campo} mt-1.5 max-w-[120px]`}
        />
      )}
      {nota && <p className="text-[var(--hub-dim)] text-[11px] mt-1">{nota}</p>}
    </fieldset>
  );
}

/* ── o formulário ── */

export default function Formulario({
  f,
  setF,
  t,
  lingua,
  entrada,
  errosServidor,
  aEnviar,
  aviso,
  onPedir,
}: {
  f: EstadoForm;
  setF: (fn: (f: EstadoForm) => EstadoForm) => void;
  t: Textos;
  lingua: Lingua;
  entrada: string;
  errosServidor: ErroCampo[];
  aEnviar: boolean;
  aviso: string; // mensagem simples por baixo do botão (ocupado / erro)
  onPedir: (p: PedidoReserva) => void;
}) {
  const passos = useMemo(() => passosDe(f.sentido), [f.sentido]);
  const [i, setI] = useState(0);
  const [errosLocais, setErrosLocais] = useState<ErroCampo[]>([]);
  const titulo = useRef<HTMLHeadingElement>(null);
  const primeiraVez = useRef(true);
  const passo = passos[Math.min(i, passos.length - 1)];

  // erros do servidor: vai ao primeiro passo com erro
  useEffect(() => {
    if (!errosServidor.length) return;
    const k = passos.findIndex((p) => CAMPOS_DO_PASSO[p].some((c) => errosServidor.some((e) => e.campo === c)));
    if (k >= 0) setI(k);
  }, [errosServidor, passos]);

  // o foco vai para o título de cada passo (leitores de ecrã), menos ao abrir a página
  useEffect(() => {
    if (primeiraVez.current) {
      primeiraVez.current = false;
      return;
    }
    titulo.current?.focus();
  }, [passo]);

  const erros = errosLocais.length ? errosLocais : errosServidor;
  const erroDe = (c: Campo) => {
    const e = erros.find((x) => x.campo === c);
    return e ? textoErro(e, t) : undefined;
  };
  const idErro = (c: Campo) => (erroDe(c) ? `res-erro-${c}` : undefined);

  const pedido = paraPedido(f, lingua, entrada);

  function seguir() {
    const campos = CAMPOS_DO_PASSO[passo];
    const e = validarPedido(pedido).filter((x) => campos.includes(x.campo));
    // no passo do «quando», a hora de recolha da partida também tem de estar escolhida
    if (passo === "quando" && f.sentido === "partida" && !f.horaRecolha && !e.some((x) => x.campo === "data")) e.push({ campo: "data", motivo: "formato" });
    setErrosLocais(e);
    if (e.length) return;
    setI((x) => Math.min(x + 1, passos.length - 1));
  }
  function voltar() {
    setErrosLocais([]);
    setI((x) => Math.max(0, x - 1));
  }
  function irPara(p: Passo) {
    setErrosLocais([]);
    setI(passos.indexOf(p));
  }
  function pedir() {
    const e = validarPedido(pedido);
    if (e.length) {
      setErrosLocais(e);
      const k = passos.findIndex((p) => CAMPOS_DO_PASSO[p].some((c) => e.some((x) => x.campo === c)));
      if (k >= 0) setI(k);
      return;
    }
    onPedir(pedido);
  }

  const mudar = (parcial: Partial<EstadoForm>) => {
    setErrosLocais([]);
    setF((x) => ({ ...x, ...parcial }));
  };

  const viatura = viaturaPara(f.pessoas, f.malasGrandes);
  const dadosResumo: DadosPercurso = {
    sentido: f.sentido,
    data: pedido.data,
    hora: f.sentido === "chegada" ? f.horaVoo : f.horaRecolha,
    voo: pedido.voo,
    origem: f.origem?.texto || "",
    destino: f.destino?.texto || "",
    pessoas: f.pessoas,
    malasGrandes: f.malasGrandes,
    malasCabine: f.malasCabine,
    criancas: f.temCriancas ? f.criancas.length : 0,
    viatura,
    tour: f.sentido === "passeio" ? f.tour : "",
  };

  const PERGUNTA: Record<Passo, string> = {
    sentido: t.pSentido,
    tour: t.pTour,
    quando: f.sentido === "chegada" ? t.pQuandoChegada : f.sentido === "partida" ? t.pQuandoPartida : t.pQuandoRecolha,
    moradas: f.sentido === "passeio" ? t.pMoradasPasseio : t.pMoradas,
    pessoas: t.pPessoas,
    criancas: t.pCriancas,
    nome: t.pNome,
    resumo: t.pResumo,
  };

  const opcaoSentido = (s: Sentido, icone: React.ReactNode) => (
    <button
      key={s}
      type="button"
      aria-pressed={f.sentido === s}
      onClick={() => {
        mudar({ sentido: s, origem: null, destino: null, tour: s === "passeio" ? f.tour : "" });
        setI(1);
      }}
      className={`w-full flex items-center gap-4 text-left rounded-2xl border px-5 py-4 transition-colors cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--hub-gold-texto)] ${
        f.sentido === s ? "border-[var(--hub-gold-texto)] bg-[var(--hub-gold-fundo)]" : "border-[var(--hub-line-campo)] bg-[var(--hub-graphite)] hover:border-[var(--hub-gold-texto)]"
      }`}
    >
      <span className="text-[var(--hub-gold-texto)] flex-shrink-0">{icone}</span>
      <span>
        <span className="block text-[var(--hub-white)] text-base font-semibold">{t[`sentido_${s}`]}</span>
        <span className="block text-[var(--hub-muted)] text-sm">{t[`sentido_${s}_nota`]}</span>
      </span>
    </button>
  );

  return (
    <div className="max-w-[480px] mx-auto">
      <p className={`${E.rotuloMono} mb-5`}>
        {fmt(t.passo, { n: i + 1, total: passos.length })} · {t.oSeuPedido}
      </p>
      <div className={E.cartao}>
        <h1 ref={titulo} tabIndex={-1} className="text-xl font-bold text-[var(--hub-white)] mb-5 focus:outline-none">
          {PERGUNTA[passo]}
        </h1>

        <div className="space-y-4">
          {passo === "sentido" && (
            <div className="space-y-2.5">
              {opcaoSentido("chegada", <Plane className="w-6 h-6" strokeWidth={1.5} />)}
              {opcaoSentido("partida", <PlaneTakeoff className="w-6 h-6" strokeWidth={1.5} />)}
              {opcaoSentido("entre_moradas", <Route className="w-6 h-6" strokeWidth={1.5} />)}
              {opcaoSentido("passeio", <IconeMapa className="w-6 h-6" strokeWidth={1.5} />)}
              <Erro id="res-erro-sentido" texto={erroDe("sentido")} />
            </div>
          )}

          {passo === "tour" && (
            <div className="space-y-4">
              {(["regular", "private"] as const).map((tipo) => (
                <fieldset key={tipo}>
                  <legend className={E.rotuloCampo}>{tipo === "regular" ? t.toursRegulares : t.toursPrivados}</legend>
                  <div className="space-y-1.5">
                    {TOURS.filter((x) => x.tipo === tipo).map((x) => (
                      <button
                        key={x.nome}
                        type="button"
                        aria-pressed={f.tour === x.nome}
                        onClick={() => mudar({ tour: x.nome })}
                        className={`w-full text-left min-h-[44px] px-4 py-2.5 rounded-lg border text-base transition-colors cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--hub-gold-texto)] ${
                          f.tour === x.nome
                            ? "border-[var(--hub-gold-texto)] bg-[var(--hub-gold-fundo)] text-[var(--hub-white)] font-semibold"
                            : "border-[var(--hub-line-campo)] bg-[var(--hub-graphite)] text-[var(--hub-white)]"
                        }`}
                      >
                        {x.nome}
                      </button>
                    ))}
                  </div>
                </fieldset>
              ))}
              <Erro id="res-erro-tour" texto={erroDe("tour")} />
            </div>
          )}

          {passo === "quando" && (
            <div className="space-y-4">
              {(f.sentido === "chegada" || f.sentido === "partida") && (
                <div>
                  <label htmlFor="res-voo" className={E.rotuloCampo}>
                    {f.sentido === "chegada" ? t.voo : t.vooOpcional}
                  </label>
                  <input
                    id="res-voo"
                    type="text"
                    inputMode="text"
                    autoCapitalize="characters"
                    autoComplete="off"
                    spellCheck={false}
                    maxLength={9}
                    placeholder={t.vooExemplo}
                    value={f.voo}
                    aria-invalid={!!erroDe("voo")}
                    aria-describedby={idErro("voo")}
                    onChange={(e) => mudar({ voo: e.target.value.toUpperCase() })}
                    className={`${E.campo} font-mono uppercase`}
                  />
                  <Erro id="res-erro-voo" texto={erroDe("voo")} />
                </div>
              )}
              {f.sentido === "chegada" || f.sentido === "partida" ? (
                <div className="grid grid-cols-1 sm:grid-cols-[11fr_9fr] gap-3">
                  <Data id="res-data" rotulo={f.sentido === "chegada" ? t.dataChegada : t.dataVoo} valor={f.dataVoo} onChange={(d) => mudar({ dataVoo: d })} />
                  <Hora
                    id="res-hora-voo"
                    rotulo={f.sentido === "chegada" ? t.horaAterragem : t.horaVoo}
                    valor={f.horaVoo}
                    t={t}
                    onChange={(h) =>
                      // na partida, a recolha proposta acompanha a hora do voo até o cliente a mudar
                      mudar(f.sentido === "partida" && !f.recolhaMexida ? { horaVoo: h, horaRecolha: horaDe(minutosDe(h) - 180) } : { horaVoo: h })
                    }
                  />
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-[11fr_9fr] gap-3">
                  <Data id="res-data" rotulo={t.dataRecolha} valor={f.dataRecolha} onChange={(d) => mudar({ dataRecolha: d })} />
                  <Hora id="res-hora" rotulo={t.horaRecolha} valor={f.horaRecolha} t={t} onChange={(h) => mudar({ horaRecolha: h })} />
                </div>
              )}
              {f.sentido === "partida" && f.horaVoo && (
                <div className={E.banda}>
                  <div className="flex-1 min-w-0">
                    <Hora id="res-hora-recolha" rotulo={t.horaRecolha} valor={f.horaRecolha} t={t} onChange={(h) => mudar({ horaRecolha: h, recolhaMexida: true })} />
                    <p className="text-[var(--hub-muted)] text-sm mt-2">{t.recolhaProposta}</p>
                    {recolhaNoDiaAnterior(f) && <p className="text-[var(--hub-white)] text-sm font-semibold mt-1">{t.recolhaDiaAnterior}</p>}
                  </div>
                </div>
              )}
              <Erro id="res-erro-data" texto={erroDe("data")} />
            </div>
          )}

          {passo === "moradas" && (
            <div className="space-y-4">
              <Protecao
                onErro={() => mudar({ origem: null })}
                planoB={(tentar) => (
                  <div>
                    <p className={E.rotuloCampo}>{f.sentido === "passeio" ? t.pMoradasPasseio : t.origem}</p>
                    <p role="alert" className={E.erro}>
                      {t.moradaNaoConfirmada}
                    </p>
                    <button type="button" onClick={tentar} className={`${E.pastilha(false)} cursor-pointer mt-2`}>
                      {t.tentarDeNovo}
                    </button>
                  </div>
                )}
              >
                <MoradaGoogle
                  id="res-origem"
                  rotulo={f.sentido === "passeio" ? t.pMoradasPasseio : t.origem}
                  valor={f.origem}
                  onChange={(l) => mudar({ origem: l })}
                  t={t}
                  aeroporto={f.sentido === "chegada"}
                  erro={erroDe("origem")}
                />
              </Protecao>
              <Protecao
                onErro={() => mudar({ destino: null })}
                planoB={(tentar) => (
                  <div>
                    <p className={E.rotuloCampo}>{f.sentido === "passeio" ? t.destinoPasseio : t.destino}</p>
                    <p role="alert" className={E.erro}>
                      {t.moradaNaoConfirmada}
                    </p>
                    <button type="button" onClick={tentar} className={`${E.pastilha(false)} cursor-pointer mt-2`}>
                      {t.tentarDeNovo}
                    </button>
                  </div>
                )}
              >
                <MoradaGoogle
                  id="res-destino"
                  rotulo={f.sentido === "passeio" ? t.destinoPasseio : t.destino}
                  valor={f.destino}
                  onChange={(l) => mudar({ destino: l })}
                  t={t}
                  aeroporto={f.sentido === "partida"}
                  erro={erroDe("destino")}
                />
              </Protecao>
            </div>
          )}

          {passo === "pessoas" && (
            <div className="space-y-4">
              <Contagem
                rotulo={t.pessoas}
                de={1}
                max={LIMITES.MAX_PAX}
                valor={f.pessoas}
                t={t}
                idErro={idErro("pessoas")}
                onChange={(n) => mudar({ pessoas: n, ...(f.criancas.length >= n ? { criancas: f.criancas.slice(0, Math.max(0, n - 1)), temCriancas: n > 1 && f.temCriancas } : {}) })}
              />
              <Erro id="res-erro-pessoas" texto={erroDe("pessoas")} />
              <Contagem rotulo={t.malasGrandes} nota={t.malasGrandesNota} de={0} max={LIMITES.MAX_MALAS} valor={f.malasGrandes} t={t} onChange={(n) => mudar({ malasGrandes: n })} />
              <Contagem rotulo={t.malasCabine} nota={t.malasCabineNota} de={0} max={LIMITES.MAX_MALAS} valor={f.malasCabine} t={t} onChange={(n) => mudar({ malasCabine: n })} />
              <Erro id="res-erro-malas" texto={erroDe("malasGrandes") || erroDe("malasCabine")} />
              <div className={E.banda} aria-live="polite">
                <span className="text-[var(--hub-gold-texto)] flex-shrink-0 mt-0.5">
                  <Car className="w-6 h-6" strokeWidth={1.5} />
                </span>
                <div>
                  <p className="text-[var(--hub-white)] text-sm font-semibold">{viatura === "MPV" ? t.viaturaMpv : t.viaturaConfirmar}</p>
                  <p className="text-[var(--hub-muted)] text-sm leading-relaxed">{viatura === "MPV" ? t.viaturaMpvNota : t.viaturaConfirmarNota}</p>
                </div>
              </div>
            </div>
          )}

          {passo === "criancas" && (
            <div className="space-y-4">
              <div className="flex gap-1.5">
                <button type="button" aria-pressed={!f.temCriancas} onClick={() => mudar({ temCriancas: false, criancas: [] })} className={E.escolha(!f.temCriancas)}>
                  {t.nao}
                </button>
                <button
                  type="button"
                  aria-pressed={f.temCriancas}
                  disabled={f.pessoas < 2}
                  onClick={() => mudar({ temCriancas: true, criancas: f.criancas.length ? f.criancas : [null] })}
                  className={`${E.escolha(f.temCriancas)} disabled:opacity-50 disabled:cursor-not-allowed`}
                >
                  {t.sim}
                </button>
              </div>
              {f.temCriancas && (
                <>
                  <fieldset>
                    <legend className={E.rotuloCampo}>{t.quantasCriancas}</legend>
                    <div className="flex gap-1.5">
                      {Array.from({ length: Math.min(f.pessoas - 1, 7) }, (_, k) => k + 1).map((n) => (
                        <button
                          key={n}
                          type="button"
                          aria-pressed={f.criancas.length === n}
                          onClick={() => mudar({ criancas: Array.from({ length: n }, (_, k) => f.criancas[k] ?? null) })}
                          className={E.escolha(f.criancas.length === n)}
                        >
                          {n}
                        </button>
                      ))}
                    </div>
                  </fieldset>
                  <div className="grid grid-cols-2 gap-3">
                    {f.criancas.map((idade, k) => (
                      <div key={k}>
                        <label htmlFor={`res-idade-${k}`} className={E.rotuloCampo}>
                          {fmt(t.idadeCrianca, { n: k + 1 })}
                        </label>
                        <select
                          id={`res-idade-${k}`}
                          value={idade === null ? "" : String(idade)}
                          aria-invalid={idade === null && !!erroDe("criancas")}
                          onChange={(e) => mudar({ criancas: f.criancas.map((x, j) => (j === k ? (e.target.value === "" ? null : Number(e.target.value)) : x)) })}
                          className={`${E.campo} cursor-pointer`}
                        >
                          <option value="">{t.escolherIdade}</option>
                          {Array.from({ length: LIMITES.IDADE_MAX + 1 }, (_, a) => a).map((a) => (
                            <option key={a} value={a}>
                              {a === 0 ? t.menosDeUmAno : a === 1 ? t.umAno : fmt(t.anos, { n: a })}
                            </option>
                          ))}
                        </select>
                      </div>
                    ))}
                  </div>
                </>
              )}
              <Erro id="res-erro-criancas" texto={erroDe("criancas")} />
            </div>
          )}

          {passo === "nome" && (
            <div>
              <label htmlFor="res-nome" className={E.rotuloCampo}>
                {t.nome}
              </label>
              <input
                id="res-nome"
                type="text"
                autoComplete="name"
                maxLength={80}
                value={f.nome}
                aria-invalid={!!erroDe("nome")}
                aria-describedby={idErro("nome")}
                onChange={(e) => mudar({ nome: e.target.value })}
                onKeyDown={(e) => {
                  if (e.key === "Enter") seguir();
                }}
                className={E.campo}
              />
              <Erro id="res-erro-nome" texto={erroDe("nome")} />
            </div>
          )}

          {passo === "resumo" && (
            <div>
              <Percurso p={dadosResumo} t={t} lingua={lingua} />
              <p className="text-[var(--hub-muted)] text-sm mt-4">
                {t.nome}: <span className="text-[var(--hub-white)] font-semibold">{f.nome.trim()}</span>
              </p>
              <div className="flex flex-wrap gap-1.5 mt-4">
                {([
                  ["quando", t.alterarQuando],
                  ["moradas", t.alterarMoradas],
                  ["pessoas", t.alterarPessoas],
                  ["nome", t.alterarNome],
                ] as [Passo, string][]).map(([p, rotulo]) => (
                  <button key={p} type="button" onClick={() => irPara(p)} className={`${E.pastilha(false)} cursor-pointer`}>
                    {rotulo}
                  </button>
                ))}
              </div>
            </div>
          )}

          {passo !== "sentido" &&
            (passo === "resumo" ? (
              <button type="button" onClick={pedir} disabled={aEnviar} className={`${E.botao} disabled:opacity-60 disabled:cursor-wait`}>
                {aEnviar ? t.aEnviar : t.pedirValor}
                {!aEnviar && <ArrowRight className="w-4 h-4" />}
              </button>
            ) : (
              <button type="button" onClick={seguir} className={E.botao}>
                {t.continuar}
                <ArrowRight className="w-4 h-4" />
              </button>
            ))}
          {aviso && (
            <p role="status" className="text-[var(--hub-muted)] text-sm text-center">
              {aviso}
            </p>
          )}
          {i > 0 && (
            <button
              type="button"
              onClick={voltar}
              className="block mx-auto text-[var(--hub-dim)] hover:text-[var(--hub-white)] text-[13px] transition-colors cursor-pointer py-2"
            >
              {t.voltar}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
