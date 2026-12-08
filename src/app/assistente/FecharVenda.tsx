"use client";

// 07/12 — fechar a venda DURANTE a chamada, sem passar pelo posto (CRM_VENDA.js · docs/2026-12-07-crm-venda.md).
// No cartão do cliente (depois de «Comprou» ou «Interessado») ou num cliente novo: o serviço, o dia, a hora, as moradas (o Google,
// como na gaveta do site), as pessoas, as malas, as crianças, o voo e o preço (o da tabela; a assistente pode dar até ao seu máximo de
// desconto; acima disso, ou sem preço na tabela, o pedido vai ao grupo «HUB Preços» e o link só sai depois de aprovado). Depois:
// «Gerar link» (a sessão de pagamento da Stripe), «Enviar pelo WhatsApp» ou «Copiar link», e o ecrã «À espera do pagamento…» muda
// sozinho para «✅ Pago». Em ensaio nada é criado nem enviado: os botões «Simular … (ensaio)» mostram o resto do caminho.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, Copy, CreditCard, Minus, Plus, Send, UserPlus, X } from "lucide-react";
import { CrmErro, ehSessaoRecusada, hojeLisboa, type RespostaBase } from "@/lib/crm/crm";
import { useGoogleMaps } from "@/hooks/useGoogleMaps";
import { CAMPOS_GOOGLE, ehAeroporto, escolhaDoSitio, procurarSitio, type SitioGoogle } from "@/lib/reserva/google";
import {
  ESTADO_TXT,
  LINK_TENTATIVAS,
  MAX_MALAS,
  MAX_PAX,
  SENTIDO_TXT,
  VENDA_POLL_MS,
  corpoVenda,
  descontoPct,
  eur,
  faltaNaVenda,
  lerEuros,
  juntarVenda,
  linkAPreparar,
  linkSiteIndisponivel,
  sentidoDe,
  telefoneComIndicativo,
  textoCampo,
  type ErroCampoVenda,
  type FormVenda,
  type LugarVenda,
  type RespostaCotar,
  type RespostaEnviar,
  type RespostaEstado,
  type RespostaLink,
  type RespostaLinkSite,
  type RespostaPagoSite,
  type RespostaNovoCliente,
  type RespostaServicos,
  type RespostaVenda,
  type Venda,
} from "@/lib/crm/venda";
import { BOTAO_LINHA, BOTAO_OURO, BOTAO_PEQUENO, CAMPO, CARTAO, ESCOLHA, ROTULO } from "./estilo";

type Pedir = <T extends RespostaBase>(corpo: Record<string, unknown>) => Promise<T>;

export interface ClienteVenda {
  ref: string;
  nome: string;
  /** só algarismos (o do cartão); com indicativo quando tem mais de 9 */
  telefone: string;
  /** a língua escolhida no cliente novo (senão o servidor usa a da ficha ou a do indicativo) */
  lingua?: string;
}

const msgErro = (e: unknown) => (e instanceof CrmErro ? e.message : "Erro no sistema.");

// ── O campo de morada (o Google, como na gaveta do site) ─────────

type AC = { addListener: (e: string, cb: () => void) => void; getPlace: () => SitioGoogle };
type GM = { maps: { places?: { Autocomplete: new (el: HTMLInputElement, o: Record<string, unknown>) => AC }; event: { clearInstanceListeners: (i: unknown) => void } } };
const LISBOA_BIAS = { north: 39.17, south: 38.27, east: -8.56, west: -9.72 };

