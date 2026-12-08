"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Check, Clock, Gift, Lock, Radar, Receipt, Signpost } from "lucide-react";
import * as E from "./estilos";
import { Aviso, Confianca, LinhaPercurso, Percurso, Topo } from "./Pecas";
import Protecao from "./Protecao";
import PhoneInput from "@/components/PhoneInput";
import StripeEmbutida, { temChaveStripe } from "./StripeEmbutida";
import { esperar, pedirEstado, pedirPagamento, pedirPrioridade, pedirRevelar, type Credencial } from "./api";
import { CONFIG_RESERVA } from "@/lib/reserva/config";
import { COMPANY } from "@/lib/constants";
import { atualizarPedido, guardarPedido, guardarRegresso, lerPedido, type Guardado } from "@/lib/reserva/guarda";
import { LOCALE, fmt, linguaDoBrowser, textos, type Textos } from "@/lib/reserva/textos";
import { telefoneValido, type Lingua, type Resposta, type Resumo, type Via } from "@/lib/reserva/contrato";

/* A /reserva (Frente A, duas vias) — UMA só tela, do princípio ao fim:
   em cima o estado do pedido, a meio o botão «Revelar o meu valor», em baixo a zona do pagamento (visível mas bloqueada até revelar).
   - via rápida: verificação curta (o percurso a desenhar-se, 2,5 s) e o botão fica logo disponível. Sem relógio; quando a sessão
     da Stripe expira, renova sozinha sem aviso.
   - via consultora: a barra enche devagar (abranda perto do fim; só chega a 100 % com «pronto»), o texto da equipa e o botão
     bloqueado até ao «pronto». Depois de revelar, o relógio até ao expiraEm; em zero, o pagamento fecha e volta-se à espera.
   - Ao revelar (reservaARevelar): abre no mesmo sítio o valor, o presente, o resumo e a Stripe no lugar da zona bloqueada.
   - Sem pedido neste separador (e sem ?p=), ou com ?w=: vai para a gaveta da página inicial.
   O formulário é só a gaveta da página inicial (src/app/page.tsx). */

type Fase =
  | { f: "carregar" }
  | { f: "esperar"; estado: string; km?: number; minutos?: number; viatura?: string; volta?: number | null; prioridade?: boolean }
  | { f: "pronto" }
  | { f: "revelado"; valor: number; moeda: string; resumo: Resumo | null; segredo: string; ensaio: boolean; expira: number | null; abrir: boolean; falhou?: boolean }
  | { f: "recusado" }
  | { f: "expirado" }
  | { f: "aConfirmar" }
  | { f: "confirmada" }
  | { f: "invalido" }
  | { f: "erro" };

/** «espera»: a equipa (ou o automático da via rápida) está a tratar; «fila»: a equipa está desligada, o pedido espera na fila. */
const ESPERA = ["espera", "fila"];
const esperaDe = (r: Resposta): Fase => ({ f: "esperar", estado: r.estado, km: r.km, minutos: r.minutos, viatura: r.viatura, volta: r.volta, prioridade: r.prioridade });

