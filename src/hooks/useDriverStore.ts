'use client';

import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  HubViagem,
  HUB_CENTRAL_URL,
  detectTipo,
  grupoTipo,
  calcDriverPrice,
  cleanHora,
  chaveMotorista,
  todayStr,
} from '@/lib/trips';
import { getCachedTrips, setCachedTrips, clearCachedTrips } from '@/lib/trips-cache';
import { pedidoUnico, diaSeguinte } from '@/lib/listaDoDia';
import { crachaPara } from '@/lib/auth';
import { crachaRecusado } from '@/lib/motoristaSessao';

// ── Helpers ─────────────────────────────────────────────────


// ── Types ───────────────────────────────────────────────────

interface DriverStats {
  total: number;
  chegadas: number;
  recolhas: number;
  totalPay: number;
}

interface DriverStore {
  driverName: string;
  gasUrl: string;
  viagens: HubViagem[];
  selectedDate: string;
  isLoading: boolean;
  isFromCache: boolean;
  lastSyncTime: string | null;
  cacheAge: string | null;
  nameplateOpen: boolean;
  nameplateName: string;
  stats: DriverStats;
  sortedViagens: HubViagem[];
  backgroundRefreshing: boolean;
  /** O HUB-Central recusou o crachá ({ok:false, motivo:"sessao"}): a página volta à senha. */
  sessaoRecusada: boolean;
  setDriverName: (name: string) => void;
  loadDate: (dateStr: string) => void;
  syncViagens: () => Promise<void>;
  syncViagensSilent: () => Promise<void>;
  darBaixa: (id: string, rowIndex: string, cardId: string) => Promise<void>;
  showNameplate: (name: string) => void;
  closeNameplate: () => void;
}

// ── Hook ────────────────────────────────────────────────────

