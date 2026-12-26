"use client";

// 26/12: «Ligar» reserva o cliente 15 minutos, para duas pessoas não ligarem ao mesmo.
// Nunca impede uma chamada por falha do sistema: só não abre se o servidor disser que outra pessoa está a ligar (ou que não pode ver o cliente).

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { Phone, PhoneCall } from "lucide-react";
import { CrmErro, telHref, type Cartao, type RespostaBase, type RespostaCliente, type RespostaFila } from "@/lib/crm/crm";
import { ESPERA_RESERVA_MS, LER_RESERVAS_MS, SEM_CONFIRMAR, decidir, iguais, marcaDe, vivas, type EmChamada, type Marca, type Marcas } from "@/lib/crm/emChamada";
import { BOTAO, BOTAO_NA_LINHA, BOTAO_OURO } from "./estilo";

type Pedir = <T extends RespostaBase>(corpo: Record<string, unknown>) => Promise<T>;

/** A minha reserva (ou uma tentativa sem confirmação): enquanto dura, o botão é um link normal e liga logo. */
interface Minha {
  fim: number;
  certa: boolean;
  /** a chamada foi aberta depois da espera: se o telemóvel a travou, falta um segundo toque */
  porAbrir: boolean;
}
interface Ligacoes {
  marcas: Marcas;
  minhas: Record<string, Minha>;
  avisos: Record<string, string>;
  aReservar: string;
  ligar: (c: Cartao, depois?: () => void) => void;
  ligarJa: (c: Cartao) => void;
  largar: (ref: string) => void;
}
const Contexto = createContext<Ligacoes | null>(null);
export const LigarProvider = Contexto.Provider;

const sem = <T,>(o: Record<string, T>, k: string): Record<string, T> => {
  if (!(k in o)) return o;
  const n = { ...o };
  delete n[k];
  return n;
};

function abrirTelefone(tel: string) {
  const a = document.createElement("a");
  a.href = tel;
  a.hidden = true;
  document.body.append(a);
  a.click();
  a.remove();
}

