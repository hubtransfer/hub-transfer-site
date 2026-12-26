// ───────────────────────────────────────────────────────────────
//  crm/rapidez.ts — o CRM a responder na hora (22/12, pedido do Junior).
//  Cada pedido ao HUB-Central leva 5 a 10 s; o ecrã deixa de esperar por ele:
//   1. a última lista conhecida aparece logo e atualiza-se por trás;
//   2. o que o próximo cliente vai precisar (histórico, serviços) é pedido antes;
//   3. o resultado da chamada guarda-se por trás, com aviso e nova tentativa.
//  Tudo vive só no sessionStorage deste separador (como o crachá) e as listas apagam-se com a sessão.
//  Regra: nada aqui diz «guardado», «pago» nem mostra um link sem a resposta verdadeira do servidor.
// ───────────────────────────────────────────────────────────────

import type { Cartao, RespostaBase, RespostaCliente, RespostaFila, RespostaRegistar } from "./crm";

// ── 1. A última lista conhecida ─────────────────────────────────

export const CHAVE_LISTAS = "hub_crm_listas";
export const CHAVE_POR_GUARDAR = "hub_crm_por_guardar";
/** Uma lista com mais de 2 h já não serve para começar a ligar. */
export const LISTA_MAX_MS = 2 * 3600_000;
const LISTAS_MAX = 4;

export interface ListaGuardada {
  em: number;
  r: RespostaFila;
}
interface Caixa {
  dono: string;
  listas: Record<string, ListaGuardada>;
}

const ler = <T,>(chave: string): T | null => {
  try {
    return JSON.parse(sessionStorage.getItem(chave) || "null") as T | null;
  } catch {
    return null;
  }
};
const escrever = (chave: string, v: unknown) => {
  try {
    sessionStorage.setItem(chave, JSON.stringify(v));
  } catch {
    /* sem espaço ou sem armazenamento: fica só na memória da página */
  }
};

/** dono = o crachá da sessão; hoje = «yyyy-MM-dd»; dia = null para a fila de hoje. Só devolve o que é desta sessão, do dia certo e recente. */
export function lerLista(dono: string, hoje: string, dia: string | null, agora = Date.now()): ListaGuardada | null {
  const c = ler<Caixa>(CHAVE_LISTAS);
  if (!c || c.dono !== dono) return null;
  const l = c.listas?.[dia || `fila:${hoje}`];
  if (!l || !Array.isArray(l.r?.clientes) || !(agora - l.em < LISTA_MAX_MS) || agora < l.em) return null;
  return l;
}

export function guardarLista(dono: string, hoje: string, dia: string | null, r: RespostaFila, agora = Date.now()) {
  const c = ler<Caixa>(CHAVE_LISTAS);
  const listas = c && c.dono === dono ? c.listas || {} : {};
  listas[dia || `fila:${hoje}`] = { em: agora, r };
  for (const k of Object.keys(listas).sort((a, b) => listas[b].em - listas[a].em).slice(LISTAS_MAX)) delete listas[k];
  escrever(CHAVE_LISTAS, { dono, listas });
}

export function apagarListas() {
  try {
    sessionStorage.removeItem(CHAVE_LISTAS);
  } catch {
    /* nada */
  }
}

// ── 2. O que se pede antes ──────────────────────────────────────

type Pedir = <T extends RespostaBase>(corpo: Record<string, unknown>) => Promise<T>;

/** Só leituras. O histórico vale 5 min; os serviços (preços e interruptores), 10 min: a venda é sempre conferida no servidor. */
const VALE_MS: Record<string, number> = { crmCliente: 5 * 60_000, crmVendaServicos: 10 * 60_000 };
/** Estas acções mudam o histórico do cliente: o que estava preparado deixa de servir. */
const MUDAM = new Set(["crmRegistar", "crmNotaVoz", "crmCarrinho", "crmGooglePedir", "crmGoogleAvaliou", "crmVendaCriar"]);

const chaveDe = (corpo: Record<string, unknown>) => `${String(corpo.action)}|${String(corpo.ref || "")}|${String(corpo.telefone || "")}`;

/** Um «pedir» com memória: a mesma leitura pedida duas vezes (preparada e depois aberta) é um só pedido ao servidor. */
export function comPreparacao(pedir: Pedir, agora: () => number = Date.now) {
  const m = new Map<string, { em: number; p: Promise<RespostaBase> }>();
  const esquecer = (ref: string) => m.delete(chaveDe({ action: "crmCliente", ref }));
  const pedirJa: Pedir = async <T extends RespostaBase>(pedido: Record<string, unknown>): Promise<T> => {
    // 26/12: «semMemoria» = não serve o que está em memória (não vai ao servidor)
    const { semMemoria, ...corpo } = pedido;
    const accao = String(corpo.action), vale = VALE_MS[accao];
    if (!vale) {
      if (!MUDAM.has(accao)) return pedir<T>(corpo);
      const ref = String(corpo.ref || "");
      esquecer(ref);
      try {
        return await pedir<T>(corpo);
      } finally {
        esquecer(ref); // o que tenha sido pedido a meio pode ainda não trazer a mudança
      }
    }
    const k = chaveDe(corpo), ja = m.get(k);
    if (!semMemoria && ja && agora() - ja.em < vale) return ja.p as Promise<T>;
    const p = pedir<T>(corpo);
    const eu = { em: agora(), p: p as Promise<RespostaBase> };
    m.set(k, eu);
    if (m.size > 60) m.delete(m.keys().next().value as string);
    p.catch(() => m.get(k) === eu && m.delete(k)); // falhou: quando a assistente abrir, pede outra vez
    return p;
  };
  /** Pede por trás, um grupo de cada vez (para não encher o servidor); as falhas ficam caladas. */
  const preparar = async (corpos: Record<string, unknown>[][], vivo: () => boolean = () => true) => {
    for (const grupo of corpos) {
      if (!vivo()) return;
      await Promise.all(grupo.map((c) => pedirJa(c).catch(() => null)));
    }
  };
  return { pedir: pedirJa, preparar, esquecer };
}

