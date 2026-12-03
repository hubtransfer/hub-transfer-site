import type { Lingua } from "./contrato";

/* Os textos da /reserva nas 5 línguas (aprovados pelo Junior a 01/12/2026). ES com «usted», IT com «lei».
   Regras: nunca números de minutos de espera; nada de dados pessoais; o botão chama-se como nas mensagens do WhatsApp. */

export interface Textos {
  aCarregar: string;
  oSeuPedido: string;
  verificar: string;
  planeada: string;
  consultora: string;
  pronto: string;
  filaTitulo: string;
  filaHora: string;
  filaSemHora: string;
  filaFechar: string;
  prioridadeBotao: string;
  prioridadeFeita: string;
  recusado: string;
  expirado: string;
  novoPedido: string;
  revelar: string;
  zonaBloqueada: string;
  oSeuValor: string;
  notaValor: string;
  presente: string;
  valorReservado: string;
  prazoAcabou: string;
  aViagem: string;
  aterraAs: string;
  recolhaAs: string;
  vooN: string;
  kmMin: string;
  umaPessoa: string;
  nPessoas: string;
  umaMalaGrande: string;
  nMalasGrandes: string;
  viaturaAConfirmar: string;
  incluido: string;
  incAcompanhamento: string;
  incEsperamos: string;
  incPlaca: string;
  incIva: string;
  pagamento: string;
  aPreparar: string;
  ensaio: string;
  ensaioNota: string;
  pagIndisponivel: string;
  /** «falta_telefone» ao Revelar: o pedido, o rótulo, o botão e o erro de formato */
  telPedido: string;
  telRotulo: string;
  telBotao: string;
  telFormato: string;
  tentarDeNovo: string;
  pagNaoAbriu: string;
  falarWhatsApp: string;
  whatsPagamento: string;
  stripe: string;
  rnavt: string;
  cancelamento: string;
  duvidas: string;
  avaliacoesGoogle: string;
  aConfirmarPagamento: string;
  pagamentoDemora: string;
  confirmada: string;
  confirmadaNota: string;
  confirmadaNotaSemNome: string;
  regresso: string;
  linkInvalido: string;
  falha: string;
}

