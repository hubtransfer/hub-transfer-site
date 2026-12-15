import { linhaDaMudanca, mudancasValidas } from "@/lib/historicoTrocas";

/** A linha «Histórico» das trocas de motorista — só no cartão do gestor (/admin/trips). O motorista nunca a vê. */
export default function HistoricoTrocas({ historico, diaDoCartao }: { historico: unknown; diaDoCartao: string }) {
  const lista = mudancasValidas(historico);
  if (!lista.length) return null;
  return (
    <div data-testid="historico-trocas" className="w-full rounded-xl border border-[#2A2A2A] bg-black/40 px-4 py-2.5">
      <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#BDBDBD]">Histórico</p>
      <ul className="mt-1 space-y-0.5">
        {lista.map((m, i) => (
          <li key={i} title={m.porOnde || undefined} className="font-mono text-sm text-white/90">
            {linhaDaMudanca(m, diaDoCartao)}
          </li>
        ))}
      </ul>
    </div>
  );
}
