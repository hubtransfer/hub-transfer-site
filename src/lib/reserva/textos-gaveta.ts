import type { LandingLang } from "@/lib/landing-translations";

/* Os textos novos da gaveta «Reserve o seu transfer» da página inicial (aprovados pelo Junior a 01/12/2026).
   ES com «usted», IT com «lei». Os rótulos que já existiam (ORIGEM, DESTINO, DATA…) continuam no page.tsx. */

export interface TextosGaveta {
  nome: string;
  nomeEx: string;
  voo: string;
  vooEx: string;
  vooPartida: string;
  vooOpcional: string;
  vooAjuda: string;
  horaAterragem: string;
  horaRecolha: string;
  quantosPax: string;
  quantasMalas: string;
  botao: string;
  aEnviar: string;
  semCompromisso: string;
  eVazio: string;
  eMorada: string;
  eGoogle: string;
  eVoo: string;
  eDataPassado: string;
  eDataLonge: string;
  eTelefone: string;
  eNome: string;
  eGeral: string;
}

export const TEXTOS_GAVETA: Record<LandingLang, TextosGaveta> = {
  PT: {
    nome: "NOME",
    nomeEx: "Nome e apelido",
    voo: "N.º DO VOO",
    vooEx: "Ex.: TP1234",
    vooPartida: "Voo de partida (opcional)",
    vooOpcional: "N.º do voo (opcional)",
    vooAjuda: "Se vem do aeroporto, indique o número do voo",
    horaAterragem: "HORA DE ATERRAGEM",
    horaRecolha: "HORA DE RECOLHA",
    quantosPax: "Quantos passageiros?",
    quantasMalas: "Quantas malas grandes?",
    botao: "Pedir o meu valor",
    aEnviar: "A enviar…",
    semCompromisso: "Sem compromisso: só paga se quiser reservar.",
    eVazio: "Preencha este campo.",
    eMorada: "Escolha a morada na lista.",
    eGoogle: "Não conseguimos confirmar esta morada, tente outra vez.",
    eVoo: "Escreva o voo assim: TP1234.",
    eDataPassado: "Esta data e hora já passaram.",
    eDataLonge: "Só aceitamos reservas até um ano.",
    eTelefone: "Escreva o número com o indicativo do país.",
    eNome: "Escreva o seu nome.",
    eGeral: "Não foi possível enviar o pedido. Tente de novo daqui a pouco.",
  },
  EN: {
    nome: "NAME",
    nomeEx: "First and last name",
    voo: "FLIGHT NUMBER",
    vooEx: "e.g. TP1234",
    vooPartida: "Departure flight (optional)",
    vooOpcional: "Flight number (optional)",
    vooAjuda: "If you are coming from the airport, enter your flight number",
    horaAterragem: "LANDING TIME",
    horaRecolha: "PICK-UP TIME",
    quantosPax: "How many passengers?",
    quantasMalas: "How many large bags?",
    botao: "Get my price",
    aEnviar: "Sending…",
    semCompromisso: "No commitment: you only pay if you book.",
    eVazio: "Please fill in this field.",
    eMorada: "Choose the address from the list.",
    eGoogle: "We couldn't confirm this address, please try again.",
    eVoo: "Enter the flight like this: TP1234.",
    eDataPassado: "This date and time have already passed.",
    eDataLonge: "We only accept bookings up to one year ahead.",
    eTelefone: "Enter the number with the country code.",
    eNome: "Enter your name.",
    eGeral: "We couldn't send your request. Please try again shortly.",
  },
  ES: {
    nome: "NOMBRE",
    nomeEx: "Nombre y apellido",
    voo: "N.º DE VUELO",
    vooEx: "Ej.: TP1234",
    vooPartida: "Vuelo de salida (opcional)",
    vooOpcional: "N.º de vuelo (opcional)",
    vooAjuda: "Si viene del aeropuerto, indique el número de vuelo",
    horaAterragem: "HORA DE ATERRIZAJE",
    horaRecolha: "HORA DE RECOGIDA",
    quantosPax: "¿Cuántos pasajeros?",
    quantasMalas: "¿Cuántas maletas grandes?",
    botao: "Solicitar mi precio",
    aEnviar: "Enviando…",
    semCompromisso: "Sin compromiso: solo paga si reserva.",
    eVazio: "Rellene este campo.",
    eMorada: "Elija la dirección de la lista.",
    eGoogle: "No hemos podido confirmar esta dirección, inténtelo de nuevo.",
    eVoo: "Escriba el vuelo así: TP1234.",
    eDataPassado: "Esta fecha y hora ya han pasado.",
    eDataLonge: "Solo aceptamos reservas hasta un año.",
    eTelefone: "Escriba el número con el prefijo del país.",
    eNome: "Escriba su nombre.",
    eGeral: "No hemos podido enviar su solicitud. Inténtelo de nuevo en unos instantes.",
  },
  FR: {
    nome: "NOM",
    nomeEx: "Prénom et nom",
    voo: "N° DE VOL",
    vooEx: "Ex. : TP1234",
    vooPartida: "Vol de départ (facultatif)",
    vooOpcional: "N° de vol (facultatif)",
    vooAjuda: "Si vous arrivez de l'aéroport, indiquez le numéro de vol",
    horaAterragem: "HEURE D'ATTERRISSAGE",
    horaRecolha: "HEURE DE PRISE EN CHARGE",
    quantosPax: "Combien de passagers ?",
    quantasMalas: "Combien de grandes valises ?",
    botao: "Obtenir mon tarif",
    aEnviar: "Envoi…",
    semCompromisso: "Sans engagement : vous ne payez que si vous réservez.",
    eVazio: "Veuillez remplir ce champ.",
    eMorada: "Choisissez l'adresse dans la liste.",
    eGoogle: "Nous n'avons pas pu confirmer cette adresse, veuillez réessayer.",
    eVoo: "Saisissez le vol ainsi : TP1234.",
    eDataPassado: "Cette date et cette heure sont déjà passées.",
    eDataLonge: "Nous acceptons les réservations jusqu'à un an.",
    eTelefone: "Saisissez le numéro avec l'indicatif du pays.",
    eNome: "Saisissez votre nom.",
    eGeral: "Nous n'avons pas pu envoyer votre demande. Veuillez réessayer dans quelques instants.",
  },
  IT: {
    nome: "NOME",
    nomeEx: "Nome e cognome",
    voo: "N. DEL VOLO",
    vooEx: "Es.: TP1234",
    vooPartida: "Volo di partenza (facoltativo)",
    vooOpcional: "N. del volo (facoltativo)",
    vooAjuda: "Se arriva dall'aeroporto, indichi il numero del volo",
    horaAterragem: "ORARIO DI ATTERRAGGIO",
    horaRecolha: "ORARIO DI PRELIEVO",
    quantosPax: "Quanti passeggeri?",
    quantasMalas: "Quante valigie grandi?",
    botao: "Richiedi il mio prezzo",
    aEnviar: "Invio…",
    semCompromisso: "Senza impegno: paga solo se prenota.",
    eVazio: "Compili questo campo.",
    eMorada: "Scelga l'indirizzo dall'elenco.",
    eGoogle: "Non siamo riusciti a confermare questo indirizzo, riprovi.",
    eVoo: "Scriva il volo così: TP1234.",
    eDataPassado: "Questa data e ora sono già passate.",
    eDataLonge: "Accettiamo prenotazioni fino a un anno.",
    eTelefone: "Scriva il numero con il prefisso internazionale.",
    eNome: "Scriva il suo nome.",
    eGeral: "Non siamo riusciti a inviare la sua richiesta. Riprovi tra poco.",
  },
};
