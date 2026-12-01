import Reserva from "@/components/reserva/Reserva";
import { COD_RE } from "@/lib/reserva/contrato";

/* /reserva — abre com ?w=<código de 10> (entrada, do WhatsApp) ou ?p=<código de 10> (volta), nunca com dados pessoais.
   Códigos com outro formato são ignorados. Na volta da Stripe chega também &pago=1. */

type SearchParams = Promise<Record<string, string | string[] | undefined>>;
const um = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || "";

export default async function ReservaPage({ searchParams }: { searchParams: SearchParams }) {
  const q = await searchParams;
  const w = um(q.w);
  const p = um(q.p);
  return <Reserva entrada={COD_RE.test(w) ? w : ""} codigo={COD_RE.test(p) ? p : ""} pago={COD_RE.test(p) && um(q.pago) === "1"} />;
}
