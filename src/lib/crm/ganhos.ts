// 22/12: os ganhos da assistente (pedido _pedidos/2026-12-22-comissoes-da-assistente.md). O HUB-Central calcula tudo (COMISSOES_CRM.js);
// aqui só se escrevem os textos. Nenhum valor vive no código: null = «por definir», nunca 0 €.
import type { Cartao, RespostaBase } from "./crm";
import { marcadas } from "./orcamentoCliente";

export interface MetaGanho {
  meta: number | null;
  feitas: number;
  faltam: number | null;
  premio: number | null;
  /** o que já se ganhou com esta meta (0 ou o prémio) */
  ganho: number;
}
export interface VendaGanho {
  id: string;
  tipo: string;
  nome: string;
  comissao: number | null;
  contaMeta: boolean;
  /** 22/12: os trajetos desta venda que contam para a meta (0, 1 ou 2); sem o campo = HUB-Central antigo */
  conta?: number;
  motivoMeta: string;
}
export interface GanhosPessoa {
  nome: string;
  hoje: { dia: string; ganho: number; comissoes: number; premio: number; vendas: number; meta: MetaGanho; lista: VendaGanho[] };
  mes: { mes: string; ganho: number; comissoes: number; premiosDia: number; premioMes: number; vendas: number; meta: MetaGanho };
  porDefinir: { chave: string; nome: string; vendas: number }[];
}
export type RespostaGanhos = RespostaBase &
  Partial<GanhosPessoa> & {
    dia: string;
    admin: boolean;
    /** false = a folha dos valores ainda não existe */
    configurado: boolean;
    pessoas?: GanhosPessoa[];
    /** 22/12: quanto dá cada serviço (_pedidos/2026-12-22-comissao-de-cada-servico.md); sem o campo, o cartão não mostra valores */
    servicos?: ServicoGanho[];
  };

export interface ServicoGanho {
  servico: string;
  /** só nos passeios: a comissão muda com as pessoas */
  pessoas?: number;
  /** null = por definir */
  comissao: number | null;
  /** os trajetos que contam para a meta do dia, a preço cheio */
  conta: number;
}
/** O que o cartão abre no orçamento rápido. */
export type ServicoAbrir = "TRANSFER" | "MESA_IDA_VOLTA" | "PASSEIO";

export const POR_DEFINIR = "por definir";

/** PURA: 10 → «10 €»; 12.5 → «12,50 €»; null → «por definir». */
export function euros(n: number | null | undefined): string {
  if (n === null || n === undefined || !isFinite(Number(n))) return POR_DEFINIR;
  const v = Math.round(Number(n) * 100) / 100;
  return `${Number.isInteger(v) ? v : v.toFixed(2).replace(".", ",")}\u00a0€`; // espaço que não parte: o «€» nunca fica sozinho na linha de baixo
}

/** PURA: o ganho de hoje. Se há vendas e nenhuma tem a comissão definida, é «por definir» e não 0 €. */
export function ganhoHoje(p: GanhosPessoa): string {
  const { ganho, premio, lista } = p.hoje;
  return !ganho && !premio && lista.length > 0 && lista.every((v) => v.comissao === null) ? POR_DEFINIR : euros(ganho);
}
/** PURA: o ganho do mês, com a mesma regra. */
export function ganhoMes(p: GanhosPessoa): string {
  const semValor = p.porDefinir.reduce((a, x) => a + x.vendas, 0);
  return !p.mes.ganho && p.mes.vendas > 0 && semValor >= p.mes.vendas ? POR_DEFINIR : euros(p.mes.ganho);
}

/** O tempo de cada bolinha a pintar e o intervalo entre elas. */
export const BOLA_MS = 600;
export const BOLA_PASSO_MS = 260;

/** PURA: quantas bolinhas tem a meta e quantas estão ganhas (12 trajetos numa meta de 10 = as 10). Acima de 60 não se desenham. */
export function bolinhas(m: MetaGanho): { total: number; pintadas: number } {
  const total = m.meta === null || !(m.meta >= 1) || m.meta > 60 ? 0 : Math.ceil(m.meta);
  return { total, pintadas: Math.max(0, Math.min(total, Math.floor(m.feitas))) };
}

/** O tempo da estrela dos passeios a pintar: mais devagar do que uma bolinha. */
export const ESTRELA_MS = 1100;
/** PURA: os passeios vendidos hoje. O HUB-Central usa a mesma regra (tipo «passeio», paga e não cancelada) para «Passeios: 1 de 10». */
export const passeiosHoje = (p: GanhosPessoa): number => p.hoje.lista.filter((v) => v.tipo === "passeio").length;
/** PURA: o texto da estrela. */
export const textoEstrela = (n: number): string => (n < 1 ? "Passeio de hoje" : n === 1 ? "1 passeio vendido hoje" : `${n} passeios vendidos hoje`);

