"use client";

// 26/12: o estado da janela «Marcar volta». Vive na página (não na janela): fechar a janela não pára a gravação.
import { useCallback, useEffect, useRef, useState } from "react";
import { getSession } from "@/lib/auth";
import { comCracha } from "@/lib/cracha";
import { avisarSeRecusada } from "@/lib/motoristaSessao";
import { HUB_CENTRAL_URL, type HubViagem } from "@/lib/trips";
import {
  INSISTE_MS, LIMITE_RESPOSTA_MS, corpoVolta, esperaVolta, formDaViagem, guardarPendente, lerPendente, lerRespostaVolta, validarVolta,
  type CampoVolta, type ErrosVolta, type FormVolta, type RespostaVolta, type VoltaPendente,
} from "@/lib/marcarVolta";

export type FaseVolta = "nada" | "formulario" | "a_guardar" | "sem_confirmacao" | "marcada";

async function enviar(p: VoltaPendente): Promise<RespostaVolta> {
  const corte = new AbortController(), relogio = setTimeout(() => corte.abort(), LIMITE_RESPOSTA_MS);
  try {
    // text/plain: pedido «simples», sem preflight (o Apps Script não responde a OPTIONS)
    const res = await fetch(HUB_CENTRAL_URL, {
      method: "POST", headers: { "Content-Type": "text/plain" }, redirect: "follow", signal: corte.signal,
      body: JSON.stringify(comCracha(corpoVolta(p.form, p.idPedido, p.idViagem))),
    });
    const j: unknown = JSON.parse(await res.text()), r = lerRespostaVolta(j, p.idPedido);
    if (r.tipo === "sessao") avisarSeRecusada(j); // a página vai para a entrada; o pedido fica guardado
    return r;
  } catch {
    return { tipo: "repetir" };
  } finally {
    clearTimeout(relogio);
  }
}

export function useMarcarVolta(aoMarcar: (dataIso: string) => void) {
  const [aberta, setAberta] = useState(false);
  const [fase, setFase] = useState<FaseVolta>("nada");
  const [form, setForm] = useState<FormVolta | null>(null);
  const [erros, setErros] = useState<ErrosVolta>({});
  const [recusa, setRecusa] = useState<string[]>([]);
  const [insiste, setInsiste] = useState(false);
  const [referencia, setReferencia] = useState("");
  const pedido = useRef({ idPedido: "", idViagem: "", desde: 0 });
  const volta = useRef(0);          // a corrida que manda; desmontar ou desistir muda-a
  const ocupada = useRef(false);    // tranca do toque: muda na hora, não espera pelo desenho
  const aoMarcarRef = useRef(aoMarcar);
  aoMarcarRef.current = aoMarcar;

  const gravar = useCallback(async (p: VoltaPendente) => {
    if (ocupada.current) return;
    ocupada.current = true;
    const eu = ++volta.current, fim = Date.now() + INSISTE_MS;
    guardarPendente(p);
    setFase("a_guardar"); setInsiste(false); setRecusa([]);
    for (let i = 0; ; i++) {
      const r = await enviar(p);
      if (eu !== volta.current) return;
      if (r.tipo === "sessao") return;
      if (r.tipo === "gravada") {
        guardarPendente(null);
        setReferencia(r.referencia); setFase("marcada");
        ocupada.current = false;
        aoMarcarRef.current(p.form.data);
        return;
      }
      if (r.tipo === "recusada") {
        guardarPendente(null);
        setRecusa(r.erros); setFase("formulario");
        ocupada.current = false;
        return;
      }
      if (Date.now() >= fim) { setFase("sem_confirmacao"); ocupada.current = false; return; }
      setInsiste(true);
      await new Promise((ok) => setTimeout(ok, esperaVolta(i)));
      if (eu !== volta.current) return;
    }
  }, []);

  // A página fechou a meio de uma gravação: continua com o mesmo idPedido
  useEffect(() => {
    const s = getSession(), p = s?.role === "admin" ? lerPendente(s.name) : null;
    if (p) {
      pedido.current = { idPedido: p.idPedido, idViagem: p.idViagem, desde: p.desde };
      setForm(p.form);
      void gravar(p);
    }
    return () => { volta.current++; ocupada.current = false; };
  }, [gravar]);

  /** O botão do cartão. Com uma volta ainda por confirmar, mostra essa: uma de cada vez. */
  const abrir = useCallback((v: HubViagem) => {
    setAberta(true);
    if (ocupada.current || fase === "sem_confirmacao") return;
    pedido.current = { idPedido: crypto.randomUUID(), idViagem: String(v.id ?? ""), desde: 0 };
    setForm(formDaViagem(v)); setErros({}); setRecusa([]); setReferencia(""); setFase("formulario");
  }, [fase]);

  const mudar = useCallback((c: CampoVolta, valor: string) => {
    setForm((f) => f && { ...f, [c]: valor });
    setErros((e) => (e[c] ? { ...e, [c]: undefined } : e));
  }, []);

  const confirmar = useCallback(() => {
    if (!form || ocupada.current) return;
    if (fase === "formulario") {
      const e = validarVolta(form);
      setErros(e);
      if (Object.keys(e).length) return;
    }
    pedido.current.desde ||= Date.now(); // a hora do 1.º envio: é daí que a HUB-Central conta
    void gravar({ quem: getSession()?.name ?? "", ...pedido.current, form });
  }, [form, fase, gravar]);

  /** Fecha a janela. A gravar ou por confirmar, fica a faixa em baixo. */
  const fechar = useCallback(() => {
    setAberta(false);
    if (fase === "formulario" || fase === "marcada") setFase("nada");
  }, [fase]);
  /** Só depois de o servidor não confirmar: deixa de perguntar por este pedido. */
  const desistir = useCallback(() => {
    volta.current++; ocupada.current = false;
    guardarPendente(null); setAberta(false); setFase("nada");
  }, []);

  return { aberta, fase, form, erros, recusa, insiste, referencia, abrir, mostrar: () => setAberta(true), mudar, confirmar, fechar, desistir };
}
export type MarcarVoltaEstado = ReturnType<typeof useMarcarVolta>;
