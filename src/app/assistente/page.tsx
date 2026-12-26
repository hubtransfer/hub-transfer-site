"use client";

// /assistente — o CRM da assistente.
// 05/12: a identidade do /login (escuro, amarelo da HUB, o logótipo e a letra do site), botões de tamanho normal e o dia escolhido
// sempre visível no topo: Hoje (a fila de hoje, «a próxima chamada»), Ontem, Anteontem e um calendário (as viagens concluídas nesse dia).
// Em cada cliente: a temperatura, as estrelas, o motivo (nota < 5), chegada ou partida, a data, «cliente novo» e o botão Ligar.
// O telefone só existe no href do botão Ligar; o nome só aparece pelo primeiro nome.
// O crachá vive só no sessionStorage e acaba ao fim de 12 h (ou no botão «Sair»).

import { Activity, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import {
  Ban,
  CalendarClock,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  FileText,
  Hand,
  MapPin,
  Mic,
  Plane,
  Square,
  PhoneOff,
  PlaneLanding,
  PlaneTakeoff,
  ShoppingBag,
  ThumbsUp,
  type LucideIcon,
} from "lucide-react";
import EquipaBotao from "@/components/shared/EquipaBotao";
import { FaixaMeta, GanhosProvider, MetaDoDia, PodeGanhar } from "./Ganhos";
import {
  CrmErro,
  META_DIARIA,
  NOMES_LINGUA,
  agoraLisboa,
  apagarSessao,
  bandeiraDoCartao,
  contarChamada,
  contarGoogle,
  dataPt,
  diaHoraCurto,
  diaMais,
  diaPorExtenso,
  diasDesde,
  ehSessaoRecusada,
  etiquetaUI,
  eventoSimples,
  fraseChave,
  gravarSessao,
  guiaoCurto,
  guiaoReservaChat,
  aberturaReservaChat,
  ehReservaChat,
  hojeLisboa,
  incentivo,
  lerDia,
  lerSessao,
  nomeDia,
  nomeProduto,
  pedirCrm,
  perfil,
  primeiroNome,
  quandoViagem,
  saudacao,
  telHref,
  textoDias,
  textoResultado,
  vendasSemana,
  type Cartao,
  type Dia,
  type EstadoGoogle,
  type RespostaBase,
  type RespostaCarrinho,
  type RespostaCliente,
  type RespostaFila,
  type RespostaRegistar,
  type RespostaTranscrever,
  type Sessao,
  notaDeVoz,
} from "@/lib/crm/crm";
import { VOZ_MAX_S, audioParaEnviar, juntarTexto, podeGravarVoz, relogioTxt, useGravador } from "@/lib/crm/voz";
import { BOTAO, BOTAO_LINHA, BOTAO_NA_LINHA, BOTAO_OURO, BOTAO_PEQUENO, CARTAO, ESCOLHA, ROTULO } from "./estilo";
import type { ServicoAbrir } from "@/lib/crm/ganhos";
import { FecharVenda, NovoCliente, lembrarServicos } from "./FecharVenda";
import FaixaGuardar, { type AvisoGuardado } from "./FaixaGuardar";
import { comPreparacao, ficouEmDuvida, gravarPorGuardar, guardarChamada, guardarLista, lerLista, lerPorGuardar, type PorGuardar } from "@/lib/crm/rapidez";
import { telefoneComIndicativo, type RespostaServicos } from "@/lib/crm/venda";
import { novaChave } from "@/lib/hotel/portal";
import { avisosJaTem, malasDaUltima, preenchidoDoCliente } from "@/lib/crm/orcamentoCliente";
import { BotoesGoogle, SeloGoogle } from "./AvaliacaoGoogle";
import { avisoLimite, fraseLimite, limiteDe, type Limite } from "@/lib/crm/emChamada";
import { AvisoLigar, BotaoLigar, LigarProvider, useLigacoes } from "./Ligar";

// 22/12: «Voltar» — cada camada aberta dentro de um ecrã (o orçamento, a venda, a gravação) diz como se fecha; devolve o «já fechou»
interface Camada {
  texto: string;
  fechar: () => void;
}
type AbrirCamada = (c: Camada) => () => void;
/** Um cartão em que a assistente já mexeu: fica montado (escondido) para nada do que escreveu se perder. */
interface Aberto {
  cartao: Cartao;
  /** muda quando o servidor recusou a gravação e o cartão reabre com o que ela tinha */
  chave: string;
  corpo?: Record<string, unknown>;
}
const ABERTOS_MAX = 15;

// ── Peças de estilo (as do /login) ──────────────────────────────

// 07/12: em ./estilo (a venda na chamada usa as mesmas)

interface ResultadoUI {
  codigo: string;
  texto: string;
  Icone: LucideIcon;
}
const RESULTADOS_UI: ResultadoUI[] = [
  { codigo: "COMPROU", texto: "Comprou", Icone: ShoppingBag },
  { codigo: "INTERESSADO", texto: "Interessado", Icone: ThumbsUp },
  { codigo: "LIGAR_DEPOIS", texto: "Ligar depois", Icone: CalendarClock },
  { codigo: "NAO_ATENDEU", texto: "Não atendeu", Icone: PhoneOff },
  { codigo: "NAO_QUER", texto: "Não quer", Icone: Hand },
  { codigo: "NUMERO_ERRADO", texto: "Número errado", Icone: Ban },
];

type Pedir = <T extends RespostaBase>(corpo: Record<string, unknown>) => Promise<T>;

// ─────────────────────────────────────────────────────────────────

export default function PaginaAssistente() {
  const [sessao, setSessao] = useState<Sessao | null>(null);
  const [pronto, setPronto] = useState(false);
  const [aviso, setAviso] = useState("");
  const [ensaio, setEnsaio] = useState(false);

  useEffect(() => {
    setSessao(lerSessao());
    setPronto(true);
  }, []);

  const sair = useCallback((msg = "") => {
    apagarSessao();
    setSessao(null);
    setAviso(msg);
  }, []);

  // Fim das 12 h (ou do expiraEm do backend): sai sozinha.
  useEffect(() => {
    if (!sessao) return;
    const ver = () => {
      if (Date.now() >= sessao.fim) sair("A sessão terminou (12 horas). Entre outra vez com o seu código.");
    };
    ver();
    const t = setInterval(ver, 30_000);
    return () => clearInterval(t);
  }, [sessao, sair]);

  const pedir = useCallback(
    async <T extends RespostaBase>(corpo: Record<string, unknown>): Promise<T> => {
      try {
        // 14/12: o passe da IA só vai nas acções da IA (vendaMelhorar / vendaTraduzir), que correm no site
        const ia = String(corpo.action || "").startsWith("venda") && sessao?.passeIA ? { passeIA: sessao.passeIA } : {};
        const r = await pedirCrm<T>({ ...corpo, ...ia, cracha: sessao?.cracha || "" });
        // a faixa segue a última gravação: aparece num ensaio e sai quando volta a gravar a sério
        if (r.ensaio === true) setEnsaio(true);
        else if (corpo.action === "crmRegistar" || corpo.action === "crmCarrinho" || corpo.action === "crmNotaVoz") setEnsaio(false);
        return r;
      } catch (e) {
        if (ehSessaoRecusada(e)) sair((e as CrmErro).message);
        throw e;
      }
    },
    [sessao, sair],
  );

  return (
    <main className={`crm relative pb-[max(2rem,env(safe-area-inset-bottom))] ${ensaio ? "crm-com-faixa" : ""}`}>
      <div className="crm-brilho" aria-hidden />
      {ensaio && (
        <div data-testid="faixa-ensaio" role="status" className="crm-faixa-ensaio bg-[var(--ouro)] px-4 text-center text-sm font-bold whitespace-nowrap text-[#0a0a0a]">
          Modo de ensaio: nada foi gravado
        </div>
      )}
      <div className="relative mx-auto w-full max-w-2xl px-4 pt-[max(1rem,env(safe-area-inset-top))]">
        {!pronto ? null : !sessao ? (
          <Entrada
            aviso={aviso}
            onEntrar={(s) => {
              setAviso("");
              setSessao(s);
            }}
          />
        ) : (
          <Painel sessao={sessao} pedir={pedir} onSair={() => sair("")} />
        )}
      </div>
    </main>
  );
}

// ── Entrada ──────────────────────────────────────────────────────

function Logo({ grande = false }: { grande?: boolean }) {
  return (
    <Image
      src="/images/logo.png"
      alt="HUB Transfer"
      width={200}
      height={56}
      priority
      className={grande ? "mx-auto h-14 w-auto" : "h-8 w-auto"}
    />
  );
}

function Entrada({ aviso, onEntrar }: { aviso: string; onEntrar: (s: Sessao) => void }) {
  const [codigo, setCodigo] = useState("");
  const [erro, setErro] = useState("");
  const [aEnviar, setAEnviar] = useState(false);

  const entrar = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!codigo.trim() || aEnviar) return;
    setAEnviar(true);
    setErro("");
    try {
      const r = await pedirCrm<RespostaBase>({ action: "crmEntrar", codigo: codigo.trim().toUpperCase() });
      if (typeof r.cracha !== "string" || !r.cracha) throw new CrmErro("erro", "Erro no sistema. Tente outra vez.", r);
      onEntrar(gravarSessao(r.cracha, String(r.nome || "Assistente"), r.expiraEm, Date.now(), r.passeIA));
    } catch (e) {
      setErro(e instanceof CrmErro ? e.message : "Erro no sistema. Tente outra vez.");
    } finally {
      setAEnviar(false);
    }
  };

  return (
    <section className="mx-auto flex min-h-[85dvh] w-full max-w-sm flex-col justify-center gap-8">
      <div className="space-y-3 text-center">
        <Logo grande />
        <p className="text-sm tracking-[0.2em] text-[var(--fraco)] uppercase">CRM da assistente</p>
      </div>
      {aviso && (
        <p role="status" className="rounded-lg border border-[var(--linha)] bg-[var(--cartao)] px-4 py-3 text-center text-sm text-[var(--fraco)]">
          {aviso}
        </p>
      )}
      <form onSubmit={entrar} className="space-y-4">
        <div>
          <label htmlFor="codigo" className={`mb-1.5 block ${ROTULO}`}>
            Código de acesso
          </label>
          <input
            id="codigo"
            data-testid="codigo"
            value={codigo}
            onChange={(e) => {
              setCodigo(e.target.value);
              setErro("");
            }}
            autoComplete="one-time-code"
            autoCapitalize="characters"
            spellCheck={false}
            inputMode="text"
            placeholder="XXXX-XXXX-XXXX"
            className="h-12 w-full rounded-lg border border-[var(--linha)] bg-white/[0.06] px-4 text-base tracking-widest text-[var(--texto)] placeholder:text-[#666] focus:border-[var(--ouro)] focus:outline-none"
          />
        </div>
        {erro && (
          <p data-testid="erro-entrada" role="alert" className="rounded-lg border border-[#C06060]/20 bg-[#C06060]/10 px-4 py-3 text-center text-sm text-[var(--erro)]">
            {erro}
          </p>
        )}
        <button type="submit" data-testid="entrar" disabled={!codigo.trim() || aEnviar} className={`${BOTAO_OURO} h-12 w-full font-bold`}>
          {aEnviar ? "A entrar…" : "Entrar"}
        </button>
      </form>
    </section>
  );
}

// ── Painel: o dia escolhido + a próxima chamada (hoje) ou a lista (outros dias) ──

