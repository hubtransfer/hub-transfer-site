// 14/12 — os textos da PÁGINA DO ORÇAMENTO (/p/XXXXXX com ORCAMENTO_PAGINA=1), nas 5 línguas.
// TEXTOS NOVOS PARA O CLIENTE: à espera da aprovação do Junior (a página só se liga depois da venda de teste de 1 €).
// Sem promessas, sem minutos de espera e sem o que está «incluído»: só a viagem, o preço e o botão de pagar.

import type { Lingua } from "@/lib/crm/linkSite";

export interface TextosOrcamento {
  titulo: string;
  dia: string;
  pessoas: (n: number) => string;
  carro: string;
  tabela: string;
  seuPreco: string;
  /** {dia} = dd/mm */
  valeAte: string;
  pagar: string;
  seguro: string;
}

export const TEXTOS_ORCAMENTO: Record<Lingua, TextosOrcamento> = {
  PT: {
    titulo: "O seu transfer",
    dia: "Dia e hora",
    pessoas: (n) => (n === 1 ? "1 pessoa" : `${n} pessoas`),
    carro: "Carro",
    tabela: "Preço da tabela",
    seuPreco: "O seu preço",
    valeAte: "Este preço vale até às 23:59 de {dia} (hora de Lisboa).",
    pagar: "Pagar {preco}",
    seguro: "Pagamento seguro pela Stripe.",
  },
  EN: {
    titulo: "Your transfer",
    dia: "Date and time",
    pessoas: (n) => (n === 1 ? "1 person" : `${n} people`),
    carro: "Car",
    tabela: "Standard price",
    seuPreco: "Your price",
    valeAte: "This price is valid until 23:59 on {dia} (Lisbon time).",
    pagar: "Pay {preco}",
    seguro: "Secure payment by Stripe.",
  },
  ES: {
    titulo: "Su traslado",
    dia: "Día y hora",
    pessoas: (n) => (n === 1 ? "1 persona" : `${n} personas`),
    carro: "Coche",
    tabela: "Precio de tarifa",
    seuPreco: "Su precio",
    valeAte: "Este precio es válido hasta las 23:59 del {dia} (hora de Lisboa).",
    pagar: "Pagar {preco}",
    seguro: "Pago seguro con Stripe.",
  },
  FR: {
    titulo: "Votre transfert",
    dia: "Date et heure",
    pessoas: (n) => (n === 1 ? "1 personne" : `${n} personnes`),
    carro: "Voiture",
    tabela: "Prix du tarif",
    seuPreco: "Votre prix",
    valeAte: "Ce prix est valable jusqu'à 23h59 le {dia} (heure de Lisbonne).",
    pagar: "Payer {preco}",
    seguro: "Paiement sécurisé par Stripe.",
  },
  IT: {
    titulo: "Il suo transfer",
    dia: "Data e ora",
    pessoas: (n) => (n === 1 ? "1 persona" : `${n} persone`),
    carro: "Auto",
    tabela: "Prezzo di listino",
    seuPreco: "Il suo prezzo",
    valeAte: "Questo prezzo è valido fino alle 23:59 del {dia} (ora di Lisbona).",
    pagar: "Paga {preco}",
    seguro: "Pagamento sicuro con Stripe.",
  },
};

/** «2026-12-15 10:30» → «15/12/2026 · 10:30» */
export function dataHoraTxt(d: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}:\d{2}))?/.exec(String(d || ""));
  return m ? `${m[3]}/${m[2]}/${m[1]}${m[4] ? ` · ${m[4]}` : ""}` : String(d || "");
}

/** o dia (dd/mm) de um instante, à hora de Lisboa */
export function diaLisboa(ms: number): string {
  const p = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Lisbon", day: "2-digit", month: "2-digit" }).formatToParts(new Date(ms));
  return `${p.find((x) => x.type === "day")?.value}/${p.find((x) => x.type === "month")?.value}`;
}
