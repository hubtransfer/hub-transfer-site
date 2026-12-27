// ───────────────────────────────────────────────────────────────
//  crm/crm.ts — o CRM da assistente (E20): tipos da API (E17,
//  CRM_ASSISTENTE.js), a sessão no navegador, as etiquetas, os
//  eventos em linguagem simples, o guião curto por etiqueta (E21)
//  e o placar do dia.
// ───────────────────────────────────────────────────────────────

import { apagarListas } from "./rapidez";

export type Etiqueta = "QUENTE" | "RECUPERAR" | "AVALIAR_CHAMADA" | "MORNO" | "";
export type Lingua = "PT" | "EN" | "ES" | "FR" | "IT";

export interface Oferta {
  codigo: string;
  nome: string;
  tipo: string;
  momento: string;
}

export interface Cartao {
  ref: string;
  nome: string;
  lingua: Lingua | string;
  telefone: string;
  viagens: number;
  ultimaViagem: string;
  canal: string;
  etiqueta: Etiqueta | string;
  nota: number | null;
  notaEm: string;
  motivo: string;
  produtos: string[];
  ultimasOfertas: { produto: string; em: string; resultado: string }[];
  ultimaChamada: string;
  resultadoChamada: string;
  ligarEm: string;
  aSeguir: { ofertas: Oferta[]; presente: { pct: number } | null };
  /** 05/12: CHEGADA | PARTIDA | TOUR | TRANSFER (da viagem desse dia, ou da última concluída) */
  tipoViagem?: string;
  /** 05/12: «yyyy-MM-dd HH:mm» da viagem */
  viagemEm?: string;
  /** 05/12: primeira viagem connosco */
  novo?: boolean;
  /** 06/12: o nome da frase-chave (o primeiro nome; vazio se a ficha só tiver um apelido) */
  nomeFrase?: string;
  /** 06/12 (2): a volta ao aeroporto já reservada, «yyyy-MM-dd HH:mm» (vazio = não há) */
  voltaEm?: string;
  /** 06/12 (2): nas «Feitas» — quem ligou (o nome do crachá) */
  chamadaPor?: string;
  /** 28/11: o «Ligar agora» (LIGAR_AGORA). 08/12: reservaChat = o preço pedido no chat / a /reserva do link do chat (o guião da chamada),
   *  com o destino e as pessoas que o cliente disse e o pedido W-… se já enviou a /reserva. */
  ligarAgora?: { em: string; motivo: string; esperaMin: number | null; reservaChat?: boolean; destino?: string; pessoas?: number; pedido?: string };
  /** 28/11 (E25): «por marcar» (chegou e não tem a ida ao aeroporto) | «marcado» */
  regressoAeroporto?: string;
  /** 15/12 (pedido _pedidos/2026-12-15-orcamento-cliente-da-fila.md): a chegada mais recente — onde o deixámos e quantos eram */
  chegada?: { em?: string; destino?: string; pessoas?: number | string } | null;
  /** 26/12 (pedido _pedidos/2026-12-26-venda-malas-e-bloqueio.md): as malas da última viagem; sem o campo = não se sabe */
  malasUltima?: number | string | null;
  /** 15/12 (mesmo pedido): as viagens futuras já marcadas (no máximo 3) */
  reservadas?: { tipo?: string; em?: string; de?: string; para?: string }[] | null;
  /** 16/12 (pedido _pedidos/2026-12-16-avaliacao-google.md): a avaliação no Google pedida pelo cartão e se o cliente já avaliou */
  google?: EstadoGoogle | null;
  /** 26/12: só quando OUTRA pessoa está a ligar a este cliente (src/lib/crm/emChamada.ts) */
  emChamada?: { com?: string; ate?: string; restaS?: number; message?: string } | null;
}

/** 16/12: «yyyy-MM-dd HH:mm» (Lisboa); vazio = ainda não */
export interface EstadoGoogle {
  pedidaEm?: string;
  avaliouEm?: string;
  vezes?: number;
}

/** 16/12: a resposta do crmGooglePedir / crmGoogleAvaliou */
export interface RespostaGoogle extends RespostaBase {
  enviado?: boolean;
  google?: EstadoGoogle | null;
}

export interface Evento {
  quando: string;
  viagem: string;
  tipo: string;
  produto: string;
  resultado: string;
  quem: string;
  resumo: string;
}

export interface RespostaBase {
  ok: boolean;
  motivo?: string;
  message?: string;
  ensaio?: boolean;
  [k: string]: unknown;
}

export interface RespostaFila extends RespostaBase {
  hoje: string;
  /** 05/12: o dia pedido e o modo («fila» = a fila de hoje; «dia» = as viagens concluídas desse dia). Um backend antigo não os manda. */
  dia?: string;
  modo?: "fila" | "dia";
  total: number;
  mostrados: number;
  foraDaFila: Record<string, number>;
  clientes: Cartao[];
  /** opcional: os contadores do dia vindos do backend (mandam sobre os do aparelho) */
  placar?: PlacarBackend;
  /** 05/12: o resumo do dia que o crmFila manda (chamadas, atendidas, vendas e a meta: 30 por omissão) */
  resumo?: PlacarBackend;
  /** 05/12: páginas de 50 — «desde» é o início desta página; «seguinte» o da próxima (null/ausente = não há mais) */
  desde?: number;
  seguinte?: number | null;
  /** 06/12 (2): as chamadas feitas hoje (toda a equipa; 26/12: o vendedor só recebe as dos clientes que pode ver), só na 1.ª página da fila de hoje; a hora em «ultimaChamada» */
  feitas?: Cartao[];
  /** 06/12 (2): quantos ainda não chegaram à hora de entrar (1h30 depois da viagem) */
  porEntrar?: number;
  /** 26/12: só para o vendedor — os dias que ele vê */
  limite?: { dias: number; desde: string } | null;
}

export interface RespostaCliente extends RespostaBase {
  cliente: Cartao;
  ficha: Record<string, unknown>;
  eventos: Evento[];
  naFila: boolean;
}

export interface RespostaRegistar extends RespostaBase {
  etiqueta: string;
  link?: { ok: boolean; motivo: string } | null;
  avisos?: string[];
  gravaria?: unknown;
  aceites?: string[];
}

