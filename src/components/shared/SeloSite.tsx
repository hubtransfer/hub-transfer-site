import { ehReservaSite } from "@/lib/canalSite";

/* Etiqueta azul «SITE»: a viagem veio da reserva do site (referência «Site · W-…»). SÓ no painel do gestor.
   Azul-real cheio (#1D4ED8, texto branco), diferente do azul claro e só em texto da RECOLHA (#3B82F6) e
   das cores já usadas (dourado, verde, turquesa, roxo, lilás, vermelho, cinza). */
export default function SeloSite({ referencia, className = "" }: { referencia?: string; className?: string }) {
  if (!ehReservaSite(referencia)) return null;
  return (
    <span
      data-testid="selo-site"
      title="Reserva feita no site"
      className={`inline-flex items-center rounded border border-[#3B5BDB] bg-[#1D4ED8] px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase leading-none tracking-wide text-white whitespace-nowrap ${className}`}
    >
      SITE
    </span>
  );
}
