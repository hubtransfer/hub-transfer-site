"use client";

import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { lerDia, guardarDia, pedidoUnico, diaSeguinte } from "@/lib/listaDoDia";
import { crachaPara, getSession } from "@/lib/auth";
import { SessaoRecusadaErro, avisarSeRecusada } from "@/lib/motoristaSessao";
import { SemAcessoErro, TEXTO_SEM_ACESSO, conferirLista } from "@/lib/sessaoPainel";
import { crachaCampo, crachaParam } from "@/lib/cracha";
import type {
  TripService,
  HubViagem,
  Driver,
  TabType,
  ServicesState,
} from "@/lib/trips";
import {
  HUB_CENTRAL_URL,
  DRIVERS_FALLBACK,
  TAB_INFO,
  detectTipo,
  grupoTipo,
  calcDriverPrice,
  todayStr,
  isCanceladaViagem,
  ordenarViagensPelaHora,
  dateToISO,
} from "@/lib/trips";
import { contarCategorias } from "@/lib/rotuloViagem";
import { SEM_MOTORISTA, contarViagens, estadoDaViagem, motoristaDaViagem, semRepetidas, type Contagem } from "@/lib/contagem";

// ─── LocalStorage Keys ───
const LS_VIAGENS_URL = "hub_viagens_url";
const LS_LAST_SYNC = "hub_viagens_last_sync";
const LS_ADMIN_VIAGENS_CACHE = "hub_admin_viagens_cache";
const DIA_GUARDADO_MS = 24 * 60 * 60 * 1000;   // a lista guardada de um dia mostra-se até 24 h (e actualiza-se sempre por trás)
/** Sem sinal de mudança, a lista pede-se na mesma ao fim disto: há mudanças (à mão na folha, por exemplo) que não dão sinal */
const LISTA_VELHA_MS = 5 * 60 * 1000;
const LS_ADMIN_DRIVERS_CACHE = "hub_admin_drivers_cache";

/** O pedido da troca. 14/12: o id da viagem vai junto — o backend procura-a pela coluna A e não escreve na linha errada se ela mudou de sítio */
const urlTroca = (base: string, rowIndex: string, id: string, driver: string) =>
  `${base}?action=trocarMotorista&rowIndex=${encodeURIComponent(rowIndex)}${id ? `&id=${encodeURIComponent(id)}` : ""}&motorista=${encodeURIComponent(driver)}&t=${ts()}${crachaPara(base)}`;

// ─── Cache TTL ───
const CACHE_FRESH = 2 * 60 * 1000;   // <2 min: use cache directly, no fetch
const CACHE_STALE = 5 * 60 * 1000;   // 2-5 min: show cache + background fetch
// >5 min: show skeleton + fetch

interface CacheRecord<T> { data: T; ts: number; date?: string }

function readCache<T>(key: string, dateKey?: string): { data: T; ageMs: number } | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const c: CacheRecord<T> = JSON.parse(raw);
    if (dateKey && c.date !== dateKey) return null;
    return { data: c.data, ageMs: Date.now() - c.ts };
  } catch { return null; }
}

function writeCache<T>(key: string, data: T, dateKey?: string): void {
  try {
    const c: CacheRecord<T> = { data, ts: Date.now(), date: dateKey };
    localStorage.setItem(key, JSON.stringify(c));
  } catch { /* storage full */ }
}

// ─── Sync Status ───
type SyncStatus = "online" | "offline" | "loading";

// ─── Dia Stats ───
interface DiaStats {
  total: number;
  chegadas: number;
  recolhas: number;
  tours: number;
  restaurante: number;
  /** Totais por categoria do carro (Sedan inclui as viagens sem categoria conhecida — o backend dá-as como Sedan) */
  categorias: ReturnType<typeof contarCategorias>;
}

// ─── Tab Counts ───
interface TabCounts {
  current: number;
  chegadas: number;
  recolhas: number;
  past: number;
  cancelled: number;
  dia: number;
}

// ─── Store Return Type ───
/** semResposta: não se sabe se ficou gravada */
export type RespostaTroca = { ok: boolean; motivo: string; semResposta?: boolean };
/** 28/12: a resposta do escalaGravar, cartão a cartão; «desconhecida» = o servidor no ar ainda não tem esta acção e não gravou nada */
export type RespostaVarias = "desconhecida" | Record<string, RespostaTroca>;

interface TripsStore {
  // Core data
  services: ServicesState;
  hubViagens: HubViagem[];
  drivers: Driver[];

  // UI state
  currentTab: TabType;
  selectedDate: string;
  selectedDriver: string;
  nameplateOpen: boolean;
  nameplateName: string;
  nameplateDestination: string;

  // Sync state
  hubViagensSyncStatus: SyncStatus;
  hubViagensSyncMsg: string;
  hubCentralSyncStatus: SyncStatus;
  hubCentralSyncMsg: string;
  hubCentralInfo: string;
  lastSyncTime: string;
  backgroundRefreshing: boolean;

  // Config
  hubViagensUrl: string;
  showViagensCfg: boolean;

  // Computed
  counts: TabCounts;
  currentList: TripService[] | HubViagem[];
  diaList: HubViagem[];
  diaActiveList: HubViagem[];
  diaDoneList: HubViagem[];
  diaNoShowList: HubViagem[];
  diaCanceladaList: HubViagem[];
  isViewingToday: boolean;
  diaStats: DiaStats;
  /** A contagem do dia inteiro (sem filtros): src/lib/contagem.ts */
  contagem: Contagem;
  /** O valor de cada motorista (pela chave dele): só as viagens que contam */
  diaPay: Record<string, number>;

  // Tab Navigation
  switchTab: (tab: TabType) => void;

  // Service Actions
  addService: (data: Partial<TripService>) => void;
  markDone: (id: number) => void;
  markCancelled: (id: number) => void;
  restoreService: (id: number, from: "past" | "cancelled") => void;
  removeService: (id: number, from: "past" | "cancelled") => void;
  setDriverFor: (id: number, driver: string) => void;
  setPlatformFor: (id: number, platform: string) => void;