export function useDriverStore(): DriverStore {
  const [driverName, setDriverNameState] = useState('');
  const [viagens, setViagens] = useState<HubViagem[]>([]);
  const [selectedDate, setSelectedDate] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isFromCache, setIsFromCache] = useState(false);
  const [lastSyncTime, setLastSyncTime] = useState<string | null>(null);
  const [cacheAge, setCacheAge] = useState<string | null>(null);
  const [nameplateOpen, setNameplateOpen] = useState(false);
  const [nameplateName, setNameplateName] = useState('');
  const [backgroundRefreshing, setBackgroundRefreshing] = useState(false);
  const [sessaoRecusada, setSessaoRecusada] = useState(false);

  const gasUrl = HUB_CENTRAL_URL;

  // Track previous payload to only re-render on real changes
  const prevViagensKeyRef = useRef('');
  const lastChangeRef = useRef('');

  // Keep refs so the interval callback always reads the latest values
  const driverNameRef = useRef(driverName);
  driverNameRef.current = driverName;
  const selectedDateRef = useRef(selectedDate);
  selectedDateRef.current = selectedDate;

  // ── Sync ────────────────────────────────────────────────

  /** O pedido das viagens de UM dia deste motorista — um só de cada vez por dia (pedidoUnico). */
  const pedirDia = useCallback((name: string, dia: string, dateParam: string) => {
    const me = chaveMotorista(name);
    return pedidoUnico(`drv|${me}|${dia}`, async () => {
      // Em modo motorista o pedido leva SEMPRE &motorista= — o backend só devolve as viagens dele
      const url = `${gasUrl}?action=viagens&t=${Date.now()}${dateParam ? `&data=${encodeURIComponent(dateParam)}` : ''}&motorista=${encodeURIComponent(name)}${crachaPara(gasUrl)}`;
      const res = await fetch(url, { redirect: 'follow' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return res.json();
    });
  }, [gasUrl]);

  /** Só viagens cujo driver é EXACTAMENTE este motorista (driver vazio nunca passa). */
  const soAsDele = (raw: HubViagem[], me: string) => raw.filter((v) => {
    const d = chaveMotorista(v.driver || '');
    return d !== '' && d === me;
  });

  // Pré-carregamento do dia seguinte: uma vez por motorista e por dia, depois de mostrar hoje
  const preCarregadoRef = useRef('');
  const preCarregarAmanha = useCallback((name: string) => {
    const me = chaveMotorista(name);
    const amanha = diaSeguinte(todayStr());
    if (!me || !amanha || preCarregadoRef.current === `${me}|${amanha}`) return;
    preCarregadoRef.current = `${me}|${amanha}`;
    pedirDia(name, amanha, amanha)
      .then((json) => {
        if (crachaRecusado(json) || chaveMotorista(driverNameRef.current) !== me) return;
        const raw: HubViagem[] = Array.isArray(json) ? json : (json.viagens || []);
        setCachedTrips(soAsDele(raw, me), amanha + ':' + me);
      })
      .catch(() => { preCarregadoRef.current = ''; });
  }, [pedirDia]);

  const syncViagensInternal = useCallback(async (silent: boolean) => {
    const name = driverNameRef.current;
    if (!name) return;

    const me = chaveMotorista(name);
    if (!me) return;

    // O dia deste pedido («» = hoje). Se, quando a resposta chegar, já estiver outro dia no ecrã, só se guarda.
    const dateParam = selectedDateRef.current || '';
    const dia = dateParam || todayStr();
    const dateKey = dia + ':' + me;
    if (!silent) {
      const cached = getCachedTrips<HubViagem[]>(dateKey);
      if (cached && viagens.length === 0) {
        setViagens(cached.data);
        setIsFromCache(true);
        setCacheAge(cached.age);
      }
    }

    if (silent) setBackgroundRefreshing(true);
    else setIsLoading(true);

    try {
      const json = await pedirDia(name, dia, dateParam);
      if (crachaRecusado(json)) { setSessaoRecusada(true); return; }
      const raw: HubViagem[] = Array.isArray(json) ? json : (json.viagens || []);
      // A resposta chegou depois de o motorista mudar ou sair: deita-a fora
      if (chaveMotorista(driverNameRef.current) !== me) return;

      // Cinto e suspensórios: só viagens cujo driver é EXACTAMENTE este motorista.
      const filtered = soAsDele(raw, me);
      setCachedTrips(filtered, dateKey);

      // Entretanto o motorista foi para outro dia: esta lista fica guardada, não vai para o ecrã
      if ((selectedDateRef.current || todayStr()) !== dia) return;

      // Only update state if data actually changed
      const key = JSON.stringify(
        filtered.map((v) => `${v.id}|${v.statusMotorista || ''}|${v.status || ''}|${v.statusVoo || ''}|${v.etaChegada || ''}|${v.esperaEstado || ''}`)
      );
      const changed = key !== prevViagensKeyRef.current;
      setIsFromCache(false);
      setCacheAge(null);

      if (changed) {
        prevViagensKeyRef.current = key;
        setViagens(filtered);

        const now = new Date().toLocaleTimeString('pt-PT', {
          timeZone: 'Europe/Lisbon',
          hour: '2-digit',
          minute: '2-digit',
        });
        setLastSyncTime(now);
        try { localStorage.setItem('hub_driver_last_sync', now); } catch { /* */ }
      }
      // Hoje no ecrã: o dia seguinte carrega-se por trás, para o «Amanhã» abrir logo
      if (dia === todayStr()) preCarregarAmanha(name);
    } catch (err) {
      console.error('[useDriverStore] sync error:', err);
    } finally {
      if (silent) setBackgroundRefreshing(false);
      else setIsLoading(false);
    }
  }, [viagens.length, pedirDia, preCarregarAmanha]);

  const syncViagens = useCallback(() => syncViagensInternal(false), [syncViagensInternal]);
  const syncViagensSilent = useCallback(() => syncViagensInternal(true), [syncViagensInternal]);

  // ── Actions ─────────────────────────────────────────────

  const setDriverName = useCallback((name: string) => {
    const changed = chaveMotorista(name) !== chaveMotorista(driverNameRef.current);
    if (changed) {
      // Sem contaminação entre identidades: limpa memória e cache antes de voltar a pedir
      setViagens([]);
      prevViagensKeyRef.current = '';
      lastChangeRef.current = '';
      setIsFromCache(false);
      setCacheAge(null);
      clearCachedTrips();
    }
    setDriverNameState(name);
    driverNameRef.current = name;
    // O nome nunca se guarda no telemóvel: vem sempre da sessão do login (crachá).
    if (name && changed) syncViagens();
  }, [syncViagens]);

  // Trocar de dia: mostra logo a última lista guardada desse dia (se houver) e actualiza por trás («a actualizar…»);
  // sem lista guardada, esvazia e mostra o «a carregar» até chegar. Nunca fica a lista do dia anterior no ecrã.
  const loadDate = useCallback(
    (dateStr: string) => {
      setSelectedDate(dateStr);
      // selectedDateRef will update on next render; force sync with the new value
      selectedDateRef.current = dateStr;
      prevViagensKeyRef.current = '';
      const me = chaveMotorista(driverNameRef.current);
      const cached = me ? getCachedTrips<HubViagem[]>((dateStr || todayStr()) + ':' + me) : null;
      if (cached) {
        setViagens(cached.data);
        setIsFromCache(true);
        setCacheAge(cached.age);
        syncViagensSilent();
      } else {
        setViagens([]);
        setIsFromCache(false);
        setCacheAge(null);
        syncViagens();
      }
    },
    [syncViagens, syncViagensSilent],
  );

  const darBaixa = useCallback(
    async (id: string, rowIndex: string, cardId: string) => {
      try {
        const url = `${gasUrl}?action=completar&id=${encodeURIComponent(id)}&row=${encodeURIComponent(rowIndex)}&t=${Date.now()}${crachaPara(gasUrl)}`;
        const res = await fetch(url, { redirect: 'follow' });
        const data = await res.json();
        // Sessão recusada: nada fica marcado como feito; a página volta à senha
        if (crachaRecusado(data)) { setSessaoRecusada(true); return; }
        if (data.success) {
          // Mark locally as done before re-syncing
          setViagens((prev) =>
            prev.map((v) => {
              const vId = v.id || (v.client || '').replace(/\W/g, '');
              return String(vId) === String(cardId)
                ? { ...v, concluida: true, status: 'CONCLUIDA' }
                : v;
            }),
          );
        } else {
          alert('Erro: ' + (data.error || 'Não foi possível dar baixa'));
        }
      } catch (err) {
        console.error('[useDriverStore] darBaixa error:', err);
      }
    },
    [gasUrl, syncViagens],
  );

  const showNameplate = useCallback((name: string) => {
    setNameplateName(name);
    setNameplateOpen(true);
  }, []);

  const closeNameplate = useCallback(() => {
    setNameplateOpen(false);
    setNameplateName('');
  }, []);

  // ── Computed ────────────────────────────────────────────

  const stats: DriverStats = useMemo(() => {
    let chegadas = 0;
    let recolhas = 0;
    let totalPay = 0;

    for (const v of viagens) {
      const tipo = grupoTipo(detectTipo(v.origin, v.flight, v.type, v.tipoViagem));
      if (tipo === 'CHEGADA') chegadas++;
      else if (tipo === 'RECOLHA') recolhas++;
      totalPay += calcDriverPrice(v);
    }

    return { total: viagens.length, chegadas, recolhas, totalPay };
  }, [viagens]);

  const sortedViagens: HubViagem[] = useMemo(() => {
    return [...viagens].sort((a, b) => {
      const ta = cleanHora(a.pickupTime);
      const tb = cleanHora(b.pickupTime);
      return ta.localeCompare(tb);
    });
  }, [viagens]);

  // ── Mount: auto-sync (a identidade é injectada pela página via setDriverName,
  //    depois de validada contra a lista oficial ?action=motoristas) ──

  useEffect(() => {
    try {
      const savedSync = localStorage.getItem('hub_driver_last_sync');
      if (savedSync) setLastSyncTime(savedSync);
    } catch {
      // ignore
    }

    // Ping leve a cada 60s — só faz fetch completo se lastChange mudou
    const interval = setInterval(async () => {
      if (!driverNameRef.current || document.visibilityState !== 'visible') return;
      try {
        const pingRes = await fetch(`${gasUrl}?action=lastChange&t=${Date.now()}${crachaPara(gasUrl)}`, { redirect: 'follow' });
        const pingJson = await pingRes.json();
        if (crachaRecusado(pingJson)) { setSessaoRecusada(true); return; }
        const lc = (pingJson?.lastChange || '').toString();
        if (lc && lc === lastChangeRef.current) return;
        lastChangeRef.current = lc;
      } catch {
        // Fallback: se ping falhar, faz sync completo
      }
      syncViagensSilent();
    }, 60_000);

    // Sync immediately when tab becomes visible again (silent)
    const onVisibility = () => {
      if (document.visibilityState === 'visible' && driverNameRef.current) {
        syncViagensSilent();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [syncViagensSilent]);

  // ── Return ──────────────────────────────────────────────

  return {
    driverName,
    gasUrl,
    viagens,
    selectedDate,
    isLoading,
    isFromCache,
    lastSyncTime,
    cacheAge,
    nameplateOpen,
    nameplateName,
    stats,
    sortedViagens,
    backgroundRefreshing,
    sessaoRecusada,
    setDriverName,
    loadDate,
    syncViagens,
    syncViagensSilent,
    darBaixa,
    showNameplate,
    closeNameplate,
  };
}
