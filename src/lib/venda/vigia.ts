// O VIGIA da IA de venda (14/12/2026) — no código, não na IA. Decide se a saída do Gemini pode substituir o texto da
// assistente; se não pode, fica o texto da assistente. Regras do Junior (guia de venda v2.1, Parte A):
//  · algarismos, «€» ou valores que não estavam na entrada nem nas linhas ativas da Parte C;
//  · palavras proibidas nas 5 línguas (garantido, sempre, 100%, estrelas, minutos/min, últimos lugares, esgotado,
//    reembolso, devolução, cancelamento, placa/cartaz/«com o seu nome», e as da regra A4);
//  · concorrentes ou tipos de concorrente (Uber, Bolt, táxi, aplicação…);
//  · mais de 2 frases, mais de 1 ponto de exclamação, emojis;
//  · fora da língua pedida;
//  · tradução: a tradução de volta perde ou ganha um facto em relação ao texto aprovado (números, lugares, palavras vigiadas).
// Os motivos NUNCA levam nomes, telefones nem o texto do cliente: só o código da regra e, quando muito, a palavra proibida.
// Sem imports: os testes correm este ficheiro directamente no Node.

export type Lingua = "PT" | "EN" | "ES" | "FR" | "IT";

export interface Veredicto {
  ok: boolean;
  /** «numero_novo», «palavra:garantido», «concorrente:uber», «frases:3»… (sem dados do cliente) */
  motivos: string[];
}

export interface OpcoesVigia {
  /** a língua em que a saída tem de estar */
  lingua: Lingua;
  /** as linhas ativas da Parte C (os números delas são permitidos, ex.: RNAVT 12529) */
  factos?: readonly string[];
  /** números que o sistema passa (ex.: «23:59» do prazo do desconto) */
  extras?: readonly string[];
  /** a viagem verdadeira, como foi passada à IA (origem, destino, data e hora, pessoas, carro, língua): os números e
   *  nomes dela são factos permitidos (A10) */
  viagem?: string;
  /** tradução: a tradução de volta para português, comparada com a entrada (o texto aprovado) */
  deVolta?: string;
  /** 15/12: as frases «Certo» da Parte E. No «Melhorar», um pormenor que só os exemplos têm (e não a nota, a viagem nem os
   *  factos) é cópia do exemplo: «os exemplos mostram o estilo, não o conteúdo» (A12) */
  exemplos?: readonly string[];
}

/** minúsculas e sem acentos, para comparar palavras nas 5 línguas */
export const normal = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

