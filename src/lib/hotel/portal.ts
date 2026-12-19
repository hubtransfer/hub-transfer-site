// O portal do hotel (Lioz) no browser: tipos, cores e textos. Funções puras (sem imports, sem window)
// para se testarem com `node --test`. Contrato: _pedidos/2026-12-17-portal-hotel-lioz-backend.md

export type Sentido = "chegada" | "partida";
export type EstadoPagamento = "pago" | "espera" | "balcao";
export type FormaPagamento = "link" | "balcao";

export interface Cor { fundo: string; letra: string }

/** <Reserva> (contrato, secção 6). */
export interface ReservaHotel {
  id: string;
  centralId?: string;
  ref?: string;
  nome: string;
  data: string; // yyyy-MM-dd
  hora: string; // HH:mm
  sentido: Sentido;
  origem: string;
  destino: string;
  pessoas: number;
  malas: number;
  voo?: string;
  valor: number | null;
  porConfirmar: boolean;
  pagamento: EstadoPagamento;
  urgente: boolean;
  frase: string;
  cor?: Cor;
  link: string;
  expiraEm: string;
}

/** As cores combinadas a 17/12 (segunda versão, as mesmas da folha: HOTEL_PORTAL.js · HUB_HOTEL.COR). */
export const COR_HOTEL: Record<"pago" | "espera" | "urgente" | "balcao", Cor> = {
  pago: { fundo: "#C6E03A", letra: "#000000" },
  espera: { fundo: "#C5CAE9", letra: "#000000" },
  urgente: { fundo: "#CC0000", letra: "#FFFFFF" },
  balcao: { fundo: "#F08BD6", letra: "#000000" },
};

const HEX = /^#[0-9A-Fa-f]{6}$/;

/** A cor da reserva: a que o backend mandou (se for um código válido); senão, a do estado. */
export function corDaReserva(r: Pick<ReservaHotel, "pagamento" | "urgente" | "cor">): Cor {
  if (r.cor && HEX.test(r.cor.fundo) && HEX.test(r.cor.letra)) return { fundo: r.cor.fundo.toUpperCase(), letra: r.cor.letra.toUpperCase() };
  if (r.pagamento === "espera" && r.urgente) return COR_HOTEL.urgente;
  return COR_HOTEL[r.pagamento] || COR_HOTEL.espera;
}

/** O rótulo curto do estado (a pastilha da lista). */
export function rotuloEstado(r: Pick<ReservaHotel, "pagamento" | "urgente">): string {
  if (r.pagamento === "pago") return "✅ Pago";
  if (r.pagamento === "balcao") return "🏨 Balcão";
  return r.urgente ? "⏳ Menos de 12 h" : "⏳ À espera";
}

/** «Pagou no balcão» só numa reserva à espera. */
export const podeBalcao = (r: Pick<ReservaHotel, "pagamento">) => r.pagamento === "espera";
/** «Enviar outro link»: à espera e sem link válido (expirou, ou o preço chegou depois). */
export const podeNovoLink = (r: Pick<ReservaHotel, "pagamento" | "link">) => r.pagamento === "espera" && !r.link;

export const AEROPORTO_LISBOA = "Aeroporto de Lisboa";
export const MAX_PESSOAS = 16;
export const MAX_MALAS = 30;

/** Os textos do backend (HUB_HOTEL_TXT), para quando a resposta não traz «message». */
export const TEXTO_MOTIVO: Record<string, string> = {
  desligado: "O portal do hotel ainda não está ligado.",
  cracha: "Sessão inválida ou expirada. Entre outra vez.",
  hotel: "Este acesso não é de um hotel do portal.",
  dados: "Faltam dados ou há dados errados.",
  ocupado: "O sistema está ocupado. Tente daqui a um minuto.",
  central: "A viagem não entrou na HUB-Central. Tente outra vez ou ligue à HUB.",
  nao_encontrada: "Reserva não encontrada.",
  ja_pago: "Esta reserva já está paga pela Stripe.",
  balcao: "Esta reserva já está no balcão.",
  sem_preco: "O preço ainda não está confirmado. A HUB já foi avisada.",
  ainda_valido: "O link ainda está válido.",
  stripe: "A Stripe não respondeu. Tente outra vez.",
  tempo: "O sistema demorou demais. Tente outra vez.",
  rede: "Sem ligação. Verifique a internet e tente outra vez.",
  pedido_invalido: "Pedido inválido. Recarregue a página.",
};

export function textoMotivo(motivo: unknown, message?: unknown): string {
  if (typeof message === "string" && message.trim()) return message;
  return TEXTO_MOTIVO[String(motivo || "")] || "Não foi possível. Tente outra vez.";
}