function Painel({ sessao, pedir: pedirDireto, onSair }: { sessao: Sessao; pedir: Pedir; onSair: () => void }) {
  // 22/12: as leituras do próximo cliente pedem-se antes; abrir o histórico ou o orçamento usa o que já veio
  // 26/12: «Em chamada com…» — o que está no ecrã (se mudar durante a reserva, a chamada já não abre) e as reservas dos outros
  const [ecra, setEcra] = useState("");
  const { pedir: pedirMarcas, absorver, esquecer: esquecerReserva, valor: ligacoes } = useLigacoes(pedirDireto, ecra);
  const { pedir, preparar, esquecer } = useMemo(() => comPreparacao(pedirMarcas), [pedirMarcas]);
  /** 26/12: só o vendedor tem limite de dias (vem do servidor) */
  const [limite, setLimite] = useState<Limite | null>(null);
  const [avisoDia, setAvisoDia] = useState("");
  const [hoje, setHoje] = useState(() => hojeLisboa());
  /** o dia escolhido; null = hoje (a fila) */
  const [diaSel, setDiaSel] = useState<string | null>(null);
  const [dados, setDados] = useState<RespostaFila | null>(null);
  const [erro, setErro] = useState("");
  const [aCarregar, setACarregar] = useState(true);
  const [dia, setDia] = useState<Dia>({ chamadas: 0, atendidas: 0, vendas: 0, refs: [] });
  const [semana, setSemana] = useState(0);
  // 16/12: avaliações no Google contadas neste aparelho desde a última leitura da fila (somam-se às do backend até à próxima)
  // 23/12: no telemóvel, o resto da meta, da equipa e dos números do dia abre com um toque (os clientes veem-se logo ao abrir)
  const [resumoAberto, setResumoAberto] = useState(false);
  const [deltaGoogle, setDeltaGoogle] = useState({ pedidas: 0, feitas: 0 });
  /** 22/12: a avaliação pedida ou feita num cartão aparece logo na linha da lista, sem esperar pela próxima leitura */
  const [googleAqui, setGoogleAqui] = useState<Record<string, EstadoGoogle>>({});
  useEffect(() => {
    setDeltaGoogle({ pedidas: 0, feitas: 0 });
    setGoogleAqui({});
  }, [dados]);
  const [saltados, setSaltados] = useState<string[]>([]);
  const [escolhido, setEscolhido] = useState<string | null>(null);
  // 22/12: o início é a lista «Por ligar»; um cartão só abre quando ela toca num cliente
  const [vista, setVista] = useState<"proxima" | "lista">("lista");
  /** 22/12: a hora da lista guardada que está no ecrã enquanto a nova não chega (null = a lista é a do servidor) */
  const [deMemoria, setDeMemoria] = useState<number | null>(null);
  /** 22/12: as chamadas a guardar por trás (ou que falharam) e as acabadas de guardar */
  const [porGuardar, setPorGuardar] = useState<PorGuardar[]>([]);
  const [guardadas, setGuardadas] = useState<AvisoGuardado[]>([]);
  /** o cliente em que a assistente já mexeu: uma atualização da lista nunca lho tira da frente */
  const [ancora, setAncora] = useState<Cartao | null>(null);
  const [rascunho, setRascunho] = useState<PorGuardar | null>(null);
  const [aMais, setAMais] = useState(false);
  const [novoAberto, setNovoAberto] = useState(false);
  /** 22/12: o «Novo cliente» fica montado ao voltar atrás; o número muda quando se começa outro (0 = nunca aberto) */
  const [novoN, setNovoN] = useState(0);
  const [abertos, setAbertos] = useState<Aberto[]>([]);
  const [camadas, setCamadas] = useState<Camada[]>([]);
  const abrirCamada = useCallback<AbrirCamada>((c) => {
    setCamadas((l) => [...l, c]);
    return () => setCamadas((l) => l.filter((x) => x !== c));
  }, []);
  /** 22/12: onde a lista de cada dia ficou, e para onde rolar no próximo desenho */
  const posLista = useRef<Record<string, number>>({});
  const rolarPara = useRef<number | null>(null);
  const abrirNovo = () => {
    guardarPos();
    setNovoN((n) => n || 1);
    setNovoAberto(true);
    rolarPara.current = 0;
  };
  const fecharNovo = (temVenda: boolean) => {
    setNovoAberto(false);
    if (temVenda) setNovoN((n) => n + 1); // a venda já está feita: o próximo começa em branco
    if (vista === "lista") rolarPara.current = emFeitas ? 0 : (posLista.current[diaSel || ""] ?? 0);
  };
  // 06/12 (2): «Por ligar» e «Feitas» (só hoje). As feitas vêm do backend (toda a equipa) e as gravadas neste aparelho juntam-se logo.
  const [aba, setAba] = useState<"por-ligar" | "feitas">("por-ligar");
  const [feitasLocais, setFeitasLocais] = useState<Cartao[]>([]);
  const pedidoAtual = useRef(0);
  const ehHoje = diaSel === null;
  const diaVisto = diaSel || hoje;
  function guardarPos() {
    if (vista === "lista" && !novoAberto && aba === "por-ligar") posLista.current[diaSel || ""] = window.scrollY;
  }
  useLayoutEffect(() => {
    if (rolarPara.current === null) return;
    window.scrollTo(0, rolarPara.current);
    rolarPara.current = null;
  });

  // 05/12: o backend manda páginas de 50. «silencioso» (depois de gravar) pede de uma vez os que já estavam à vista (até 200);
  // «fresco» (Procurar outra vez) pede ao backend que refaça a ordem em vez de a ler da memória de 5 min.
  const jaVistos = useRef(0);
  /** o cliente que está à frente dela (null na lista) */
  const noCartao = useRef<string | null>(null);
  const carregar = useCallback(
    async (silencioso = false, fresco = false) => {
      const n = ++pedidoAtual.current;
      if (!silencioso) setACarregar(true);
      setErro("");
      // 22/12: a última lista conhecida aparece já; a nova substitui-a quando chegar
      const antiga = !silencioso && !fresco ? lerLista(sessao.cracha, hojeLisboa(), diaSel) : null;
      if (antiga) {
        jaVistos.current = antiga.r.clientes.length;
        if (antiga.r.hoje) setHoje(antiga.r.hoje);
        setDados(antiga.r);
        setLimite(limiteDe(antiga.r));
        absorver(antiga.r.clientes, antiga.em);
        setDeMemoria(antiga.em);
      }
      try {
        const corpo: Record<string, unknown> = { action: "crmFila" };
        if (diaSel) corpo.dia = diaSel;
        if (fresco) corpo.fresco = 1;
        if ((silencioso || antiga) && jaVistos.current > 50) corpo.max = Math.min(200, jaVistos.current);
        const r = await pedir<RespostaFila>(corpo);
        if (n !== pedidoAtual.current) return; // entretanto escolheu outro dia
        setLimite(limiteDe(r));
        if (r.hoje) setHoje(r.hoje);
        // um backend antigo ignora o «dia» e devolve a fila de hoje: não a mostrar como se fosse desse dia
        if (diaSel && r.modo !== "dia") {
          setDados(null);
          setErro("O sistema ainda não mostra outros dias. Escolha «Hoje» ou tente mais tarde.");
          return;
        }
        jaVistos.current = r.clientes?.length || 0;
        guardarLista(sessao.cracha, hojeLisboa(), diaSel, r);
        setDeMemoria(null);
        if (noCartao.current) setEscolhido((x) => x ?? noCartao.current); // o cliente à frente dela não muda sozinho
        // o «Ver mais» não traz as feitas: um pedido sem elas guarda as que já havia
        setDados((d) => (r.feitas === undefined && d?.feitas && r.modo !== "dia" ? { ...r, feitas: d.feitas } : r));
      } catch (e) {
        if (n !== pedidoAtual.current) return;
        if (!ehSessaoRecusada(e)) setErro(e instanceof CrmErro ? e.message : "Erro no sistema.");
      } finally {
        if (n === pedidoAtual.current) setACarregar(false);
      }
    },
    [pedir, diaSel, sessao.cracha, absorver],
  );

  // 05/12: «Ver mais» — a página seguinte junta-se à lista (sem repetir ninguém)
  const verMais = useCallback(async () => {
    const desde = dados?.seguinte;
    if (desde === null || desde === undefined || aMais) return;
    const n = pedidoAtual.current;
    setAMais(true);
    try {
      const r = await pedir<RespostaFila>(diaSel ? { action: "crmFila", dia: diaSel, desde } : { action: "crmFila", desde });
      if (n !== pedidoAtual.current) return;
      setDados((d) => {
        if (!d) return r;
        const vistos = new Set(d.clientes.map((c) => c.ref));
        const clientes = [...d.clientes, ...(r.clientes || []).filter((c) => !vistos.has(c.ref))];
        jaVistos.current = clientes.length;
        return { ...d, clientes, mostrados: clientes.length, seguinte: r.seguinte ?? null, total: r.total ?? d.total };
      });
    } catch (e) {
      if (n === pedidoAtual.current && !ehSessaoRecusada(e)) setErro(e instanceof CrmErro ? e.message : "Erro no sistema.");
    } finally {
      setAMais(false);
    }
  }, [dados?.seguinte, aMais, pedir, diaSel]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  useEffect(() => {
    setDia(lerDia(hoje));
    setSemana(vendasSemana(hoje));
  }, [hoje]);

  const escolherDia = (d: string | null) => {
    const novo = d === null || d >= hoje ? null : d;
    // 26/12: o calendário do iPhone deixa escolher dias antes do mínimo
    if (novo && limite && novo < limite.desde) return setAvisoDia(avisoLimite(limite));
    setAvisoDia("");
    setNovoAberto(false);
    if (novo === diaSel) return;
    guardarPos();
    setDados(null);
    setDeMemoria(null);
    setErro("");
    setAncora(null);
    setRascunho(null);
    setEscolhido(null);
    setSaltados([]);
    setAba("por-ligar");
    setDiaSel(novo);
    setVista("lista");
    window.scrollTo({ top: 0 });
  };


  // A fila: hoje, sem quem já foi ligado neste aparelho; os saltados vão para o fim; o escolhido na lista vai à frente.
  // 22/12: na lista ninguém muda de lugar por ter sido aberto (senão, ao voltar, a posição já não era a mesma)
  const { fila, naLista } = useMemo(() => {
    const lista = dados?.clientes || [];
    const todos = ancora && !lista.some((c) => c.ref === ancora.ref) ? [ancora, ...lista] : lista;
    // 22/12: a chamada a guardar por trás já saiu da fila (se falhar, a faixa em baixo avisa e deixa voltar ao cliente)
    const base = ehHoje ? todos.filter((c) => (c.ref === rascunho?.cartao.ref || !dia.refs.includes(c.ref)) && !porGuardar.some((x) => x.cartao.ref === c.ref)) : todos;
    const ord = [...base.filter((c) => !saltados.includes(c.ref)), ...saltados.map((r) => base.find((c) => c.ref === r)).filter((c): c is Cartao => !!c)];
    const frente = ancora?.ref || escolhido;
    const i = frente ? ord.findIndex((c) => c.ref === frente) : -1;
    return { fila: i > 0 ? [ord[i], ...ord.slice(0, i), ...ord.slice(i + 1)] : ord, naLista: ord };
  }, [dados, dia.refs, saltados, escolhido, ehHoje, porGuardar, ancora, rascunho]);

  // 06/12 (2): as «Feitas» de hoje — as do backend e as gravadas neste aparelho (a mais recente de cada cliente), da mais recente para trás
  const feitasHoje = useMemo(() => {
    // o backend manda (é o registo oficial); as gravadas neste aparelho só enquanto o backend ainda não as trouxe — e só as de hoje
    const m = new Map<string, Cartao>((dados?.feitas || []).map((c) => [c.ref, c]));
    const hojeAqui = hojeLisboa();
    for (const c of feitasLocais) if (!m.has(c.ref) && String(c.ultimaChamada).slice(0, 10) === hojeAqui) m.set(c.ref, c);
    return [...m.values()].sort((a, b) => String(b.ultimaChamada).localeCompare(String(a.ultimaChamada)));
  }, [dados?.feitas, feitasLocais]);

  const p = dados?.placar ?? dados?.resumo; // 05/12: o resumo do crmFila (a meta de 30; 26/12: as chamadas de quem está a ver)
  const feitas = p?.chamadas ?? Math.max(dia.chamadas, Number(dados?.foraDaFila?.JA_CHAMADO_HOJE) || 0);
  const porMostrar = Math.max(0, (dados?.total || 0) - (dados?.mostrados || 0));
  const meta = p?.meta ?? Math.max(1, Math.min(META_DIARIA, feitas + fila.length + porMostrar + (ehHoje ? porGuardar.length : 0)));
  // 16/12: as avaliações no Google — as do backend (toda a equipa) + as deste aparelho desde a última leitura; sem backend, as deste aparelho
  const contadores = {
    atendidas: p?.atendidas ?? dia.atendidas,
    vendasHoje: p?.vendasHoje ?? dia.vendas,
    vendasSemana: p?.vendasSemana ?? semana,
    googlePedidas: typeof p?.googlePedidas === "number" ? p.googlePedidas + deltaGoogle.pedidas : Number(dia.googlePedidas) || 0,
    googleFeitas: typeof p?.googleFeitas === "number" ? p.googleFeitas + deltaGoogle.feitas : Number(dia.googleFeitas) || 0,
  };
  const contouGoogle = (ref: string, g: EstadoGoogle, tipo: "pedida" | "feita" | null) => {
    setGoogleAqui((x) => ({ ...x, [ref]: g }));
    if (!tipo) return;
    setDia(contarGoogle(tipo, hoje));
    setDeltaGoogle((d) => (tipo === "pedida" ? { ...d, pedidas: d.pedidas + 1 } : { ...d, feitas: d.feitas + 1 }));
  };

  // ── 22/12: guardar por trás ──
  // O toque passa logo ao cliente seguinte; a faixa em baixo diz «A guardar…» e só diz «Guardado» com a resposta do servidor.
  const agora = useRef({ feitas, meta, ehHoje, hoje, chamadas: p?.chamadas, diaSel });
  const lista = useRef<PorGuardar[]>([]);
  const carregarRef = useRef(carregar);
  useEffect(() => {
    agora.current = { feitas, meta, ehHoje, hoje, chamadas: p?.chamadas, diaSel };
    carregarRef.current = carregar;
  });
  const mudarLista = useCallback(
    (f: (l: PorGuardar[]) => PorGuardar[]) => {
      lista.current = f(lista.current);
      gravarPorGuardar(sessao.nome, lista.current);
      setPorGuardar(lista.current);
    },
    [sessao.nome],
  );

  const gravado = useCallback(
    (x: PorGuardar, r: RespostaRegistar) => {
      const c = x.cartao, a = agora.current;
      let festa = false, novo: Dia | null = null;
      if (!r.ensaio) {
        novo = contarChamada(c.ref, x.resultado, a.hoje);
        setDia(novo);
        setSemana(vendasSemana(a.hoje));
        // 06/12 (2): passa logo para as «Feitas», com a hora e o resultado
        setFeitasLocais((f) => [
          ...f.filter((y) => y.ref !== c.ref),
          { ...c, ultimaChamada: agoraLisboa(), resultadoChamada: x.resultado, chamadaPor: primeiroNome(sessao.nome), etiqueta: r.etiqueta || c.etiqueta },
        ]);
        const depois = a.chamadas !== undefined ? a.chamadas + 1 : Math.max(novo.chamadas, a.feitas + 1);
        festa = a.ehHoje && a.feitas < a.meta && depois >= a.meta;
      } else if (a.ehHoje) {
        setSaltados((s) => [...s.filter((y) => y !== c.ref), c.ref]); // ensaio: nada gravado, vai para o fim
      }
      mudarLista((l) => l.filter((y) => y.chave !== x.chave));
      setGuardadas((g) => [
        ...g.slice(-1),
        {
          chave: x.chave,
          nome: primeiroNome(c.nome),
          resultado: x.resultado,
          ensaio: !!r.ensaio,
          meta: festa,
          link: r.link ? (r.link.ok ? "O link do Google vai pelo WhatsApp." : "O link do Google não saiu.") : "",
          avisos: r.avisos || [],
        },
      ]);
      void carregarRef.current(true);
    },
    [mudarLista, sessao.nome],
  );

  const correr = useCallback(
    async (x: PorGuardar) => {
      const muda = (o: Partial<PorGuardar>) => mudarLista((l) => l.map((y) => (y.chave === x.chave ? { ...y, ...o } : y)));
      try {
        const r = await guardarChamada(x, {
          pedir: pedirDireto,
          motivo: (e) => (e instanceof CrmErro ? e.motivo : "erro"),
          muda,
        });
        gravado(x, r);
      } catch (e) {
        // a sessão acabou: fica na lista e segue sozinha quando ela voltar a entrar
        // recusa certa (não gravou nada): a próxima tentativa sai logo, sem esperar para confirmar
        const certa = e instanceof CrmErro && !ficouEmDuvida(e.motivo);
        if (!ehSessaoRecusada(e)) muda({ estado: "erro", erro: e instanceof CrmErro ? e.message : "Erro no sistema.", ...(certa ? { saiuEm: 0 } : {}) });
      } finally {
        esquecer(x.cartao.ref);
      }
    },
    [mudarLista, gravado, pedirDireto, esquecer],
  );

  const gravar = (c: Cartao, resultado: string, corpo: Record<string, unknown>) => {
    const chave = novaChave();
    esquecerReserva(c.ref); // registar a chamada larga a reserva no servidor
    const x: PorGuardar = { chave, quem: sessao.nome, cartao: c, resultado, corpo: { ...corpo, chave }, em: agoraLisboa(), estado: "a-guardar", saiuEm: 0 };
    mudarLista((l) => [...l.filter((y) => !(y.cartao.ref === c.ref && y.estado === "erro")), x]);
    setAbertos((l) => l.filter((y) => y.cartao.ref !== c.ref)); // guardou-se: o próximo cartão deste cliente começa limpo
    setEscolhido(null);
    setAncora(null);
    setRascunho(null);
    noCartao.current = null;
    // 22/12: volta à lista, no sítio onde estava, com o seguinte marcado
    setVista("lista");
    rolarPara.current = posLista.current[diaSel || ""] ?? 0;
    void correr(x);
  };

  /** O servidor recusou: volta a abrir o cliente com o que ela tinha escrito. */
  const voltarAoCliente = (x: PorGuardar) => {
    mudarLista((l) => l.filter((y) => y.chave !== x.chave));
    guardarPos();
    setAbertos((l) => [...l.filter((y) => y.cartao.ref !== x.cartao.ref), { cartao: x.cartao, chave: x.chave, corpo: x.corpo }]);
    setRascunho(x);
    setAncora(x.cartao);
    setNovoAberto(false);
    setAba("por-ligar");
    setVista("proxima");
    window.scrollTo({ top: 0 });
  };

  // As que ficaram a meio (a página foi recarregada ou a sessão acabou): confirma no servidor e segue
  const retomado = useRef(false);
  useEffect(() => {
    if (retomado.current) return;
    retomado.current = true;
    const l = lerPorGuardar(sessao.nome);
    if (!l.length) return;
    mudarLista(() => l);
    l.filter((x) => x.estado !== "erro").forEach((x) => void correr(x));
  }, [sessao.nome, mudarLista, correr]);

  // Fechar a página com chamadas por guardar: o navegador pergunta
  useEffect(() => {
    if (!porGuardar.length) return;
    const avisar = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", avisar);
    return () => window.removeEventListener("beforeunload", avisar);
  }, [porGuardar.length]);

  // «Guardado» passa sozinho
  useEffect(() => {
    if (!guardadas.length) return;
    const t = setTimeout(() => setGuardadas((g) => g.slice(1)), guardadas[0].meta || guardadas[0].resultado === "COMPROU" ? 4000 : 2500);
    return () => clearTimeout(t);
  }, [guardadas]);

  // 15/12: o cliente cujo «Fazer orçamento» foi tocado na lista (o cartão abre com o orçamento aberto)
  const [orcamentoDe, setOrcamentoDe] = useState({ ref: "", n: 0 });
  const abrirLista = () => {
    setVista("lista");
    // só o abriu, sem mexer: se entretanto saiu da fila, não fica na lista
    setAncora((a) => (a && abertos.some((x) => x.cartao.ref === a.ref) ? a : null));
    rolarPara.current = posLista.current[diaSel || ""] ?? 0;
  };
  const abrirCartao = (ref: string) => {
    guardarPos();
    setOrcamentoDe((o) => ({ ref: "", n: o.n }));
    setAncora(naLista.find((c) => c.ref === ref) ?? null); // uma atualização da lista nunca lhe troca o cliente que abriu
    setRascunho(null);
    setEscolhido(ref);
    setVista("proxima");
    rolarPara.current = 0;
  };

  // 22/12: o «Voltar» — um só caminho para o botão da barra, o do navegador e o do telemóvel: fecha o que estiver aberto por cima; do
  // «Novo cliente» e das «Feitas» volta ao que estava por baixo; do cartão, à lista; da lista de outro dia, a hoje. A lista de hoje é o início: não há para onde voltar.
  const emFeitas = ehHoje && aba === "feitas";
  const camada = camadas[camadas.length - 1];
  const voltar = () => {
    if (camada) camada.fechar();
    else if (novoAberto) fecharNovo(false);
    else if (emFeitas) {
      setAba("por-ligar");
      rolarPara.current = posLista.current[""] ?? 0;
    } else if (vista === "proxima") abrirLista();
    else if (diaSel) escolherDia(null);
  };
  const textoVoltar = camada ? camada.texto : novoAberto || emFeitas ? "Voltar" : vista === "proxima" ? "Voltar às viagens" : diaSel ? "Voltar a hoje" : "";
  const voltarRef = useRef(voltar);
  useEffect(() => {
    voltarRef.current = voltar;
  });
  // O voltar do navegador: há uma entrada «guarda» por cima da página; ao sair dela faz-se o «Voltar» e avança-se outra vez para a guarda.
  // Assim nunca se sai do CRM. A guarda entra com um toque (o Chrome salta as entradas criadas sem a pessoa tocar na página).
  useEffect(() => {
    const antes = window.history.scrollRestoration;
    window.history.scrollRestoration = "manual";
    const porGuarda = () => {
      if (!window.history.state?.crmGuarda) window.history.pushState({ crmGuarda: 1 }, "");
    };
    if (navigator.userActivation?.isActive) porGuarda();
    const aoVoltar = (e: PopStateEvent) => {
      if (e.state?.crmGuarda) return;
      window.history.forward();
      voltarRef.current();
    };
    window.addEventListener("click", porGuarda, true);
    window.addEventListener("popstate", aoVoltar);
    return () => {
      window.removeEventListener("click", porGuarda, true);
      window.removeEventListener("popstate", aoVoltar);
      window.history.scrollRestoration = antes;
    };
  }, []);

  const atual = fila[0];
  const ecraAgora = [vista, diaSel || "", aba, novoAberto ? "novo" : "", vista === "proxima" ? atual?.ref || "" : ""].join("|");
  if (ecra !== ecraAgora) setEcra(ecraAgora);
  // «a seguir»: o primeiro da lista que ainda está por ligar (o que ela abriu e já saiu da fila não conta)
  const seguinte = naLista.find((c) => (vista === "lista" || c.ref !== atual?.ref) && !!dados?.clientes.some((x) => x.ref === c.ref));
  const depois = vista === "lista" ? naLista[naLista.findIndex((c) => c.ref === seguinte?.ref) + 1] : undefined;
  useEffect(() => {
    noCartao.current = vista === "proxima" && atual ? atual.ref : null;
  });
  const saiuDaLista = !!ancora && !rascunho && atual?.ref === ancora.ref && !!dados && !deMemoria && !dados.clientes.some((c) => c.ref === ancora.ref);

  // 22/12: preparar — os serviços da venda ao abrir o ecrã (ao mesmo tempo que a fila) e, depois, o histórico e os serviços do cliente
  // aberto e do seguinte (na lista de hoje: dos dois primeiros). Só leituras.
  useEffect(() => {
    lembrarServicos(null);
    pedir<RespostaServicos>({ action: "crmVendaServicos" }).then(lembrarServicos, () => {});
  }, [pedir]);
  useEffect(() => {
    const quem = (vista === "proxima" ? [atual, seguinte] : ehHoje ? [seguinte, depois] : []).filter((c): c is Cartao => !!c);
    if (!quem.length) return;
    let vivo = true;
    const doCliente = (c: Cartao) => [
      { action: "crmVendaServicos", ref: c.ref, telefone: telefoneComIndicativo(c.telefone) },
      { action: "crmCliente", ref: c.ref },
    ];
    const t = setTimeout(() => void preparar(quem.map(doCliente), () => vivo), 300);
    return () => {
      vivo = false;
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vista, ehHoje, atual?.ref, seguinte?.ref, depois?.ref, preparar]);
  const haMais = dados?.seguinte !== null && dados?.seguinte !== undefined;

  // Hoje: estão a acabar os desta página mas o backend tem mais → vai buscá-los antes de fazerem falta (22/12: com 5 ou menos)
  useEffect(() => {
    if (ehHoje && dados && !deMemoria && !erro && fila.length <= 5 && haMais && !aMais) verMais();
  }, [ehHoje, dados, deMemoria, erro, fila.length, haMais, aMais, verMais]);
  const nomeAssistente = primeiroNome(sessao.nome) || "assistente";
  const tocar = (c: Cartao) => {
    setAncora((a) => (a?.ref === c.ref ? a : c));
    setAbertos((l) => (l.some((x) => x.cartao.ref === c.ref) ? l : [...l.slice(1 - ABERTOS_MAX), { cartao: c, chave: "" }]));
  };
  // o cartão à frente e, escondidos, os outros em que ela já mexeu (com tudo o que lá escreveu)
  const montados: Aberto[] = atual && !abertos.some((x) => x.cartao.ref === atual.ref) ? [...abertos, { cartao: atual, chave: "" }] : abertos;
  const semNinguem = haMais ? (
            <div className={`${CARTAO} flex h-48 items-center justify-center text-sm text-[var(--fraco)]`} aria-label="A carregar">
              <span className="mr-2 size-4 animate-spin rounded-full border-2 border-[var(--linha)] border-t-[var(--ouro)]" />
              A carregar os clientes seguintes…
            </div>
          ) : (
            <div data-testid="fila-vazia" className={`${CARTAO} flex flex-col items-center gap-2 p-8 text-center`}>
              <p className="text-lg font-semibold">Não há mais ninguém para ligar hoje</p>
              <p className="text-sm text-[var(--fraco)]">
                Bom trabalho. Cada cliente entra 1h30 depois da viagem (das 10:00 às 20:30).
                {dados?.porEntrar ? ` Ainda faltam entrar ${dados?.porEntrar}.` : " Se entrar alguém novo, aparece aqui."}
              </p>
              <button type="button" data-testid="procurar" onClick={() => carregar(false, true)} disabled={aCarregar || aMais} className={`${BOTAO_LINHA} mt-3`}>
                {aCarregar || aMais ? "A procurar…" : "Procurar outra vez"}
              </button>
            </div>
          );
  const cartaoAVista = !!dados && !!atual && vista === "proxima" && !emFeitas && !novoAberto;

  return (
    <GanhosProvider pedir={pedirDireto}>
    <LigarProvider value={ligacoes}>
    <div className="flex flex-col gap-3">
      <header className="flex items-center justify-between gap-3">
        <Logo />
        <div className="flex min-w-0 items-center gap-3">
          <p data-testid="saudacao" className="truncate text-[15px] font-semibold">
            {saudacao()}, {nomeAssistente}
          </p>
          <button type="button" data-testid="sair"
            onClick={() => {
              if (!porGuardar.length || window.confirm("Ainda há chamadas por guardar. Se sair, guardam-se quando voltar a entrar nesta página. Quer sair?")) onSair();
            }} className={BOTAO_PEQUENO}>
            Sair
          </button>
        </div>
      </header>

      <BarraDia hoje={hoje} dia={diaVisto} ehHoje={ehHoje} onEscolher={escolherDia} desde={limite?.desde} textoVoltar={textoVoltar} onVoltar={voltar} faixa={cartaoAVista || novoAberto ? <FaixaMeta /> : null} />

      {avisoDia && (
        <p data-testid="aviso-dia" role="status" className="rounded-lg border-l-2 border-[var(--ouro)] bg-[var(--ouro-suave)] px-4 py-2.5 text-[15px]">
          {avisoDia}
        </p>
      )}

      {/* 22/12: a meta do dia — não espera pela fila nem a faz esperar; num cliente aberto fica a faixa pequena, no topo */}
      {/* 23/12: no telemóvel é um só quadro baixo; no computador (sm:contents) os três cartões ficam como estavam */}
      <div data-testid="resumo" className={cartaoAVista ? "hidden" : "flex flex-col gap-1.5 rounded-xl border border-[var(--linha)] bg-[var(--cartao)] pb-1.5 max-sm:has-[[data-batida]]:border-[var(--ouro)]/60 sm:contents"}>
      <Activity mode={novoAberto || cartaoAVista ? "hidden" : "visible"}>
        <MetaDoDia mais={resumoAberto} />
      </Activity>

      {/* Frente A: a equipa a trabalhar (ligada/desligada) — o mesmo botão do painel admin */}
      <div className={cartaoAVista ? "hidden" : `flex gap-3 max-sm:gap-x-2 max-sm:px-2 max-sm:first:pt-2 sm:grid ${novoAberto ? "max-sm:pt-2" : ""} ${resumoAberto ? "max-sm:flex-col" : "max-sm:flex-wrap max-sm:items-center"} ${ehHoje ? "sm:grid-cols-2" : ""}`}>
        <EquipaBotao cracha={sessao.cracha} tema="escuro" compacto curto={!resumoAberto} />
        {ehHoje && !cartaoAVista && <Progresso feitas={feitas} meta={meta} {...contadores} pronto={!!dados} mais={resumoAberto} />}
        <button type="button" data-testid="resumo-mais" aria-expanded={resumoAberto} onClick={() => setResumoAberto((a) => !a)} className={`${BOTAO_PEQUENO} h-10 shrink-0 text-[13px] max-sm:gap-0.5 max-sm:px-2 sm:hidden ${resumoAberto ? "" : "ml-auto"}`}>
          <span className={resumoAberto ? "" : "max-[359px]:sr-only"}>{resumoAberto ? "Menos" : "Mais"}</span>
          <ChevronDown aria-hidden className={`size-4 ${resumoAberto ? "rotate-180" : ""}`} />
        </button>
      </div>
      </div>

      {/* 07/12: «+ Novo cliente» — nome, telefone com indicativo, língua, e logo a venda */}
      {novoN > 0 && (
        <Activity mode={novoAberto ? "visible" : "hidden"}>
          <NovoCliente
            key={novoN}
            pedir={pedir}
            onFechar={fecharNovo}
            onOutro={() => {
              setNovoN((n) => n + 1);
              rolarPara.current = 0;
            }}
          />
        </Activity>
      )}
      {!novoAberto && (
        <>
      {ehHoje && dados && !cartaoAVista && (
        <div className="flex items-center gap-2">
        <div role="tablist" aria-label="Chamadas de hoje" data-testid="abas" className="grid min-w-0 flex-1 grid-cols-2 gap-1 rounded-xl border border-[var(--linha)] bg-[var(--cartao)] p-1">
          {(
            [
              { id: "por-ligar", t: "Por ligar", n: fila.length + porMostrar },
              { id: "feitas", t: "Feitas", n: feitasHoje.length },
            ] as const
          ).map((a) => (
            <button
              key={a.id}
              type="button"
              role="tab"
              data-testid={`aba-${a.id}`}
              aria-selected={aba === a.id}
              onClick={() => {
                if (aba === a.id) return;
                guardarPos();
                setAba(a.id);
                rolarPara.current = a.id === "por-ligar" && vista === "lista" ? (posLista.current[""] ?? 0) : 0;
              }}
              className={`h-9 cursor-pointer rounded-lg text-sm font-semibold whitespace-nowrap sm:text-[15px] ${aba === a.id ? "bg-[var(--ouro)] text-[#0a0a0a]" : "text-[var(--fraco)] hover:text-[var(--texto)]"}`}
            >
              {a.t} <span className="crm-mono text-sm opacity-80">({a.n})</span>
            </button>
          ))}
        </div>
        <button type="button" data-testid="novo-cliente-abrir" onClick={abrirNovo} className={`${BOTAO_PEQUENO} h-11 shrink-0 text-[var(--ouro)]`}>
          + Novo cliente
        </button>
        </div>
      )}

      {ehHoje && dados && aba === "feitas" && <Feitas feitas={feitasHoje} hoje={hoje} />}

      {erro && (
        <div role="alert" data-testid="erro-fila" className={`${CARTAO} flex flex-col items-start gap-3 border-[#C06060]/30 p-4 text-sm text-[var(--erro)]`}>
          {erro}
          <button type="button" onClick={() => carregar()} className={BOTAO_LINHA}>
            Tentar outra vez
          </button>
        </div>
      )}

      {dados && deMemoria !== null && (
        <p data-testid="lista-de-memoria" role="status" className="flex items-center gap-2 px-1 text-sm text-[var(--fraco)]">
          {!erro && <span aria-hidden className="size-3.5 animate-spin rounded-full border-2 border-[var(--linha)] border-t-[var(--ouro)]" />}
          Lista das {agoraLisboa(new Date(deMemoria)).slice(11)}
          {erro ? " (por atualizar)" : " · a atualizar…"}
        </p>
      )}

      {!dados && aCarregar && !erro && (
        <div className={`${CARTAO} flex h-48 items-center justify-center text-sm text-[var(--fraco)]`} aria-label="A carregar">
          <span className="mr-2 size-4 animate-spin rounded-full border-2 border-[var(--linha)] border-t-[var(--ouro)]" />
          A carregar {ehHoje ? "a fila de hoje" : `as viagens de ${nomeDia(diaVisto, hoje).toLowerCase()}`}…
        </div>
      )}

      {limite && dados && ehHoje && vista === "lista" && aba === "por-ligar" && (
        <p data-testid="frase-limite" className="px-1 text-sm text-[var(--fraco)]">
          {fraseLimite(limite)}
        </p>
      )}

      {dados && vista === "lista" && !(ehHoje && aba === "feitas") && (
        <Lista
          fila={naLista}
          googleAqui={googleAqui}
          aSeguir={seguinte?.ref}
          hoje={hoje}
          ehHoje={ehHoje}
          titulo={
            (ehHoje ? "Por ligar" : `Viagens concluídas · ${nomeDia(diaVisto, hoje)}`) + ` (${fila.length}${haMais ? ` de ${dados.total}` : ""})`
          }
          foraDaFila={dados.foraDaFila}
          haMais={haMais}
          aMais={aMais}
          onVerMais={verMais}
          textoMais={limite ? "Ver mais" : "Ver mais 50"}
          onEscolher={abrirCartao}
          onNovo={ehHoje ? undefined : abrirNovo}
          vazia={ehHoje ? semNinguem : undefined}
          onOrcamento={(ref) => {
            abrirCartao(ref);
            setOrcamentoDe((o) => ({ ref, n: o.n + 1 }));
          }}
        />
      )}

        </>
      )}

      {montados.map((x) => {
        const c = x.cartao.ref === atual?.ref ? atual : x.cartao;
        return (
          <Activity key={x.cartao.ref + x.chave} mode={cartaoAVista && x.cartao.ref === atual?.ref ? "visible" : "hidden"}>
            <ProximaChamada
              cliente={c}
              hoje={hoje}
              ehHoje={ehHoje}
              consultora={nomeAssistente}
              pedir={pedir}
              onGravar={(res, corpo) => gravar(c, res, corpo)}
              onTocar={() => tocar(c)}
              rascunho={x.corpo}
              aviso={saiuDaLista ? "Este cliente saiu da lista entretanto: talvez outra pessoa já lhe tenha ligado." : ""}
              abrirOrcamento={orcamentoDe.ref === c.ref ? orcamentoDe.n : 0}
              abrirCamada={abrirCamada}
              onGoogle={(g, tipo) => contouGoogle(c.ref, g, tipo)}
            />
          </Activity>
        );
      })}

      {cartaoAVista && (
        <>
          {ehHoje && (
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-1 text-sm">
              <button type="button" data-testid="ver-lista" onClick={abrirLista} className="h-9 cursor-pointer font-semibold text-[var(--ouro)] hover:underline">
                Ver a lista toda ({fila.length}
                {haMais ? ` de ${dados.total}` : ""})
              </button>
              <button type="button" data-testid="novo-cliente-abrir-principal" onClick={abrirNovo} className="h-9 cursor-pointer font-semibold text-[var(--ouro)] hover:underline">
                + Novo cliente
              </button>
              {fila.length > 1 && atual && (
                <button
                  type="button"
                  data-testid="saltar"
                  onClick={() => {
                    setEscolhido(null);
                    setAncora(null);
                    setSaltados((s) => [...s.filter((x) => x !== atual.ref), atual.ref]);
                    setVista("lista");
                    rolarPara.current = posLista.current[""] ?? 0;
                  }}
                  className="h-9 cursor-pointer text-[var(--fraco)] hover:text-[var(--texto)]"
                >
                  Ligar a este mais tarde
                </button>
              )}
            </div>
          )}
        </>
      )}

      <FaixaGuardar
        porGuardar={porGuardar}
        guardadas={guardadas}
        onTentar={(x) => void correr(x)}
        onVoltar={voltarAoCliente}
        onFechar={(chave) => setGuardadas((g) => g.filter((x) => x.chave !== chave))}
      />
    </div>
    </LigarProvider>
    </GanhosProvider>
  );
}

// ── O dia escolhido (sempre visível no topo) ─────────────────────

function BarraDia({ hoje, dia, ehHoje, onEscolher, desde = "", textoVoltar, onVoltar, faixa }: { hoje: string; dia: string; ehHoje: boolean; onEscolher: (d: string | null) => void; /** 26/12: o primeiro dia que o vendedor pode ver */ desde?: string; textoVoltar: string; onVoltar: () => void; faixa?: React.ReactNode }) {
  const calendario = useRef<HTMLInputElement>(null);
  const atalhos = [
    { id: "dia-hoje", t: "Hoje", d: hoje },
    { id: "dia-ontem", t: "Ontem", d: diaMais(hoje, -1) },
    { id: "dia-anteontem", t: "Anteontem", d: diaMais(hoje, -2) },
  ];
  const doCalendario = !atalhos.some((a) => a.d === dia);
  const abrirCalendario = () => {
    const el = calendario.current;
    if (!el) return;
    try {
      el.showPicker();
    } catch {
      el.focus();
      el.click();
    }
  };
  return (
    <section
      data-testid="barra-dia"
      aria-label="O dia da lista"
      className="crm-barra-dia -mx-4 border-b border-[var(--linha)] bg-[var(--fundo)]/95 px-4 pb-2.5 backdrop-blur"
    >
      {/* 22/12: o «Voltar», sempre aqui (a barra fica presa ao topo); na lista de hoje não há */}
      {textoVoltar && <div className="mb-2 flex items-center justify-between gap-3">
        <button type="button" data-testid="voltar" aria-label={textoVoltar} onClick={onVoltar} className={`${BOTAO_LINHA} h-10 shrink-0 border-[var(--ouro)]/60 pr-4 pl-2.5 text-[var(--ouro)]`}>
          <ChevronLeft aria-hidden className="size-5" /> {/* 24/12: num telemóvel estreito só «Voltar», para a faixa da meta caber ao lado */}
          {faixa ? <span>Voltar<span className="max-[379px]:hidden">{textoVoltar.replace(/^Voltar/, "")}</span></span> : textoVoltar}
        </button>
        {faixa}
      </div>}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
      <div className="flex flex-1 items-center justify-between gap-2">
        <button type="button" aria-label="Dia anterior" data-testid="dia-anterior" disabled={dia <= desde} onClick={() => onEscolher(diaMais(dia, -1))} className={`${BOTAO_PEQUENO} w-9 px-0 disabled:cursor-not-allowed disabled:opacity-30`}>
          <ChevronLeft aria-hidden className="size-4" />
        </button>
        <div className="min-w-0 text-center" aria-live="polite">
          <p className={ROTULO}>{ehHoje ? "Hoje · a fila de chamadas" : "Viagens concluídas"}</p>
          <p data-testid="dia-atual" className="truncate text-base font-semibold first-letter:uppercase">
            {diaPorExtenso(dia, hoje)}
          </p>
        </div>
        <button
          type="button"
          aria-label="Dia seguinte"
          data-testid="dia-seguinte"
          disabled={ehHoje}
          onClick={() => onEscolher(diaMais(dia, 1))}
          className={`${BOTAO_PEQUENO} w-9 px-0 disabled:cursor-not-allowed disabled:opacity-30`}
        >
          <ChevronRight aria-hidden className="size-4" />
        </button>
      </div>
      <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-[repeat(4,auto)] sm:[&_button]:px-2.5" role="group" aria-label="Escolher o dia">
        {atalhos.map((a) => (
          <button
            key={a.id}
            type="button"
            data-testid={a.id}
            aria-pressed={dia === a.d}
            disabled={a.d < desde}
            onClick={() => onEscolher(a.id === "dia-hoje" ? null : a.d)}
            className={`h-9 cursor-pointer truncate rounded-lg border px-1 text-[13px] font-medium transition disabled:cursor-not-allowed disabled:opacity-30 ${ESCOLHA(dia === a.d)}`}
          >
            {a.t}
          </button>
        ))}
        <span className="relative">
          <button
            type="button"
            data-testid="dia-calendario"
            aria-pressed={doCalendario}
            onClick={abrirCalendario}
            className={`flex h-9 w-full cursor-pointer items-center justify-center gap-1 rounded-lg border px-1 text-[13px] font-medium transition ${ESCOLHA(doCalendario)}`}
          >
            <CalendarDays aria-hidden className="size-4" />
            {doCalendario ? nomeDia(dia, hoje) : "Outro"}
          </button>
          <input
            ref={calendario}
            type="date"
            data-testid="dia-escolher"
            aria-label="Escolher outro dia no calendário"
            min={desde || undefined}
            max={hoje}
            value={dia}
            onChange={(e) => e.target.value && onEscolher(e.target.value)}
            className="pointer-events-none absolute inset-0 h-full w-full opacity-0"
            tabIndex={-1}
          />
        </span>
      </div>
      </div>
    </section>
  );
}

// ── O progresso do dia (só hoje) ─────────────────────────────────

function Progresso({
  feitas,
  meta,
  atendidas,
  vendasHoje,
  vendasSemana,
  googlePedidas,
  googleFeitas,
  pronto,
  mais,
}: {
  feitas: number;
  meta: number;
  atendidas: number;
  vendasHoje: number;
  vendasSemana: number;
  googlePedidas: number;
  googleFeitas: number;
  pronto: boolean;
  /** no telemóvel: mostrar também o incentivo e os contadores */
  mais: boolean;
}) {
  const cumprida = pronto && feitas >= meta;
  const pct = pronto ? Math.min(100, Math.round((feitas / Math.max(1, meta)) * 100)) : 0;
  return (
    <section data-testid="progresso" aria-label="O meu dia" className={`${CARTAO} px-3 py-2.5 max-sm:border-0 max-sm:bg-transparent max-sm:p-0 ${mais ? "" : "max-sm:min-w-16 max-sm:flex-1 max-sm:basis-0"} ${cumprida ? "border-[var(--ouro)]/50" : ""}`}>
      <div className="flex items-baseline justify-between gap-3">
        <p data-testid="contagem" className={`shrink-0 text-base leading-tight font-bold whitespace-nowrap ${mais ? "" : "max-sm:shrink max-sm:text-sm max-sm:whitespace-normal"}`}>
          {pronto ? feitas : "–"}
          <span className={`text-sm font-medium text-[var(--fraco)] ${mais ? "" : "max-sm:text-xs"}`}> de {pronto ? meta : "–"} chamadas</span>
        </p>
        <p data-testid="incentivo" className={`text-right text-xs leading-tight text-balance ${mais ? "" : "max-sm:hidden"} ${cumprida ? "font-semibold text-[var(--ouro)]" : "text-[var(--fraco)]"}`}>
          {pronto ? incentivo(feitas, meta) : "A preparar o dia…"}
        </p>
      </div>
      <div
        className="crm-estrada mt-1.5"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={meta}
        aria-valuenow={Math.min(feitas, meta)}
        aria-label={`${feitas} de ${meta} chamadas`}
      >
        <div className="crm-estrada-feito" style={{ width: `${pct}%` }} />
      </div>
      {/* 16/12: com as avaliações no Google pedidas no cartão e as feitas */}
      <dl className={`mt-1.5 flex flex-wrap gap-x-3 ${mais ? "" : "max-sm:hidden"}`}>
        <Contador id="cont-atendidas" n={atendidas} t="atendidas" />
        <Contador id="cont-vendas-hoje" n={vendasHoje} t="vendas hoje" />
        <Contador id="cont-vendas-semana" n={vendasSemana} t="na semana" />
        <Contador id="cont-google-pedidas" n={googlePedidas} t="avaliações pedidas" />
        <Contador id="cont-google-feitas" n={googleFeitas} t="avaliações feitas" />
      </dl>
    </section>
  );
}

function Contador({ id, n, t }: { id: string; n: number; t: string }) {
  return (
    <div className="flex flex-row-reverse items-baseline gap-1">
      <dt className="text-xs text-[var(--fraco)]">{t}</dt>
      <dd data-testid={id} className="text-sm font-bold">
        {n}
      </dd>
    </div>
  );
}

// ── As peças do cliente (lista e cartão) ─────────────────────────

function Temperatura({ etiqueta }: { etiqueta: string }) {
  const e = etiquetaUI(etiqueta);
  return (
    <span data-testid="temperatura" className={`crm-mono inline-flex h-6 shrink-0 items-center rounded-md border px-2 text-[11px] font-semibold tracking-wide ${e.classe}`}>
      {e.texto}
    </span>
  );
}

function Estrelas({ n, pequenas = false }: { n: number; pequenas?: boolean }) {
  return (
    <span data-testid="estrelas" role="img" aria-label={`${n} de 5 estrelas`} className={`${pequenas ? "text-sm" : "text-xl"} leading-none tracking-wider text-[var(--ouro)]`}>
      {"★".repeat(n)}
      <span className="text-[#3a3a3a]">{"★".repeat(Math.max(0, 5 - n))}</span>
    </span>
  );
}

/** 06/12 (2): a viagem bem visível — «Chegou hoje 14:20» / «Partiu ontem 21:10». */
function QuandoViagem({ c, hoje, grande = false }: { c: Cartao; hoje: string; grande?: boolean }) {
  const t = quandoViagem(c, hoje);
  if (!t) return null;
  const Icone = c.tipoViagem === "CHEGADA" ? PlaneLanding : c.tipoViagem === "PARTIDA" ? PlaneTakeoff : MapPin;
  return (
    <p data-testid="quando-viagem" className={`flex items-center gap-1.5 font-semibold text-[var(--texto)] ${grande ? "text-lg" : "text-[15px]"}`}>
      <Icone aria-hidden className={`${grande ? "size-5" : "size-4"} shrink-0 text-[var(--ouro)]`} />
      {t}
    </p>
  );
}

/** 06/12 (2): a volta ao aeroporto já reservada. 15/12: tudo o que o cliente já tem marcado («Já tem a volta: 18/12 às 10:00»),
 *  para a assistente não oferecer o que ele já comprou. */
function VoltaReservada({ c }: { c: Cartao }) {
  const avisos = avisosJaTem(c);
  if (!avisos.length) return null;
  return (
    <div data-testid="volta-reservada" className="flex flex-col gap-1">
      {avisos.map((t, i) => (
        <p key={i} data-testid="ja-tem" className="inline-flex w-fit items-center gap-1.5 rounded-md border border-emerald-400/40 bg-emerald-500/10 px-2 py-1 text-sm font-medium text-emerald-300">
          <Plane aria-hidden className="size-4 shrink-0" />
          {t}
        </p>
      ))}
    </div>
  );
}

/** 15/12: «Fazer orçamento» — abre o «Fechar a venda» (Rápido) deste cliente, sem marcar resultado e sem largar a chamada. */
function BotaoOrcamento({ onClick, grande = false, linha = false, aberto = false }: { onClick: () => void; grande?: boolean; linha?: boolean; aberto?: boolean }) {
  return (
    <button
      type="button"
      data-testid="fazer-orcamento"
      aria-expanded={aberto}
      onClick={onClick}
      className={`${linha ? BOTAO_NA_LINHA : BOTAO} border-[var(--ouro)] bg-[var(--ouro-suave)] font-bold text-[var(--ouro)] ${linha ? "border" : "border-2"} ${grande ? "h-12 w-full text-base" : linha ? "" : "h-10 shrink-0 px-4"}`}
    >
      <FileText aria-hidden className="size-4" strokeWidth={2.5} />
      {aberto ? "Fechar o orçamento" : "Fazer orçamento"}
    </button>
  );
}

/** As linhas de factos: a viagem (bem visível), as estrelas + novo, o motivo (nota < 5) e a volta já reservada. */
function Factos({ c, hoje, grande = false }: { c: Cartao; hoje: string; grande?: boolean }) {
  const nota = typeof c.nota === "number" && c.nota > 0 ? c.nota : null;
  return (
    <div className="flex flex-col gap-2 text-sm">
      <QuandoViagem c={c} hoje={hoje} grande={grande} />
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {nota ? <Estrelas n={nota} /> : <span className="text-[var(--dim)]">Sem avaliação</span>}
        {c.novo && <ClienteNovo />}
      </div>
      {nota && nota < 5 && (
        <p data-testid="motivo-cliente" className="rounded-lg border-l-2 border-orange-400/70 bg-orange-500/10 px-3 py-2 text-[15px] text-[var(--texto)]">
          <span className="font-semibold text-orange-300">Motivo: </span>
          {c.motivo ? `«${c.motivo}»` : <span className="text-[var(--fraco)]">não ficou registado</span>}
        </p>
      )}
      <VoltaReservada c={c} />
      <SeloGoogle g={c.google} />
    </div>
  );
}

/** 22/12: os mesmos factos numa linha da lista (o motivo cortado; inteiro no cartão). */
function FactosLinha({ c, hoje }: { c: Cartao; hoje: string }) {
  const nota = typeof c.nota === "number" && c.nota > 0 ? c.nota : null;
  return (
    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm [&_p]:text-[13px] [&_p]:leading-5 [&_[data-testid=google-estado]]:px-1.5 [&_[data-testid=google-estado]]:py-0 [&_[data-testid=ja-tem]]:px-1.5 [&_[data-testid=ja-tem]]:py-0">
      <QuandoViagem c={c} hoje={hoje} />
      {nota ? <Estrelas n={nota} pequenas /> : <span className="text-[13px] text-[var(--fraco)]">Sem avaliação</span>}
      {c.novo && <ClienteNovo />}
      <VoltaReservada c={c} />
      <SeloGoogle g={c.google} />
      {nota && nota < 5 && c.motivo && (
        <p data-testid="motivo-cliente" className="w-full truncate text-[var(--fraco)]">
          <span className="font-semibold text-orange-300">Motivo: </span>«{c.motivo}»
        </p>
      )}
    </div>
  );
}

function ClienteNovo() {
  return (
    <span data-testid="cliente-novo" className="inline-flex h-5 items-center rounded-md bg-[var(--ouro-suave)] px-1.5 text-[11px] font-semibold text-[var(--ouro)]">
      Cliente novo
    </span>
  );
}

/** A bandeira (do país do telefone) e a língua. */
function PaisLingua({ c }: { c: Cartao }) {
  const { bandeira, pais } = bandeiraDoCartao(c);
  return (
    <span data-testid="pais-lingua" className="inline-flex items-center gap-1.5">
      <span aria-hidden>{bandeira}</span>
      {pais ? `${pais} · ` : ""}Fala {(NOMES_LINGUA[c.lingua] || String(c.lingua || "—")).toLowerCase()}
    </span>
  );
}

// ── O cartão de um cliente (a próxima chamada) ───────────────────

function ProximaChamada({
  cliente: c,
  hoje,
  ehHoje,
  consultora,
  pedir,
  onGravar,
  onTocar,
  rascunho,
  aviso = "",
  abrirOrcamento = 0,
  abrirCamada,
  onGoogle,
}: {
  cliente: Cartao;
  hoje: string;
  ehHoje: boolean;
  consultora: string;
  pedir: Pedir;
  /** 22/12: guarda por trás e passa logo ao seguinte */
  onGravar: (resultado: string, corpo: Record<string, unknown>) => void;
  /** 22/12: mexeu neste cartão — uma atualização da lista não lho tira da frente */
  onTocar: () => void;
  /** 22/12: o que ela tinha preenchido quando o servidor recusou */
  rascunho?: Record<string, unknown>;
  aviso?: string;
  /** 15/12: veio do «Fazer orçamento» da lista — o orçamento já aberto (22/12: um número novo de cada vez) */
  abrirOrcamento?: number;
  abrirCamada: AbrirCamada;
  /** 16/12: uma avaliação no Google pedida / feita (para os números do dia) */
  onGoogle?: (g: EstadoGoogle, tipo: "pedida" | "feita" | null) => void;
}) {
  // 16/12: o estado da avaliação no Google muda logo no cartão depois do toque (o servidor confirma na próxima leitura)
  const [google, setGoogle] = useState<EstadoGoogle | null | undefined>(c.google);
  const [versaoHist, setVersaoHist] = useState(0);
  const cg = useMemo(() => ({ ...c, google }), [c, google]);
  const pf = perfil(c.etiqueta);
  const nome = primeiroNome(c.nome);
  const ofertas = c.aSeguir?.ofertas || [];
  const [produto, setProduto] = useState("");
  const [ligou, setLigou] = useState(false);
  const oferta = ofertas.find((o) => o.codigo === produto) || ofertas[0] || null;
  // 08/12: quem veio do chat (preço pedido / a /reserva pelo link) → o guião da venda e a abertura na língua do cliente
  const doChat = ehReservaChat(c);
  const gChat = doChat ? guiaoReservaChat(c, consultora) : null;
  const passos = gChat ? gChat.passos : guiaoCurto(c, oferta);
  const chave = fraseChave(c);
  const abertura = doChat ? aberturaReservaChat(c, consultora) : null;
  const resultadosRef = useRef<HTMLElement>(null);
  const dias = textoDias(diasDesde(c.ultimaViagem, hoje));
  // 15/12: «Fazer orçamento» — o «Fechar a venda» (Rápido) deste cliente, já preenchido; não mexe no resultado da chamada
  const [orcamento, setOrcamento] = useState(!!abrirOrcamento);
  const [orcMontado, setOrcMontado] = useState(!!abrirOrcamento);
  const [pedidoOrc, setPedidoOrc] = useState(abrirOrcamento);
  if (abrirOrcamento !== pedidoOrc) {
    setPedidoOrc(abrirOrcamento);
    if (abrirOrcamento) setOrcamento(true);
  }
  if (orcamento && !orcMontado) setOrcMontado(true);
  const preenchido = useMemo(() => preenchidoDoCliente(c), [c]);
  const orcamentoRef = useRef<HTMLDivElement>(null);
  // 22/12: «O que pode ganhar com esta chamada» — o orçamento rápido já nesse serviço (um número novo de cada vez)
  const [abrirServico, setAbrirServico] = useState<{ servico: ServicoAbrir; n: number } | null>(null);
  const jaRolou = useRef(false);
  useEffect(() => {
    if (!orcamento) return;
    return abrirCamada({ texto: "Voltar ao cliente", fechar: () => (setOrcamento(false), window.scrollTo(0, 0)) });
  }, [orcamento, abrirCamada]);
  const irAoOrcamento = () => orcamentoRef.current?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
  useEffect(() => {
    const rolar = orcamento && !jaRolou.current;
    jaRolou.current = orcamento;
    if (rolar) irAoOrcamento();
  }, [orcamento]);
  useEffect(() => {
    if (abrirServico && jaRolou.current) irAoOrcamento(); // já estava aberto
  }, [abrirServico]);

  return (
    <article data-testid="proxima" data-ref={c.ref} className="crm-cartao-entra flex flex-col gap-3" onPointerDownCapture={onTocar} onKeyDownCapture={onTocar} onInput={onTocar}>
      {aviso && (
        <p data-testid="saiu-da-lista" role="status" className="rounded-lg border-l-2 border-[var(--ouro)] bg-[var(--ouro-suave)] px-4 py-3 text-[15px]">
          {aviso}
        </p>
      )}
      <div className={`${CARTAO} flex flex-col gap-4 p-4 sm:p-5`}>
        <div className="flex items-center justify-between gap-3">
          <p className={ROTULO}>{ehHoje ? "A próxima chamada" : "Cliente"}</p>
          <Temperatura etiqueta={c.etiqueta} />
        </div>
        <div>
          <h1 data-testid="nome" className="text-2xl leading-tight font-bold tracking-tight break-words">
            {nome || "Cliente sem nome"}
          </h1>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 text-sm text-[var(--fraco)]">
            <PaisLingua c={c} />
            <span aria-hidden>·</span>
            <span data-testid="etiqueta">
              {pf.titulo} — {pf.accao}
            </span>
          </p>
        </div>
        <Factos c={cg} hoje={hoje} grande />
        {doChat && (
          <p data-testid="veio-do-chat" className="rounded-lg border-l-2 border-red-400/70 bg-red-500/10 px-3 py-2 text-[15px] text-[var(--texto)]">
            📞 Veio do WhatsApp
            {c.ligarAgora?.destino ? ` · ${c.ligarAgora.destino}` : ""}
            {c.ligarAgora?.pessoas ? ` · ${c.ligarAgora.pessoas} ${c.ligarAgora.pessoas === 1 ? "pessoa" : "pessoas"}` : ""}
            {c.ligarAgora?.pedido ? ` · pedido ${c.ligarAgora.pedido}` : " · ainda não enviou a reserva"}
          </p>
        )}
        <ul className="flex flex-col gap-1 text-sm text-[var(--fraco)]" data-testid="factos">
          {dias && (
            <li>
              {dias}
              {c.viagens > 1 ? ` · ${c.viagens} viagens connosco` : ""}
            </li>
          )}
          <li data-testid="comprados">{c.produtos.length ? `Já comprou: ${c.produtos.map(nomeProduto).join(", ")}` : "Ainda não comprou nada"}</li>
          {c.ultimaChamada && (
            <li data-testid="ja-ligado">
              Última chamada: {dataPt(c.ultimaChamada)}
              {c.resultadoChamada ? ` · ${textoResultado(c.resultadoChamada)}` : ""}
            </li>
          )}
        </ul>
        <BotaoLigar
          c={c}
          grande
          rotulo={ligou ? "Ligar outra vez" : "Ligar agora"}
          onClick={() => {
            setLigou(true);
            setTimeout(() => resultadosRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 600);
          }}
        />
        <AvisoLigar c={c} completo />
        {!telHref(c.telefone) && <p className="text-sm text-[var(--fraco)]">Sem número. Registe «Número errado».</p>}
        <BotaoOrcamento grande aberto={orcamento} onClick={() => setOrcamento((x) => !x)} />
        <PodeGanhar
          cliente={c}
          onAbrir={(servico) => {
            setAbrirServico((x) => ({ servico, n: (x?.n || 0) + 1 }));
            setOrcamento(true);
          }}
        />
        <BotoesGoogle
          cliente={cg}
          pedir={pedir}
          onMudou={(g, tipo) => {
            setGoogle(g);
            setVersaoHist((v) => v + 1);
            onGoogle?.(g, tipo);
          }}
        />
      </div>

      {orcMontado && (
        <Activity mode={orcamento ? "visible" : "hidden"}>
        <div ref={orcamentoRef} data-testid="orcamento-cliente" className="crm-abaixo-da-barra">
          <FecharVenda
            cliente={{ ref: c.ref, nome: c.nome, telefone: c.telefone, lingua: String(c.lingua || ""), malas: malasDaUltima(c) }}
            preenchido={preenchido}
            abrirServico={abrirServico}
            pedir={pedir}
            onFechar={() => setOrcamento(false)}
          />
        </div>
        </Activity>
      )}

      <section data-testid="guiao" className={`${CARTAO} p-4 sm:p-5`} aria-labelledby="t-guiao">
        <h2 id="t-guiao" className={ROTULO}>
          O que dizer
        </h2>
        <ol className="mt-3 flex flex-col gap-2.5">
          {passos.map((s, i) => (
            <li key={i} className="flex gap-3 text-[15px] leading-snug">
              <span aria-hidden className="crm-mono flex size-6 shrink-0 items-center justify-center rounded-full border border-[var(--linha)] text-xs text-[var(--ouro)]">
                {i + 1}
              </span>
              <span>{s}</span>
            </li>
          ))}
        </ol>
        {gChat && (
          <p data-testid="se-logo-preco" className="mt-3 text-sm leading-snug text-[var(--fraco)]">
            {gChat.seLogoPreco}
          </p>
        )}
        {abertura ? (
          <div data-testid="frase-chave" lang={abertura.lang} className="mt-4 rounded-lg border-l-2 border-[var(--ouro)] bg-[var(--ouro-suave)] px-4 py-3">
            <p lang="pt-PT" className="text-xs text-[var(--fraco)]">
              A abertura, em {(NOMES_LINGUA[abertura.lingua] || abertura.lingua).toLowerCase()}
            </p>
            <p className="mt-1 text-base leading-snug font-medium">{abertura.frase}</p>
          </div>
        ) : (
          <div data-testid="frase-chave" lang={chave.lang} className="mt-4 rounded-lg border-l-2 border-[var(--ouro)] bg-[var(--ouro-suave)] px-4 py-3">
            <p lang="pt-PT" className="text-xs text-[var(--fraco)]">
              A frase-chave, em {(NOMES_LINGUA[chave.lingua] || chave.lingua).toLowerCase()}
            </p>
            <p className="mt-1 text-base leading-snug font-medium">
              {chave.ola} {chave.frase}
            </p>
          </div>
        )}
      </section>

      <Registar
        ref={resultadosRef}
        cliente={c}
        destaque={ligou}
        pedeNota={pf.pedeNota}
        produto={produto}
        setProduto={setProduto}
        pedir={pedir}
        onGravar={onGravar}
        rascunho={rascunho}
        abrirCamada={abrirCamada}
      />

      <Historico refCliente={c.ref} pedir={pedir} versao={versaoHist} />
    </article>
  );
}

// ── Registar a chamada ───────────────────────────────────────────

function Registar({
  ref,
  cliente: c,
  destaque,
  pedeNota,
  produto,
  setProduto,
  pedir,
  onGravar,
  rascunho,
  abrirCamada,
}: {
  ref: React.Ref<HTMLElement>;
  cliente: Cartao;
  destaque: boolean;
  pedeNota: boolean;
  produto: string;
  setProduto: (p: string) => void;
  pedir: Pedir;
  onGravar: (resultado: string, corpo: Record<string, unknown>) => void;
  rascunho?: Record<string, unknown>;
  abrirCamada: AbrirCamada;
}) {
  const antes = (k: string) => String(rascunho?.[k] ?? "");
  const [resultado, setResultado] = useState(() => antes("resultado"));
  const [ligarEm, setLigarEm] = useState(() => antes("ligarEm"));
  const [avaliacao, setAvaliacao] = useState(() => Number(rascunho?.avaliacao) || 0);
  const [motivo, setMotivo] = useState(() => antes("motivo"));
  const [nota, setNota] = useState(() => antes("notaVoz") || antes("nota"));
  const [usouVoz, setUsouVoz] = useState(() => !!antes("notaVoz"));
  const [vozOcupada, setVozOcupada] = useState(false);
  const [aEnviar, setAEnviar] = useState(false);
  const [carrinho, setCarrinho] = useState<RespostaCarrinho | null>(null);
  const [erroCarrinho, setErroCarrinho] = useState("");
  const [aCriar, setACriar] = useState(false);
  const [vendaAberta, setVendaAberta] = useState(false);
  const ofertas = c.aSeguir?.ofertas || [];
  const pct = c.aSeguir?.presente?.pct || 10;
  const hoje = hojeLisboa();
  const atendeu = !!resultado && resultado !== "NAO_ATENDEU" && resultado !== "NUMERO_ERRADO";
  const falaProduto = resultado === "COMPROU" || resultado === "INTERESSADO";
  const [vendaMontada, setVendaMontada] = useState(false);
  const vendaAVista = vendaAberta && falaProduto;
  useEffect(() => {
    if (vendaAVista) return abrirCamada({ texto: "Voltar ao cliente", fechar: () => setVendaAberta(false) });
  }, [vendaAVista, abrirCamada]);

  // a gravar ou a transcrever a nota por voz: espera (senão a nota perdia-se ao passar ao cliente seguinte)
  const podeEnviar = !!resultado && (resultado !== "LIGAR_DEPOIS" || !!ligarEm) && !aEnviar && !vozOcupada;

  const enviar = () => {
    if (!podeEnviar) return;
    setAEnviar(true); // um toque, uma chamada
    const corpo: Record<string, unknown> = { action: "crmRegistar", ref: c.ref, resultado };
    if (resultado === "LIGAR_DEPOIS") corpo.ligarEm = ligarEm;
    if (produto && falaProduto) corpo.produto = produto;
    // 06/12 (2): uma caixa só. Escrita e curta → a nota da chamada; ditada (ou mais de 300 caracteres) → a nota por voz do diário
    const texto = nota.trim();
    if (texto) {
      if (usouVoz || texto.length > 300) corpo.notaVoz = texto;
      else corpo.nota = texto;
    }
    if (atendeu && avaliacao) {
      corpo.avaliacao = avaliacao;
      if (avaliacao < 5 && motivo.trim()) corpo.motivo = motivo.trim();
    }
    onGravar(resultado, corpo);
  };

  const criarCarrinho = async () => {
    if (!produto || aCriar) return;
    setACriar(true);
    setErroCarrinho("");
    try {
      setCarrinho(await pedir<RespostaCarrinho>({ action: "crmCarrinho", ref: c.ref, produto }));
    } catch (e) {
      if (!ehSessaoRecusada(e)) setErroCarrinho(e instanceof CrmErro ? e.message : "Erro no sistema.");
    } finally {
      setACriar(false);
    }
  };

  const CAMPO = "w-full rounded-lg border border-[var(--linha)] bg-white/[0.06] px-3 text-base text-[var(--texto)] placeholder:text-[#666] focus:border-[var(--ouro)] focus:outline-none";

  return (
    <section
      ref={ref}
      data-testid="registar"
      aria-labelledby="t-registar"
      className={`${CARTAO} crm-abaixo-da-barra p-4 transition-colors sm:p-5 ${destaque ? "border-[var(--ouro)]/60" : ""}`}
    >
      <h2 id="t-registar" className={ROTULO}>
        Como correu a chamada?
      </h2>
      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3" role="group" aria-label="Resultado da chamada">
        {RESULTADOS_UI.map(({ codigo, texto, Icone }) => {
          const sel = resultado === codigo;
          return (
            <button
              key={codigo}
              type="button"
              data-testid={`resultado-${codigo}`}
              aria-pressed={sel}
              onClick={() => setResultado(codigo)}
              className={`${BOTAO} justify-start border px-3 text-left text-sm leading-tight font-medium whitespace-nowrap ${ESCOLHA(sel)}`}
            >
              <Icone aria-hidden className="size-4 shrink-0" strokeWidth={2} />
              {texto}
            </button>
          );
        })}
      </div>

      {resultado && (
        <div className="crm-celebrar mt-4 flex flex-col gap-4 border-t border-[var(--linha)] pt-4">
          {resultado === "LIGAR_DEPOIS" && (
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-2 text-sm font-semibold">Quando volto a ligar?</legend>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { t: "Amanhã", d: diaMais(hoje, 1) },
                  { t: "Daqui a 3 dias", d: diaMais(hoje, 3) },
                ].map((o) => (
                  <button key={o.t} type="button" aria-pressed={ligarEm === o.d} onClick={() => setLigarEm(o.d)} className={`${BOTAO} border text-sm ${ESCOLHA(ligarEm === o.d)}`}>
                    {o.t}
                  </button>
                ))}
              </div>
              <label className="flex flex-col gap-1 text-sm text-[var(--fraco)]">
                Ou escolha o dia
                <input type="date" data-testid="ligar-em" min={hoje} value={ligarEm} onChange={(e) => setLigarEm(e.target.value)} className={`${CAMPO} h-11`} />
              </label>
            </fieldset>
          )}

          {atendeu && (
            <fieldset>
              <legend className="mb-2 text-sm font-semibold">
                {pedeNota ? "Que nota deu à viagem?" : "Deu uma nota nova?"} <span className="font-normal text-[var(--fraco)]">(se perguntou)</span>
              </legend>
              <div role="radiogroup" aria-label="Nota de 1 a 5" className="grid max-w-xs grid-cols-5 gap-1.5">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    role="radio"
                    aria-checked={avaliacao === n}
                    aria-label={`${n} estrela${n > 1 ? "s" : ""}`}
                    data-testid={`estrela-${n}`}
                    onClick={() => setAvaliacao(avaliacao === n ? 0 : n)}
                    className={`h-11 cursor-pointer rounded-lg border text-xl transition ${
                      avaliacao >= n ? "border-[var(--ouro)]/60 bg-[var(--ouro-suave)] text-[var(--ouro)]" : "border-[var(--linha)] bg-white/[0.03] text-[#444]"
                    }`}
                  >
                    ★
                  </button>
                ))}
              </div>
              {avaliacao > 0 && avaliacao < 5 && (
                <label className="mt-3 flex flex-col gap-1.5">
                  <span className="text-sm font-semibold">O que correu mal?</span>
                  <textarea data-testid="motivo" value={motivo} maxLength={300} onChange={(e) => setMotivo(e.target.value)} rows={2} className={`${CAMPO} py-2`} />
                </label>
              )}
            </fieldset>
          )}

          {falaProduto && ofertas.length > 0 && (
            <fieldset>
              <legend className="mb-2 text-sm font-semibold">{resultado === "COMPROU" ? "O que comprou?" : "Do que gostou?"}</legend>
              <div className="flex flex-col gap-2">
                {ofertas.map((o) => (
                  <button
                    key={o.codigo}
                    type="button"
                    data-testid={`produto-${o.codigo}`}
                    aria-pressed={produto === o.codigo}
                    onClick={() => {
                      setProduto(produto === o.codigo ? "" : o.codigo);
                      setCarrinho(null);
                    }}
                    className={`${BOTAO} justify-start border text-left text-sm font-medium ${ESCOLHA(produto === o.codigo)}`}
                  >
                    {produto === o.codigo && <Check aria-hidden className="size-4" />}
                    {o.nome}
                  </button>
                ))}
              </div>
              {produto && (
                <div className="mt-3 flex flex-col gap-2">
                  {!carrinho && (
                    <button type="button" data-testid="criar-carrinho" disabled={aCriar} onClick={criarCarrinho} className={`${BOTAO_LINHA} self-start text-sm`}>
                      {aCriar ? "A criar…" : `Criar carrinho com ${pct}%`}
                    </button>
                  )}
                  {erroCarrinho && (
                    <p role="alert" data-testid="erro-carrinho" className="text-sm text-[var(--erro)]">
                      {erroCarrinho}
                    </p>
                  )}
                  {carrinho && (
                    <div data-testid="carrinho" role="status" className="rounded-lg border border-[var(--ouro)]/50 bg-[var(--ouro-suave)] p-4 text-center">
                      {carrinho.ensaio && <p className="mb-1 text-sm font-semibold">Ensaio: o carrinho não foi criado.</p>}
                      <p className="text-sm text-[var(--fraco)]">Peça o link no posto com esta referência:</p>
                      <p data-testid="ref-carrinho" className="crm-mono my-1 text-2xl font-bold tracking-wider text-[var(--ouro)] select-all">
                        {carrinho.refCliente}
                      </p>
                      <p className="text-xs text-[var(--fraco)]">
                        Carrinho {carrinho.carrinho}
                        {typeof carrinho.total === "number" ? ` · ${carrinho.total.toFixed(2).replace(".", ",")} €` : ""}
                      </p>
                    </div>
                  )}
                </div>
              )}
            </fieldset>
          )}

          {/* 07/12: fechar a venda durante a chamada (o link sai daqui, sem passar pelo posto) */}
          {vendaMontada && (
            <Activity mode={vendaAVista ? "visible" : "hidden"}>
              <FecharVenda cliente={{ ref: c.ref, nome: c.nome, telefone: c.telefone, malas: malasDaUltima(c) }} pedir={pedir} onFechar={() => setVendaAberta(false)} />
            </Activity>
          )}
          {falaProduto && !vendaAberta && (
            <button type="button" data-testid="fechar-venda-abrir" onClick={() => (setVendaMontada(true), setVendaAberta(true))} className={`${BOTAO_OURO} self-start`}>
              💳 Fechar a venda agora
            </button>
          )}
        </div>
      )}

      {/* 06/12 (2): a nota — sempre visível; o microfone dentro da caixa (o texto ditado junta-se ao escrito) */}
      <NotaCaixa
        valor={nota}
        onValor={setNota}
        refCliente={c.ref}
        pedir={pedir}
        onDitado={() => setUsouVoz(true)}
        onOcupada={setVozOcupada}
        abrirCamada={abrirCamada}
      />

      {resultado && (
        <div className="mt-4 flex flex-col gap-3">
          <button type="button" data-testid="gravar" disabled={!podeEnviar} onClick={enviar} className={`${BOTAO_OURO} h-12 w-full font-bold`}>
            Gravar e seguir
          </button>
        </div>
      )}
    </section>
  );
}