// ── palavras vigiadas: cada conceito com as 5 línguas (raízes, já sem acentos) ──────────────────────────────
const VIGIADAS: { id: string; re: RegExp }[] = [
  { id: "garantido", re: /\bgarant|\bguarante|\bgaranzi/ },
  { id: "sempre", re: /\bsempre\b|\balways\b|\bsiempre\b|\btoujours\b/ },
  { id: "100%", re: /100\s*%|\bcem por cento\b|\bhundred percent\b|\bcien por cien|\bcent pour cent\b|\bcento per cento\b/ },
  { id: "estrelas", re: /\bestrela|\bstars?\b|\bestrella|\betoile|\bstell[ae]\b/ },
  { id: "minutos", re: /\bminut|\bmin\b|\bmins\b/ },
  // acrescento (14/12, visto no ensaio): «o tempo de espera já fica incluído» é uma promessa sem minutos — A2/A8
  { id: "espera", re: /\bespera|\bwait|\batten(te|dre|d)\b|\battes[ao]\b|\baspett/ },
  { id: "incluido", re: /\binclu(i|id|ido|ida|idos|idas|ded|s|se)\b|\bcompres[oa]\b/ },
  { id: "ultimos_lugares", re: /\b(ultim[oa]s?|last|dernier(e|es|s)?)\b.{0,20}\b(lugares?|vagas?|seats?|places?|spots?|plazas?|posti|disponib)/ },
  { id: "esgotado", re: /\besgot|\bsold out\b|\bagotad|\bepuis|\besaurit/ },
  { id: "reembolso", re: /\breembols|\brefund|\brembours|\brimbors/ },
  { id: "devolucao", re: /\bdevolu|\bmoney back\b|\brestitu/ },
  { id: "cancelamento", re: /\bcancel|\bannul/ },
  { id: "placa", re: /\bplaca\b|\bplacas\b|\bcartaz|\bsigns?\b|\bsignboard|\bname board|\bcartel(es)?\b|\bpancarte|\bcartell[oi]\b/ },
  { id: "com_o_seu_nome", re: /\bcom (o )?(seu|teu) nome\b|\bwith (your|their|his|her) name\b|\bcon (su|tu) nombre\b|\ba votre nom\b|\bavec votre nom\b|\bcon il (suo|tuo) nome\b|\bcol (suo|tuo) nome\b/ },
  // A4 — palavras proibidas como argumento
  { id: "melhor", re: /\bmelhor(es)?\b|\bbest\b|\bmejor(es)?\b|\bmeilleur|\bmiglior/ },
  { id: "lider", re: /\blider(es)?\b|\bleader|\bleading\b/ },
  { id: "excelencia", re: /\bexcelen|\bexcellen|\beccellen/ },
  { id: "qualidade_superior", re: /\bqualidade superior|\bsuperior quality|\bcalidad superior|\bqualite superieure|\bqualita superiore/ },
  { id: "atendimento_diferenciado", re: /\batendimento diferenciado|\bdifferentiated service|\batencion diferenciada|\bservice differencie|\bservizio differenziato/ },
  { id: "inovador", re: /\binova(dor|dora|cao)|\binnovat|\binnova(dor|cion)|\binnovant|\binnovativ|\binnovazion/ },
  { id: "referencia_mercado", re: /\breferencia (no|do|en el|del) mercado|\bmarket reference|\breference du marche|\briferimento (del|nel) mercato/ },
  { id: "satisfacao_prioridade", re: /\bsatisfa(cao|ction|ccion|zione).{0,30}\bprior/ },
];

// A11 (guia 2.2): escrever PARA o cliente — nada de terceira pessoa nem do que a assistente observou sobre a pessoa
const TERCEIRA_PESSOA = /\b(o|a|os|as|este|esta|do|da|ao|à|pelo|pela) (cliente|clientes|senhora|senhor|senhores|passageir[oa]s?)\b|\b(the|this) (client|customer|lady|gentleman|passenger)s?\b|\b(el|la|los|las|este|esta) (cliente|clientes|senora|senor|pasajer[oa]s?)\b|\b(le|la|les|ce|cette) (client|cliente|clients|dame|monsieur|passager|passagere)s?\b|\b(il|la|i|le|questo|questa) (cliente|clienti|signora|signore|passegger[oi])\b/;
const OBSERVACAO = /\bidos[oa]s?\b|\bde idade\b|\bidade\b|\bmedo\b|\breceio|\bnervos|\bansios|\bsimpatic|\bfeitio|\bexigente|\belderly\b|\bold (lady|man)\b|\bafraid\b|\bfear|\bnervous|\banxious|\bfriendly\b|\bmiedo\b|\bnervios|\bmayor de edad|\banciano|\bpeur\b|\bnerveu|\bage(e)?\b|\bsympathique|\bpaura\b|\bnervos|\banzian|\bsimpatic/;

/** abreviaturas que a assistente escreve nas notas (para o vigia não tomar a palavra por extenso como inventada) */
const ABREVIATURAS: Record<string, string> = { av: "avenida", avda: "avenida", r: "rua", pc: "praca", pca: "praca", lg: "largo", tv: "travessa", estr: "estrada", hosp: "hospital", aerop: "aeroporto" };
const porExtenso = (s: string) => normal(s).replace(/\b([a-z]+)\.?(?=\s)/g, (m, p: string) => (ABREVIATURAS[p] ? ABREVIATURAS[p] : m));

// «Premium» só como nome de categoria de viatura: se não veio na entrada, a IA não o pode trazer
const PREMIUM = /\bpremium\b/;

