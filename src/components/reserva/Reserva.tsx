"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Hourglass } from "lucide-react";
import * as E from "./estilos";
import Formulario, { FORM_VAZIO, type EstadoForm } from "./Formulario";
import EcraValor from "./EcraValor";
import { Aviso, IconeWhats, LinhaPercurso, Topo } from "./Pecas";
import { esperar, pedirEstado, pedirValor, type Credencial } from "./api";
import { fmt, linguaDoBrowser, textos, type Textos } from "@/lib/reserva/textos";
import type { ErroCampo, Lingua, PedidoReserva, Resposta } from "@/lib/reserva/contrato";

/* A /reserva (Frente A): formulário → espera → revelação → valor e pagamento → reserva confirmada.
   - Entrada pelo WhatsApp: ?w=<código> (vai no pedido como «entrada»). Volta: ?p=<código> (o estado pede-se com o código).
   - O token do reservaAPedido fica em sessionStorage (só neste separador); nunca no endereço.
   - Na espera pergunta o estado de 4 em 4 s no primeiro minuto e depois de 8 em 8 s; pára com o separador escondido
     (assim, se o cliente sair, o servidor manda-lhe o valor por WhatsApp ao fim de 2 minutos).
   - Ao voltar da Stripe (&pago=1) pergunta o estado até ver «pago» ou «confirmado».
   - «invalido», «ocupado» e «erro»: mensagem simples, nunca o detalhe técnico. */

const GUARDA = "hub_reserva_a";
interface Guardado {
  token: string;
  id: string;
  nome: string;
}
const ler = (): Guardado | null => {
  try {
    const g = JSON.parse(sessionStorage.getItem(GUARDA) || "null");
    return g && typeof g.token === "string" ? g : null;
  } catch {
    return null;
  }
};
const guardar = (g: Guardado | null) => {
  try {
    if (g) sessionStorage.setItem(GUARDA, JSON.stringify(g));
    else sessionStorage.removeItem(GUARDA);
  } catch {
    /* sem sessionStorage: a página funciona na mesma até fechar */
  }
};

type Ecra =
  | { tipo: "carregar" }
  | { tipo: "form" }
  | { tipo: "espera"; r: Resposta }
  | { tipo: "noite" }
  | { tipo: "recusado" }
  | { tipo: "expirado" }
  | { tipo: "revelar"; r: Resposta }
  | { tipo: "valor"; r: Resposta }
  | { tipo: "aConfirmar" }
  | { tipo: "confirmada" }
  | { tipo: "invalido" }
  | { tipo: "erro" };

function Espera({ r, pedido, t }: { r: Resposta; pedido: PedidoReserva | null; t: Textos }) {
  // só o que a página sabe (o que o cliente escreveu) e o que o servidor mandar (km, minutos, viatura)
  const feitos: string[] = [];
  if (pedido?.voo) feitos.push(pedido.sentido === "chegada" ? fmt(t.vVoo, { v: pedido.voo, h: pedido.hora }) : fmt(t.vVooPartida, { v: pedido.voo }));
  if (typeof r.km === "number" && typeof r.minutos === "number")
    feitos.push(fmt(t.vPercurso, { km: r.km.toLocaleString("pt-PT"), min: Math.round(r.minutos) }));
  else if (pedido) feitos.push(t.vMoradas);
  const viatura = r.viatura || (pedido ? (pedido.pessoas <= 4 && pedido.malasGrandes <= 4 ? "MPV" : "a confirmar") : "");
  if (viatura === "MPV" && pedido)
    feitos.push(
      fmt(t.vViaturaMpv, {
        p: pedido.pessoas === 1 ? t.umaPessoa : fmt(t.nPessoas, { n: pedido.pessoas }),
        m: pedido.malasGrandes === 1 ? t.umaMalaGrande : fmt(t.nMalasGrandes, { n: pedido.malasGrandes }),
      }),
    );
  else if (viatura === "MPV") feitos.push("MPV");
  else if (viatura) feitos.push(t.vViaturaConfirmar);
  return (
    <div className="max-w-[480px] mx-auto">
      <p className={`${E.rotuloMono} mb-5`}>
        {t.oSeuPedido}
        {r.id ? ` · ${r.id}` : ""}
      </p>
      <div className={E.cartao}>
        <h1 className="text-xl font-bold text-[var(--hub-white)] mb-6">{t.pEspera}</h1>
        <LinhaPercurso />
        {pedido && (
          <div className="flex justify-between gap-4 mt-3 mb-7 text-xs">
            <span className="min-w-0">
              <b className="block text-[var(--hub-white)] text-sm font-semibold">{pedido.origem.texto}</b>
              <span className="text-[var(--hub-dim)] font-mono">{pedido.hora}</span>
            </span>
            {pedido.destino && (
              <span className="text-right min-w-0">
                <b className="block text-[var(--hub-white)] text-sm font-semibold">{pedido.destino.texto}</b>
              </span>
            )}
          </div>
        )}
        <ul className={`space-y-4 ${pedido ? "" : "mt-7"}`} aria-live="polite">
          {feitos.map((x) => (
            <li key={x} className="flex items-start gap-3">
              <Check className="w-6 h-6 text-[var(--hub-gold-texto)] flex-shrink-0" strokeWidth={2} aria-hidden="true" />
              <span className="text-[var(--hub-white)] text-base font-semibold">{x}</span>
            </li>
          ))}
          <li className="flex items-start gap-3">
            <Hourglass className="w-6 h-6 text-[var(--hub-dim)] flex-shrink-0" strokeWidth={1.5} aria-hidden="true" />
            <span className="text-[var(--hub-muted)] text-base font-semibold">{t.vEquipa}</span>
          </li>
        </ul>
      </div>
    </div>
  );
}

