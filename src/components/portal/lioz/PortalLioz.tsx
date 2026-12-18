"use client";
// O portal do hotel novo (Lioz, 18/12): quando o login devolve portalCentral, a página /portal mostra isto.
// Reserva direto na HUB-Central pelas acções «hotel…» (rota /api/hotel) — nunca getHotelUrl nem addTransfer.
import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import LiveTab from "@/components/portal/LiveTab";
import ChangePasswordModal from "@/components/shared/ChangePasswordModal";
import { type ReservaHotel, moradaDoHotel, textoMotivo } from "@/lib/hotel/portal";
import { chamarHotel } from "./api";
import ReservaForm from "./ReservaForm";
import ReservasLista from "./ReservasLista";

type Aba = "form" | "reservas" | "live";
const SEM_VIAGENS: never[] = [];
const nada = () => {};

export default function PortalLioz({ hotelName, hotelCode }: { hotelName: string; hotelCode: string }) {
  const [aba, setAba] = useState<Aba>("form");
  const [reservas, setReservas] = useState<ReservaHotel[]>([]);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState("");
  const [senha, setSenha] = useState(false);
  const pedido = useRef(0);

  const carregar = useCallback(async () => {
    const n = ++pedido.current;
    setCarregando(true);
    const r = await chamarHotel("hotelReservas");
    if (n !== pedido.current) return;
    setCarregando(false);
    if (r.ok && Array.isArray(r.reservas)) { setReservas(r.reservas); setErro(""); }
    else setErro(textoMotivo(r.motivo, r.message));
  }, []);

  useEffect(() => { carregar(); }, [carregar]);
  // na lista, de minuto a minuto (o pago chega pela Stripe; o urgente muda com a hora)
  useEffect(() => {
    if (aba !== "reservas") return;
    const t = setInterval(() => { if (document.visibilityState === "visible") carregar(); }, 60_000);
    return () => clearInterval(t);
  }, [aba, carregar]);

  const mudou = useCallback((r: ReservaHotel) => {
    setReservas((lst) => (lst.some((x) => x.id === r.id) ? lst.map((x) => (x.id === r.id ? r : x)) : [...lst, r]));
  }, []);

  const tab = (k: Aba, txt: React.ReactNode) => (
    <button type="button" onClick={() => setAba(k)} aria-current={aba === k ? "page" : undefined}
      className={`px-4 sm:px-5 py-2.5 text-sm font-bold relative flex items-center gap-1.5 cursor-pointer ${aba === k ? "text-[#F0D030]" : "text-[#BDBDBD] hover:text-[#F5F5F5]"}`}>
      {txt}
      {aba === k && <span className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#F0D030]" />}
    </button>
  );

  return (
    <div className="min-h-screen bg-[#0A0A0A]" data-testid="portal-lioz">
      <header className="sticky top-0 z-40 bg-[#0A0A0A]/95 backdrop-blur-sm border-b border-[#2A2A2A]">
        <div className="max-w-[960px] mx-auto px-4 pt-4">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-3">
              <Image src="/images/logo.png" alt="HUB Transfer" width={180} height={50} className="h-11 w-auto" priority />
              <span className="text-sm text-[#BDBDBD] font-mono hidden sm:inline">{hotelName}</span>
            </div>
            <button type="button" onClick={() => setSenha(true)} title="Alterar senha" aria-label="Alterar senha" className="text-[#BDBDBD] hover:text-[#F0D030] cursor-pointer">⚙️</button>
          </div>
          <nav className="flex">
            {tab("form", "Novo Transfer")}
            {tab("reservas", <>Reservas{reservas.length > 0 && <span className="text-[11px] bg-[#F0D030]/15 text-[#F0D030] px-1.5 py-0.5 rounded-full font-mono">{reservas.length}</span>}</>)}
            {tab("live", <><span className="relative flex h-2 w-2"><span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-500 opacity-75" /><span className="relative inline-flex rounded-full h-2 w-2 bg-red-600" /></span>LIVE</>)}
          </nav>
        </div>
      </header>

      {aba === "form" && (
        <div className="max-w-[960px] mx-auto px-4 py-5">
          <ReservaForm morada={moradaDoHotel(hotelCode, hotelName)} onReservada={mudou} />
        </div>
      )}
      {aba === "reservas" && <ReservasLista reservas={reservas} carregando={carregando} erro={erro} onAtualizar={carregar} onMudou={mudou} />}
      {aba === "live" && <LiveTab services={SEM_VIAGENS} onRefresh={nada} hotelName={hotelName} hotelCode={hotelCode} />}

      <ChangePasswordModal isOpen={senha} onClose={() => setSenha(false)} tipo="hotel" userId={hotelCode || hotelName} />
    </div>
  );
}
