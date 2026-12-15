// ───────────────────────────────────────────────────────────────
//  venda/acaoIA.ts — o «Melhorar» e a tradução da nota, pela rota /api/assistente (orçamento rápido, 14/12).
//
//  A IA corre no SITE (a chave GEMINI_API_KEY nunca vai ao browser), mas só para quem entrou no CRM: o HUB-Central dá,
//  no crmEntrar, um PASSE assinado (HMAC-SHA256 com o CRM_LINK_SEGREDO, o mesmo segredo do bilhete do link, com o
//  prefixo «ia.» para que um nunca valha pelo outro) com a validade da sessão. Sem passe válido, sem segredo ou sem
//  chave → «ia_desligada»: o ecrã esconde o «Melhorar» e a nota segue como a assistente a escreveu.
//  Nada do texto vai para os registos: só a linha do vigia (tarefa, língua, motivos, semana).
// ───────────────────────────────────────────────────────────────

import { createHmac, timingSafeEqual } from "node:crypto";
import { melhorarNota, traduzirNota, type Resultado, type ViagemParaIA } from "./iaVenda";
import { avisosDaNota, type Lingua } from "./vigia";

export const ACCOES_IA = new Set(["vendaMelhorar", "vendaTraduzir"]);
const LINGUAS: Lingua[] = ["PT", "EN", "ES", "FR", "IT"];

export interface Passe {
  /** o nome de quem entrou (só para o registo; nunca o texto) */
  n: string;
  /** vale até (ms) */
  e: number;
}

const b64 = (s: string) => Buffer.from(s, "utf8").toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const assinar = (corpo: string, segredo: string) => createHmac("sha256", segredo).update("ia." + corpo, "utf8").digest("hex");

/** Faz um passe (o que o backend faz no crmEntrar; aqui só para os testes e o ensaio). */
export function fazerPasse(p: Passe, segredo: string): string {
  const c = b64(JSON.stringify({ ia: 1, ...p }));
  return c + "." + assinar(c, segredo);
}

/** Confere o passe; null = falso, estragado ou vencido. */
export function lerPasse(passe: unknown, segredo: string, agoraMs: number): Passe | null {
  if (!segredo || typeof passe !== "string" || passe.length > 1000) return null;
  const i = passe.lastIndexOf(".");
  if (i <= 0) return null;
  const corpo = passe.slice(0, i), assin = passe.slice(i + 1);
  if (!/^[A-Za-z0-9_-]+$/.test(corpo) || !/^[0-9a-f]{64}$/.test(assin)) return null;
  const x = Buffer.from(assinar(corpo, segredo), "utf8"), y = Buffer.from(assin, "utf8");
  if (x.length !== y.length || !timingSafeEqual(x, y)) return null;
  try {
    const o = JSON.parse(Buffer.from(corpo.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8")) as Passe & { ia?: number };
    if (o.ia !== 1 || !(Number(o.e) > agoraMs)) return null;
    return { n: String(o.n || ""), e: Number(o.e) };
  } catch {
    return null;
  }
}

const txt = (x: unknown, max: number) => String(x ?? "").replace(/\s+/g, " ").trim().slice(0, max);

/** A viagem que veio do ecrã, limpa (só os campos permitidos: nunca nome, telefone nem preço). */
export function viagemDoPedido(v: unknown): ViagemParaIA | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  const L = String(o.lingua || "").toUpperCase() as Lingua;
  const r: ViagemParaIA = {
    origem: txt(o.origem, 120),
    destino: txt(o.destino, 120),
    dataHora: txt(o.dataHora, 40),
    pessoas: Math.max(1, Math.min(16, Math.round(Number(o.pessoas) || 1))),
    categoria: txt(o.categoria, 40),
    lingua: LINGUAS.includes(L) ? L : "EN",
  };
  return r.origem || r.destino ? r : null;
}

export interface DepIA {
  segredo: string;
  chave: string;
  agoraMs: number;
  fazerPedido?: typeof fetch;
}

/** O que o ecrã recebe (o Resultado sem o uso nem o modelo; o texto é sempre seguro de mostrar). */
/** `deVolta` (só na tradução que passou): a tradução de volta para português, que a assistente vê por baixo da tradução */
export type RespostaIA = { ok: true; texto: string; daIA: boolean; sugestao: string; deVolta?: string; motivos: string[]; avisos: string[]; aviso?: string; ms: number } | { ok: false; motivo: string };

const paraEcra = (r: Resultado, avisos: string[]): RespostaIA => ({ ok: true, texto: r.texto, daIA: r.daIA, sugestao: r.daIA ? r.sugestao : "", ...(r.daIA && r.deVolta ? { deVolta: r.deVolta } : {}), motivos: r.motivos, avisos, aviso: r.aviso, ms: r.ms });

export async function acaoIA(corpo: Record<string, unknown>, d: DepIA): Promise<RespostaIA> {
  if (!d.segredo || !d.chave) return { ok: false, motivo: "ia_desligada" };
  if (!lerPasse(corpo.passeIA, d.segredo, d.agoraMs)) return { ok: false, motivo: "ia_desligada" };
  const L = String(corpo.lingua || "").toUpperCase() as Lingua;
  if (corpo.action === "vendaTraduzir" && !LINGUAS.includes(L)) return { ok: false, motivo: "pedido_invalido" };
  const nota = txt(corpo.nota, 400);
  if (!nota) return { ok: false, motivo: "sem_nota" };
  // a nota da própria assistente passa no vigia antes de tudo (decisão do Junior): com avisos, não vai à IA
  const avisos = avisosDaNota(nota);
  if (avisos.length) return { ok: true, texto: nota, daIA: false, sugestao: "", motivos: ["nota_da_assistente"], avisos, ms: 0 };
  if (corpo.action === "vendaMelhorar") return paraEcra(await melhorarNota(nota, viagemDoPedido(corpo.viagem), d.fazerPedido, d.chave), []);
  return paraEcra(await traduzirNota(nota, L, d.fazerPedido, d.chave), []);
}
