/* procurarReferencia (HUB-Central, docs/2026-12-02-procurar-referencia.md no hub-central-gas): encontrar uma viagem pela referência
   da operadora ou pelo nosso ID, em todo o histórico. SÓ gestores (crachá de papel admin). */

export interface ResultadoReferencia {
  referencia: string;
  id: string;
  operadora: string;
  operadoraCodigo: string;
  cliente: string;
  telefone: string; // só algarismos, com o indicativo que estiver na folha
  data: string; // dd/mm/aaaa
  hora: string; // HH:mm
  origem: string;
  destino: string;
  motorista: string;
  estado: string;
  valor: number | null;
  moeda: string;
  rowIndex: number | null;
  voo: string; // número do voo (o backend passa a mandar; vazio se não vier)
}

export type RespostaReferencia =
  | { ok: true; q: string; total: number; mais: boolean; resultados: ResultadoReferencia[] }
  | { ok: false; estado: "sem_acesso" | "curto" | "invalido" | "ocupado" | "indisponivel" };

/** Como o servidor compara: maiúsculas, sem espaços nem traços. */
export const normalizarRef = (q: string) => String(q || "").toUpperCase().replace(/[\s\-–—]+/g, "");

const txt = (v: unknown, max = 200) => (typeof v === "string" ? v.slice(0, max) : typeof v === "number" ? String(v) : "");

/** A resposta do servidor, reduzida ao contrato. O backend antigo (sem a acção) responde sem «ok»: «indisponivel». */
export function respostaReferencia(j: unknown): RespostaReferencia {
  if (!j || typeof j !== "object") return { ok: false, estado: "indisponivel" };
  const r = j as Record<string, unknown>;
  if (r.ok === false) {
    const e = String(r.estado || "");
    return { ok: false, estado: e === "sem_acesso" || e === "curto" || e === "invalido" || e === "ocupado" ? e : "indisponivel" };
  }
  if (r.ok !== true || !Array.isArray(r.resultados)) return { ok: false, estado: "indisponivel" };
  const resultados = r.resultados
    .filter((x): x is Record<string, unknown> => !!x && typeof x === "object")
    .slice(0, 20)
    .map((x) => ({
      referencia: txt(x.referencia, 80),
      id: txt(x.id, 80),
      operadora: txt(x.operadora, 60),
      operadoraCodigo: txt(x.operadoraCodigo, 30),
      cliente: txt(x.cliente, 120),
      telefone: txt(x.telefone, 25).replace(/\D/g, ""),
      data: txt(x.data, 10),
      hora: txt(x.hora, 5),
      origem: txt(x.origem),
      destino: txt(x.destino),
      motorista: txt(x.motorista, 80),
      estado: txt(x.estado, 40).toUpperCase(),
      valor: typeof x.valor === "number" && Number.isFinite(x.valor) ? x.valor : null,
      moeda: txt(x.moeda, 3) || "EUR",
      rowIndex: typeof x.rowIndex === "number" ? x.rowIndex : null,
      voo: txt(x.voo, 12).trim(),
    }));
  const total = typeof r.total === "number" && r.total >= 0 ? Math.floor(r.total) : resultados.length;
  return { ok: true, q: txt(r.q, 40), total, mais: r.mais === true, resultados };
}
