// ───────────────────────────────────────────────────────────────
//  crm/venda.ts — fechar a venda durante a chamada (07/12).
//  O contrato com o HUB-Central (CRM_VENDA.js · docs/2026-12-07-crm-venda.md)
//  e as contas puras do ecrã. Quem decide o preço e a aprovação é
//  sempre o servidor; aqui só se avisa antes de enviar.
// ───────────────────────────────────────────────────────────────

import type { RespostaBase } from "./crm";
import type { Lugar as LugarGoogle } from "@/lib/reserva/contrato";

export type Sentido = "chegada" | "partida" | "entre_moradas";
/** Um lugar do Google (com placeId e coordenadas) ou só o texto escrito (sem preço pelas zonas). */
export type LugarVenda = LugarGoogle | { texto: string };

export interface Servico {
  codigo: string;
  nome: string;
  viagens: number;
  transfer: boolean;
}

export interface RespostaServicos extends RespostaBase {
  servicos: Servico[];
  descontoMax: number;
  admin: boolean;
  ensaio: boolean;
  falta: string[];
  envio: "age" | "regista" | "nada";
}

export interface ErroCampoVenda {
  campo: string;
  motivo: string;
}

export interface RespostaCotar extends RespostaBase {
  sugerido: number | null;
  regra: string;
  viatura: string;
  descontoMax: number;
  admin: boolean;
  valor: number | null;
  desconto: number;
  precisaAprovacao: boolean;
  motivoAprovacao: "" | "desconto" | "sem_preco";
  erros: ErroCampoVenda[];
  avisos: string[];
}

export type EstadoVenda = "espera" | "aprovada" | "recusada" | "link" | "paga" | "expirada" | "desconto_expirado";

export interface Venda {
  id: string;
  estado: EstadoVenda;
  servico: string;
  resumo: string;
  sugerido: number | null;
  valor: number | null;
  desconto: number;
  aprovadoPor: string;
  carrinho: string;
  pagamento: string;
  enviado: boolean;
  reenvios: number;
  /** 08/12: o link curto que saiu do site (https://hubtransfer.pt/p/XXXXXX) e a sessão da Stripe */
  curto?: string;
  sessao?: string;
}

export interface RespostaVenda extends RespostaBase {
  venda: Venda;
  /** 08/12: o bilhete assinado para o site criar o link (vazio = o link sai do backend, como antes) */
  bilhete?: string;
  precisaAprovacao?: boolean;
  motivoAprovacao?: string;
  falta?: string[];
  aviso?: string;
}

export interface RespostaLink extends RespostaBase {
  url?: string;
  expiraEm?: string;
  pagamento?: string;
  carrinho?: string;
  total?: number;
  venda?: Venda;
}

/** 08/12: o link criado pelo site (crmLinkCriar) */
export interface RespostaLinkSite extends RespostaBase {
  url: string;
  curto: string;
  sessao: string;
  expiraEm: string;
  total: number;
}

/** 08/12: a Stripe diz se já está pago (crmLinkPago) */
export interface RespostaPagoSite extends RespostaBase {
  pago: boolean;
  estado: string;
}

/** Sem as variáveis na Vercel (ou um bilhete que o site não aceita): o link sai do backend, como antes. */
export const linkSiteIndisponivel = (motivo: unknown) => motivo === "nao_configurado" || motivo === "bilhete";

/** O que o ecrã mostra: o estado do servidor, mas um link que o site acabou de criar fica «link» até o servidor saber dele. */
export function juntarVenda(servidor: Venda, sessaoNoEcra: string | undefined, urlNoEcra: string | undefined): Venda {
  if (sessaoNoEcra && servidor.estado === "aprovada") return { ...servidor, estado: "link", curto: urlNoEcra || servidor.curto, sessao: sessaoNoEcra };
  return servidor;
}

export interface RespostaEnviar extends RespostaBase {
  enviado?: boolean;
  venda?: Venda;
  reenvios?: number;
}

export interface RespostaEstado extends RespostaBase {
  venda?: Venda;
  bilhete?: string;
  pago?: boolean;
  pagoEm?: string;
}

export interface RespostaNovoCliente extends RespostaBase {
  criado?: boolean;
  existe?: boolean;
  ref?: string;
  cliente?: { ref: string; nome: string; telefone: string; lingua: string };
}

/** O que a assistente preenche (o formulário). */
export interface FormVenda {
  servico: string;
  data: string;
  hora: string;
  origem: LugarVenda | null;
  origemAero: boolean;
  destino: LugarVenda | null;
  destinoAero: boolean;
  pessoas: number;
  malasGrandes: number;
  malasCabine: number;
  criancas: number[];
  voo: string;
  nome: string;
  /** o preço escrito (€, «45» ou «45,50»); vazio = o da tabela */
  preco: string;
  nota: string;
}

/** O ecrã pergunta o estado de 5 em 5 s (o servidor só pergunta à Stripe de 20 em 20 s). */
export const VENDA_POLL_MS = 5_000;
/** 08/12: «A preparar o link…» — quantas vezes o ecrã tenta sozinho (de VENDA_POLL_MS em VENDA_POLL_MS: 3 min). */
export const LINK_TENTATIVAS = 36;
/** 08/12: o servidor ainda não fez o link (a tranca do sistema ocupada, ou demorou): o ecrã espera e tenta outra vez, sem erro. */
export function linkAPreparar(e: unknown): boolean {
  const m = e && typeof e === "object" && "motivo" in e ? String((e as { motivo?: unknown }).motivo || "") : "";
  return m === "a_preparar" || m === "ocupado" || m === "tempo";
}
export const MAX_PAX = 16;
export const MAX_MALAS = 20;

