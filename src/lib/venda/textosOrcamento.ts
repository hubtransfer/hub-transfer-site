// Os textos DEFINITIVOS da PÁGINA DO ORÇAMENTO (/p/XXXXXX), nas 5 línguas — dados pelo Junior a 15/12/2026, usados tal como
// estão (tratamento formal: usted, vous, Lei). Não mexer sem ele. A página só se liga com ORCAMENTO_PAGINA=1 (decisão dele).
// Ordem da página: título e subtítulo → rota, dia e hora, passageiros → nota da consultora (se houver) → os 3 pontos →
// preço → o único botão → rodapé. A página não descreve a viatura. O preço riscado é o da tabela, posto pelo sistema.

import type { Lingua } from "@/lib/crm/linkSite";

export interface Ponto {
  titulo: string;
  texto: string;
}

export interface TextosOrcamento {
  titulo: string;
  subtitulo: string;
  de: string;
  para: string;
  dia: string;
  passageiros: string;
  notaTitulo: string;
  /** ponto 1 (sempre) */
  precoFechado: Ponto;
  /** ponto 2 quando a viagem COMEÇA no aeroporto (chegada) */
  voo: Ponto;
  /** ponto 2 nas outras viagens (partida, entre moradas) */
  licenciada: Ponto;
  /** ponto 3 (sempre) */
  lingua: Ponto;
  /** riscado (só com desconto) */
  tabela: string;
  /** com desconto; sem desconto usa-se precoFechado.titulo */
  precoHoje: string;
  /** só enquanto o desconto vale */
  prazo: string;
  /** {preco} */
  pagar: string;
  rodape: string;
}

export const TEXTOS_ORCAMENTO: Record<Lingua, TextosOrcamento> = {
  PT: {
    titulo: "O seu transfer, com o preço já fechado",
    subtitulo: "Falta só confirmar. Depois disso, o transporte deixa de ser assunto.",
    de: "De",
    para: "Para",
    dia: "Dia e hora",
    passageiros: "Passageiros",
    notaTitulo: "Uma nota da sua consultora",
    precoFechado: { titulo: "Preço fechado", texto: "O valor fica fechado hoje, antes da viagem." },
    voo: { titulo: "Voo acompanhado", texto: "Seguimos o seu voo em tempo real." },
    licenciada: { titulo: "Empresa licenciada", texto: "Registo RNAVT 12529, em Portugal." },
    lingua: { titulo: "Na sua língua", texto: "Qualquer alteração trata-se por WhatsApp, em português." },
    tabela: "Preço da tabela",
    precoHoje: "O seu preço hoje",
    prazo: "Condição para quem reserva hoje, válida até às 23:59 (hora de Lisboa). Depois, este link passa ao preço da tabela.",
    pagar: "Confirmar e pagar {preco}",
    rodape: "Pagamento seguro por cartão, através da Stripe. HUB Transfer · RNAVT 12529",
  },
  EN: {
    titulo: "Your transfer, with the price already set",
    subtitulo: "All that's left is to confirm. After that, transport is one thing less to think about.",
    de: "From",
    para: "To",
    dia: "Date and time",
    passageiros: "Passengers",
    notaTitulo: "A note from your consultant",
    precoFechado: { titulo: "Fixed price", texto: "The amount is set today, before you travel." },
    voo: { titulo: "Flight tracked", texto: "We follow your flight in real time." },
    licenciada: { titulo: "Licensed company", texto: "RNAVT registration 12529, in Portugal." },
    lingua: { titulo: "In your language", texto: "Any change is handled on WhatsApp, in English." },
    tabela: "Standard price",
    precoHoje: "Your price today",
    prazo: "For bookings made today, valid until 23:59 (Lisbon time). After that, this link returns to the standard price.",
    pagar: "Confirm and pay {preco}",
    rodape: "Secure card payment through Stripe. HUB Transfer · RNAVT 12529",
  },
  ES: {
    titulo: "Su traslado, con el precio ya cerrado",
    subtitulo: "Solo falta confirmar. Después, el transporte deja de ser un tema pendiente.",
    de: "Desde",
    para: "Hasta",
    dia: "Día y hora",
    passageiros: "Pasajeros",
    notaTitulo: "Una nota de su asesora",
    precoFechado: { titulo: "Precio cerrado", texto: "El importe queda cerrado hoy, antes del viaje." },
    voo: { titulo: "Vuelo seguido", texto: "Seguimos su vuelo en tiempo real." },
    licenciada: { titulo: "Empresa con licencia", texto: "Registro RNAVT 12529, en Portugal." },
    lingua: { titulo: "En su idioma", texto: "Cualquier cambio se gestiona por WhatsApp, en español." },
    tabela: "Precio de tarifa",
    precoHoje: "Su precio hoy",
    prazo: "Condición para quien reserva hoy, válida hasta las 23:59 (hora de Lisboa). Después, este enlace vuelve al precio de tarifa.",
    pagar: "Confirmar y pagar {preco}",
    rodape: "Pago seguro con tarjeta, a través de Stripe. HUB Transfer · RNAVT 12529",
  },
  FR: {
    titulo: "Votre transfert, au prix déjà fixé",
    subtitulo: "Il ne reste qu'à confirmer. Ensuite, le transport n'est plus un sujet.",
    de: "De",
    para: "À",
    dia: "Date et heure",
    passageiros: "Passagers",
    notaTitulo: "Un mot de votre conseillère",
    precoFechado: { titulo: "Prix fixé", texto: "Le montant est fixé aujourd'hui, avant le voyage." },
    voo: { titulo: "Vol suivi", texto: "Nous suivons votre vol en temps réel." },
    licenciada: { titulo: "Entreprise agréée", texto: "Enregistrement RNAVT 12529, au Portugal." },
    lingua: { titulo: "Dans votre langue", texto: "Tout changement se règle sur WhatsApp, en français." },
    tabela: "Prix du tarif",
    precoHoje: "Votre prix aujourd'hui",
    prazo: "Condition pour une réservation aujourd'hui, valable jusqu'à 23h59 (heure de Lisbonne). Ensuite, ce lien revient au prix du tarif.",
    pagar: "Confirmer et payer {preco}",
    rodape: "Paiement sécurisé par carte, via Stripe. HUB Transfer · RNAVT 12529",
  },
  IT: {
    titulo: "Il suo transfer, con il prezzo già fissato",
    subtitulo: "Manca solo la conferma. Dopo, il trasporto non è più un pensiero.",
    de: "Da",
    para: "A",
    dia: "Data e ora",
    passageiros: "Passeggeri",
    notaTitulo: "Una nota della sua consulente",
    precoFechado: { titulo: "Prezzo fissato", texto: "L'importo viene fissato oggi, prima del viaggio." },
    voo: { titulo: "Volo monitorato", texto: "Seguiamo il suo volo in tempo reale." },
    licenciada: { titulo: "Azienda autorizzata", texto: "Registrazione RNAVT 12529, in Portogallo." },
    lingua: { titulo: "Nella sua lingua", texto: "Qualsiasi modifica si gestisce su WhatsApp, in italiano." },
    tabela: "Prezzo di listino",
    precoHoje: "Il suo prezzo oggi",
    prazo: "Condizione per chi prenota oggi, valida fino alle 23:59 (ora di Lisbona). Dopo, questo link torna al prezzo di listino.",
    pagar: "Conferma e paga {preco}",
    rodape: "Pagamento sicuro con carta, tramite Stripe. HUB Transfer · RNAVT 12529",
  },
};