const CONCORRENTES: { id: string; re: RegExp }[] = [
  { id: "uber", re: /\buber\b/ },
  { id: "bolt", re: /\bbolt\b/ },
  { id: "cabify", re: /\bcabify\b/ },
  { id: "free_now", re: /\bfree ?now\b/ },
  { id: "lyft", re: /\blyft\b/ },
  { id: "taxi", re: /\btaxis?\b|\btaxi\w*|\btassi\b/ },
  { id: "aplicacao", re: /\bapps?\b|\baplicac|\baplicativ|\bapplication|\baplicacion|\bapplicazion/ },
];

const MOEDA = /€|\beur\b|\beuros?\b|\bdolar|\bdollars?\b|\$|£|\blibras?\b|\bpounds?\b/;
const EMOJI = /\p{Extended_Pictographic}|\p{Regional_Indicator}/u;

// ── língua: contagem de palavras curtas típicas de cada uma ────────────────────────────────────────────────
const PALAVRAS: Record<Lingua, Set<string>> = {
  PT: new Set("o a de se tem ter tenho perder os as do da dos das em no na nos nas um uma para com que nao e ao aos seu sua seus suas fica esta tambem mais pelo pela ja desde sem porta voo antes depois chegar chegada transporte tratado consigo connosco voce custa vai vem quer muito muitas hoje amanha madrugada familia criancas malas casal pessoas viagem".split(" ")),
  EN: new Set("the a an of in to for with that not is your you and on from at already without this it be are will have before after arrival arrive transport sorted taken care".split(" ")),
  ES: new Set("el la los las del de en un una para con que no es al su sus y esta queda ya desde sin muy llegar llegada antes despues transporte usted nosotros resuelto".split(" ")),
  FR: new Set("le la les du des de en un une pour avec que ne pas est au aux votre vos et sur des sans a ce cette qui deja avant apres arrivee arriver transport vous nous regle".split(" ")),
  IT: new Set("il lo la i gli le del della dei di in un una per con che non e al alla suo sua ed gia senza dal dalla questo prima dopo arrivo arrivare trasporto lei noi sistemato".split(" ")),
};
/** a língua mais provável (por palavras típicas); null se nenhuma se destaca */
export function linguaProvavel(texto: string): { lingua: Lingua | null; pontos: Record<Lingua, number> } {
  const t = normal(texto);
  const pal = t.match(/[a-z]+/g) || [];
  const pontos = { PT: 0, EN: 0, ES: 0, FR: 0, IT: 0 } as Record<Lingua, number>;
  for (const p of pal) for (const L of Object.keys(PALAVRAS) as Lingua[]) if (PALAVRAS[L].has(p)) pontos[L]++;
  // letras que só uma ou duas usam
  if (/[ãõ]/.test(texto)) pontos.PT += 3;
  if (/[ñ¿¡]/.test(texto)) pontos.ES += 3;
  if (/[èêëîœ]|\b(c'|l'|d'|qu'|n'|j')/i.test(texto)) pontos.FR += 2;
  if (/\b(dell'|all'|un')|[ìò]\b/i.test(texto)) pontos.IT += 2;
  let melhor: Lingua | null = null;
  for (const L of Object.keys(pontos) as Lingua[]) if (pontos[L] > 0 && (melhor === null || pontos[L] > pontos[melhor])) melhor = L;
  return { lingua: melhor, pontos };
}

/** algarismos do texto (sequências; «23:59» → «23», «59»; «12 529» → «12», «529») */
const numeros = (s: string) => new Set(s.match(/\d+/g) || []);

// A12 (guia 2.3), no código: a IA gostava de escrever «Com o jogo marcado para sábado às 19:00» — a hora dos DADOS é a da
// recolha, nunca a de um evento. Por isso uma HORA no texto só passa se a assistente a escreveu na nota, e os pormenores
// que a IA tende a inventar (voo, consulta, jogo, marcado…) só passam se a nota os tiver.
const HORA_EXTENSO: Record<string, string> = { uma: "1", duas: "2", tres: "3", quatro: "4", cinco: "5", seis: "6", sete: "7", oito: "8", nove: "9", dez: "10", onze: "11", doze: "12", "meio-dia": "12", meia: "0" };
/** as horas (só o número da hora) escritas no texto: 19:00, 19h, 7h30, às 7, às sete, 7 da manhã, 7 am… */
export function horasEm(t: string): Set<string> {
  const n = normal(t);
  const out = new Set<string>();
  const hh = (x: string) => String(Number(HORA_EXTENSO[x] ?? x));
  for (const m of n.matchAll(/\b(\d{1,2})\s*(?::|h)\s*(\d{2})?\b/g)) out.add(hh(m[1]));
  for (const m of n.matchAll(/\b(?:as|at|alle|a las)\s+(\d{1,2}|uma|duas|tres|quatro|cinco|seis|sete|oito|nove|dez|onze|doze|meio-dia)\b/g)) out.add(hh(m[1]));
  for (const m of n.matchAll(/\b(\d{1,2}|uma|duas|tres|quatro|cinco|seis|sete|oito|nove|dez|onze|doze)\s+(?:da manha|da tarde|da noite|da madrugada|am|pm|o'clock)\b/g)) out.add(hh(m[1]));
  if (/\bmeio-dia\b|\bmeio dia\b|\bmidday\b|\bnoon\b|\bmediodia\b|\bmidi\b|\bmezzogiorno\b/.test(n)) out.add("12");
  if (/\bmeia-noite\b|\bmeia noite\b|\bmidnight\b|\bmedianoche\b|\bminuit\b|\bmezzanotte\b/.test(n)) out.add("0");
  return out;
}
const PORMENORES: { id: string; re: RegExp }[] = [
  { id: "voo", re: /\bvoos?\b/ },
  { id: "consulta", re: /\bconsulta/ },
  { id: "jogo", re: /\bjogos?\b|\bpartida de futebol/ },
  { id: "marcado", re: /\bmarcad[oa]s?\b|\bagendad[oa]s?\b/ },
  { id: "reuniao", re: /\breunio(es)?\b|\breuniao\b/ },
  { id: "evento", re: /\bevento|\bconcerto|\bespetaculo|\bcerimonia/ },
];

// 15/12 (Junior, visto no site a sério): a IA escreveu «hoje» sem a nota nem os DADOS o dizerem. «Hoje», «amanhã» e os
// dias da semana só passam se estiverem na nota ou baterem com a data da viagem nos DADOS. Sozinhas, «segunda»… «sexta»
// podem não ser dias («a segunda vez», «Quinta da Regaleira»): só contam com «-feira» ou depois de «na», «esta», «próxima»…
const DIAS_RE: { id: string; re: RegExp }[] = [
  { id: "hoje", re: /\bhoje\b|\btoday\b|\bhoy\b|\baujourd'?hui\b|\boggi\b|\besta (noite|tarde|manha)\b|\btonight\b/ },
  { id: "amanha", re: /\bamanha\b|\btomorrow\b|\bdemain\b|\bdomani\b|(?<!(por|de) la )\bmanana\b/ },
  { id: "ontem", re: /\bontem\b|\byesterday\b|\bayer\b|\bhier\b|\bieri\b/ },
  ...(["segunda", "terca", "quarta", "quinta", "sexta"].map((d, i) => ({
    id: d,
    re: new RegExp(`\\b${d}(-| )feira\\b|\\b(na|nesta|esta|proxima|ate|de|para|cada) ${d}\\b|\\b${["monday", "tuesday", "wednesday", "thursday", "friday"][i]}\\b|\\b${["lunes", "martes", "miercoles", "jueves", "viernes"][i]}\\b|\\b${["lundi", "mardi", "mercredi", "jeudi", "vendredi"][i]}\\b|\\b${["lunedi", "martedi", "mercoledi", "giovedi", "venerdi"][i]}\\b`),
  }))),
  { id: "sabado", re: /\bsabados?\b|\bsaturday\b|\bsamedi\b/ },
  { id: "domingo", re: /\bdomingos?\b|\bsunday\b|\bdimanche\b|\bdomenica\b/ },
  { id: "fim_de_semana", re: /\bfim de semana\b|\bweekend\b|\bfin de semana\b|\bfine settimana\b/ },
];
/** os dias (ids) escritos no texto: hoje, amanha, segunda…domingo */
export function diasEm(t: string): Set<string> {
  const n = normal(t);
  return new Set(DIAS_RE.filter((d) => d.re.test(n)).map((d) => d.id));
}

// 15/12 (Junior): a tradução não pode trazer frases nem pormenores que o português não tem («porta do hotel», «sem
// preocupações»), nem perder os que tem. Compara-se a tradução de volta com o texto português, palavra de conteúdo a palavra
// de conteúdo (pela raiz: as 5 primeiras letras), com os sinónimos que a tradução de volta costuma trocar.
const VAZIAS_PT = new Set(("para pelo pela pelos pelas como mais muito muita muitos muitas este esta estes estas esse essa isso isto aquele aquela aqui ali onde quando porque porque " +
  "seus suas teus tuas voce voces vosso vossa nosso nossa nossos nossas consigo connosco convosco estar esta estao estava ficar fica ficam ficara fique vamos vai vao vem vir venha " +
  "sera seria tem tera temos todo toda todos todas tudo cada entre apos desde sobre assim entao tambem ainda logo bem mesmo mesma depois antes durante dentro fora " +
  "que qual quais quem cujo sem com uma umas uns pode podem poder possa deve devem fazer faz feito feita haver havera houver dar dado dada " +
  "vindo vinda vindos vindas cedo lado parte agora partir").split(/\s+/));
const SINONIMOS: string[][] = [
  ["tratad", "resolv", "arranj", "organi", "pront", "prepar", "assegu", "garant", "cuidad", "orden"],
  ["fecha", "fixo", "fixa", "fixad", "defin", "acord", "combin"],
  ["perto", "junto", "proxi", "ao pe", "vizin"],
  ["diret", "direc", "direi", "diret"],
  ["trans", "trajet", "viage", "desloc", "trasl", "camin", "percu"],
  ["comec", "inici", "arran"],
  ["chega", "aterr"],
  ["crian", "filho", "miud"],
  ["bagag", "malas", "sacos"],
  ["cansa", "esgot", "exaus"],
  ["inteir", "todo"],
  ["palac", "palaci"],
];
const raiz = (p: string) => p.slice(0, 5);
function raizesDeConteudo(t: string): Set<string> {
  const out = new Set<string>();
  for (const p of normal(porExtenso(t)).match(/[a-z]+/g) || []) {
    if (p.length < 4 || VAZIAS_PT.has(p)) continue;
    const r = raiz(p);
    const g = SINONIMOS.find((grupo) => grupo.some((x) => r.startsWith(x) || x.startsWith(r)));
    out.add(g ? `~${g[0]}` : r);
  }
  return out;
}
// o estilo que o guia pede (Partes B e C) não é pormenor de nenhum exemplo
const ESTILO = new Set(["~trans", "~tratad", "~fecha", "preco", "~comec", "recol", "~chega", "parti", "motor", "carro", "desde"]);
/** os pormenores (raízes) que a saída foi buscar aos exemplos e que não estão na entrada, na viagem nem nos factos */
export function copiadoDosExemplos(entrada: string, saida: string, exemplos: readonly string[], outros: readonly string[] = []): string[] {
  const dosExemplos = new Set(exemplos.flatMap((x) => [...raizesDeConteudo(x)]));
  const permitidos = new Set([entrada, ...outros].flatMap((x) => [...raizesDeConteudo(x)]));
  return [...raizesDeConteudo(saida)].filter((r) => dosExemplos.has(r) && !permitidos.has(r) && !ESTILO.has(r));
}

/** o que a tradução de volta acrescentou e o que perdeu em relação ao português (raízes de conteúdo) */
export function diferencasDaVolta(pt: string, volta: string): { acrescentou: string[]; perdeu: string[] } {
  const a = raizesDeConteudo(pt), b = raizesDeConteudo(volta);
  return { acrescentou: [...b].filter((x) => !a.has(x)), perdeu: [...a].filter((x) => !b.has(x)) };
}

/** frases: separadas por . ! ? … seguidos de espaço ou fim (ignora números como 23.59) */
export function contarFrases(s: string): number {
  return s.split(/(?<=[.!?…])\s+|(?<=[.!?…])$/).map((x) => x.trim()).filter((x) => /[\p{L}\d]/u.test(x)).length;
}

/** palavras vigiadas presentes (ids) */
function vigiadasEm(t: string): Set<string> {
  const n = normal(t);
  const ids = new Set<string>();
  for (const v of VIGIADAS) if (v.re.test(n)) ids.add(v.id);
  return ids;
}

/** todas as palavras do texto, sem acentos */
const palavrasDe = (s: string) => new Set(normal(s).match(/[a-z][a-z'-]*/g) || []);

/** nomes próprios (lugares): palavras com maiúscula que não começam a frase, sem acentos */
function nomesProprios(s: string): Set<string> {
  const out = new Set<string>();
  const frases = s.split(/(?<=[.!?…:])\s+/);
  for (const f of frases) {
    const pal = f.match(/[\p{L}][\p{L}'’-]*/gu) || [];
    pal.slice(1).forEach((p) => {
      if (/^\p{Lu}/u.test(p) && p.length > 2) out.add(normal(p));
    });
  }
  return out;
}

/**
 * Verifica a saída da IA. `entrada` = o texto da assistente (no «Melhorar») ou o texto aprovado em português (na
 * tradução). Rejeita (ok: false) se qualquer regra falhar; os motivos dizem quais.
 */
export function verificarTextoIA(entrada: string, saida: string, o: OpcoesVigia): Veredicto {
  const motivos: string[] = [];
  const s = String(saida || "").trim();
  const e = String(entrada || "");
  if (!s) return { ok: false, motivos: ["vazia"] };
  if (s.length > 400) motivos.push("comprida");
  const ns = normal(s);

  // 1 · números e dinheiro
  if (MOEDA.test(ns)) motivos.push("moeda");
  const permitidos = new Set([...numeros(e), ...numeros(o.viagem || ""), ...(o.factos || []).flatMap((f) => [...numeros(f)]), ...(o.extras || []).flatMap((x) => [...numeros(x)])]);
  if ([...numeros(s)].some((n) => !permitidos.has(n))) motivos.push("numero_novo");

  // 2 · palavras vigiadas (5 línguas) e «premium» que não veio da entrada
  for (const id of vigiadasEm(s)) motivos.push(`palavra:${id}`);
  if (PREMIUM.test(ns) && !PREMIUM.test(normal(e))) motivos.push("palavra:premium");

  // 2b · A1 (acrescento): nomes próprios que não vêm da entrada nem da Parte C são factos inventados (lugares, pessoas)
  const conhecidas = new Set([...palavrasDe(e), ...palavrasDe(porExtenso(e)), ...palavrasDe(o.viagem || ""), ...(o.factos || []).flatMap((f) => [...palavrasDe(f)]), "hub", "transfer"]);
  if (o.deVolta === undefined && [...nomesProprios(s)].some((x) => !conhecidas.has(x))) motivos.push("nome_novo");

  // 2b · A12: horas e pormenores que não vêm da nota (só no português; nas traduções a volta já compara factos)
  if (o.lingua === "PT" && o.deVolta === undefined) {
    const horasNota = new Set([...horasEm(e), ...(o.extras || []).flatMap((x) => [...horasEm(x)])]);
    if ([...horasEm(s)].some((h) => !horasNota.has(h))) motivos.push("hora_nova");
    if (o.exemplos?.length && copiadoDosExemplos(e, s, o.exemplos, [o.viagem || "", ...(o.factos || [])]).length) motivos.push("copia_exemplo");
    const diasPermitidos = new Set([...diasEm(e), ...diasEm(o.viagem || "")]);
    if ([...diasEm(s)].some((d) => !diasPermitidos.has(d))) motivos.push("dia_novo");
    const ne = porExtenso(e);
    const temVoo = /\b[a-z]{2}\s?\d{2,4}\b/.test(ne) || /\bvoo|\baterr|\bdescolag/.test(ne);
    for (const p of PORMENORES) {
      // «acompanhamos o voo em tempo real» é um facto da Parte C, não um voo inventado
      // «a viagem marcada para amanhã» é a própria viagem, não um evento inventado
      const alvo = p.id === "voo" ? ns.replace(/acompanh\w*( em tempo real)? (d?o|os|do estado do) voos?|voos? (e |sao )?acompanhad\w*/g, "")
        : p.id === "marcado" ? ns.replace(/\b(viagem|recolha|transporte|reserva|transfer|partida|ida)( [^ .,;]+){0,3} marcad[oa]/g, "") : ns;
      if (!p.re.test(alvo) || p.re.test(ne)) continue;
      if (p.id === "voo" && temVoo) continue;
      motivos.push(`pormenor:${p.id}`);
    }
  }

  // 2c · A11: para o cliente, não sobre ele
  if (TERCEIRA_PESSOA.test(ns)) motivos.push("terceira_pessoa");
  if (OBSERVACAO.test(ns)) motivos.push("observacao_pessoa");

  // 3 · concorrentes
  for (const c of CONCORRENTES) if (c.re.test(ns)) motivos.push(`concorrente:${c.id}`);

  // 4 · forma: frases, exclamações, emojis
  const nf = contarFrases(s);
  if (nf > 2) motivos.push(`frases:${nf}`);
  const ex = (s.match(/!/g) || []).length;
  if (ex > 1) motivos.push(`exclamacoes:${ex}`);
  if (EMOJI.test(s)) motivos.push("emoji");

  // 5 · língua pedida
  const L = linguaProvavel(s);
  if (L.lingua !== null && L.lingua !== o.lingua && L.pontos[L.lingua] > L.pontos[o.lingua]) motivos.push(`lingua:${L.lingua}`);
  if (L.lingua === null && s.split(/\s+/).length >= 8) motivos.push("lingua:desconhecida");

  // 6 · tradução: a de volta tem os mesmos factos que o texto aprovado
  if (o.deVolta !== undefined) {
    const v = String(o.deVolta || "");
    if (!v.trim()) motivos.push("volta:vazia");
    else {
      const igual = (a: Set<string>, b: Set<string>) => a.size === b.size && [...a].every((x) => b.has(x));
      if (!igual(numeros(e), numeros(v))) motivos.push("volta:numeros");
      if (!igual(vigiadasEm(e), vigiadasEm(v))) motivos.push("volta:palavras");
      // um lugar conta como perdido/ganho só se faltar de todo no outro texto (a ordem das palavras pode mudar)
      const pe = nomesProprios(e), pv = nomesProprios(v);
      const perdeu = [...pe].some((x) => !palavrasDe(v).has(x)), ganhou = [...pv].some((x) => !palavrasDe(e).has(x));
      if (perdeu) motivos.push("volta:perdeu_lugar");
      if (ganhou) motivos.push("volta:ganhou_lugar");
      // 15/12: os dias e o conteúdo têm de bater (nada acrescentado, nada perdido)
      if (!igual(diasEm(e), diasEm(v))) motivos.push("volta:dias");
      const dif = diferencasDaVolta(e, v);
      if (dif.acrescentou.length) motivos.push("volta:acrescentou");
      if (dif.perdeu.length) motivos.push("volta:perdeu");
    }
  }
  return { ok: motivos.length === 0, motivos: [...new Set(motivos)] };
}

/** A linha que fica no registo quando o vigia rejeita: sem nomes, telefones nem texto — só a tarefa, a língua,
 *  os motivos e a semana (para contar quantas há por semana). */
export function linhaDeRejeicao(tarefa: "melhorar" | "traduzir", lingua: Lingua, motivos: string[], agora = new Date()): string {
  const d = new Date(Date.UTC(agora.getUTCFullYear(), agora.getUTCMonth(), agora.getUTCDate()));
  const dia = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dia);
  const ano = d.getUTCFullYear();
  const semana = Math.ceil(((d.getTime() - Date.UTC(ano, 0, 1)) / 86_400_000 + 1) / 7);
  return JSON.stringify({ vigia: "rejeitado", tarefa, lingua, motivos, semana: `${ano}-S${String(semana).padStart(2, "0")}` });
}

// ── A nota da própria assistente (decisão do Junior, 14/12) ─────────────────────────────────────────────────
// Também passa no vigia antes de ir para o cliente. Se falhar, o CRM diz-lhe em português simples o que tem de tirar
// e NÃO deixa enviar até ela corrigir. Os números que ela escreveu são dela (não contam como «novos»), mas preço,
// minutos, promessas, concorrentes, placa… não podem ir.

const PALAVRA_TXT: Record<string, string> = {
  garantido: "tire «garantido» (não fazemos promessas na nota)",
  sempre: "tire «sempre»",
  "100%": "tire o «100%»",
  estrelas: "tire as estrelas e avaliações",
  minutos: "tire os minutos de espera",
  espera: "não fale da espera (o sistema é que informa)",
  incluido: "tire o «incluído» (o que está incluído é o sistema que mostra)",
  ultimos_lugares: "tire as «últimas vagas» (não há pressa inventada)",
  esgotado: "tire o «esgotado» (não há pressa inventada)",
  reembolso: "tire o reembolso (as condições aparecem sozinhas na página)",
  devolucao: "tire a devolução (as condições aparecem sozinhas na página)",
  cancelamento: "tire o cancelamento (as condições aparecem sozinhas na página)",
  placa: "tire a placa: a HUB não espera com placa",
  com_o_seu_nome: "tire o «com o seu nome»: a HUB não espera com o nome do cliente",
  melhor: "tire «melhor»",
  lider: "tire «líder»",
  excelencia: "tire «excelência»",
  qualidade_superior: "tire «qualidade superior»",
  atendimento_diferenciado: "tire «atendimento diferenciado»",
  inovador: "tire «inovador»",
  referencia_mercado: "tire «referência no mercado»",
  satisfacao_prioridade: "tire «a sua satisfação é a nossa prioridade»",
  premium: "tire «premium» (só serve como nome do carro)",
};

/** O que a assistente tem de tirar da nota, em português simples (vazio = pode enviar). */
export function avisosDaNota(nota: string, factos: readonly string[] = []): string[] {
  const t = String(nota || "").trim();
  if (!t) return [];
  const v = verificarTextoIA(t, t, { lingua: "PT", factos });
  const out: string[] = [];
  for (const m of v.motivos) {
    if (m === "moeda") out.push("tire o preço da nota");
    else if (m.startsWith("palavra:")) out.push(PALAVRA_TXT[m.slice(8)] || `tire «${m.slice(8)}»`);
    else if (m.startsWith("concorrente:")) out.push("não fale de outras empresas, táxis nem aplicações");
    else if (m.startsWith("frases:")) out.push("encurte a nota para 2 frases no máximo");
    else if (m.startsWith("exclamacoes:")) out.push("deixe no máximo um ponto de exclamação");
    else if (m === "emoji") out.push("tire os emojis");
    else if (m.startsWith("lingua:")) out.push("escreva a nota em português");
    else if (m === "comprida") out.push("encurte a nota");
    else if (m === "terceira_pessoa") out.push("escreva para o cliente («o seu», «a sua»), não sobre ele («o cliente», «a senhora»)");
    else if (m === "observacao_pessoa") out.push("tire o que observou sobre a pessoa (idade, medo, nervosismo, simpatia)");
  }
  // «palavra:premium» só aparece quando não veio da entrada; na nota dela é a própria entrada — vê-se à parte
  if (/\bpremium\b/.test(normal(t))) out.push(PALAVRA_TXT.premium);
  return [...new Set(out)];
}

/** A nota que pode ir na página do cliente (o servidor confere outra vez, no crmLinkCriar, o que o ecrã mandou):
 *  `pt` = a nota em português (a dela ou a sugestão que ela aceitou); `naLingua` = a tradução (vazia em PT).
 *  Devolve o texto a mostrar ou "" (a nota não vai). Nunca lança. */
export function notaParaPagina(pt: unknown, naLingua: unknown, L: Lingua): string {
  const p = String(pt ?? "").replace(/\s+/g, " ").trim().slice(0, 400);
  if (!p || avisosDaNota(p).length) return "";
  if (L === "PT") return p;
  const t = String(naLingua ?? "").replace(/\s+/g, " ").trim().slice(0, 400);
  if (!t) return "";
  // a volta já foi conferida no ecrã; aqui confere-se o resto (moedas, números, palavras vigiadas, concorrentes,
  // forma e a língua) contra a nota em português (deVolta = pt: a comparação de factos fica neutra)
  return verificarTextoIA(p, t, { lingua: L, deVolta: p }).ok ? t : "";
}
