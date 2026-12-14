// Cores de TEXTO legíveis ao sol (14/12/2026): cada cor da interface tem o seu tom de texto, mais claro,
// com o mesmo matiz (um aviso laranja continua laranja), que dá pelo menos 7:1 sobre os fundos escuros dos
// cartões (#1F1E1A, o mais claro) e sobre as pastilhas tingidas a 10 % da mesma cor.
// A cor original continua a servir para barras, contornos, pontos e fundos; só o TEXTO usa estes tons.
// Calculado em OKLCH (mesmo matiz, mais luz, o croma que couber). Verificado por tests/contraste.e2e.mjs.
// Fora, por decisão do Junior: o dourado da marca e os botões coloridos (WhatsApp, Maps, Waze, No-show).
// Os mesmos valores estão em globals.css (@theme, classes text-txt-*), para usar em classes.

export const TEXTO_LEGIVEL: Record<string, string> = {
  "#3B82F6": "#8AB6FE", // azul (recolha/partida, «no local», em voo)
  "#50A2FF": "#8AB6FE",
  "#A855F7": "#CBA2FF", // roxo (tour)
  "#C084FC": "#D1A7FF", // lilás (restaurante)
  "#EF4444": "#FE9890", // vermelho (cancelado, não compareceu)
  "#F87171": "#FE9890",
  "#FF6467": "#FE9890",
  "#22C55E": "#3BD46C", // verde (aterrou, em viagem)
  "#4CAF50": "#3BD46C",
  "#05DF72": "#3BD46C",
  "#2DD4BF": "#2DD4BF", // azul-petróleo (transfer) — já passa
  "#8B9DAF": "#A8BBCD", // ardósia (recolhas nas listas, SMS)
  "#F97316": "#FE9F6E", // laranja (a aterrar)
  "#FB923C": "#FE9F6E",
  "#C17E4A": "#EEA873", // cobre (outros tipos nas listas)
  "#7EAA6E": "#98C588", // verde-oliva (motorista no Plano do Dia)
  "#6A8D5D": "#98C588",
  "#D4A847": "#E1B555", // dourado-areia (chegada nas listas)
  "#6B7280": "#BDBDBD", // cinzento → o texto secundário
  "#9CA3AF": "#BDBDBD",
};

/** O tom de texto legível de uma cor (a própria, se já passa ou não estiver na lista). */
export function corDeTexto(hex: string): string {
  return TEXTO_LEGIVEL[hex.toUpperCase()] ?? hex;
}
