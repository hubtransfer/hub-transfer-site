// 26/12: «Marcar volta» no painel do gestor (/admin/trips). As regras, sem ecrã: o que vem preenchido, o que se confere antes de enviar,
// o pedido à HUB-Central (acção marcarVolta: só o administrador, uma só viagem por idPedido) e como se lê cada resposta.
// Só há «Volta marcada» com { ok: true, id } do MESMO idPedido. Sem resposta, ou com uma que não se percebe, repete-se o mesmo pedido.
import { cleanHora, temAeroporto, type HubViagem } from "./trips";

export interface FormVolta {
  nomeCliente: string;
  contacto: string;
  numeroPessoas: string;
  numeroBagagens: string;
  data: string;        // AAAA-MM-DD
  horaPickup: string;  // HH:MM
  origem: string;
  destino: string;
  numeroVoo: string;
  valorTotal: string;
  modoPagamento: string;
  observacoes: string;
}
export type CampoVolta = keyof FormVolta;
export type ErrosVolta = Partial<Record<CampoVolta, string>>;

export const PAGAMENTOS = ["Dinheiro", "Cartão", "Transferência", "MB Way"] as const;
export const AEROPORTO_LISBOA = "Aeroporto de Lisboa";
const MAX_PESSOAS = 20, MAX_BAGAGENS = 50, MAX_VALOR = 9999.99; // os limites do registo da HUB-Central

const soNumero = (s: unknown): string => /\d+/.exec(String(s ?? ""))?.[0] ?? "";

/** O formulário de uma viagem. Recolha = onde o cliente ficou; destino = o aeroporto (o da chegada dele, se veio de lá). Quem ficou no
 *  aeroporto volta para donde partiu. A data, a hora, o voo, o preço e o pagamento são de quem marca. */
export function formDaViagem(v: HubViagem): FormVolta {
  const origem = String(v.origin ?? "").trim(), onde = String(v.destination ?? "").trim();
  return {
    nomeCliente: String(v.client ?? "").trim(),
    contacto: String(v.phone ?? "").trim(),
    numeroPessoas: soNumero(v.pax),
    numeroBagagens: soNumero(v.bags),
    data: "", horaPickup: "",
    origem: onde,
    destino: temAeroporto(origem) || temAeroporto(onde) ? origem : AEROPORTO_LISBOA,
    numeroVoo: "", valorTotal: "", modoPagamento: "", observacoes: "",
  };
}

/** «35», «35,5» ou «35.50» → 35.5; NaN se não for um preço. */
export function lerPreco(s: string): number {
  const t = s.replace(/[\s€]/g, "");
  return /^\d{1,4}([.,]\d{1,2})?$/.test(t) ? Number(t.replace(",", ".")) : NaN;
}

/** «AAAA-MM-DD HH:MM» em Lisboa. */
export function agoraLisboa(agora: Date = new Date()): string {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Lisbon", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(agora).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}`;
}

export function validarVolta(f: FormVolta, agora: Date = new Date()): ErrosVolta {
  const e: ErrosVolta = {}, t = (c: CampoVolta) => f[c].trim();
  if (!t("nomeCliente")) e.nomeCliente = "Escreva o nome do cliente.";
  const tel = t("contacto"), email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(tel);
  if (!tel) e.contacto = "Escreva o contacto do cliente.";
  else if (!email && (!/^\+?[\d\s\-().]+$/.test(tel) || tel.replace(/\D/g, "").length < 7)) e.contacto = "Este contacto não parece certo.";
  const n = Number(t("numeroPessoas")), b = Number(t("numeroBagagens") || 0);
  if (!/^\d+$/.test(t("numeroPessoas")) || n < 1 || n > MAX_PESSOAS) e.numeroPessoas = `De 1 a ${MAX_PESSOAS}.`;
  if (!/^\d*$/.test(t("numeroBagagens")) || b > MAX_BAGAGENS) e.numeroBagagens = `De 0 a ${MAX_BAGAGENS}.`;
  const dataBoa = /^\d{4}-\d{2}-\d{2}$/.test(f.data), horaBoa = /^([01]\d|2[0-3]):[0-5]\d$/.test(f.horaPickup), ja = agoraLisboa(agora);
  if (!dataBoa) e.data = "Escolha o dia.";
  else if (f.data < ja.slice(0, 10)) e.data = "Este dia já passou.";
  if (!horaBoa) e.horaPickup = "Escolha a hora.";
  else if (dataBoa && !e.data && `${f.data} ${f.horaPickup}` <= ja) e.horaPickup = "Esta hora já passou.";
  if (!t("origem")) e.origem = "Escreva o local de recolha.";
  if (!t("destino")) e.destino = "Escreva o destino.";
  else if (t("destino").toLowerCase() === t("origem").toLowerCase()) e.destino = "É igual ao local de recolha.";
  const preco = lerPreco(f.valorTotal);
  if (!t("valorTotal")) e.valorTotal = "Escreva o preço.";
  else if (!(preco > 0 && preco <= MAX_VALOR)) e.valorTotal = "Escreva só o valor, por exemplo 35 ou 35,50.";
  // Sem escolha não segue: a HUB-Central poria «Dinheiro», e o motorista da HUB nunca recebe dinheiro do cliente
  if (!(PAGAMENTOS as readonly string[]).includes(f.modoPagamento)) e.modoPagamento = "Escolha o pagamento.";
  return e;
}