// ── A nota (06/12, 2): uma caixa de texto sempre visível, com o microfone dentro ─────────
// A assistente escreve, ou carrega no microfone e dita o resumo DEPOIS de desligar (a chamada com o cliente nunca é gravada).
// Até 5 minutos: o áudio vai em partes de 90 s (o limite da Vercel é 4,5 MB por pedido), a Gemini transcreve cada uma na língua em
// que ela falou, e o texto junta-se ao que já estava escrito — para ela ler e corrigir antes do «Gravar e seguir». Nada se grava antes.

function NotaCaixa({
  valor,
  onValor,
  refCliente,
  pedir,
  onDitado,
  onOcupada,
  abrirCamada,
}: {
  valor: string;
  onValor: (t: string) => void;
  refCliente: string;
  pedir: Pedir;
  onDitado?: () => void;
  onOcupada?: (b: boolean) => void;
  abrirCamada: AbrirCamada;
}) {
  const [aTranscrever, setATranscrever] = useState<{ feitas: number; total: number } | null>(null);
  const [erro, setErro] = useState("");
  const [pode] = useState(podeGravarVoz);
  const atual = useRef(valor);
  useEffect(() => {
    atual.current = valor;
  }, [valor]);

  const g = useGravador(async (blob) => {
    if (!blob) return;
    try {
      const a = await audioParaEnviar(blob);
      if (a.segundos !== null && a.segundos < 1) {
        setErro("A gravação ficou muito curta. Carregue no microfone e fale.");
        return;
      }
      setATranscrever({ feitas: 0, total: a.partes.length });
      // as partes vão ao mesmo tempo; os textos juntam-se pela ordem em que foram ditas
      const textos = await Promise.all(
        a.partes.map(async (x) => {
          const r = await pedir<RespostaTranscrever>({ action: "crmTranscrever", ref: refCliente, audio: x.audio, mime: x.mime });
          setATranscrever((t) => (t ? { ...t, feitas: t.feitas + 1 } : t));
          return String(r.texto || "").trim();
        }),
      );
      const t = textos.filter(Boolean).join(" ");
      if (!t) {
        setErro("Não se percebeu nada. Grave outra vez, mais perto do telemóvel.");
        return;
      }
      onValor(juntarTexto(atual.current, t));
      onDitado?.();
    } catch (e) {
      if (!ehSessaoRecusada(e)) setErro(e instanceof CrmErro ? e.message : "Não foi possível ler a gravação. Tente outra vez ou escreva a nota.");
    } finally {
      setATranscrever(null);
    }
  });

  const aGravar = g.estado === "a-gravar";
  const ocupada = aGravar || !!aTranscrever;
  useEffect(() => {
    onOcupada?.(ocupada);
  }, [ocupada, onOcupada]);

  // 22/12: a gravar, o «Voltar» pára a gravação (e passa-a a texto) em vez de sair e perder o que foi dito
  const pararRef = useRef(g.parar);
  useEffect(() => {
    pararRef.current = g.parar;
  });
  useEffect(() => {
    if (aGravar) return abrirCamada({ texto: "Parar a gravação", fechar: () => void pararRef.current() });
  }, [aGravar, abrirCamada]);

  const comecar = async () => {
    setErro("");
    try {
      await g.comecar();
    } catch (e) {
      const n = e instanceof Error ? e.name : "";
      setErro(
        n === "NotAllowedError" || n === "SecurityError"
          ? "Sem acesso ao microfone. Autorize o microfone para este site nas definições do navegador."
          : n === "NotFoundError"
            ? "Não há microfone neste aparelho."
            : "Não foi possível ligar o microfone.",
      );
    }
  };

  return (
    <div data-testid="nota-caixa" className="mt-4 flex flex-col gap-1.5 border-t border-[var(--linha)] pt-4">
      <label htmlFor={`nota-${refCliente}`} className="text-sm font-semibold">
        Nota
      </label>
      <div className="relative">
        <textarea
          id={`nota-${refCliente}`}
          data-testid="nota"
          value={valor}
          maxLength={4000}
          onChange={(e) => onValor(e.target.value)}
          rows={4}
          readOnly={!!aTranscrever}
          placeholder={pode ? "Escreva, ou carregue no microfone e dite o resumo…" : "O que ficou combinado…"}
          className="w-full rounded-lg border border-[var(--linha)] bg-white/[0.06] py-2 pr-14 pl-3 text-base text-[var(--texto)] placeholder:text-[#666] focus:border-[var(--ouro)] focus:outline-none"
        />
        {pode && (
          <button
            type="button"
            data-testid={aGravar ? "voz-parar" : "voz-gravar-audio"}
            aria-label={aGravar ? "Parar a gravação" : "Ditar a nota"}
            onClick={aGravar ? g.parar : comecar}
            disabled={!!aTranscrever}
            className={`absolute right-2 bottom-3 flex size-10 cursor-pointer items-center justify-center rounded-full transition disabled:cursor-wait disabled:opacity-50 ${
              aGravar ? "bg-red-500 text-white" : "bg-[var(--ouro)] text-[#0a0a0a] hover:bg-[var(--ouro-hover)]"
            }`}
          >
            {aGravar ? <Square aria-hidden className="size-4 fill-current" /> : <Mic aria-hidden className="size-5" />}
          </button>
        )}
      </div>
      {aGravar ? (
        <p className="flex flex-wrap items-center gap-3 text-sm" role="status" aria-live="polite" data-testid="voz-a-gravar">
          <span className="flex items-center gap-2 font-semibold">
            <span aria-hidden className="size-2.5 animate-pulse rounded-full bg-red-500" />
            A gravar <span className="crm-mono">{relogioTxt(g.segundos)}</span>
            <span className="font-normal text-[var(--dim)]">/ {relogioTxt(VOZ_MAX_S)}</span>
          </span>
          <button type="button" data-testid="voz-cancelar" onClick={g.cancelar} className="h-8 cursor-pointer text-[var(--fraco)] hover:underline">
            Cancelar
          </button>
        </p>
      ) : aTranscrever ? (
        <p role="status" data-testid="voz-a-transcrever" className="flex items-center gap-2 text-sm text-[var(--fraco)]">
          <span aria-hidden className="size-4 animate-spin rounded-full border-2 border-[var(--linha)] border-t-[var(--ouro)]" />
          A transcrever{aTranscrever.total > 1 ? ` (${aTranscrever.feitas} de ${aTranscrever.total} partes)` : ""}…
        </p>
      ) : (
        pode && <p className="text-xs text-[var(--dim)]">Dite o resumo depois de desligar (até 5 min). A chamada não é gravada.</p>
      )}
      {erro && (
        <p role="alert" data-testid="voz-erro" className="text-sm text-[var(--erro)]">
          {erro}
        </p>
      )}
    </div>
  );
}

