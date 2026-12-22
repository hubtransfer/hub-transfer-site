// 22/12: o painel da gestão e o portal do hotel quando o HUB-Central recusa um pedido (_pedidos/2026-12-22-sessao-acabada-no-painel.md).
//  · motivo «sessao» → a página vai para a entrada com «A sua sessão acabou. Entre outra vez.» (GuardaSessao ouve o evento)
//  · motivo «outro_papel» ou «outro_motorista» → «Sem acesso», nunca uma lista vazia
import { SessaoRecusadaErro, avisarSeRecusada } from "./motoristaSessao";

/** O fim do endereço da entrada que mostra o aviso: /login?sessao=acabou */
export const PARAM_SESSAO = "sessao";
export const LOGIN_SESSAO_ACABOU = `/login?${PARAM_SESSAO}=acabou`;
export const TEXTO_SESSAO_ACABOU = "A sua sessão acabou. Entre outra vez.";
export const TEXTO_SEM_ACESSO = "Sem acesso";

export class SemAcessoErro extends Error {
  constructor() {
    super(TEXTO_SEM_ACESSO);
    this.name = "SemAcessoErro";
  }
}

/** PURA: o HUB-Central diz que esta pessoa não pode ver isto. */
export function semAcesso(resposta: unknown): boolean {
  if (!resposta || typeof resposta !== "object" || Array.isArray(resposta)) return false;
  const r = resposta as { ok?: unknown; success?: unknown; motivo?: unknown };
  return (r.ok === false || r.success === false) && (r.motivo === "outro_papel" || r.motivo === "outro_motorista");
}

/** Para as listas: uma recusa nunca passa por lista vazia. Avisa a página (sessão) e atira o erro certo. */
export function conferirLista(resposta: unknown, alvo?: { dispatchEvent(e: Event): boolean } | null): void {
  if (avisarSeRecusada(resposta, alvo)) throw new SessaoRecusadaErro();
  if (semAcesso(resposta)) throw new SemAcessoErro();
}
