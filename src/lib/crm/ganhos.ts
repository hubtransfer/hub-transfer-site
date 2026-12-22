// 22/12: os ganhos da assistente (pedido _pedidos/2026-12-22-comissoes-da-assistente.md). O HUB-Central calcula tudo (COMISSOES_CRM.js);
// aqui só se escrevem os textos. Nenhum valor vive no código: null = «por definir», nunca 0 €.
import type { RespostaBase } from "./crm";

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
  };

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

/** PURA: «Faltam 3 trajetos para o prémio de 10 €» · «Prémio de hoje ganho: +10 €». */
export function textoPremioHoje(m: MetaGanho): string {
  if (m.ganho > 0) return `Prémio de hoje ganho: +${euros(m.ganho)}`;
  if (m.meta === null || m.faltam === null) return "Prémio do dia por definir";
  const premio = m.premio === null ? `o prémio (valor ${POR_DEFINIR})` : `o prémio de ${euros(m.premio)}`;
  if (m.faltam <= 0) return m.premio === null ? `Chegou à meta de hoje: prémio ${POR_DEFINIR}` : "Chegou à meta de hoje";
  return `${m.faltam === 1 ? "Falta 1 trajeto" : `Faltam ${m.faltam} trajetos`} para ${premio}`;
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
