"use client";

import { avisarSeRecusada } from "@/lib/motoristaSessao";
import { TEXTO_SEM_ACESSO } from "@/lib/sessaoPainel";
import { corDeTexto } from "@/lib/coresTexto";
import React, { useState, useEffect, useMemo, useCallback } from "react";
import { useRouter } from "next/navigation";
import { useTripsStore } from "@/hooks/useTripsStore";
import TripCard from "@/components/driver/DriverTripCard";
import HistoricoTrocas from "@/components/admin/HistoricoTrocas";
import DriverNameplate from "@/components/driver/DriverNameplate";
import NoShowModal from "@/components/driver/NoShowModal";
import RestaurantsTab from "@/components/admin/RestaurantsTab";
import { EscalaBarra, EscalaJanelas } from "@/components/admin/Escala";
import { useEscala } from "@/hooks/useEscala";
import MarcarVolta, { BotaoMarcarVolta } from "@/components/admin/MarcarVolta";
import { useMarcarVolta } from "@/hooks/useMarcarVolta";
import { diaPt } from "@/lib/marcarVolta";
import EsperaControl from "@/components/admin/EsperaControl";
import ReferenciaCopiar from "@/components/admin/ReferenciaCopiar";
import SeloSemVoo from "@/components/shared/SeloSemVoo";
import SeloSite from "@/components/shared/SeloSite";
import ProcurarReferencia from "@/components/admin/ProcurarReferencia";
import { EquipaBotaoSessao } from "@/components/shared/EquipaBotao";
import { crachaParam } from "@/lib/cracha";
import CancelarViagemModal, { SeloDesfecho, type AlvoCancelar, type OpcaoCancelar } from "@/components/shared/CancelarViagem";
import type { TabType, HubViagem, TripService } from "@/lib/trips";
import {
  HUB_CENTRAL_URL,
  TAB_INFO,
  TEMPLATES,
  detectTipo,
  grupoTipo,
  resolveLanguage,
  cleanHora,
  getWhatsAppUrl,
  getSmsUrl,
  todayStr,
  dateToISO,
  isNoShowViagem,
  isCanceladaViagem,
  chaveMotorista,
  getSourceLabel,
} from "@/lib/trips";
import { validateLogin, getSession } from "@/lib/auth";
import PastilhaTopo from "@/components/admin/PastilhaTopo";
import ResumoDoDia from "@/components/admin/ResumoDoDia";
import { SEM_MOTORISTA, contarViagens, estadoDaViagem, motoristaDaViagem, nViagens, nomeEstado, quando, semRepetidas, type EstadoViagem } from "@/lib/contagem";
import { ChartColumn, PlaneLanding, Hotel, Map as IconeMapa, UtensilsCrossed, Car, Van, Briefcase, Gem, CircleHelp, CalendarDays, Flag, CircleX, Settings, Users, RotateCcw, Ban, Paperclip, Zap, Plane, Check, X, ChevronDown, ChevronLeft, ChevronRight, type LucideIcon } from "lucide-react";
import Icone from "@/components/shared/Icone";
import ChangePasswordModal from "@/components/shared/ChangePasswordModal";

/* ================================================================== */
/*  TAB DEFINITIONS                                                    */
/* ================================================================== */

// Ícones de traço (lucide) — os mesmos das pastilhas do topo (14/12/2026)
const TABS: { key: TabType; icon: LucideIcon; label: string; mobileLabel: string }[] = [
  { key: "dia",       icon: CalendarDays,    label: "Dia Completo",  mobileLabel: "Hoje" },
  { key: "chegadas",  icon: PlaneLanding,    label: "Chegadas",      mobileLabel: "Chegadas" },
  { key: "recolhas",  icon: Hotel,           label: "Recolhas",      mobileLabel: "Recolhas" },
  { key: "past",      icon: Flag,            label: "Passadas",      mobileLabel: "Passadas" },
  { key: "cancelled", icon: CircleX,         label: "Canceladas",    mobileLabel: "Canceladas" },
  { key: "restaurantes", icon: UtensilsCrossed, label: "Restaurantes", mobileLabel: "Restaur." },
];

/* ================================================================== */
/*  CLOCK HOOK                                                         */
/* ================================================================== */


/* ================================================================== */
/*  HELPERS                                                            */
/* ================================================================== */

function tabColor(key: TabType, active: boolean) {
  if (!active) return "";
  if (key === "chegadas") return "bg-[#D4A847]/10 text-txt-areia border-r-2 border-[#D4A847]";
  if (key === "recolhas") return "bg-[#8B9DAF]/10 text-txt-ardosia border-r-2 border-[#8B9DAF]";
  return "bg-hub-gold/10 text-hub-gold border-r-2 border-hub-gold";
}

function syncDot(status: string) {
  if (status === "online") return "bg-emerald-500";
  if (status === "loading") return "bg-amber-500 animate-pulse";
  return "bg-red-500";
}

function SemAcesso() {
  return (
    <div role="status" data-testid="sem-acesso" className="py-16 text-center">
      <p className="text-base font-semibold text-white">{TEXTO_SEM_ACESSO}</p>
      <p className="mt-1 text-sm text-texto-2">O seu acesso não dá para ver estas viagens. Fale com a gestão.</p>
    </div>
  );
}

/* ================================================================== */
/*  PAGE                                                               */
/* ================================================================== */

const BOTAO_DIA = "col-span-2 flex h-9 items-center justify-center gap-1.5 rounded-[6px] px-3 text-xs transition-colors";
const DIA_ATIVO = "bg-hub-gold/20 font-bold text-hub-gold hover:bg-hub-gold/30";
const DIA_OUTRO = "bg-zinc-800 text-zinc-300 hover:bg-zinc-700";

