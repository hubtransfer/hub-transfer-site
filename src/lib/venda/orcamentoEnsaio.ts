// 15/12 — os dados INVENTADOS de /p/ENSAIO (só com ORCAMENTO_ENSAIO=1 no servidor: os testes e as capturas da página do orçamento).
// ?L=EN · ?desconto=1 (22,00 € → 19,80 €) · ?partida=1 (do hotel para o aeroporto) · ?semNota=1
import { linguaDe, type Lingua, type PaginaOrcamento } from "@/lib/crm/linkSite";

const NOTAS: Record<Lingua, string> = {
  PT: "Do aeroporto ao hotel junto ao Rossio, o transporte para o casamento fica tratado.",
  EN: "From the airport to your hotel near Rossio, your transport for the wedding is taken care of.",
  ES: "Del aeropuerto a su hotel junto al Rossio, el transporte para la boda queda resuelto.",
  FR: "De l'aéroport à votre hôtel près du Rossio, le transport pour le mariage est réglé.",
  IT: "Dall'aeroporto al suo hotel vicino al Rossio, il trasporto per il matrimonio è organizzato.",
};

export function paginaDeEnsaio(q: Record<string, string | string[] | undefined>): { L: Lingua; p: PaginaOrcamento } {
  const v = (k: string) => String(Array.isArray(q[k]) ? q[k]?.[0] : q[k] ?? "");
  const L = linguaDe(v("L") || "PT");
  const desconto = v("desconto") === "1", partida = v("partida") === "1";
  const aero = "Aeroporto Humberto Delgado (LIS), Alameda das Comunidades Portuguesas, Lisboa", hotel = "Hotel Inventado, Rossio, Lisboa";
  return {
    L,
    p: {
      cent: desconto ? 1980 : 2200,
      tabela: desconto ? 2200 : 0,
      ate: desconto ? Date.now() + 3_600_000 : 0,
      ds: "",
      data: "2026-12-16 10:30",
      origem: partida ? hotel : aero,
      destino: partida ? aero : hotel,
      pessoas: 2,
      carro: "",
      nota: v("semNota") === "1" ? "" : NOTAS[L],
    },
  };
}
