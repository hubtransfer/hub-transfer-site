/* reservaAEquipa (Frente A): o interruptor «Equipa a trabalhar» dos painéis. Partilhado pela rota /api/reserva/equipa e pelo botão. */

export interface RespostaEquipa {
  ok: boolean;
  estado?: string; // nos erros: sem_acesso · so_ver · invalido · dados · ocupado · erro
  equipa?: "ligada" | "desligada";
  volta?: number | null; // a hora (0–23) a que a equipa volta, ou null
  mudouPor?: string;
  mudouEm?: string; // ISO
  mudou?: boolean;
  espera?: number; // pedidos à espera
  prioridade?: number; // desses, quantos pediram prioridade (🔥)
  erros?: string[];
  soVer?: boolean; // 26/12: o vendedor vê o estado, mas não o muda
  message?: string; // com «so_ver»: a explicação do servidor
}

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : undefined);

/** A resposta do servidor reduzida aos campos do contrato. Qualquer coisa estranha vira «erro». */
export function equipaLimpa(j: unknown): RespostaEquipa {
  if (!j || typeof j !== "object") return { ok: false, estado: "erro" };
  const r = j as Record<string, unknown>;
  if (r.ok !== true) {
    const estado = typeof r.estado === "string" ? r.estado.slice(0, 30) : "erro";
    const out: RespostaEquipa = { ok: false, estado };
    if (typeof r.message === "string") out.message = r.message.slice(0, 200);
    if (Array.isArray(r.erros)) out.erros = r.erros.map((x) => String(typeof x === "object" && x ? (x as { campo?: unknown }).campo ?? "" : x).slice(0, 40)).slice(0, 5);
    return out;
  }
  if (r.equipa !== "ligada" && r.equipa !== "desligada") return { ok: false, estado: "erro" };
  const out: RespostaEquipa = { ok: true, equipa: r.equipa };
  if (r.soVer === true) out.soVer = true;
  const v = num(r.volta);
  out.volta = v !== undefined && Number.isInteger(v) && v >= 0 && v <= 23 ? v : null;
  if (typeof r.mudouPor === "string") out.mudouPor = r.mudouPor.slice(0, 60);
  if (typeof r.mudouEm === "string" && !isNaN(Date.parse(r.mudouEm))) out.mudouEm = r.mudouEm;
  if (typeof r.mudou === "boolean") out.mudou = r.mudou;
  const e = num(r.espera);
  if (e !== undefined && e >= 0) out.espera = Math.floor(e);
  const p = num(r.prioridade);
  if (p !== undefined && p >= 0) out.prioridade = Math.floor(p);
  return out;
}

/** «2 dez, 22:10» à hora de Lisboa. */
export function quandoMudou(iso?: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  const dia = d.toLocaleDateString("pt-PT", { timeZone: "Europe/Lisbon", day: "numeric", month: "short" }).replace(".", "");
  const hora = d.toLocaleTimeString("pt-PT", { timeZone: "Europe/Lisbon", hour: "2-digit", minute: "2-digit" });
  return `${dia}, ${hora}`;
}