/** O erro de um campo (resposta «dados»), em português, por baixo do campo. */
export function textoErroCampo(campo: string, motivo: string): string {
  if (motivo === "em_falta") {
    const nome: Record<string, string> = { nome: "o nome", telefone: "o telefone", data: "a data", hora: "a hora", sentido: "chegada ou partida",
      origem: "a origem", destino: "o destino", pessoas: "as pessoas", malas: "as malas", voo: "o voo (obrigatório nas chegadas)", pagamento: "como se paga" };
    return `Falta ${nome[campo] || campo}.`;
  }
  if (campo === "sentido") return "Um dos lados tem de ser o aeroporto: «Aeroporto» na origem (chegada) ou no destino (partida).";
  if (campo === "nome" && motivo === "invalido") return "Escreva o nome verdadeiro do hóspede (nome e apelido).";
  if (campo === "telefone" && motivo === "indicativo") return "O telefone tem de começar por + ou 00 (com o indicativo do país).";
  if (motivo === "passado") return "Esta data e hora já passaram.";
  if (motivo === "formato") return campo === "hora" ? "Hora inválida (HH:mm)." : "Data inválida.";
  if (campo === "pessoas") return `Entre 1 e ${MAX_PESSOAS} pessoas.`;
  if (campo === "malas") return `Entre 0 e ${MAX_MALAS} malas.`;
  return "Valor inválido.";
}

export interface FormReserva {
  nome: string;
  telefone: string;
  data: string;
  hora: string;
  /** Sai da origem e do destino (sentidoDaRota): o ecrã é o do portal antigo, sem botões «Chegada / Partida». */
  sentido: Sentido | "";
  origem: string;
  destino: string;
  pessoas: number;
  malas: number;
  voo: string;
  observacoes: string;
  pagamento: FormaPagamento | "";
  /** A referência do hotel (Booking.com…): o backend não tem o campo, vai à frente das observações. */
  referencia?: string;
}

const EH_AEROPORTO = /aeroporto|airport|aeropuerto|a[ée]roport|flughafen/i;
/** Chegada se a origem é o aeroporto, partida se é o destino; "" se nenhum (ou os dois). */
export function sentidoDaRota(origem: string, destino: string): Sentido | "" {
  const o = EH_AEROPORTO.test(origem || ""), d = EH_AEROPORTO.test(destino || "");
  if (o && !d) return "chegada";
  if (d && !o) return "partida";
  return "";
}

/** As observações que seguem para o backend: «Ref.: …» à frente, se houver referência (máx. 300). */
export function observacoesComRef(f: Pick<FormReserva, "observacoes" | "referencia">): string {
  const ref = String(f.referencia || "").trim();
  return [ref ? `Ref.: ${ref}` : "", f.observacoes.trim()].filter(Boolean).join(" · ").slice(0, 300);
}

/** A mesma conferência do backend, antes de enviar (o backend volta a conferir). */
export function errosLocais(f: FormReserva): { campo: string; motivo: string }[] {
  const e: { campo: string; motivo: string }[] = [];
  if (!f.nome.trim()) e.push({ campo: "nome", motivo: "em_falta" });
  const tel = f.telefone.replace(/[\s\-().]/g, "");
  if (!tel) e.push({ campo: "telefone", motivo: "em_falta" });
  else if (!/^(\+|00)\d{8,15}$/.test(tel)) e.push({ campo: "telefone", motivo: "indicativo" });
  if (!f.data) e.push({ campo: "data", motivo: "em_falta" });
  if (!f.hora) e.push({ campo: "hora", motivo: "em_falta" });
  if (!f.origem.trim()) e.push({ campo: "origem", motivo: "em_falta" });
  if (!f.destino.trim()) e.push({ campo: "destino", motivo: "em_falta" });
  if (f.origem.trim() && f.destino.trim() && !f.sentido) e.push({ campo: "sentido", motivo: "aeroporto" });
  if (!(Number.isInteger(f.pessoas) && f.pessoas >= 1 && f.pessoas <= MAX_PESSOAS)) e.push({ campo: "pessoas", motivo: "invalido" });
  if (!(Number.isInteger(f.malas) && f.malas >= 0 && f.malas <= MAX_MALAS)) e.push({ campo: "malas", motivo: "invalido" });
  if (f.sentido === "chegada" && !f.voo.trim()) e.push({ campo: "voo", motivo: "em_falta" });
  if (!f.pagamento) e.push({ campo: "pagamento", motivo: "em_falta" });
  return e;
}

/** A chave do formulário (pedido do backend de 19/12): letras, algarismos, «-» e «_», 8 a 64. */
export const CHAVE_RE = /^[A-Za-z0-9_-]{8,64}$/;
/** Uma chave nova por formulário (só muda quando o formulário é limpo para outra reserva). */
export function novaChave(): string {
  const c = globalThis.crypto;
  if (c && typeof c.randomUUID === "function") return c.randomUUID();
  const b = new Uint8Array(16);
  if (c && typeof c.getRandomValues === "function") c.getRandomValues(b);
  else for (let i = 0; i < b.length; i++) b[i] = Math.floor(Math.random() * 256);
  return Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
}