export default function TripsPage() {
  const store = useTripsStore();
  const router = useRouter();
  const [authChecked, setAuthChecked] = useState(false);
  const [changePwdOpen, setChangePwdOpen] = useState(false);
  const [adminName, setAdminName] = useState("");
  const [filtroTipo, setFiltroTipo] = useState("TODOS");

  // ── Pastilhas do topo do Plano do Dia (14/12/2026) ──
  // Os números são os FIXOS do dia (diaStats: todas menos canceladas); a lista de baixo filtra como antes
  const nRestaurante = store.diaStats.restaurante;
  const pastilhasTipo = [
    { key: "TODOS", nome: "Total", Icone: ChartColumn, n: store.diaStats.total, cor: "text-white" },
    { key: "CHEGADA", nome: "Chegadas", Icone: PlaneLanding, n: store.diaStats.chegadas, cor: "text-txt-areia" },
    { key: "RECOLHA", nome: "Recolhas", Icone: Hotel, n: store.diaStats.recolhas, cor: "text-txt-ardosia" },
    { key: "TOUR", nome: "Tours", Icone: IconeMapa, n: store.diaStats.tours, cor: "text-txt-cobre" },
    { key: "RESTAURANTE", nome: "Restaurante", Icone: UtensilsCrossed, n: nRestaurante, cor: "text-txt-lilas" },
  ];
  const pastilhasCategoria = [
    { key: "Sedan", nome: "Sedan", Icone: Car, n: store.diaStats.categorias.Sedan },
    { key: "MPV", nome: "MPV", Icone: Van, n: store.diaStats.categorias.MPV },
    { key: "Business", nome: "Business", Icone: Briefcase, n: store.diaStats.categorias.Business },
    { key: "Luxo", nome: "Luxo", Icone: Gem, n: store.diaStats.categorias.Luxo },
    { key: "Sem categoria", nome: "Sem categoria", Icone: CircleHelp, n: store.diaStats.categorias.semCategoria },
  ];
  // O filtro escolhido ficou a 0 (a pastilha escondeu-se): volta ao total
  const nDoFiltro = pastilhasTipo.find((c) => c.key === filtroTipo)?.n ?? 0;
  useEffect(() => {
    if (filtroTipo !== "TODOS" && nDoFiltro === 0) setFiltroTipo("TODOS");
  }, [filtroTipo, nDoFiltro]);

  // ── Filtros da lista (23/12): os números de cima são sempre os do dia inteiro; tocar numa parte mostra só essas viagens.
  // Tocar numa parte do resumo desliga os outros filtros (a lista tem o número que se tocou); as pastilhas de tipo e a
  // caixa dos motoristas juntam-se ao que estiver ligado. A faixa diz sempre o que está ligado e quantas são.
  const [filtroEstado, setFiltroEstado] = useState<EstadoViagem | "">("");
  const filtroMotorista = store.selectedDriver;
  const c = store.contagem;
  const diaTxt = quando(store.selectedDate, todayStr());
  const nomeMotorista = (chave: string) => chave === SEM_MOTORISTA ? "Sem motorista" : c.porMotorista.find((m) => m.chave === chave)?.nome ?? store.drivers.find((d) => chaveMotorista(d.name) === chave)?.name ?? chave;
  const limparFiltros = () => { setFiltroEstado(""); setFiltroTipo("TODOS"); store.filterDriver(""); };
  const soEstado = (e: EstadoViagem) => { const liga = filtroEstado !== e; limparFiltros(); if (liga) setFiltroEstado(e); };
  const soMotorista = (chave: string) => { const liga = filtroMotorista !== chave; limparFiltros(); if (liga) store.filterDriver(chave); };
  const filtrosLigados = [
    filtroEstado && nomeEstado(filtroEstado, 2),
    filtroMotorista && nomeMotorista(filtroMotorista),
    filtroTipo !== "TODOS" && pastilhasTipo.find((p) => p.key === filtroTipo)?.nome,
  ].filter(Boolean).join(" · ");
  // Sem filtro: como sempre (hoje, só as que faltam). Com filtro: todas as que ele apanha, também as já feitas
  const listaDoDia = !filtrosLigados ? store.diaActiveList : store.diaList.filter((v) => {
    const e = estadoDaViagem(v);
    if (filtroEstado ? e !== filtroEstado : e === "cancelada") return false;
    if (filtroMotorista && motoristaDaViagem(v) !== filtroMotorista) return false;
    return filtroTipo === "TODOS" || (filtroTipo === "RESTAURANTE" && (v.type || "").toUpperCase().includes("RESTAURANTE"))
      || grupoTipo(detectTipo(v.origin || "", v.flight || "", v.type, v.tipoViagem)) === filtroTipo;
  });
  const opcoesMotorista = [...new Set([...store.drivers.map((d) => chaveMotorista(d.name)), ...c.porMotorista.map((m) => m.chave), ...(filtroMotorista ? [filtroMotorista] : [])])].filter((k) => k && k !== SEM_MOTORISTA);

  // ── Auth guard ──
  useEffect(() => {
    const session = getSession();
    if (!session || session.role !== "admin") {
      router.replace("/login");
      return;
    }
    setAdminName(session.name);
    setAuthChecked(true);
  }, [router]);

  // Reset trip modal
  const [resetTrip, setResetTrip] = useState<HubViagem | null>(null);
  const [resetPwd, setResetPwd] = useState("");
  const [resetError, setResetError] = useState("");
  const [resetLoading, setResetLoading] = useState(false);
  const [resetToast, setResetToast] = useState("");

  const handleResetTrip = useCallback(async () => {
    if (!resetTrip || !resetPwd) return;
    setResetError("");
    setResetLoading(true);

    // Validate admin password via same GAS backend as login — use actual session name
    const session = getSession();
    const adminName = session?.name || "admin";
    const check = await validateLogin(adminName, resetPwd);
    if (!check.success) {
      setResetError("Senha incorrecta");
      setResetLoading(false);
      return;
    }

    // Send reset to GAS
    try {
      const url = `${HUB_CENTRAL_URL}?action=resetTrip&rowIndex=${encodeURIComponent(resetTrip.rowIndex || "")}&t=${Date.now()}${crachaParam()}`;
      const res = await fetch(url, { redirect: "follow" });
      const data = await res.json();
      if (avisarSeRecusada(data)) return;
      if (data.success) {
        setResetToast("Viagem reactivada com sucesso");
        setResetTrip(null);
        setResetPwd("");
        store.syncViagens(true);
        setTimeout(() => setResetToast(""), 3000);
      } else {
        setResetError(data.message || "Erro ao resetar");
      }
    } catch {
      setResetError("Erro de conexão");
    }
    setResetLoading(false);
  }, [resetTrip, resetPwd, store]);

  // Cancelar / No-show — uma só janela (CancelarViagemModal) para o botão do
  // cartão e para o «No-Show» das Passadas. A viagem nunca se apaga.
  const [cancelarAlvo, setCancelarAlvo] = useState<{ viagem: HubViagem; inicial?: OpcaoCancelar } | null>(null);
  const [proofOfferTrip, setProofOfferTrip] = useState<HubViagem | null>(null);
  const [proofModalTrip, setProofModalTrip] = useState<HubViagem | null>(null);
  // no-show acabado de marcar: oferecer as provas quando a janela fechar
  const [provasPendentes, setProvasPendentes] = useState<HubViagem | null>(null);

  const openCancelar = useCallback((viagem: HubViagem, inicial?: OpcaoCancelar) => {
    setCancelarAlvo({ viagem, inicial });
  }, []);

  const cancelarAlvoInfo = useMemo<AlvoCancelar | null>(() => cancelarAlvo && ({
    id: String(cancelarAlvo.viagem.id ?? ""),
    cliente: String(cancelarAlvo.viagem.client ?? ""),
    data: String(cancelarAlvo.viagem.date || cancelarAlvo.viagem.flightDate || ""),
    hora: cleanHora(String(cancelarAlvo.viagem.pickupTime ?? "")),
  }), [cancelarAlvo]);

  // 26/12: «Marcar volta». Gravada, a lista desse dia actualiza-se logo, se for a que está à vista
  const volta = useMarcarVolta((iso) => { if (diaPt(iso) === (store.selectedDate || todayStr())) void store.syncViagensSilent(); });
  const verDiaDaVolta = (iso: string) => { limparFiltros(); store.switchTab("dia"); store.loadDate(diaPt(iso)); };

  // 28/12: a escala do dia — ON/OFF e «Automático» (só esta página, que é só do papel admin)
  const escala = useEscala(store, authChecked ? adminName : "");

  // Local URL input
  const [urlInput, setUrlInput] = useState("");

  useEffect(() => {
    setUrlInput(store.hubViagensUrl);
  }, [store.hubViagensUrl]);

  // ── Dispatch handlers ──

  function handleDispatch(
    cardId: string,
    type: string,
    client: string,
    lang: string,
    origin: string,
    hora: string,
  ) {
    // Find the driver from diaList (overrides already applied)
    const viagem = store.diaList.find(
      (v) => (v.id ?? (v.client || "").replace(/\W/g, "")) === cardId,
    );
    const driver = viagem?.driver ?? "";
    if (!driver) {
      alert("Seleciona um motorista primeiro!");
      return;
    }
    const drvObj = store.drivers.find((d) => d.name === driver);
    if (!drvObj?.phone) {
      alert(driver + " n\u00E3o tem n\u00FAmero.");
      return;
    }
    const resolvedLang = resolveLanguage(lang);
    const templateType = type as "CHEGADA" | "RECOLHA";
    const fn = TEMPLATES[templateType]?.[resolvedLang] || TEMPLATES[templateType]?.EN;
    if (!fn) return;
    const txt = fn(driver, client, origin, cleanHora(hora));
    window.open(getWhatsAppUrl(drvObj.phone, txt), "_blank");
  }

  function handleClientMsg(
    cardId: string,
    type: string,
    client: string,
    lang: string,
    origin: string,
    hora: string,
    phone: string,
  ) {
    if (!phone) {
      alert("Cliente sem n\u00FAmero de telefone.");
      return;
    }
    const viagem = store.diaList.find(
      (v) => (v.id ?? (v.client || "").replace(/\W/g, "")) === cardId,
    );
    const driver = viagem?.driver ?? "";
    const resolvedLang = resolveLanguage(lang, phone);
    const templateType = type as "CHEGADA" | "RECOLHA";
    const fn = TEMPLATES[templateType]?.[resolvedLang] || TEMPLATES[templateType]?.EN;
    if (!fn) return;
    const txt = fn(driver || "o motorista", client, origin, cleanHora(hora));
    window.open(getWhatsAppUrl(phone, txt), "_blank");
  }

  function handleSmsMsg(
    cardId: string,
    type: string,
    client: string,
    lang: string,
    origin: string,
    hora: string,
    phone: string,
  ) {
    if (!phone) {
      alert("Cliente sem n\u00FAmero de telefone.");
      return;
    }
    const viagem = store.diaList.find(
      (v) => (v.id ?? (v.client || "").replace(/\W/g, "")) === cardId,
    );
    const driver = viagem?.driver ?? "";
    const resolvedLang = resolveLanguage(lang, phone);
    const templateType = type as "CHEGADA" | "RECOLHA";
    const fn = TEMPLATES[templateType]?.[resolvedLang] || TEMPLATES[templateType]?.EN;
    if (!fn) return;
    const txt = fn(driver || "o motorista", client, origin, cleanHora(hora));
    window.open(getSmsUrl(phone, txt), "_blank");
  }

  // ── Date navigation ──

  function shiftDate(days: number) {
    const current = store.selectedDate
      ? new Date(dateToISO(store.selectedDate))
      : new Date();
    current.setDate(current.getDate() + days);
    const dd = String(current.getDate()).padStart(2, "0");
    const mm = String(current.getMonth() + 1).padStart(2, "0");
    const yyyy = current.getFullYear();
    store.loadDate(`${dd}/${mm}/${yyyy}`);
  }

  function goToday() {
    store.loadDate(todayStr());
  }

  /* ================================================================ */
  /*  RENDER                                                           */
  /* ================================================================ */

  const info = TAB_INFO[store.currentTab];
  // Passadas de outra data: as canceladas não entram (ficam só em «Canceladas»)
  const pastPlano = semRepetidas(store.pastViagens).filter((v) => !isCanceladaViagem(v));

  if (!authChecked) {
    return (
      <div className="min-h-screen bg-[#0A0A0A] flex items-center justify-center">
        <div className="w-5 h-5 border-2 border-[#D4A017]/30 border-t-[#D4A017] rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-hub-black text-white font-mono">
      {/* ─── TOP BAR ─── */}
      <header className="fixed top-0 left-0 right-0 h-12 bg-hub-black-card border-b border-hub-gold/10 z-50 flex items-center justify-between px-4">
        {/* Logo */}
        <img src="/images/logo.png" alt="HUB Transfer" className="h-8 w-auto" />

        {/* Clock + Badges */}
        <div className="flex items-center gap-3">
          {/* Badges */}
          <span className="hidden sm:inline-flex items-center gap-1 bg-[#D4A847]/10 text-txt-areia text-xs font-bold px-2 py-0.5 rounded-full">
            <Icone de={PlaneLanding} /> {store.counts.chegadas}
          </span>
          <span className="hidden sm:inline-flex items-center gap-1 bg-[#8B9DAF]/10 text-txt-ardosia text-xs font-bold px-2 py-0.5 rounded-full">
            <Icone de={Hotel} /> {store.counts.recolhas}
          </span>
          {/* Last sync + dot silencioso */}
          <span className="text-xs text-texto-2 tabular-nums font-mono flex items-center gap-1.5">
            {store.backgroundRefreshing && (
              <span className="inline-flex items-center gap-1 whitespace-nowrap text-[10px] text-texto-2" role="status" data-testid="a-atualizar">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" aria-hidden />
                a atualizar…
              </span>
            )}
            {store.lastSyncTime ? `Sync: ${store.lastSyncTime}` : "Sync: --:--:--"}
          </span>
          <button onClick={() => setChangePwdOpen(true)} title="Alterar senha" aria-label="Alterar senha" className="text-texto-2 hover:text-[#D4A017] transition-colors p-1">
            <Icone de={Settings} tamanho={18} />
          </button>
        </div>
      </header>

      {/* ─── SIDEBAR (desktop) ─── */}
      <aside className="fixed left-0 top-12 bottom-0 w-56 bg-hub-black-card border-r border-hub-gold/10 hidden lg:flex flex-col z-40">
        {/* Tab buttons */}
        <nav className="flex-1 overflow-y-auto py-2">
          {TABS.map((tab) => (
            <button
              key={tab.key}
              onClick={() => store.switchTab(tab.key)}
              className={`w-full text-left px-4 py-3 font-mono text-sm hover:bg-hub-black-elevated transition-all flex items-center justify-between ${
                store.currentTab === tab.key
                  ? tabColor(tab.key, true)
                  : "text-texto-2"
              }`}
            >
              <span className="inline-flex items-center gap-2">
                <Icone de={tab.icon} /> {tab.label}
              </span>
              <span
                className={`text-xs px-1.5 py-0.5 rounded-full ${
                  store.currentTab === tab.key
                    ? "bg-white/10"
                    : "bg-zinc-800 text-texto-2"
                }`}
              >
                {store.counts[tab.key as keyof typeof store.counts] ?? 0}
              </span>
            </button>
          ))}
          {/* Partners link */}
          <a href="/admin/partners"
            className="w-full text-left px-4 py-3 font-mono text-sm text-texto-2 hover:bg-hub-black-elevated hover:text-[#F0D030] transition-all flex items-center gap-2 border-t border-[#2A2A2A] mt-1">
            <Icone de={Users} /> Parceiros
          </a>
        </nav>

        {/* Sync status */}
        <div className="border-t border-hub-gold/10 px-4 py-3 space-y-2 text-xs">
          {/* HUB Central */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className={`w-2 h-2 rounded-full ${syncDot(store.hubCentralSyncStatus)}`} />
              <span className="text-texto-2">HUB Central</span>
            </div>
            <button
              onClick={() => store.syncDrivers(true)}
              className="text-hub-gold hover:text-yellow-300 transition-colors"
              title="Sincronizar motoristas"
            >
              {"\u21BB"}
            </button>
          </div>
          <p className="text-texto-2 pl-4 truncate">{store.hubCentralSyncMsg}</p>

          {/* Viagens */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className={`w-2 h-2 rounded-full ${syncDot(store.hubViagensSyncStatus)}`} />
              <span className="text-texto-2">Viagens</span>
            </div>
            <button
              onClick={() => store.syncViagens(true)}
              className="text-hub-gold hover:text-yellow-300 transition-colors"
              title="Sincronizar viagens"
            >
              {"\u21BB"}
            </button>
          </div>
          <p className="text-texto-2 pl-4 truncate">{store.hubViagensSyncMsg}</p>

          {/* URL Config */}
          <div className="flex items-center justify-between pt-1">
            <span className="text-texto-2">Config GAS URL</span>
            <button
              onClick={store.toggleViagensConfig}
              className="text-texto-2 hover:text-hub-gold transition-colors"
              title="Configurar URL"
              aria-label="Configurar URL"
            >
              <Icone de={Settings} />
            </button>
          </div>
          {store.showViagensCfg && (
            <div className="flex gap-1 pt-1">
              <input
                type="url"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="https://script.google.com/..."
                className="flex-1 bg-zinc-900 border border-zinc-700 rounded px-2 py-1 text-xs text-white placeholder-zinc-600 focus:border-hub-gold focus:outline-none"
              />
              <button
                onClick={() => store.saveViagensUrl(urlInput)}
                className="bg-hub-gold/20 text-hub-gold px-2 py-1 rounded text-xs hover:bg-hub-gold/30 transition-colors"
              >
                OK
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* ─── CONTENT AREA ─── */}
      <main className="lg:ml-56 mt-12 pb-16 lg:pb-0">
        {/* Header */}
        <div className="px-4 sm:px-6 pt-4 pb-2">
          {/* Frente A: a equipa a trabalhar (ligada/desligada) — o mesmo botão do CRM da assistente */}
          {/* Frente A: a equipa a trabalhar + a pesquisa por referência (só o gestor: esta página é só do papel admin) */}
          <div className="mb-3 grid grid-cols-1 gap-3 lg:grid-cols-[auto_minmax(0,1fr)]">
            <EquipaBotaoSessao />
            <ProcurarReferencia />
          </div>
          <h1 className="text-lg font-bold text-white">{info.title}</h1>
          <p className="text-xs text-texto-2">{info.sub}</p>
        </div>


        {/* ── DIA TAB ── */}
        {store.currentTab === "dia" && (
          <div className="px-4 sm:px-6 space-y-3">
            {/* Enquanto a lista não chega não se diz «0 viagens» */}
            {!store.semAcesso && (store.diaList.length > 0 || store.hubViagensSyncStatus === "online") && (
              <ResumoDoDia contagem={c} quando={diaTxt} euros={store.diaPay} estado={filtroEstado} motorista={filtroMotorista}
                onEstado={soEstado} onMotorista={soMotorista} onTudo={limparFiltros} />
            )}

            {/* Pastilhas do topo (14/12/2026): ícones de traço (lucide-react) na cor do texto, dica com o nome.
                As que dão 0 ficam escondidas (o total fica sempre). Os totais por categoria do carro contam as
                mesmas viagens que os outros (as que estão por fazer); esta página é só do papel admin. */}
            <div className="flex gap-2 flex-wrap">
              {pastilhasTipo.filter((c) => c.key === "TODOS" || c.n > 0).map((c) => (
                <PastilhaTopo
                  key={c.key}
                  nome={c.nome}
                  Icone={c.Icone}
                  texto={String(c.n)}
                  testId={`filtro-tipo-${c.key}`}
                  ativa={filtroTipo === c.key}
                  onClick={() => setFiltroTipo(c.key)}
                  className={`text-xs px-3 py-1.5 rounded-full border transition-all cursor-pointer font-mono font-bold ${
                    filtroTipo === c.key
                      ? `border-hub-gold bg-hub-gold/10 ${c.cor}`
                      : "border-zinc-700 bg-[#16213e]/50 text-texto-2 hover:border-zinc-500"
                  }`}
                />
              ))}
              {pastilhasCategoria.filter((c) => c.n > 0).map((c) => (
                <PastilhaTopo
                  key={c.key}
                  nome={c.nome}
                  Icone={c.Icone}
                  texto={`${c.key} ${c.n}`}
                  testId={`total-categoria-${c.key}`}
                  className="text-xs px-3 py-1.5 rounded-full border border-zinc-700 bg-[#141414] text-zinc-200 font-mono font-bold"
                />
              ))}
            </div>

            {/* Filtros: todos com 36 px. Telemóvel: três, dois e o estado; computador largo (xl): uma só fila (desenho de 28/12) */}
            <div data-testid="filtros" className="grid grid-cols-6 gap-2 xl:flex xl:items-center">
              <button
                type="button"
                onClick={() => shiftDate(-1)}
                className={`${BOTAO_DIA} ${diaTxt === "ontem" ? DIA_ATIVO : DIA_OUTRO}`}
              >
                <ChevronLeft size={14} className="shrink-0" aria-hidden="true" /> Ontem
              </button>
              <button
                type="button"
                onClick={goToday}
                className={`${BOTAO_DIA} ${diaTxt === "hoje" ? DIA_ATIVO : DIA_OUTRO}`}
              >
                <CalendarDays size={14} className="shrink-0" aria-hidden="true" /> Hoje
              </button>
              <button
                type="button"
                onClick={() => shiftDate(1)}
                className={`${BOTAO_DIA} ${diaTxt === "amanhã" ? DIA_ATIVO : DIA_OUTRO}`}
              >
                Amanhã <ChevronRight size={14} className="shrink-0" aria-hidden="true" />
              </button>
              {/* 28/12: a altura é da caixa e não do campo — no iPhone o campo da data fazia-se 2 px mais alto do que a lista */}
              <div data-caixa className="col-span-3 flex h-9 min-w-0 items-center overflow-hidden rounded-[6px] border border-zinc-700 bg-zinc-900 focus-within:border-hub-gold xl:w-[144px]"><input
                type="date"
                aria-label="Dia"
                value={dateToISO(store.selectedDate || todayStr())}
                onChange={(e) => {
                  if (!e.target.value) return;
                  const [y, m, d] = e.target.value.split("-");
                  store.loadDate(`${d}/${m}/${y}`);
                }}
                className="m-0 h-[34px] w-full min-w-0 appearance-none border-0 bg-transparent px-3 py-0 text-xs leading-[34px] text-white [color-scheme:dark] focus:outline-none [&::-webkit-date-and-time-value]:m-0 [&::-webkit-date-and-time-value]:min-h-0 [&::-webkit-date-and-time-value]:text-left [&::-webkit-date-and-time-value]:leading-[34px]"
              /></div>
              <div data-caixa className="col-span-3 flex h-9 min-w-0 items-center overflow-hidden rounded-[6px] border border-zinc-700 bg-zinc-900 focus-within:border-hub-gold relative xl:w-[208px]"><select
                aria-label="Motorista"
                value={store.selectedDriver}
                onChange={(e) => store.filterDriver(e.target.value)}
                className="m-0 h-[34px] w-full min-w-0 appearance-none truncate border-0 bg-transparent py-0 pl-3 pr-8 text-xs leading-[34px] text-white focus:outline-none [&>option]:bg-zinc-900"
              >
                <option value="">Todos motoristas</option>
                {opcoesMotorista.map((k) => <option key={k} value={k}>{nomeMotorista(k)}</option>)}
                <option value={SEM_MOTORISTA}>Sem motorista</option>
              </select><ChevronDown size={14} className="pointer-events-none absolute right-2.5 shrink-0 text-texto-2" aria-hidden="true" /></div>
              <div className="col-span-6 flex min-w-0 items-center justify-between gap-4 xl:ml-auto">
                <span className="flex min-w-0 items-center gap-2 text-xs text-texto-2">
                  <span className={`size-2 shrink-0 rounded-full ${syncDot(store.hubViagensSyncStatus)}`} />
                  <span className="truncate">{store.hubViagensSyncMsg}</span>
                </span>
                <button
                  type="button"
                  onClick={() => store.syncViagens(true)}
                  className="flex h-9 shrink-0 items-center rounded-[6px] bg-hub-gold/20 px-3 text-xs text-hub-gold transition-colors hover:bg-hub-gold/30"
                >
                  Sincronizar
                </button>
              </div>
            </div>

            {!store.semAcesso && <EscalaBarra escala={escala} />}

            {/* O que a lista mostra, quando não é o dia inteiro */}
            {!store.semAcesso && (filtrosLigados ? (
              <div role="status" data-testid="filtro-ligado" className="flex items-center justify-between gap-3 rounded-lg border border-hub-gold bg-hub-gold/10 px-3 py-2 text-xs text-white">
                <span>
                  <b className="text-hub-gold">Filtro ligado:</b> {filtrosLigados}.{" "}
                  {filtroEstado === "cancelada" ? <>{nViagens(listaDoDia.length)}, fora do total de {c.total}.</> : <>Só {listaDoDia.length} de {nViagens(c.total)} {diaTxt === "hoje" ? "de hoje" : diaTxt === "amanhã" ? "de amanhã" : diaTxt === "ontem" ? "de ontem" : `de ${diaTxt.slice(3)}`}.</>}
                </span>
                <button type="button" onClick={limparFiltros} className="min-h-[36px] shrink-0 font-bold text-hub-gold underline underline-offset-2">Tirar filtro</button>
              </div>
            ) : listaDoDia.length > 0 && listaDoDia.length < c.total && (
              <p data-testid="lista-faltam" className="text-xs text-texto-2">Na lista: só as que faltam ({listaDoDia.length} de {c.total}).</p>
            ))}

            {/* Timeline / Cards */}
            <div className="space-y-2 pb-4">
              {(() => {
                const filtered = listaDoDia;
                if (store.semAcesso) return <SemAcesso />;
                if (c.total === 0 && filtered.length === 0) return (
                  <div className="text-center py-16">
                    <div className="mb-3 flex justify-center text-texto-2"><Icone de={CalendarDays} tamanho={32} /></div>
                    <p className="text-texto-2 text-sm">Nenhuma viagem para esta data</p>
                    {store.diaCanceladaList.length > 0 && (
                      <p className="text-texto-2 text-xs mt-1">{store.diaCanceladaList.length} cancelada(s) em «Canceladas»</p>
                    )}
                  </div>
                );
                if (filtered.length === 0) return (
                  <div className="text-center py-10">
                    <p className="text-texto-2 text-sm">{!filtrosLigados ? "Não falta nenhuma viagem" : "Nenhuma viagem com este filtro"}</p>
                  </div>
                );
                return filtered.map((viagem) => (
                  <TripCard
                    key={viagem.id || (viagem.client || "x").replace(/\W/g, "")}
                    viagem={viagem}
                    drivers={store.drivers}
                    onSetDriver={escala.escolherAMao}
                    extraGestor={<><HistoricoTrocas historico={viagem.historico} diaDoCartao={viagem.date || store.selectedDate || ""} />{!isCanceladaViagem(viagem) && <BotaoMarcarVolta onClick={() => volta.abrir(viagem)} />}</>}
                    onDarBaixa={store.darBaixa}
                    onNoShow={store.markNoShow}
                    onDispatch={handleDispatch}
                    onClientMsg={handleClientMsg}
                    onSmsMsg={handleSmsMsg}
                    onShowNameplate={store.showNameplate}
                    onRefresh={store.syncViagensSilent}
                    onCancelar={openCancelar}
                    mode="admin"
                    isHistorical={!store.isViewingToday || !!filtrosLigados}
                  />
                ));
              })()}
            </div>
          </div>
        )}

        {/* ── PAST TAB — completed hubViagens ── */}
        {store.currentTab === "past" && (
          <div className="px-4 sm:px-6 space-y-3 pb-4">
            {/* Date picker for past viagens */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-texto-2 font-mono">Consultar data:</span>
              <input
                type="date"
                value={store.pastDate ? dateToISO(store.pastDate) : ""}
                onChange={(e) => {
                  if (!e.target.value) return;
                  const [y, m, d] = e.target.value.split("-");
                  store.loadPastDate(`${d}/${m}/${y}`);
                }}
                className="bg-zinc-900 border border-zinc-700 rounded px-2 py-1.5 text-xs text-white focus:border-hub-gold focus:outline-none"
              />
              {store.pastLoading && <span className="text-xs text-hub-gold animate-pulse font-mono">A carregar...</span>}
              {store.pastDate && !store.pastLoading && (
                <span className="text-xs text-texto-2 font-mono">
                  {nViagens(contarViagens(store.pastViagens).total)} em {store.pastDate}
                </span>
              )}
            </div>

            {/* Today's completed viagens */}
            {store.diaDoneList.length > 0 && !store.pastDate && (
              <>
                <p className="text-[10px] text-texto-2 uppercase tracking-wider font-mono">Concluídas hoje</p>
                {store.diaDoneList.map((viagem) => {
                  const vId = viagem.id || (viagem.client || "x").replace(/\W/g, "");
                  const tipo = detectTipo(viagem.origin || "", viagem.flight || "", viagem.type, viagem.tipoViagem);
                  const hora = cleanHora(viagem.pickupTime || "");
                  const typeColor = tipo === "CHEGADA" ? "#D4A847" : tipo === "RECOLHA" ? "#8B9DAF" : tipo === "TRANSFER" ? "#2DD4BF" : "#C17E4A";
                  return (
                    <div key={vId}
                      className="bg-hub-black-card border border-hub-gold/5 rounded-lg px-4 py-3 flex flex-wrap items-center gap-x-3 gap-y-1 opacity-60"
                      style={{ borderLeftWidth: "3px", borderLeftColor: typeColor }}>
                      <span className="font-mono text-sm font-bold text-texto-2">{hora}</span>
                      <div className="flex-1 min-w-[9rem]">
                        <p className="text-sm text-zinc-300 truncate">{viagem.client}</p>
                        {viagem.driver && <p className="text-[10px] text-texto-2 truncate">{viagem.driver}</p>}
                      </div>
                      {/* a referência numa linha própria, de largura inteira, por baixo da linha (só gestor) */}
                      <ReferenciaCopiar referencia={viagem.referencia} voo={viagem.flight} className="order-last basis-full text-[10px]" />
                      <SeloSemVoo semVoo={viagem.semVoo} gestor />
                      <SeloSite referencia={viagem.referencia} />
                      <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded" style={{ backgroundColor: `${typeColor}1A`, color: corDeTexto(typeColor) }}>{tipo}</span>
                      <EsperaControl viagem={viagem} onRefresh={store.syncViagensSilent} variant="row" />
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#22C55E]/10 text-txt-verde">CONCLUÍDA</span>
                      <button onClick={() => { setResetTrip(viagem); setResetPwd(""); setResetError(""); }}
                        className="text-[10px] font-mono bg-zinc-800 border border-zinc-700 text-texto-2 hover:text-amber-400 hover:border-amber-400/30 px-2 py-0.5 rounded cursor-pointer transition-colors">
                        <span className="inline-flex items-center gap-1"><Icone de={RotateCcw} /> Reactivar</span>
                      </button>
                      <BotaoMarcarVolta linha onClick={() => volta.abrir(viagem)} />
                      <button onClick={() => openCancelar(viagem, "noshow")}
                        className="text-[10px] font-mono bg-zinc-800 border border-zinc-700 text-texto-2 hover:text-red-400 hover:border-red-400/30 px-2 py-0.5 rounded cursor-pointer transition-colors">
                        <span className="inline-flex items-center gap-1"><Icone de={Ban} /> No-Show</span>
                      </button>
                    </div>
                  );
                })}
              </>
            )}

            {/* Fetched past viagens for selected date */}
            {store.pastDate && !store.pastLoading && (
              <>
                {store.semAcesso ? (
                  <SemAcesso />
                ) : pastPlano.length === 0 ? (
                  <div className="text-center py-10">
                    <p className="text-texto-2 text-sm">Nenhuma viagem para {store.pastDate}</p>
                  </div>
                ) : (
                  pastPlano.map((viagem) => {
                    const vId = viagem.id || (viagem.client || "x").replace(/\W/g, "");
                    const tipo = detectTipo(viagem.origin || "", viagem.flight || "", viagem.type, viagem.tipoViagem);
                    const hora = cleanHora(viagem.pickupTime || "");
                    const typeColor = tipo === "CHEGADA" ? "#D4A847" : tipo === "RECOLHA" ? "#8B9DAF" : tipo === "TRANSFER" ? "#2DD4BF" : "#C17E4A";
                    const cancelada = isCanceladaViagem(viagem);
                    const noShow = !cancelada && isNoShowViagem(viagem);
                    const isDone = !noShow && !cancelada && (viagem.concluida || viagem.status === "CONCLUIDA" || viagem.status === "FINALIZOU");
                    return (
                      <div key={vId}
                        className={`bg-hub-black-card border border-hub-gold/5 rounded-lg px-4 py-3 flex flex-wrap items-center gap-x-3 gap-y-1 ${isDone || noShow ? "opacity-60" : ""}`}
                        style={{ borderLeftWidth: "3px", borderLeftColor: noShow ? "#7F1D1D" : typeColor, ...(noShow ? { filter: "grayscale(0.55)" } : {}) }}>
                        <span className="font-mono text-sm font-bold text-texto-2">{hora}</span>
                        <div className="flex-1 min-w-[9rem]">
                          <p className="text-sm text-zinc-300 truncate">{viagem.client}</p>
                          {viagem.driver && <p className="text-[10px] text-texto-2 truncate">{viagem.driver}</p>}
                        </div>
                        {/* a referência numa linha própria, de largura inteira, por baixo da linha (só gestor) */}
                        <ReferenciaCopiar referencia={viagem.referencia} voo={viagem.flight} className="order-last basis-full text-[10px]" />
                        <SeloSemVoo semVoo={viagem.semVoo} gestor />
                        <SeloSite referencia={viagem.referencia} />
                        <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded" style={{ backgroundColor: `${typeColor}1A`, color: corDeTexto(typeColor) }}>{tipo}</span>
                        <EsperaControl viagem={viagem} onRefresh={() => store.loadPastDate(store.pastDate)} variant="row" />
                        {cancelada && <SeloDesfecho desfecho="cancelada" />}
                        {noShow && <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#7F1D1D]/50 text-txt-vermelho inline-flex items-center gap-1"><Icone de={Ban} /> Cliente não compareceu</span>}
                        {isDone && <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#22C55E]/10 text-txt-verde">CONCLUÍDA</span>}
                        <button onClick={() => { setResetTrip(viagem); setResetPwd(""); setResetError(""); }}
                          className="text-[10px] font-mono bg-zinc-800 border border-zinc-700 text-texto-2 hover:text-amber-400 hover:border-amber-400/30 px-2 py-0.5 rounded cursor-pointer transition-colors">
                          <span className="inline-flex items-center gap-1"><Icone de={RotateCcw} /> Reactivar</span>
                        </button>
                        {!noShow && !cancelada && <BotaoMarcarVolta linha onClick={() => volta.abrir(viagem)} />}
                        {!noShow && !cancelada && (
                          <button onClick={() => openCancelar(viagem, "noshow")}
                            className="text-[10px] font-mono bg-zinc-800 border border-zinc-700 text-texto-2 hover:text-red-400 hover:border-red-400/30 px-2 py-0.5 rounded cursor-pointer transition-colors">
                            <span className="inline-flex items-center gap-1"><Icone de={Ban} /> No-Show</span>
                          </button>
                        )}
                      </div>
                    );
                  })
                )}
              </>
            )}

            {/* Empty state when no date selected and no done today */}
            {!store.pastDate && store.diaDoneList.length === 0 && (
              <div className="text-center py-10">
                <div className="mb-3 flex justify-center text-texto-2"><Icone de={Flag} tamanho={32} /></div>
                <p className="text-texto-2 text-sm">Seleccione uma data para consultar viagens passadas</p>
              </div>
            )}
          </div>
        )}

        {/* ── CANCELLED TAB — canceladas (fora do plano e das contas) + no-shows ── */}
        {store.currentTab === "cancelled" && (
          <div className="px-4 sm:px-6 space-y-2 pb-4">
            {store.semAcesso ? (
              <SemAcesso />
            ) : store.diaCanceladaList.length === 0 && store.diaNoShowList.length === 0 ? (
              <div className="text-center py-16">
                <div className="mb-3 flex justify-center text-texto-2"><Icone de={CircleX} tamanho={32} /></div>
                <p className="text-texto-2 text-sm">Nenhuma viagem cancelada / no-show</p>
              </div>
            ) : (
              [...store.diaCanceladaList, ...store.diaNoShowList].map((viagem, i) => {
                const vId = viagem.id || (viagem.client || "x").replace(/\W/g, "");
                const tipo = detectTipo(viagem.origin || "", viagem.flight || "", viagem.type, viagem.tipoViagem);
                const hora = cleanHora(viagem.pickupTime || "");
                const typeColor = tipo === "CHEGADA" ? "#D4A847" : tipo === "RECOLHA" ? "#8B9DAF" : tipo === "TRANSFER" ? "#2DD4BF" : "#C17E4A";
                const cancelada = isCanceladaViagem(viagem);
                const nCanc = store.diaCanceladaList.length;
                return (
                  <React.Fragment key={vId}>
                  {(i === 0 || i === nCanc) && (
                    <p className="pt-1 text-xs text-texto-2">{i < nCanc ? `${c.canceladas} ${nomeEstado("cancelada", c.canceladas)}, fora do total` : `${c.porEstado.noshow} no-show, dentro do total`}</p>
                  )}
                  <div
                    className="bg-hub-black-card border border-hub-gold/5 rounded-lg px-4 py-3 flex flex-wrap items-center gap-x-3 gap-y-1 opacity-60"
                    style={{ borderLeftWidth: "3px", borderLeftColor: cancelada ? "#990000" : "#EF4444" }}
                  >
                    <span className="font-mono text-sm font-bold text-texto-2">{hora}</span>
                    <div className="flex-1 min-w-[9rem]">
                      <p className={`text-sm text-zinc-300 truncate ${cancelada ? "line-through" : ""}`}>{viagem.client}</p>
                      {viagem.driver && (
                        <p className="text-[10px] text-texto-2 truncate">{viagem.driver}</p>
                      )}
                    </div>
                    {/* a referência numa linha própria, de largura inteira, por baixo da linha (só gestor) */}
                    <ReferenciaCopiar referencia={viagem.referencia} voo={viagem.flight} className="order-last basis-full text-[10px]" />
                    <SeloSemVoo semVoo={viagem.semVoo} gestor />
                    <SeloSite referencia={viagem.referencia} />
                    <span className="text-[10px] font-bold font-mono text-texto-2">{getSourceLabel(viagem)}</span>
                    <span
                      className="text-[10px] font-bold uppercase px-2 py-0.5 rounded"
                      style={{ backgroundColor: `${typeColor}1A`, color: corDeTexto(typeColor) }}
                    >
                      {tipo}
                    </span>
                    {cancelada ? (
                      <SeloDesfecho desfecho="cancelada" />
                    ) : (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#EF4444]/10 text-txt-vermelho">
                        NO-SHOW
                      </span>
                    )}
                  </div>
                  </React.Fragment>
                );
              })
            )}
          </div>
        )}

        {/* ── OTHER TABS (chegadas, recolhas) ── */}
        {store.currentTab !== "dia" && store.currentTab !== "past" && store.currentTab !== "cancelled" && (
          <div className="px-4 sm:px-6 space-y-3 pb-4">
            {store.semAcesso && (store.currentList as TripService[]).length === 0 ? (
              <SemAcesso />
            ) : (store.currentList as TripService[]).length === 0 ? (
              <div className="text-center py-16">
                <div className="mb-3 flex justify-center text-texto-2"><Icone de={Zap} tamanho={32} /></div>
                <p className="text-texto-2 text-sm">Nenhuma viagem activa</p>
              </div>
            ) : (
              (store.currentList as TripService[]).map((s) => (
                <div
                  key={s.id}
                  className="bg-hub-black-card border border-hub-gold/5 rounded-lg p-4 space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span
                        className={`text-xs font-bold uppercase px-2 py-0.5 rounded ${
                          s.type === "CHEGADA"
                            ? "bg-[#D4A847]/10 text-txt-areia"
                            : s.type === "RECOLHA"
                              ? "bg-[#8B9DAF]/10 text-txt-ardosia"
                              : "bg-[#C17E4A]/10 text-txt-cobre"
                        }`}
                      >
                        {(s.type || "").toUpperCase()}
                      </span>
                      <span className="text-sm font-bold text-white">{s.client || "—"}</span>
                    </div>
                    <span className="text-xs text-texto-2">{s.pickupTime || ""}</span>
                  </div>
                  <div className="text-xs text-texto-2">
                    {s.origin || "—"} → {s.destination || "—"}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {s.flightNumber && (
                      <span className="text-[10px] text-texto-2 bg-zinc-800 px-2 py-0.5 rounded inline-flex items-center gap-1"><Icone de={Plane} /> {s.flightNumber}</span>
                    )}
                    {s.assignedDriver && (
                      <span className="text-[10px] text-hub-gold bg-hub-gold/10 px-2 py-0.5 rounded">{s.assignedDriver}</span>
                    )}
                    <div className="ml-auto flex gap-1">
                      <button onClick={() => store.markDone(s.id)}
                        className="text-[10px] bg-emerald-500/10 text-emerald-400 px-2 py-1 rounded hover:bg-emerald-500/20 transition-colors">
                        <span className="inline-flex items-center gap-1"><Icone de={Check} /> Done</span>
                      </button>
                      <button onClick={() => store.markCancelled(s.id)}
                        className="text-[10px] bg-red-500/10 text-txt-vermelho px-2 py-1 rounded hover:bg-red-500/20 transition-colors" aria-label="Cancelar">
                        <Icone de={X} />
                      </button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* ── RESTAURANTES TAB ── */}
        {store.currentTab === "restaurantes" && <RestaurantsTab />}
      </main>

      {/* ─── MOBILE BOTTOM BAR ─── */}
      <nav className="fixed bottom-0 left-0 right-0 h-14 bg-hub-black-card border-t border-hub-gold/10 lg:hidden flex items-center z-50 overflow-x-auto">
        {TABS.map((tab) => (
          <button
            key={tab.key}
            onClick={() => store.switchTab(tab.key)}
            className={`flex-auto flex flex-col items-center justify-center px-0.5 h-full text-xs transition-all ${
              store.currentTab === tab.key
                ? "text-hub-gold"
                : "text-texto-2 hover:text-zinc-300"
            }`}
          >
            <Icone de={tab.icon} tamanho={18} />
            <span className="text-[10px] mt-0.5">{tab.mobileLabel}</span>
          </button>
        ))}
      </nav>

      {/* ─── NAMEPLATE OVERLAY ─── */}
      <DriverNameplate
        isOpen={store.nameplateOpen}
        name={store.nameplateName}
        destination={store.nameplateDestination}
        onClose={store.closeNameplate}
      />

      {/* ─── RESET TRIP MODAL ─── */}
      {resetTrip && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4" style={{ background: "rgba(0,0,0,0.8)" }}
          onClick={() => setResetTrip(null)}>
          <div className="w-full max-w-sm bg-[#1A1A1A] border border-[#2A2A2A] rounded-xl p-5 space-y-4" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-base font-bold text-amber-400 flex items-center gap-2"><Icone de={RotateCcw} /> Reactivar viagem</h3>
            <p className="text-xs text-texto-2">
              <span className="text-white font-semibold">{resetTrip.client}</span> — {cleanHora(resetTrip.pickupTime || "")} — {resetTrip.flight || "sem voo"}
            </p>
            <p className="text-xs text-texto-2">Insira a senha de administrador para confirmar.</p>
            <input
              type="password"
              value={resetPwd}
              onChange={(e) => { setResetPwd(e.target.value); setResetError(""); }}
              placeholder="Senha admin"
              autoFocus
              className="w-full h-10 bg-[#0A0A0A] border border-amber-500/30 rounded-lg px-3 text-sm text-white placeholder-zinc-600 focus:outline-none focus:border-amber-500 font-mono"
              onKeyDown={(e) => { if (e.key === "Enter") handleResetTrip(); }}
            />
            {resetError && <p className="text-xs text-txt-vermelho font-mono">{resetError}</p>}
            <div className="flex gap-2">
              <button onClick={handleResetTrip} disabled={resetLoading || !resetPwd}
                className="flex-1 h-9 bg-amber-500/20 text-amber-400 font-bold text-sm rounded-lg hover:bg-amber-500/30 disabled:opacity-50 cursor-pointer transition-colors">
                {resetLoading ? "A verificar..." : "Confirmar"}
              </button>
              <button onClick={() => setResetTrip(null)}
                className="h-9 px-4 bg-zinc-800 text-texto-2 text-sm rounded-lg hover:text-white cursor-pointer transition-colors">
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* A troca de motorista que o backend recusou (já desfeita no cartão) */}
      {store.avisoTroca && (
        <div role="alert" data-testid="aviso-troca" className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[9999] max-w-[92vw] flex items-center gap-3 bg-[#1A1414] border border-[#F4CCCC]/50 text-[#F4CCCC] text-sm font-semibold px-4 py-3 rounded-lg shadow-lg">
          <span>{store.avisoTroca}</span>
          <button type="button" onClick={store.limparAvisoTroca} className="shrink-0 underline text-white">Fechar</button>
        </div>
      )}

      {/* Toast */}
      {resetToast && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[9999] bg-[#22C55E] text-black text-sm font-bold px-5 py-2.5 rounded-lg shadow-lg">
          {resetToast}
        </div>
      )}

      {/* ─── ESCALA: ESCOLHER, PROGRESSO E RESUMO (28/12) ─── */}
      <EscalaJanelas escala={escala} />

      {/* ─── MARCAR VOLTA (26/12) ─── */}
      <MarcarVolta volta={volta} onVerDia={verDiaDaVolta} />

      {/* ─── CANCELAR / NO-SHOW ─── */}
      <CancelarViagemModal
        alvo={cancelarAlvoInfo}
        inicial={cancelarAlvo?.inicial}
        onClose={() => {
          setCancelarAlvo(null);
          if (provasPendentes) { setProofOfferTrip(provasPendentes); setProvasPendentes(null); }
        }}
        onFeito={(r, opcao) => {
          store.syncViagensSilent();
          // no-show novo: oferecer as provas ao fechar, como no fluxo antigo
          if (opcao === "noshow" && r.ok && !r.jaEstava && cancelarAlvo) setProvasPendentes(cancelarAlvo.viagem);
        }}
      />

      {/* ─── MARCAR NO-SHOW: OFERECER PROVAS ─── */}
      {proofOfferTrip && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4" style={{ background: "rgba(0,0,0,0.8)" }}
          onClick={() => setProofOfferTrip(null)}>
          <div className="w-full max-w-sm bg-[#1A1A1A] border border-[#2A2A2A] rounded-xl p-5 space-y-4" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-base font-bold text-white flex items-center gap-2"><Icone de={Paperclip} /> Anexar provas agora?</h3>
            <p className="text-xs text-texto-2">
              Provas do no-show de <span className="text-white font-semibold">{String(proofOfferTrip.client ?? "")}</span> — chamadas, mensagens, foto no local, horário do voo.
            </p>
            <div className="flex gap-2">
              <button onClick={() => setProofOfferTrip(null)}
                className="flex-1 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 py-2.5 rounded-lg text-sm font-mono transition-colors">Agora não</button>
              <button onClick={() => { setProofModalTrip(proofOfferTrip); setProofOfferTrip(null); }}
                className="flex-1 bg-[#EF4444]/10 hover:bg-[#EF4444]/30 text-txt-vermelho py-2.5 rounded-lg text-sm font-mono font-bold transition-colors">
                <span className="inline-flex items-center gap-1.5"><Icone de={Paperclip} /> Anexar provas</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── MODAL DE PROVAS (reutiliza o fluxo do /driver) ─── */}
      {proofModalTrip && (
        <NoShowModal
          isOpen
          tripId={String(proofModalTrip.id ?? "")}
          clientName={String(proofModalTrip.client ?? "")}
          driverName={String(proofModalTrip.driver ?? "")}
          gasUrl={HUB_CENTRAL_URL}
          date={String(proofModalTrip.date || proofModalTrip.flightDate || "")}
          onClose={() => setProofModalTrip(null)}
          onSubmit={() => { setProofModalTrip(null); store.syncViagens(true); }}
        />
      )}

      <ChangePasswordModal isOpen={changePwdOpen} onClose={() => setChangePwdOpen(false)} tipo="admin" userId={adminName} />
    </div>
  );
}
