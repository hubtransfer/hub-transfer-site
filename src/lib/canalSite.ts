/* As reservas feitas no site (/reserva): a Central grava-as com a referência «Site · W-000X · P-000X».
   Só o gestor vê a etiqueta «SITE»; o motorista nunca vê canal nem referência. */

/** A referência é de uma reserva do site? («Site · W-…», com ou sem espaços à volta do ponto.) */
export function ehReservaSite(referencia: unknown): boolean {
  return typeof referencia === "string" && /^\s*Site\s*·\s*W-/.test(referencia);
}