/** PURA: a frase por baixo das bolinhas. */
export function fraseMeta(m: MetaGanho): string {
  if (m.ganho > 0) return `Meta batida! Prémio de ${euros(m.ganho)} ganho`;
  if (m.meta === null || m.faltam === null) return "Prémio do dia por definir";
  if (m.faltam <= 0) return m.premio === null ? `Chegou à meta de hoje: prémio ${POR_DEFINIR}` : "Chegou à meta de hoje";
  if (m.premio === null) return `${m.faltam === 1 ? "Falta 1 trajeto" : `Faltam ${m.faltam} trajetos`} para o prémio (valor ${POR_DEFINIR})`;
  if (m.faltam === 1) return `Só mais 1 trajeto e ganha +${euros(m.premio)}`;
  if (m.faltam === 2) return `Um jantar com ida e volta e ganha +${euros(m.premio)}`;
  return `Faltam ${m.faltam} trajetos para ganhar +${euros(m.premio)}`;
}
/** PURA: a da faixa pequena. */
export function fraseCurta(m: MetaGanho): string {
  if (m.ganho > 0) return "meta batida";
  if (m.faltam === null) return "hoje";
  return m.faltam <= 0 ? "meta feita" : m.faltam === 1 ? "falta 1" : `faltam ${m.faltam}`;
}

export interface OpcaoChamada {
  servico: ServicoAbrir;
  nome: string;
  /** «4 €», «10 a 35 €», «por definir»; "" = o HUB-Central ainda não o diz */
  comissao: string;
  conta: string;
}
/** PURA: a volta (menos a quem já a tem ou já partiu), o jantar e o passeio, com os valores que o HUB-Central mandar. */
export function opcoesDaChamada(c: Cartao, servicos?: ServicoGanho[]): OpcaoChamada[] {
  const ehPartida = (t: unknown) => String(t || "").toUpperCase() === "PARTIDA";
  const temVolta = ehPartida(c.tipoViagem) || marcadas(c).some((x) => ehPartida(x.tipo));
  const uma = (servico: ServicoAbrir, nome: string): OpcaoChamada => {
    const l = (servicos || []).filter((x) => x.servico === servico);
    if (!l.length) return { servico, nome, comissao: "", conta: "" };
    const v = l.map((x) => x.comissao).filter((x): x is number => x !== null);
    const min = Math.min(...v), max = Math.max(...v), n = l[0].conta;
    return {
      servico,
      nome,
      comissao: !v.length ? POR_DEFINIR : min === max ? euros(min) : `${euros(min).replace(/\s€$/, "")} a ${euros(max)}`,
      conta: servico === "PASSEIO" && !n ? "Conta para os passeios do mês" : n === 1 ? "Conta 1 trajeto" : n > 1 ? `Conta ${n} trajetos` : "Não conta para a meta do dia",
    };
  };
  return [...(temVolta ? [] : [uma("TRANSFER", "Volta ao aeroporto")]), uma("MESA_IDA_VOLTA", "Jantar com ida e volta"), uma("PASSEIO", "Passeio")];
}

/** PURA: «Passeios: 1 de 10 (+75 €)» · «Prémio do mês ganho: +75 €». */
export function textoPasseios(m: MetaGanho): string {
  if (m.ganho > 0) return `Passeios: ${m.feitas}. Prémio do mês ganho: +${euros(m.ganho)}`;
  if (m.meta === null) return `Passeios: ${m.feitas} (meta ${POR_DEFINIR})`;
  return `Passeios: ${m.feitas} de ${m.meta} (${m.premio === null ? `prémio ${POR_DEFINIR}` : `+${euros(m.premio)}`})`;
}

const MOTIVOS: Record<string, string> = {
  desconto: "Com desconto: não conta para o prémio",
  outro_tipo: "Não conta para o prémio do dia",
  por_definir: "Comissão por definir",
  sem_tabela: "Preço fora da tabela: não conta para o prémio",
};
/** PURA: «Conta 2» (a ida e volta) ou porque é que a venda não conta para o prémio ('' = conta, mas não se sabe quanto). */
export const textoMotivoMeta = (v: VendaGanho): string => (v.contaMeta ? (v.conta ? `Conta ${v.conta}` : "") : MOTIVOS[v.motivoMeta] || "Não conta para o prémio");

/** PURA: «Por definir: Jantar só ida (2), Marcação de mesa (1)» ou ''. */
export const textoPorDefinir = (l: GanhosPessoa["porDefinir"] | undefined): string =>
  l?.length ? `Por definir: ${l.map((x) => `${x.nome} (${x.vendas})`).join(", ")}` : "";

/** O HUB-Central ainda não tem os ganhos: o quadro não aparece. */
export const semGanhos = (motivo: string): boolean => motivo === "acao_desconhecida" || motivo === "indisponivel";

/** Uma venda passou a «Pago»: o quadro volta a pedir os ganhos. */
export const EVENTO_VENDA_PAGA = "crm:venda-paga";