/** 06/12: a nota por voz — o texto transcrito (nada gravado ainda) */
export interface RespostaTranscrever extends RespostaBase {
  texto: string;
  vazio?: boolean;
}

/** 06/12: a nota por voz gravada no diário (em ensaio: «ensaio», nada gravado) */
export interface RespostaNotaVoz extends RespostaBase {
  quem?: string;
  quando?: string;
}

export interface RespostaCarrinho extends RespostaBase {
  carrinho: string;
  refCliente: string;
  total: number;
  aDefinir: unknown;
  desconto: unknown;
}

// ── A sessão (só no sessionStorage; 12 h no máximo) ─────────────

export const CHAVE_SESSAO = "hub_crm_sessao";
export const DOZE_HORAS = 12 * 60 * 60 * 1000;

export interface Sessao {
  cracha: string;
  nome: string;
  /** ms: o que vier primeiro — o expiraEm do backend ou 12 h depois de entrar */
  fim: number;
  /** 14/12: o passe da IA (o «Melhorar» e a tradução da nota), assinado pelo backend no crmEntrar; vazio = IA desligada */
  passeIA?: string;
}

export function lerSessao(agora = Date.now()): Sessao | null {
  if (typeof window === "undefined") return null;
  try {
    const s = JSON.parse(sessionStorage.getItem(CHAVE_SESSAO) || "null") as Sessao | null;
    if (!s || typeof s.cracha !== "string" || !s.cracha || typeof s.fim !== "number" || agora >= s.fim) {
      sessionStorage.removeItem(CHAVE_SESSAO);
      apagarListas();
      return null;
    }
    return s;
  } catch {
    return null;
  }
}

export function gravarSessao(cracha: string, nome: string, expiraEm: unknown, agora = Date.now(), passeIA: unknown = ""): Sessao {
  const doBackend = typeof expiraEm === "string" || typeof expiraEm === "number" ? new Date(expiraEm).getTime() : NaN;
  const fim = Math.min(agora + DOZE_HORAS, Number.isFinite(doBackend) ? doBackend : Infinity);
  const s: Sessao = { cracha, nome, fim, ...(typeof passeIA === "string" && passeIA ? { passeIA: passeIA.slice(0, 1000) } : {}) };
  try {
    sessionStorage.setItem(CHAVE_SESSAO, JSON.stringify(s));
  } catch {
    /* sem armazenamento: a sessão vive só nesta página */
  }
  return s;
}

export function apagarSessao() {
  apagarListas(); // 22/12: a última lista conhecida acaba com a sessão
  try {
    sessionStorage.removeItem(CHAVE_SESSAO);
  } catch {
    /* nada */
  }
}

// ── O pedido à rota do site ─────────────────────────────────────

export class CrmErro extends Error {
  motivo: string;
  resposta: RespostaBase;
  constructor(motivo: string, texto: string, resposta: RespostaBase) {
    super(texto);
    this.motivo = motivo;
    this.resposta = resposta;
  }
}

const TEXTOS_ERRO: Record<string, string> = {
  rede: "Sem ligação ao sistema. Tente outra vez.",
  tempo: "O sistema demorou demasiado a responder. Tente outra vez daqui a um minuto.",
  dia_futuro: "Ainda não há viagens concluídas nesse dia.",
  dia_invalido: "Esse dia não é válido. Escolha outro.",
  desligado: "O CRM está desligado neste momento.",
  cracha: "A sessão terminou. Entre outra vez com o seu código.",
  sem_cracha: "A sessão terminou. Entre outra vez com o seu código.",
  codigo: "Código incorrecto.",
  tentativas: "Demasiadas tentativas. Tente daqui a 10 minutos.",
  cliente_nao_encontrado: "Cliente não encontrado.",
  resultado_invalido: "Escolha o resultado da chamada.",
  ligarEm_em_falta: "Escolha o dia para voltar a ligar.",
  ligarEm_no_passado: "O dia para voltar a ligar já passou.",
  ligarEm_longe_demais: "O dia para voltar a ligar está a mais de um ano.",
  produto_desconhecido: "Esse produto não existe no catálogo.",
  produto_inactivo: "Esse produto não está activo.",
  avaliacao_invalida: "A nota tem de ser de 1 a 5.",
  // 16/12: a avaliação no Google pelo cartão
  ja_pedida: "A avaliação já foi pedida a este cliente.",
  ja_avaliou: "Este cliente já avaliou no Google.",
  nao_pedida: "Peça primeiro a avaliação no Google.",
  nota_baixa: "Trate primeiro do que correu mal.",
  sem_link_google: "O link do Google não está configurado. Avise o Junior.",
  carrinho_desligado: "Os carrinhos estão desligados neste momento.",
  nao_oferecer: "Não se pode oferecer a este cliente (pediu STOP ou já comprou).",
  desconto_invalido: "Desconto inválido.",
  ocupado: "O sistema está ocupado. Tente outra vez daqui a pouco.",
  a_preparar: "A preparar o link…",
  audio_invalido: "Não se ouviu nada. Grave outra vez.",
  audio_longo: "A gravação é demasiado longa. Grave um resumo mais curto.",
  audio_formato: "Este telemóvel gravou num formato que não se consegue ler. Escreva a nota.",
  sem_transcricao: "A transcrição está desligada. Escreva a nota.",
  transcricao_falhou: "Não foi possível transcrever. Tente outra vez ou escreva a nota.",
  nota_vazia: "A nota está vazia.",
  // 07/12: fechar a venda durante a chamada (CRM_VENDA.js). As que o servidor explica (stripe, envio_desligado, …) usam a mensagem dele.
  so_post: "Pedido inválido.",
  dados: "Faltam dados ou há um campo por corrigir.",
  viagens_desligadas: "Não é possível vender agora. Fale com o Junior.",
  falta_preco: "Sem preço na tabela: escreva o preço que quer propor ao grupo.",
  sem_telefone: "Falta o telefone com o indicativo do país (ex.: +44…).",
  nao_aprovada: "A venda ainda não foi aprovada.",
  venda_invalida: "Esta venda não existe.",
  ja_paga: "Esta venda já está paga.",
  ja_enviado: "O link já foi enviado. Se o cliente não o vir, use «Copiar link».",
  reenvios: "Já se tentou 3 vezes. Use «Copiar link».",
  stop: "Este cliente pediu STOP: o WhatsApp não envia. Use «Copiar link».",
  sem_link: "O link já não está aberto. Gere outro.",
  abaixo_do_minimo: "O valor é demasiado baixo para um pagamento.",
  erro: "Erro no sistema. Tente outra vez.",
};

