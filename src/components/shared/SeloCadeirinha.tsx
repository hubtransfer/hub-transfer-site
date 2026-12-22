import { Baby } from "lucide-react";
import Icone from "@/components/shared/Icone";
import { etiquetaCadeirinha } from "@/lib/cadeirinha";

/* 22/12: a cadeirinha no cartão fechado — branco cheio com letra preta (lê-se ao sol, também no cartão dourado da Talixo);
   «Confirmar cadeirinha» em laranja. Sem o campo do backend não aparece nada. Cores postas no style: o cartão da Talixo pinta o texto. */
export default function SeloCadeirinha({ cadeirinha, className = "" }: { cadeirinha?: unknown; className?: string }) {
  const e = etiquetaCadeirinha(cadeirinha);
  if (!e) return null;
  return (
    <div className={`px-4 pb-1.5 pt-0.5 ${className}`}>
      <span
        role="status"
        data-testid="selo-cadeirinha"
        data-confirmar={e.confirmar ? "1" : undefined}
        className="inline-flex max-w-full items-center gap-1.5 rounded-md border-2 border-[#0A0A0A] px-2.5 py-1 text-sm font-bold leading-tight"
        style={{ background: e.confirmar ? "#F59E0B" : "#FFFFFF", color: "#0A0A0A" }}
      >
        <Icone de={Baby} tamanho={18} />
        {e.texto}
      </span>
    </div>
  );
}
