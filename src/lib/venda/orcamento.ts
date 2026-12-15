// ───────────────────────────────────────────────────────────────
//  venda/orcamento.ts — o ORÇAMENTO RÁPIDO do CRM (desenho v2, 14/12/2026).
//  As contas puras do ecrã: as zonas da tabela, o carro pelas pessoas e malas, o preço que o botão mostra,
//  as horas de 5 em 5 minutos, o desconto em botões e a viagem que vai à IA como DADO.
//  Quem decide o preço e a aprovação é SEMPRE o servidor (crmVendaCotar / crmVendaCriar); aqui só se mostra logo
//  o preço da tabela (sem esperar pelo servidor) e se avisa antes de enviar.
// ───────────────────────────────────────────────────────────────

import type { Lingua } from "./vigia";
import type { ViagemParaIA } from "./iaVenda";

export type Zona = "LISBOA" | "SINTRA" | "CASCAIS" | "CAPARICA";
export const ZONAS: Zona[] = ["LISBOA", "SINTRA", "CASCAIS", "CAPARICA"];
export const ZONA_TXT: Record<Zona, string> = { LISBOA: "Lisboa", SINTRA: "Sintra", CASCAIS: "Cascais", CAPARICA: "Caparica" };
/** a consulta ao Google de cada botão (o mesmo que o link do chat, DESTINOS_CHAT) */
export const ZONA_GOOGLE: Record<Zona, string> = {
  LISBOA: "Lisboa, Portugal",
  SINTRA: "Sintra, Portugal",
  CASCAIS: "Cascais, Portugal",
  CAPARICA: "Costa da Caparica, Almada, Portugal",
};

export type Categoria = "Sedan" | "MPV";

/** O carro pelas pessoas e malas grandes (decisão do Junior, 14/12): o MPV leva no máximo 4 passageiros e 4 malas; mais do que
 *  isso não cabe num carro e vai ao HUB Preços (null). O limite do Sedan é PROVISÓRIO (3 e 3) — a confirmar pelo Junior. */
export const LIMITE: Record<Categoria, { pessoas: number; malas: number }> = {
  Sedan: { pessoas: 3, malas: 3 },
  MPV: { pessoas: 4, malas: 4 },
};
export function categoriaPara(pessoas: number, malas: number): Categoria | null {
  for (const c of ["Sedan", "MPV"] as Categoria[]) if (pessoas <= LIMITE[c].pessoas && malas <= LIMITE[c].malas) return c;
  return null;
}

/** OS PREÇOS DA TABELA (aeroporto ↔ zona, ida ou volta), em euros.
 *  Decisão do Junior (14/12, a segunda): até ele confirmar se valem para até 4 pessoas em qualquer carro, o modo Rápido usa
 *  os preços como o servidor os dá hoje — os mesmos de 1 a 4 pessoas e 4 malas, sem bloquear o MPV. Os preços próprios do MPV,
 *  se os houver, entram aqui (null = o botão diz «pede preço» e o pedido vai ao grupo HUB Preços). */
export const PRECOS: Record<Categoria, Record<Zona, number | null>> = {
  Sedan: { LISBOA: 22, SINTRA: 35, CASCAIS: 35, CAPARICA: 42 },
  MPV: { LISBOA: 22, SINTRA: 35, CASCAIS: 35, CAPARICA: 42 },
};

/** Um lugar como o CRM o guarda: o do Google (com o concelho, a freguesia e a localidade) ou só texto. */
export interface LugarZona {
  texto: string;
  concelho?: string;
  freguesia?: string;
  localidade?: string;
}

const norm = (s: unknown) =>
  String(s ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, " ")
    .trim();

const CONCELHOS: Record<string, Zona> = { LISBOA: "LISBOA", LISBON: "LISBOA", LISBONNE: "LISBOA", LISSABON: "LISBOA", LISBONA: "LISBOA", SINTRA: "SINTRA", CASCAIS: "CASCAIS" };
const CAPARICA_FREG = ["COSTA DA CAPARICA", "CAPARICA E TRAFARIA", "CAPARICA", "TRAFARIA"];
const CAPARICA_LOC = ["COSTA DA CAPARICA", "CAPARICA", "TRAFARIA"];

/** PURA: a zona da tabela de um lugar do Google (a mesma regra do servidor, hubResAZona_): o concelho de Lisboa, Sintra ou
 *  Cascais, ou a Caparica (só a Costa da Caparica e a freguesia de Caparica e Trafaria, no concelho de Almada). Sem a
 *  certeza (sem concelho; Almada sem freguesia nem localidade; ou só texto) → null: o preço fica para o servidor. */