const PT: Textos = {
  aCarregar: "A carregar…",
  oSeuPedido: "O seu pedido",
  verificar: "A verificar a sua viagem…",
  planeada: "A sua viagem está planeada.",
  consultora: "A nossa equipa está a confirmar o valor. Vamos contactá-lo pelo WhatsApp.",
  pronto: "O seu valor está pronto.",
  filaTitulo: "O seu pedido está na fila.",
  filaHora: "A equipa responde-lhe a partir das {h}h.",
  filaSemHora: "A equipa responde-lhe assim que voltar.",
  filaFechar: "Pode fechar esta página: enviamos-lhe o link por WhatsApp.",
  prioridadeBotao: "Sim, quero ser o primeiro a receber o valor",
  prioridadeFeita: "Feito. O seu pedido fica com prioridade na fila.",
  recusado: "Para este pedido a nossa equipa vai contactá-lo por WhatsApp.",
  expirado: "Este pedido já expirou. Pode fazer um novo pedido.",
  novoPedido: "Fazer um novo pedido",
  revelar: "Revelar o meu valor",
  zonaBloqueada: "Pagamento seguro. Abre depois de revelar o valor.",
  oSeuValor: "O seu valor",
  notaValor: "Valor total, por carro e não por pessoa.",
  presente: "Guia de Lisboa: 8 pratos e 21 lugares, incluído na sua reserva",
  valorReservado: "Valor reservado por",
  prazoAcabou: "O tempo para pagar terminou. A nossa equipa vai confirmar o valor de novo.",
  aViagem: "A sua viagem",
  aterraAs: "aterra às {h}",
  recolhaAs: "recolha às {h}",
  vooN: "Voo {v}",
  kmMin: "{km} km · {min} min",
  umaPessoa: "1 pessoa",
  nPessoas: "{n} pessoas",
  umaMalaGrande: "1 mala grande",
  nMalasGrandes: "{n} malas grandes",
  viaturaAConfirmar: "Viatura a confirmar",
  incluido: "Incluído no valor",
  incAcompanhamento: "Acompanhamento do voo",
  incEsperamos: "Esperamos por si, mesmo que o voo atrase",
  incPlaca: "Motorista com placa com o seu nome",
  incIva: "IVA incluído",
  pagamento: "Pagamento",
  aPreparar: "A preparar o pagamento seguro…",
  ensaio: "Pagamento em teste",
  ensaioNota: "Esta página está em ensaio: não é feito nenhum pagamento.",
  pagIndisponivel: "O pagamento não está disponível neste momento. Tente daqui a pouco.",
  telPedido: "Para lhe enviarmos a confirmação e o motorista o poder contactar, indique o seu telefone.",
  telRotulo: "Telefone (WhatsApp)",
  telBotao: "Guardar e revelar",
  telFormato: "Escreva o número com o indicativo do país.",
  tentarDeNovo: "Tentar de novo",
  pagNaoAbriu: "O pagamento não abriu? Tente de novo ou fale connosco.",
  falarWhatsApp: "Falar connosco no WhatsApp",
  whatsPagamento: "Olá! O pagamento do pedido {id} não abriu.",
  stripe: "Pagamento processado pela Stripe",
  rnavt: "Agência de viagens registada · RNAVT {n}",
  cancelamento: "Cancelamento grátis até 3 horas antes",
  duvidas: "Dúvidas? Responda no WhatsApp desta conversa",
  avaliacoesGoogle: "{e} no Google · {n} avaliações",
  aConfirmarPagamento: "A confirmar o seu pagamento…",
  pagamentoDemora: "O pagamento está a ser confirmado. Pode fechar esta página.",
  confirmada: "Reserva confirmada",
  confirmadaNota: "Obrigado, {nome}. Está tudo tratado.",
  confirmadaNotaSemNome: "Obrigado. Está tudo tratado.",
  regresso: "Reservar já o regresso",
  linkInvalido: "Este link já não é válido. Peça um novo link no WhatsApp.",
  falha: "Algo correu mal do nosso lado. Tente de novo daqui a pouco.",
};

