/* O contrato da /reserva com o HUB-Central (RESERVA_A.js · docs/2026-12-01-frente-a-reserva-pagina.md, secções 1 e 2b).
   Partilhado pela gaveta da página inicial, pela /reserva (browser) e pela rota /api/reserva (servidor).
   As regras de validação repetem as do servidor para avisar antes de enviar; quem decide é sempre o servidor. */

/** O site decide o sentido: chegada se a origem é um aeroporto, partida se o destino é, entre moradas nos outros casos.
    O passeio fica fora deste fluxo (o servidor responde erro em «sentido»). */
export type Sentido = "chegada" | "partida" | "entre_moradas";
export const SENTIDOS: Sentido[] = ["chegada", "partida", "entre_moradas"];

export type Lingua = "PT" | "EN" | "ES" | "FR" | "IT";
export const LINGUAS: Lingua[] = ["PT", "EN", "ES", "FR", "IT"];

/** As duas vias (secção 2b): rápida = preço definido aprovado em automático; consultora = tudo o resto. Decidida no pedido. */
export type Via = "rapida" | "consultora";

/** Os códigos do link (?w= entrada, ?p= volta) e o token do pedido. */
export const COD_RE = /^[A-Za-z0-9]{10}$/;
export const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;

/** 08/12: o link do preço da Roberta (o chat) leva também &d=<destino> &n=<pessoas> para pré-preencher a gaveta. Só estes destinos
 *  (os mesmos códigos do HUB_HIB_AUTO.DESTINOS no backend); v = o texto da pastilha, q = a consulta à Google. Nada pessoal no endereço. */
export const DESTINOS_CHAT: Record<string, { v: string; q: string }> = {
  lisboa: { v: "Lisboa, Portugal", q: "Lisboa, Portugal" },
  sintra: { v: "Sintra, Portugal", q: "Sintra, Portugal" },
  cascais: { v: "Cascais, Portugal", q: "Cascais, Portugal" },
  estoril: { v: "Estoril, Portugal", q: "Estoril, Cascais, Portugal" },
  caparica: { v: "Costa da Caparica, Portugal", q: "Costa da Caparica, Almada, Portugal" },
  setubal: { v: "Setúbal, Portugal", q: "Setúbal, Portugal" },
  fatima: { v: "Fátima, Portugal", q: "Fátima, Ourém, Portugal" },
  obidos: { v: "Óbidos, Portugal", q: "Óbidos, Portugal" },
  evora: { v: "Évora, Portugal", q: "Évora, Portugal" },
  porto: { v: "Porto, Portugal", q: "Porto, Portugal" },
  faro: { v: "Faro, Portugal", q: "Faro, Portugal" },
};
/** O ?d= e o ?n= do link do chat, validados: destino conhecido e 1–16 pessoas (o resto é ignorado). */
export function prefillChat(d: string, n: string): { d: string; n: number } {
  const dd = Object.prototype.hasOwnProperty.call(DESTINOS_CHAT, d) ? d : "";
  const nn = /^\d{1,2}$/.test(n) && Number(n) >= 1 && Number(n) <= 16 ? Number(n) : 0;
  return { d: dd, n: nn };
}

/** Os limites do servidor (HUB_RESA). */
export const LIMITES = { MAX_PAX: 16, MAX_MALAS: 20, MAX_DIAS: 365, MPV_PAX: 4, MPV_MALAS: 4 } as const;

export interface Lugar {
  texto: string;
  placeId: string;
  lat: number;
  lng: number;
  concelho?: string; // o long_name do administrative_area_level_2 do Google (só para o preço definido)
  freguesia?: string; // administrative_area_level_3 (ex.: Costa da Caparica)
  localidade?: string; // locality
}

export interface PedidoReserva {
  sentido: Sentido;
  voo: string;
  data: string; // yyyy-MM-dd
  hora: string; // HH:mm — chegada: aterragem; partida e entre moradas: recolha
  origem: Lugar;
  destino: Lugar;
  pessoas: number;
  malasGrandes: number;
  malasCabine?: number; // opcional: o servidor assume 0
  criancas?: number[]; // opcional: as idades (0–17), uma por criança, ex. [4, 7]
  nome: string;
  lingua: Lingua;
  entrada: string; // o código do ?w= ('' sem ele)
  telefone: string; // obrigatório sem entrada; com indicativo
}