export function zonaDe(l: LugarZona | null | undefined): Zona | null {
  if (!l) return null;
  const c = norm(l.concelho);
  if (CONCELHOS[c]) return CONCELHOS[c];
  if (c === "ALMADA" && (CAPARICA_FREG.includes(norm(l.freguesia)) || CAPARICA_LOC.includes(norm(l.localidade)))) return "CAPARICA";
  return null;
}

/** PURA: o preço que o botão da zona mostra para este carro (null = sem preço: «pede preço»). */
export function precoDaZona(z: Zona, cat: Categoria | null): number | null {
  if (!cat) return null;
  return PRECOS[cat][z];
}

/** PURA: o preço da tabela da viagem (aeroporto ↔ zona, ida ou volta); null = fora da tabela ou carro sem preço → servidor. */
export function precoDaTabela(o: { origemAero: boolean; destinoAero: boolean; origemZona: Zona | null; destinoZona: Zona | null; categoria: Categoria | null }): number | null {
  if (o.origemAero === o.destinoAero) return null; // os dois ou nenhum no aeroporto: fora da tabela
  const z = o.origemAero ? o.destinoZona : o.origemZona;
  return z ? precoDaZona(z, o.categoria) : null;
}

/** As horas do seletor, de 5 em 5 minutos (decisão do Junior): 00:00 … 23:55. */
export const HORAS_5MIN: string[] = Array.from({ length: 24 * 12 }, (_, i) => `${String(Math.floor(i / 12)).padStart(2, "0")}:${String((i % 12) * 5).padStart(2, "0")}`);
/** PURA: a hora arredondada para os 5 minutos mais próximos (para «agora» ou uma hora vinda de fora). */
export function hora5(h: string): string {
  const m = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(String(h || "").trim());
  if (!m) return "";
  const t = Math.min(23 * 60 + 55, Math.round((Number(m[1]) * 60 + Number(m[2])) / 5) * 5);
  return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
}

/** Os botões do desconto (%). */
export const DESCONTOS = [0, 5, 10, 15];
/** PURA: o preço com o desconto, arredondado ao cêntimo. */
export function comDesconto(tabela: number, pct: number): number {
  return Math.round(tabela * (100 - pct)) / 100;
}

/** PURA: «19,80» a partir de 19.8 (para o campo do preço do formulário da venda). */
export const precoCampo = (n: number) => n.toFixed(2).replace(".", ",").replace(/,00$/, "");

const DIAS_PT = ["domingo", "segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado"];
/** PURA: «amanhã, terça-feira, 15/12» / «hoje, segunda-feira, 14/12» / «sábado, 19/12» (o dia da recolha, para a IA e
 *  para o resumo). 15/12: o dia da semana vai sempre — o vigia só deixa passar os dias que batem com estes DADOS. */
export function diaTexto(data: string, hoje: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(data);
  if (!m) return "";
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  const h = /^(\d{4})-(\d{2})-(\d{2})$/.exec(hoje);
  const dias = h ? Math.round((d.getTime() - Date.UTC(+h[1], +h[2] - 1, +h[3])) / 864e5) : NaN;
  const semana = DIAS_PT[d.getUTCDay()];
  const nome = dias === 0 ? `hoje, ${semana}` : dias === 1 ? `amanhã, ${semana}` : semana;
  return `${nome}, ${m[3]}/${m[2]}`;
}

/** PURA: a viagem verdadeira que vai à IA como DADO (decisão do Junior): origem, destino, data e hora, pessoas, carro e língua.
 *  Sem nome, sem telefone e sem preço — este objecto nem os tem. */
export function viagemDaVenda(o: { origem: string; destino: string; data: string; hora: string; hoje: string; pessoas: number; categoria: string | null; lingua: Lingua }): ViagemParaIA {
  return {
    origem: o.origem,
    destino: o.destino,
    dataHora: [diaTexto(o.data, o.hoje), o.hora].filter(Boolean).join(", "),
    pessoas: o.pessoas,
    categoria: o.categoria || "a definir pela HUB",
    lingua: o.lingua,
  };
}

/** PURA: a língua pelo indicativo (+351/+55 PT, +34 ES, +33 FR, +39 IT, o resto EN), como o servidor. */
export function linguaDoTelefone(tel: string): Lingua {
  const d = String(tel || "").replace(/\D/g, "").replace(/^00/, "");
  if (d.startsWith("351") || d.startsWith("55")) return "PT";
  if (d.startsWith("34")) return "ES";
  if (d.startsWith("33")) return "FR";
  if (d.startsWith("39")) return "IT";
  return "EN";
}