/** «onde» = o que está no ecrã: se a pessoa mudou de sítio durante a espera, a chamada já não abre. */
export function useLigacoes(pedirDireto: Pedir, onde: string) {
  const [marcas, setMarcas] = useState<Marcas>({});
  const [minhas, setMinhas] = useState<Record<string, Minha>>({});
  const [avisos, setAvisos] = useState<Record<string, string>>({});
  const [aReservar, setAReservar] = useState("");
  const ocupado = useRef(false), aRenovar = useRef(false), aLer = useRef(false), antigo = useRef(false), vivo = useRef(true);
  /** quando saiu o pedido mais recente cujas marcas já se usaram: uma resposta mais velha não as desfaz */
  const usadas = useRef(0);
  const ecra = useRef(onde);
  useEffect(() => {
    ecra.current = onde;
  }, [onde]);
  useEffect(() => {
    vivo.current = true;
    return () => void (vivo.current = false);
  }, []);

  /** O que a lista ou o cartão acabados de ler dizem destes clientes. */
  const absorver = useCallback((clientes: Cartao[] | undefined, lidaEm: number) => {
    if (!clientes?.length || lidaEm < usadas.current) return;
    usadas.current = lidaEm;
    setMarcas((m) => {
      const n = { ...m };
      for (const c of clientes) {
        const x = marcaDe(c.emChamada, lidaEm);
        if (x) n[c.ref] = x;
        else delete n[c.ref];
      }
      return iguais(m, n) ? m : n;
    });
  }, []);

  const pedir = useCallback(
    async <T extends RespostaBase>(corpo: Record<string, unknown>): Promise<T> => {
      const saiu = Date.now();
      const r = await pedirDireto<T>(corpo);
      if (corpo.action === "crmFila") absorver((r as unknown as RespostaFila).clientes, saiu);
      else if (corpo.action === "crmCliente") {
        const c = (r as unknown as RespostaCliente).cliente;
        if (c) absorver([c], saiu);
      }
      return r;
    },
    [pedirDireto, absorver],
  );

  /** Pede a reserva e regista o que o servidor disse (também quando a resposta chega depois dos 6 s). */
  const reservar = useCallback(
    async (ref: string): Promise<RespostaBase> => {
      const saiu = Date.now();
      const r = await pedirDireto<RespostaBase>({ action: "crmReservar", ref }).catch((e): RespostaBase => (e instanceof CrmErro ? { ...e.resposta, ok: false, motivo: e.motivo, message: e.message } : { ok: false, motivo: "erro" }));
      const d = decidir(r);
      if (d === "abrir") {
        antigo.current = false;
        usadas.current = Date.now();
        setMarcas((m) => sem(m, ref));
        setAvisos((a) => sem(a, ref));
        // menos 1 min: perto do fim volta a perguntar antes de ligar
        setMinhas((m) => ({ ...m, [ref]: { porAbrir: m[ref]?.porAbrir ?? false, fim: saiu + Math.max(1, (Number(r.minutos) || 15) - 1) * 60_000, certa: true } }));
      } else if (d === "em-chamada") {
        const x = r.emChamada as EmChamada | undefined;
        const marca: Marca = marcaDe(x, Date.now()) || { message: String(r.message || "Em chamada com outra pessoa"), fim: Date.now() + LER_RESERVAS_MS };
        usadas.current = Date.now();
        setMarcas((m) => ({ ...m, [ref]: marca }));
        setMinhas((m) => sem(m, ref));
        setAvisos((a) => sem(a, ref));
      }
      return r;
    },
    [pedirDireto],
  );

  const esquecer = useCallback((ref: string) => {
    setMinhas((m) => sem(m, ref));
    setAvisos((a) => sem(a, ref));
  }, []);
  const largar = useCallback(
    (ref: string) => {
      esquecer(ref);
      pedirDireto({ action: "crmReservar", ref, largar: 1 }).catch(() => {
        if (vivo.current) setAvisos((a) => ({ ...a, [ref]: "Não foi possível libertar o cliente. Fica livre sozinho daqui a 15 minutos." }));
      });
    },
    [pedirDireto, esquecer],
  );

  const ligar = useCallback(
    async (c: Cartao, depois?: () => void) => {
      if (ocupado.current) return; // um toque = um pedido
      ocupado.current = true;
      setAReservar(c.ref);
      setAvisos((a) => sem(a, c.ref));
      const lugar = ecra.current;
      const p = reservar(c.ref);
      let t: ReturnType<typeof setTimeout> | undefined;
      const r = await Promise.race([p, new Promise<null>((ok) => (t = setTimeout(() => ok(null), ESPERA_RESERVA_MS)))]);
      clearTimeout(t);
      ocupado.current = false;
      if (!vivo.current) return;
      setAReservar("");
      const d = decidir(r);
      if (d === "sessao" || d === "em-chamada") return;
      if (d === "recusado") return setAvisos((a) => ({ ...a, [c.ref]: String(r?.message || "Sem permissão para isto.") }));
      if (ecra.current !== lugar) {
        void p.then((x) => x.ok && vivo.current && largar(c.ref)); // foi para outro sítio: não abre a chamada nem prende o cliente
        return;
      }
      const certa = d === "abrir";
      if (!certa) setAvisos((a) => ({ ...a, [c.ref]: SEM_CONFIRMAR }));
      setMinhas((m) => ({ ...m, [c.ref]: { fim: m[c.ref]?.fim ?? Date.now() + 60_000, certa: m[c.ref]?.certa ?? certa, porAbrir: true } }));
      abrirTelefone(telHref(c.telefone));
      depois?.();
    },
    [reservar, largar],
  );
  /** Já é meu: o link abre sozinho e a reserva renova-se por trás. */
  const ligarJa = useCallback(
    (c: Cartao) => {
      setMinhas((m) => (m[c.ref] ? { ...m, [c.ref]: { ...m[c.ref], porAbrir: false } } : m));
      if (aRenovar.current) return;
      aRenovar.current = true;
      void reservar(c.ref).finally(() => (aRenovar.current = false));
    },
    [reservar],
  );

  // As reservas dos outros: de 30 em 30 s com a página à vista e ao voltar a ela
  useEffect(() => {
    const ler = async () => {
      if (document.hidden || aLer.current || antigo.current) return;
      aLer.current = true;
      const saiu = Date.now();
      try {
        const r = await pedirDireto<RespostaBase>({ action: "crmReservas" });
        if (!vivo.current || saiu < usadas.current || !Array.isArray(r.reservas)) return;
        usadas.current = saiu;
        const n: Marcas = {};
        for (const x of r.reservas as (EmChamada & { ref?: string })[]) {
          const m = marcaDe(x, saiu);
          if (m && x.ref) n[x.ref] = m;
        }
        setMarcas((m) => (iguais(m, n) ? m : n));
      } catch (e) {
        if (e instanceof CrmErro && e.motivo === "acao_desconhecida") antigo.current = true; // servidor ainda sem reservas: não insistir
      } finally {
        aLer.current = false;
      }
    };
    const aoMudar = () => {
      if (document.hidden) {
        // a página saiu da frente: o telemóvel abriu a chamada
        setMinhas((m) => (Object.values(m).some((x) => x.porAbrir) ? Object.fromEntries(Object.entries(m).map(([k, x]) => [k, { ...x, porAbrir: false }])) : m));
        return;
      }
      setMarcas((m) => vivas(m));
      setMinhas((m) => vivas(m));
      void ler();
    };
    const t = setInterval(() => void ler(), LER_RESERVAS_MS);
    document.addEventListener("visibilitychange", aoMudar);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", aoMudar);
    };
  }, [pedirDireto]);

  // Acabou o tempo: volta o «Ligar» sem esperar pela próxima leitura
  useEffect(() => {
    const fins = [...Object.values(marcas), ...Object.values(minhas)].map((x) => x.fim);
    if (!fins.length) return;
    const t = setTimeout(
      () => {
        setMarcas((m) => vivas(m));
        setMinhas((m) => vivas(m));
      },
      Math.max(0, Math.min(...fins) - Date.now()) + 50,
    );
    return () => clearTimeout(t);
  }, [marcas, minhas]);

  const valor = useMemo<Ligacoes>(
    () => ({ marcas, minhas, avisos, aReservar, ligar: (c, d) => void ligar(c, d), ligarJa, largar }),
    [marcas, minhas, avisos, aReservar, ligar, ligarJa, largar],
  );
  return { pedir, absorver, esquecer, valor };
}

