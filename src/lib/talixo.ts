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

// ─── Ecrã de paragem (14/12/2026): uma vez por viagem, guardado no telemóvel ───

const CHAVE_PARAGEM = "hub_talixo_paragem_vista";
const MAX_GUARDADAS = 300;

/** O armazenamento mínimo de que precisamos (localStorage ou um falso nos testes). */
export interface Guardar {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
}

/** A chave da viagem para o ecrã de paragem: id + dia (o mesmo id noutro dia é outra viagem). */
export function chaveParagem(v: { id?: string; rowIndex?: string; date?: string }): string {
  return `${String(v.id || v.rowIndex || "").trim()}|${String(v.date || "").trim()}`;
}

function lerVistas(g: Guardar | null | undefined): string[] {
  try {
    const x = JSON.parse(g?.getItem(CHAVE_PARAGEM) || "[]");
    return Array.isArray(x) ? x.filter((s) => typeof s === "string") : [];
  } catch {
    return [];
  }
}

/** O motorista já passou o ecrã de paragem desta viagem? Sem armazenamento → não (o ecrã volta a aparecer). */
export function paragemJaVista(chave: string, g: Guardar | null | undefined): boolean {
  return lerVistas(g).includes(chave);
}

/** Guarda que o ecrã desta viagem já foi passado. Falhas a guardar são ignoradas. */
export function marcarParagemVista(chave: string, g: Guardar | null | undefined): void {
  try {
    if (!g) return;
    const l = lerVistas(g).filter((k) => k !== chave);
    l.push(chave);
    g.setItem(CHAVE_PARAGEM, JSON.stringify(l.slice(-MAX_GUARDADAS)));
  } catch {
    /* sem espaço ou modo privado: o ecrã volta a aparecer, não faz mal */
  }
}

/** localStorage, se existir e deixar ler. */
export function armazenamentoDoTelemovel(): Guardar | null {
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null;
  }
}