// ── O que já aconteceu (só quando se abre) ───────────────────────

function Historico({ refCliente, pedir, versao = 0 }: { refCliente: string; pedir: Pedir; versao?: number }) {
  const [dados, setDados] = useState<RespostaCliente | null>(null);
  const [erro, setErro] = useState("");
  const pedido = useRef(false);
  const caixa = useRef<HTMLDetailsElement>(null);

  const abrir = useCallback(
    async (aberto: boolean) => {
      if (!aberto || pedido.current) return;
      pedido.current = true;
      setErro("");
      try {
        setDados(await pedir<RespostaCliente>({ action: "crmCliente", ref: refCliente }));
      } catch (e) {
        pedido.current = false;
        if (!ehSessaoRecusada(e)) setErro(e instanceof CrmErro ? e.message : "Erro no sistema.");
      }
    },
    [pedir, refCliente],
  );

  // 06/12: gravou-se uma nota por voz — da próxima vez que abrir (ou já, se estiver aberto) lê outra vez
  useEffect(() => {
    if (!versao) return;
    pedido.current = false;
    if (caixa.current?.open) abrir(true);
  }, [versao, abrir]);

  return (
    <details ref={caixa} data-testid="historico" className={`${CARTAO} group px-4 sm:px-5`} onToggle={(e) => abrir((e.currentTarget as HTMLDetailsElement).open)}>
      <summary className="flex h-12 cursor-pointer list-none items-center justify-between text-sm font-semibold">
        O que já aconteceu
        <ChevronRight aria-hidden className="size-4 text-[var(--fraco)] transition group-open:rotate-90" />
      </summary>
      <div className="pb-4">
        {erro && <p className="text-sm text-[var(--erro)]">{erro}</p>}
        {!dados && !erro && <p className="text-sm text-[var(--fraco)]">A abrir…</p>}
        {dados &&
          (dados.eventos.length ? (
            <ol data-testid="eventos" className="flex flex-col gap-2.5">
              {dados.eventos.map((e, i) => {
                const voz = notaDeVoz(e);
                return voz ? (
                  <li key={i} data-testid="evento-voz" className="border-l-2 border-[var(--ouro)]/60 pl-3">
                    <p className="crm-mono text-[11px] text-[var(--dim)]">{dataPt(e.quando)}</p>
                    <p className="flex items-center gap-1.5 text-sm font-medium">
                      <Mic aria-hidden className="size-3.5 text-[var(--ouro)]" />
                      Nota por voz{voz.quem ? ` · ${voz.quem}` : ""}
                    </p>
                    <p className="mt-0.5 text-sm whitespace-pre-line text-[var(--fraco)]">{voz.texto}</p>
                  </li>
                ) : (
                  <li key={i} className="border-l-2 border-[var(--linha)] pl-3">
                    <p className="crm-mono text-[11px] text-[var(--dim)]">{dataPt(e.quando)}</p>
                    <p className="text-sm">{eventoSimples(e)}</p>
                  </li>
                );
              })}
            </ol>
          ) : (
            <p className="text-sm text-[var(--fraco)]">Ainda nada registado.</p>
          ))}
      </div>
    </details>
  );
}

