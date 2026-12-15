/** O histórico de trocas de motorista (pedido do backend de 14/12): só vem ao gestor (crachá admin) e só nas viagens que
 *  tiveram mudanças. O site não escreve nada: só mostra. */
export interface MudancaMotorista {
  quando?: string;   // "14/12/2026 14:02:31"
  dia?: string;      // "14/12/2026"
  hora?: string;     // "14:02"
  de?: string;       // nome do motorista ou «ninguém»
  para?: string;
  quem?: string;     // Junior, Roberta, automático, …
  porOnde?: string;  // site do gestor, WhatsApp «MUDAR», à mão na folha, …
}

const NINGUEM = /^ningu[eé]m$/i;

function primeiroNome(nome: string | undefined): string {
  const n = String(nome ?? "").trim();
  if (!n) return "";
  return n.split(/\s+/)[0];
}

/** «14:02 · Lauber → Daniel, por Roberta»; outro dia que não o do cartão → «13/12 22:15 · …». */
export function linhaDaMudanca(m: MudancaMotorista, diaDoCartao: string): string {
  const de = !m.de || NINGUEM.test(m.de.trim()) ? "—" : primeiroNome(m.de);
  const para = !m.para || NINGUEM.test(m.para.trim()) ? "ninguém" : primeiroNome(m.para);
  const dia = String(m.dia ?? "").trim();
  const hora = String(m.hora ?? "").trim();
  const ddmm = dia && dia !== String(diaDoCartao ?? "").trim() ? dia.slice(0, 5) + " " : "";
  const quem = String(m.quem ?? "").trim();
  return `${ddmm}${hora}${ddmm || hora ? " · " : ""}${de} → ${para}${quem ? `, por ${quem}` : ""}`;
}

/** As entradas que valem a pena mostrar (o backend manda as últimas 5, da mais antiga para a mais recente). */
export function mudancasValidas(h: unknown): MudancaMotorista[] {
  if (!Array.isArray(h)) return [];
  return h.filter((m): m is MudancaMotorista => !!m && typeof m === "object" && ("de" in m || "para" in m)).slice(-5);
}
