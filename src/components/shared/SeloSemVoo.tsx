import { Plane } from "lucide-react";
import Icone from "@/components/shared/Icone";
/* Selo vermelho «SEM VOO»: a viagem chegou sem número de voo (campo semVoo: true do backend).
   No painel do gestor leva também «a pedir ao cliente». Sem o campo (backend antigo) não aparece nada. */
export default function SeloSemVoo({ semVoo, gestor = false, className = "" }: { semVoo?: boolean; gestor?: boolean; className?: string }) {
  if (semVoo !== true) return null;
  return (
    <span
      role="status"
      data-testid="selo-sem-voo"
      className={`inline-flex items-center gap-1 rounded border border-[#EF4444] bg-[#DC2626] px-2 py-0.5 font-mono text-[10px] font-bold uppercase leading-none tracking-wide text-white whitespace-nowrap ${className}`}
    >
      <Icone de={Plane} />
      SEM VOO
      {gestor && <span className="font-semibold normal-case tracking-normal text-white/90">· a pedir ao cliente</span>}
    </span>
  );
}
