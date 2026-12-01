import type { Lingua } from "./contrato";

/* Os textos da /reserva. PT completo; EN, ES, FR e IT entregues pelo Junior depois: enquanto uma chave faltar, sai em PT.
   Regras: nunca números de minutos de espera; nada de dados pessoais; o tom é «o senhor/a senhora» implícito (você). */

export const PT = {
  // geral
  marca: "Reserva de transfer",
  continuar: "Continuar",
  voltar: "Voltar",
  alterarQuando: "Alterar data e hora",
  alterarMoradas: "Alterar moradas",
  alterarPessoas: "Alterar pessoas e malas",
  alterarNome: "Alterar nome",
  passo: "Passo {n} de {total}",
  oSeuPedido: "O seu pedido",

  // 1. sentido
  pSentido: "Que viagem quer fazer?",
  sentido_chegada: "Chegada",
  sentido_chegada_nota: "Do aeroporto para a sua morada",
  sentido_partida: "Partida",
  sentido_partida_nota: "Da sua morada para o aeroporto",
  sentido_entre_moradas: "Entre moradas",
  sentido_entre_moradas_nota: "De uma morada para outra",
  sentido_passeio: "Passeio",
  sentido_passeio_nota: "Um dia de passeio com motorista",

  // tour
  pTour: "Que passeio quer fazer?",
  toursRegulares: "Passeios",
  toursPrivados: "Passeios privados",

  // quando
  pQuandoChegada: "Quando chega?",
  pQuandoPartida: "Quando parte o seu voo?",
  pQuandoRecolha: "Quando o vamos buscar?",
  voo: "Número do voo",
  vooOpcional: "Número do voo (opcional)",
  vooExemplo: "Ex.: TP1234",
  dataChegada: "Data de chegada",
  horaAterragem: "Hora de aterragem",
  dataVoo: "Data do voo",
  horaVoo: "Hora do voo",
  dataRecolha: "Data",
  horaRecolha: "Hora de recolha",
  recolhaProposta: "Propomos a recolha 3 horas antes do voo. Pode mudar.",
  recolhaDiaAnterior: "A recolha fica no dia anterior ao voo.",
  hora: "Hora",
  minutos: "Minutos",

  // moradas
  pMoradas: "De onde e para onde?",
  pMoradasPasseio: "Onde o vamos buscar?",
  origem: "De",
  destino: "Para",
  destinoPasseio: "Onde termina (se não for no mesmo sítio)",
  pesquisarMorada: "Escreva a morada ou o hotel…",
  aeroportoLisboa: "Aeroporto de Lisboa",
  aProcurar: "A procurar…",
  semResultados: "Não encontrámos esta morada. Tente escrever de outra forma.",
  mapaIndisponivel: "A pesquisa de moradas não está disponível agora. Tente daqui a pouco.",
  mudar: "Mudar",
  moradaNaoConfirmada: "Não conseguimos confirmar esta morada, tente outra vez.",

  // pessoas e malas
  pPessoas: "Quantas pessoas e quantas malas?",
  pessoas: "Pessoas",
  malasGrandes: "Malas grandes",
  malasGrandesNota: "de porão",
  malasCabine: "Malas de cabine",
  malasCabineNota: "de mão",
  outroNumero: "Outro número",
  viaturaMpv: "A sua viatura: MPV",
  viaturaMpvNota: "Até 4 pessoas e 4 malas grandes.",
  viaturaConfirmar: "Viatura a confirmar pela equipa",
  viaturaConfirmarNota: "Para mais de 4 pessoas ou 4 malas grandes, a equipa escolhe a viatura certa.",

  // crianças
  pCriancas: "Viajam crianças?",
  nao: "Não",
  sim: "Sim",
  quantasCriancas: "Quantas crianças?",
  idadeCrianca: "Idade da criança {n}",
  escolherIdade: "Escolha a idade",
  menosDeUmAno: "Menos de 1 ano",
  anos: "{n} anos",
  umAno: "1 ano",

  // nome
  pNome: "Em que nome fica a reserva?",
  nome: "Nome",

  // resumo
  pResumo: "Confirme a sua viagem",
  pedirValor: "Pedir o meu valor",
  aEnviar: "A enviar…",

  // percurso (resumo e valor)
  aViagem: "A sua viagem",
  aterraAs: "aterra às {h}",
  recolhaAs: "recolha às {h}",
  vooN: "Voo {v}",
  regressoOrigem: "Regresso ao ponto de partida",
  nPessoas: "{n} pessoas",
  umaPessoa: "1 pessoa",
  nMalasGrandes: "{n} malas grandes",
  umaMalaGrande: "1 mala grande",
  nMalasCabine: "{n} de cabine",
  nCriancas: "{n} crianças",
  umaCrianca: "1 criança",
  viaturaAConfirmar: "Viatura a confirmar",

  // espera
  pEspera: "Estamos a planear a sua viagem.",
  vVoo: "Voo {v}, aterra às {h}",
  vVooPartida: "Voo {v} registado",
  vMoradas: "Moradas confirmadas no mapa",
  vPercurso: "Percurso calculado: {km} km · {min} min",
  vViaturaMpv: "MPV para {p} e {m}",
  vViaturaConfirmar: "Viatura a confirmar pela equipa",
  vEquipa: "A equipa está a confirmar o valor",
  podeFechar: "Pode fechar esta página. Enviamos-lhe o valor por WhatsApp.",
  noite: "Confirmamos o valor a partir das 8h e enviamos-lhe por WhatsApp.",
  recusado: "Para este pedido a nossa equipa vai contactá-lo por WhatsApp.",
  expirado: "Este pedido já expirou. Pode fazer um novo pedido.",
  novoPedido: "Fazer um novo pedido",

  // revelação
  revelar: "Obrigado por esperar, {nome}. A sua viagem está planeada.",
  revelarSemNome: "Obrigado por esperar. A sua viagem está planeada.",
  verValor: "Ver o meu valor",

  // valor
  fraseChegada: "O seu motorista vai saber a que horas o seu avião aterra.",
  fraseOutros: "O seu motorista vai estar à sua espera à hora marcada.",
  oSeuValor: "O seu valor",
  valorReservado: "Valor reservado por",
  precoNormal: "Preço normal {v}",
  descontoPrimeira: "Desconto de primeira reserva",
  incluido: "Incluído no valor",
  incAcompanhamento: "Acompanhamento do voo",
  incEsperamos: "Esperamos por si, mesmo que o voo atrase",
  incPlaca: "Motorista com placa com o seu nome",
  incCadeira: "Cadeira de criança",
  incIva: "IVA incluído",
  pagamento: "Pagamento",
  aPreparar: "A preparar o pagamento seguro…",
  ensaio: "Pagamento em teste",
  ensaioNota: "Esta página está em ensaio: não é feito nenhum pagamento.",
  tempoAcabou: "O tempo para pagar terminou.",
  tempoAcabouNota: "Confirme de novo para garantir o seu valor.",
  confirmarDeNovo: "Confirmar de novo",
  pagIndisponivel: "O pagamento não está disponível neste momento. Tente daqui a pouco.",
  tentarDeNovo: "Tentar de novo",

  // confiança
  stripe: "Pagamento processado pela Stripe",
  rnavt: "Agência de viagens registada · RNAVT {n}",
  cancelamento: "Cancelamento grátis até 3 horas antes",
  duvidas: "Dúvidas? Responda no WhatsApp desta conversa",
  avaliacoesGoogle: "{e} no Google · {n} avaliações",

  // depois de pagar
  aConfirmarPagamento: "A confirmar o seu pagamento…",
  pagamentoDemora: "O pagamento está a ser confirmado. Pode fechar esta página.",
  confirmada: "Reserva confirmada",
  confirmadaNota: "Obrigado, {nome}. Está tudo tratado.",
  confirmadaNotaSemNome: "Obrigado. Está tudo tratado.",

  // falhas (nunca o detalhe técnico)
  aCarregar: "A carregar…",
  linkInvalido: "Este link já não é válido. Peça um novo link no WhatsApp.",
  falha: "Algo correu mal do nosso lado. Tente de novo daqui a pouco.",
  ocupado: "Estamos com muitos pedidos. A tentar de novo…",

  // erros por campo (motivos do servidor)
  e_sentido: "Escolha o tipo de viagem.",
  e_tour: "Escolha o passeio.",
  e_voo_falta: "Escreva o número do voo.",
  e_voo_formato: "O número do voo tem duas letras ou algarismos e até quatro números, como TP1234.",
  e_data_formato: "Escolha a data e a hora.",
  e_data_passado: "Esta data e hora já passaram.",
  e_data_longe: "Só aceitamos reservas até um ano.",
  e_origem: "Escolha a morada de partida na lista.",
  e_destino: "Escolha a morada de chegada na lista.",
  e_pessoas: "Escolha o número de pessoas.",
  e_malas: "Escolha o número de malas.",
  e_criancas_idade: "Escolha a idade de cada criança.",
  e_criancas_mais_que_pessoas: "Há mais crianças do que pessoas. Reveja o número de pessoas.",
  e_criancas: "Reveja as crianças.",
  e_nome: "Escreva o seu nome, como aparece no documento.",
};