const EN: Textos = {
  aCarregar: "Loading…",
  oSeuPedido: "Your request",
  verificar: "Checking your trip…",
  planeada: "Your trip is planned.",
  consultora: "Our team is confirming your price. We will contact you on WhatsApp.",
  pronto: "Your price is ready.",
  filaTitulo: "Your request is in the queue.",
  filaHora: "Our team will reply from {h}:00.",
  filaSemHora: "Our team will reply as soon as they're back.",
  filaFechar: "You can close this page: we'll send you the link on WhatsApp.",
  prioridadeBotao: "Yes, I want to be first to get my price",
  prioridadeFeita: "Done. Your request now has priority in the queue.",
  recusado: "For this request our team will contact you on WhatsApp.",
  expirado: "This request has expired. You can make a new request.",
  novoPedido: "Make a new request",
  revelar: "Reveal my price",
  zonaBloqueada: "Secure payment. Opens after you reveal your price.",
  oSeuValor: "Your price",
  notaValor: "Total price, per car, not per person.",
  presente: "Lisbon guide: 8 dishes and 21 places, included in your booking",
  valorReservado: "Price held for",
  prazoAcabou: "The time to pay has run out. Our team will confirm your price again.",
  aViagem: "Your trip",
  aterraAs: "lands at {h}",
  recolhaAs: "pick-up at {h}",
  vooN: "Flight {v}",
  kmMin: "{km} km · {min} min",
  umaPessoa: "1 person",
  nPessoas: "{n} people",
  umaMalaGrande: "1 large bag",
  nMalasGrandes: "{n} large bags",
  viaturaAConfirmar: "Vehicle to be confirmed",
  incluido: "Included in the price",
  incAcompanhamento: "Flight tracking",
  incEsperamos: "We wait for you, even if your flight is late",
  incPlaca: "Driver with a name sign",
  incIva: "VAT included",
  pagamento: "Payment",
  aPreparar: "Preparing secure payment…",
  ensaio: "Test payment",
  ensaioNota: "This page is in test mode: no payment is taken.",
  pagIndisponivel: "Payment is not available right now. Please try again shortly.",
  telPedido: "So we can send your confirmation and the driver can reach you, please add your phone number.",
  telRotulo: "Phone (WhatsApp)",
  telBotao: "Save and reveal",
  telFormato: "Please enter the number with the country code.",
  tentarDeNovo: "Try again",
  pagNaoAbriu: "Payment not opening? Try again or talk to us.",
  falarWhatsApp: "Talk to us on WhatsApp",
  whatsPagamento: "Hello! The payment for request {id} did not open.",
  stripe: "Payment processed by Stripe",
  rnavt: "Registered travel agency · RNAVT {n}",
  cancelamento: "Free cancellation up to 3 hours before",
  duvidas: "Questions? Reply in this WhatsApp chat",
  avaliacoesGoogle: "{e} on Google · {n} reviews",
  aConfirmarPagamento: "Confirming your payment…",
  pagamentoDemora: "Your payment is being confirmed. You can close this page.",
  confirmada: "Booking confirmed",
  confirmadaNota: "Thank you, {nome}. Everything is taken care of.",
  confirmadaNotaSemNome: "Thank you. Everything is taken care of.",
  regresso: "Book your return now",
  linkInvalido: "This link is no longer valid. Ask for a new link on WhatsApp.",
  falha: "Something went wrong on our side. Please try again shortly.",
};

const ES: Textos = {
  aCarregar: "Cargando…",
  oSeuPedido: "Su solicitud",
  verificar: "Verificando su viaje…",
  planeada: "Su viaje está planificado.",
  consultora: "Nuestro equipo está confirmando su precio. Le contactaremos por WhatsApp.",
  pronto: "Su precio está listo.",
  filaTitulo: "Su solicitud está en la cola.",
  filaHora: "Nuestro equipo le responderá a partir de las {h}:00.",
  filaSemHora: "Nuestro equipo le responderá en cuanto vuelva.",
  filaFechar: "Puede cerrar esta página: le enviaremos el enlace por WhatsApp.",
  prioridadeBotao: "Sí, quiero ser el primero en recibir el valor",
  prioridadeFeita: "Hecho. Su solicitud tiene ahora prioridad en la cola.",
  recusado: "Para esta solicitud, nuestro equipo se pondrá en contacto con usted por WhatsApp.",
  expirado: "Esta solicitud ha caducado. Puede hacer una nueva solicitud.",
  novoPedido: "Hacer una nueva solicitud",
  revelar: "Revelar mi precio",
  zonaBloqueada: "Pago seguro. Se abre después de revelar su precio.",
  oSeuValor: "Su precio",
  notaValor: "Precio total, por vehículo y no por persona.",
  presente: "Guía de Lisboa: 8 platos y 21 lugares, incluida en su reserva",
  valorReservado: "Precio reservado durante",
  prazoAcabou: "El plazo para pagar ha terminado. Nuestro equipo confirmará de nuevo su precio.",
  aViagem: "Su viaje",
  aterraAs: "aterriza a las {h}",
  recolhaAs: "recogida a las {h}",
  vooN: "Vuelo {v}",
  kmMin: "{km} km · {min} min",
  umaPessoa: "1 persona",
  nPessoas: "{n} personas",
  umaMalaGrande: "1 maleta grande",
  nMalasGrandes: "{n} maletas grandes",
  viaturaAConfirmar: "Vehículo por confirmar",
  incluido: "Incluido en el precio",
  incAcompanhamento: "Seguimiento del vuelo",
  incEsperamos: "Le esperamos, aunque su vuelo se retrase",
  incPlaca: "Conductor con cartel con su nombre",
  incIva: "IVA incluido",
  pagamento: "Pago",
  aPreparar: "Preparando el pago seguro…",
  ensaio: "Pago de prueba",
  ensaioNota: "Esta página está en modo de prueba: no se realiza ningún pago.",
  pagIndisponivel: "El pago no está disponible en este momento. Inténtelo de nuevo en unos instantes.",
  telPedido: "Para enviarle la confirmación y que el conductor pueda contactarle, indique su teléfono.",
  telRotulo: "Teléfono (WhatsApp)",
  telBotao: "Guardar y revelar",
  telFormato: "Escriba el número con el prefijo del país.",
  tentarDeNovo: "Intentar de nuevo",
  pagNaoAbriu: "¿No se abre el pago? Inténtelo de nuevo o hable con nosotros.",
  falarWhatsApp: "Hable con nosotros por WhatsApp",
  whatsPagamento: "¡Hola! El pago de la solicitud {id} no se abrió.",
  stripe: "Pago procesado por Stripe",
  rnavt: "Agencia de viajes registrada · RNAVT {n}",
  cancelamento: "Cancelación gratuita hasta 3 horas antes",
  duvidas: "¿Dudas? Responda en esta conversación de WhatsApp",
  avaliacoesGoogle: "{e} en Google · {n} opiniones",
  aConfirmarPagamento: "Confirmando su pago…",
  pagamentoDemora: "Su pago se está confirmando. Puede cerrar esta página.",
  confirmada: "Reserva confirmada",
  confirmadaNota: "Gracias, {nome}. Todo está listo.",
  confirmadaNotaSemNome: "Gracias. Todo está listo.",
  regresso: "Reservar ya la vuelta",
  linkInvalido: "Este enlace ya no es válido. Pida un nuevo enlace por WhatsApp.",
  falha: "Algo ha fallado por nuestra parte. Inténtelo de nuevo en unos instantes.",
};

