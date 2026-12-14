// ─────────────────────────────────────────────────────────────
//  talixo.ts — viagens da Talixo (decisão do Junior, 14/12/2026).
//  Funções puras, sem imports: os testes em tests/talixo.test.mjs
//  correm-nas com o node, sem build.
//
//  Numa viagem da Talixo o motorista faz TODOS os passos na app da
//  Talixo (a vigia na VPS sincroniza-os com o HUB-Central). Na nossa app:
//  sem barra de 4 passos, sem gesto de concluir; no lugar deles, só o
//  aviso «Faça esta viagem na app da Talixo» (sem botão nem links). O
//  gestor (Plano do Dia) mantém a barra como rede de segurança, se a
//  sincronização falhar.
//
//  Exceção ao «o motorista nunca vê a operadora» (22/11): o nome
//  «Talixo» aparece SÓ nessa faixa. Em mais lado nenhum do motorista.
// ─────────────────────────────────────────────────────────────

/** Os campos que dizem se a viagem é da Talixo (subconjunto de HubViagem). */
export interface ViagemOperadora {
  appTalixo?: boolean;     // marca própria do backend (pedido de 14/12): true/false em todas as viagens
  platformCode?: string;   // gestor: TALIXO/HEY/WT…
  sourceLabel?: string;    // gestor: TLX/HEY/WT…
  platform?: string;       // gestor: «Talixo», «Heycars»…
  horaFixa?: boolean;      // motorista: a hora da recolha é a da reserva (hoje só a Talixo)
}

/**
 * A viagem é da Talixo?
 * 1. A marca própria do backend (`appTalixo`), quando vem — manda sempre.
 * 2. Gestor: o código/sigla/nome da operadora.
 * 3. Motorista com o backend antigo (sem marca e sem operadora): `horaFixa`.
 *    Sai quando o backend publicar a marca própria.
 */
export function ehViagemTalixo(v: ViagemOperadora): boolean {
  if (typeof v.appTalixo === "boolean") return v.appTalixo;
  const op = [v.platformCode, v.sourceLabel, v.platform]
    .map((x) => String(x ?? "").trim().toLowerCase())
    .filter(Boolean)
    .join(" ");
  if (op) return /\btalixo\b|\btlx\b/.test(op);
  return v.horaFixa === true;
}