/** O corpo do pedido (sem o crachá). */
export function corpoVolta(f: FormVolta, idPedido: string, idViagemOrigem: string) {
  return {
    action: "marcarVolta", idPedido, idViagemOrigem,
    nomeCliente: f.nomeCliente.trim(), contacto: f.contacto.trim(),
    numeroPessoas: Number(f.numeroPessoas), numeroBagagens: Number(f.numeroBagagens || 0),
    data: f.data, horaPickup: f.horaPickup,
    origem: f.origem.trim(), destino: f.destino.trim(), numeroVoo: f.numeroVoo.trim().toUpperCase(),
    valorTotal: lerPreco(f.valorTotal), modoPagamento: f.modoPagamento, observacoes: f.observacoes.trim(),
  };
}

export type RespostaVolta =
  | { tipo: "gravada"; id: string; referencia: string }
  | { tipo: "recusada"; motivo: "dados" | "so_gestao"; erros: string[] }  // de certeza que não ficou marcada
  | { tipo: "sessao" }
  | { tipo: "repetir" };                                                  // não se sabe: o MESMO pedido outra vez

export function lerRespostaVolta(j: unknown, idPedido: string): RespostaVolta {
  if (!j || typeof j !== "object" || Array.isArray(j)) return { tipo: "repetir" };
  const r = j as Record<string, unknown>;
  if (r.ok === true) {
    const id = String(r.id ?? "").trim();
    return id && r.idPedido === idPedido ? { tipo: "gravada", id, referencia: String(r.referencia ?? "").trim() } : { tipo: "repetir" };
  }
  if (r.ok !== false || r.repetir === true) return { tipo: "repetir" };
  if (r.motivo === "sessao") return { tipo: "sessao" };
  if (r.motivo === "dados" || r.motivo === "so_gestao") {
    const erros = (Array.isArray(r.erros) ? r.erros : []).map(String).filter(Boolean);
    return { tipo: "recusada", motivo: r.motivo, erros: erros.length ? erros : [String(r.message || "A volta não foi marcada.")] };
  }
  return { tipo: "repetir" };
}

/** Quanto se espera por uma resposta e entre pedidos; ao fim de INSISTE_MS pergunta-se à pessoa (o servidor larga um pedido parado aos 6,5 min). */
export const LIMITE_RESPOSTA_MS = 100_000;
export const INSISTE_MS = 8 * 60_000;
export const esperaVolta = (tentativa: number): number => [3_000, 5_000, 10_000][tentativa] ?? 20_000;

// ── O pedido por confirmar fica guardado neste aparelho: se a página fechar a meio, continua-se com o MESMO idPedido ──
export interface VoltaPendente { quem: string; idPedido: string; idViagem: string; form: FormVolta; desde: number }
export const CHAVE_VOLTA = "hub_volta_pendente";
const GUARDA_MS = 24 * 3_600_000; // a HUB-Central reconhece o idPedido durante 26 h

export function guardarPendente(p: VoltaPendente | null): void {
  try { if (p) localStorage.setItem(CHAVE_VOLTA, JSON.stringify(p)); else localStorage.removeItem(CHAVE_VOLTA); } catch { /* sem espaço: segue sem a cópia */ }
}
/** O pedido por confirmar desta pessoa, ou null. Passadas 24 h apaga-se. */
export function lerPendente(quem: string, agora = Date.now()): VoltaPendente | null {
  try {
    const p = JSON.parse(localStorage.getItem(CHAVE_VOLTA) || "null") as VoltaPendente | null;
    if (!p) return null;
    if (!p.idPedido || !p.form || !(agora - p.desde < GUARDA_MS)) { guardarPendente(null); return null; }
    return p.quem === quem ? p : null;
  } catch { return null; }
}

const DIAS = ["domingo", "segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado"];
export const diaPt = (iso: string): string => iso.split("-").reverse().join("/");
/** «quarta-feira, 30/12/2026, às 09:30»; "" enquanto faltar o dia. */
export function quandoVolta(f: Pick<FormVolta, "data" | "horaPickup">): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f.data)) return "";
  const [a, m, d] = f.data.split("-").map(Number);
  return `${DIAS[new Date(a, m - 1, d).getDay()]}, ${diaPt(f.data)}${f.horaPickup ? `, às ${cleanHora(f.horaPickup)}` : ""}`;
}
