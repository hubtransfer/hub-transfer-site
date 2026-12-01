/* O contrato da /reserva com o HUB-Central (RESERVA_A.js · docs/2026-12-01-frente-a-reserva-pagina.md, secção 1).
   Partilhado pela página (browser) e pela rota /api/reserva (servidor). As regras de validação repetem as do servidor
   (hubResAValidar_) para a página avisar antes de enviar; quem decide é sempre o servidor. */

export type Sentido = "chegada" | "partida" | "entre_moradas" | "passeio";
export const SENTIDOS: Sentido[] = ["chegada", "partida", "entre_moradas", "passeio"];

export type Lingua = "PT" | "EN" | "ES" | "FR" | "IT";
export const LINGUAS: Lingua[] = ["PT", "EN", "ES", "FR", "IT"];

/** Os códigos do link (?w= entrada, ?p= volta) e o token do pedido. */
export const COD_RE = /^[A-Za-z0-9]{10}$/;
export const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;

/** Os limites do servidor (HUB_RESA). */
export const LIMITES = { MAX_PAX: 16, MAX_MALAS: 20, MAX_DIAS: 365, MPV_PAX: 4, MPV_MALAS: 4, IDADE_MAX: 17 } as const;

export interface Lugar {
  texto: string;
  placeId: string;
  lat: number;
  lng: number;
}

export interface PedidoReserva {
  sentido: Sentido;
  voo: string;
  data: string; // yyyy-MM-dd
  hora: string; // HH:mm — chegada: aterragem; nos outros: recolha
  origem: Lugar;
  destino: Lugar | null; // no passeio pode faltar (volta à origem)
  pessoas: number;
  malasGrandes: number;
  malasCabine: number;
  criancas: number[];
  nome: string;
  tour: string;
  lingua: Lingua;
  entrada: string; // o código do ?w= ('' sem ele)
}

export type Campo =
  | "sentido"
  | "data"
  | "origem"
  | "destino"
  | "voo"
  | "pessoas"
  | "malasGrandes"
  | "malasCabine"
  | "criancas"
  | "nome"
  | "tour";
export const CAMPOS: Campo[] = ["sentido", "data", "origem", "destino", "voo", "pessoas", "malasGrandes", "malasCabine", "criancas", "nome", "tour"];

export interface ErroCampo {
  campo: Campo;
  motivo: string;
}

export interface Resumo {
  id: string;
  sentido: Sentido | string;
  data: string;
  hora: string;
  voo: string;
  origem: string;
  destino: string;
  pessoas: number;
  malasGrandes: number;
  malasCabine: number;
  criancas: number[];
  tour: string;
  viatura: string; // «MPV» | «a confirmar»
  nome: string; // só o primeiro nome
  km: number | null;
}

/** O que a rota devolve ao browser: só estes campos, nunca o resto da resposta do servidor. */
export interface Resposta {
  ok: boolean;
  estado: string;
  erros?: ErroCampo[];
  id?: string;
  token?: string;
  valor?: number;
  valorNormal?: number; // preço normal (linha do desconto de primeira reserva); só se o servidor o mandar
  moeda?: string;
  resumo?: Resumo;
  clientSecret?: string;
  ensaio?: boolean;
  expiraEm?: string; // ISO: até quando o valor fica reservado (o relógio)
  km?: number; // no estado «espera», quando o servidor o mandar
  minutos?: number;
  viatura?: string;
}

/* ── PURAS ── */

