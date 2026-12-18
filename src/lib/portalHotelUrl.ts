// Para onde o portal de um hotel vai buscar e gravar as viagens.
// Funções puras (sem imports, sem window) para se testarem com `node --test`.
//
// Regra (18/12/2026, caso do Lioz com 3255 viagens): um hotel só vê as suas
// reservas. Sessão de hotel sem URL própria → nenhuma URL (o portal mostra
// «Portal em configuração» e a lista fica vazia). Nunca cai para a HUB-Central,
// cujo getAllData devolve a folha inteira.

/** É a URL do /exec da HUB-Central (ou outra com o mesmo id de implantação)? */
export function ehUrlCentral(url: string, central: string): boolean {
  const limpa = (u: string) => u.trim().replace(/\/+$/, "").toLowerCase();
  return !!url && limpa(url) === limpa(central);
}

/** A URL a usar. Hotel: só a dele (nunca a Central). Outros papéis: a Central. */
export function urlDoPortal(papel: string | undefined, guardada: string | null, central: string): string {
  if (papel !== "hotel") return central;
  const u = (guardada || "").trim();
  if (!u || ehUrlCentral(u, central)) return "";
  return u;
}

/** Chaves do aparelho com viagens de um portal: apagam-se ao entrar e ao sair,
 *  para um login nunca ver a lista guardada de outro. */
export const CHAVES_DADOS_PORTAL = [
  "partnershipTransferData_v2",
  "partnershipTransferData",
  "lastSyncTime",
  "webappUrl",
] as const;

export function apagarDadosPortal(ls: { removeItem(k: string): void }): void {
  for (const k of CHAVES_DADOS_PORTAL) {
    try { ls.removeItem(k); } catch { /* sem acesso ao storage */ }
  }
}
