/* O que a /reserva mostra para lá do essencial. Só o que é verdade: nada aparece com valores inventados.
   Ligar só com os dados confirmados pelo Junior. */

export type MeioPagamento = "visa" | "mastercard" | "amex" | "apple_pay" | "google_pay" | "mb_way";

export const CONFIG_RESERVA = {
  /** «Incluído no valor»: extras que só aparecem quando ligados (todos desligados a 01/12/2026). */
  incluido: {
    placaComNome: false,
    cadeiraCrianca: false, // só aparece quando há crianças
    ivaIncluido: false,
  },
  /** Nota do Google: { estrelas: 4.9, avaliacoes: 123 } quando houver os números verdadeiros. */
  notaGoogle: null as null | { estrelas: number; avaliacoes: number },
  /** Fotografia real da viatura (caminho em /public). */
  fotoViatura: null as null | { src: string; alt: string },
  /** Logótipos dos meios de pagamento mostrados. Os outros entram aqui depois de confirmados na conta Stripe:
      "amex", "apple_pay", "google_pay", "mb_way". */
  meiosPagamento: ["visa", "mastercard"] as MeioPagamento[],
};