// ── A lista ──────────────────────────────────────────────────────

const FORA: Record<string, string> = {
  STOP: "pediram STOP",
  stop: "pediram STOP",
  NAO_QUER: "não querem (60 dias)",
  nao_quer: "não querem (60 dias)",
  LIGAR_DEPOIS: "ligar noutro dia",
  ja_ligado: "já ligados depois da viagem",
  ligar_depois: "ligar noutro dia",
  NUMERO_ERRADO: "número errado",
  numero_errado: "número errado",
  JA_CHAMADO_HOJE: "já ligados hoje",
  morno_antigo: "sem viagem há mais de 60 dias",
  sem_viagem_60_dias: "sem viagem nos últimos 60 dias",
  ja_ligou_hoje: "já ligados hoje",
  nao_cliente: "não são clientes",
  sem_viagem_concluida: "ainda sem viagem concluída",
  sem_etiqueta: "sem temperatura",
};

function Lista({
  fila,
  googleAqui,
  hoje,
  ehHoje,
  titulo,
  foraDaFila,
  haMais = false,
  aMais = false,
  onVerMais,
  textoMais = "Ver mais 50",
  vazia,
  aSeguir,
  onEscolher,
  onNovo,
  onOrcamento,
}: {
  fila: Cartao[];
  googleAqui: Record<string, EstadoGoogle>;
  hoje: string;
  ehHoje: boolean;
  titulo: string;
  foraDaFila: Record<string, number>;
  haMais?: boolean;
  aMais?: boolean;
  onVerMais?: () => void;
  textoMais?: string;
  /** hoje: o que mostrar quando já não há ninguém */
  vazia?: React.ReactNode;
  aSeguir?: string;
  onEscolher: (ref: string) => void;
  onNovo?: () => void;
  /** 15/12: «Fazer orçamento» — abre o cartão deste cliente com o orçamento já aberto */
  onOrcamento?: (ref: string) => void;
}) {
  const fora = Object.entries(foraDaFila || {}).filter(([, n]) => n > 0);
  return (
    <section className="flex flex-col gap-2" aria-labelledby="t-lista">
      {/* hoje o título está nas abas («Por ligar (n)») */}
      <div className={ehHoje ? "sr-only" : "flex items-center justify-between gap-3"}>
        <h1 id="t-lista" data-testid="titulo-lista" className="text-lg font-semibold tracking-tight">
          {titulo}
        </h1>
        {onNovo && (
          <button type="button" data-testid="novo-cliente-abrir" onClick={onNovo} className={`${BOTAO_PEQUENO} shrink-0 text-[var(--ouro)]`}>
            + Novo cliente
          </button>
        )}
      </div>
      {fila.length === 0 && (vazia ?? (
        <p data-testid="lista-vazia" className={`${CARTAO} p-6 text-center text-sm text-[var(--fraco)]`}>
          Não há viagens concluídas nesse dia.
        </p>
      ))}
      <ol data-testid="lista" className="flex flex-col gap-2">
        {fila.map((c) => {
          const nome = primeiroNome(c.nome) || "Cliente sem nome";
          const { bandeira, pais } = bandeiraDoCartao(c);
          return (
            // 22/12: uma linha baixa. Tocar em qualquer sítio abre o cartão (o botão do nome cobre a linha); os dois botões ficam por cima.
            <li
              key={c.ref}
              data-testid="item-lista"
              data-ref={c.ref}
              className={`${CARTAO} relative px-3 py-2.5 transition-colors hover:border-[var(--ouro)]/50 ${ehHoje && c.ref === aSeguir ? "border-[var(--ouro)]/70" : ""}`}
            >
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <button type="button" data-testid="abrir-cliente" onClick={() => onEscolher(c.ref)} className="flex min-w-0 cursor-pointer items-baseline gap-1.5 text-left after:absolute after:inset-0 after:rounded-xl">
                      <span className="min-w-0 truncate text-base leading-tight font-semibold">{nome}</span>
                      <span className="min-w-0 shrink-[99] truncate text-xs text-[var(--fraco)]">
                        {bandeira} {pais}
                      </span>
                      {/* na mesma linha: a etiqueta muda de cliente e não pode empurrar a lista (a posição ao voltar) */}
                      {ehHoje && c.ref === aSeguir && (
                        <span data-testid="a-seguir" className="shrink-0 text-xs font-semibold whitespace-nowrap text-[var(--ouro)]">
                          a seguir
                        </span>
                      )}
                    </button>
                    <Temperatura etiqueta={c.etiqueta} />
                  </div>
                  <FactosLinha c={googleAqui[c.ref] ? { ...c, google: googleAqui[c.ref] } : c} hoje={hoje} />
                </div>
                <div className="relative z-10 flex shrink-0 gap-2">
                  <BotaoLigar c={c} linha onClick={() => onEscolher(c.ref)} />
                  {onOrcamento && <BotaoOrcamento linha onClick={() => onOrcamento(c.ref)} />}
                </div>
              </div>
              <div className="relative z-10 not-empty:mt-2">
                <AvisoLigar c={c} />
              </div>
              {!ehHoje && c.ultimaChamada && (
                <p data-testid="ja-ligado" className="mt-1.5 text-xs text-[var(--fraco)]">
                  Já ligado: {dataPt(c.ultimaChamada)}
                  {c.resultadoChamada ? ` · ${textoResultado(c.resultadoChamada)}` : ""}
                </p>
              )}
              {ehHoje && <span className="sr-only">{textoDias(diasDesde(c.ultimaViagem, hoje))}</span>}
            </li>
          );
        })}
      </ol>
      {haMais && onVerMais && (
        <button type="button" data-testid="ver-mais" onClick={onVerMais} disabled={aMais} className={`${BOTAO_LINHA} self-center`}>
          {aMais ? "A carregar…" : textoMais}
        </button>
      )}
      {fora.length > 0 && (
        <p className="px-1 text-xs text-[var(--dim)]">
          Fora da lista: {fora.map(([k, n]) => `${n} ${FORA[k] || k.toLowerCase().replace(/_/g, " ")}`).join(", ")}
        </p>
      )}
    </section>
  );
}

