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
  /** 22/12: pode levar a mesa de cortesia (só quando o HUB-Central o diz; nunca pelo código do serviço) */
  cortesia?: boolean;
}

/** 22/12: a mesa de cortesia no formulário. data e pessoas = null: seguem as da viagem até a assistente lhes mexer. */
export interface MesaForm {
  restaurante: LugarVenda | null;
  data: string | null;
  horaMesa: string;
  pessoas: number | null;
}
export const MESA_VAZIA: MesaForm = { restaurante: null, data: null, horaMesa: "", pessoas: null };
/** A mesa que o HUB-Central guardou com a venda. */
export interface MesaVenda {
  restaurante: string;
  data: string;
  horaMesa: string;
  pessoas: number;
}

export interface RespostaServicos extends RespostaBase {
  servicos: Servico[];
  descontoMax: number;
  admin: boolean;
  ensaio: boolean;
  falta: string[];
  envio: "age" | "regista" | "nada";
  /** o estado de cada parte para este cliente; null = o servidor não sabe de que cliente se fala */
  modos?: { VIAGEM?: string } | null;
}

/** 26/12: pode vender-se agora? «ensaio» = treino (nada é criado); «nao» = a criação de viagens está desligada; «nao-sei» = sem resposta. */
export type PodeVender = "a-ver" | "pode" | "ensaio" | "nao" | "nao-sei";
export const NAO_PODE_VENDER = "Não é possível vender agora. Fale com o Junior.";
/** PURA: só «pode» quando o servidor diz que cria as viagens deste cliente. Na dúvida, não se vende. */
export function podeVender(r: Pick<RespostaServicos, "ensaio" | "modos"> | null | undefined): PodeVender {
  if (!r || !r.modos || typeof r.modos.VIAGEM !== "string" || typeof r.ensaio !== "boolean") return "nao-sei";
  if (r.ensaio) return "ensaio";
  return r.modos.VIAGEM === "age" ? "pode" : "nao";
}