  // Dia View Actions
  loadDate: (dateStr: string) => void;
  filterDriver: (name: string) => void;
  diaSetDriver: (cardId: string, driver: string) => void;
  /** A mensagem do backend quando recusa uma troca (a troca já foi desfeita no cartão); "" quando não há */
  avisoTroca: string;
  limparAvisoTroca: () => void;
  /** 28/12, a escala automática: dá o motorista e espera pela resposta; recusada ou sem resposta, o cartão volta ao que estava */
  darMotorista: (viagem: HubViagem, driver: string) => Promise<RespostaTroca>;
  /** 28/12: o mesmo, várias viagens do mesmo dia num só pedido */
  darVarias: (dia: string, dar: { v: HubViagem; motorista: string }[]) => Promise<RespostaVarias>;
  /** Lê já as viagens desse dia (com as trocas acabadas de fazer aqui); null se não se conseguir */
  lerDiaAgora: (dia: string) => Promise<HubViagem[] | null>;
  /** As viagens de um dia sem mexer no ecrã nem na memória do aparelho; null se falhar */
  espreitarDia: (dia: string) => Promise<HubViagem[] | null>;
  /** A última lista guardada desse dia, sem ir ao servidor */
  diaGuardado: (dia: string) => HubViagem[];
  /** A viagem como está agora no cartão, se a lista dela estiver no ecrã */
  viagemAgora: (cardId: string) => HubViagem | undefined;
  darBaixa: (id: string, rowIndex: string, cardId: string) => Promise<void>;
  markNoShow: (cardId: string) => void;
  removeViagem: (id: string) => void;

  // Past View
  pastViagens: HubViagem[];
  pastDate: string;
  pastLoading: boolean;
  loadPastDate: (dateStr: string) => void;

  // Nameplate
  showNameplate: (name: string, destination?: string) => void;
  closeNameplate: () => void;

  // Sync
  syncViagens: (manual?: boolean) => Promise<void>;
  /** 22/12: o HUB-Central recusou a lista a esta pessoa: «Sem acesso», nunca uma lista vazia */
  semAcesso: boolean;
  syncViagensSilent: () => Promise<void>;
  syncDrivers: (manual?: boolean) => Promise<void>;
  saveViagensUrl: (url: string) => void;

  // Config
  toggleViagensConfig: () => void;
}

// ─── Helper: timestamp for cache-busting ───
function ts(): string {
  return Date.now().toString();
}

