"use client";
// O portal do hotel novo (Lioz, 18/12): quando o login devolve portalCentral, a página /portal mostra isto.
// Reserva direto na HUB-Central pelas acções «hotel…» (rota /api/hotel) — nunca getHotelUrl nem addTransfer.
// O aspeto é o do portal antigo (o do «Teste Sistema Validado»): o mesmo cabeçalho e os mesmos separadores.
import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import LiveTab from "@/components/portal/LiveTab";
import ChangePasswordModal from "@/components/shared/ChangePasswordModal";
import { type ReservaHotel, moradaDoHotel, textoMotivo } from "@/lib/hotel/portal";
import { chamarHotel } from "./api";
import ReservaForm from "./ReservaForm";
import ReservasLista from "./ReservasLista";

type Aba = "form" | "viagens" | "live";
const SEM_VIAGENS: never[] = [];
const nada = () => {};

export default function PortalLioz({ hotelName, hotelCode }: { hotelName: string; hotelCode: string }) {
  const [aba, setAba] = useState<Aba>("form");
  const [reservas, setReservas] = useState<ReservaHotel[]>([]);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState("");
  const [ultimaSync, setUltimaSync] = useState<string | null>(null);
  const [senha, setSenha] = useState(false);
  const pedido = useRef(0);

  const carregar = useCallback(async (): Promise<boolean> => {
    const n = ++pedido.current;
    setCarregando(true);
    const r = await chamarHotel("hotelReservas");
    if (n !== pedido.current) return !!r.ok;
    setCarregando(false);
    if (r.ok && Array.isArray(r.reservas)) { setReservas(r.reservas); setErro(""); setUltimaSync(new Date().toISOString()); return true; }
    setErro(textoMotivo(r.motivo, r.message));
    return false;
  }, []);

  useEffect(() => { carregar(); }, [carregar]);
  // na lista, de minuto a minuto (o pago chega pela Stripe; o urgente muda com a hora)
  useEffect(() => {
    if (aba !== "viagens") return;
    const t = setInterval(() => { if (document.visibilityState === "visible") carregar(); }, 60_000);
    return () => clearInterval(t);
  }, [aba, carregar]);

  const mudou = useCallback((r: ReservaHotel) => {
    setReservas((lst) => (lst.some((x) => x.id === r.id) ? lst.map((x) => (x.id === r.id ? r : x)) : [...lst, r]));
  }, []);

  const tabCls = (k: Aba, extra = "") =>
    `px-5 py-2.5 text-sm font-bold transition-colors relative ${extra} ${aba === k ? "text-[#F0D030]" : "text-[#666] hover:text-[#A0A0A0]"}`;
  const traco = (k: Aba) => aba === k && <div className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#F0D030]" />;

  return (
    <div className="min-h-screen bg-[#0A0A0A]" data-testid="portal-lioz">
      {/* ═══ HEADER + TABS ═══ */}
      <header className="sticky top-0 z-40 bg-[#0A0A0A]/95 backdrop-blur-sm border-b border-[#2A2A2A]">
        <div className="max-w-[960px] mx-auto px-4 pt-4 pb-0">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-3">
              <Image src="/images/logo.png" alt="HUB Transfer" width={180} height={50} className="h-11 w-auto" priority />
              <span className="text-sm text-[#A0A0A0] font-mono hidden sm:inline">{hotelName || "Portal"}</span>
            </div>
            <div className="flex items-center gap-2">
              {ultimaSync && (
                <span className="text-[10px] text-[#666] font-mono">Sync {new Date(ultimaSync).toLocaleTimeString("pt-PT", { hour: "2-digit", minute: "2-digit" })}</span>
              )}
              <button type="button" onClick={() => setSenha(true)} title="Alterar senha" aria-label="Alterar senha" className="text-[#666] hover:text-[#F0D030] transition-colors">⚙️</button>
            </div>
          </div>
          {/* Tabs */}
          <div className="flex gap-0">
            <button type="button" onClick={() => setAba("form")} className={tabCls("form")}>
              Novo Transfer
              {traco("form")}
            </button>
            <button type="button" onClick={() => setAba("viagens")} className={tabCls("viagens")}>
              Viagens
              {reservas.length > 0 && (
                <span className="ml-1.5 text-[10px] bg-[#F0D030]/15 text-[#F0D030] px-1.5 py-0.5 rounded-full font-mono">{reservas.length}</span>
              )}
              {traco("viagens")}
            </button>
            <button type="button" onClick={() => setAba("live")} className={tabCls("live", "flex items-center gap-1.5")}>
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-500 opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-red-600" />
              </span>
              LIVE
              {traco("live")}
            </button>
          </div>
        </div>
      </header>

      {/* ─── TAB 1: NOVO TRANSFER — full width ─── */}
      {aba === "form" && (
        <div className="w-full px-4 py-5 animate-[fadeSlideIn_200ms_ease]">
          <ReservaForm morada={moradaDoHotel(hotelCode, hotelName)} onReservada={mudou} />
        </div>
      )}
      {/* ─── TAB 2: VIAGENS ─── */}
      {aba === "viagens" && (
        <ReservasLista reservas={reservas} carregando={carregando} erro={erro} ultimaSync={ultimaSync} onAtualizar={carregar} onMudou={mudou} />
      )}
      {/* ─── TAB 3: LIVE ─── */}
      {aba === "live" && <LiveTab services={SEM_VIAGENS} onRefresh={nada} hotelName={hotelName} hotelCode={hotelCode} />}

      <style dangerouslySetInnerHTML={{ __html: `
        @keyframes fadeSlideIn {
          from { opacity: 0; transform: translateY(8px); }
          to { opacity: 1; transform: translateY(0); }
        }
      `}} />

      <ChangePasswordModal isOpen={senha} onClose={() => setSenha(false)} tipo="hotel" userId={hotelCode || hotelName} />
    </div>
  );
}