const FR: Textos = {
  aCarregar: "Chargement…",
  oSeuPedido: "Votre demande",
  verificar: "Vérification de votre trajet…",
  planeada: "Votre trajet est prêt.",
  consultora: "Notre équipe confirme votre tarif. Nous vous contacterons sur WhatsApp.",
  pronto: "Votre tarif est prêt.",
  filaTitulo: "Votre demande est dans la file d'attente.",
  filaHora: "Notre équipe vous répondra à partir de {h}h.",
  filaSemHora: "Notre équipe vous répondra dès son retour.",
  filaFechar: "Vous pouvez fermer cette page : nous vous enverrons le lien sur WhatsApp.",
  prioridadeBotao: "Oui, je veux être le premier à recevoir le prix",
  prioridadeFeita: "C'est fait. Votre demande est désormais prioritaire dans la file.",
  recusado: "Pour cette demande, notre équipe vous contactera sur WhatsApp.",
  expirado: "Cette demande a expiré. Vous pouvez faire une nouvelle demande.",
  novoPedido: "Faire une nouvelle demande",
  revelar: "Révéler mon tarif",
  zonaBloqueada: "Paiement sécurisé. Il s'ouvre après avoir révélé votre tarif.",
  oSeuValor: "Votre tarif",
  notaValor: "Tarif total, par véhicule et non par personne.",
  presente: "Guide de Lisbonne : 8 plats et 21 lieux, inclus dans votre réservation",
  valorReservado: "Tarif réservé pendant",
  prazoAcabou: "Le délai de paiement est écoulé. Notre équipe va confirmer à nouveau votre tarif.",
  aViagem: "Votre trajet",
  aterraAs: "atterrit à {h}",
  recolhaAs: "prise en charge à {h}",
  vooN: "Vol {v}",
  kmMin: "{km} km · {min} min",
  umaPessoa: "1 personne",
  nPessoas: "{n} personnes",
  umaMalaGrande: "1 grande valise",
  nMalasGrandes: "{n} grandes valises",
  viaturaAConfirmar: "Véhicule à confirmer",
  incluido: "Inclus dans le tarif",
  incAcompanhamento: "Suivi du vol",
  incEsperamos: "Nous vous attendons, même si votre vol a du retard",
  incPlaca: "Chauffeur avec une pancarte à votre nom",
  incIva: "TVA incluse",
  pagamento: "Paiement",
  aPreparar: "Préparation du paiement sécurisé…",
  ensaio: "Paiement de test",
  ensaioNota: "Cette page est en mode test : aucun paiement n'est effectué.",
  pagIndisponivel: "Le paiement n'est pas disponible pour le moment. Veuillez réessayer dans quelques instants.",
  telPedido: "Pour vous envoyer la confirmation et permettre au chauffeur de vous joindre, indiquez votre téléphone.",
  telRotulo: "Téléphone (WhatsApp)",
  telBotao: "Enregistrer et révéler",
  telFormato: "Saisissez le numéro avec l'indicatif du pays.",
  tentarDeNovo: "Réessayer",
  pagNaoAbriu: "Le paiement ne s'ouvre pas ? Réessayez ou écrivez-nous.",
  falarWhatsApp: "Écrivez-nous sur WhatsApp",
  whatsPagamento: "Bonjour ! Le paiement de la demande {id} ne s'est pas ouvert.",
  stripe: "Paiement traité par Stripe",
  rnavt: "Agence de voyages enregistrée · RNAVT {n}",
  cancelamento: "Annulation gratuite jusqu'à 3 heures avant",
  duvidas: "Des questions ? Répondez dans cette conversation WhatsApp",
  avaliacoesGoogle: "{e} sur Google · {n} avis",
  aConfirmarPagamento: "Confirmation de votre paiement…",
  pagamentoDemora: "Votre paiement est en cours de confirmation. Vous pouvez fermer cette page.",
  confirmada: "Réservation confirmée",
  confirmadaNota: "Merci, {nome}. Tout est réglé.",
  confirmadaNotaSemNome: "Merci. Tout est réglé.",
  regresso: "Réserver le retour maintenant",
  linkInvalido: "Ce lien n'est plus valable. Demandez un nouveau lien sur WhatsApp.",
  falha: "Un problème est survenu de notre côté. Veuillez réessayer dans quelques instants.",
};

