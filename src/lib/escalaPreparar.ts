// 28/12: o que a página entrega às contas da escala (src/lib/escalaAutomatica.ts) e o que este aparelho guarda. Sem ecrã e sem rede.
import type { QuemTrabalha, ViagemEscala } from "./escalaAutomatica";
import { chaveMotorista, cleanHora, dateToISO, detectTipo, grupoTipo, type Driver, type HubViagem } from "./trips";
import { SEM_MOTORISTA, estadoDaViagem, motoristaDaViagem } from "./contagem";

/** O mesmo id que a lista «Atribuir motorista...» do cartão usa */
export const idDoCartao = (v: HubViagem): string => String(v.id || String(v.client || "x").replace(/\W/g, ""));

const horaDe = (s: unknown): string => {
  const m = /(\d{1,2}):(\d{2})/.exec(String(s ?? ""));
  return m ? `${m[1].padStart(2, "0")}:${m[2]}` : "";
};
export const horaMarcada = (v: HubViagem): string => horaDe(cleanHora(String(v.pickupTime ?? "")));
/** A aterragem real ou, sem ela, a prevista */
export const horaCertaDe = (v: HubViagem): string => horaDe(v.arrTime) || horaDe(v.etaCalc) || horaDe(v.etaChegada);

export function tipoEscala(v: HubViagem): ViagemEscala["tipo"] {
  const t = grupoTipo(detectTipo(v.origin || "", v.flight || "", v.type, v.tipoViagem));
  if (t === "TOUR" || String(v.pontoAPonto ?? "").trim().toUpperCase() === "PASSEIO") return "PASSEIO";
  return t === "CHEGADA" ? "CHEGADA" : "RECOLHA";
}