export function BotaoLigar({ c, onClick, grande = false, linha = false, rotulo = "Ligar" }: { c: Cartao; /** só quando a chamada abre */ onClick?: () => void; grande?: boolean; linha?: boolean; rotulo?: string }) {
  const L = useContext(Contexto);
  const tel = telHref(c.telefone);
  if (!tel || !L) return <span className="text-xs text-[var(--dim)]">Sem número</span>;
  const marca = L.marcas[c.ref], minha = L.minhas[c.ref], espera = L.aReservar === c.ref, parado = !!L.aReservar;
  const tamanho = linha ? BOTAO_NA_LINHA : `${BOTAO} ${grande ? "h-12 w-full text-base" : "h-10 shrink-0"}`;
  if (marca)
    return (
      <p data-testid="em-chamada" role="status" className={`${tamanho} ${linha ? "sm:max-w-46 sm:text-[13px]" : grande ? "" : "max-w-52"} min-w-0 cursor-default! border border-sky-400/40 bg-sky-500/10 leading-tight whitespace-normal! text-sky-200 active:scale-100!`}>
        <PhoneCall aria-hidden className="size-4 shrink-0" />
        <span className="line-clamp-2 min-w-0 [overflow-wrap:anywhere]">{marca.message}</span>
      </p>
    );
  return (
    <a
      href={tel}
      data-testid="ligar"
      aria-disabled={parado || undefined}
      aria-busy={espera || undefined}
      onClick={(e) => {
        if (parado) return e.preventDefault();
        if (minha) {
          L.ligarJa(c);
          onClick?.();
          return; // o próprio link abre a chamada
        }
        e.preventDefault();
        L.ligar(c, onClick);
      }}
      className={`${linha ? `${BOTAO_NA_LINHA} bg-[var(--ouro)] text-[#0a0a0a] hover:bg-[var(--ouro-hover)]` : `${BOTAO_OURO} ${grande ? "h-12 w-full text-base" : "h-10 shrink-0 px-4"}`} ${espera ? "cursor-wait! opacity-70" : ""}`}
    >
      <Phone aria-hidden className={`size-4 ${espera ? "motion-safe:animate-pulse" : ""}`} strokeWidth={2.5} />
      {espera ? "A reservar…" : minha?.porAbrir && !linha ? "Ligar agora" : rotulo}
    </a>
  );
}

/** Por baixo do «Ligar»: o que o servidor respondeu e, no cartão, o segundo toque e o «foi engano». */
export function AvisoLigar({ c, completo = false }: { c: Cartao; completo?: boolean }) {
  const L = useContext(Contexto);
  const aviso = L?.avisos[c.ref], minha = L?.minhas[c.ref];
  if (!L || (!aviso && !(completo && minha))) return null;
  return (
    <div className="flex flex-col gap-1.5 text-sm">
      {aviso && (
        <p data-testid="aviso-ligar" role="status" className="rounded-lg border-l-2 border-[var(--ouro)] bg-[var(--ouro-suave)] px-3 py-2 text-[var(--texto)]">
          {aviso}
        </p>
      )}
      {completo && minha?.porAbrir && <p data-testid="segundo-toque" className="text-[var(--fraco)]">Se a chamada não abriu, toque em «Ligar agora».</p>}
      {completo && minha?.certa && (
        <button type="button" data-testid="largar" onClick={() => L.largar(c.ref)} className="h-9 cursor-pointer self-start text-[var(--fraco)] underline underline-offset-4 hover:text-[var(--texto)]">
          Foi engano: libertar o cliente
        </button>
      )}
    </div>
  );
}