export type Textos = typeof PT;
export type Chave = keyof Textos;

/** As outras línguas: chaves prontas, textos do Junior a chegar. */
const OUTRAS: Record<Exclude<Lingua, "PT">, Partial<Textos>> = { EN: {}, ES: {}, FR: {}, IT: {} };

export function textos(l: Lingua): Textos {
  return l === "PT" ? PT : { ...PT, ...OUTRAS[l] };
}

/** «Voo {v}» + {v: "TP1234"} → «Voo TP1234». */
export function fmt(s: string, v: Record<string, string | number>): string {
  return s.replace(/\{(\w+)\}/g, (_, k) => (k in v ? String(v[k]) : `{${k}}`));
}

/** A língua do browser (vai no pedido). Fora das cinco, EN. */
export function linguaDoBrowser(): Lingua {
  if (typeof navigator === "undefined") return "PT";
  for (const l of navigator.languages?.length ? navigator.languages : [navigator.language]) {
    const c = String(l || "").slice(0, 2).toUpperCase();
    if (c === "PT" || c === "EN" || c === "ES" || c === "FR" || c === "IT") return c;
  }
  return "EN";
}

export const LOCALE: Record<Lingua, string> = { PT: "pt-PT", EN: "en-GB", ES: "es-ES", FR: "fr-FR", IT: "it-IT" };