export type Campo = "sentido" | "data" | "origem" | "destino" | "voo" | "pessoas" | "malasGrandes" | "malasCabine" | "criancas" | "nome" | "telefone";
export const CAMPOS: Campo[] = ["sentido", "data", "origem", "destino", "voo", "pessoas", "malasGrandes", "malasCabine", "criancas", "nome", "telefone"];

export interface ErroCampo {
  campo: Campo;
  motivo: string;
}

export interface Resumo {
  id: string;
  sentido: string;
  data: string;
  hora: string;
  voo: string;
  origem: string;
  destino: string;
  pessoas: number;
  malasGrandes: number;
  malasCabine: number;
  criancas: number[];
  viatura: string; // «MPV» | «a confirmar»
  nome: string; // só o primeiro nome
  km: number | null;
  minutos: number | null;
}

/** O que a rota devolve ao browser: só estes campos, nunca o resto da resposta do servidor. */
export interface Resposta {
  ok: boolean;
  estado: string;
  via?: Via;
  erros?: ErroCampo[];
  id?: string;
  token?: string;
  valor?: number;
  moeda?: string;
  resumo?: Resumo;
  clientSecret?: string;
  ensaio?: boolean;
  expiraEm?: string; // ISO: até quando a sessão Stripe está aberta
  km?: number;
  minutos?: number;
  viatura?: string;
  /** estado «fila»: a hora a que a equipa volta (0–23) ou null; o cliente pediu prioridade? */
  volta?: number | null;
  prioridade?: boolean;
  /** via rápida à espera: segundos que faltam até ao «pronto» */
  esperaS?: number;
}

/* ── PURAS ── */

/** «tp 1234» → «TP1234»; '' se não tiver o formato (como hubResAVoo_). */
export function normalizarVoo(v: string): string {
  const s = String(v || "").toUpperCase().replace(/[\s-]+/g, "");
  return /^[A-Z0-9]{2}\d{1,4}[A-Z]?$/.test(s) ? s : "";
}

/** O telefone com indicativo: «+» ou «00» e 8 a 15 algarismos (espaços tolerados). */
export function telefoneValido(t: string): boolean {
  const s = String(t || "").trim().replace(/[\s().-]/g, "");
  const d = s.startsWith("+") ? s.slice(1) : s.startsWith("00") ? s.slice(2) : "";
  return /^\d{8,15}$/.test(d);
}

/** Um lugar escolhido no Google, com o formato que o servidor aceita. */
export function lugarValido(p: unknown): p is Lugar {
  if (!p || typeof p !== "object") return false;
  const l = p as Record<string, unknown>;
  const texto = String(l.texto ?? "").trim();
  const id = String(l.placeId ?? "").trim();
  const lat = Number(l.lat);
  const lng = Number(l.lng);
  if (texto.length < 3 || !/^[A-Za-z0-9_-]{10,300}$/.test(id)) return false;
  if (!isFinite(lat) || !isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180 || (lat === 0 && lng === 0)) return false;
  return true;
}

/** O nome serve? (o servidor tem a mesma regra e ainda recusa nomes como «Teste» ou «Cliente»). */
export function nomeValido(n: string): boolean {
  const s = String(n || "").trim();
  if (!s || s.length > 80 || /\d/.test(s)) return false;
  return s.normalize("NFD").replace(/[^A-Za-z]/g, "").length >= 2;
}

