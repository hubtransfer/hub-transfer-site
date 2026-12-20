// ───────────────────────────────────────────────────────────────
//  crm/indicativos.ts — a língua do cliente pelo INDICATIVO do telefone (20/12, pedido do Junior).
//  Cópia fiel da tabela do backend: HUB_DDI_IDIOMA + hubIdiomaPorTelefone_ (CONFIG_E_CONSTANTES.js do
//  HUB-Central). Se a tabela mudar lá, muda aqui também (o teste tests/indicativos.test.mjs confere os casos).
//  Usada no «Novo cliente» do /assistente para sugerir a língua; a assistente pode sempre trocar no botão.
// ───────────────────────────────────────────────────────────────

export type LinguaDdi = "PT" | "EN" | "ES" | "FR" | "IT";

const P = (lista: string, L: LinguaDdi): Record<string, LinguaDdi> => Object.fromEntries(lista.split(" ").map((d) => [d, L]));

export const DDI_IDIOMA: Readonly<Record<string, LinguaDdi>> = {
  // português: Brasil, Cabo Verde, São Tomé, Angola, Guiné-Bissau, Moçambique, Portugal, Timor-Leste, Macau
  ...P("55 238 239 244 245 258 351 670 853", "PT"),
  // espanhol: Espanha, América Latina, Guiné Equatorial, Andorra, Porto Rico, Rep. Dominicana
  ...P("34 51 52 53 54 56 57 58 240 376 502 503 504 505 506 507 591 593 595 598 1787 1809 1829 1849 1939", "ES"),
  // Bélgica e Suíça: inglês (o neutro)
  ...P("32 41", "EN"),
  // francês: França, Magrebe, África francófona, Luxemburgo, Mónaco, Haiti, territórios e Caraíbas francófonas
  ...P(
    "33 212 213 216 221 222 223 224 225 226 227 228 229 230 235 236 237 241 242 243 248 250 253 257 261 262 269 352 377 " +
      "508 509 590 594 596 678 681 687 689 1263 1367 1418 1438 1450 1506 1514 1579 1581 1819 1873",
    "FR",
  ),
  // italiano: Itália, São Marino, Vaticano
  ...P("39 378 379", "IT"),
};

/** A língua pelo indicativo, como o backend (hubIdiomaPorTelefone_): do prefixo mais longo (4) para o mais curto (2);
 *  um número português sem indicativo (9 algarismos a começar por 9 ou 2) → PT; o resto → EN. */
export function linguaPorIndicativo(tel: string): LinguaDdi {
  let t = String(tel ?? "").replace(/\D/g, "");
  if (!t) return "EN";
  if (t.startsWith("00")) t = t.slice(2);
  if (t.length === 9 && (t[0] === "9" || t[0] === "2")) return "PT";
  for (let n = 4; n >= 2; n--) {
    const L = DDI_IDIOMA[t.slice(0, n)];
    if (L) return L;
  }
  return "EN";
}