/** 08/12: o campo que o servidor recusou (motivo «dados» → erros: [{campo, motivo}]), em vez da mensagem genérica. */
const TEXTOS_CAMPO: Record<string, string> = {
  "nome:invalido":
    "Nome inválido: escreva o nome verdadeiro do cliente (sem algarismos e sem começar por «Teste», «Cliente», «Hóspede», «Sr.», «Mr.»…).",
  "telefone:formato": "Telefone inválido: comece por + e o indicativo do país (ex.: +351 912 345 678).",
  "servico:invalido": "Escolha o serviço.",
  "sentido:invalido": "Escolha chegada, partida ou entre moradas.",
  "data:formato": "Falta o dia ou a hora da viagem.",
  "data:passado": "O dia e a hora da viagem já passaram.",
  "data:longe": "A viagem está a mais de um ano.",
  "horaMesa:formato": "Escolha a hora da mesa.",
  "hora:depois_da_mesa": "A recolha tem de ser antes da hora da mesa.",
  "origem:invalida": "Falta a morada de recolha (escolha uma da lista do Google).",
  "destino:invalido": "Falta o destino (escolha um da lista do Google).",
  "pessoas:invalido": "O número de pessoas tem de ser de 1 a 16.",
  "malasGrandes:invalido": "O número de malas grandes não é válido (0 a 20).",
  "malasCabine:invalido": "O número de malas de cabine não é válido (0 a 20).",
  "criancas:invalido": "As crianças não estão bem preenchidas.",
  "criancas:idade": "A idade de cada criança tem de ser de 0 a 17 anos.",
  "criancas:mais_que_pessoas": "Há mais crianças do que pessoas.",
  "preco:invalido": "O preço não é válido (mínimo 0,50 €).",
};
const NOME_CAMPO: Record<string, string> = {
  nome: "o nome", telefone: "o telefone", servico: "o serviço", sentido: "o sentido", data: "o dia e a hora", origem: "a recolha",
  destino: "o destino", pessoas: "as pessoas", malasGrandes: "as malas grandes", malasCabine: "as malas de cabine", criancas: "as crianças", preco: "o preço",
};
export function textoErrosCampos(erros: unknown): string {
  if (!Array.isArray(erros)) return "";
  const vistos = new Set<string>();
  const out: string[] = [];
  for (const e of erros) {
    const c = String((e as { campo?: unknown })?.campo || ""), m = String((e as { motivo?: unknown })?.motivo || "");
    if (!c) continue;
    const t = TEXTOS_CAMPO[`${c}:${m}`] || `Corrija ${NOME_CAMPO[c] || `o campo «${c}»`}.`;
    if (!vistos.has(t)) { vistos.add(t); out.push(t); }
  }
  return out.join(" ");
}

export function textoErro(r: RespostaBase): string {
  const m = String(r.motivo || "erro");
  if (m === "dados") { const t = textoErrosCampos(r.erros); if (t) return t; }
  if (m === "codigo" && typeof r.tentativasRestantes === "number")
    return `Código incorrecto. Restam ${r.tentativasRestantes} tentativa${r.tentativasRestantes === 1 ? "" : "s"}.`;
  if (m === "limite" && r.message) return String(r.message);
  return TEXTOS_ERRO[m] || (typeof r.message === "string" && r.message) || TEXTOS_ERRO.erro;
}

export async function pedirCrm<T extends RespostaBase>(corpo: Record<string, unknown>): Promise<T> {
  let r: RespostaBase;
  try {
    const res = await fetch("/api/assistente", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(corpo),
      cache: "no-store",
    });
    try {
      r = (await res.json()) as RespostaBase;
    } catch {
      r = { ok: false, motivo: res.status === 504 ? "tempo" : "rede" };
    }
  } catch {
    r = { ok: false, motivo: "rede" };
  }
  if (!r || r.ok !== true) {
    const rr = r || { ok: false, motivo: "erro" };
    throw new CrmErro(String(rr.motivo || "erro"), textoErro(rr), rr);
  }
  return r as T;
}

export const ehSessaoRecusada = (e: unknown) =>
  e instanceof CrmErro && (e.motivo === "cracha" || e.motivo === "sem_cracha");

// ── Etiquetas, línguas, resultados ──────────────────────────────

/** A temperatura do cliente: a chave é o código do backend (não muda); o texto é só o que se lê no ecrã (tema escuro). */
export const ETIQUETAS: Record<string, { texto: string; classe: string }> = {
  LIGAR_AGORA: { texto: "Ligar agora", classe: "bg-red-500/15 text-red-300 border-red-400/40" },
  QUENTE: { texto: "Quente", classe: "bg-emerald-500/15 text-emerald-300 border-emerald-400/40" },
  RECUPERAR: { texto: "Recuperar", classe: "bg-orange-500/15 text-orange-300 border-orange-400/40" },
  AVALIAR_CHAMADA: { texto: "Avaliar chamada", classe: "bg-sky-500/15 text-sky-300 border-sky-400/40" },
  MORNO: { texto: "Morno", classe: "bg-zinc-500/15 text-zinc-300 border-zinc-400/30" },
};
export const etiquetaUI = (e: string) => ETIQUETAS[String(e).toUpperCase()] || { texto: "Sem temperatura", classe: "bg-zinc-500/10 text-zinc-400 border-zinc-500/30" };

/** O tipo de viagem em linguagem simples. */
export const TIPOS_VIAGEM: Record<string, string> = { CHEGADA: "Chegada", PARTIDA: "Partida", TOUR: "Tour", TRANSFER: "Transfer" };