export default function Reserva({ entrada, codigo, pago }: { entrada: string; codigo: string; pago: boolean }) {
  const [lingua, setLingua] = useState<Lingua>("PT");
  const t = textos(lingua);
  const [ecra, setEcra] = useState<Ecra>({ tipo: "carregar" });
  const [cred, setCred] = useState<Credencial | null>(codigo ? { codigo } : null);
  const [nome, setNome] = useState("");
  const [f, setF] = useState<EstadoForm>(FORM_VAZIO);
  const [pedido, setPedido] = useState<PedidoReserva | null>(null);
  const [errosServidor, setErrosServidor] = useState<ErroCampo[]>([]);
  const [aEnviar, setAEnviar] = useState(false);
  const [avisoForm, setAvisoForm] = useState("");
  const daWhatsApp = !!(entrada || codigo);
  const topo = useRef<HTMLDivElement>(null);

  useEffect(() => setLingua(linguaDoBrowser()), []);

  /** Decide o ecrã a partir de uma resposta do estado. */
  const encaminhar = useCallback((r: Resposta, deGuardado = false) => {
    if (r.resumo?.nome) setNome(r.resumo.nome);
    if (!r.ok) {
      if (r.estado === "invalido") {
        guardar(null);
        setEcra(deGuardado ? { tipo: "form" } : { tipo: "invalido" });
      } else if (r.estado === "pago" || r.estado === "confirmado") setEcra({ tipo: "confirmada" });
      else setEcra({ tipo: "erro" });
      return;
    }
    switch (r.estado) {
      case "espera":
        return setEcra({ tipo: "espera", r });
      case "confirmar_8h":
        return setEcra({ tipo: "noite" });
      case "recusado":
        return setEcra({ tipo: "recusado" });
      case "expirado":
        guardar(null);
        return setEcra({ tipo: "expirado" });
      case "valor":
      case "a_pagar":
        return setEcra((e) => (e.tipo === "valor" ? e : { tipo: "revelar", r }));
      case "pago":
      case "confirmado":
        return setEcra({ tipo: "confirmada" });
      default:
        return setEcra({ tipo: "erro" });
    }
  }, []);

  /** Pede o estado, com até 3 novas tentativas se o servidor estiver ocupado. */
  const estado = useCallback(async (c: Credencial): Promise<Resposta> => {
    let r: Resposta = { ok: false, estado: "ocupado" };
    for (let k = 0; k < 4; k++) {
      r = await pedirEstado(c);
      if (r.estado !== "ocupado") break;
      await esperar(3000);
    }
    return r;
  }, []);

  // arranque: volta da Stripe, volta pelo link do valor, separador com pedido guardado, ou formulário novo
  useEffect(() => {
    (async () => {
      if (codigo) {
        const c = { codigo };
        if (pago) {
          setEcra({ tipo: "aConfirmar" });
          return;
        }
        encaminhar(await estado(c));
        return;
      }
      const g = ler();
      if (g) {
        setNome(g.nome);
        setCred({ token: g.token });
        encaminhar(await estado({ token: g.token }), true);
        return;
      }
      setEcra({ tipo: "form" });
    })();
  }, [codigo, pago, encaminhar, estado]);

  // espera: pergunta o estado de poucos em poucos segundos (só com o separador à vista)
  useEffect(() => {
    if (ecra.tipo !== "espera" || !cred) return;
    let vivo = true;
    let x: ReturnType<typeof setTimeout>;
    const inicio = Date.now();
    const proximo = () => {
      x = setTimeout(perguntar, Date.now() - inicio < 60_000 ? 4000 : 8000);
    };
    async function perguntar() {
      if (!vivo) return;
      if (document.hidden) return; // retoma no visibilitychange
      const r = await pedirEstado(cred as Credencial);
      if (!vivo) return;
      if (r.estado === "ocupado" || (r.ok && r.estado === "espera")) {
        if (r.ok) setEcra((e) => (e.tipo === "espera" && JSON.stringify(e.r) !== JSON.stringify(r) ? { tipo: "espera", r } : e));
        return proximo();
      }
      encaminhar(r);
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
  }, [ecra.tipo, cred, encaminhar]);

  // volta da Stripe: pergunta até ver pago/confirmado (no máximo 2 minutos)
  useEffect(() => {
    if (ecra.tipo !== "aConfirmar" || !codigo) return;
    let vivo = true;
    (async () => {
      for (let k = 0; k < 40 && vivo; k++) {
        const r = await pedirEstado({ codigo });
        if (!vivo) return;
        if (r.resumo?.nome) setNome(r.resumo.nome);
        if (r.estado === "pago" || r.estado === "confirmado") return setEcra({ tipo: "confirmada" });
        if (r.estado === "invalido") return setEcra({ tipo: "invalido" });
        await esperar(3000);
      }
      if (vivo) setAvisoForm(t.pagamentoDemora);
    })();
    return () => {
      vivo = false;
    };
  }, [ecra.tipo, codigo, t.pagamentoDemora]);

  // cada ecrã novo começa no topo
  useEffect(() => {
    topo.current?.scrollIntoView({ block: "start" });
  }, [ecra.tipo]);

  async function pedir(p: PedidoReserva) {
    setAEnviar(true);
    setAvisoForm("");
    setErrosServidor([]);
    let r: Resposta = { ok: false, estado: "ocupado" };
    for (let k = 0; k < 3; k++) {
      r = await pedirValor(p);
      if (r.estado !== "ocupado") break;
      setAvisoForm(t.ocupado);
      await esperar(3000);
    }
    setAEnviar(false);
    if (r.ok && r.token) {
      const nomeCurto = p.nome.split(" ")[0];
      guardar({ token: r.token, id: r.id || "", nome: nomeCurto });
      setNome(nomeCurto);
      setPedido(p);
      setCred({ token: r.token });
      setAvisoForm("");
      encaminhar(r);
      return;
    }
    if (r.estado === "dados" && r.erros?.length) {
      setAvisoForm("");
      setErrosServidor(r.erros);
      return;
    }
    setAvisoForm(t.falha);
  }

  function novoPedido() {
    guardar(null);
    setCred(null);
    setPedido(null);
    setF(FORM_VAZIO);
    setEcra({ tipo: "form" });
  }

  const onConfirmada = useCallback(() => setEcra({ tipo: "confirmada" }), []);

  return (
    <>
      <Topo />
      <main
        ref={topo}
        className="px-6 pt-8 pb-16 md:pt-12 scroll-mt-0"
        style={{ background: "radial-gradient(ellipse 85% 65% at 50% 0%, var(--hub-graphite) 0%, var(--hub-black) 68%)" }}
      >
        {ecra.tipo === "carregar" && (
          <p role="status" className="text-center text-[var(--hub-muted)] text-sm py-24">
            {t.aCarregar}
          </p>
        )}
        {ecra.tipo === "form" && (
          <Formulario
            f={f}
            setF={setF}
            t={t}
            lingua={lingua}
            entrada={entrada}
            errosServidor={errosServidor}
            aEnviar={aEnviar}
            aviso={avisoForm}
            onPedir={pedir}
          />
        )}
        {ecra.tipo === "espera" && (
          <>
            <Espera r={ecra.r} pedido={pedido} t={t} />
            {daWhatsApp && (
              <p className="max-w-[480px] mx-auto mt-5 px-1 flex items-start gap-2.5 text-[var(--hub-muted)] text-sm leading-relaxed">
                <span className="text-[var(--hub-gold-texto)] mt-0.5">
                  <IconeWhats cls="w-4 h-4" />
                </span>
                {t.podeFechar}
              </p>
            )}
          </>
        )}
        {ecra.tipo === "noite" && <Aviso titulo={t.noite} />}
        {ecra.tipo === "recusado" && <Aviso titulo={t.recusado} />}
        {ecra.tipo === "expirado" && (
          <Aviso titulo={t.expirado}>
            <button type="button" onClick={novoPedido} className={`${E.botao} mt-5`}>
              {t.novoPedido}
            </button>
          </Aviso>
        )}
        {ecra.tipo === "revelar" && (
          <Aviso titulo={nome ? fmt(t.revelar, { nome }) : t.revelarSemNome}>
            <button type="button" onClick={() => setEcra({ tipo: "valor", r: ecra.r })} className={`${E.botao} mt-5`} autoFocus>
              {t.verValor}
            </button>
          </Aviso>
        )}
        {ecra.tipo === "valor" && cred && (
          <EcraValor r={ecra.r} cred={cred} t={t} lingua={lingua} whatsapp={daWhatsApp} onConfirmada={onConfirmada} onEstado={encaminhar} />
        )}
        {ecra.tipo === "aConfirmar" && <Aviso titulo={t.aConfirmarPagamento} texto={avisoForm || undefined} />}
        {ecra.tipo === "confirmada" && (
          <Aviso titulo={t.confirmada} texto={nome ? fmt(t.confirmadaNota, { nome }) : t.confirmadaNotaSemNome} />
        )}
        {ecra.tipo === "invalido" && <Aviso titulo={t.linkInvalido} />}
        {ecra.tipo === "erro" && (
          <Aviso titulo={t.falha}>
            <button type="button" onClick={() => location.reload()} className={`${E.botao} mt-5`}>
              {t.tentarDeNovo}
            </button>
          </Aviso>
        )}
      </main>
    </>
  );
}
