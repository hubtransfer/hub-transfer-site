import { notFound } from "next/navigation";
import Prototipo from "@/components/reserva/Prototipo";

/* Só para as capturas de aprovação (versão local). Em produção não existe. Remove-se antes do merge. */
export default async function PrototipoReserva({ searchParams }: { searchParams: Promise<{ ecra?: string }> }) {
  if (process.env.NODE_ENV === "production") notFound();
  const { ecra } = await searchParams;
  return <Prototipo ecra={ecra || "formulario"} />;
}