export function formatarValor(v: number, moeda: string | undefined, lingua: Lingua) {
  return new Intl.NumberFormat(LOCALE[lingua], {
    style: "currency",
    currency: moeda || "EUR",
    minimumFractionDigits: Number.isInteger(v) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(v);
}

/** A barra da via consultora: começa nos 8 %, enche depressa e abranda (≈30 % aos 30 s, ≈60 % aos 2 min), sem passar dos 90 %
    até ao «pronto». Conta a partir da hora do pedido, por isso não volta ao início se a página recarregar. */
/** O expiraEm do servidor traz 1 minuto de folga (para um pagamento a meio acabar). O cliente não vê a folga: o relógio conta até
    expiraEm − 1 min (30:00 no máximo, com sessões de 30 min) e o pagamento fecha aí, a não ser que esteja a ser pago nesse instante. */
const FOLGA_MS = 60_000;

const progresso = (ms: number) => 8 + 82 * (1 - Math.exp(-Math.max(0, ms) / 90_000));

function Relogio({ ate, t, onFim, visivel }: { ate: number; t: Textos; onFim: () => void; visivel: boolean }) {
  const [agora, setAgora] = useState(() => Date.now());
  const fim = useRef(onFim);
  useEffect(() => {
    fim.current = onFim;
  }, [onFim]);
  useEffect(() => {
    const id = setInterval(() => {
      const n = Date.now();
      setAgora(n);
      if (n >= ate - FOLGA_MS) {
        clearInterval(id);
        fim.current();
      }
    }, 1000);
    return () => clearInterval(id);
  }, [ate]);
  if (!visivel) return null;
  const resta = Math.max(0, Math.floor((ate - FOLGA_MS - agora) / 1000));
  const h = Math.floor(resta / 3600);
  const mm = String(Math.floor((resta % 3600) / 60)).padStart(2, "0");
  const ss = String(resta % 60).padStart(2, "0");
  return (
    <p className="flex items-center gap-2 text-sm text-[var(--hub-muted)] mt-4">
      <Clock className="w-4 h-4 text-[var(--hub-gold-texto)]" strokeWidth={1.5} aria-hidden="true" />
      {t.valorReservado}{" "}
      <span className="font-mono text-[var(--hub-gold-texto)] tabular-nums" role="timer" aria-live="off">
        {h > 0 ? `${h}:` : ""}
        {mm}:{ss}
      </span>
    </p>
  );
}

export default function Reserva({ entrada, codigo, pago, destino = "", pessoas = 0 }: { entrada: string; codigo: string; pago: boolean; destino?: string; pessoas?: number }) {
  const [lingua, setLingua] = useState<Lingua>("PT");
  const t = textos(lingua);
  const [fase, setFase] = useState<Fase>({ f: "carregar" });
  const [via, setVia] = useState<Via>("consultora");
  const [cred, setCred] = useState<Credencial | null>(codigo ? { codigo } : null);
  const [guardado, setGuardado] = useState<Guardado | null>(null);
  const [nome, setNome] = useState("");
  const [id, setId] = useState("");
  const [verificado, setVerificado] = useState(false); // via rápida: a verificação curta acabou
  const [prazoAcabou, setPrazoAcabou] = useState(false);
  const [aRevelar, setARevelar] = useState(false);
  const [avisoRevelar, setAvisoRevelar] = useState("");
  /** «falta_telefone»: o pedido chegou sem telefone; o cliente escreve-o aqui e o Revelar repete-se com ele */
  const [pedeTelefone, setPedeTelefone] = useState(false);
  const [telefone, setTelefone] = useState("");
  const [erroTelefone, setErroTelefone] = useState("");
  const telDado = useRef(""); // o telefone já escrito: segue também nos Revelar automáticos (renovar a sessão, tentar de novo)
  const [agora, setAgora] = useState(() => Date.now());
  const inicio = useRef(Date.now());
  const resumoVisto = useRef<Resumo | null>(null);
  /** via rápida à espera: a barra corre os esperaS segundos que o servidor dá (fim e duração total) */
  const fimRapida = useRef<number | null>(null);
  const totalRapida = useRef<number | null>(null);
  const notarEspera = useCallback((r: Resposta) => {
    if (r.estado !== "espera" || typeof r.esperaS !== "number") return;
    const fim = Date.now() + r.esperaS * 1000;
    // o servidor manda: só se corrige se a diferença for de mais de 2 s (sem saltos a cada pergunta)
    if (fimRapida.current === null || Math.abs(fim - fimRapida.current) > 2000) fimRapida.current = fim;
    if (totalRapida.current === null) totalRapida.current = Math.max(1000, r.esperaS * 1000);
  }, []);
  const [prioridadeAPedir, setPrioridadeAPedir] = useState(false);
  const [avisoPrioridade, setAvisoPrioridade] = useState("");
  const aPagarAgora = useRef(false); // a Stripe disse que o cliente carregou em pagar (e ainda não falhou)
  const expiraReal = useRef<number | null>(null);

  /** Pede ao servidor com até 3 novas tentativas se estiver ocupado. */
  const comTentativas = useCallback(async (pedir: () => Promise<Resposta>) => {
    let r: Resposta = { ok: false, estado: "ocupado" };
    for (let k = 0; k < 4; k++) {
      r = await pedir();
      if (r.estado !== "ocupado") break;
      await esperar(3000);
    }
    return r;
  }, []);

  const lembrarVia = useCallback((v?: Via) => {
    if (!v) return;
    setVia(v);
    atualizarPedido({ via: v });
  }, []);

  /** Já revelado (a_pagar ao voltar à página): a mesma sessão pelo reservaAPagar. */
  const retomarPagamento = useCallback(
    async (c: Credencial, r: Resposta) => {
      const p = await comTentativas(() => pedirPagamento(c));
      if (p.ok && p.estado === "a_pagar") {
        setFase({
          f: "revelado",
          valor: p.valor ?? r.valor ?? 0,
          moeda: r.moeda || "EUR",
          resumo: r.resumo || resumoVisto.current,
          segredo: p.clientSecret || "",
          ensaio: !!p.ensaio,
          expira: p.expiraEm ? Date.parse(p.expiraEm) : null,
          abrir: false,
        });
        return;
      }
      if (ESPERA.includes(p.estado)) {
        notarEspera(p);
        return setFase(esperaDe(p));
      }
      if (p.estado === "pronto") return setFase({ f: "pronto" });
      if (p.estado === "pago" || p.estado === "confirmado") return setFase({ f: "confirmada" });
      setFase({ f: "erro" });
    },
    [comTentativas, notarEspera],
  );

  /** Decide a fase a partir de uma resposta do reservaAEstado. */
  const encaminhar = useCallback(
    (c: Credencial, r: Resposta) => {
      if (r.resumo) {
        resumoVisto.current = r.resumo;
        if (r.resumo.nome) setNome(r.resumo.nome);
        if (r.resumo.id) setId(r.resumo.id);
      }
      if (!r.ok) {
        if (r.estado === "invalido") {
          if ("token" in c) {
            guardarPedido(null);
            window.location.replace("/?reservar=1");
            return;
          }
          return setFase({ f: "invalido" });
        }
        return setFase({ f: "erro" });
      }
      lembrarVia(r.via);
      if (ESPERA.includes(r.estado)) {
        notarEspera(r);
        return setFase(esperaDe(r));
      }
      switch (r.estado) {
        case "pronto":
          return setFase((x) => (x.f === "revelado" ? x : { f: "pronto" }));
        case "a_pagar":
          return void retomarPagamento(c, r);
        case "pago":
        case "confirmado":
          return setFase({ f: "confirmada" });
        case "recusado":
          return setFase({ f: "recusado" });
        case "expirado":
          guardarPedido(null);
          return setFase({ f: "expirado" });
        default:
          return setFase({ f: "erro" });
      }
    },
    [lembrarVia, retomarPagamento, notarEspera],
  );

  // arranque
  useEffect(() => {
    if (entrada) {
      window.location.replace(`/?reservar=1&w=${encodeURIComponent(entrada)}${destino ? `&d=${encodeURIComponent(destino)}` : ""}${pessoas ? `&n=${pessoas}` : ""}`);
      return;
    }
    const g = lerPedido();
    setLingua(g?.lingua || linguaDoBrowser());
    if (g) setGuardado(g); // também na volta por ?p= (o mesmo separador): o regresso usa os dados da gaveta
    if (codigo) {
      if (pago) return setFase({ f: "aConfirmar" });
      (async () => encaminhar({ codigo }, await comTentativas(() => pedirEstado({ codigo }))))();
      return;
    }
    if (!g) {
      window.location.replace("/?reservar=1");
      return;
    }
    setNome(g.nome);
    setId(g.id);
    if (g.via) setVia(g.via);
    if (g.criadoEm) inicio.current = g.criadoEm;
    const c = { token: g.token };
    setCred(c);
    (async () => encaminhar(c, await comTentativas(() => pedirEstado(c))))();
  }, [entrada, codigo, pago, encaminhar, comTentativas, destino, pessoas]);

  // via rápida: a verificação curta (o percurso a desenhar-se) antes de mostrar o botão
  useEffect(() => {
    if (via !== "rapida" || verificado || fase.f === "carregar" || fase.f === "esperar") return;
    const x = setTimeout(() => setVerificado(true), totalRapida.current !== null ? 0 : 2500);
    return () => clearTimeout(x);
  }, [via, verificado, fase.f]);

  // espera: pergunta o estado de 4 em 4 s no 1.º minuto e depois de 8 em 8 s, só com o separador à vista
  useEffect(() => {
    if (fase.f !== "esperar" || !cred) return;
    let vivo = true;
    let x: ReturnType<typeof setTimeout>;
    const comeco = Date.now();
    const proximo = () => {
      let ms = Date.now() - comeco < 60_000 ? 4000 : 8000;
      // via rápida: pergunta logo a seguir ao fim da barra
      if (fimRapida.current !== null) ms = Math.min(ms, Math.max(500, fimRapida.current - Date.now() + 300));
      x = setTimeout(perguntar, ms);
    };
    async function perguntar() {
      if (!vivo || document.hidden) return; // retoma no visibilitychange
      const r = await pedirEstado(cred as Credencial);
      if (!vivo) return;
      if (r.estado === "ocupado") return proximo();
      if (r.ok && ESPERA.includes(r.estado)) {
        notarEspera(r);
        setFase((e) =>
          e.f === "esperar" &&
          (e.estado !== r.estado || e.km !== r.km || e.minutos !== r.minutos || e.viatura !== r.viatura || e.volta !== r.volta || e.prioridade !== r.prioridade)
            ? esperaDe(r)
            : e,
        );
        return proximo();
      }
      encaminhar(cred as Credencial, r);
    }
    const aoVoltar = () => {
      if (!document.hidden && vivo) {
        clearTimeout(x);
        perguntar();
      }
    };
    document.addEventListener("visibilitychange", aoVoltar);
    proximo();
    return () => {
      vivo = false;
      clearTimeout(x);
      document.removeEventListener("visibilitychange", aoVoltar);
    };
  }, [fase.f, cred, encaminhar, notarEspera]);

  // a barra anda de segundo a segundo (consultora: devagar; rápida: os esperaS segundos). Na fila fica parada a meio.
  useEffect(() => {
    if (fase.f !== "esperar" || fase.estado === "fila") return;
    const x = setInterval(() => setAgora(Date.now()), via === "rapida" ? 250 : 1000);
    return () => clearInterval(x);
  }, [via, fase]);

  // volta da Stripe (&pago=1): pergunta até ver pago/confirmado (no máximo 2 minutos)
  const [demora, setDemora] = useState(false);
  useEffect(() => {
    if (fase.f !== "aConfirmar" || !codigo) return;
    let vivo = true;
    (async () => {
      for (let k = 0; k < 40 && vivo; k++) {
        const r = await pedirEstado({ codigo });
        if (!vivo) return;
        if (r.resumo) {
          resumoVisto.current = r.resumo;
          if (r.resumo.nome) setNome(r.resumo.nome);
        }
        if (r.estado === "pago" || r.estado === "confirmado") return setFase({ f: "confirmada" });
        if (r.estado === "invalido") return setFase({ f: "invalido" });
        await esperar(3000);
      }
      if (vivo) setDemora(true);
    })();
    return () => {
      vivo = false;
    };
  }, [fase.f, codigo]);

  /** Na fila: «Sim, quero ser o primeiro a receber o valor» (reservaAPrioridade). */
  async function pedirPrimeiro() {
    if (!cred || prioridadeAPedir) return;
    setPrioridadeAPedir(true);
    setAvisoPrioridade("");
    const r = await comTentativas(() => pedirPrioridade(cred));
    setPrioridadeAPedir(false);
    if (r.ok && r.prioridade) {
      setFase((x) => (x.f === "esperar" ? { ...x, estado: r.estado || x.estado, prioridade: true } : x));
      return;
    }
    if (!r.ok && r.estado !== "erro" && r.estado !== "ocupado") return encaminhar(cred, await comTentativas(() => pedirEstado(cred)));
    setAvisoPrioridade(t.falha);
  }

  async function revelar(abrir = true) {
    if (!cred) return;
    setARevelar(true);
    setAvisoRevelar("");
    const tel = telDado.current;
    const r = await comTentativas(() => pedirRevelar(cred, tel || undefined));
    setARevelar(false);
    if (r.estado === "falta_telefone") {
      // com o telefone já enviado e ainda «falta»: o servidor não o aceitou — aviso genérico, sem repetir o pedido em ciclo
      if (tel) {
        telDado.current = "";
        setErroTelefone(t.falha);
      }
      setPedeTelefone(true);
      return false;
    }
    if (r.ok && r.estado === "a_pagar") {
      setPedeTelefone(false);
      lembrarVia(r.via);
      if (r.resumo) resumoVisto.current = r.resumo;
      setPrazoAcabou(false);
      setFase({
        f: "revelado",
        valor: r.valor ?? 0,
        moeda: r.moeda || "EUR",
        resumo: r.resumo || resumoVisto.current,
        segredo: r.clientSecret || "",
        ensaio: !!r.ensaio,
        expira: r.expiraEm ? Date.parse(r.expiraEm) : null,
        abrir,
      });
      return true;
    }
    if (r.estado === "pagamento_indisponivel") setAvisoRevelar(t.pagIndisponivel);
    else if (ESPERA.includes(r.estado)) setFase({ f: "esperar", estado: r.estado });
    else if (r.estado === "pago" || r.estado === "confirmado") setFase({ f: "confirmada" });
    else if (r.estado === "recusado") setFase({ f: "recusado" });
    else if (r.estado === "invalido") setFase({ f: "invalido" });
    else setAvisoRevelar(t.falha);
    return false;
  }

  /** «Guardar e revelar»: o telefone com indicativo vai para o pedido (aqui e no servidor) e o Revelar repete-se. */
  function revelarComTelefone(e: FormEvent) {
    e.preventDefault();
    if (aRevelar) return;
    const tel = telefone.trim();
    if (!telefoneValido(tel)) {
      setErroTelefone(t.telFormato);
      return;
    }
    setErroTelefone("");
    telDado.current = tel;
    const g = lerPedido();
    if (g?.pedido) {
      const pedido = { ...g.pedido, telefone: tel };
      atualizarPedido({ pedido });
      setGuardado({ ...g, pedido });
    }
    void revelar(true);
  }

  /** O fim do prazo da sessão Stripe. Consultora: fecha o pagamento e volta à espera. Rápida: renova sozinha, sem aviso. */
  const fimDoPrazo = useCallback(async () => {
    if (!cred) return;
    // o cliente carregou em pagar: deixa a folga do servidor acabar antes de fechar
    const real = expiraReal.current;
    if (aPagarAgora.current && real && Date.now() < real) {
      setTimeout(() => fimRef.current(), real - Date.now() + 500);
      return;
    }
    if (via === "consultora") {
      setPrazoAcabou(true);
      encaminhar(cred, await comTentativas(() => pedirEstado(cred)));
      return;
    }
    setFase((x) => (x.f === "revelado" ? { ...x, segredo: "", ensaio: false, expira: null, abrir: false } : x));
    for (let k = 0; k < 24; k++) {
      const r = await pedirEstado(cred);
      if (r.ok && r.estado === "pronto") {
        if (await revelar(false)) return;
      } else if (r.ok && r.estado !== "espera" && r.estado !== "a_pagar") return encaminhar(cred, r);
      await esperar(5000);
    }
    encaminhar(cred, await pedirEstado(cred));
  }, [cred, via, encaminhar, comTentativas]); // eslint-disable-line react-hooks/exhaustive-deps
  const fimRef = useRef(fimDoPrazo);
  useEffect(() => {
    fimRef.current = fimDoPrazo;
  }, [fimDoPrazo]);

  function reservarRegresso() {
    const p = guardado?.pedido;
    const r = resumoVisto.current;
    guardarRegresso({
      origem: p?.destino || null,
      destino: p?.origem || null,
      origemTexto: p?.destino.texto || r?.destino || "",
      destinoTexto: p?.origem.texto || r?.origem || "",
      origemAeroporto: (p?.sentido || r?.sentido) === "partida",
      destinoAeroporto: (p?.sentido || r?.sentido) === "chegada",
      nome: p?.nome || "",
      telefone: p?.telefone || "",
      entrada: p?.entrada || "",
      pessoas: p?.pessoas || r?.pessoas || 2,
      malasGrandes: p?.malasGrandes ?? r?.malasGrandes ?? 2,
    });
    window.location.assign(`/?reservar=regresso&lang=${lingua.toLowerCase()}`);
  }

  /* ── o ecrã ── */

  const terminal = ["recusado", "expirado", "aConfirmar", "confirmada", "invalido", "erro"].includes(fase.f);
  const revelado = fase.f === "revelado" ? fase : null;
  const pronto = fase.f === "pronto" || !!revelado;
  const aVerificar = via === "rapida" && !verificado;
  const podeRevelar = fase.f === "pronto" && !aVerificar && !aRevelar;
  const daWhatsApp = !!(codigo || guardado?.pedido?.entrada || via === "consultora");
  const pedidoGuardado = guardado?.pedido;
  const emEspera = fase.f === "esperar" ? fase : null;
  const naFila = emEspera?.estado === "fila";
  const barraRapida = via === "rapida" && !!emEspera && !naFila && fimRapida.current !== null && totalRapida.current !== null;
  const pct = pronto
    ? 100
    : naFila
      ? 50
      : barraRapida
        ? Math.min(100, Math.max(3, 100 * (1 - ((fimRapida.current as number) - agora) / (totalRapida.current as number))))
        : progresso(agora - inicio.current);
  const resumo = revelado?.resumo || null;
  expiraReal.current = revelado?.expira ?? null;
  const idPedido = resumo?.id || guardado?.id || "";
  const linkWhatsApp = `https://wa.me/${COMPANY.whatsapp.replace(/\D/g, "")}?text=${encodeURIComponent(fmt(t.whatsPagamento, { id: idPedido || "—" }))}`;
  /** «Tentar de novo» depois de a Stripe falhar: pede outra vez a sessão (a mesma, se ainda estiver aberta) e volta a montar. */
  const tentarPagamento = () => {
    setFase((x) => (x.f === "revelado" ? { ...x, segredo: "", falhou: false } : x));
    void revelar(false);
  };

  const inc = CONFIG_RESERVA.incluido;
  const chegada = (resumo?.sentido || pedidoGuardado?.sentido) === "chegada";
  const incluido = [
    ...(chegada ? [{ icone: <Radar className="w-5 h-5" strokeWidth={1.5} />, texto: t.incAcompanhamento }] : []),
    ...(chegada ? [{ icone: <Clock className="w-5 h-5" strokeWidth={1.5} />, texto: t.incEsperamos }] : []),
    ...(inc.placaComNome ? [{ icone: <Signpost className="w-5 h-5" strokeWidth={1.5} />, texto: t.incPlaca }] : []),
    ...(inc.ivaIncluido ? [{ icone: <Receipt className="w-5 h-5" strokeWidth={1.5} />, texto: t.incIva }] : []),
  ];

  let titulo = t.aCarregar;
  if (naFila) titulo = t.filaTitulo;
  else if (fase.f === "esperar") titulo = via === "rapida" ? t.verificar : t.consultora;
  else if (pronto) titulo = aVerificar ? t.verificar : via === "rapida" ? t.planeada : t.pronto;

  return (
    <>
      <Topo />
      <main className="px-6 pt-8 pb-16 md:pt-12" style={{ background: "radial-gradient(ellipse 85% 65% at 50% 0%, var(--hub-graphite) 0%, var(--hub-black) 68%)" }}>
        {fase.f === "recusado" && <Aviso titulo={t.recusado} />}
        {fase.f === "expirado" && (
          <Aviso titulo={t.expirado}>
            <a href="/?reservar=1" className={`${E.botao} mt-5`}>
              {t.novoPedido}
            </a>
          </Aviso>
        )}
        {fase.f === "aConfirmar" && <Aviso titulo={t.aConfirmarPagamento} texto={demora ? t.pagamentoDemora : undefined} />}
        {fase.f === "confirmada" && (
          <Aviso titulo={t.confirmada} texto={nome ? fmt(t.confirmadaNota, { nome }) : t.confirmadaNotaSemNome}>
            <button type="button" onClick={reservarRegresso} className={`${E.botao} mt-5`}>
              {t.regresso}
            </button>
          </Aviso>
        )}
        {fase.f === "invalido" && <Aviso titulo={t.linkInvalido} />}
        {fase.f === "erro" && (
          <Aviso titulo={t.falha}>
            <button type="button" onClick={() => location.reload()} className={`${E.botao} mt-5`}>
              {t.tentarDeNovo}
            </button>
          </Aviso>
        )}

        {!terminal && (
          <div className="max-w-[480px] lg:max-w-5xl mx-auto">
            <p className={`${E.rotuloMono} mb-5`}>
              {t.oSeuPedido}
              {id ? ` · ${id}` : ""}
            </p>
            <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_440px] lg:gap-8 lg:items-start">
              <div className="flex flex-col gap-5">
                {/* 1. o estado */}
                <section className={E.cartao} aria-live="polite">
                  {prazoAcabou && !revelado && <p className="text-[var(--hub-muted)] text-sm mb-3">{t.prazoAcabou}</p>}
                  <h1 className="text-xl font-bold text-[var(--hub-white)] leading-snug">
                    {pronto && !aVerificar && <Check className="inline w-5 h-5 mr-1.5 -mt-1 text-[var(--hub-gold-texto)]" strokeWidth={2.5} aria-hidden="true" />}
                    {titulo}
                  </h1>
                  {via === "rapida" && fase.f !== "carregar" && (
                    <div className="mt-5">
                      <LinhaPercurso uma />
                    </div>
                  )}
                  {naFila && emEspera && (
                    <p className="text-[var(--hub-muted)] text-sm leading-relaxed mt-2">
                      {typeof emEspera.volta === "number" ? fmt(t.filaHora, { h: emEspera.volta }) : t.filaSemHora} {t.filaFechar}
                    </p>
                  )}
                  {(naFila || barraRapida || (via === "consultora" && fase.f !== "carregar")) && (
                    <div className="mt-5">
                      <div
                        className={`h-2 rounded-full bg-[var(--hub-line)] overflow-hidden ${naFila ? "res-fila" : ""}`}
                        role="progressbar"
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={Math.round(pct)}
                        aria-label={titulo}
                      >
                        <div
                          className={`h-full rounded-full bg-[var(--hub-gold)] motion-safe:transition-[width] motion-safe:ease-linear ${barraRapida ? "motion-safe:duration-300" : "motion-safe:duration-1000"}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  )}
                  {naFila && emEspera && (
                    <div className="mt-5">
                      {emEspera.prioridade ? (
                        <p className="flex items-start gap-2 text-sm font-semibold text-[var(--hub-white)]" role="status">
                          <Check className="w-4 h-4 mt-0.5 flex-shrink-0 text-[var(--hub-gold-texto)]" strokeWidth={2.5} aria-hidden="true" />
                          {t.prioridadeFeita}
                        </p>
                      ) : (
                        <button type="button" onClick={pedirPrimeiro} disabled={prioridadeAPedir} className={`${E.botao} w-full`}>
                          {t.prioridadeBotao}
                        </button>
                      )}
                      {avisoPrioridade && <p className="text-[var(--hub-erro)] text-sm mt-2" role="alert">{avisoPrioridade}</p>}
                    </div>
                  )}
                  {(pedidoGuardado || resumo) && !revelado && (
                    <div className="flex justify-between gap-4 mt-4 text-xs">
                      <span className="min-w-0">
                        <b className="block text-[var(--hub-white)] text-sm font-semibold">{pedidoGuardado?.origem.texto || resumo?.origem}</b>
                        <span className="text-[var(--hub-dim)] font-mono">{pedidoGuardado?.hora || resumo?.hora}</span>
                      </span>
                      <span className="text-right min-w-0">
                        <b className="block text-[var(--hub-white)] text-sm font-semibold">{pedidoGuardado?.destino.texto || resumo?.destino}</b>
                      </span>
                    </div>
                  )}
                  {fase.f === "esperar" && typeof fase.km === "number" && typeof fase.minutos === "number" && (
                    <p className="text-[var(--hub-muted)] text-sm mt-3">{fmt(t.kmMin, { km: fase.km.toLocaleString("pt-PT"), min: Math.round(fase.minutos) })}</p>
                  )}
                </section>

                {/* 2. o botão (antes de revelar) */}
                {!revelado && fase.f !== "carregar" && !pedeTelefone && (
                  <div>
                    <button type="button" onClick={() => revelar(true)} disabled={!podeRevelar} aria-disabled={!podeRevelar} className={`${E.botao} disabled:opacity-50 disabled:cursor-not-allowed`}>
                      {!podeRevelar && <Lock className="w-4 h-4" strokeWidth={2} aria-hidden="true" />}
                      {t.revelar}
                    </button>
                    {avisoRevelar && (
                      <p role="status" className="text-[var(--hub-muted)] text-sm text-center mt-3">
                        {avisoRevelar}
                      </p>
                    )}
                  </div>
                )}

                {/* 2b. «falta_telefone»: o pedido veio sem telefone — o cliente escreve-o e o Revelar repete-se */}
                {!revelado && pedeTelefone && (
                  <form onSubmit={revelarComTelefone} noValidate className={`${E.cartao} res-abrir`} data-testid="falta-telefone">
                    <p className={`${E.textoForte} text-sm leading-relaxed`}>{t.telPedido}</p>
                    <label htmlFor="resTelefone" className={`${E.rotuloCampo} mt-4`}>
                      {t.telRotulo}
                    </label>
                    <PhoneInput
                      id="resTelefone"
                      value={telefone}
                      onChange={(v) => {
                        setTelefone(v);
                        if (erroTelefone) setErroTelefone("");
                      }}
                      invalido={!!erroTelefone}
                      descritoPor={erroTelefone ? "resTelefoneErro" : undefined}
                    />
                    {erroTelefone && (
                      <p id="resTelefoneErro" role="alert" className={E.erro}>
                        {erroTelefone}
                      </p>
                    )}
                    <button type="submit" disabled={aRevelar} className={`${E.botao} mt-4 disabled:opacity-50`}>
                      {t.telBotao}
                    </button>
                  </form>
                )}

                {/* 2. o valor, o presente e o resumo (depois de revelar) */}
                {revelado && (
                  <>
                    <div className={`${E.cartao} ${revelado.abrir ? "res-abrir" : ""}`}>
                      <p className={E.rotuloSeccao}>{t.oSeuValor}</p>
                      <p className="font-bold text-[var(--hub-white)] leading-none" style={{ ...E.letraTitulo, fontSize: "clamp(3.25rem, 12vw, 4.5rem)", letterSpacing: "-0.02em" }}>
                        {formatarValor(revelado.valor, revelado.moeda, lingua)}
                      </p>
                      <p className="text-[var(--hub-muted)] text-sm mt-3">{t.notaValor}</p>
                      {revelado.expira !== null && <Relogio ate={revelado.expira} t={t} onFim={fimDoPrazo} visivel={via === "consultora"} />}
                      <div className={`${E.banda} mt-5`}>
                        <span className="text-[var(--hub-gold-texto)] flex-shrink-0 mt-0.5">
                          <Gift className="w-5 h-5" strokeWidth={1.5} aria-hidden="true" />
                        </span>
                        <p className="text-[var(--hub-white)] text-sm font-semibold leading-relaxed">{t.presente}</p>
                      </div>
                    </div>
                    {resumo && (
                      <div className={`${E.cartao} ${revelado.abrir ? "res-abrir res-abrir-2" : ""}`}>
                        <p className={E.rotuloSeccao}>{t.aViagem}</p>
                        <Percurso r={resumo} t={t} lingua={lingua} />
                        {incluido.length > 0 && (
                          <div className="mt-6 pt-5 border-t border-[var(--hub-line)]">
                            <p className={E.rotuloCampo}>{t.incluido}</p>
                            <div className="flex flex-col gap-3 mt-3">
                              {incluido.map((x) => (
                                <div key={x.texto} className={E.vantagem}>
                                  <span className={E.vantagemIcone}>{x.icone}</span>
                                  <span className={E.vantagemTexto}>{x.texto}</span>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </>
                )}
              </div>

              {/* 3. o pagamento: bloqueado até revelar; depois a Stripe no mesmo lugar */}
              <div className="lg:sticky lg:top-6 flex flex-col gap-5">
                <div className={`${E.cartao} ${revelado?.abrir ? "res-abrir res-abrir-3" : ""}`}>
                  <p className={E.rotuloSeccao}>{t.pagamento}</p>
                  {!revelado && (
                    <div className="grid place-items-center min-h-[220px] rounded-xl border border-dashed border-[var(--hub-line-campo)] bg-[var(--hub-black)] px-6 text-center">
                      <div>
                        <Lock className="w-7 h-7 mx-auto text-[var(--hub-dim)]" strokeWidth={1.5} aria-hidden="true" />
                        <p className="text-[var(--hub-muted)] text-sm mt-3 max-w-[260px]">{t.zonaBloqueada}</p>
                      </div>
                    </div>
                  )}
                  {revelado && revelado.ensaio && (
                    <div className="rounded-xl border border-dashed border-[var(--hub-line-campo)] bg-[var(--hub-black)] px-6 py-10 text-center">
                      <p className="text-[var(--hub-white)] text-base font-semibold">{t.ensaio}</p>
                      <p className="text-[var(--hub-muted)] text-sm mt-1">{t.ensaioNota}</p>
                    </div>
                  )}
                  {revelado && !revelado.ensaio && revelado.segredo && temChaveStripe && (
                    <Protecao planoB={() => <PagIndisponivel t={t} onTentar={tentarPagamento} whatsapp={linkWhatsApp} />}>
                      <StripeEmbutida
                        clientSecret={revelado.segredo}
                        onFalha={() => setFase((x) => (x.f === "revelado" ? { ...x, segredo: "", falhou: true } : x))}
                        onEnvio={(a) => {
                          aPagarAgora.current = a;
                        }}
                        semSinal={<PagIndisponivel t={t} onTentar={tentarPagamento} whatsapp={linkWhatsApp} texto={t.pagNaoAbriu} />}
                      />
                    </Protecao>
                  )}
                  {revelado && !revelado.ensaio && (!revelado.segredo || !temChaveStripe) && (
                    <PagIndisponivel t={t} onTentar={tentarPagamento} whatsapp={linkWhatsApp} aPreparar={!revelado.segredo && !revelado.falhou && (via === "rapida" || aRevelar)} />
                  )}
                </div>
                <Confianca t={t} whatsapp={daWhatsApp} />
              </div>
            </div>
          </div>
        )}
      </main>
    </>
  );
}

function PagIndisponivel({ t, onTentar, aPreparar, whatsapp, texto }: { t: Textos; onTentar: () => void; aPreparar?: boolean; whatsapp: string; texto?: string }) {
  if (aPreparar)
    return (
      <div className="grid place-items-center min-h-[220px] text-center" role="status">
        <p className="text-[var(--hub-muted)] text-sm">{t.aPreparar}</p>
      </div>
    );
  return (
    <div className="text-center py-6" role="status" data-cartao="pagamento-erro">
      <p className="text-[var(--hub-muted)] text-sm mb-5">{texto || t.pagIndisponivel}</p>
      <div className="flex flex-col gap-3 items-stretch max-w-[320px] mx-auto">
        <button type="button" onClick={onTentar} className={E.botao}>
          {t.tentarDeNovo}
        </button>
        <a
          href={whatsapp}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center justify-center rounded-full border border-[var(--hub-line-campo)] px-5 py-3 text-sm font-semibold text-[var(--hub-white)] hover:border-[var(--hub-gold)]"
        >
          {t.falarWhatsApp}
        </a>
      </div>
    </div>
  );
}