// ── 06/12 (2): o país pelo indicativo do telefone (a bandeira é a do PAÍS; a língua vem do backend) ──
// [ISO, nome]. +1 → EUA (o Canadá partilha o +1). Do prefixo mais longo para o mais curto.
const INDICATIVOS: Record<string, [string, string]> = {
  "1": ["US", "EUA"], "1787": ["PR", "Porto Rico"], "1939": ["PR", "Porto Rico"], "1809": ["DO", "Rep. Dominicana"], "1829": ["DO", "Rep. Dominicana"], "1849": ["DO", "Rep. Dominicana"],
  "7": ["RU", "Rússia"], "76": ["KZ", "Cazaquistão"], "77": ["KZ", "Cazaquistão"],
  "20": ["EG", "Egipto"], "27": ["ZA", "África do Sul"], "30": ["GR", "Grécia"], "31": ["NL", "Países Baixos"], "32": ["BE", "Bélgica"], "33": ["FR", "França"],
  "34": ["ES", "Espanha"], "36": ["HU", "Hungria"], "39": ["IT", "Itália"], "40": ["RO", "Roménia"], "41": ["CH", "Suíça"], "43": ["AT", "Áustria"],
  "44": ["GB", "Reino Unido"], "45": ["DK", "Dinamarca"], "46": ["SE", "Suécia"], "47": ["NO", "Noruega"], "48": ["PL", "Polónia"], "49": ["DE", "Alemanha"],
  "51": ["PE", "Peru"], "52": ["MX", "México"], "53": ["CU", "Cuba"], "54": ["AR", "Argentina"], "55": ["BR", "Brasil"], "56": ["CL", "Chile"], "57": ["CO", "Colômbia"],
  "58": ["VE", "Venezuela"], "60": ["MY", "Malásia"], "61": ["AU", "Austrália"], "62": ["ID", "Indonésia"], "63": ["PH", "Filipinas"], "64": ["NZ", "Nova Zelândia"],
  "65": ["SG", "Singapura"], "66": ["TH", "Tailândia"], "81": ["JP", "Japão"], "82": ["KR", "Coreia do Sul"], "84": ["VN", "Vietname"], "86": ["CN", "China"],
  "90": ["TR", "Turquia"], "91": ["IN", "Índia"], "92": ["PK", "Paquistão"], "94": ["LK", "Sri Lanka"], "98": ["IR", "Irão"],
  "212": ["MA", "Marrocos"], "213": ["DZ", "Argélia"], "216": ["TN", "Tunísia"], "218": ["LY", "Líbia"], "221": ["SN", "Senegal"], "225": ["CI", "Costa do Marfim"],
  "233": ["GH", "Gana"], "234": ["NG", "Nigéria"], "237": ["CM", "Camarões"], "238": ["CV", "Cabo Verde"], "239": ["ST", "São Tomé e Príncipe"], "244": ["AO", "Angola"],
  "245": ["GW", "Guiné-Bissau"], "254": ["KE", "Quénia"], "258": ["MZ", "Moçambique"], "351": ["PT", "Portugal"], "352": ["LU", "Luxemburgo"], "353": ["IE", "Irlanda"],
  "354": ["IS", "Islândia"], "355": ["AL", "Albânia"], "356": ["MT", "Malta"], "357": ["CY", "Chipre"], "358": ["FI", "Finlândia"], "359": ["BG", "Bulgária"],
  "370": ["LT", "Lituânia"], "371": ["LV", "Letónia"], "372": ["EE", "Estónia"], "373": ["MD", "Moldávia"], "374": ["AM", "Arménia"], "375": ["BY", "Bielorrússia"],
  "376": ["AD", "Andorra"], "377": ["MC", "Mónaco"], "378": ["SM", "São Marino"], "380": ["UA", "Ucrânia"], "381": ["RS", "Sérvia"], "382": ["ME", "Montenegro"],
  "385": ["HR", "Croácia"], "386": ["SI", "Eslovénia"], "387": ["BA", "Bósnia"], "389": ["MK", "Macedónia do Norte"], "420": ["CZ", "Chéquia"], "421": ["SK", "Eslováquia"],
  "423": ["LI", "Listenstaine"], "502": ["GT", "Guatemala"], "503": ["SV", "El Salvador"], "504": ["HN", "Honduras"], "505": ["NI", "Nicarágua"], "506": ["CR", "Costa Rica"],
  "507": ["PA", "Panamá"], "509": ["HT", "Haiti"], "591": ["BO", "Bolívia"], "593": ["EC", "Equador"], "595": ["PY", "Paraguai"], "598": ["UY", "Uruguai"],
  "670": ["TL", "Timor-Leste"], "852": ["HK", "Hong Kong"], "853": ["MO", "Macau"], "880": ["BD", "Bangladesh"], "886": ["TW", "Taiwan"], "961": ["LB", "Líbano"],
  "962": ["JO", "Jordânia"], "965": ["KW", "Kuwait"], "966": ["SA", "Arábia Saudita"], "971": ["AE", "Emirados Árabes"], "972": ["IL", "Israel"], "973": ["BH", "Barém"],
  "974": ["QA", "Catar"], "995": ["GE", "Geórgia"], "998": ["UZ", "Usbequistão"],
};

/** PURA: o país do telefone pelo indicativo → {iso, nome}; null se não houver indicativo. 9 algarismos a começar por 2 ou 9 → Portugal. */
export function paisDoTelefone(tel: string): { iso: string; nome: string } | null {
  let d = String(tel || "").replace(/\D/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  if (d.length === 9 && /^[29]/.test(d)) return { iso: "PT", nome: "Portugal" };
  if (d.length <= 9) return null;
  for (let n = 4; n >= 1; n--) {
    const x = INDICATIVOS[d.slice(0, n)];
    if (x) return { iso: x[0], nome: x[1] };
  }
  return null;
}

/** PURA: «BR» → 🇧🇷. */
export const bandeiraDoPais = (iso: string) =>
  /^[A-Z]{2}$/i.test(iso) ? String.fromCodePoint(...iso.toUpperCase().split("").map((c) => 0x1f1e6 + c.charCodeAt(0) - 65)) : "🌐";

/** A bandeira do cartão: a do país do telefone; sem indicativo, 🌐 (nunca a da língua). */
export const bandeiraDoCartao = (c: Pick<Cartao, "telefone">) => {
  const p = paisDoTelefone(c.telefone);
  return { bandeira: p ? bandeiraDoPais(p.iso) : "🌐", pais: p?.nome || "" };
};

/** 06/12 (2): «Chegou hoje 14:20» / «Partiu ontem 21:10» / «Viajou a 03/12 09:00» — o tipo e a data da viagem, para ver logo. */
export function quandoViagem(c: Pick<Cartao, "tipoViagem" | "viagemEm" | "ultimaViagem">, hoje = hojeLisboa()): string {
  const m = /^(\d{4}-\d{2}-\d{2})(?:[ T](\d{2}:\d{2}))?/.exec(String(c.viagemEm || c.ultimaViagem || ""));
  if (!m) return "";
  const verbo = c.tipoViagem === "CHEGADA" ? "Chegou" : c.tipoViagem === "PARTIDA" ? "Partiu" : c.tipoViagem === "TOUR" ? "Tour" : "Viajou";
  const dia = m[1] === hoje ? "hoje" : m[1] === diaMais(hoje, -1) ? "ontem" : m[1] === diaMais(hoje, -2) ? "anteontem" : `a ${m[1].slice(8, 10)}/${m[1].slice(5, 7)}`;
  return `${verbo} ${dia}${m[2] ? ` ${m[2]}` : ""}`;
}

/** 06/12 (2): «yyyy-MM-dd HH:mm» → «dd/MM HH:mm». */
export const diaHoraCurto = (s: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}:\d{2}))?/.exec(String(s || ""));
  return m ? `${m[3]}/${m[2]}${m[4] ? ` ${m[4]}` : ""}` : String(s || "");
};

