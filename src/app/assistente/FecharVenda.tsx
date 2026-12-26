"use client";

// 07/12 — fechar a venda DURANTE a chamada, sem passar pelo posto (CRM_VENDA.js · docs/2026-12-07-crm-venda.md).
// No cartão do cliente (depois de «Comprou» ou «Interessado») ou num cliente novo: o serviço, o dia, a hora, as moradas (o Google,
// como na gaveta do site), as pessoas, as malas, as crianças, o voo e o preço (o da tabela; a assistente pode dar até ao seu máximo de
// desconto; acima disso, ou sem preço na tabela, o pedido vai ao grupo «HUB Preços» e o link só sai depois de aprovado). Depois:
// «Gerar link» (a sessão de pagamento da Stripe), «Enviar pelo WhatsApp» ou «Copiar link», e o ecrã «À espera do pagamento…» muda
// sozinho para «✅ Pago». Em ensaio nada é criado nem enviado: os botões «Simular … (ensaio)» mostram o resto do caminho.

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, CarFront, Check, Copy, CreditCard, Ellipsis, MapPinned, Send, UserPlus, UtensilsCrossed, X } from "lucide-react";
import { CrmErro, ehSessaoRecusada, hojeLisboa, type RespostaBase } from "@/lib/crm/crm";
import { EVENTO_VENDA_PAGA, type ServicoAbrir } from "@/lib/crm/ganhos";
import {
  ESTADO_TXT,
  LINK_TENTATIVAS,
  NAO_PODE_VENDER,
  MAX_MALAS,
  MAX_PAX,
  SENTIDO_TXT,
  VENDA_POLL_MS,
  chavePreco,
  chaveRecolha,
  corpoVenda,
  descontoPct,
  ehJantar,
  ehPasseio,
  eur,
  faltaNaVenda,
  foraDaTabela,
  lerEuros,
  juntarVenda,
  linkAPreparar,
  linkSiteIndisponivel,
  mesmoLugar,
  minutosAntes,
  mudarServico,
  podeVender,
  sentidoDe,
  telefoneComIndicativo,
  textoCampo,
  tipoDe,
  opcoesDoTipo,
  TIPOS,
  type ErroCampoVenda,
  type FormVenda,
  type LugarVenda,
  type PodeVender,
  type RespostaCotar,
  type RespostaEnviar,
  type RespostaEstado,
  type RespostaLink,
  type RespostaLinkSite,
  type RespostaPagoSite,
  type RespostaNovoCliente,
  type RespostaServicos,
  type RespostaVenda,
  type Servico,
  type Tipo,
  type Venda,
} from "@/lib/crm/venda";
import { BOTAO_LINHA, BOTAO_OURO, BOTAO_PEQUENO, CAMPO, CARTAO, ESCOLHA, ROTULO } from "./estilo";
import { procurarSitio } from "@/lib/reserva/google";
import { LugarCampo, Numero, SeletorHora } from "./CamposVenda";
import { VoltarMorada } from "./VoltarMorada";
import { MesaCortesia, ResumoMesa } from "./MesaCortesia";
import { OpcoesServico } from "./OpcoesServico";
import { AEROPORTO, OrcamentoRapido, notaParaLink, type NotaRapida } from "./OrcamentoRapido";
import type { Preenchido } from "@/lib/crm/orcamentoCliente";
import { linguaDoTelefone } from "@/lib/venda/orcamento";
import { linguaPorIndicativo } from "@/lib/crm/indicativos";
import type { Lingua } from "@/lib/venda/vigia";

type Pedir = <T extends RespostaBase>(corpo: Record<string, unknown>) => Promise<T>;

export interface ClienteVenda {
  ref: string;
  nome: string;
  /** só algarismos (o do cartão); com indicativo quando tem mais de 9 */
  telefone: string;
  /** a língua escolhida no cliente novo (senão o servidor usa a da ficha ou a do indicativo) */
  lingua?: string;
  /** 26/12: as malas da última viagem (undefined = o servidor não as manda) */
  malas?: number;
}

/** 22/12: os últimos serviços conhecidos nesta sessão — o orçamento abre logo com eles e confirma-os por trás (o preço e a venda são
 *  sempre conferidos no servidor). O «ensaio» é de cada cliente: só aparece com a resposta dele. */
let ultimosServicos: RespostaServicos | null = null;
export const lembrarServicos = (r: RespostaServicos | null) => {
  ultimosServicos = r;
};

/** 26/12: o servidor recusou porque a criação de viagens está desligada. */
const viagensDesligadas = (e: unknown) => e instanceof CrmErro && e.motivo === "viagens_desligadas";
const msgErro = (e: unknown) => (e instanceof CrmErro ? e.message : "Erro no sistema.");

// ── Fechar a venda ───────────────────────────────────────────────

const formVazio = (nome: string): FormVenda => ({
  servico: "",
  data: "",
  hora: "",
  horaMesa: "",
  recolhaManual: false,
  origem: null,
  origemAero: false,
  destino: null,
  destinoAero: false,
  pessoas: 1,
  malasGrandes: 0,
  malasCabine: 0,
  criancas: [],
  voo: "",
  nome,
  preco: "",
  nota: "",
  cortesia: null,
});

interface LinkVenda {
  url: string;
  expiraEm: string;
  carrinho: string;
  total: number | null;
  /** 08/12: a sessão da Stripe do link que saiu do site */
  sessao?: string;
}

/** 22/12: «Volta ao aeroporto» a quem não tem mais nada preenchido. */
const VOLTA: Preenchido = { deTexto: "", paraAeroporto: true, pessoas: 1 };

/** 15/12: o formulário já com o que o sistema sabe do cliente da fila (a volta ao aeroporto); a assistente muda tudo. */
const formPreenchido = (nome: string, p: Preenchido | null | undefined, malas = 0): FormVenda => {
  const f = { ...formVazio(nome), malasGrandes: malas };
  if (!p) return f;
  return {
    ...f,
    origem: p.deTexto ? { texto: p.deTexto } : null,
    destino: p.paraAeroporto ? { texto: AEROPORTO } : null,
    destinoAero: p.paraAeroporto,
    pessoas: p.pessoas,
  };
};

