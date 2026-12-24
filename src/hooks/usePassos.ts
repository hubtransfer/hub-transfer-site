"use client";

// Liga o motor dos passos (src/lib/passos.ts) ao telemóvel: localStorage, rede, GPS e os avisos do browser.
import { useCallback, useEffect, useRef, useState } from "react";
import { HUB_CENTRAL_URL, type HubViagem } from "@/lib/trips";
import { getSession } from "@/lib/auth";
import { crachaParam } from "@/lib/cracha";
import { chaveNome } from "@/lib/motoristaSessao";
import { criarMotor, novoIdPedido, PARABENS_MS, CHAVE_FILA, type Motor, type Passo, type Recusa, type Sinal, type TipoPasso } from "@/lib/passos";
import { pedirPosicao, posicaoRecente } from "@/lib/posicao";
import { clearCachedTrips } from "@/lib/trips-cache";
import { apagarProvasJaEnviadas } from "@/lib/provasGuardadas";

/** GET à HUB-Central que sobrevive ao fecho da app (keepalive) e nunca fica pendurado. */
async function pedir(params: Record<string, string>, limiteMs: number): Promise<unknown> {
  const c = new AbortController(), h = setTimeout(() => c.abort(), limiteMs);
  try {
    const res = await fetch(`${HUB_CENTRAL_URL}?${new URLSearchParams({ ...params, t: String(Date.now()) })}${crachaParam()}`, { redirect: "follow", keepalive: true, signal: c.signal });
    if (!res.ok) throw new Error("HTTP " + res.status);
    return await res.json();
  } finally {
    clearTimeout(h);
  }
}

async function trancar(chave: string, f: () => Promise<void>): Promise<boolean> {
  if (typeof navigator === "undefined" || !navigator.locks) { await f(); return true; }
  return navigator.locks.request(`hub-passo-${chave}`, { ifAvailable: true }, async (l) => { if (!l) return false; await f(); return true; });
}

interface Opcoes {
  /** A lista de um dia pedida agora (o store também a aproveita para o ecrã). */
  lerDia: (dia: string) => Promise<{ sessao: true } | { viagens: HubViagem[] }>;
  aoSessaoRecusada: () => void;
  aoRecusar: () => void;
}

export function usePassos(o: Opcoes) {
  const opc = useRef(o);
  opc.current = o;
  const motor = useRef<Motor | null>(null);
  const [estado, setEstado] = useState<{ passos: Passo[]; recusas: Recusa[]; sinal: Sinal; agora: number; desde: number }>({ passos: [], recusas: [], sinal: null, agora: 0, desde: 0 });
  const quem = useRef("");

  useEffect(() => {
    let anterior = "";
    const desde = Date.now(); // a app abriu agora
    const mostrar = () => {
      const m = motor.current;
      if (!m) return;
      const novo = { passos: m.passos(), recusas: m.recusas(), sinal: m.sinal() };
      const chave = JSON.stringify([novo.passos.map((p) => [p.idPedido, p.estado]), novo.recusas, novo.sinal]);
      if (chave === anterior) return;
      anterior = chave;
      setEstado({ ...novo, agora: Date.now(), desde });
    };
    const m = criarMotor({
      armazem: window.localStorage,
      agora: () => Date.now(),
      pedir,
      lerDia: (dia) => opc.current.lerDia(dia),
      temSessao: (quem) => { const s = getSession(); return !!s?.cracha && s.role === "driver" && chaveNome(s.name) === quem; },
      emLinha: () => navigator.onLine !== false,
      posicaoRecente, pedirPosicao, novoId: novoIdPedido, trancar,
      agendar: (f, ms) => setTimeout(f, ms),
      cancelar: (h) => clearTimeout(h as ReturnType<typeof setTimeout>),
      aoMudar: mostrar,
      aoSessaoRecusada: () => opc.current.aoSessaoRecusada(),
      aoRecusar: () => opc.current.aoRecusar(),
      libertarEspaco: () => { clearCachedTrips(); apagarProvasJaEnviadas(); },
    });
    motor.current = m;
    if (quem.current) m.iniciar(quem.current);
    const acordar = () => { if (document.visibilityState === "visible") { m.acordar(); mostrar(); } };
    const visibilidade = () => (document.visibilityState === "visible" ? acordar() : m.adormecer());
    const semRede = () => mostrar();
    const outroSeparador = (e: StorageEvent) => { if (e.key === CHAVE_FILA) mostrar(); };
    const fechar = () => m.adormecer();
    document.addEventListener("visibilitychange", visibilidade);
    window.addEventListener("online", acordar);
    window.addEventListener("offline", semRede);
    window.addEventListener("storage", outroSeparador);
    window.addEventListener("pagehide", fechar);
    return () => {
      m.parar();
      motor.current = null;
      document.removeEventListener("visibilitychange", visibilidade);
      window.removeEventListener("online", acordar);
      window.removeEventListener("offline", semRede);
      window.removeEventListener("storage", outroSeparador);
      window.removeEventListener("pagehide", fechar);
    };
  }, []);

  // 24/12: quem mostra a lista chama isto na MESMA altura, para os passos já virem por cima dela no primeiro desenho. (Era um efeito à
  // parte: a lista guardada aparecia um instante sozinha, com a viagem no estado antigo.)
  const iniciar = useCallback((motorista: string) => { quem.current = motorista; motor.current?.iniciar(motorista); }, []);

  // «Viagem concluída com sucesso!» fica PARABENS_MS no cartão; depois a viagem passa para as concluídas
  useEffect(() => {
    const falta = estado.passos.filter((p) => p.tipo === "FINALIZADO").map((p) => Date.parse(p.feitoEm) + PARABENS_MS - Date.now()).filter((ms) => ms > 0);
    if (!falta.length) return;
    const h = setTimeout(() => setEstado((e) => ({ ...e, agora: Date.now() })), Math.min(...falta) + 20);
    return () => clearTimeout(h);
  }, [estado]);

  const dar = useCallback((v: HubViagem, tipo: TipoPasso, dia: string, antes: number) => motor.current?.dar(v, tipo, dia, antes) ?? false, []);
  const listaLida = useCallback((dia: string, inicio: number, viagens: HubViagem[]) => motor.current?.listaLida(dia, inicio, viagens) ?? null, []);
  const fecharRecusa = useCallback((id: string) => motor.current?.fecharRecusa(id), []);
  const porGuardar = useCallback(() => motor.current?.porGuardar() ?? 0, []);
  return { ...estado, iniciar, dar, listaLida, fecharRecusa, porGuardar };
}