// ── 3. Guardar por trás ─────────────────────────────────────────

export type EstadoGuardar = "a-guardar" | "a-confirmar" | "erro";

export interface PorGuardar {
  /** vai no pedido como «chave»: o backend pode usá-la para nunca gravar duas vezes a mesma chamada */
  chave: string;
  quem: string;
  cartao: Cartao;
  resultado: string;
  corpo: Record<string, unknown>;
  /** hora de Lisboa do toque, «yyyy-MM-dd HH:mm» */
  em: string;
  estado: EstadoGuardar;
  erro?: string;
  /** quando saiu o último pedido (ms; 0 = nenhum): antes de o repetir, confirma se ficou gravado */
  saiuEm: number;
}

/** As que ficaram por guardar de quem está a usar (sobrevivem a recarregar a página e a uma sessão que acaba). */
export const lerPorGuardar = (quem: string): PorGuardar[] => (ler<PorGuardar[]>(CHAVE_POR_GUARDAR) || []).filter((x) => x && x.quem === quem && x.cartao?.ref && x.corpo);
export function gravarPorGuardar(quem: string, lista: PorGuardar[]) {
  const outros = (ler<PorGuardar[]>(CHAVE_POR_GUARDAR) || []).filter((x) => x && x.quem !== quem);
  escrever(CHAVE_POR_GUARDAR, [...outros, ...lista]);
}

const minutos = (t: string) => Date.parse(`${t.slice(0, 10)}T${t.slice(11, 16)}:00Z`) / 60_000;

/** O servidor já tem esta chamada? (o mesmo resultado, uma chamada diferente da que o cartão trazia, e da hora do toque para a frente) */
export function jaFicouGuardada(x: Pick<PorGuardar, "cartao" | "resultado" | "em">, r: RespostaCliente): boolean {
  const u = String(r.cliente?.ultimaChamada || "");
  if (u.length < 16 || u === String(x.cartao.ultimaChamada || "") || r.cliente.resultadoChamada !== x.resultado) return false;
  return minutos(u) >= minutos(x.em) - 5; // 5 min de folga para o relógio do aparelho
}

/** Sem resposta clara não se sabe se gravou. As outras recusas são certas: não gravou. */
const DUVIDA = new Set(["tempo", "rede", "erro"]);
export const ficouEmDuvida = (motivo: string) => DUVIDA.has(motivo);

/** Um pedido cuja resposta se perdeu pode ainda estar a ser escrito: só se pergunta (e repete) 20 s depois de ter saído. */
export const FOLGA_ESCRITA_MS = 20_000;

/** Guarda uma chamada. Se a resposta se perder, pergunta primeiro ao servidor se ficou gravada e só repete se não ficou (uma vez sozinha). */
export async function guardarChamada(
  x: PorGuardar,
  d: { pedir: Pedir; motivo: (e: unknown) => string; muda: (o: Partial<PorGuardar>) => void; esperar?: (ms: number) => Promise<void>; agora?: () => number },
): Promise<RespostaRegistar> {
  const esperar = d.esperar || ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const agora = d.agora || Date.now;
  let saiuEm = x.saiuEm;
  const confirmar = async (): Promise<RespostaRegistar | null> => {
    d.muda({ estado: "a-confirmar", erro: undefined });
    const falta = saiuEm + FOLGA_ESCRITA_MS - agora();
    if (falta > 0) await esperar(Math.min(falta, FOLGA_ESCRITA_MS));
    const r = await d.pedir<RespostaCliente>({ action: "crmCliente", ref: x.cartao.ref });
    return jaFicouGuardada(x, r) ? { ok: true, etiqueta: String(r.cliente.etiqueta || ""), avisos: [], link: null } : null;
  };
  if (saiuEm) {
    const ja = await confirmar();
    if (ja) return ja;
  }
  for (let vez = 1; ; vez++) {
    saiuEm = agora();
    d.muda({ estado: "a-guardar", erro: undefined, saiuEm });
    try {
      return await d.pedir<RespostaRegistar>(x.corpo);
    } catch (e) {
      if (!ficouEmDuvida(d.motivo(e))) throw e;
      const ja = await confirmar();
      if (ja) return ja;
      if (vez >= 2) throw e;
    }
  }
}