/** «tp 1234» → «TP1234»; '' se não tiver o formato (como hubResAVoo_). */
export function normalizarVoo(v: string): string {
  const s = String(v || "").toUpperCase().replace(/[\s-]+/g, "");
  return /^[A-Z0-9]{2}\d{1,4}[A-Z]?$/.test(s) ? s : "";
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

/** A viatura (D3): MPV até 4 pessoas e 4 malas grandes; acima disso, a equipa confirma. */
export function viaturaPara(pessoas: number, malasGrandes: number): "MPV" | "a confirmar" {
  return pessoas <= LIMITES.MPV_PAX && malasGrandes <= LIMITES.MPV_MALAS ? "MPV" : "a confirmar";
}

/** Os erros do pedido, pela ordem do formulário. Lista vazia = pode seguir. */
export function validarPedido(p: PedidoReserva): ErroCampo[] {
  const e: ErroCampo[] = [];
  const err = (campo: Campo, motivo: string) => e.push({ campo, motivo });
  if (!SENTIDOS.includes(p.sentido)) err("sentido", "invalido");
  if (p.sentido === "passeio" && String(p.tour || "").trim().length < 2) err("tour", "falta");
  const voo = normalizarVoo(p.voo);
  if (p.voo && !voo) err("voo", "formato");
  else if (p.sentido === "chegada" && !voo) err("voo", "falta");
  if (!dataValida(p.data) || !horaValida(p.hora)) err("data", "formato");
  if (!lugarValido(p.origem)) err("origem", "invalida");
  if (p.destino ? !lugarValido(p.destino) : p.sentido !== "passeio") err("destino", "invalido");
  if (!Number.isInteger(p.pessoas) || p.pessoas < 1 || p.pessoas > LIMITES.MAX_PAX) err("pessoas", "invalido");
  if (!Number.isInteger(p.malasGrandes) || p.malasGrandes < 0 || p.malasGrandes > LIMITES.MAX_MALAS) err("malasGrandes", "invalido");
  if (!Number.isInteger(p.malasCabine) || p.malasCabine < 0 || p.malasCabine > LIMITES.MAX_MALAS) err("malasCabine", "invalido");
  if (!Array.isArray(p.criancas) || p.criancas.some((x) => !Number.isInteger(x) || x < 0 || x > LIMITES.IDADE_MAX)) err("criancas", "idade");
  else if (p.criancas.length >= p.pessoas) err("criancas", "mais_que_pessoas");
  if (!nomeValido(p.nome)) err("nome", "invalido");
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
const lugarLimpo = (v: unknown): Lugar | null =>
  lugarValido(v) ? { texto: txt(v.texto, 200), placeId: String(v.placeId).trim(), lat: Number(v.lat), lng: Number(v.lng) } : null;

/** O corpo do reservaAPedido, só com os campos do contrato (o que vier a mais do browser fica de fora). */
export function corpoPedido(b: unknown): Omit<PedidoReserva, "destino" | "entrada"> & { destino?: Lugar; entrada?: string } | null {
  if (!b || typeof b !== "object") return null;
  const p = b as Record<string, unknown>;
  const sentido = String(p.sentido || "") as Sentido;
  const origem = lugarLimpo(p.origem);
  if (!SENTIDOS.includes(sentido) || !origem) return null;
  const destino = p.destino ? lugarLimpo(p.destino) : null;
  const lingua = String(p.lingua || "").toUpperCase() as Lingua;
  const criancas = Array.isArray(p.criancas) ? p.criancas.slice(0, LIMITES.MAX_PAX).map(int) : [];
  const out = {
    sentido,
    voo: normalizarVoo(String(p.voo || "")) || txt(p.voo, 12),
    data: txt(p.data, 10),
    hora: txt(p.hora, 5),
    origem,
    ...(destino ? { destino } : {}),
    pessoas: int(p.pessoas),
    malasGrandes: int(p.malasGrandes),
    malasCabine: int(p.malasCabine),
    criancas,
    nome: txt(p.nome, 80),
    tour: sentido === "passeio" ? txt(p.tour, 80) : "",
    lingua: LINGUAS.includes(lingua) ? lingua : "EN",
    ...(COD_RE.test(String(p.entrada || "")) ? { entrada: String(p.entrada) } : {}),
  };
  return out;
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
  if (Array.isArray(r.erros))
    out.erros = r.erros
      .filter((x): x is { campo: Campo; motivo: unknown } => !!x && typeof x === "object" && CAMPOS.includes((x as { campo: Campo }).campo))
      .map((x) => ({ campo: x.campo, motivo: String(x.motivo || "invalido").slice(0, 40) }));
  const id = str(r.id, 20);
  if (id) out.id = id;
  if (typeof r.token === "string" && TOKEN_RE.test(r.token)) out.token = r.token;
  if (num(r.valor) !== undefined) out.valor = num(r.valor);
  if (num(r.valorNormal) !== undefined) out.valorNormal = num(r.valorNormal);
  if (str(r.moeda, 3)) out.moeda = str(r.moeda, 3);
  if (typeof r.clientSecret === "string") out.clientSecret = r.clientSecret.slice(0, 400);
  if (r.ensaio === true) out.ensaio = true;
  if (str(r.expiraEm, 40) && !isNaN(Date.parse(String(r.expiraEm)))) out.expiraEm = String(r.expiraEm);
  if (num(r.km) !== undefined) out.km = num(r.km);
  if (num(r.minutos) !== undefined) out.minutos = num(r.minutos);
  if (str(r.viatura, 30)) out.viatura = str(r.viatura, 30);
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
      tour: str(s.tour, 80) || "",
      viatura: str(s.viatura, 30) || "",
      nome: str(s.nome, 80) || "",
      km: num(s.km) ?? null,
    };
  }
  return out;
}