// ─── The Hook ───
export function useTripsStore(): TripsStore {
  // ─── Core Data ───
  const [services, setServices] = useState<ServicesState>({
    current: [],
    past: [],
    cancelled: [],
  });
  const [hubViagens, setHubViagens] = useState<HubViagem[]>([]);
  const [drivers, setDrivers] = useState<Driver[]>([]);

  // ─── UI State ───
  const [currentTab, setCurrentTab] = useState<TabType>("current");
  const [selectedDate, setSelectedDate] = useState<string>("");
  const [selectedDriver, setSelectedDriver] = useState<string>("");
  const [nameplateOpen, setNameplateOpen] = useState(false);
  const [nameplateName, setNameplateName] = useState("");
  const [nameplateDestination, setNameplateDestination] = useState("");

  // ─── Sync State ───
  const [hubViagensSyncStatus, setHubViagensSyncStatus] =
    useState<SyncStatus>("offline");
  const [hubViagensSyncMsg, setHubViagensSyncMsg] = useState("");
  const [hubCentralSyncStatus, setHubCentralSyncStatus] =
    useState<SyncStatus>("offline");
  const [hubCentralSyncMsg, setHubCentralSyncMsg] = useState("");
  const [hubCentralInfo, setHubCentralInfo] = useState("");
  const [lastSyncTime, setLastSyncTime] = useState("");

  // ─── Config ───
  const [hubViagensUrl, setHubViagensUrl] = useState("");
  const [showViagensCfg, setShowViagensCfg] = useState(false);

  // ─── Past viagens (separate fetch for any date) ───
  const [pastViagens, setPastViagens] = useState<HubViagem[]>([]);
  const [pastDate, setPastDate] = useState("");
  const [pastLoading, setPastLoading] = useState(false);

  // ─── Dia driver map (local overrides) ───
  const [diaDriverMap, setDiaDriverMap] = useState<Record<string, string>>({});
  const diaDriverMapRef = useRef(diaDriverMap);
  diaDriverMapRef.current = diaDriverMap;
  const hubViagensRef = useRef(hubViagens);
  hubViagensRef.current = hubViagens;
  // 23/12: a troca feita aqui só vale até chegar uma lista pedida DEPOIS da resposta do servidor. Dantes ficava para sempre e
  // tapava as trocas seguintes feitas noutro sítio: a viagem continuava a contar para o motorista errado
  const trocaRespondidaRef = useRef<Record<string, number>>({});   // cartão → quando o servidor respondeu
  const trocaPedidaRef = useRef<Record<string, number>>({});       // cartão → número da última troca pedida
  const pedidoEmRef = useRef<Record<string, number>>({});          // dia → quando saiu o último pedido da lista

  // ─── Next ID ref ───
  const nextIdRef = useRef(1);

  // ─── Silent refresh state ───
  const [backgroundRefreshing, setBackgroundRefreshing] = useState(false);
  const prevViagensKeyRef = useRef("");
  const lastChangeRef = useRef("");
  const carregadoEmRef = useRef<Record<string, number>>({});   // dia → quando chegou a última lista desse dia
  const preCarregadoRef = useRef("");                            // o «amanhã» já pré-carregado

  // ──────────────────────────────────────────────
  // On Mount
  // ──────────────────────────────────────────────
  const [semAcesso, setSemAcesso] = useState(false);
  /** 22/12: antes de a pessoa entrar não se pede nada ao HUB-Central (a página manda para a entrada) */
  const entrouRef = useRef(false);
  useEffect(() => {
    entrouRef.current = getSession()?.role === "admin";
    if (!entrouRef.current) return;
    const storedUrl = localStorage.getItem(LS_VIAGENS_URL) || HUB_CENTRAL_URL;
    const storedSync = localStorage.getItem(LS_LAST_SYNC) || "";
    setHubViagensUrl(storedUrl);
    setLastSyncTime(storedSync);

    // Load drivers from cache immediately
    const drvCache = readCache<Driver[]>(LS_ADMIN_DRIVERS_CACHE);
    if (drvCache) {
      setDrivers(drvCache.data);
      setHubCentralSyncStatus("online");
      setHubCentralSyncMsg(`${drvCache.data.length} motoristas (cache)`);
    }

    // Load viagens from cache for instant display, then ALWAYS fetch fresh
    const vCache = lerDia<HubViagem[]>(LS_ADMIN_VIAGENS_CACHE, selectedDate || todayStr(), DIA_GUARDADO_MS);
    if (vCache) {
      setHubViagens(vCache.data);
      setHubViagensSyncStatus("online");
      setHubViagensSyncMsg("Lista guardada");
    }

    // Always sync from network — flight data changes every 5-15 min
    syncDriversImpl(false);
    if (storedUrl) {
      syncViagensImpl(false, storedUrl);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ──────────────────────────────────────────────
  // Auto-refresh silencioso: every 30s, tab visible, no visual spinner
  // ──────────────────────────────────────────────
  const hubViagensUrlRef = useRef(hubViagensUrl);
  hubViagensUrlRef.current = hubViagensUrl;
  const selectedDateRef = useRef(selectedDate);
  selectedDateRef.current = selectedDate;

  useEffect(() => {
    const interval = setInterval(async () => {
      if (!entrouRef.current || document.visibilityState !== "visible") return;
      const url = hubViagensUrlRef.current;
      if (!url) return;
      // Ping leve primeiro — só faz fetch completo se lastChange mudou
      try {
        const pingRes = await fetch(`${url}?action=lastChange&t=${ts()}${crachaPara(url)}`, { redirect: "follow" });
        const pingJson = await pingRes.json();
        const lc = (pingJson?.lastChange || "").toString();
        const idade = Date.now() - (carregadoEmRef.current[selectedDateRef.current || todayStr()] || 0);
        if (lc && lc === lastChangeRef.current && idade < LISTA_VELHA_MS) return;
        lastChangeRef.current = lc;
      } catch {
        // Fallback: se o ping falhar, faz fetch completo
      }
      syncViagensImpl(false, url, selectedDateRef.current, true);
    }, 30_000);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ──────────────────────────────────────────────
  // Computed: Dia List (sorted)
  // ──────────────────────────────────────────────
  const diaList = useMemo<HubViagem[]>(() => {
    let list = [...hubViagens];

    // Filter by date — only show trips matching selected date (or today)
    const targetDate = selectedDate || todayStr();
    list = list.filter((v) => {
      const tripDate = (v.date || v.flightDate || "").trim();
      // If trip has no date, include it (backend already filtered)
      if (!tripDate) return true;
      // Exact match DD/MM/YYYY
      if (tripDate === targetDate) return true;
      // Handle ISO format YYYY-MM-DD from some backends
      if (tripDate.includes("-") && targetDate.includes("/")) {
        const [td, tm, ty] = targetDate.split("/");
        const iso = `${ty}-${tm}-${td}`;
        if (tripDate === iso) return true;
      }
      return false;
    });

    // Apply local driver overrides
    list = list.map((v) => {
      const cid = v.id || (v.client || "x").replace(/\W/g, "");
      const override = diaDriverMap[cid];
      if (override !== undefined) {
        return { ...v, driver: override };
      }
      return v;
    });

    // O dia inteiro, cada viagem uma vez. O filtro por motorista faz-se na página: os números são sempre os do dia todo
    // Ordem cronológica pela hora que vale (a hora grande do cartão: a nova do voo, quando existe)
    return ordenarViagensPelaHora(semRepetidas(list));
  }, [hubViagens, selectedDate, diaDriverMap]);
  const contagem = useMemo(() => contarViagens(diaList), [diaList]);

  // ──────────────────────────────────────────────
  // Computed: Canceladas fora do plano do dia
  // diaList fica completa (procura por id nas acções); tudo o que se mostra ou
  // conta no plano parte de diaPlanoList. Canceladas só em «Canceladas».
  // ──────────────────────────────────────────────
  const diaPlanoList = useMemo<HubViagem[]>(() => diaList.filter((v) => !isCanceladaViagem(v)), [diaList]);
  const diaCanceladaList = useMemo<HubViagem[]>(() => diaList.filter((v) => isCanceladaViagem(v)), [diaList]);

  // ──────────────────────────────────────────────
  // Computed: Dia Active + Done split
  // Today: hide completed from Dia Completo. Past dates: show all.
  // ──────────────────────────────────────────────
  const isViewingToday = !selectedDate || selectedDate === todayStr();

  const diaActiveList = useMemo<HubViagem[]>(() => {
    if (!isViewingToday) return diaPlanoList; // Past dates: show ALL including completed
    return diaPlanoList.filter((v) => { const e = estadoDaViagem(v); return e === "por_fazer" || e === "em_curso"; });
  }, [diaPlanoList, isViewingToday]);
  const diaDoneList = useMemo<HubViagem[]>(() => diaPlanoList.filter((v) => estadoDaViagem(v) === "concluida"), [diaPlanoList]);
  const diaNoShowList = useMemo<HubViagem[]>(() => diaPlanoList.filter((v) => estadoDaViagem(v) === "noshow"), [diaPlanoList]);

  // ──────────────────────────────────────────────
  // Computed: Counts (os separadores) — a mesma contagem do resumo do dia
  // ──────────────────────────────────────────────
  const counts = useMemo<TabCounts>(() => ({
    current: services.current.length,
    chegadas: services.current.filter((s) => s.type === "CHEGADA").length,
    recolhas: services.current.filter((s) => s.type === "RECOLHA").length,
    past: services.past.length + contagem.porEstado.concluida,
    cancelled: services.cancelled.length + contagem.canceladas,
    dia: contagem.total,
  }), [services, contagem]);

  // ──────────────────────────────────────────────
  // Computed: Dia Stats — números FIXOS do dia (14/12/2026): contam todas as
  // viagens do dia (por fazer, em curso, concluídas e no-shows), menos as
  // canceladas. Só mudam se entrar uma viagem, se uma for cancelada ou se
  // mudar o dia — concluir uma viagem já não os faz descer.
  // ──────────────────────────────────────────────
  const diaStats = useMemo<DiaStats>(() => {
    const stats: DiaStats = {
      total: contagem.total,
      chegadas: 0,
      recolhas: 0,
      tours: 0,
      restaurante: 0,
      categorias: contarCategorias(diaPlanoList),
    };

    for (const v of diaPlanoList) {
      if ((v.type || "").toUpperCase().includes("RESTAURANTE")) stats.restaurante++;
      const tipo = grupoTipo(detectTipo(v.origin || "", v.flight || "", v.type, v.tipoViagem));
      if (tipo === "CHEGADA") stats.chegadas++;
      else if (tipo === "RECOLHA") stats.recolhas++;
      else if (tipo === "TOUR") stats.tours++;
    }

    return stats;
  }, [diaPlanoList, contagem]);

  // ──────────────────────────────────────────────
  // Computed: o valor de cada motorista (as contas de sempre: calcDriverPrice, sem as canceladas)
  // ──────────────────────────────────────────────
  const diaPay = useMemo<Record<string, number>>(() => {
    const soma: Record<string, number> = {};
    for (const v of diaPlanoList) {
      if (v.driver) soma[motoristaDaViagem(v)] = (soma[motoristaDaViagem(v)] ?? 0) + calcDriverPrice(v);
    }
    return soma;
  }, [diaPlanoList]);

  // ──────────────────────────────────────────────
  // Computed: Current List for active tab
  // ──────────────────────────────────────────────
  const currentList = useMemo<TripService[] | HubViagem[]>(() => {
    switch (currentTab) {
      case "current":
        return services.current;
      case "chegadas":
        return services.current.filter(
          (s) => s.type === "CHEGADA"
        );
      case "recolhas":
        return services.current.filter(
          (s) => s.type === "RECOLHA"
        );
      case "past":
        return services.past;
      case "cancelled":
        return services.cancelled;
      case "dia":
        return diaActiveList;
      default:
        return services.current;
    }
  }, [currentTab, services, diaActiveList]);

  // ──────────────────────────────────────────────
  // Tab Navigation
  // ──────────────────────────────────────────────
  // Trocar de separador também actualiza, por trás, o dia que esse separador mostra (se a lista tiver mais de 15 s)
  const switchTab = useCallback((tab: TabType) => {
    setCurrentTab(tab);
    const url = hubViagensUrlRef.current;
    if (!url) return;
    if (tab === "past" && pastDateRef.current) {
      revalidarPast(pastDateRef.current);
      return;
    }
    const dia = selectedDateRef.current || todayStr();
    if (Date.now() - (carregadoEmRef.current[dia] || 0) > 15_000) {
      syncViagensImpl(false, url, selectedDateRef.current, true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ──────────────────────────────────────────────
  // Service Actions
  // ──────────────────────────────────────────────
  const addService = useCallback((data: Partial<TripService>) => {
    const id = nextIdRef.current++;
    const newService: TripService = {
      id,
      type: data.type || "CHEGADA",
      client: data.client || "",
      clientPhone: data.clientPhone || "",
      platform: data.platform || "Talixo",
      origin: data.origin || "",
      destination: data.destination || "",
      pickupTime: data.pickupTime || "",
      flightNumber: data.flightNumber || "",
      flightDate: data.flightDate || "",
      depAirport: data.depAirport || "",
      depCity: data.depCity || "",
      depTime: data.depTime || "",
      depTerminal: data.depTerminal || "",
      arrAirport: data.arrAirport || "",
      arrCity: data.arrCity || "",
      arrTime: data.arrTime || "",
      arrTerminal: data.arrTerminal || "",
      duration: data.duration || "",
      status: data.status || "scheduled",
      delayMinutes: data.delayMinutes || 0,
      progressPct: data.progressPct || 0,
      language: data.language || "EN",
      pax: data.pax || "",
      notes: data.notes || "",
      assignedDriver: data.assignedDriver || "",
    };

    setServices((prev) => ({
      ...prev,
      current: [...prev.current, newService],
    }));
  }, []);

  const markDone = useCallback((id: number) => {
    setServices((prev) => {
      const idx = prev.current.findIndex((s) => s.id === id);
      if (idx === -1) return prev;

      const service = { ...prev.current[idx], doneAt: new Date().toISOString() };
      const current = prev.current.filter((_, i) => i !== idx);
      return {
        ...prev,
        current,
        past: [...prev.past, service],
      };
    });
  }, []);

  const markCancelled = useCallback((id: number) => {
    if (!window.confirm("Tem a certeza que quer cancelar este serviço?")) return;

    setServices((prev) => {
      const idx = prev.current.findIndex((s) => s.id === id);
      if (idx === -1) return prev;

      const service = {
        ...prev.current[idx],
        cancelledAt: new Date().toISOString(),
      };
      const current = prev.current.filter((_, i) => i !== idx);
      return {
        ...prev,
        current,
        cancelled: [...prev.cancelled, service],
      };
    });
  }, []);

  const restoreService = useCallback(
    (id: number, from: "past" | "cancelled") => {
      setServices((prev) => {
        const idx = prev[from].findIndex((s) => s.id === id);
        if (idx === -1) return prev;

        const service = { ...prev[from][idx] };
        // Clean up timestamps
        delete (service as Record<string, unknown>).doneAt;
        delete (service as Record<string, unknown>).cancelledAt;
        service.status = "active";

        const fromList = prev[from].filter((_, i) => i !== idx);
        return {
          ...prev,
          [from]: fromList,
          current: [...prev.current, service],
        };
      });
    },
    []
  );

  const removeService = useCallback(
    (id: number, from: "past" | "cancelled") => {
      if (!window.confirm("Eliminar permanentemente este serviço?")) return;

      setServices((prev) => ({
        ...prev,
        [from]: prev[from].filter((s) => s.id !== id),
      }));
    },
    []
  );

  const setDriverFor = useCallback((id: number, driver: string) => {
    setServices((prev) => ({
      ...prev,
      current: prev.current.map((s) =>
        s.id === id ? { ...s, driver, motorista: driver } : s
      ),
    }));
  }, []);

  const setPlatformFor = useCallback((id: number, platform: string) => {
    setServices((prev) => ({
      ...prev,
      current: prev.current.map((s) =>
        s.id === id ? { ...s, platform } : s
      ),
    }));
  }, []);

  // ──────────────────────────────────────────────
  // Dia View Actions
  // ──────────────────────────────────────────────
  // Trocar de dia: mostra logo a última lista guardada desse dia (se houver) e actualiza por trás («a atualizar…»);
  // sem lista guardada, esvazia e mostra «A carregar…». Nunca fica a lista do dia anterior no ecrã.
  const loadDate = useCallback(
    (dateStr: string) => {
      setSelectedDate(dateStr);
      selectedDateRef.current = dateStr;
      prevViagensKeyRef.current = "";
      const guardada = lerDia<HubViagem[]>(LS_ADMIN_VIAGENS_CACHE, dateStr || todayStr(), DIA_GUARDADO_MS);
      if (guardada) {
        setHubViagens(guardada.data);
        setHubViagensSyncStatus("online");
        setHubViagensSyncMsg("Lista guardada");
      } else {
        setHubViagens([]);
      }
      if (hubViagensUrl) {
        syncViagensImpl(!guardada, hubViagensUrl, dateStr, !!guardada);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [hubViagensUrl]
  );

  const filterDriver = useCallback((name: string) => {
    setSelectedDriver(name);
  }, []);

  const [avisoTroca, setAvisoTroca] = useState("");
  const limparAvisoTroca = useCallback(() => setAvisoTroca(""), []);

  const diaSetDriver = useCallback((cardId: string, driver: string) => {
    const antes: string | undefined = diaDriverMap[cardId];
    setDiaDriverMap((prev) => ({ ...prev, [cardId]: driver }));
    delete trocaRespondidaRef.current[cardId];

    // Persistir a troca na folha (col AA) — sem isto a mudança era só local
    const v = hubViagens.find(
      (x) => String(x.id || String(x.client ?? "").replace(/\W/g, "")) === String(cardId),
    );
    const rowIndex = String(v?.rowIndex ?? "");
    if (!rowIndex || !driver) { trocaRespondidaRef.current[cardId] = Date.now(); return; }
    const pedida = (trocaPedidaRef.current[cardId] ?? 0) + 1;
    trocaPedidaRef.current[cardId] = pedida;
    const url = urlTroca(hubViagensUrl || HUB_CENTRAL_URL, rowIndex, String(v?.id ?? ""), driver);
    const desfazer = (msg: string, atualizar: boolean) => {
      // só desfaz se ninguém escolheu outro motorista entretanto neste cartão
      setDiaDriverMap((prev) => {
        if (prev[cardId] !== driver) return prev;
        const novo = { ...prev };
        if (antes === undefined) delete novo[cardId];
        else novo[cardId] = antes;
        return novo;
      });
      setAvisoTroca(msg || "O motorista não foi trocado.");
      if (atualizar) void syncViagensImpl(false, undefined, undefined, true);
    };
    fetch(url, { redirect: "follow" })
      .then((r) => r.json())
      .then((r: { success?: boolean; message?: string; atualizar?: boolean }) => {
        avisarSeRecusada(r);
        if (r && r.success === false) desfazer(String(r.message || ""), !!r.atualizar);
      })
      .catch((err) => {
        // sem resposta legível não se sabe se ficou: como antes, o cartão fica e a próxima actualização acerta
        console.error("trocarMotorista error:", err);
      })
      .finally(() => { if (trocaPedidaRef.current[cardId] === pedida) trocaRespondidaRef.current[cardId] = Date.now(); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hubViagens, hubViagensUrl, diaDriverMap]);

  // 28/12: a escala automática grava pelo mesmo pedido, uma viagem de cada vez
  const darMotorista = useCallback(async (v: HubViagem, driver: string): Promise<RespostaTroca> => {
    const cardId = String(v.id || String(v.client || "x").replace(/\W/g, "")), rowIndex = String(v.rowIndex ?? "");
    if (!rowIndex || !driver) return { ok: false, motivo: "a viagem não tem linha na folha" };
    const antes: string | undefined = diaDriverMapRef.current[cardId];
    const pedida = (trocaPedidaRef.current[cardId] ?? 0) + 1;
    trocaPedidaRef.current[cardId] = pedida;
    delete trocaRespondidaRef.current[cardId];
    setDiaDriverMap((prev) => ({ ...prev, [cardId]: driver }));
    let resposta: RespostaTroca;
    try {
      const res = await fetch(urlTroca(hubViagensUrl || HUB_CENTRAL_URL, rowIndex, String(v.id ?? ""), driver), { redirect: "follow", signal: AbortSignal.timeout(60_000) });
      const r = (await res.json()) as { success?: boolean; message?: string };
      resposta = avisarSeRecusada(r) ? { ok: false, motivo: "a sessão terminou" } : { ok: r?.success === true, motivo: r?.success === true ? "" : String(r?.message || "o servidor recusou") };
    } catch {
      resposta = { ok: false, motivo: "o servidor não respondeu", semResposta: true };
    }
    // alguém escolheu outro motorista neste cartão entretanto: a escolha dessa pessoa é que manda
    if (trocaPedidaRef.current[cardId] === pedida) {
      trocaRespondidaRef.current[cardId] = Date.now();
      if (!resposta.ok) setDiaDriverMap((prev) => {
        if (prev[cardId] !== driver) return prev;
        const novo = { ...prev };
        if (antes === undefined) delete novo[cardId]; else novo[cardId] = antes;
        return novo;
      });
    }
    return resposta;
  }, [hubViagensUrl]);

  // 28/12: todas num só pedido. No iPhone, mudar de app a meio já não pára nada: o servidor acaba sozinho
  const darVarias = useCallback(async (dia: string, dar: { v: HubViagem; motorista: string }[]): Promise<RespostaVarias> => {
    const base = hubViagensUrl || HUB_CENTRAL_URL, cartao = (v: HubViagem) => String(v.id || String(v.client || "x").replace(/\W/g, ""));
    const antes: Record<string, string | undefined> = {}, pedidas: Record<string, number> = {}, novos: Record<string, string> = {};
    for (const { v, motorista } of dar) {
      const id = cartao(v);
      antes[id] = diaDriverMapRef.current[id]; novos[id] = motorista;
      pedidas[id] = trocaPedidaRef.current[id] = (trocaPedidaRef.current[id] ?? 0) + 1;
      delete trocaRespondidaRef.current[id];
    }
    setDiaDriverMap((prev) => ({ ...prev, ...novos }));
    const todas = (r: RespostaTroca) => Object.fromEntries(Object.keys(novos).map((id) => [id, r]));
    let resposta: RespostaVarias;
    try {
      // text/plain: pedido «simples», sem preflight. O crachá vai no corpo e não no endereço
      const res = await fetch(`${base}?action=escalaGravar&t=${ts()}`, {
        method: "POST", headers: { "Content-Type": "text/plain" }, redirect: "follow", signal: AbortSignal.timeout(180_000),
        body: JSON.stringify({
          action: "escalaGravar", dia: dateToISO(dia), ...(crachaPara(base) ? crachaCampo() : {}),
          dar: dar.map(({ v, motorista }) => ({ id: String(v.id ?? ""), rowIndex: String(v.rowIndex ?? ""), de: motoristaDaViagem(v) === SEM_MOTORISTA ? "" : String(v.driver ?? ""), para: motorista })),
        }),
      });
      const r = (await res.json()) as { gravadas?: unknown; falhadas?: unknown; message?: string; motivo?: string };
      if (avisarSeRecusada(r)) resposta = todas({ ok: false, motivo: "a sessão terminou" });
      else if (Array.isArray(r?.gravadas)) {
        const gravadas = new Set(r.gravadas.map(String)), falhadas = new Map((Array.isArray(r.falhadas) ? (r.falhadas as { id?: unknown; motivo?: unknown }[]) : []).map((x) => [String(x?.id), String(x?.motivo || "o servidor recusou")]));
        // uma de que o servidor não fala não se sabe se ficou
        resposta = Object.fromEntries(dar.map(({ v }) => { const id = String(v.id ?? ""); return [cartao(v), gravadas.has(id) ? { ok: true, motivo: "" } : falhadas.has(id) ? { ok: false, motivo: falhadas.get(id)! } : { ok: false, motivo: "o servidor não confirmou", semResposta: true }]; }));
      } else {
        const motivo = String(r?.message || r?.motivo || "o servidor recusou");
        resposta = /desconhecid/i.test(motivo) ? "desconhecida" : todas({ ok: false, motivo });
      }
    } catch {
      resposta = todas({ ok: false, motivo: "o servidor não respondeu", semResposta: true });
    }
    // onde alguém escolheu outro motorista entretanto, manda essa escolha
    const voltam = Object.keys(novos).filter((id) => trocaPedidaRef.current[id] === pedidas[id] && (trocaRespondidaRef.current[id] = Date.now()) && (resposta === "desconhecida" || !resposta[id].ok));
    const repor = (prev: Record<string, string>) => {
      const novo = { ...prev };
      for (const id of voltam) { if (prev[id] !== novos[id]) continue; if (antes[id] === undefined) delete novo[id]; else novo[id] = antes[id]!; }
      return novo;
    };
    if (voltam.length) { diaDriverMapRef.current = repor(diaDriverMapRef.current); setDiaDriverMap(repor); }   // já na referência: quem grava uma a uma a seguir não pode ver estes nomes
    return resposta;
  }, [hubViagensUrl]);

  const viagemAgora = useCallback((cardId: string): HubViagem | undefined => {
    const v = hubViagensRef.current.find((x) => String(x.id || String(x.client || "x").replace(/\W/g, "")) === cardId);
    const driver = diaDriverMapRef.current[cardId];
    return v && driver !== undefined ? { ...v, driver } : v;
  }, []);

  const lerDiaAgora = useCallback(async (dia: string): Promise<HubViagem[] | null> => {
    const inicio = Date.now();
    const lista = await syncViagensImpl(false, undefined, dia, true);
    // apanhou um pedido que já ia a caminho: esse pode ser de antes da última mudança
    return lista && (pedidoEmRef.current[dia] ?? 0) < inicio ? syncViagensImpl(false, undefined, dia, true) : lista;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hubViagensUrl]);

  const espreitarDia = useCallback((dia: string) => pedirDia(hubViagensUrl || HUB_CENTRAL_URL, dia, dia).catch(() => null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [hubViagensUrl]);
  const diaGuardado = useCallback((dia: string) => lerDia<HubViagem[]>(LS_ADMIN_VIAGENS_CACHE, dia, DIA_GUARDADO_MS)?.data ?? [], []);

  const darBaixa = useCallback(
    async (id: string, rowIndex: string, cardId: string) => {
      if (!hubViagensUrl) return;

      try {
        const url = `${hubViagensUrl}?action=completar&id=${encodeURIComponent(
          id
        )}&row=${encodeURIComponent(rowIndex)}&t=${ts()}${crachaPara(hubViagensUrl)}`;

        const res = await fetch(url);
        const data = await res.json();
        if (avisarSeRecusada(data)) return;

        if (data.success) {
          // Mark as concluida locally
          setHubViagens((prev) =>
            prev.map((v) => {
              const vId = v.id || (v.client || "").replace(/\W/g, "");
              if (String(vId) === String(cardId)) {
                return { ...v, concluida: true, status: "concluida" };
              }
              return v;
            })
          );
        } else {
          console.error("darBaixa error:", data.error || "Unknown error");
          alert(data.error || "Erro ao dar baixa na viagem.");
        }
      } catch (err) {
        console.error("darBaixa fetch error:", err);
        alert("Erro de ligação ao dar baixa.");
      }
    },
    [hubViagensUrl]
  );

  // ──────────────────────────────────────────────
  // No-Show (mark trip as cancelled/no-show locally)
  // ──────────────────────────────────────────────
  const markNoShow = useCallback((cardId: string) => {
    setHubViagens((prev) =>
      prev.map((v) => {
        const vId = v.id || (v.client || "").replace(/\W/g, "");
        if (String(vId) === String(cardId)) {
          return { ...v, concluida: true, status: "NO-SHOW", statusMotorista: "NO_SHOW" };
        }
        return v;
      })
    );
  }, []);

  // ──────────────────────────────────────────────
  // Past: fetch viagens for any date
  // ──────────────────────────────────────────────
  const pastDateRef = useRef(pastDate);
  pastDateRef.current = pastDate;

  // Outra data no «Past»: a lista guardada logo, o pedido por trás (o mesmo pedido único do dia)
  function revalidarPast(dateStr: string) {
    const url = hubViagensUrlRef.current;
    if (!url || !dateStr) return;
    const guardada = lerDia<HubViagem[]>(LS_ADMIN_VIAGENS_CACHE, dateStr, DIA_GUARDADO_MS);
    if (guardada) {
      setPastViagens(guardada.data);
      setBackgroundRefreshing(true);
    } else {
      setPastViagens([]);
      setPastLoading(true);
    }
    pedirDia(url, dateStr, dateStr)
      .then((viagens) => {
        guardarDia(LS_ADMIN_VIAGENS_CACHE, dateStr, viagens);
        carregadoEmRef.current[dateStr] = Date.now();
        if (pastDateRef.current === dateStr) setPastViagens(viagens);
      })
      .catch((e) => {
        // fica a lista guardada (ou vazia); numa recusa, nada
        if (e instanceof SemAcessoErro) {
          setSemAcesso(true);
          setPastViagens([]);
        }
      })
      .finally(() => {
        setPastLoading(false);
        setBackgroundRefreshing(false);
      });
  }

  const loadPastDate = useCallback(
    async (dateStr: string) => {
      setPastDate(dateStr);
      pastDateRef.current = dateStr;
      if (!hubViagensUrl || !dateStr) return;
      revalidarPast(dateStr);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [hubViagensUrl]
  );

  // ──────────────────────────────────────────────
  // Nameplate
  // ──────────────────────────────────────────────
  const showNameplate = useCallback((name: string, destination?: string) => {
    setNameplateName(name);
    setNameplateDestination(destination || "");
    setNameplateOpen(true);
  }, []);

  const closeNameplate = useCallback(() => {
    setNameplateOpen(false);
    setNameplateDestination("");
    setNameplateName("");
  }, []);

  // ──────────────────────────────────────────────
  // Sync: Drivers
  // ──────────────────────────────────────────────
  async function syncDriversImpl(manual: boolean) {
    setHubCentralSyncStatus("loading");
    setHubCentralSyncMsg(manual ? "A sincronizar motoristas..." : "A carregar...");

    try {
      const url = `${HUB_CENTRAL_URL}?action=motoristas&t=${ts()}${crachaParam()}`;
      const res = await fetch(url);
      const data = await res.json();
      conferirLista(data);

      let rawList: Record<string, unknown>[] = [];
      if (Array.isArray(data)) {
        rawList = data;
      } else if (data?.motoristas && Array.isArray(data.motoristas)) {
        rawList = data.motoristas;
      }

      const motoristas: Driver[] = rawList.map((m) => ({
        name: String(m.name || m.nome || ""),
        phone: String(m.phone || m.telefone || ""),
        viatura: String(m.viatura || ""),
      }));

      if (motoristas.length > 0) {
        setDrivers(motoristas);
        writeCache(LS_ADMIN_DRIVERS_CACHE, motoristas);
        setHubCentralSyncStatus("online");
        setHubCentralSyncMsg(`${motoristas.length} motoristas carregados`);

        // Build info HTML
        const infoLines = motoristas.map(
          (m) =>
            `<b>${m.name}</b> — ${m.phone || "s/ tel"} — ${m.viatura || "s/ viatura"}`
        );
        setHubCentralInfo(infoLines.join("<br>"));
      } else {
        throw new Error("Nenhum motorista recebido");
      }
    } catch (err) {
      if (err instanceof SessaoRecusadaErro) return;
      if (err instanceof SemAcessoErro) {
        setDrivers([]);
        setHubCentralSyncStatus("offline");
        setHubCentralSyncMsg(TEXTO_SEM_ACESSO);
        setHubCentralInfo("");
        return;
      }
      console.error("syncDrivers error:", err);
      setDrivers(DRIVERS_FALLBACK);
      setHubCentralSyncStatus("offline");
      setHubCentralSyncMsg("Offline — a usar lista local");
      setHubCentralInfo("");
    }
  }

  const syncDrivers = useCallback(async (manual = false) => {
    await syncDriversImpl(manual);
  }, []);

  // ──────────────────────────────────────────────
  // Sync: Viagens
  // ──────────────────────────────────────────────
  /** As viagens de UM dia (todas: o gestor vê tudo) — um só pedido de cada vez por dia. */
  function pedirDia(url: string, dia: string, dateParam: string): Promise<HubViagem[]> {
    return pedidoUnico(`adm|${url}|${dia}`, async () => {
      pedidoEmRef.current[dia] = Date.now();
      const fetchUrl = `${url}?action=viagens&t=${ts()}${
        dateParam ? `&data=${encodeURIComponent(dateParam)}` : ""
      }${crachaPara(url)}`;
      const res = await fetch(fetchUrl, { redirect: "follow" });
      const data = await res.json();
      conferirLista(data);
      if (Array.isArray(data)) return data as HubViagem[];
      if (data?.viagens && Array.isArray(data.viagens)) return data.viagens as HubViagem[];
      return [];
    });
  }

  function preCarregarAmanha(url: string) {
    const amanha = diaSeguinte(todayStr());
    if (!amanha || preCarregadoRef.current === amanha) return;
    preCarregadoRef.current = amanha;
    pedirDia(url, amanha, amanha)
      .then((v) => { guardarDia(LS_ADMIN_VIAGENS_CACHE, amanha, v); carregadoEmRef.current[amanha] = Date.now(); })
      .catch(() => { preCarregadoRef.current = ""; });
  }

  async function syncViagensImpl(
    manual: boolean,
    urlOverride?: string,
    dateOverride?: string,
    silent: boolean = false
  ): Promise<HubViagem[] | null> {
    const url = urlOverride || hubViagensUrl;
    if (!url) {
      if (!silent) {
        setHubViagensSyncStatus("offline");
        setHubViagensSyncMsg("URL não configurado");
      }
      return null;
    }

    if (silent) {
      setBackgroundRefreshing(true);
    } else {
      setHubViagensSyncStatus("loading");
      setHubViagensSyncMsg(manual ? "A sincronizar viagens..." : "A carregar...");
    }

    try {
      const dateParam = dateOverride ?? selectedDate;
      const dia = dateParam || todayStr();
      // Um só pedido de cada vez por dia (o toque, o polling, o separador e o pré-carregamento juntam-se)
      const viagens = await pedirDia(url, dia, dateParam);
      guardarDia(LS_ADMIN_VIAGENS_CACHE, dia, viagens);
      carregadoEmRef.current[dia] = Date.now();
      setSemAcesso(false);

      const pedidoEm = pedidoEmRef.current[dia] ?? 0;
      const assentes = Object.keys(trocaRespondidaRef.current).filter((id) => trocaRespondidaRef.current[id] < pedidoEm);
      const porAssentar = Object.fromEntries(Object.entries(diaDriverMapRef.current).filter(([id]) => !assentes.includes(id)));
      const comTrocas = semRepetidas(viagens).map((v) => {
        const driver = porAssentar[v.id || (v.client || "x").replace(/\W/g, "")];
        return driver !== undefined ? { ...v, driver } : v;
      });
      // Entretanto escolheu-se outro dia: esta lista fica guardada, não vai para o ecrã
      if ((selectedDateRef.current || todayStr()) !== dia) return comTrocas;

      if (assentes.length) {
        for (const id of assentes) delete trocaRespondidaRef.current[id];
        setDiaDriverMap((prev) => Object.fromEntries(Object.entries(prev).filter(([id]) => !assentes.includes(id))));
      }

      // Silent refresh: only update state if data actually changed (prevent re-renders)
      const key = JSON.stringify(
        viagens.map((v) => `${v.id}|${v.statusMotorista || ""}|${v.status || ""}|${v.statusVoo || ""}|${v.etaChegada || ""}|${v.driver || ""}|${v.esperaEstado || ""}|${(v.historico || []).length}|${v.historico?.[v.historico.length - 1]?.quando || ""}`)
      );
      const changed = key !== prevViagensKeyRef.current;

      if (changed) {
        prevViagensKeyRef.current = key;
        setHubViagens(viagens);

        // Update last sync time only when data changes
        const now = new Date().toLocaleString("pt-PT");
        setLastSyncTime(now);
        try { localStorage.setItem(LS_LAST_SYNC, now); } catch { /* */ }
      }

      setHubViagensSyncStatus("online");
      setHubViagensSyncMsg("Lista atualizada");
      // Hoje no ecrã: o dia seguinte carrega-se por trás (uma vez por dia), para o «Amanhã» abrir logo
      if (dia === todayStr()) preCarregarAmanha(url);
      return comTrocas;
    } catch (err) {
      if (err instanceof SessaoRecusadaErro) return null; // a página vai para a entrada; a lista guardada não se apaga
      if (err instanceof SemAcessoErro) {
        setSemAcesso(true);
        prevViagensKeyRef.current = "";
        setHubViagens([]);
        setHubViagensSyncStatus("offline");
        setHubViagensSyncMsg(TEXTO_SEM_ACESSO);
        return null;
      }
      console.error("syncViagens error:", err);
      if (!silent) {
        setHubViagensSyncStatus("offline");
        setHubViagensSyncMsg("Erro ao carregar viagens");
      }
      return null;
    } finally {
      if (silent) setBackgroundRefreshing(false);
    }
  }

  const syncViagens = useCallback(
    async (manual = false) => {
      await syncViagensImpl(manual);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [hubViagensUrl, selectedDate]
  );

  const syncViagensSilent = useCallback(
    async () => {
      await syncViagensImpl(false, undefined, undefined, true);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [hubViagensUrl, selectedDate]
  );

  // ──────────────────────────────────────────────
  // Config
  // ──────────────────────────────────────────────
  const saveViagensUrl = useCallback((url: string) => {
    setHubViagensUrl(url);
    localStorage.setItem(LS_VIAGENS_URL, url);
    if (url) {
      syncViagensImpl(true, url);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggleViagensConfig = useCallback(() => {
    setShowViagensCfg((prev) => !prev);
  }, []);

  // Remoção local imediata (após apagar no backend) — sem esperar pelo re-fetch
  const removeViagem = useCallback((id: string) => {
    if (!id) return;
    setHubViagens((prev) => prev.filter((v) => String(v.id ?? "") !== id));
    setPastViagens((prev) => prev.filter((v) => String(v.id ?? "") !== id));
  }, []);

  // ──────────────────────────────────────────────
  // Return
  // ──────────────────────────────────────────────
  return {
    // Core data
    services,
    hubViagens,
    drivers,

    // UI state
    currentTab,
    selectedDate,
    selectedDriver,
    nameplateOpen,
    nameplateName,
    nameplateDestination,

    // Sync state
    hubViagensSyncStatus,
    hubViagensSyncMsg,
    hubCentralSyncStatus,
    hubCentralSyncMsg,
    hubCentralInfo,
    lastSyncTime,
    backgroundRefreshing,

    // Config
    hubViagensUrl,
    showViagensCfg,

    // Computed
    counts,
    currentList,
    diaList,
    diaActiveList,
    diaDoneList,
    diaNoShowList,
    diaCanceladaList,
    isViewingToday,
    diaStats,
    contagem,
    diaPay,

    // Tab Navigation
    switchTab,

    // Service Actions
    addService,
    markDone,
    markCancelled,
    restoreService,
    removeService,
    setDriverFor,
    setPlatformFor,

    // Dia View Actions
    loadDate,
    filterDriver,
    diaSetDriver,
    avisoTroca,
    darMotorista,
    darVarias,
    lerDiaAgora,
    espreitarDia,
    diaGuardado,
    viagemAgora,
    limparAvisoTroca,
    darBaixa,
    markNoShow,
    removeViagem,

    // Past View
    pastViagens,
    pastDate,
    pastLoading,
    loadPastDate,

    // Nameplate
    showNameplate,
    closeNameplate,

    // Sync
    syncViagens,
    semAcesso,
    syncViagensSilent,
    syncDrivers,
    saveViagensUrl,

    // Config
    toggleViagensConfig,
  };
}

export type { TripsStore, DiaStats, TabCounts, SyncStatus };