export function FecharVenda({
  cliente: c,
  pedir,
  onFechar,
  preenchido: doCliente,
  abrirServico,
}: {
  cliente: ClienteVenda;
  pedir: Pedir;
  /** temVenda: já se confirmou uma venda neste ecrã */
  onFechar?: (temVenda: boolean) => void;
  /** 15/12: «Fazer orçamento» na fila — o que vem preenchido (null = em branco) */
  preenchido?: Preenchido | null;
  /** 22/12: abrir já no Transfer (a volta), no jantar com ida e volta ou nos passeios; n muda a cada toque */
  abrirServico?: { servico: ServicoAbrir; n: number } | null;
}) {
  const preenchido = doCliente ?? (abrirServico?.servico === "TRANSFER" ? VOLTA : null);
  const hoje = hojeLisboa();
  const [cat, setCat] = useState<RespostaServicos | null>(() => (ultimosServicos ? { ...ultimosServicos, ensaio: false } : null));
  const [erroCat, setErroCat] = useState("");
  const [f, setF] = useState<FormVenda>(() => formPreenchido(c.nome || "", preenchido, c.malas));
  const [precoEditado, setPrecoEditado] = useState(false);
  const [cot, setCot] = useState<RespostaCotar | null>(null);
  // 22/12: a que formulário respondeu a última cotação (o preço e a recolha sugerida não servem para outro)
  const [cotDe, setCotDe] = useState({ preco: "", recolha: "", falhou: "" });
  const [tentativa, setTentativa] = useState(0);
  const [errosCampo, setErrosCampo] = useState<ErroCampoVenda[]>([]);
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [venda, setVenda] = useState<Venda | null>(null);
  const [ensaio, setEnsaio] = useState(false);
  const [link, setLink] = useState<LinkVenda | null>(null);
  const [envio, setEnvio] = useState<{ estado: "" | "a-enviar" | "enviado" | "erro"; msg: string }>({ estado: "", msg: "" });
  const [copiado, setCopiado] = useState(false);
  const linkEl = useRef<HTMLInputElement>(null);
  const telefone = telefoneComIndicativo(c.telefone);
  const muda = (o: Partial<FormVenda>) => setF((x) => ({ ...x, ...o }));
  // 14/12: o orçamento rápido (desenho v2) é o modo de começo; o «Completo» é o formulário de sempre
  const [modo, setModo] = useState<"rapido" | "completo">("rapido");
  // 22/12: os quatro botões do Rápido — Transfer (o ecrã de sempre), Jantar, Passeio e Outro
  const [tipo, setTipo] = useState<Tipo>("transfer");
  const linguaInicial = (["PT", "EN", "ES", "FR", "IT"].includes(String(c.lingua || "").toUpperCase()) ? String(c.lingua).toUpperCase() : linguaDoTelefone(c.telefone)) as Lingua;
  const [nota, setNota] = useState<NotaRapida>({ pt: "", L: linguaInicial, traducao: "", de: "", volta: "", estado: "" });
  // 26/12: sem a criação de viagens ligada, um pagamento não chegava à Central: não se gera o link
  const [pode, setPode] = useState<PodeVender>("a-ver");
  const [aRever, setARever] = useState(false);
  const revisto = useRef<{ em: number; p: Promise<PodeVender> } | null>(null);
  const [notaNoLink, setNotaNoLink] = useState<"" | "sem" | "foi" | "fora" | "ja_havia_link">("");

  // os serviços, o desconto máximo e os interruptores deste cliente
  useEffect(() => {
    let vivo = true;
    pedir<RespostaServicos>({ action: "crmVendaServicos", ref: c.ref, telefone })
      .then((r) => {
        lembrarServicos(r);
        if (!vivo) return;
        setCat(r);
        setPode(podeVender(r));
      })
      .catch((e) => {
        if (!vivo || ehSessaoRecusada(e)) return;
        setErroCat(msgErro(e));
        setPode("nao-sei");
      });
    return () => {
      vivo = false;
    };
  }, [pedir, c.ref, telefone]);

  /** Pergunta outra vez ao servidor, sem usar o que está em memória. */
  const rever = useCallback((): Promise<PodeVender> => {
    const p = pedir<RespostaServicos>({ action: "crmVendaServicos", ref: c.ref, telefone, semMemoria: true }).then(
      (r) => {
        lembrarServicos(r);
        setCat(r);
        setErroCat("");
        return podeVender(r);
      },
      (): PodeVender => "nao-sei",
    );
    revisto.current = { em: Date.now(), p };
    return p.then((x) => (setPode(x), x));
  }, [pedir, c.ref, telefone]);
  const naoPode = pode === "nao" || pode === "nao-sei";
  const textoPode = naoPode ? "Não é possível vender agora" : pode === "a-ver" ? "A confirmar se pode vender…" : "";

  const servicos = useMemo(() => cat?.servicos || [], [cat]);
  const servTransfer = servicos.find((s) => s.transfer);
  const escolherServico = useCallback((s: Servico) => {
    setF((x) => mudarServico(x, s));
    setPrecoEditado(false);
    setCot(null);
    setCotDe({ preco: "", recolha: "", falhou: "" });
    setErrosCampo([]);
  }, []);
  useEffect(() => {
    if (modo === "rapido" && tipo === "transfer" && servTransfer && f.servico !== servTransfer.codigo && !venda) escolherServico(servTransfer);
  }, [modo, tipo, servTransfer, f.servico, venda, escolherServico]);
  /** um passeio começa com 2 pessoas; ao sair dele sem lhes ter mexido, volta a 1 */
  const duasPeloPasseio = useRef(false);
  const mudaPessoas = (n: number) => {
    duasPeloPasseio.current = false;
    setF((x) => ({ ...x, pessoas: n, criancas: x.criancas.slice(0, Math.max(0, n - 1)) }));
  };
  const escolherTipo = (t: Tipo) => {
    if (t === tipo) return;
    setTipo(t);
    if (t === "passeio" && f.pessoas === 1) {
      duasPeloPasseio.current = true;
      setF((x) => ({ ...x, pessoas: 2 }));
    } else if (t !== "passeio" && duasPeloPasseio.current) {
      duasPeloPasseio.current = false;
      setF((x) => ({ ...x, pessoas: 1 }));
    }
    if (t === "transfer" && servTransfer) escolherServico(servTransfer);
  };
  // 22/12: «O que pode ganhar com esta chamada». Uma venda por acabar fica como está; depois de uma paga, começa outra.
  const abertoEm = useRef(0);
  useEffect(() => {
    if (!abrirServico || abertoEm.current === abrirServico.n || !servicos.length) return;
    abertoEm.current = abrirServico.n;
    if (venda && venda.estado !== "paga") return;
    if (venda) {
      voltarAoFormulario();
      bilhete.current = "";
      setPrecoEditado(false);
    }
    setModo("rapido");
    const t: Tipo = abrirServico.servico === "TRANSFER" ? "transfer" : abrirServico.servico === "PASSEIO" ? "passeio" : "jantar";
    escolherTipo(t);
    const jantarIV = servicos.find((s) => s.codigo === abrirServico.servico);
    if (t === "jantar" && jantarIV && f.servico !== jantarIV.codigo) escolherServico(jantarIV);
    // vinda de um jantar ou passeio, a volta precisa outra vez do aeroporto
    if (t === "transfer" && tipo !== "transfer") setF((x) => (x.destino ? x : { ...x, destino: { texto: AEROPORTO }, destinoAero: true }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [abrirServico, servicos]);
  const serv = servicos.find((s) => s.codigo === f.servico);
  const comMoradas = !!serv && (serv.transfer || serv.viagens > 0);
  const sentido = sentidoDe(f.origemAero, f.destinoAero);
  const jantar = ehJantar(f.servico);
  const passeio = ehPasseio(f.servico);
  const comVoo = !!serv?.transfer && sentido !== "entre_moradas";

  // 26/12: «Voltar à morada do cliente» — a recolha que veio preenchida, com o lugar do Google (a zona) quando ele responde
  const [morada, setMorada] = useState(() => (preenchido?.deTexto && f.origem ? { origem: f.origem, origemAero: f.origemAero } : null));
  const [verMorada, setVerMorada] = useState(0);
  const mudouMorada = !!morada && !mesmoLugar(f.origem, morada.origem);
  const fAgora = useRef(f);
  useEffect(() => {
    fAgora.current = f;
  });
  const confirmarMorada = useCallback(async (de: string) => {
    const e = await procurarSitio(de, de);
    if (!e) return;
    setMorada({ origem: e.lugar, origemAero: e.aeroporto });
    // só se a assistente ainda não lhe mexeu
    if (!mesmoLugar(fAgora.current.origem, { texto: de })) return;
    setF((x) => ({ ...x, origem: e.lugar, origemAero: e.aeroporto }));
    setVerMorada((n) => n + 1);
  }, []);

  // a cotação (o preço da tabela): sem o preço escrito, para que o preço posto pela tabela não volte a pedir outra
  const precoDe = chavePreco(f);
  const recolhaDe = chaveRecolha(f);
  // 22/12: só pergunta outra vez quando muda alguma coisa que mexe no preço ou na recolha (o nome, a hora ou o voo não atrasam o preço)
  const perguntaDe = f.servico && servicos.length ? `${precoDe}|${recolhaDe}` : "";
  const corpoAgora = useRef<Record<string, unknown>>({});
  const precoAMao = useRef(false);
  useEffect(() => {
    corpoAgora.current = corpoVenda({ ...f, preco: "", cortesia: null }, servicos);
    precoAMao.current = precoEditado;
  });
  useEffect(() => {
    if (!perguntaDe || venda) return;
    let vivo = true;
    const t = setTimeout(() => {
      pedir<RespostaCotar>({ action: "crmVendaCotar", ...corpoAgora.current })
        .then((r) => {
          if (!vivo) return;
          setCot(r);
          setCotDe({ preco: precoDe, recolha: recolhaDe, falhou: "" });
          if (!precoAMao.current) setF((x) => ({ ...x, preco: r.sugerido === null ? "" : String(r.sugerido).replace(".", ",") }));
        })
        .catch(() => vivo && setCotDe((x) => ({ ...x, falhou: perguntaDe })));
    }, 600);
    return () => {
      vivo = false;
      clearTimeout(t);
    };
  }, [perguntaDe, precoDe, recolhaDe, pedir, venda, tentativa]);

  // 22/12: a recolha do jantar segue a sugerida até a assistente a mudar; uma sugestão para outra hora ou outra morada não conta
  const cotFalhou = !!perguntaDe && cotDe.falhou === perguntaDe;
  const tentarPreco = () => (setCotDe((x) => ({ ...x, falhou: "" })), setTentativa((n) => n + 1));
  const recolhaSugerida = jantar && f.horaMesa && cotDe.recolha === recolhaDe ? cot?.horaRecolhaSugerida || "" : "";
  const final: FormVenda = jantar && !f.recolhaManual ? { ...f, hora: recolhaSugerida } : f;
  const antesDaMesa = minutosAntes(final.hora, f.horaMesa);
  // 22/12: com o preço de outro destino ou de outras pessoas ainda no ecrã, não se confirma (229 € de 2 passava por desconto em 3)
  const precoPorVer = !!serv && cotDe.preco !== precoDe;

  // o preço que estava com a morada do cliente, para o repor com ela
  const comMorada = useRef<{ chave: string; preco: string; precoEditado: boolean; cot: RespostaCotar | null; cotDe: typeof cotDe } | null>(null);
  useEffect(() => {
    if (morada && !mudouMorada && !precoPorVer && !venda) comMorada.current = { chave: precoDe, preco: f.preco, precoEditado, cot, cotDe };
  });
  /** true: o preço também voltou; false: mudou mais alguma coisa (o destino, as pessoas…) e o preço pede-se outra vez. */
  const voltarMorada = (): boolean => {
    if (!morada) return false;
    const volta = { ...f, ...morada }, a = comMorada.current, mesmo = !!a && a.chave === chavePreco(volta);
    if (a && mesmo) {
      setCot(a.cot);
      setCotDe({ ...a.cotDe, falhou: "" });
      setPrecoEditado(a.precoEditado);
      setF({ ...volta, preco: a.preco });
    } else setF(volta);
    setVerMorada((n) => n + 1);
    if (!("placeId" in morada.origem && morada.origem.placeId)) void confirmarMorada(morada.origem.texto);
    return mesmo;
  };

  const valor = lerEuros(f.preco);
  const sugerido = cot?.sugerido ?? null;
  const pct = descontoPct(sugerido, valor);
  // 22/12: falta um preço que a tabela devia ter: «Preço por confirmar», sem venda nem link (1 pessoa num passeio, ou 5 ou mais, vai ao grupo)
  const semPreco = !!serv && !serv.transfer && !precoPorVer && !!cot && sugerido === null && !foraDaTabela(f.servico, f.pessoas);
  const comFormulario = modo === "completo" || !servTransfer || (tipo !== "transfer" && !!serv && tipoDe(f.servico) === tipo);
  const max = cat?.descontoMax ?? 15;
  const vaiAoGrupo = valor !== null && (sugerido === null || (!cat?.admin && pct > max));
  const falta = faltaNaVenda(final, servicos, hoje);
  const erroDe = (campo: string) => {
    const e = errosCampo.find((x) => x.campo === campo);
    return e ? textoCampo(e, f.servico) : undefined;
  };

  // 22/12: a mesa de cortesia, nos dois modos (só nos serviços em que o HUB-Central a permite)
  const mesaCortesia = serv?.cortesia === true ? <MesaCortesia f={f} hoje={hoje} muda={muda} erroDe={erroDe} /> : null;

  const confirmar = async () => {
    if (falta.length || ocupado || precoPorVer || semPreco || textoPode) return;
    setOcupado(true);
    void rever(); // ao mesmo tempo que a venda, para não atrasar: o link só sai com esta resposta
    setErro("");
    setErrosCampo([]);
    try {
      const r = await pedir<RespostaVenda>({ action: "crmVendaCriar", ref: c.ref, telefone, ...(c.lingua ? { lingua: c.lingua } : {}), ...corpoVenda(final, servicos) });
      bilhete.current = r.bilhete || "";
      setVenda(r.venda);
      setEnsaio(!!r.ensaio);
    } catch (e) {
      if (ehSessaoRecusada(e)) return;
      if (viagensDesligadas(e)) setPode("nao");
      const erros = e instanceof CrmErro && Array.isArray(e.resposta.erros) ? (e.resposta.erros as ErroCampoVenda[]) : [];
      if (erros.length) setErrosCampo(erros);
      setErro(erros.length && (jantar || erros.some((x) => x.campo.startsWith("cortesia"))) ? erros.map((x) => textoCampo(x, f.servico)).join(" ") : msgErro(e));
    } finally {
      setOcupado(false);
    }
  };

  // 08/12: «A preparar o link…» — o servidor ainda não conseguiu (a tranca do sistema): o ecrã tenta sozinho de 5 em 5 s, até 3 min
  const [aPreparar, setAPreparar] = useState(0);
  const pedidoLink = useRef(false);
  // 26/12: a sério o link sai sozinho, com o mesmo toque; o botão só aparece se ele não saiu
  const [linkFalhou, setLinkFalhou] = useState(false);
  // 08/12: o link sai do SITE (1–2 s): o bilhete assinado pelo servidor autoriza; sem ele (ou sem as variáveis na Vercel), o backend como antes
  const bilhete = useRef("");
  const linkAgora = useRef<LinkVenda | null>(null);
  linkAgora.current = link;
  const linkDoSite = async (v: Venda): Promise<boolean> => {
    if (!bilhete.current) return false;
    try {
      // 14/12: a nota do orçamento rápido vai com o link (o servidor confere-a outra vez); no modo completo, sem nota
      const n = modo === "rapido" && tipo === "transfer" ? notaParaLink(nota) : { nota: "", notaCliente: "" };
      const r = await pedir<RespostaLinkSite & { nota?: string }>({ action: "crmLinkCriar", bilhete: bilhete.current, ...(n.nota ? n : {}) });
      if (r.nota === "sem" || r.nota === "foi" || r.nota === "fora" || r.nota === "ja_havia_link") setNotaNoLink(r.nota);
      setLink({ url: r.url, expiraEm: r.expiraEm || "", carrinho: "", total: r.total ?? v.valor, sessao: r.sessao });
      setVenda({ ...v, estado: "link", curto: r.url, sessao: r.sessao });
      return true;
    } catch (e) {
      if (e instanceof CrmErro && linkSiteIndisponivel(e.motivo)) return false;
      throw e;
    }
  };
  const gerarLink = async () => {
    if (!venda || ocupado || pedidoLink.current) return;
    pedidoLink.current = true;
    setOcupado(true);
    setErro("");
    setLinkFalhou(false);
    try {
      if (!ensaio) {
        const r = revisto.current;
        const x = await (r && Date.now() - r.em < 60_000 ? r.p : rever());
        if (x !== "pode") {
          setPode(x === "nao" ? x : "nao-sei"); // uma venda a sério só tem link com um «pode» do servidor
          setAPreparar(0);
          setLinkFalhou(true);
          return;
        }
      }
      if (await linkDoSite(venda)) {
        setAPreparar(0);
        setEnvio({ estado: "", msg: "" });
        setCopiado(false);
        return;
      }
      const r = await pedir<RespostaLink>({ action: "crmVendaLink", venda: venda.id });
      setAPreparar(0);
      if (r.ensaio) {
        setEnsaio(true);
        setLink({ url: "", expiraEm: "", carrinho: "", total: venda.valor });
        setVenda({ ...venda, estado: "link" });
      } else {
        setLink({ url: r.url || "", expiraEm: r.expiraEm || "", carrinho: r.carrinho || "", total: r.total ?? null });
        if (r.venda) setVenda(r.venda);
      }
      setEnvio({ estado: "", msg: "" });
      setCopiado(false);
    } catch (e) {
      if (linkAPreparar(e)) setAPreparar((n) => n + 1);
      else {
        setAPreparar(0);
        setLinkFalhou(true);
        if (viagensDesligadas(e)) setPode("nao"); // o aviso já aparece aqui ao lado
        else if (!ehSessaoRecusada(e)) setErro(msgErro(e));
      }
    } finally {
      pedidoLink.current = false;
      setOcupado(false);
    }
  };
  const gerarLinkRef = useRef(gerarLink);
  gerarLinkRef.current = gerarLink;
  // a nova tentativa sozinha
  useEffect(() => {
    if (!aPreparar) return;
    if (aPreparar > LINK_TENTATIVAS) {
      setAPreparar(0);
      setLinkFalhou(true);
      setErro("O link está a demorar. Carregue em «Tentar gerar o link outra vez».");
      return;
    }
    const t = setTimeout(() => void gerarLinkRef.current(), VENDA_POLL_MS);
    return () => clearTimeout(t);
  }, [aPreparar]);
  // o link pedido logo que a venda fica aprovada (o servidor já o tem pré-gerado depois do «ok» do grupo), e também quando
  // o estado chega a «link» sem o link no ecrã (foi o servidor a criá-lo)
  const linkPedidoPara = useRef("");
  useEffect(() => {
    if (ensaio || !venda || link) return;
    // 08/12: o link curto que o site já criou (o ecrã foi recarregado): mostra-o sem pedir outro
    if (venda.estado === "link" && venda.curto) {
      setLink({ url: venda.curto, expiraEm: "", carrinho: "", total: venda.valor, sessao: venda.sessao });
      return;
    }
    if (venda.estado !== "aprovada" && venda.estado !== "link") return;
    const chave = `${venda.id}:${venda.estado}`;
    if (linkPedidoPara.current === chave) return;
    linkPedidoPara.current = chave;
    void gerarLinkRef.current();
  }, [ensaio, venda, link]);

  const enviar = async () => {
    if (!venda || envio.estado === "a-enviar") return;
    setEnvio({ estado: "a-enviar", msg: "" });
    try {
      const r = await pedir<RespostaEnviar>({ action: "crmVendaEnviar", venda: venda.id, ...(link?.sessao ? { sessao: link.sessao } : {}) });
      setEnvio({ estado: "enviado", msg: r.ensaio ? "Ensaio: a mensagem não foi enviada." : "Enviado pelo WhatsApp ✓" });
      if (r.venda) setVenda(r.venda);
    } catch (e) {
      if (ehSessaoRecusada(e)) return;
      const n = e instanceof CrmErro && typeof e.resposta.reenvios === "number" ? e.resposta.reenvios : null;
      setEnvio({ estado: "erro", msg: msgErro(e) + (n !== null && n > 0 ? ` (pode tentar mais ${n} vez${n === 1 ? "" : "es"})` : "") });
    }
  };

  const copiar = async () => {
    if (!link?.url) return;
    try {
      await navigator.clipboard.writeText(link.url);
      setCopiado(true);
    } catch {
      // sem acesso à área de transferência: o link fica seleccionado na caixa para copiar à mão
      linkEl.current?.focus();
      linkEl.current?.select();
    }
  };

  // «À espera…»: o estado de 5 em 5 s (a aprovação do grupo e o pagamento). Em ensaio não há nada para perguntar.
  const estadoAgora = venda?.estado;
  const vendaId = venda?.id;
  // 22/12: um pedido de cada vez (o servidor leva mais de 5 s a responder e as perguntas amontoavam-se)
  const aPerguntar = useRef(false);
  const perguntar = useCallback(async () => {
    if (!vendaId || aPerguntar.current) return;
    aPerguntar.current = true;
    try {
      const r = await pedir<RespostaEstado>({ action: "crmVendaEstado", venda: vendaId });
      bilhete.current = r.bilhete || "";
      const l = linkAgora.current;
      // uma resposta que saiu antes do pagamento nunca apaga o «✅ Pago» que a Stripe já confirmou
      const nova = r.venda;
      if (nova) setVenda((v) => (v && v.id === vendaId && v.estado === "paga" ? v : juntarVenda(nova, l?.sessao, l?.url)));
    } catch {
      /* a próxima volta tenta outra vez */
    } finally {
      aPerguntar.current = false;
    }
  }, [pedir, vendaId]);
  // 08/12: o link do site — o «✅ Pago» vem já da Stripe (o servidor sabe-o pelo aviso, uns segundos depois). 22/12: ao mesmo tempo que a
  // pergunta ao servidor, sem esperar por ela
  const aPerguntarPago = useRef(false);
  const perguntarPago = useCallback(async () => {
    const l = linkAgora.current;
    if (!vendaId || !l?.sessao || !bilhete.current || aPerguntarPago.current) return;
    aPerguntarPago.current = true;
    try {
      const p = await pedir<RespostaPagoSite>({ action: "crmLinkPago", bilhete: bilhete.current, sessao: l.sessao });
      if (p.pago) setVenda((v) => (v && v.id === vendaId ? { ...v, estado: "paga" } : v));
    } catch {
      /* fica para a próxima volta */
    } finally {
      aPerguntarPago.current = false;
    }
  }, [pedir, vendaId]);
  useEffect(() => {
    if (ensaio || !vendaId || (estadoAgora !== "espera" && estadoAgora !== "link" && estadoAgora !== "desconto_expirado")) return;
    const t = setInterval(() => {
      void perguntar();
      if (estadoAgora === "link") void perguntarPago();
    }, VENDA_POLL_MS);
    return () => clearInterval(t);
  }, [ensaio, vendaId, estadoAgora, perguntar, perguntarPago]);

  // 22/12: a venda ficou paga → o quadro dos ganhos volta a pedir (uma vez por venda)
  const pagaAvisada = useRef("");
  useEffect(() => {
    if (ensaio || !vendaId || estadoAgora !== "paga" || pagaAvisada.current === vendaId) return;
    pagaAvisada.current = vendaId;
    window.dispatchEvent(new Event(EVENTO_VENDA_PAGA));
  }, [ensaio, vendaId, estadoAgora]);

  // 08/12: o link expirou (a página curta avisou, ou passou a validade): fora com ele — o botão «Gerar outro link» pede o seguinte
  useEffect(() => {
    if (venda?.estado !== "expirada" || !link) return;
    setLink(null);
    setEnvio({ estado: "", msg: "" });
    setCopiado(false);
  }, [venda?.estado, link]);

  // 26/12: o formulário (alto) dá lugar ao resultado (baixo) e o ecrã ficava em «Como correu a chamada?». Uma vez por venda e outra
  // quando o link chega; se ela estiver a escrever noutro sítio, não se lhe tira o ecrã.
  const resultadoEl = useRef<HTMLDivElement>(null);
  const jaMostrado = useRef("");
  const comLink = !!link;
  useLayoutEffect(() => {
    const chave = vendaId ? `${vendaId}|${comLink}` : "";
    if (jaMostrado.current === chave) return;
    jaMostrado.current = chave;
    const a = document.activeElement;
    const aEscrever = !!a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && !resultadoEl.current?.closest("section")?.contains(a);
    if (chave && !aEscrever) resultadoEl.current?.scrollIntoView({ block: "start" });
  }, [vendaId, comLink]);

  const tentarVender = async () => {
    if (aRever) return;
    setARever(true);
    const x = await rever();
    setARever(false);
    if (x === "pode") setErro("");
    if (x === "pode" && venda?.estado === "aprovada" && !link) void gerarLinkRef.current();
  };

  const voltarAoFormulario = () => {
    setVenda(null);
    setLink(null);
    setEnvio({ estado: "", msg: "" });
    setErro("");
  };

  const aSairSozinho = !ensaio && venda?.estado === "aprovada" && !link && !linkFalhou;

  // antes da venda, no topo; depois, junto ao resultado (no topo ficava atrás da barra do dia)
  const avisoBloqueio =
    naoPode && !link && venda?.estado !== "paga" ? (
      <div data-testid="venda-bloqueada" role="alert" className="flex flex-col gap-3 rounded-xl border-2 border-[var(--erro)] bg-[var(--erro)]/10 p-3">
        <p className="flex items-start gap-2 text-base font-bold text-[var(--erro)]">
          <AlertTriangle aria-hidden className="mt-0.5 size-5 shrink-0" />
          {NAO_PODE_VENDER}
        </p>
        <button type="button" data-testid="venda-bloqueada-tentar" disabled={aRever} onClick={tentarVender} className={`${BOTAO_LINHA} self-start`}>
          {aRever ? "A verificar…" : "Tentar outra vez"}
        </button>
      </div>
    ) : null;

  // ── o ecrã ──
  return (
    <section data-testid="venda" aria-labelledby="t-venda" className={`${CARTAO} flex flex-col gap-4 border-[var(--ouro)]/40 p-4 sm:p-5`}>
      <div className="flex items-center justify-between gap-3">
        <h2 id="t-venda" className={ROTULO}>
          Fechar a venda {c.nome ? `· ${c.nome.split(" ")[0]}` : ""}
        </h2>
        {onFechar && (
          <button type="button" data-testid="venda-fechar" aria-label="Fechar" onClick={() => onFechar(!!venda)} className={`${BOTAO_PEQUENO} size-9 px-0`}>
            <X aria-hidden className="size-4" />
          </button>
        )}
      </div>

      {cat && cat.ensaio && (
        <p data-testid="venda-ensaio" role="status" className="rounded-lg bg-[var(--ouro-suave)] px-3 py-2 text-sm text-[var(--ouro)]">
          Ensaio: nada é criado na Stripe nem enviado ao cliente.
        </p>
      )}
      {!venda && avisoBloqueio}
      {erroCat && !naoPode && (
        <p role="alert" className="text-sm text-[var(--erro)]">
          {erroCat}
        </p>
      )}
      {!cat && !erroCat && <p className="text-sm text-[var(--fraco)]">A carregar os serviços…</p>}

      {cat && !venda && servTransfer && (
        <div role="group" aria-label="O modo" className="grid grid-cols-2 gap-1 rounded-full border border-[var(--linha)] bg-white/[0.03] p-1 text-sm font-bold">
          {(["rapido", "completo"] as const).map((m) => (
            <button key={m} type="button" data-testid={`venda-modo-${m}`} aria-pressed={modo === m} onClick={() => {
                // 22/12: o Rápido abre no botão do serviço que já estava escolhido, sem perder o que está escrito
                if (m === "rapido" && modo !== "rapido") {
                  const t = f.servico ? tipoDe(f.servico) : "transfer";
                  setTipo(t);
                  if (t === "transfer" && f.servico !== servTransfer.codigo) escolherServico(servTransfer);
                }
                setModo(m);
              }} className={`h-9 rounded-full ${modo === m ? "bg-[var(--ouro)] text-[#0a0a0a]" : "text-[var(--fraco)]"}`}>
              {m === "rapido" ? "Rápido" : "Completo"}
            </button>
          ))}
        </div>
      )}

      {cat && !venda && modo === "rapido" && servTransfer && (
        <div role="group" aria-label="O que quer o cliente" className="grid grid-cols-4 gap-1.5">
          {TIPOS.map(({ tipo: t, texto }) => {
            const Icone = { transfer: CarFront, jantar: UtensilsCrossed, passeio: MapPinned, outro: Ellipsis }[t];
            return (
              <button key={t} type="button" data-testid={`tipo-${t}`} aria-pressed={tipo === t} onClick={() => escolherTipo(t)} className={`${BOTAO_LINHA} h-16 flex-col gap-1 px-0 text-sm font-bold ${ESCOLHA(tipo === t)}`}>
                <Icone aria-hidden className="size-5" />
                {texto}
              </button>
            );
          })}
        </div>
      )}

      {cat && !venda && modo === "rapido" && servTransfer && tipo !== "transfer" && (
        <>
          {tipo === "passeio" && <Numero rotulo="Pessoas" valor={f.pessoas} min={1} max={MAX_PAX} onValor={mudaPessoas} testid="venda-pessoas" />}
          <OpcoesServico
            tipo={tipo}
            opcoes={opcoesDoTipo(tipo, servicos)}
            pessoas={f.pessoas}
            escolhido={tipoDe(f.servico) === tipo ? f.servico : ""}
            precoEscolhido={precoPorVer ? undefined : sugerido}
            falhou={cotFalhou}
            pedir={pedir}
            onEscolher={(s) => f.servico !== s.codigo && escolherServico(s)}
          />
        </>
      )}

      {cat && !venda && modo === "rapido" && servTransfer && tipo === "transfer" && (
        <OrcamentoRapido
          f={f}
          muda={muda}
          hoje={hoje}
          cat={cat}
          cot={cot}
          setPrecoEditado={setPrecoEditado}
          pedir={pedir}
          nota={nota}
          setNota={setNota}
          confirmar={confirmar}
          ocupado={ocupado}
          falta={falta}
          erro={erro}
          preencher={preenchido}
          morada={mudouMorada ? morada!.origem.texto : ""}
          verMorada={verMorada}
          confirmarMorada={confirmarMorada}
          voltarMorada={voltarMorada}
          textoPode={textoPode}
          precoPorVer={precoPorVer}
          cotFalhou={cotFalhou}
          tentarPreco={tentarPreco}
          mesaCortesia={mesaCortesia}
        />
      )}

      {cat && !venda && comFormulario && (
        <>
          <fieldset hidden={modo === "rapido" && !!servTransfer}>
            <legend className="mb-2 text-sm font-semibold">O serviço</legend>
            <div className="flex flex-col gap-2">
              {servicos.map((s) => (
                <button
                  key={s.codigo}
                  type="button"
                  data-testid={`servico-${s.codigo}`}
                  aria-pressed={f.servico === s.codigo}
                  onClick={() => f.servico !== s.codigo && escolherServico(s)}
                  className={`${BOTAO_LINHA} justify-start border text-left text-sm font-medium ${ESCOLHA(f.servico === s.codigo)}`}
                >
                  {f.servico === s.codigo && <Check aria-hidden className="size-4" />}
                  {s.nome}
                </button>
              ))}
            </div>
          </fieldset>

          {serv && (
            <>
              {(comMoradas || jantar) && (
                <div className="flex flex-col gap-3">
                  {comMoradas && (
                    <LugarCampo
                      key={`origem${verMorada}`}
                      id="origem"
                      rotulo="Recolha"
                      valor={f.origem}
                      onEscolher={(l, a) => muda({ origem: l, origemAero: a })}
                      erro={erroDe("origem")}
                      {...(serv.transfer ? {} : { exemplo: "Hotel ou morada", dica: "Escolha a sugestão do Google, se aparecer." })}
                    />
                  )}
                  {comMoradas && mudouMorada && <VoltarMorada texto={morada!.origem.texto} onClick={voltarMorada} />}
                  <LugarCampo
                    key={jantar ? "restaurante" : passeio ? f.servico : "destino"}
                    id="destino"
                    rotulo={jantar ? "Restaurante" : "Destino"}
                    semAtalho={jantar || passeio}
                    valor={f.destino}
                    onEscolher={(l, a) => muda({ destino: l, destinoAero: a })}
                    erro={erroDe("destino")}
                    {...(jantar ? { exemplo: "Nome do restaurante", dica: "Escolha a sugestão do Google, se aparecer." } : passeio ? { dica: "Preenchido pelo passeio." } : {})}
                  />
                  {serv.transfer && (
                    <p data-testid="venda-sentido" className="text-sm text-[var(--fraco)]">
                      {SENTIDO_TXT[sentido]}
                    </p>
                  )}
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                <label className="flex flex-col gap-1 text-sm font-semibold">
                  Dia
                  <input type="date" data-testid="venda-data" min={hoje} value={f.data} onChange={(e) => muda({ data: e.target.value })} className={`${CAMPO} h-11`} />
                </label>
                <label className="flex flex-col gap-1 text-sm font-semibold">
                  {jantar ? "Hora da mesa" : sentido === "chegada" && serv.transfer ? "Hora de aterragem" : "Hora de recolha"}
                  {jantar ? (
                    <SeletorHora valor={f.horaMesa} onValor={(h) => muda({ horaMesa: h })} testid="venda-hora-mesa" />
                  ) : (
                    <SeletorHora valor={f.hora} onValor={(h) => muda({ hora: h })} testid="venda-hora" />
                  )}
                </label>
              </div>
              {erroDe("horaMesa") && (
                <p role="alert" className="text-xs text-[var(--erro)]">
                  {erroDe("horaMesa")}
                </p>
              )}
              {jantar && comMoradas && (
                <div className="flex flex-col gap-1">
                  <label className="flex flex-col gap-1 text-sm font-semibold">
                    Hora de recolha
                    <SeletorHora valor={final.hora} onValor={(h) => muda({ hora: h, recolhaManual: !!h })} testid="venda-hora" />
                  </label>
                  {antesDaMesa !== null && antesDaMesa <= 0 ? (
                    <p role="alert" data-testid="venda-recolha-dica" className="text-xs text-[var(--erro)]">
                      {textoCampo({ campo: "hora", motivo: "depois_da_mesa" })}
                    </p>
                  ) : (
                    <p data-testid="venda-recolha-dica" className="text-xs text-[var(--fraco)]">
                      {f.recolhaManual
                        ? `Escolhida por si: ${antesDaMesa === null ? "falta a hora da mesa" : `${antesDaMesa} minutos antes da mesa`}.`
                        : antesDaMesa !== null
                          ? `Sugerida: ${antesDaMesa} minutos antes da mesa. Pode mudar.`
                          : !f.horaMesa
                            ? "Escolha primeiro a hora da mesa."
                            : cotDe.recolha !== recolhaDe && !cotFalhou
                              ? "A calcular a hora de recolha…"
                              : "Escolha a hora de recolha."}
                    </p>
                  )}
                </div>
              )}
              {erroDe("hora") && !(antesDaMesa !== null && antesDaMesa <= 0) && (
                <p role="alert" className="text-xs text-[var(--erro)]">
                  {erroDe("hora")}
                </p>
              )}
              {erroDe("data") && (
                <p role="alert" className="text-xs text-[var(--erro)]">
                  {erroDe("data")}
                </p>
              )}

              {comVoo && (
                <label className="flex flex-col gap-1 text-sm font-semibold">
                  Voo
                  <input data-testid="venda-voo" value={f.voo} maxLength={12} placeholder="TP1234" onChange={(e) => muda({ voo: e.target.value.toUpperCase() })} className={`${CAMPO} h-11`} />
                </label>
              )}

              <div className="flex flex-col gap-2">
                {!(modo === "rapido" && servTransfer && tipo === "passeio") && <Numero rotulo="Pessoas" valor={f.pessoas} min={1} max={MAX_PAX} onValor={mudaPessoas} testid="venda-pessoas" />}
                {comMoradas && (
                  <>
                    <Numero rotulo="Malas grandes" valor={f.malasGrandes} min={0} max={MAX_MALAS} onValor={(n) => muda({ malasGrandes: n })} testid="venda-malas" />
                    <Numero rotulo="Malas de cabine" valor={f.malasCabine} min={0} max={MAX_MALAS} onValor={(n) => muda({ malasCabine: n })} testid="venda-cabine" />
                  </>
                )}
                <Numero
                  rotulo="Crianças"
                  valor={f.criancas.length}
                  min={0}
                  max={Math.max(0, f.pessoas - 1)}
                  onValor={(n) => muda({ criancas: n > f.criancas.length ? [...f.criancas, 5] : f.criancas.slice(0, n) })}
                  testid="venda-criancas"
                />
                {f.criancas.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {f.criancas.map((idade, i) => (
                      <label key={i} className="flex items-center gap-1.5 text-sm text-[var(--fraco)]">
                        Idade {i + 1}
                        <select
                          data-testid={`venda-idade-${i}`}
                          value={idade}
                          onChange={(e) => muda({ criancas: f.criancas.map((x, j) => (j === i ? Number(e.target.value) : x)) })}
                          className={`${CAMPO} h-10 w-20`}
                        >
                          {Array.from({ length: 18 }, (_, n) => (
                            <option key={n} value={n}>
                              {n}
                            </option>
                          ))}
                        </select>
                      </label>
                    ))}
                  </div>
                )}
              </div>

              {mesaCortesia}

              <label className="flex flex-col gap-1 text-sm font-semibold">
                Nome completo do cliente
                <input data-testid="venda-nome" value={f.nome} maxLength={80} onChange={(e) => muda({ nome: e.target.value })} className={`${CAMPO} h-11`} />
                {erroDe("nome") && <span className="text-xs font-normal text-[var(--erro)]">{erroDe("nome")}</span>}
              </label>

              <div data-testid="venda-preco-caixa" className="flex flex-col gap-2 rounded-lg bg-[var(--elevado)] p-3">
                <p data-testid="venda-tabela" className="text-sm text-[var(--fraco)]">
                  {precoPorVer ? (cotFalhou ? "Não consegui ver o preço da tabela." : "A procurar o preço…") : sugerido !== null ? `Preço da tabela: ${eur(sugerido)}${cot?.regra && cot.regra !== "tabela" ? ` (${cot.regra})` : ""}` : semPreco ? "Preço por confirmar" : cot ? "Sem preço na tabela: escreva o preço (vai ao grupo HUB Preços)." : "A procurar o preço…"}
                </p>
                {precoPorVer && cotFalhou && (
                  <button type="button" data-testid="venda-preco-outra-vez" onClick={tentarPreco} className={`${BOTAO_PEQUENO} self-start`}>
                    Tentar outra vez
                  </button>
                )}
                {semPreco && <p className="text-sm text-[var(--ouro)]">Falta este preço na tabela. Fale com a equipa: sem preço não se gera o link.</p>}
                <label className={`flex items-center gap-2 text-sm font-semibold ${semPreco ? "hidden" : ""}`}>
                  Preço
                  <input
                    data-testid="venda-preco"
                    inputMode="decimal"
                    value={precoPorVer && !precoEditado ? "" : f.preco}
                    onBlur={() => !f.preco.trim() && !precoPorVer && sugerido !== null && muda({ preco: String(sugerido).replace(".", ",") })}
                    onChange={(e) => {
                      muda({ preco: e.target.value });
                      setPrecoEditado(!!e.target.value.trim());
                    }}
                    className={`${CAMPO} h-11 w-28 text-right`}
                  />
                  €
                </label>
                {pct > 0 && !precoPorVer && (
                  <p data-testid="venda-desconto" className="text-sm">
                    Desconto: {String(pct).replace(".", ",")} % <span className="text-[var(--fraco)]">(o seu máximo: {max} %)</span>
                  </p>
                )}
                {vaiAoGrupo && !precoPorVer && !semPreco && (
                  <p data-testid="venda-aviso-aprovacao" className="text-sm text-[var(--ouro)]">
                    {sugerido === null ? "Sem preço na tabela" : "Acima do seu máximo"}: o pedido vai ao grupo HUB Preços e o link só sai depois de aprovado.
                  </p>
                )}
                {comVoo && !f.voo.trim() && <p className="text-xs text-[var(--fraco)]">Falta o número do voo (pode seguir; o posto completa).</p>}
                {cot?.avisos.includes("viatura_a_confirmar") && serv.transfer && <p className="text-xs text-[var(--fraco)]">Mais de 4 pessoas ou 4 malas grandes: a viatura é a confirmar.</p>}
              </div>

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
              <button type="button" data-testid="venda-confirmar" disabled={!!falta.length || ocupado || precoPorVer || semPreco || valor === null || !!textoPode} onClick={confirmar} className={`${BOTAO_OURO} h-12 w-full font-bold`}>
                {ocupado ? "A confirmar…" : textoPode ? textoPode : precoPorVer ? (cotFalhou ? "Falta o preço da tabela" : "A confirmar o preço…") : semPreco ? "Preço por confirmar" : vaiAoGrupo ? "Pedir aprovação" : modo === "rapido" && servTransfer ? "Gerar o link ›" : "Confirmar a venda"}
              </button>
            </>
          )}
        </>
      )}

      {venda && (
        <div ref={resultadoEl} data-testid="venda-resultado" className="crm-abaixo-da-barra flex flex-col gap-3">
          <div className="rounded-lg bg-[var(--elevado)] p-3">
            <p className="text-sm text-[var(--fraco)]">{venda.resumo}</p>
            <p className="mt-1 text-lg font-bold">
              {eur(venda.valor)}
              {venda.desconto > 0 && <span className="ml-2 text-sm font-normal text-[var(--fraco)]">({String(venda.desconto).replace(".", ",")} % de desconto)</span>}
            </p>
            {venda.id !== "ENSAIO" && <p className="crm-mono text-xs text-[var(--fraco)]">{venda.id}{link?.carrinho ? ` · ${link.carrinho}` : ""}</p>}
            <ResumoMesa venda={venda} />
          </div>

          <p data-testid="venda-estado" role="status" aria-live="polite" className={`text-base font-semibold ${venda.estado === "paga" ? "text-[var(--ouro)]" : ""}`}>
            {(venda.estado === "espera" || venda.estado === "link" || aSairSozinho) && (
              <span className="mr-2 inline-block size-4 animate-spin rounded-full border-2 border-[var(--linha)] border-t-[var(--ouro)] align-[-2px]" aria-hidden />
            )}
            {aSairSozinho || ((venda.estado === "aprovada" || venda.estado === "link") && !link && (ocupado || aPreparar)) ? "Aprovada. A preparar o link…" : venda.estado === "aprovada" && !link ? !ensaio ? "O link não foi gerado." : "Aprovada. Gere o link de pagamento." : ESTADO_TXT[venda.estado]}
          </p>

          {avisoBloqueio}

          {venda.estado === "espera" && ensaio && (
            <button type="button" data-testid="venda-simular-aprovacao" onClick={() => setVenda({ ...venda, estado: "aprovada", aprovadoPor: "ensaio" })} className={BOTAO_LINHA}>
              Simular aprovação (ensaio)
            </button>
          )}

          {venda.estado === "recusada" && (
            <button type="button" data-testid="venda-mudar" onClick={voltarAoFormulario} className={BOTAO_LINHA}>
              Mudar o preço
            </button>
          )}

          {(venda.estado === "expirada" || (venda.estado === "aprovada" && !aSairSozinho)) && (ensaio || !naoPode) && (
            <button type="button" data-testid="venda-gerar-link" disabled={ocupado || aPreparar > 0} onClick={gerarLink} className={`${BOTAO_OURO} h-12 font-bold`}>
              <CreditCard aria-hidden className="size-5" />
              {ocupado || aPreparar > 0 ? "A preparar o link…" : venda.estado === "expirada" ? "Gerar outro link" : ensaio ? "Gerar link de pagamento" : "Tentar gerar o link outra vez"}
            </button>
          )}

          {venda.estado === "link" && link && (
            <div className="flex flex-col gap-2">
              {ensaio ? (
                <p data-testid="venda-link-ensaio" className="text-sm text-[var(--fraco)]">
                  Ensaio: nenhum link foi criado na Stripe.
                </p>
              ) : (
                <input
                  ref={linkEl}
                  readOnly
                  data-testid="venda-link"
                  value={link.url}
                  onFocus={(e) => e.target.select()}
                  className={`${CAMPO} crm-mono h-10 text-xs`}
                  aria-label="O link de pagamento"
                />
              )}
              <div className="grid grid-cols-2 gap-2">
                {cat?.envio !== "nada" || ensaio ? (
                  <button type="button" data-testid="venda-enviar" disabled={envio.estado === "a-enviar" || envio.estado === "enviado"} onClick={enviar} className={BOTAO_OURO}>
                    <Send aria-hidden className="size-4" />
                    {envio.estado === "a-enviar" ? "A enviar…" : "Enviar pelo WhatsApp"}
                  </button>
                ) : (
                  <p className="text-xs text-[var(--fraco)]">O envio pelo WhatsApp está desligado: use «Copiar link».</p>
                )}
                <button type="button" data-testid="venda-copiar" disabled={!link.url} onClick={copiar} className={BOTAO_LINHA}>
                  <Copy aria-hidden className="size-4" />
                  {copiado ? "Copiado ✓" : "Copiar link"}
                </button>
              </div>
              {envio.msg && (
                <p data-testid="venda-envio" role={envio.estado === "erro" ? "alert" : "status"} className={`text-sm ${envio.estado === "erro" ? "text-[var(--erro)]" : "text-[var(--fraco)]"}`}>
                  {envio.msg}
                </p>
              )}
              {link.expiraEm && <p className="text-xs text-[var(--fraco)]">O link vale até {link.expiraEm.slice(8, 10)}/{link.expiraEm.slice(5, 7)} às {link.expiraEm.slice(11, 16)}.</p>}
              {link.sessao && venda.desconto > 0 && (
                <p data-testid="venda-prazo-desconto" className="text-xs text-[var(--fraco)]">O desconto só vale até às 23:59 de hoje; depois, o link pede o preço da tabela.</p>
              )}
              {ensaio && (
                <button type="button" data-testid="venda-simular-pago" onClick={() => setVenda({ ...venda, estado: "paga" })} className={BOTAO_LINHA}>
                  Simular pago (ensaio)
                </button>
              )}
            </div>
          )}

          {notaNoLink === "fora" && (
            <p data-testid="venda-nota-fora" role="status" className="text-sm text-[var(--ouro)]">
              A nota não passou na verificação final e não vai na página do cliente. O orçamento segue sem ela.
            </p>
          )}
          {notaNoLink === "ja_havia_link" && (
            <p data-testid="venda-nota-ja" role="status" className="text-xs text-[var(--fraco)]">
              Este link já existia: fica a nota que foi com ele.
            </p>
          )}

          {venda.estado === "paga" && (
            <div data-testid="venda-pago" className="crm-celebrar rounded-lg border border-[var(--ouro)]/50 bg-[var(--ouro-suave)] p-4 text-center">
              <p className="text-2xl font-bold text-[var(--ouro)]">✅ Pago</p>
              <p className="mt-1 text-sm text-[var(--fraco)]">
                {ensaio ? "Ensaio: nada foi cobrado nem criado." : serv && serv.viagens === 0 && !serv.transfer ? "O posto já sabe e trata do resto." : "A viagem entra na Central nos próximos minutos."}
              </p>
            </div>
          )}

          {erro && (
            <p role="alert" data-testid="venda-erro" className="text-sm text-[var(--erro)]">
              {erro}
            </p>
          )}
        </div>
      )}
    </section>
  );
}

// ── «+ Novo cliente» ─────────────────────────────────────────────

const LINGUAS_NOVO = ["PT", "EN", "ES", "FR", "IT"] as const;
/** PURA: a língua pelo indicativo, para começar escolhida: a mesma tabela do backend (20/12: +55 português, América Latina
 *  espanhol, África francófona francês…; src/lib/crm/indicativos.ts). A assistente pode sempre trocar no botão. */
export function linguaPeloIndicativo(tel: string): string {
  return linguaPorIndicativo(tel);
}

export function NovoCliente({ pedir, onFechar, onOutro }: { pedir: Pedir; onFechar: (temVenda: boolean) => void; /** 22/12: começar com outro cliente (este ecrã guarda o que está escrito) */ onOutro: () => void }) {
  const [nome, setNome] = useState("");
  const [tel, setTel] = useState("+");
  const [lingua, setLingua] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");
  const [cliente, setCliente] = useState<ClienteVenda | null>(null);
  const digitos = tel.replace(/\D/g, "").replace(/^00/, "");
  const telOk = /^\s*(\+|00)[1-9][\d\s().-]{7,18}$/.test(tel) && digitos.length >= 8 && digitos.length <= 15;
  const L = lingua || linguaPeloIndicativo(tel);
  const pode = nome.trim().length >= 2 && telOk && !ocupado;

  const criar = async () => {
    if (!pode) return;
    setOcupado(true);
    setErro("");
    try {
      const r = await pedir<RespostaNovoCliente>({ action: "crmNovoCliente", nome: nome.trim(), telefone: `+${digitos}`, lingua: L });
      if (r.existe) setAviso("Este número já é cliente: abrimos a ficha dele.");
      setCliente({ ref: String(r.ref || r.cliente?.ref || `TEL-${digitos.slice(-9)}`), nome: nome.trim(), telefone: digitos, lingua: L });
    } catch (e) {
      if (!ehSessaoRecusada(e)) setErro(msgErro(e));
    } finally {
      setOcupado(false);
    }
  };

  if (cliente)
    return (
      <div className="flex flex-col gap-3">
        {aviso && (
          <p role="status" data-testid="novo-existe" className="text-sm text-[var(--fraco)]">
            {aviso}
          </p>
        )}
        <button type="button" data-testid="novo-outro" onClick={onOutro} className={`${BOTAO_PEQUENO} self-end`}>
          <UserPlus aria-hidden className="size-4" /> Outro cliente novo
        </button>
        <FecharVenda cliente={cliente} pedir={pedir} onFechar={onFechar} />
      </div>
    );

  return (
    <section data-testid="novo-cliente" aria-labelledby="t-novo" className={`${CARTAO} flex flex-col gap-3 p-4 sm:p-5`}>
      <div className="flex items-center justify-between gap-3">
        <h2 id="t-novo" className={ROTULO}>
          Novo cliente
        </h2>
        <button type="button" data-testid="novo-fechar" aria-label="Fechar" onClick={() => onFechar(false)} className={`${BOTAO_PEQUENO} size-9 px-0`}>
          <X aria-hidden className="size-4" />
        </button>
      </div>
      <label className="flex flex-col gap-1 text-sm font-semibold">
        Nome completo
        <input data-testid="novo-nome" value={nome} maxLength={80} autoComplete="off" onChange={(e) => setNome(e.target.value)} className={`${CAMPO} h-11`} />
      </label>
      <label className="flex flex-col gap-1 text-sm font-semibold">
        Telefone com indicativo
        <input
          data-testid="novo-telefone"
          type="tel"
          inputMode="tel"
          value={tel}
          placeholder="+44 7700 900123"
          autoComplete="off"
          onChange={(e) => setTel(e.target.value)}
          className={`${CAMPO} h-11`}
        />
        {tel.length > 4 && !telOk && <span className="text-xs font-normal text-[var(--erro)]">Comece por + e o indicativo do país (ex.: +44, +351).</span>}
      </label>
      <fieldset>
        <legend className="mb-2 text-sm font-semibold">Língua</legend>
        <div className="grid grid-cols-5 gap-1.5">
          {LINGUAS_NOVO.map((x) => (
            <button key={x} type="button" data-testid={`novo-lingua-${x}`} aria-pressed={L === x} onClick={() => setLingua(x)} className={`${BOTAO_LINHA} h-10 px-0 text-sm ${ESCOLHA(L === x)}`}>
              {x}
            </button>
          ))}
        </div>
      </fieldset>
      {erro && (
        <p role="alert" data-testid="novo-erro" className="text-sm text-[var(--erro)]">
          {erro}
        </p>
      )}
      <button type="button" data-testid="novo-criar" disabled={!pode} onClick={criar} className={`${BOTAO_OURO} h-12 font-bold`}>
        <UserPlus aria-hidden className="size-5" />
        {ocupado ? "A criar…" : "Continuar para a venda"}
      </button>
    </section>
  );
}
