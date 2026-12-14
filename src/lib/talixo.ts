// ─────────────────────────────────────────────────────────────
//  talixo.ts — viagens da Talixo (decisão do Junior, 14/12/2026).
//  Funções puras, sem imports: os testes em tests/talixo.test.mjs
//  correm-nas com o node, sem build.
//
//  Numa viagem da Talixo o motorista faz TODOS os passos na app da
//  Talixo (a sincronização traz-os para o HUB-Central). Na nossa app:
//  sem barra de 4 passos, sem gesto de concluir; no lugar deles, a faixa
//  «Abrir app da Talixo». O gestor (Plano do Dia) mantém a barra como
//  rede de segurança, se a sincronização falhar.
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

/**
 * Os endereços da app do MOTORISTA da Talixo.
 * ⚠️ POR CONFIRMAR PELO JUNIOR — não existem em lado nenhum do projeto
 * (site, backend, protótipo). Preencher com os links da Play Store e da
 * App Store da app do motorista; o nome do pacote Android é o «id=» do
 * link da Play Store. Enquanto vierem vazios, o botão abre a PESQUISA
 * «Talixo» na loja do telemóvel (nunca um endereço inventado).
 */
export const APP_TALIXO = {
  /** ex.: «com.empresa.app» (o id= do link da Play Store) */
  androidPacote: "",
  /** ex.: «https://play.google.com/store/apps/details?id=…» */
  playStore: "",
  /** ex.: «https://apps.apple.com/pt/app/…/id123456789» */
  appStore: "",
};

export type Sistema = "android" | "ios" | "outro";

/** Android, iPhone/iPad ou outro (computador), pelo userAgent. */
export function sistemaDo(userAgent: string, maxTouchPoints = 0): Sistema {
  const ua = String(userAgent || "");
  if (/android/i.test(ua)) return "android";
  if (/iphone|ipad|ipod/i.test(ua)) return "ios";
  // iPad com iPadOS 13+ diz-se «Macintosh» mas tem ecrã táctil
  if (/macintosh/i.test(ua) && maxTouchPoints > 1) return "ios";
  return "outro";
}

const PESQUISA_PLAY = "https://play.google.com/store/search?q=Talixo&c=apps";
const PESQUISA_APP_STORE = "itms-apps://search.itunes.apple.com/WebObjects/MZSearch.woa/wa/search?media=software&term=Talixo";

/**
 * O endereço que o botão «Abrir app da Talixo» abre.
 * Android com pacote: abre a app instalada; sem ela, a Play Store (fallback).
 * iPhone: a página da App Store (botão «Abrir» quando está instalada).
 */
export function enderecoAppTalixo(sistema: Sistema, app = APP_TALIXO): string {
  if (sistema === "android") {
    const loja = app.playStore || PESQUISA_PLAY;
    if (!app.androidPacote) return loja;
    return (
      "intent:#Intent;action=android.intent.action.MAIN;category=android.intent.category.LAUNCHER;" +
      `package=${app.androidPacote};S.browser_fallback_url=${encodeURIComponent(loja)};end`
    );
  }
  if (sistema === "ios") return app.appStore || PESQUISA_APP_STORE;
  return app.playStore || app.appStore || PESQUISA_PLAY;
}