const IT: Textos = {
  aCarregar: "Caricamento…",
  oSeuPedido: "La sua richiesta",
  verificar: "Stiamo verificando il suo viaggio…",
  planeada: "Il suo viaggio è pronto.",
  consultora: "Il nostro team sta confermando il prezzo. La contatteremo su WhatsApp.",
  pronto: "Il suo prezzo è pronto.",
  filaTitulo: "La sua richiesta è in coda.",
  filaHora: "Il nostro team le risponderà a partire dalle {h}:00.",
  filaSemHora: "Il nostro team le risponderà appena rientra.",
  filaFechar: "Può chiudere questa pagina: le invieremo il link su WhatsApp.",
  prioridadeBotao: "Sì, voglio essere il primo a ricevere il prezzo",
  prioridadeFeita: "Fatto. La sua richiesta ora ha la priorità in coda.",
  recusado: "Per questa richiesta il nostro team la contatterà su WhatsApp.",
  expirado: "Questa richiesta è scaduta. Può fare una nuova richiesta.",
  novoPedido: "Fare una nuova richiesta",
  revelar: "Rivela il mio prezzo",
  zonaBloqueada: "Pagamento sicuro. Si apre dopo aver rivelato il prezzo.",
  oSeuValor: "Il suo prezzo",
  notaValor: "Prezzo totale, per veicolo e non per persona.",
  presente: "Guida di Lisbona: 8 piatti e 21 luoghi, inclusa nella sua prenotazione",
  valorReservado: "Prezzo riservato per",
  prazoAcabou: "Il tempo per pagare è scaduto. Il nostro team confermerà di nuovo il prezzo.",
  aViagem: "Il suo viaggio",
  aterraAs: "atterra alle {h}",
  recolhaAs: "prelievo alle {h}",
  vooN: "Volo {v}",
  kmMin: "{km} km · {min} min",
  umaPessoa: "1 persona",
  nPessoas: "{n} persone",
  umaMalaGrande: "1 valigia grande",
  nMalasGrandes: "{n} valigie grandi",
  viaturaAConfirmar: "Veicolo da confermare",
  incluido: "Incluso nel prezzo",
  incAcompanhamento: "Monitoraggio del volo",
  incEsperamos: "La aspettiamo, anche se il volo è in ritardo",
  incPlaca: "Autista con cartello con il suo nome",
  incIva: "IVA inclusa",
  pagamento: "Pagamento",
  aPreparar: "Preparazione del pagamento sicuro…",
  ensaio: "Pagamento di prova",
  ensaioNota: "Questa pagina è in modalità di prova: non viene effettuato alcun pagamento.",
  pagIndisponivel: "Il pagamento non è disponibile in questo momento. Riprovi tra poco.",
  telPedido: "Per inviarle la conferma e permettere all'autista di contattarla, indichi il suo telefono.",
  telRotulo: "Telefono (WhatsApp)",
  telBotao: "Salva e rivela",
  telFormato: "Scriva il numero con il prefisso internazionale.",
  tentarDeNovo: "Riprova",
  pagNaoAbriu: "Il pagamento non si apre? Riprovi o ci scriva.",
  falarWhatsApp: "Ci scriva su WhatsApp",
  whatsPagamento: "Buongiorno! Il pagamento della richiesta {id} non si è aperto.",
  stripe: "Pagamento gestito da Stripe",
  rnavt: "Agenzia di viaggi registrata · RNAVT {n}",
  cancelamento: "Cancellazione gratuita fino a 3 ore prima",
  duvidas: "Domande? Risponda in questa chat WhatsApp",
  avaliacoesGoogle: "{e} su Google · {n} recensioni",
  aConfirmarPagamento: "Conferma del pagamento in corso…",
  pagamentoDemora: "Il pagamento è in fase di conferma. Può chiudere questa pagina.",
  confirmada: "Prenotazione confermata",
  confirmadaNota: "Grazie, {nome}. È tutto a posto.",
  confirmadaNotaSemNome: "Grazie. È tutto a posto.",
  regresso: "Prenoti subito il ritorno",
  linkInvalido: "Questo link non è più valido. Chieda un nuovo link su WhatsApp.",
  falha: "Qualcosa è andato storto da parte nostra. Riprovi tra poco.",
};

export const TEXTOS: Record<Lingua, Textos> = { PT, EN, ES, FR, IT };
export const textos = (l: Lingua): Textos => TEXTOS[l] || EN;

/** «Voo {v}» + {v: "TP1234"} → «Voo TP1234». */
export function fmt(s: string, v: Record<string, string | number>): string {
  return s.replace(/\{(\w+)\}/g, (_, k) => (k in v ? String(v[k]) : `{${k}}`));
}

/** A língua do browser (quando o pedido não diz qual). Fora das cinco, EN. */
export function linguaDoBrowser(): Lingua {
  if (typeof navigator === "undefined") return "PT";
  for (const l of navigator.languages?.length ? navigator.languages : [navigator.language]) {
    const c = String(l || "").slice(0, 2).toUpperCase();
    if (c === "PT" || c === "EN" || c === "ES" || c === "FR" || c === "IT") return c;
  }
  return "EN";
}

export const LOCALE: Record<Lingua, string> = { PT: "pt-PT", EN: "en-GB", ES: "es-ES", FR: "fr-FR", IT: "it-IT" };