/** hoje = dd/mm/aaaa · agora = HH:MM, os dois de Lisboa */
export type Momento = { dia: string; hoje: string; agora: string };
export const horaLisboa = (d = new Date()): string =>
  new Intl.DateTimeFormat("pt-PT", { timeZone: "Europe/Lisbon", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(d);

/** Ainda se lhe pode dar motorista: por fazer, de hoje em diante e, hoje, com a hora por chegar */
export function porComecar(v: HubViagem, m: Momento): boolean {
  if (estadoDaViagem(v) !== "por_fazer") return false;
  if (m.dia !== m.hoje) return dateToISO(m.dia) > dateToISO(m.hoje);
  const marcada = horaMarcada(v), certa = tipoEscala(v) === "CHEGADA" ? horaCertaDe(v) : "";
  // um voo das 23:40 que chega às 00:20 passou para o dia seguinte: ainda não começou
  if (certa && marcada && Number(marcada.slice(0, 2)) - Number(certa.slice(0, 2)) > 12) return true;
  const h = certa || marcada;
  return !h || h > m.agora;
}
export const semMotorista = (v: HubViagem): boolean => motoristaDaViagem(v) === SEM_MOTORISTA;
export const porDar = (lista: HubViagem[], m: Momento): HubViagem[] => lista.filter((v) => semMotorista(v) && porComecar(v, m));

/** cartão → o nome que o Automático lhe deu neste aparelho */
export type Dadas = Record<string, string>;
/** As que o Automático deu, que ninguém mudou depois e que ainda não começaram */
export const dadasPeloAutomatico = (lista: HubViagem[], dadas: Dadas, m: Momento): HubViagem[] =>
  lista.filter((v) => { const nome = dadas[idDoCartao(v)]; return !!nome && chaveMotorista(nome) === motoristaDaViagem(v) && porComecar(v, m); });

/** Todas as do dia menos as canceladas, as acabadas e os no-shows; «livres» = as que entram na conta como sem motorista */
export function prepararViagens(lista: HubViagem[], livres: Set<string>, nomes: string[], m: Momento): ViagemEscala[] {
  const daLista = new Map(nomes.map((n) => [chaveMotorista(n), n]));
  return lista.filter((v) => {
    const e = estadoDaViagem(v);
    return (e === "por_fazer" || e === "em_curso") && (livres.has(idDoCartao(v)) || !semMotorista(v));
  }).map((v) => {
    const certa = m.dia === m.hoje ? horaCertaDe(v) : "";
    return {
      id: idDoCartao(v), hora: horaMarcada(v), ...(certa ? { horaCerta: certa } : {}), tipo: tipoEscala(v),
      coordsOrigem: String(v.coordsOrigem ?? ""), coordsDestino: String(v.coordsDestino ?? ""),
      bandeira: String(v.bandeira ?? ""), categoria: String(v.categoriaNome ?? ""),
      // o nome como está na lista de motoristas (a folha pode ter outro acento ou espaço)
      motorista: livres.has(idDoCartao(v)) ? "" : daLista.get(motoristaDaViagem(v)) ?? String(v.driver ?? ""),
    };
  });
}

// ── O que fica neste aparelho ──
const LS = { mpv: "hub_escala_mpv", recentes: "hub_escala_recentes", dias: "hub_escala_dias", dadas: "hub_escala_dadas", tel: "hub_escala_telemovel" };
function ler<T>(chave: string, vazio: T): T {
  try { const x = JSON.parse(localStorage.getItem(chave) || "null"); return x && typeof x === "object" && Array.isArray(x) === Array.isArray(vazio) ? (x as T) : vazio; } catch { return vazio; }
}
const gravar = (chave: string, x: unknown) => { try { localStorage.setItem(chave, JSON.stringify(x)); } catch { /* sem espaço: vale só agora */ } };
/** Os dias que já passaram saem */
const doDiaEmDiante = <T,>(x: Record<string, T>, hoje: string): Record<string, T> =>
  Object.fromEntries(Object.entries(x).filter(([d]) => dateToISO(d) >= dateToISO(hoje)));

export type Linha = { nome: string; visto: boolean; mpv: boolean; prioridade: boolean; das: string; as: string };
type DoDia = Record<string, { visto: boolean; prioridade: boolean; das: string; as: string }>;

/** Uma linha por motorista: em cima os escolhidos das últimas vezes; os vistos, só se já foram postos para este dia */
export function linhasDoDia(drivers: Driver[], dia: string): Linha[] {
  const mpv = ler<string[]>(LS.mpv, []), rec = ler<string[]>(LS.recentes, []), guardado = ler<Record<string, DoDia>>(LS.dias, {})[dia] ?? {};
  const lugar = (n: string) => { const i = rec.indexOf(chaveMotorista(n)); return i < 0 ? rec.length : i; };
  const vistos = new Set<string>();
  return drivers.filter((d) => { const k = chaveMotorista(d.name); if (!k || vistos.has(k)) return false; vistos.add(k); return true; })
    .map((d, i) => ({ d, i })).sort((a, b) => lugar(a.d.name) - lugar(b.d.name) || a.i - b.i)
    .map(({ d }) => { const k = chaveMotorista(d.name), g = guardado[k]; return { nome: d.name, visto: !!g?.visto, mpv: mpv.includes(k), prioridade: !!g?.prioridade, das: g?.das ?? "", as: g?.as ?? "" }; });
}
export function guardarLinhas(linhas: Linha[], dia: string, hoje: string): void {
  const chaves = linhas.map((l) => chaveMotorista(l.nome));
  gravar(LS.mpv, [...ler<string[]>(LS.mpv, []).filter((k) => !chaves.includes(k)), ...linhas.filter((l) => l.mpv).map((l) => chaveMotorista(l.nome))]);
  const doDia: DoDia = {};
  for (const l of linhas) if (l.visto || l.prioridade || l.das || l.as) doDia[chaveMotorista(l.nome)] = { visto: l.visto, prioridade: l.prioridade, das: l.das, as: l.as };
  gravar(LS.dias, { ...doDiaEmDiante(ler<Record<string, DoDia>>(LS.dias, {}), hoje), [dia]: doDia });
}
export function guardarRecentes(nomes: string[]): void {
  const agora = nomes.map(chaveMotorista);
  gravar(LS.recentes, [...agora, ...ler<string[]>(LS.recentes, []).filter((k) => !agora.includes(k))]);
}
export const quemTrabalha = (linhas: Linha[]): QuemTrabalha[] =>
  linhas.filter((l) => l.visto).map((l) => ({ nome: l.nome, mpv: l.mpv, prioridade: l.prioridade, ...(l.das ? { das: l.das } : {}), ...(l.as ? { as: l.as } : {}) }));

export const lerDadas = (dia: string): Dadas => ler<Record<string, Dadas>>(LS.dadas, {})[dia] ?? {};
/** nome vazio = deixou de ser do Automático (falhou, ou alguém escolheu à mão) */
export function marcarDada(dia: string, cartao: string, nome: string, hoje: string): void {
  const tudo = doDiaEmDiante(ler<Record<string, Dadas>>(LS.dadas, {}), hoje), d = { ...tudo[dia] };
  if (nome) d[cartao] = nome; else delete d[cartao];
  gravar(LS.dadas, { ...tudo, [dia]: d });
}

/** O telemóvel de quem usa o painel: o guardado aqui ou o da lista de motoristas, pelo nome da sessão */
export const telemovelGuardado = (nome: string): string => ler<Record<string, string>>(LS.tel, {})[chaveMotorista(nome)] ?? "";
export const guardarTelemovel = (nome: string, tel: string) => gravar(LS.tel, { ...ler<Record<string, string>>(LS.tel, {}), [chaveMotorista(nome)]: tel });
export function telemovelDaLista(drivers: Driver[], nome: string): string {
  const k = chaveMotorista(nome);
  return k ? String(drivers.find((d) => chaveMotorista(d.name) === k)?.phone ?? "").replace(/\D/g, "") : "";
}