/** Quando o hotelReservar não responde a tempo: a reserva pode ter entrado (nunca pedir para repetir às cegas). */
export const TEXTO_TALVEZ_REGISTADA = "A reserva pode já estar registada. Veja as Viagens antes de tentar outra vez.";
export const TEXTO_REPETIDA = "Esta reserva já estava feita.";
export const TEXTO_A_REGISTAR = "a registar…";

/** O corpo do hotelReservar (sem o crachá, que a página junta). */
export function corpoReservar(f: FormReserva, chave?: string): Record<string, unknown> {
  return {
    action: "hotelReservar",
    ...(chave && CHAVE_RE.test(chave) ? { chave } : {}),
    nome: f.nome.trim(),
    telefone: f.telefone.replace(/[\s\-().]/g, ""),
    data: f.data,
    hora: f.hora,
    sentido: f.sentido,
    origem: f.origem.trim(),
    destino: f.destino.trim(),
    pessoas: f.pessoas,
    malas: f.malas,
    ...(f.voo.trim() ? { voo: f.voo.trim().toUpperCase().replace(/\s+/g, "") } : {}),
    ...(observacoesComRef(f) ? { observacoes: observacoesComRef(f) } : {}),
    pagamento: f.pagamento,
  };
}

/** «45,00 €» ou «Preço por confirmar». */
export function precoTxt(valor: number | null | undefined): string {
  if (valor === null || valor === undefined || !(Number(valor) > 0)) return "Preço por confirmar";
  return new Intl.NumberFormat("pt-PT", { style: "currency", currency: "EUR" }).format(Number(valor));
}

/** «18/12» a partir de «2026-12-18». */
export const diaCurto = (data: string) => (/^\d{4}-\d{2}-\d{2}$/.test(data) ? `${data.slice(8, 10)}/${data.slice(5, 7)}` : data);
/** «18/12 às 10:05» a partir de «2026-12-18 10:05». */
export const quandoTxt = (s: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}:\d{2})/.exec(s || "");
  return m ? `${m[3]}/${m[2]} às ${m[4]}` : s;
};

/** A morada do hotel do portal (o «Hotel» do formulário). */
export const MORADA_HOTEL: Record<string, string> = {
  LIOZ: "LIOZ Lisboa, Campo das Cebolas 24, 1200-225 Lisboa, Portugal", // registo do Turismo de Portugal (18/12, Junior)
};
export const moradaDoHotel = (codigo: string, nome: string) => MORADA_HOTEL[String(codigo || "").toUpperCase()] || nome || "";

/** Origem e destino de cada sentido: chegada = aeroporto → hotel; partida = hotel → aeroporto. */
export function rotaDoSentido(sentido: Sentido, morada: string): { origem: string; destino: string } {
  return sentido === "chegada" ? { origem: AEROPORTO_LISBOA, destino: morada } : { origem: morada, destino: AEROPORTO_LISBOA };
}

// ── A lista «Viagens» (o mesmo ecrã da tabela do portal antigo) ──
export type EstadoFiltro = "" | "espera" | "urgente" | "pago" | "balcao";
export interface FiltrosReservas { ini: string; fim: string; estado: EstadoFiltro; sentido: "" | Sentido; cliente: string }
export const FILTROS_VAZIOS: FiltrosReservas = { ini: "", fim: "", estado: "", sentido: "", cliente: "" };

/** O estado de uma reserva para os filtros e os números do topo. */
export const estadoDe = (r: Pick<ReservaHotel, "pagamento" | "urgente">): Exclude<EstadoFiltro, ""> =>
  r.pagamento === "espera" && r.urgente ? "urgente" : r.pagamento;

const semAcentos = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** «À espera» inclui as de menos de 12 h; as datas são yyyy-MM-dd (comparam como texto). */
export function filtrarReservas(lst: ReservaHotel[], f: FiltrosReservas): ReservaHotel[] {
  const q = semAcentos(f.cliente.trim());
  return lst.filter((r) => {
    if (f.ini && r.data < f.ini) return false;
    if (f.fim && r.data > f.fim) return false;
    if (f.sentido && r.sentido !== f.sentido) return false;
    if (f.estado) {
      const e = estadoDe(r);
      if (f.estado === "espera" ? r.pagamento !== "espera" : e !== f.estado) return false;
    }
    if (q && !semAcentos(`${r.nome} ${r.ref || ""} ${r.id}`).includes(q)) return false;
    return true;
  });
}

/** Os números do topo e a linha da receita (só reservas com preço contam na receita). */
export function resumoReservas(lst: ReservaHotel[]) {
  const soma = (xs: ReservaHotel[]) => xs.reduce((t, r) => t + (Number(r.valor) > 0 ? Number(r.valor) : 0), 0);
  const espera = lst.filter((r) => r.pagamento === "espera"), pagas = lst.filter((r) => r.pagamento === "pago"), balcao = lst.filter((r) => r.pagamento === "balcao");
  return {
    total: lst.length, espera: espera.length, pagas: pagas.length, balcao: balcao.length,
    receita: soma(lst), receitaEspera: soma(espera), receitaPaga: soma(pagas), receitaBalcao: soma(balcao),
  };
}