/** PURA: o sentido pelas moradas (como a gaveta do site): chegada se a origem é um aeroporto, partida se o destino é. */
export function sentidoDe(origemAero: boolean, destinoAero: boolean): Sentido {
  if (origemAero) return "chegada";
  if (destinoAero) return "partida";
  return "entre_moradas";
}

export const SENTIDO_TXT: Record<Sentido, string> = { chegada: "🛬 Chegada", partida: "🛫 Partida", entre_moradas: "🚗 Entre moradas" };

/** PURA: «45», «45,50», «1.200,00 €» → 45 / 45.5 / 1200; vazio ou inválido → null. */
export function lerEuros(s: string): number | null {
  let t = String(s ?? "").replace(/€|eur(os)?/gi, "").replace(/\s/g, "");
  if (!t) return null;
  if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(t)) t = t.replace(/\./g, "");
  t = t.replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
  return Math.round(Number(t) * 100) / 100;
}

/** PURA: 22 → «22,00 €». */
export function eur(n: number | null | undefined): string {
  if (n === null || n === undefined || !isFinite(Number(n))) return "—";
  return `${Number(n).toFixed(2).replace(".", ",")} €`;
}

/** PURA: o desconto em % sobre o preço da tabela (0 se não houver tabela ou se o preço for maior), com uma casa. */
export function descontoPct(sugerido: number | null, valor: number | null): number {
  if (sugerido === null || valor === null || !(sugerido > 0) || valor >= sugerido) return 0;
  return Math.round(((sugerido - valor) * 1000) / sugerido) / 10;
}

/** PURA: o telefone para o servidor: com «+» quando tem indicativo (mais de 9 algarismos); senão vazio (o servidor usa o da ficha). */
export function telefoneComIndicativo(digitos: string): string {
  const d = String(digitos || "").replace(/\D/g, "").replace(/^00/, "");
  return d.length > 9 ? `+${d}` : "";
}

/** PURA: o corpo da cotação e da venda (o que vai ao servidor). */
export function corpoVenda(f: FormVenda, servicos: Servico[]): Record<string, unknown> {
  const s = servicos.find((x) => x.codigo === f.servico);
  const comMoradas = !!s && (s.transfer || s.viagens > 0);
  const transfer = !!s?.transfer;
  const o: Record<string, unknown> = {
    servico: f.servico,
    data: f.data,
    hora: f.hora,
    pessoas: f.pessoas,
    malasGrandes: f.malasGrandes,
    malasCabine: f.malasCabine,
    criancas: f.criancas,
    nome: f.nome.trim(),
  };
  if (transfer) o.sentido = sentidoDe(f.origemAero, f.destinoAero);
  if (comMoradas) {
    if (f.origem) o.origem = f.origem;
    if (f.destino) o.destino = f.destino;
  }
  if (transfer && (f.origemAero || f.destinoAero) && f.voo.trim()) o.voo = f.voo.trim();
  const p = lerEuros(f.preco);
  if (p !== null) o.preco = p;
  if (f.nota.trim()) o.nota = f.nota.trim().slice(0, 300);
  return o;
}

/** PURA: o que falta antes de «Confirmar a venda» (o mesmo que o servidor exige). [] = pronto. */
export function faltaNaVenda(f: FormVenda, servicos: Servico[], hoje: string): string[] {
  const out: string[] = [];
  const s = servicos.find((x) => x.codigo === f.servico);
  if (!s) return ["o serviço"];
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f.data)) out.push("o dia");
  else if (f.data < hoje) out.push("um dia que não passou");
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(f.hora)) out.push("a hora");
  if (s.transfer || s.viagens > 0) {
    if (!f.origem || f.origem.texto.trim().length < 3) out.push("a recolha");
    if (!f.destino || f.destino.texto.trim().length < 3) out.push("o destino");
  }
  if (!(f.pessoas >= 1 && f.pessoas <= MAX_PAX)) out.push("as pessoas");
  if (f.criancas.length >= f.pessoas) out.push("menos crianças que pessoas");
  if (f.nome.trim().length < 2) out.push("o nome");
  if (f.preco.trim() && lerEuros(f.preco) === null) out.push("um preço válido");
  return out;
}

/** O texto de cada estado da venda (o ecrã). */
export const ESTADO_TXT: Record<EstadoVenda, string> = {
  espera: "À espera da aprovação do grupo HUB Preços…",
  aprovada: "Aprovada",
  recusada: "O grupo recusou este preço",
  link: "À espera do pagamento…",
  paga: "✅ Pago",
  expirada: "O link expirou sem pagamento",
  desconto_expirado: "O desconto expirou (23:59 do dia da venda): o mesmo link curto passa a pedir o preço da tabela",
};

/** O texto de um erro de campo vindo do servidor. */
export function textoCampo(e: ErroCampoVenda): string {
  const C: Record<string, string> = {
    servico: "Escolha o serviço.",
    sentido: "Escolha a recolha e o destino.",
    data: e.motivo === "passado" ? "Esse dia/hora já passou." : e.motivo === "longe" ? "A data está a mais de um ano." : "Escolha o dia e a hora.",
    origem: "Escolha a morada da recolha.",
    destino: "Escolha o destino.",
    pessoas: "Quantas pessoas? (1 a 16)",
    malasGrandes: "Malas grandes: 0 a 20.",
    malasCabine: "Malas de cabine: 0 a 20.",
    criancas: e.motivo === "mais_que_pessoas" ? "Há mais crianças do que pessoas." : "A idade de cada criança: 0 a 17.",
    nome: "Escreva o nome do cliente (sem números).",
    preco: "O preço não é válido.",
    telefone: "O telefone tem de ter o indicativo (ex.: +44…).",
  };
  return C[e.campo] || "Confirme este campo.";
}