/** PURA: a viagem começa no aeroporto (chegada)? Pela recolha que vem assinada no bilhete. Sem ela, não (ponto 2B). */
export function comecaNoAeroporto(origem: string): boolean {
  return /\baeroporto\b|\bairport\b|\baeropuerto\b|\ba[eé]roport\b|\baeroporto\b|\bflughafen\b|\bhumberto delgado\b|\(LIS\)|^LIS\b/i.test(String(origem || ""));
}

/** O aeroporto de Lisboa na língua do cliente (decisão do Junior, 15/12). Os outros lugares ficam como vêm do Google. */
export const AEROPORTO_LISBOA: Record<Lingua, string> = {
  PT: "Aeroporto de Lisboa",
  EN: "Lisbon Airport",
  ES: "Aeropuerto de Lisboa",
  FR: "Aéroport de Lisbonne",
  IT: "Aeroporto di Lisbona",
};

/** PURA: o lugar É o aeroporto de Lisboa (começa pelo aeroporto e fala de Lisboa / Humberto Delgado / LIS).
 *  «Hotel … Lisbon Airport» ou «Rua do Aeroporto» não contam: o nome tem de começar pelo aeroporto. */
export function eAeroportoDeLisboa(lugar: string): boolean {
  const s = String(lugar || "").trim();
  if (/^(?:aeroporto\s+)?humberto\s+delgado\b/i.test(s)) return true;
  if (/^LIS\b/.test(s)) return true;
  const comeca = /^(?:aeroporto|aeropuerto|a[eé]roport|airport|flughafen|lisbon\s+airport|lisbon\s+portela\s+airport|lisbon\s+humberto\s+delgado\s+airport)\b/i.test(s);
  return comeca && /\blisboa\b|\blisbon(?:ne)?\b|\blisbona\b|\bhumberto\s+delgado\b|\(LIS\)|\bLIS\b|\bportela\b/i.test(s);
}

/** PURA: o nome do lugar a mostrar na página. */
export function lugarNaLingua(L: Lingua, lugar: string): string {
  return eAeroportoDeLisboa(lugar) ? AEROPORTO_LISBOA[L] : lugar;
}

/** PURA: os 3 pontos da página, na língua do cliente: preço fechado · voo (chegada) ou empresa licenciada · na sua língua. */
export function pontosDaPagina(L: Lingua, origem: string): Ponto[] {
  const t = TEXTOS_ORCAMENTO[L];
  return [t.precoFechado, comecaNoAeroporto(origem) ? t.voo : t.licenciada, t.lingua];
}

/** «2026-12-15 10:30» → «15/12/2026 · 10:30» */
export function dataHoraTxt(d: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}:\d{2}))?/.exec(String(d || ""));
  return m ? `${m[3]}/${m[2]}/${m[1]}${m[4] ? ` · ${m[4]}` : ""}` : String(d || "");
}
