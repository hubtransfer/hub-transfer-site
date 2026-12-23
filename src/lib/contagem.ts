// A ÚNICA regra de contagem de viagens (23/12/2026): painel do gestor e app do motorista.
//  · total = todas menos as canceladas; as canceladas contam-se à parte, fora do total;
//  · cada viagem está num só estado: por fazer, em curso, concluída ou no-show → os quatro somam o total;
//  · cada viagem é de um só motorista (ou «Sem motorista») → os motoristas também somam o total;
//  · a mesma viagem (o mesmo ID) nunca conta duas vezes;
//  · um no-show nunca é cancelada, mesmo que a folha diga as duas coisas (isNoShowViagem manda, como nos selos).
// Lógica pura. Testes: tests/contagem.test.mjs
import { chaveMotorista, isCanceladaViagem, isNoShowViagem, type HubViagem } from "./trips";
import { nivel } from "./passos";
import { diaSeguinte } from "./listaDoDia";

export type EstadoViagem = "por_fazer" | "em_curso" | "concluida" | "noshow" | "cancelada";
export type EstadoNoTotal = Exclude<EstadoViagem, "cancelada">;
export const ESTADOS: readonly EstadoNoTotal[] = ["por_fazer", "em_curso", "concluida", "noshow"];
/** A chave de quem não tem motorista (chaveMotorista nunca dá isto) */
export const SEM_MOTORISTA = "(sem)";

type Viagem = Pick<HubViagem, "id" | "rowIndex" | "driver" | "status" | "statusMotorista" | "concluida">;

export function estadoDaViagem(v: Pick<Viagem, "status" | "statusMotorista" | "concluida">): EstadoViagem {
  if (isCanceladaViagem(v)) return "cancelada";
  if (isNoShowViagem(v)) return "noshow";
  if (v.concluida || /^(CONCLUIDA|FINALIZOU|COMPLETED)$/i.test(String(v.status ?? "").trim())) return "concluida";
  return nivel(v.statusMotorista) > 0 ? "em_curso" : "por_fazer";
}

export const motoristaDaViagem = (v: { driver?: string }): string => chaveMotorista(v.driver || "") || SEM_MOTORISTA;

/** Cada viagem uma vez. Com o mesmo ID duas vezes, fica a que não está cancelada. Sem repetidas devolve a MESMA lista. */
export function semRepetidas<T extends Viagem>(lista: T[]): T[] {
  const onde = new Map<string, number>(), saida: T[] = [];
  for (const v of lista) {
    const id = String(v.id ?? "").trim(), k = id || (v.rowIndex ? `linha ${v.rowIndex}` : "");
    const i = k ? onde.get(k) : undefined;
    if (i === undefined) { if (k) onde.set(k, saida.length); saida.push(v); }
    else if (isCanceladaViagem(saida[i]) && !isCanceladaViagem(v)) saida[i] = v;
  }
  return saida.length === lista.length ? lista : saida;
}

export interface Contagem {
  total: number;
  porEstado: Record<EstadoNoTotal, number>;
  /** Do que tem mais para o que tem menos; «Sem motorista» no fim */
  porMotorista: { chave: string; nome: string; n: number }[];
  canceladas: number;
}

export function contarViagens(lista: Viagem[]): Contagem {
  const porEstado = { por_fazer: 0, em_curso: 0, concluida: 0, noshow: 0 }, mot = new Map<string, { chave: string; nome: string; n: number }>();
  let total = 0, canceladas = 0;
  for (const v of semRepetidas(lista)) {
    const e = estadoDaViagem(v);
    if (e === "cancelada") { canceladas++; continue; }
    total++;
    porEstado[e]++;
    const chave = motoristaDaViagem(v), m = mot.get(chave);
    if (m) m.n++;
    else mot.set(chave, { chave, nome: chave === SEM_MOTORISTA ? "Sem motorista" : String(v.driver).trim(), n: 1 });
  }
  const porMotorista = [...mot.values()].sort((a, b) => Number(a.chave === SEM_MOTORISTA) - Number(b.chave === SEM_MOTORISTA) || b.n - a.n || a.nome.localeCompare(b.nome, "pt"));
  return { total, porEstado, porMotorista, canceladas };
}

// ─── as palavras ───
const NOMES: Record<EstadoViagem, [string, string]> = {
  por_fazer: ["por fazer", "por fazer"], em_curso: ["em curso", "em curso"], concluida: ["concluída", "concluídas"], noshow: ["no-show", "no-show"], cancelada: ["cancelada", "canceladas"],
};
export const nomeEstado = (e: EstadoViagem, n: number) => NOMES[e][n === 1 ? 0 : 1];
export const nViagens = (n: number) => `${n} ${n === 1 ? "viagem" : "viagens"}`;

/** «hoje», «amanhã», «ontem» ou «em 26/12» */
export function quando(dia: string, hoje: string): string {
  if (!dia || dia === hoje) return "hoje";
  if (dia === diaSeguinte(hoje)) return "amanhã";
  if (diaSeguinte(dia) === hoje) return "ontem";
  return `em ${dia.slice(0, 5)}`;
}

/** «2 por fazer · 2 concluídas» (só as partes que não são 0) */
export const partesPorEstado = (c: Contagem): string => ESTADOS.filter((e) => c.porEstado[e] > 0).map((e) => `${c.porEstado[e]} ${nomeEstado(e, c.porEstado[e])}`).join(" · ");