// ── As «Feitas» de hoje (06/12, 2) ───────────────────────────────

function Feitas({ feitas, hoje }: { feitas: Cartao[]; hoje: string }) {
  return (
    <section className="flex flex-col gap-3" aria-labelledby="t-feitas" data-testid="feitas">
      <h1 id="t-feitas" className="text-lg font-semibold tracking-tight">
        Feitas hoje ({feitas.length})
      </h1>
      {feitas.length === 0 ? (
        <p data-testid="feitas-vazia" className={`${CARTAO} p-6 text-center text-sm text-[var(--fraco)]`}>
          Ainda não há chamadas gravadas hoje.
        </p>
      ) : (
        <ol className="flex flex-col gap-2.5">
          {feitas.map((c) => (
            <li key={c.ref} data-testid="item-feita" data-ref={c.ref} className={`${CARTAO} p-4`}>
              <div className="flex items-start justify-between gap-3">
                <p className="min-w-0 truncate text-base font-semibold">
                  {primeiroNome(c.nome) || "Cliente sem nome"} <span aria-hidden>{bandeiraDoCartao(c).bandeira}</span>
                </p>
                <Temperatura etiqueta={c.etiqueta} />
              </div>
              <p data-testid="feita-resultado" className="mt-1.5 flex flex-wrap items-center gap-x-2 text-[15px]">
                <Check aria-hidden className="size-4 text-[var(--ouro)]" />
                <span className="crm-mono font-semibold">{String(c.ultimaChamada).slice(11, 16)}</span>
                <span className="font-semibold">{textoResultado(c.resultadoChamada)}</span>
                {c.chamadaPor && <span className="text-sm text-[var(--fraco)]">· {c.chamadaPor}</span>}
              </p>
              <div className="mt-2 flex items-end justify-between gap-3">
                <Factos c={c} hoje={hoje} />
                <BotaoLigar c={c} rotulo="Ligar outra vez" />
              </div>
              <div className="not-empty:mt-2">
                <AvisoLigar c={c} />
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