function LugarCampo({
  id,
  rotulo,
  valor,
  onEscolher,
  erro,
}: {
  id: "origem" | "destino";
  rotulo: string;
  valor: LugarVenda | null;
  onEscolher: (l: LugarVenda | null, aeroporto: boolean) => void;
  erro?: string;
}) {
  const google = useGoogleMaps();
  const el = useRef<HTMLInputElement>(null);
  const [texto, setTexto] = useState(valor?.texto || "");
  const [aProcurar, setAProcurar] = useState(false);
  const fim = useRef(onEscolher);
  useEffect(() => {
    fim.current = onEscolher;
  });

  useEffect(() => {
    if (!google || !el.current) return;
    const gm = (window as unknown as { google?: GM }).google;
    if (!gm?.maps?.places) return;
    const ac = new gm.maps.places.Autocomplete(el.current, {
      types: ["establishment", "geocode"],
      componentRestrictions: { country: "pt" },
      bounds: LISBOA_BIAS,
      strictBounds: false,
      fields: CAMPOS_GOOGLE,
    });
    ac.addListener("place_changed", () => {
      const t = el.current?.value || "";
      const e = escolhaDoSitio(ac.getPlace(), t);
      setTexto(e?.lugar.texto || t);
      fim.current(e ? e.lugar : t.trim() ? { texto: t.trim() } : null, e ? e.aeroporto : ehAeroporto(t));
    });
    return () => gm.maps.event.clearInstanceListeners(ac);
  }, [google]);

  const aeroporto = async () => {
    const t = "Aeroporto de Lisboa";
    setTexto(t);
    setAProcurar(true);
    fim.current({ texto: t }, true);
    const e = await procurarSitio("Aeroporto Humberto Delgado Lisboa", t);
    setAProcurar(false);
    if (e) fim.current(e.lugar, true);
  };

  const confirmado = !!valor && "placeId" in valor && !!valor.placeId;
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={`venda-${id}`} className="text-sm font-semibold">
          {rotulo}
        </label>
        <button type="button" data-testid={`pastilha-aeroporto-${id}`} onClick={aeroporto} className={`${BOTAO_PEQUENO} h-8 text-xs`}>
          ✈️ Aeroporto
        </button>
      </div>
      <input
        ref={el}
        id={`venda-${id}`}
        data-testid={`lugar-${id}`}
        value={texto}
        autoComplete="off"
        placeholder="Hotel, morada ou restaurante"
        onChange={(e) => {
          const t = e.target.value;
          setTexto(t);
          // escrito à mão (sem escolher no Google): segue só o texto — sem preço automático pelas zonas
          onEscolher(t.trim() ? { texto: t.trim() } : null, ehAeroporto(t));
        }}
        className={`${CAMPO} h-11`}
      />
      {erro ? (
        <p role="alert" className="text-xs text-[var(--erro)]">
          {erro}
        </p>
      ) : aProcurar ? (
        <p className="text-xs text-[var(--fraco)]">A confirmar no Google…</p>
      ) : texto.trim() ? (
        <p data-testid={`lugar-${id}-estado`} className="text-xs text-[var(--fraco)]">
          {confirmado ? "📍 Confirmado no Google" : "Escolha uma sugestão do Google para o preço automático."}
        </p>
      ) : null}
    </div>
  );
}

// ── Um número com − e + (pessoas, malas) ─────────────────────────

function Numero({ rotulo, valor, min, max, onValor, testid }: { rotulo: string; valor: number; min: number; max: number; onValor: (n: number) => void; testid: string }) {
  return (
    <div className="flex items-center justify-between gap-2 rounded-lg border border-[var(--linha)] bg-white/[0.03] px-3 py-1.5">
      <span className="text-sm">{rotulo}</span>
      <div className="flex items-center gap-2">
        <button type="button" aria-label={`Menos ${rotulo.toLowerCase()}`} data-testid={`${testid}-menos`} disabled={valor <= min} onClick={() => onValor(valor - 1)} className={`${BOTAO_PEQUENO} size-9 px-0`}>
          <Minus aria-hidden className="size-4" />
        </button>
        <span data-testid={testid} className="crm-mono w-6 text-center text-base font-semibold">
          {valor}
        </span>
        <button type="button" aria-label={`Mais ${rotulo.toLowerCase()}`} data-testid={`${testid}-mais`} disabled={valor >= max} onClick={() => onValor(valor + 1)} className={`${BOTAO_PEQUENO} size-9 px-0`}>
          <Plus aria-hidden className="size-4" />
        </button>
      </div>
    </div>
  );
}

