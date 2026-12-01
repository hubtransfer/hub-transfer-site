/* O que a /reserva mostra para lá do essencial. Tudo desligado até o Junior dar os dados (dezembro 2026).
   Só o que é verdade: nada aparece com valores inventados. */

export const CONFIG_RESERVA = {
  /** «Incluído no valor»: extras que só aparecem quando ligados. */
  incluido: {
    placaComNome: false,
    cadeiraCrianca: false,
    ivaIncluido: false,
  },
  /** Nota do Google: { estrelas: 4.9, avaliacoes: 123 } quando houver os números verdadeiros. */
  notaGoogle: null as null | { estrelas: number; avaliacoes: number },
  /** Fotografia real da viatura (caminho em /public). */
  fotoViatura: null as null | { src: string; alt: string },
  /** Meios de pagamento ligados na conta Stripe (os logótipos mostrados). A confirmar com o Junior. */
  meiosPagamento: ["Visa", "Mastercard", "Apple Pay", "Google Pay"] as string[],
};