/** PURA: o mesmo sítio (o texto e o lugar do Google). */
export function mesmoLugar(a: LugarVenda | null, b: LugarVenda | null): boolean {
  const id = (l: LugarVenda) => ("placeId" in l && l.placeId) || "";
  return !!a && !!b && a.texto === b.texto && id(a) === id(b);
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
  /** 22/12: a recolha sugerida pela hora da mesa («19:30»; "" quando não há; sem o campo = HUB-Central antigo) */
  horaRecolhaSugerida?: string;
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
  /** 22/12: a mesa de cortesia (null = sem ela) */
  cortesia?: MesaVenda | null;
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
  /** a hora da viagem; nos jantares com transporte, a da recolha escrita à mão (vazia = segue a sugerida) */
  hora: string;
  /** 22/12: a hora da mesa (só nos jantares) */
  horaMesa: string;
  /** 22/12: a assistente mudou a recolha à mão: a sugerida nunca mais a substitui */
  recolhaManual: boolean;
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
  /** 22/12: a mesa de cortesia (null = não foi escolhida) */
  cortesia: MesaForm | null;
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

// ── Os jantares e os passeios (22/12, _pedidos/2026-12-22-jantar-hora-da-mesa-e-restaurante.md) ──

/** PURA: um serviço de jantar: o restaurante (destino) e a hora da mesa são obrigatórios. */
export const ehJantar = (servico: string) => servico === "MESA" || servico === "MESA_IDA" || servico === "MESA_IDA_VOLTA";
/** PURA: um passeio com destino certo. */
export const ehPasseio = (servico: string) => servico.startsWith("PASSEIO_");

const DESTINO_PASSEIO: Record<string, string> = { PASSEIO_SINTRA: "Sintra e Cascais", PASSEIO_FATIMA_OBIDOS: "Fátima e Óbidos" };
/** PURA: o destino que o passeio já traz (22/12: «Sintra e Cascais», para o motorista ver o que se vendeu); um passeio novo usa o nome dele, sem «Passeio a». */
export function destinoDoPasseio(servico: string, nome = ""): string {
  if (!ehPasseio(servico)) return "";
  return DESTINO_PASSEIO[servico] || nome.replace(/^passeio\s+(ao|aos|às|à|a)\s+/i, "").trim();
}

/** PURA: muda o serviço. O destino de um passeio entra sozinho; entre transfer, jantar e passeio o destino e as horas antigas saem
 *  (um aeroporto não é um restaurante, e Sintra não é o destino de um transfer). */
export function mudarServico(f: FormVenda, para: Servico): FormVenda {
  const tipo = (c: string) => (ehJantar(c) ? "jantar" : ehPasseio(c) ? c : "outro");
  const g = { ...f, servico: para.codigo, cortesia: para.cortesia === true ? f.cortesia : null };
  if (tipo(f.servico) === tipo(para.codigo)) return g;
  const d = destinoDoPasseio(para.codigo, para.nome);
  Object.assign(g, { destino: d ? { texto: d } : null, destinoAero: false });
  if (ehJantar(f.servico) || ehJantar(para.codigo)) Object.assign(g, { hora: "", horaMesa: "", recolhaManual: false });
  return g;
}

// ── A mesa de cortesia (22/12, _pedidos/2026-12-22-mesa-de-cortesia.md) ──
export const diaDaMesa = (f: FormVenda) => f.cortesia?.data ?? f.data;
export const pessoasDaMesa = (f: FormVenda) => f.cortesia?.pessoas ?? f.pessoas;
/** PURA: «Restaurante Exemplo · 29/12/2026 às 20:30 · 2 pessoas». */
export const textoMesa = (m: MesaVenda) => `${m.restaurante} · ${m.data.split("-").reverse().join("/")} às ${m.horaMesa} · ${m.pessoas} ${m.pessoas === 1 ? "pessoa" : "pessoas"}`;

/** PURA: de que depende a recolha sugerida; se mudar, a sugestão anterior deixa de valer. */
export const chaveRecolha = (f: FormVenda) => JSON.stringify([f.servico, f.horaMesa, f.origem?.texto.trim() || "", f.destino?.texto.trim() || ""]);

/** PURA: de que depende o preço: o serviço, o dia, as pessoas e as malas; num transfer, também as moradas. O preço de outra chave não serve. */
export const chavePreco = (f: FormVenda) => {
  const lugar = (l: LugarVenda | null) => (l ? { ...l, texto: l.texto.trim() } : null);
  const semMoradas = ehJantar(f.servico) || ehPasseio(f.servico);
  return JSON.stringify([f.servico, f.data, f.pessoas, f.malasGrandes, ...(semMoradas ? [] : [lugar(f.origem), lugar(f.destino), f.origemAero, f.destinoAero])]);
};

// ── Os quatro botões do orçamento rápido (22/12) ──
export type Tipo = "transfer" | "jantar" | "passeio" | "outro";
export const TIPOS: { tipo: Tipo; texto: string }[] = [
  { tipo: "transfer", texto: "Transfer" },
  { tipo: "jantar", texto: "Jantar" },
  { tipo: "passeio", texto: "Passeio" },
  { tipo: "outro", texto: "Outro" },
];
/** PURA: em que botão cabe um serviço (TRANSFER_IDA/VOLTA são transfers). */
export const tipoDe = (servico: string): Tipo => (ehJantar(servico) ? "jantar" : ehPasseio(servico) ? "passeio" : servico.startsWith("TRANSFER") ? "transfer" : "outro");

/** servico = null: ainda não está na tabela do HUB-Central (não se vende). */
export interface Opcao {
  codigo: string;
  texto: string;
  servico: Servico | null;
}
const FIXAS: Partial<Record<Tipo, [string, string][]>> = {
  jantar: [["MESA_IDA_VOLTA", "Ida e volta"], ["MESA_IDA", "Só ida"], ["MESA", "Só marcação de mesa"]],
  passeio: [["PASSEIO_SINTRA", "Sintra e Cascais"], ["PASSEIO_FATIMA_OBIDOS", "Fátima e Óbidos"]],
};
/** PURA: as escolhas de um botão: as combinadas (mesmo que faltem na tabela) e o que a tabela tiver a mais. */
export function opcoesDoTipo(tipo: Tipo, servicos: Servico[]): Opcao[] {
  const fixas = FIXAS[tipo] || [];
  return [
    ...fixas.map(([codigo, texto]) => ({ codigo, texto, servico: servicos.find((s) => s.codigo === codigo) || null })),
    ...servicos.filter((s) => tipoDe(s.codigo) === tipo && !fixas.some(([c]) => c === s.codigo)).map((s) => ({ codigo: s.codigo, texto: s.nome, servico: s })),
  ];
}

/** PURA: um grupo que a tabela não cobre de propósito: sem preço, o pedido segue para o HUB Preços. (Passeios: 2 a 4 pessoas; o resto: até 4.) */
export const foraDaTabela = (servico: string, pessoas: number) => pessoas > 4 || (ehPasseio(servico) && pessoas < 2);

const minutos = (h: string) => (/^([01]\d|2[0-3]):[0-5]\d$/.test(h) ? Number(h.slice(0, 2)) * 60 + Number(h.slice(3)) : null);
/** PURA: quantos minutos a recolha é antes da mesa; null se faltar uma das horas. */
export function minutosAntes(recolha: string, mesa: string): number | null {
  const r = minutos(recolha), m = minutos(mesa);
  return r === null || m === null ? null : m - r;
}

/** PURA: o corpo da cotação e da venda (o que vai ao servidor). */
export function corpoVenda(f: FormVenda, servicos: Servico[]): Record<string, unknown> {
  const s = servicos.find((x) => x.codigo === f.servico);
  const comMoradas = !!s && (s.transfer || s.viagens > 0);
  const transfer = !!s?.transfer;
  const o: Record<string, unknown> = {
    servico: f.servico,
    data: f.data,
    hora: f.servico === "MESA" ? f.horaMesa : f.hora,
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
  if (ehJantar(f.servico)) {
    o.horaMesa = f.horaMesa; // sempre, mesmo vazia: é assim que o HUB-Central sabe que o ecrã é o novo
    if (f.destino) o.destino = f.destino;
  }
  if (transfer && (f.origemAero || f.destinoAero) && f.voo.trim()) o.voo = f.voo.trim();
  const p = lerEuros(f.preco);
  if (p !== null) o.preco = p;
  if (f.nota.trim()) o.nota = f.nota.trim().slice(0, 300);
  if (f.cortesia && s?.cortesia === true) o.cortesia = { restaurante: f.cortesia.restaurante, data: diaDaMesa(f), horaMesa: f.cortesia.horaMesa, pessoas: pessoasDaMesa(f) };
  return o;
}

/** PURA: o que falta antes de «Confirmar a venda» (o mesmo que o servidor exige). [] = pronto. */
export function faltaNaVenda(f: FormVenda, servicos: Servico[], hoje: string): string[] {
  const out: string[] = [];
  const s = servicos.find((x) => x.codigo === f.servico);
  if (!s) return ["o serviço"];
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f.data)) out.push("o dia");
  else if (f.data < hoje) out.push("um dia que não passou");
  const jantar = ehJantar(s.codigo);
  const comTransporte = s.transfer || s.viagens > 0;
  if (jantar && minutos(f.horaMesa) === null) out.push("a hora da mesa");
  if (!jantar && minutos(f.hora) === null) out.push("a hora");
  if (comTransporte && (!f.origem || f.origem.texto.trim().length < 3)) out.push("a recolha");
  if (jantar && comTransporte) {
    const antes = minutosAntes(f.hora, f.horaMesa);
    if (minutos(f.hora) === null) out.push("a hora de recolha");
    else if (antes !== null && antes <= 0) out.push("uma recolha antes da hora da mesa");
  }
  // num passeio o destino é o do passeio: vazio, o HUB-Central põe-no
  if ((jantar || (comTransporte && !ehPasseio(s.codigo))) && (!f.destino || f.destino.texto.trim().length < 3)) out.push(jantar ? "o restaurante" : "o destino");
  if (!(f.pessoas >= 1 && f.pessoas <= MAX_PAX)) out.push("as pessoas");
  if (f.criancas.length >= f.pessoas) out.push("menos crianças que pessoas");
  if (f.nome.trim().length < 2) out.push("o nome");
  if (f.preco.trim() && lerEuros(f.preco) === null) out.push("um preço válido");
  if (f.cortesia && s.cortesia === true) {
    const m = f.cortesia, dia = diaDaMesa(f), n = pessoasDaMesa(f);
    if (!m.restaurante || m.restaurante.texto.trim().length < 3) out.push("o restaurante da mesa");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dia) || dia < hoje) out.push("o dia da mesa");
    if (minutos(m.horaMesa) === null) out.push("a hora da mesa");
    if (!(n >= 1 && n <= MAX_PAX)) out.push("as pessoas da mesa");
  }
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
export function textoCampo(e: ErroCampoVenda, servico = ""): string {
  const C: Record<string, string> = {
    servico: "Escolha o serviço.",
    sentido: "Escolha a recolha e o destino.",
    data: e.motivo === "passado" ? "Esse dia/hora já passou." : e.motivo === "longe" ? "A data está a mais de um ano." : "Escolha o dia e a hora.",
    origem: "Escolha a morada da recolha.",
    destino: ehJantar(servico) ? "Escolha o restaurante." : "Escolha o destino.",
    horaMesa: "Escolha a hora da mesa.",
    hora: e.motivo === "depois_da_mesa" ? "A recolha tem de ser antes da hora da mesa." : "Escolha a hora.",
    pessoas: "Quantas pessoas? (1 a 16)",
    malasGrandes: "Malas grandes: 0 a 20.",
    malasCabine: "Malas de cabine: 0 a 20.",
    criancas: e.motivo === "mais_que_pessoas" ? "Há mais crianças do que pessoas." : "A idade de cada criança: 0 a 17.",
    nome: "Escreva o nome do cliente (sem números).",
    preco: "O preço não é válido.",
    "cortesia.restaurante": "Escolha o restaurante da mesa de cortesia.",
    "cortesia.data": e.motivo === "passado" ? "O dia e a hora da mesa já passaram." : e.motivo === "longe" ? "A mesa está a mais de um ano." : "Escolha o dia da mesa.",
    "cortesia.horaMesa": "Escolha a hora da mesa.",
    "cortesia.pessoas": "Quantas pessoas na mesa? (1 a 16)",
    cortesia: e.motivo === "servico" ? "Este serviço não leva mesa de cortesia." : "Confirme os dados da mesa.",
    telefone: "O telefone tem de ter o indicativo (ex.: +44…).",
  };
  return C[e.campo] || "Confirme este campo.";
}