// ── Fechar a venda ───────────────────────────────────────────────

const formVazio = (nome: string): FormVenda => ({
  servico: "",
  data: "",
  hora: "",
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
});

interface LinkVenda {
  url: string;
  expiraEm: string;
  carrinho: string;
  total: number | null;
  /** 08/12: a sessão da Stripe do link que saiu do site */
  sessao?: string;
}

export function FecharVenda({ cliente: c, pedir, onFechar }: { cliente: ClienteVenda; pedir: Pedir; onFechar?: () => void }) {
  const hoje = hojeLisboa();
  const [cat, setCat] = useState<RespostaServicos | null>(null);
  const [erroCat, setErroCat] = useState("");
  const [f, setF] = useState<FormVenda>(() => formVazio(c.nome || ""));
  const [precoEditado, setPrecoEditado] = useState(false);
  const [cot, setCot] = useState<RespostaCotar | null>(null);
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

  // os serviços, o desconto máximo e os interruptores deste cliente
  useEffect(() => {
    let vivo = true;
    pedir<RespostaServicos>({ action: "crmVendaServicos", ref: c.ref, telefone })
      .then((r) => vivo && setCat(r))
      .catch((e) => vivo && !ehSessaoRecusada(e) && setErroCat(msgErro(e)));
    return () => {
      vivo = false;
    };
  }, [pedir, c.ref, telefone]);

  const servicos = useMemo(() => cat?.servicos || [], [cat]);
  const serv = servicos.find((s) => s.codigo === f.servico);
  const comMoradas = !!serv && (serv.transfer || serv.viagens > 0);
  const sentido = sentidoDe(f.origemAero, f.destinoAero);
  const comVoo = !!serv?.transfer && sentido !== "entre_moradas";

  // a cotação (o preço da tabela): sem o preço escrito, para que o preço posto pela tabela não volte a pedir outra
  const corpoCotar = useMemo(() => {
    if (!f.servico) return "";
    const o = corpoVenda(precoEditado ? f : { ...f, preco: "" }, servicos);
    return JSON.stringify(o);
  }, [f, precoEditado, servicos]);
  useEffect(() => {
    if (!corpoCotar || venda) return;
    let vivo = true;
    const t = setTimeout(() => {
      pedir<RespostaCotar>({ action: "crmVendaCotar", ...JSON.parse(corpoCotar) })
        .then((r) => {
          if (!vivo) return;
          setCot(r);
          if (!precoEditado) setF((x) => ({ ...x, preco: r.sugerido === null ? "" : String(r.sugerido).replace(".", ",") }));
        })
        .catch(() => {});
    }, 600);
    return () => {
      vivo = false;
      clearTimeout(t);
    };
  }, [corpoCotar, pedir, precoEditado, venda]);

  const valor = lerEuros(f.preco);
  const sugerido = cot?.sugerido ?? null;
  const pct = descontoPct(sugerido, valor);
  const max = cat?.descontoMax ?? 15;
  const vaiAoGrupo = valor !== null && (sugerido === null || (!cat?.admin && pct > max));
  const falta = faltaNaVenda(f, servicos, hoje);
  const erroDe = (campo: string) => {
    const e = errosCampo.find((x) => x.campo === campo);
    return e ? textoCampo(e) : undefined;
  };

  const confirmar = async () => {
    if (falta.length || ocupado) return;
    setOcupado(true);
    setErro("");
    setErrosCampo([]);
    try {
      const r = await pedir<RespostaVenda>({ action: "crmVendaCriar", ref: c.ref, telefone, ...(c.lingua ? { lingua: c.lingua } : {}), ...corpoVenda(f, servicos) });
      bilhete.current = r.bilhete || "";
      setVenda(r.venda);
      setEnsaio(!!r.ensaio);
    } catch (e) {
      if (ehSessaoRecusada(e)) return;
      if (e instanceof CrmErro && Array.isArray(e.resposta.erros)) setErrosCampo(e.resposta.erros as ErroCampoVenda[]);
      setErro(msgErro(e));
    } finally {
      setOcupado(false);
    }
  };

  // 08/12: «A preparar o link…» — o servidor ainda não conseguiu (a tranca do sistema): o ecrã tenta sozinho de 5 em 5 s, até 3 min
  const [aPreparar, setAPreparar] = useState(0);
  const pedidoLink = useRef(false);
  // 08/12: o link sai do SITE (1–2 s): o bilhete assinado pelo servidor autoriza; sem ele (ou sem as variáveis na Vercel), o backend como antes
  const bilhete = useRef("");
  const linkAgora = useRef<LinkVenda | null>(null);
  linkAgora.current = link;
  const linkDoSite = async (v: Venda): Promise<boolean> => {
    if (!bilhete.current) return false;
    try {
      const r = await pedir<RespostaLinkSite>({ action: "crmLinkCriar", bilhete: bilhete.current });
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
    try {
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
        if (!ehSessaoRecusada(e)) setErro(msgErro(e));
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
      setErro("O link está a demorar. Carregue outra vez em «Gerar link de pagamento».");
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
  const perguntar = useCallback(async () => {
    if (!vendaId) return;
    try {
      const r = await pedir<RespostaEstado>({ action: "crmVendaEstado", venda: vendaId });
      bilhete.current = r.bilhete || "";
      const l = linkAgora.current;
      if (r.venda) setVenda(juntarVenda(r.venda, l?.sessao, l?.url));
      // 08/12: o link do site — o «✅ Pago» vem já da Stripe (o servidor sabe-o pelo aviso, uns segundos depois)
      if (r.venda && !r.pago && l?.sessao && bilhete.current && (r.venda.estado === "link" || r.venda.estado === "aprovada")) {
        try {
          const p = await pedir<RespostaPagoSite>({ action: "crmLinkPago", bilhete: bilhete.current, sessao: l.sessao });
          if (p.pago) setVenda((v) => (v && v.id === vendaId ? { ...v, estado: "paga" } : v));
        } catch {
          /* fica para a próxima volta */
        }
      }
    } catch {
      /* a próxima volta tenta outra vez */
    }
  }, [pedir, vendaId]);
  useEffect(() => {
    if (ensaio || !vendaId || (estadoAgora !== "espera" && estadoAgora !== "link" && estadoAgora !== "desconto_expirado")) return;
    const t = setInterval(perguntar, VENDA_POLL_MS);
    return () => clearInterval(t);
  }, [ensaio, vendaId, estadoAgora, perguntar]);

  // 08/12: o link expirou (a página curta avisou, ou passou a validade): fora com ele — o botão «Gerar outro link» pede o seguinte
  useEffect(() => {
    if (venda?.estado !== "expirada" || !link) return;
    setLink(null);
    setEnvio({ estado: "", msg: "" });
    setCopiado(false);
  }, [venda?.estado, link]);

  const voltarAoFormulario = () => {
    setVenda(null);
    setLink(null);
    setEnvio({ estado: "", msg: "" });
    setErro("");
  };

  // ── o ecrã ──
  return (
    <section data-testid="venda" aria-labelledby="t-venda" className={`${CARTAO} flex flex-col gap-4 border-[var(--ouro)]/40 p-4 sm:p-5`}>
      <div className="flex items-center justify-between gap-3">
        <h2 id="t-venda" className={ROTULO}>
          Fechar a venda {c.nome ? `· ${c.nome.split(" ")[0]}` : ""}
        </h2>
        {onFechar && (
          <button type="button" data-testid="venda-fechar" aria-label="Fechar" onClick={onFechar} className={`${BOTAO_PEQUENO} size-9 px-0`}>
            <X aria-hidden className="size-4" />
          </button>
        )}
      </div>

      {cat && cat.ensaio && (
        <p data-testid="venda-ensaio" role="status" className="rounded-lg bg-[var(--ouro-suave)] px-3 py-2 text-sm text-[var(--ouro)]">
          Ensaio: nada é criado na Stripe nem enviado ao cliente.
        </p>
      )}
      {erroCat && (
        <p role="alert" className="text-sm text-[var(--erro)]">
          {erroCat}
        </p>
      )}
      {!cat && !erroCat && <p className="text-sm text-[var(--fraco)]">A carregar os serviços…</p>}

      {cat && !venda && (
        <>
          <fieldset>
            <legend className="mb-2 text-sm font-semibold">O serviço</legend>
            <div className="flex flex-col gap-2">
              {servicos.map((s) => (
                <button
                  key={s.codigo}
                  type="button"
                  data-testid={`servico-${s.codigo}`}
                  aria-pressed={f.servico === s.codigo}
                  onClick={() => {
                    muda({ servico: s.codigo });
                    setPrecoEditado(false);
                    setCot(null);
                  }}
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
              {comMoradas && (
                <div className="flex flex-col gap-3">
                  <LugarCampo id="origem" rotulo="Recolha" valor={f.origem} onEscolher={(l, a) => muda({ origem: l, origemAero: a })} erro={erroDe("origem")} />
                  <LugarCampo id="destino" rotulo="Destino" valor={f.destino} onEscolher={(l, a) => muda({ destino: l, destinoAero: a })} erro={erroDe("destino")} />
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
                  {sentido === "chegada" && serv.transfer ? "Hora de aterragem" : "Hora de recolha"}
                  <input type="time" data-testid="venda-hora" value={f.hora} onChange={(e) => muda({ hora: e.target.value })} className={`${CAMPO} h-11`} />
                </label>
              </div>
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
                <Numero rotulo="Pessoas" valor={f.pessoas} min={1} max={MAX_PAX} onValor={(n) => muda({ pessoas: n, criancas: f.criancas.slice(0, Math.max(0, n - 1)) })} testid="venda-pessoas" />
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

              <label className="flex flex-col gap-1 text-sm font-semibold">
                Nome completo do cliente
                <input data-testid="venda-nome" value={f.nome} maxLength={80} onChange={(e) => muda({ nome: e.target.value })} className={`${CAMPO} h-11`} />
                {erroDe("nome") && <span className="text-xs font-normal text-[var(--erro)]">{erroDe("nome")}</span>}
              </label>

              <div data-testid="venda-preco-caixa" className="flex flex-col gap-2 rounded-lg bg-[var(--elevado)] p-3">
                <p data-testid="venda-tabela" className="text-sm text-[var(--fraco)]">
                  {sugerido !== null ? `Preço da tabela: ${eur(sugerido)}${cot?.regra && cot.regra !== "tabela" ? ` (${cot.regra})` : ""}` : cot ? "Sem preço na tabela: escreva o preço (vai ao grupo HUB Preços)." : "A procurar o preço…"}
                </p>
                <label className="flex items-center gap-2 text-sm font-semibold">
                  Preço
                  <input
                    data-testid="venda-preco"
                    inputMode="decimal"
                    value={f.preco}
                    onChange={(e) => {
                      muda({ preco: e.target.value });
                      setPrecoEditado(!!e.target.value.trim());
                    }}
                    className={`${CAMPO} h-11 w-28 text-right`}
                  />
                  €
                </label>
                {pct > 0 && (
                  <p data-testid="venda-desconto" className="text-sm">
                    Desconto: {String(pct).replace(".", ",")} % <span className="text-[var(--fraco)]">(o seu máximo: {max} %)</span>
                  </p>
                )}
                {vaiAoGrupo && (
                  <p data-testid="venda-aviso-aprovacao" className="text-sm text-[var(--ouro)]">
                    {sugerido === null ? "Sem preço na tabela" : "Acima do seu máximo"}: o pedido vai ao grupo HUB Preços e o link só sai depois de aprovado.
                  </p>
                )}
                {cot?.avisos.includes("falta_voo") && <p className="text-xs text-[var(--fraco)]">Falta o número do voo (pode seguir; o posto completa).</p>}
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
              <button type="button" data-testid="venda-confirmar" disabled={!!falta.length || ocupado || valor === null} onClick={confirmar} className={`${BOTAO_OURO} h-12 w-full font-bold`}>
                {ocupado ? "A confirmar…" : vaiAoGrupo ? "Pedir aprovação" : "Confirmar a venda"}
              </button>
            </>
          )}
        </>
      )}

      {venda && (
        <div className="flex flex-col gap-3">
          <div className="rounded-lg bg-[var(--elevado)] p-3">
            <p className="text-sm text-[var(--fraco)]">{venda.resumo}</p>
            <p className="mt-1 text-lg font-bold">
              {eur(venda.valor)}
              {venda.desconto > 0 && <span className="ml-2 text-sm font-normal text-[var(--fraco)]">({String(venda.desconto).replace(".", ",")} % de desconto)</span>}
            </p>
            {venda.id !== "ENSAIO" && <p className="crm-mono text-xs text-[var(--fraco)]">{venda.id}{link?.carrinho ? ` · ${link.carrinho}` : ""}</p>}
          </div>

          <p data-testid="venda-estado" role="status" aria-live="polite" className={`text-base font-semibold ${venda.estado === "paga" ? "text-[var(--ouro)]" : ""}`}>
            {(venda.estado === "espera" || venda.estado === "link") && (
              <span className="mr-2 inline-block size-4 animate-spin rounded-full border-2 border-[var(--linha)] border-t-[var(--ouro)] align-[-2px]" aria-hidden />
            )}
            {(venda.estado === "aprovada" || venda.estado === "link") && !link && (ocupado || aPreparar) ? "Aprovada. A preparar o link…" : venda.estado === "aprovada" && !link ? "Aprovada. Gere o link de pagamento." : ESTADO_TXT[venda.estado]}
          </p>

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

          {(venda.estado === "aprovada" || venda.estado === "expirada") && (
            <button type="button" data-testid="venda-gerar-link" disabled={ocupado || aPreparar > 0} onClick={gerarLink} className={`${BOTAO_OURO} h-12 font-bold`}>
              <CreditCard aria-hidden className="size-5" />
              {ocupado || aPreparar > 0 ? "A preparar o link…" : venda.estado === "expirada" ? "Gerar outro link" : "Gerar link de pagamento"}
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
/** PURA: a língua pelo indicativo (como o servidor), para começar escolhida. */
export function linguaPeloIndicativo(tel: string): string {
  const d = String(tel || "").replace(/\D/g, "").replace(/^00/, "");
  if (d.startsWith("351")) return "PT";
  if (d.startsWith("34")) return "ES";
  if (d.startsWith("33")) return "FR";
  if (d.startsWith("39")) return "IT";
  return "EN";
}

export function NovoCliente({ pedir, onFechar }: { pedir: Pedir; onFechar: () => void }) {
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
        <FecharVenda cliente={cliente} pedir={pedir} onFechar={onFechar} />
      </div>
    );

  return (
    <section data-testid="novo-cliente" aria-labelledby="t-novo" className={`${CARTAO} flex flex-col gap-3 p-4 sm:p-5`}>
      <div className="flex items-center justify-between gap-3">
        <h2 id="t-novo" className={ROTULO}>
          Novo cliente
        </h2>
        <button type="button" data-testid="novo-fechar" aria-label="Fechar" onClick={onFechar} className={`${BOTAO_PEQUENO} size-9 px-0`}>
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
