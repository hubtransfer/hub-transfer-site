"use client";

import { useRef, useState, useCallback, useEffect } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { useTransferStore } from "@/hooks/useTransferStore";
import TransferForm from "@/components/portal/TransferForm";
import TransferTable from "@/components/portal/TransferTable";
import KPICards from "@/components/portal/KPICards";
import FinancialSummary from "@/components/portal/FinancialSummary";
import ConfigPanel from "@/components/portal/ConfigPanel";
import StatusToast from "@/components/portal/StatusToast";
import LiveTab from "@/components/portal/LiveTab";
import type { Transfer } from "@/lib/transfers";
import { getSession, fetchHotelUrl, saveHotelUrl } from "@/lib/auth";
import CancelarViagemModal, { type AlvoCancelar } from "@/components/shared/CancelarViagem";
import ChangePasswordModal from "@/components/shared/ChangePasswordModal";
import PortalLioz from "@/components/portal/lioz/PortalLioz";

type PortalTab = "form" | "viagens" | "live";

export default function PortalPage() {
  const store = useTransferStore();
  const router = useRouter();
  const formRef = useRef<HTMLDivElement>(null);
  const [showConfig, setShowConfig] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [authChecked, setAuthChecked] = useState(false);
  const [changePwdOpen, setChangePwdOpen] = useState(false);
  // Cancelar / No-show — a viagem nunca se apaga (substitui o antigo 🗑️)
  const [cancelarAlvo, setCancelarAlvo] = useState<AlvoCancelar | null>(null);
  const [hotelName, setHotelName] = useState("");
  const [hotelCode, setHotelCode] = useState("");
  const [noUrl, setNoUrl] = useState(false);
  // 18/12: hotel do portal novo (login com portalCentral) — reserva na HUB-Central pelas acções «hotel…»
  const [portalCentral, setPortalCentral] = useState(false);
  const [hotelGasUrl, setHotelGasUrl] = useState("");
  const [urlSaving, setUrlSaving] = useState(false);
  const [urlToast, setUrlToast] = useState("");
  const [activeTab, setActiveTab] = useState<PortalTab>("form");
  // Alterações por gravar na viagem em edição (o formulário avisa)
  const editDirtyRef = useRef(false);
  const onDirtyChange = useCallback((d: boolean) => { editDirtyRef.current = d; }, []);

  /** Sai da edição. Com alterações por gravar, pergunta antes. Devolve false se o utilizador recusar. */
  const sairDaEdicao = useCallback((): boolean => {
    if (store.editingId === null) return true;
    if (editDirtyRef.current && !window.confirm("Descartar as alterações?")) return false;
    editDirtyRef.current = false;
    store.setEditingId(null);
    return true;
  }, [store]);

  /** Mudar de aba termina a edição (sem isto, voltar ao formulário reabria a mesma viagem). */
  const mudarAba = useCallback((t: PortalTab) => {
    if (t !== "form" && !sairDaEdicao()) return;
    setActiveTab(t);
  }, [sairDaEdicao]);

  // Auth guard + Auto-configure GAS URL
  useEffect(() => {
    const session = getSession();
    if (!session || (session.role !== "hotel" && session.role !== "admin")) {
      router.replace("/login");
      return;
    }
    const code = session?.code || "";
    if (session?.role === "admin") setIsAdmin(true);
    if (code) {
      setHotelCode(code);
      setHotelName(session?.name || code);
    }
    if (session.role === "hotel" && session.portalCentral) {
      // nunca o getHotelUrl nem a lista antiga: nada de webappUrl nem de viagens guardadas
      localStorage.removeItem("webappUrl");
      store.limparViagens();
      setHotelCode(session.hotelCode || code);
      setPortalCentral(true);
      setAuthChecked(true);
      return;
    }
    setAuthChecked(true);
    (async () => {
      if (!code) { store.loadFromSheets(); return; }
      const url = await fetchHotelUrl(code);
      if (url) {
        localStorage.setItem("webappUrl", url);
        setHotelGasUrl(url);
        store.loadFromSheets();
      } else {
        // Sem URL própria: lista vazia (nunca a de outro login nem a da Central)
        localStorage.removeItem("webappUrl");
        store.limparViagens();
        setNoUrl(true);
      }
    })();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Keyboard shortcuts
  useEffect(() => {
    if (portalCentral) return;
    const handler = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.key === "e") { e.preventDefault(); store.exportCSV(); }
      if (e.ctrlKey && e.key === "r" && !e.shiftKey) { e.preventDefault(); store.loadFromSheets(); }
      if (e.key === "Escape" && activeTab === "form") { sairDaEdicao(); }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [activeTab, store, sairDaEdicao, portalCentral]);

  const handleEdit = useCallback(
    (id: number | string) => {
      store.editService(id);
      setActiveTab("form");
      setTimeout(() => formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 100);
    },
    [store]
  );

  const editingTransfer: Transfer | null = store.editingId
    ? store.services.find((s) => s.id === store.editingId) ?? null
    : null;

  const hasActiveFilters =
    store.filters.dateStart || store.filters.dateEnd ||
    store.filters.status || store.filters.cliente || store.filters.tipoServico;

  const filterIndicator = hasActiveFilters
    ? { filtered: store.filteredServices.length, total: store.services.length }
    : null;

  if (!authChecked) {
    return (
      <div className="min-h-screen bg-[#0A0A0A] flex items-center justify-center">
        <div className="w-5 h-5 border-2 border-[#D4A017]/30 border-t-[#D4A017] rounded-full animate-spin" />
      </div>
    );
  }

  if (portalCentral) return <PortalLioz hotelName={hotelName || hotelCode} hotelCode={hotelCode} />;

  return (
    <div className="min-h-screen bg-[#0A0A0A]">
      <StatusToast message={store.statusMessage} type={store.statusType} />

      {/* Admin bar */}
      {isAdmin && hotelCode && (
        <div className="bg-[#F0D030]/5 border-b border-[#F0D030]/10 px-4 py-2">
          <div className="max-w-[960px] mx-auto flex items-center gap-3">
            <span className="text-[10px] text-[#F0D030] font-mono font-bold">ADMIN — {hotelCode}</span>
            <div className="flex-1 flex items-center gap-2">
              <input type="url" value={hotelGasUrl} onChange={(e) => setHotelGasUrl(e.target.value)}
                placeholder="URL GAS..." className="flex-1 h-7 bg-[#111] border border-[#2A2A2A] rounded px-2 text-[10px] text-[#F5F5F5] placeholder-[#666] focus:outline-none focus:border-[#F0D030] font-mono" />
              <button onClick={async () => {
                if (!hotelGasUrl.trim()) return;
                setUrlSaving(true);
                const res = await saveHotelUrl(hotelCode, hotelGasUrl.trim());
                setUrlSaving(false);
                if (res.success) { localStorage.setItem("webappUrl", hotelGasUrl.trim()); setNoUrl(false); setUrlToast("✓"); store.loadFromSheets(); }
                else setUrlToast("Erro");
                setTimeout(() => setUrlToast(""), 2000);
              }} disabled={urlSaving}
                className="h-7 px-2 bg-[#F0D030] text-[#0A0A0A] text-[10px] font-bold rounded cursor-pointer">{urlSaving ? "..." : "OK"}</button>
              {urlToast && <span className="text-[10px] text-[#7EAA6E] font-mono">{urlToast}</span>}
            </div>
            <a href="/admin/partners" className="text-[10px] text-[#666] hover:text-[#F5F5F5] font-mono">← Voltar</a>
          </div>
        </div>
      )}

      {/* No URL warning */}
      {noUrl && (
        <div className="bg-[#C06060]/10 border-b border-[#C06060]/20 px-4 py-3 text-center">
          <p className="text-sm text-[#C06060] font-semibold">Portal em configuração.</p>
          <p className="text-xs text-[#888] mt-1">
            {isAdmin ? "Configure a URL do GAS acima." : "Contacte o administrador."}
          </p>
        </div>
      )}

      {/* ═══ HEADER + TABS ═══ */}
      <header className="sticky top-0 z-40 bg-[#0A0A0A]/95 backdrop-blur-sm border-b border-[#2A2A2A]">
        <div className="max-w-[960px] mx-auto px-4 pt-4 pb-0">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-3">
              <Image src="/images/logo.png" alt="HUB Transfer" width={180} height={50} className="h-11 w-auto" priority />
              <span className="text-sm text-[#A0A0A0] font-mono hidden sm:inline">{hotelName || "Portal"}</span>
            </div>
            <div className="flex items-center gap-2">
              {store.lastSyncTime && (
                <span className="text-[10px] text-[#666] font-mono">Sync {store.lastSyncTime}</span>
              )}
              <button onClick={() => setChangePwdOpen(true)} title="Alterar senha" className="text-[#666] hover:text-[#F0D030] transition-colors">⚙️</button>
            </div>
          </div>
          {/* Tabs */}
          <div className="flex gap-0">
            <button
              onClick={() => mudarAba("form")}
              className={`px-5 py-2.5 text-sm font-bold transition-colors relative ${
                activeTab === "form" ? "text-[#F0D030]" : "text-[#666] hover:text-[#A0A0A0]"
              }`}
            >
              Novo Transfer
              {activeTab === "form" && <div className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#F0D030]" />}
            </button>
            <button
              onClick={() => mudarAba("viagens")}
              className={`px-5 py-2.5 text-sm font-bold transition-colors relative ${
                activeTab === "viagens" ? "text-[#F0D030]" : "text-[#666] hover:text-[#A0A0A0]"
              }`}
            >
              Viagens
              {store.services.length > 0 && (
                <span className="ml-1.5 text-[10px] bg-[#F0D030]/15 text-[#F0D030] px-1.5 py-0.5 rounded-full font-mono">
                  {store.services.length}
                </span>
              )}
              {activeTab === "viagens" && <div className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#F0D030]" />}
            </button>
            <button
              onClick={() => mudarAba("live")}
              className={`px-5 py-2.5 text-sm font-bold transition-colors relative flex items-center gap-1.5 ${
                activeTab === "live" ? "text-[#F0D030]" : "text-[#666] hover:text-[#A0A0A0]"
              }`}
            >
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-500 opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-red-600" />
              </span>
              LIVE
              {activeTab === "live" && <div className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#F0D030]" />}
            </button>
          </div>
        </div>
      </header>

      {/* ═══ TAB CONTENT ═══ */}

      {/* Config panel (admin) — constrained width */}
      {isAdmin && (
        <div className="max-w-[960px] mx-auto">
          <ConfigPanel isOpen={showConfig} onClose={() => setShowConfig(false)}
            onTestConnection={(url) => store.testConnectionAction(url)}
            statusMessage={store.statusMessage} statusType={store.statusType} />
        </div>
      )}

      {/* ─── TAB 1: NOVO TRANSFER — full width ─── */}
      {activeTab === "form" && (
        <div ref={formRef} className="w-full px-4 py-5 animate-[fadeSlideIn_200ms_ease]">
          <TransferForm
            onSubmit={store.submitTransfer}
            editingTransfer={editingTransfer}
            isAdminMode={store.isAdminMode}
            isLoading={store.syncInProgress}
            onClear={sairDaEdicao}
            onDirtyChange={onDirtyChange}
            hotelName={hotelName}
          />
        </div>
      )}

      {/* ─── TAB 2: VIAGENS — FULL WIDTH ─── */}
      {activeTab === "viagens" && (
        <div className="w-full py-5 space-y-3 animate-[fadeSlideIn_200ms_ease]">
          {/* Summary + buttons — with side padding */}
          <div className="px-4 space-y-3">
            <div className="flex flex-wrap gap-2">
              <KPICards
                total={store.summary.total}
                pending={store.summary.pending}
                confirmed={store.summary.confirmed}
                completed={store.summary.completed}
              />
            </div>

            <div className="flex flex-wrap items-center gap-4 text-xs font-mono text-[#A0A0A0] bg-[#1A1A1A] rounded-lg px-4 py-2.5 border border-[#2A2A2A]">
              <span>Receita: <span className="text-[#F0D030] font-bold">€{store.summary.totalRevenue.toFixed(0)}</span></span>
              <span className="text-[#2A2A2A]">|</span>
              <span>Pendente: <span className="text-[#FFA726] font-bold">€{store.summary.pendingRevenue.toFixed(0)}</span></span>
              <span className="text-[#2A2A2A]">|</span>
              <span>Confirmado: <span className="text-[#7EAA6E] font-bold">€{store.summary.confirmedRevenue.toFixed(0)}</span></span>
              <span className="text-[#2A2A2A]">|</span>
              <span>Finalizado: <span className="text-[#60A5FA] font-bold">€{store.summary.completedRevenue.toFixed(0)}</span></span>
            </div>

            <div className="flex flex-wrap gap-2">
              <button onClick={store.loadFromSheets} title="Ctrl+R"
                className="h-8 px-3 bg-[#F0D030]/10 text-[#F0D030] text-xs font-bold rounded hover:bg-[#F0D030]/20 transition-colors cursor-pointer">
                Sincronizar
              </button>
              <button onClick={store.exportCSV} title="Ctrl+E"
                className="h-8 px-3 bg-[#1A1A1A] border border-[#2A2A2A] text-[#A0A0A0] text-xs rounded hover:text-[#F5F5F5] transition-colors cursor-pointer">
                Exportar CSV
              </button>
              {isAdmin && (
                <>
                  <button onClick={() => setShowConfig(!showConfig)}
                    className="h-8 px-3 bg-[#1A1A1A] border border-[#2A2A2A] text-[#A0A0A0] text-xs rounded hover:text-[#F5F5F5] transition-colors cursor-pointer">
                    Configurar
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Transfer Table — full width, no max-width */}
          <div className="px-2">
            <TransferTable
              services={store.paginatedServices}
              totalServices={hasActiveFilters ? store.filteredServices.length : store.services.length}
              isAdminMode={store.isAdminMode}
              currentPage={store.currentPage}
              totalPages={store.totalPages}
              itemsPerPage={store.itemsPerPage}
              onChangePage={store.changePage}
              onChangePageSize={store.changePageSize}
              onEdit={handleEdit}
              onChangeStatus={store.changeStatus}
              onCancelar={isAdmin ? (s) => setCancelarAlvo({ id: String(s.id ?? ""), cliente: s.nomeCliente, data: s.data, hora: s.horaPickup }) : undefined}
              filters={store.filters}
              onSetFilter={store.setFilter}
              onClearFilters={store.clearFilters}
              onApplyQuickPeriod={store.applyQuickPeriod}
              onLoadFromSheets={store.loadFromSheets}
              onTestConnection={store.testBasicConnectivityAction}
              lastSyncTime={store.lastSyncTime}
              filterIndicator={filterIndicator}
            />
          </div>
        </div>
      )}

      {/* ─── TAB 3: LIVE ─── */}
      {activeTab === "live" && (
        <LiveTab
          services={store.services}
          onRefresh={() => store.loadFromSheets()}
          hotelName={hotelName}
          hotelCode={hotelCode}
        />
      )}

      {/* Admin Toggle */}
      <button
        onClick={store.toggleAdmin}
        className={`fixed bottom-5 right-5 z-50 px-4 py-2 rounded-full text-xs font-semibold transition-all shadow-lg ${
          store.isAdminMode
            ? "bg-[#F0D030] text-black"
            : "bg-[#1A1A1A] border border-[#2A2A2A] text-[#666] hover:border-[#F0D030]/30"
        }`}
      >
        Admin{store.isAdminMode ? " ✓" : ""}
      </button>

      {/* Tab transition animation */}
      <style dangerouslySetInnerHTML={{ __html: `
        @keyframes fadeSlideIn {
          from { opacity: 0; transform: translateY(8px); }
          to { opacity: 1; transform: translateY(0); }
        }
      `}} />

      {isAdmin && <CancelarViagemModal alvo={cancelarAlvo} onClose={() => setCancelarAlvo(null)} onFeito={() => store.loadFromSheets()} />}

      <ChangePasswordModal isOpen={changePwdOpen} onClose={() => setChangePwdOpen(false)} tipo="hotel" userId={hotelCode || hotelName} />
    </div>
  );
}