/** Agora em Lisboa, «yyyy-MM-dd HH:mm» (a hora das chamadas gravadas neste aparelho). */
export function agoraLisboa(agora = new Date()): string {
  const p: Record<string, string> = {};
  new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Lisbon", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
    .formatToParts(agora)
    .forEach((x) => (p[x.type] = x.value));
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}`;
}

export const BANDEIRAS: Record<string, string> = { PT: "🇵🇹", EN: "🇬🇧", ES: "🇪🇸", FR: "🇫🇷", IT: "🇮🇹" };
export const NOMES_LINGUA: Record<string, string> = { PT: "Português", EN: "Inglês", ES: "Espanhol", FR: "Francês", IT: "Italiano" };

export const RESULTADOS = [
  { codigo: "NAO_ATENDEU", texto: "Não atendeu", emoji: "📵" },
  { codigo: "LIGAR_DEPOIS", texto: "Ligar depois", emoji: "🕑" },
  { codigo: "INTERESSADO", texto: "Interessado", emoji: "👍" },
  { codigo: "COMPROU", texto: "Comprou", emoji: "✅" },
  { codigo: "NAO_QUER", texto: "Não quer", emoji: "✋" },
  { codigo: "NUMERO_ERRADO", texto: "Número errado", emoji: "❌" },
] as const;

export const textoResultado = (c: string) => RESULTADOS.find((r) => r.codigo === String(c).toUpperCase())?.texto || semCodigos(c);

/** O número para o botão «Ligar»: só algarismos; com indicativo, leva «+». */
export function telHref(digitos: string): string {
  const d = String(digitos || "").replace(/\D/g, "");
  if (!d) return "";
  return d.length > 9 ? `tel:+${d}` : `tel:${d}`;
}

/** «2026-11-20 14:30» ou «2026-11-20» → «20/11/2026 14:30» / «20/11/2026». Outros textos ficam como estão. */
export function dataPt(s: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}:\d{2}))?/.exec(String(s || ""));
  if (!m) return String(s || "");
  return `${m[3]}/${m[2]}/${m[1]}${m[4] ? ` ${m[4]}` : ""}`;
}

// ── Os eventos em linguagem simples ─────────────────────────────

const TIPOS_EVENTO: Record<string, string> = {
  CONFIRMACAO: "Recebeu a confirmação da viagem",
  LEMBRETE: "Recebeu o lembrete da viagem",
  SEGUNDA: "Recebeu a segunda mensagem",
  T5: "Recebeu uma mensagem automática",
  TERCEIRA: "Recebeu a terceira mensagem",
  ATRASO: "Recebeu um aviso de atraso",
  PDF: "Recebeu o guia em PDF",
  OK_RECEBIDO: "Respondeu a confirmar",
  OFERTA: "Recebeu uma oferta",
  RESPOSTA_OFERTA: "Respondeu a uma oferta",
  PEDIDO: "Fez um pedido",
  COMPRA: "Comprou",
  PAGAMENTO: "Pagou",
  STOP: "Pediu para não receber mais mensagens",
  AVALIACAO: "Avaliação da viagem",
  NOTA_HUMANO: "Nota da equipa",
  VIAGEM_CRIADA: "Viagem marcada",
  NO_LOCAL: "O motorista chegou ao local",
  CHAMADA: "Chamada da assistente",
  NOTA_VOZ: "Nota por voz",
  LIGAR_AGORA: "Mostrou interesse",
  ORIGEM: "De onde veio",
  TAREFA: "Tarefa para a equipa",
  VOO_PEDIDO: "Pedimos o número do voo",
  VOO_RECEBIDO: "Enviou o número do voo",
};

/** 23/12: um código do sistema («LIGAR_AGORA») nunca aparece em bruto: troca-o pelo texto dele, onde quer que esteja na frase. */
export const semCodigos = (t: string): string =>
  String(t ?? "").replace(/\b[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+\b/g, (c) => ETIQUETAS[c]?.texto || RESULTADOS.find((r) => r.codigo === c)?.texto || nomeProduto(c));

/** 06/12: a nota por voz no diário vem como «Nome: texto» — separa quem gravou do texto. Outros eventos → null. */
export function notaDeVoz(e: Evento): { quem: string; texto: string } | null {
  if (String(e.tipo).toUpperCase() !== "NOTA_VOZ") return null;
  const r = String(e.resumo || "");
  const i = r.indexOf(": ");
  return i > 0 && i <= 30 ? { quem: r.slice(0, i), texto: r.slice(i + 2) } : { quem: "", texto: r };
}

export function eventoSimples(e: Evento): string {
  const base = TIPOS_EVENTO[String(e.tipo).toUpperCase()] || semCodigos(e.tipo || "Registo");
  const partes = [base];
  if (e.produto) partes.push(e.produto.split(/, */).map(nomeProduto).join(", "));
  if (e.resultado) partes.push(String(e.tipo).toUpperCase() === "CHAMADA" ? textoResultado(e.resultado) : semCodigos(e.resultado));
  return partes.join(" · ");
}

// ── O guião curto (E21): só o desta etiqueta, em PT, + a frase-chave na língua do cliente ──

export interface Perfil {
  /** «Gostou muito» — o que aconteceu, em linguagem simples */
  titulo: string;
  emoji: string;
  /** «agradecer e propor» — o que fazer */
  accao: string;
  /** classes do selo (tema claro) */
  selo: string;
  /** pede as estrelas na hora de registar */
  pedeNota: boolean;
}

export const PERFIS: Record<string, Perfil> = {
  QUENTE: { titulo: "Gostou muito", emoji: "⭐", accao: "agradecer e propor", selo: "bg-[#e3f5e9] text-[#14532d]", pedeNota: false },
  RECUPERAR: { titulo: "Ficou desiludido", emoji: "🛠️", accao: "pedir desculpa", selo: "bg-[#fde8dc] text-[#7c2d12]", pedeNota: false },
  AVALIAR_CHAMADA: { titulo: "Ainda não avaliou", emoji: "📞", accao: "perguntar a nota", selo: "bg-[#e0edfb] text-[#1e3a8a]", pedeNota: true },
  MORNO: { titulo: "Já viajou", emoji: "🌤️", accao: "saber como correu", selo: "bg-[#eceef1] text-[#33383e]", pedeNota: true },
};
export const PERFIL_SEM_ETIQUETA: Perfil = { titulo: "Cliente", emoji: "👤", accao: "saber como correu", selo: "bg-[#eceef1] text-[#33383e]", pedeNota: true };
export const perfil = (etiqueta: string): Perfil => PERFIS[String(etiqueta).toUpperCase()] || PERFIL_SEM_ETIQUETA;

/** Só o primeiro nome (nunca o nome completo no ecrã). */
export const primeiroNome = (nome: string) => String(nome || "").trim().split(/\s+/)[0] || "";

/** Dias inteiros entre «yyyy-MM-dd…» e hoje (Lisboa). null se não houver data. */
export function diasDesde(data: string, hoje = hojeLisboa()): number | null {
  const a = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(data || ""));
  const b = /^(\d{4})-(\d{2})-(\d{2})/.exec(hoje);
  if (!a || !b) return null;
  const d = (Date.UTC(+b[1], +b[2] - 1, +b[3]) - Date.UTC(+a[1], +a[2] - 1, +a[3])) / 86_400_000;
  return Math.max(0, Math.round(d));
}

export function textoDias(n: number | null): string {
  if (n === null) return "";
  if (n === 0) return "Viajou hoje";
  if (n === 1) return "Viajou ontem";
  return `Viajou há ${n} dias`;
}

/** Os produtos comprados, em linguagem simples. */
const NOMES_PRODUTO: Record<string, string> = { TRANSFER: "Transfer", MESA: "Mesa num restaurante", TOUR: "Tour", MESA_IDA_VOLTA: "Jantar ida e volta", PASSEIO_SINTRA: "Passeio a Sintra", PASSEIO_FATIMA_OBIDOS: "Passeio a Fátima e Óbidos" };
export const nomeProduto = (p: string) =>
  NOMES_PRODUTO[String(p).toUpperCase()] ||
  String(p)
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/^./, (c) => c.toUpperCase());

/** 08/12: o cliente veio do chat (pediu o preço ou fez a /reserva pelo link da Roberta)? Então o cartão mostra o guião da venda. */
export const ehReservaChat = (c: Pick<Cartao, "ligarAgora">) => c.ligarAgora?.reservaChat === true;

/** 08/12 (Junior): o guião da chamada de quem veio do chat, em PT (a assistente fala na língua do cliente). */
export function guiaoReservaChat(c: Cartao, consultora: string): { passos: string[]; seLogoPreco: string } {
  const nome = nomeDaFrase(c);
  const destino = String(c.ligarAgora?.destino || "").trim();
  const ola = `«Olá${nome ? ` ${nome}` : ""}, é a ${consultora || "consultora"}, da HUB Transfer. Vi o seu pedido ${destino ? `para ${destino}` : "de transfer"}. Tem 2 minutos?»`;
  return {
    passos: [
      `Apresentação: ${ola}`,
      "Conhecer: «É a primeira vez em Lisboa? Vem em férias ou trabalho? Quantos dias fica?» (descobrir interesse em restaurante ou tour)",
      "Acordo: «Explico-lhe em 2 minutos como funciona. Se fizer sentido, deixamos já reservado; se não fizer, diga-me à vontade. Combinado?»",
      "Explicar: acompanhamos o voo, o motorista fica à espera mesmo com atraso, preço fixo por viatura, sem filas de táxi.",
      "Dizer o preço e ficar em silêncio.",
      "Fechar: «Envio-lhe agora o link pelo WhatsApp e fico aqui na linha enquanto paga.» → botão «Fechar a venda agora».",
      "Depois de pago: oferecer a reserva grátis do restaurante (e o tour, se fica vários dias).",
    ],
    seLogoPreco: "Se pedir o preço logo no início: «Já lhe digo, é preço fixo; só preciso de confirmar 2 detalhes para ser o valor certo.»",
  };
}

/** 08/12: a abertura do guião na língua do cliente (a frase-chave destes cartões). */
const ABERTURA_CHAT: Frases = {
  PT: "Olá{nome}, é a {consultora}, da HUB Transfer. Vi o seu pedido {destino}. Tem 2 minutos?",
  EN: "Hello{nome}, this is {consultora} from HUB Transfer. I saw your request {destino}. Do you have 2 minutes?",
  ES: "Hola{nome}, soy {consultora}, de HUB Transfer. He visto su solicitud {destino}. ¿Tiene 2 minutos?",
  FR: "Bonjour{nome}, c'est {consultora}, de HUB Transfer. J'ai vu votre demande {destino}. Avez-vous 2 minutes ?",
  IT: "Buongiorno{nome}, sono {consultora}, di HUB Transfer. Ho visto la sua richiesta {destino}. Ha 2 minuti?",
};
const DESTINO_CHAT: Record<string, [string, string]> = {
  PT: ["para {d}", "de transfer"],
  EN: ["for {d}", "for a transfer"],
  ES: ["para {d}", "de traslado"],
  FR: ["pour {d}", "de transfert"],
  IT: ["per {d}", "di transfer"],
};
export function aberturaReservaChat(c: Cartao, consultora: string): { lingua: string; lang: string; frase: string } {
  const l = (["PT", "EN", "ES", "FR", "IT"].includes(String(c.lingua)) ? c.lingua : "EN") as keyof Frases;
  const nome = nomeDaFrase(c), d = String(c.ligarAgora?.destino || "").trim();
  const frase = ABERTURA_CHAT[l]
    .replace("{nome}", nome ? ` ${nome}` : "")
    .replace("{consultora}", consultora || "HUB")
    .replace("{destino}", d ? DESTINO_CHAT[l][0].replace("{d}", d) : DESTINO_CHAT[l][1]);
  return { lingua: l, lang: LANG_HTML[l], frase };
}

/** Três passos curtos, em PT, só para esta etiqueta. */
export function guiaoCurto(c: Cartao, oferta?: Oferta | null): string[] {
  const pct = c.aSeguir?.presente?.pct || 10;
  // 06/12: o passo 3 (QUENTE e os outros) — a mesa é oferecida; o transporte é que se vende
  // 06/12 (2): com a volta ao aeroporto já reservada, o guião não sugere esse transporte
  const proposta = c.voltaEm
    ? "Ofereça a reserva gratuita num bom restaurante (a volta ao aeroporto já está reservada: não a proponha)."
    : "Ofereça a reserva gratuita num bom restaurante; depois proponha levar e buscar (pago).";
  switch (String(c.etiqueta).toUpperCase()) {
    case "QUENTE":
      // 16/12: nunca «5 estrelas»; o link sai pelo botão «Pedir avaliação no Google»
      return ["Agradeça a avaliação.", "Peça a avaliação no Google: carregue em «Pedir avaliação no Google» e o link vai pelo WhatsApp.", proposta];
    case "RECUPERAR":
      return [
        c.motivo ? `Peça desculpa por «${c.motivo}».` : "Peça desculpa pelo que correu mal.",
        `Ofereça ${pct}% de desconto: ${oferta?.nome || "na próxima reserva"}.`,
        "Se disser «vou pensar», combine o dia para voltar a ligar.",
      ];
    case "AVALIAR_CHAMADA":
      return [
        "Apresente-se: HUB Transfer, quem o levou em Lisboa.",
        "Pergunte a nota da viagem, de 1 a 5.",
        `Nota 5: peça o Google. Nota baixa: peça desculpa e ofereça ${pct}%.`,
      ];
    default:
      return ["Pergunte como correu a viagem e a estadia.", "Peça a nota, de 1 a 5.", proposta];
  }
}

type Frases = Record<"PT" | "EN" | "ES" | "FR" | "IT", string>;

const OLA: Frases = {
  PT: "Olá {nome}, fala da HUB Transfer.",
  EN: "Hello {nome}, this is HUB Transfer.",
  ES: "Hola {nome}, le llamo de HUB Transfer.",
  FR: "Bonjour {nome}, ici HUB Transfer.",
  IT: "Buongiorno {nome}, sono di HUB Transfer.",
};

const CHAVE: Record<string, Frases> = {
  QUENTE: {
    PT: "Posso mandar-lhe o link para deixar a sua avaliação no Google?",
    EN: "May I send you the link to leave your review on Google?",
    ES: "¿Le puedo enviar el enlace para dejar su opinión en Google?",
    FR: "Puis-je vous envoyer le lien pour laisser votre avis sur Google ?",
    IT: "Posso mandarle il link per lasciare la sua recensione su Google?",
  },
  RECUPERAR: {
    PT: "Pedimos desculpa. Queremos oferecer-lhe {pct}% na próxima reserva.",
    EN: "We're very sorry. We'd like to offer you {pct}% off your next booking.",
    ES: "Lo sentimos mucho. Queremos ofrecerle un {pct}% de descuento en su próxima reserva.",
    FR: "Toutes nos excuses. Nous aimerions vous offrir {pct} % sur votre prochaine réservation.",
    IT: "Ci scusiamo molto. Vorremmo offrirle il {pct}% di sconto sulla prossima prenotazione.",
  },
  AVALIAR_CHAMADA: {
    PT: "De 1 a 5, como foi a sua viagem connosco?",
    EN: "From 1 to 5, how was your ride with us?",
    ES: "Del 1 al 5, ¿qué tal fue su viaje con nosotros?",
    FR: "De 1 à 5, comment s'est passé votre trajet avec nous ?",
    IT: "Da 1 a 5, com'è andato il viaggio con noi?",
  },
  MORNO: {
    PT: "Como correu a sua estadia em Lisboa?",
    EN: "How was your stay in Lisbon?",
    ES: "¿Qué tal su estancia en Lisboa?",
    FR: "Comment s'est passé votre séjour à Lisbonne ?",
    IT: "Com'è andato il soggiorno a Lisbona?",
  },
};

const LANG_HTML: Record<string, string> = { PT: "pt-PT", EN: "en", ES: "es", FR: "fr", IT: "it" };

/**
 * 06/12: o nome da frase-chave. O backend manda «nomeFrase»: o primeiro nome, ou vazio se a ficha só tiver um apelido
 * («Hello, this is HUB Transfer…» — melhor sem nome do que tratar alguém pelo apelido). Um backend antigo não o manda: o primeiro nome.
 */
export const nomeDaFrase = (c: Pick<Cartao, "nome" | "nomeFrase">) => (typeof c.nomeFrase === "string" ? c.nomeFrase.trim() : primeiroNome(c.nome));

/** A frase-chave na língua do cliente (cumprimento + pedido). Línguas desconhecidas → inglês. */
export function fraseChave(c: Cartao): { lingua: string; lang: string; ola: string; frase: string } {
  const l = (["PT", "EN", "ES", "FR", "IT"].includes(String(c.lingua)) ? c.lingua : "EN") as keyof Frases;
  const nome = nomeDaFrase(c);
  const pct = String(c.aSeguir?.presente?.pct || 10);
  const ola = nome ? OLA[l].replace("{nome}", nome) : OLA[l].replace(" {nome}", "");
  const frases = CHAVE[String(c.etiqueta).toUpperCase()] || CHAVE.MORNO;
  return { lingua: l, lang: LANG_HTML[l], ola, frase: frases[l].replace("{pct}", pct) };
}

// ── O placar do dia (contadores da assistente) ──────────────────
// Se o backend mandar «placar» no crmFila, manda o backend. Senão, conta-se neste aparelho
// (localStorage, só números e refs C-…; nunca o crachá nem dados do cliente).

export const META_DIARIA = 20;
export const CHAVE_PLACAR = "hub_crm_placar";

export interface Dia {
  chamadas: number;
  atendidas: number;
  vendas: number;
  /** 16/12: avaliações no Google pedidas / feitas hoje (neste aparelho) */
  googlePedidas?: number;
  googleFeitas?: number;
  /** refs C-… já ligadas hoje (para não voltarem à fila neste aparelho) */
  refs: string[];
}

export interface PlacarBackend {
  chamadas?: number;
  atendidas?: number;
  vendasHoje?: number;
  vendasSemana?: number;
  meta?: number;
  /** 16/12: avaliações no Google pedidas / feitas hoje (toda a equipa) */
  googlePedidas?: number;
  googleFeitas?: number;
}

const DIA_VAZIO = (): Dia => ({ chamadas: 0, atendidas: 0, vendas: 0, refs: [] });

function lerTudo(): Record<string, Dia> {
  try {
    const o = JSON.parse(localStorage.getItem(CHAVE_PLACAR) || "{}");
    return o && typeof o === "object" && !Array.isArray(o) ? o : {};
  } catch {
    return {};
  }
}

export function lerDia(dia = hojeLisboa()): Dia {
  const d = lerTudo()[dia];
  return d ? { ...DIA_VAZIO(), ...d } : DIA_VAZIO();
}

/** Vendas dos últimos 7 dias (hoje incluído), contadas neste aparelho. */
export function vendasSemana(dia = hojeLisboa()): number {
  const fim = Date.parse(`${dia}T12:00:00Z`);
  return Object.entries(lerTudo()).reduce((s, [k, v]) => {
    const t = Date.parse(`${k}T12:00:00Z`);
    return Number.isFinite(t) && fim - t >= 0 && fim - t < 7 * 86_400_000 ? s + (Number(v?.vendas) || 0) : s;
  }, 0);
}

const NAO_ATENDIDAS = new Set(["NAO_ATENDEU", "NUMERO_ERRADO"]);

export function contarChamada(ref: string, resultado: string, dia = hojeLisboa()): Dia {
  const tudo = lerTudo();
  const d = { ...DIA_VAZIO(), ...(tudo[dia] || {}) };
  d.chamadas += 1;
  if (!NAO_ATENDIDAS.has(resultado)) d.atendidas += 1;
  if (resultado === "COMPROU") d.vendas += 1;
  if (!d.refs.includes(ref)) d.refs = [...d.refs, ref];
  tudo[dia] = d;
  for (const k of Object.keys(tudo).sort().slice(0, -8)) delete tudo[k]; // só os últimos 8 dias
  try {
    localStorage.setItem(CHAVE_PLACAR, JSON.stringify(tudo));
  } catch {
    /* sem armazenamento: conta só nesta página */
  }
  return d;
}

/** 16/12: conta neste aparelho uma avaliação no Google pedida («pedida») ou feita («feita»). */
export function contarGoogle(tipo: "pedida" | "feita", dia = hojeLisboa()): Dia {
  const tudo = lerTudo();
  const d = { ...DIA_VAZIO(), ...(tudo[dia] || {}) };
  if (tipo === "pedida") d.googlePedidas = (Number(d.googlePedidas) || 0) + 1;
  else d.googleFeitas = (Number(d.googleFeitas) || 0) + 1;
  tudo[dia] = d;
  try {
    localStorage.setItem(CHAVE_PLACAR, JSON.stringify(tudo));
  } catch {
    /* sem armazenamento: conta só nesta página */
  }
  return d;
}

/** 16/12: o que o cartão mostra da avaliação no Google: «avaliou» > «pedida» > «nada». */
export function faseGoogle(g: EstadoGoogle | null | undefined): "avaliou" | "pedida" | "nada" {
  if (g && String(g.avaliouEm || "").trim()) return "avaliou";
  if (g && String(g.pedidaEm || "").trim()) return "pedida";
  return "nada";
}

/** A frase de incentivo, conforme o progresso. */
export function incentivo(feitas: number, meta: number): string {
  if (meta > 0 && feitas >= meta) return "Meta cumprida 🎉";
  if (feitas === 0) return "Vamos a isso! A primeira chamada abre o dia.";
  const r = feitas / Math.max(1, meta);
  if (r < 0.5) return "Bom começo!";
  if (r < 0.75) return "A meio caminho!";
  return "Falta pouco!";
}

/** «Bom dia» / «Boa tarde» / «Boa noite», à hora de Lisboa. */
export function saudacao(agora = new Date()): string {
  const h = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Lisbon", hour: "2-digit", hourCycle: "h23" }).format(agora));
  return h < 6 ? "Boa noite" : h < 13 ? "Bom dia" : h < 20 ? "Boa tarde" : "Boa noite";
}

/** «yyyy-MM-dd» + n dias (n pode ser negativo). */
export function diaMais(dia: string, n: number): string {
  const d = new Date(`${dia}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** «2026-12-05» → «sexta-feira, 5 de dezembro» (ou com o ano, se não for o deste ano). */
export function diaPorExtenso(dia: string, hoje = hojeLisboa()): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dia)) return dia;
  const d = new Date(`${dia}T12:00:00Z`);
  const mesmoAno = dia.slice(0, 4) === hoje.slice(0, 4);
  return new Intl.DateTimeFormat("pt-PT", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long", ...(mesmoAno ? {} : { year: "numeric" }) }).format(d);
}

/** O nome curto do dia: «Hoje», «Ontem», «Anteontem» ou a data «03/12». */
export function nomeDia(dia: string, hoje = hojeLisboa()): string {
  if (dia === hoje) return "Hoje";
  if (dia === diaMais(hoje, -1)) return "Ontem";
  if (dia === diaMais(hoje, -2)) return "Anteontem";
  return `${dia.slice(8, 10)}/${dia.slice(5, 7)}`;
}

/** Hoje em Lisboa, «yyyy-MM-dd» (para o mínimo do campo «Ligar em»). */
export function hojeLisboa(agora = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Lisbon", year: "numeric", month: "2-digit", day: "2-digit" }).format(agora);
}