export const dataValida = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d);
export const horaValida = (h: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(h);

/** O sentido pela regra do contrato (aeroporto = o que o Google classifica como aeroporto: Lisboa, Porto, Faro…). */
export function sentidoDe(origemAeroporto: boolean, destinoAeroporto: boolean): Sentido {
  return origemAeroporto ? "chegada" : destinoAeroporto ? "partida" : "entre_moradas";
}

/** Os erros do pedido, pela ordem da gaveta. Lista vazia = pode seguir. */
export function validarPedido(p: PedidoReserva): ErroCampo[] {
  const e: ErroCampo[] = [];
  const err = (campo: Campo, motivo: string) => e.push({ campo, motivo });
  if (!nomeValido(p.nome)) err("nome", "invalido");
  if (!p.entrada && !telefoneValido(p.telefone)) err("telefone", "formato");
  if (!lugarValido(p.origem)) err("origem", "invalida");
  if (!lugarValido(p.destino)) err("destino", "invalido");
  const voo = normalizarVoo(p.voo);
  // o voo é obrigatório só com a origem num aeroporto; nos outros casos é opcional (mas, se vier, tem de ter formato)
  if (p.voo && !voo) err("voo", "formato");
  else if (p.sentido === "chegada" && !voo) err("voo", "falta");
  if (!dataValida(p.data) || !horaValida(p.hora)) err("data", "formato");
  if (!Number.isInteger(p.pessoas) || p.pessoas < 1 || p.pessoas > LIMITES.MAX_PAX) err("pessoas", "invalido");
  if (!Number.isInteger(p.malasGrandes) || p.malasGrandes < 0 || p.malasGrandes > LIMITES.MAX_MALAS) err("malasGrandes", "invalido");
  const cab = p.malasCabine ?? 0;
  if (!Number.isInteger(cab) || cab < 0 || cab > LIMITES.MAX_MALAS) err("malasCabine", "invalido");
  const cr = p.criancas ?? [];
  if (!Array.isArray(cr) || cr.length > LIMITES.MAX_PAX || cr.some((x) => !Number.isInteger(x) || x < 0 || x > 17)) err("criancas", "invalido");
  else if (cr.length && Number.isInteger(p.pessoas) && cr.length >= p.pessoas) err("criancas", "mais_que_pessoas");
  return e;
}

/* ── Servidor do site (rota) ── */

const txt = (v: unknown, max: number) =>
  String(v ?? "")
    .replace(/[\u0000-\u001f<>]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
const int = (v: unknown) => (typeof v === "number" && Number.isInteger(v) ? v : NaN);
const lugarLimpo = (v: unknown): Lugar | null => {
  if (!lugarValido(v)) return null;
  const concelho = txt((v as Lugar).concelho, 80);
  const freguesia = txt((v as Lugar).freguesia, 80);
  const localidade = txt((v as Lugar).localidade, 80);
  return {
    texto: txt(v.texto, 200),
    placeId: String(v.placeId).trim(),
    lat: Number(v.lat),
    lng: Number(v.lng),
    ...(concelho ? { concelho } : {}),
    ...(freguesia ? { freguesia } : {}),
    ...(localidade ? { localidade } : {}),
  };
};

/** O corpo do reservaAPedido, só com os campos do contrato (o que vier a mais do browser fica de fora). */
export function corpoPedido(b: unknown): Record<string, unknown> | null {
  if (!b || typeof b !== "object") return null;
  const p = b as Record<string, unknown>;
  const sentido = String(p.sentido || "") as Sentido;
  const origem = lugarLimpo(p.origem);
  const destino = lugarLimpo(p.destino);
  if (!SENTIDOS.includes(sentido) || !origem || !destino) return null;
  const lingua = String(p.lingua || "").toUpperCase() as Lingua;
  const entrada = COD_RE.test(String(p.entrada || "")) ? String(p.entrada) : "";
  const telefone = txt(p.telefone, 25);
  // 03/12: a cabine e as crianças passam (o servidor valida: cabine 0–20, idades 0–17, menos crianças que pessoas)
  const malasCabine = p.malasCabine === undefined || p.malasCabine === null ? undefined : int(p.malasCabine);
  const criancas = Array.isArray(p.criancas) ? p.criancas.map(int) : undefined;
  return {
    sentido,
    voo: normalizarVoo(String(p.voo || "")) || txt(p.voo, 12),
    data: txt(p.data, 10),
    hora: txt(p.hora, 5),
    origem,
    destino,
    pessoas: int(p.pessoas),
    malasGrandes: int(p.malasGrandes),
    ...(malasCabine !== undefined ? { malasCabine } : {}),
    ...(criancas && criancas.length ? { criancas } : {}),
    nome: txt(p.nome, 80),
    lingua: LINGUAS.includes(lingua) ? lingua : "EN",
    ...(entrada ? { entrada } : {}),
    ...(telefone ? { telefone } : {}),
  };
}

/** O corpo do Revelar/pagar: a credencial e, se o cliente o acabou de escrever (estado «falta_telefone»), o telefone com indicativo. */
export function corpoCredencial(b: unknown): Record<string, unknown> | null {
  if (!b || typeof b !== "object") return null;
  const p = b as Record<string, unknown>;
  const token = String(p.token || "");
  const codigo = String(p.codigo || "");
  const cred = TOKEN_RE.test(token) ? { token } : COD_RE.test(codigo) ? { codigo } : null;
  if (!cred) return null;
  const telefone = txt(p.telefone, 25);
  return telefone && telefoneValido(telefone) ? { ...cred, telefone } : cred;
}

const num = (v: unknown) => (typeof v === "number" && isFinite(v) ? v : undefined);
const str = (v: unknown, max = 200) => (typeof v === "string" ? v.slice(0, max) : undefined);

/** A resposta do servidor, reduzida aos campos que a página usa. Qualquer coisa estranha vira «erro». */
export function respostaLimpa(j: unknown): Resposta {
  if (!j || typeof j !== "object") return { ok: false, estado: "erro" };
  const r = j as Record<string, unknown>;
  const estado = str(r.estado, 40);
  if (typeof r.ok !== "boolean" || !estado) return { ok: false, estado: "erro" };
  const out: Resposta = { ok: r.ok, estado };
  if (r.via === "rapida" || r.via === "consultora") out.via = r.via;
  if (Array.isArray(r.erros))
    out.erros = r.erros
      .filter((x): x is { campo: Campo; motivo: unknown } => !!x && typeof x === "object" && CAMPOS.includes((x as { campo: Campo }).campo))
      .map((x) => ({ campo: x.campo, motivo: String(x.motivo || "invalido").slice(0, 40) }));
  const id = str(r.id, 20);
  if (id) out.id = id;
  if (typeof r.token === "string" && TOKEN_RE.test(r.token)) out.token = r.token;
  if (num(r.valor) !== undefined) out.valor = num(r.valor);
  if (str(r.moeda, 3)) out.moeda = str(r.moeda, 3);
  // o client_secret passa inteiro (cortá-lo partia a Stripe); só se recusa um valor absurdo ou com espaços
  if (typeof r.clientSecret === "string" && r.clientSecret.length <= 4096 && !/\s/.test(r.clientSecret)) out.clientSecret = r.clientSecret;
  if (r.ensaio === true) out.ensaio = true;
  if (str(r.expiraEm, 40) && !isNaN(Date.parse(String(r.expiraEm)))) out.expiraEm = String(r.expiraEm);
  if (num(r.km) !== undefined) out.km = num(r.km);
  if (num(r.minutos) !== undefined) out.minutos = num(r.minutos);
  if (str(r.viatura, 30)) out.viatura = str(r.viatura, 30);
  if (r.volta === null) out.volta = null;
  else if (typeof r.volta === "number" && Number.isInteger(r.volta) && r.volta >= 0 && r.volta <= 23) out.volta = r.volta;
  if (typeof r.prioridade === "boolean") out.prioridade = r.prioridade;
  if (num(r.esperaS) !== undefined && (r.esperaS as number) >= 0) out.esperaS = Math.min(3600, r.esperaS as number);
  if (r.resumo && typeof r.resumo === "object") {
    const s = r.resumo as Record<string, unknown>;
    out.resumo = {
      id: str(s.id, 20) || "",
      sentido: str(s.sentido, 20) || "",
      data: str(s.data, 10) || "",
      hora: str(s.hora, 5) || "",
      voo: str(s.voo, 12) || "",
      origem: str(s.origem) || "",
      destino: str(s.destino) || "",
      pessoas: num(s.pessoas) ?? 0,
      malasGrandes: num(s.malasGrandes) ?? 0,
      malasCabine: num(s.malasCabine) ?? 0,
      criancas: Array.isArray(s.criancas) ? s.criancas.filter((x): x is number => typeof x === "number" && isFinite(x)) : [],
      viatura: str(s.viatura, 30) || "",
      nome: str(s.nome, 80) || "",
      km: num(s.km) ?? null,
      minutos: num(s.minutos) ?? null,
    };
  }
  return out;
}
