'use client';

import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  HubViagem,
  HUB_CENTRAL_URL,
  chaveMotorista,
  ordenarViagensPelaHora,
  todayStr,
} from '@/lib/trips';
import { getCachedTrips, setCachedTrips, clearCachedTrips } from '@/lib/trips-cache';
import { pedidoUnico, diaSeguinte } from '@/lib/listaDoDia';
import { crachaPara } from '@/lib/auth';
import { crachaRecusado } from '@/lib/motoristaSessao';
import { semRepetidas } from '@/lib/contagem';
import { aplicarPassos, lugarNoServidor, type Recusa, type Sinal, type TipoPasso } from '@/lib/passos';
import { usePassos } from '@/hooks/usePassos';

// ── Helpers ─────────────────────────────────────────────────

/** A hora a que a lista foi actualizada: «10:20» (hoje) ou «22/12 17:02». */
function horaDaLista(ms: number): string {
  const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('pt-PT', { timeZone: 'Europe/Lisbon', ...o }).format(new Date(ms));
  const dia = fmt({ day: '2-digit', month: '2-digit', year: 'numeric' }), hora = fmt({ hour: '2-digit', minute: '2-digit' });
  return dia === todayStr() ? hora : `${dia.slice(0, 5)} ${hora}`;
}

const MIN_ENTRE_LISTAS_MS = 60_000;   // ao voltar à app (Waze, WhatsApp…): só se pede a lista inteira se a última tiver mais do que isto
const LIMITE_LISTA_MS = 60_000;
/** Sem sinal de mudança, a lista pede-se na mesma ao fim disto: há mudanças (à mão na folha, por exemplo) que não dão sinal */
const LISTA_VELHA_MS = 5 * 60_000;
const LISTA_ACABADA_DE_PEDIR_MS = 30_000;

// ── Types ───────────────────────────────────────────────────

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
  sortedViagens: HubViagem[];
  backgroundRefreshing: boolean;
  /** O HUB-Central recusou o crachá ({ok:false, motivo:"sessao"}): a página volta à senha. */
  sessaoRecusada: boolean;
  setDriverName: (name: string) => void;
  loadDate: (dateStr: string) => void;
  syncViagens: () => Promise<void>;
  syncViagensSilent: () => Promise<void>;
  darBaixa: (id: string, rowIndex: string, cardId: string) => void;
  /** 23/12: o toque do motorista. O ecrã muda logo; a gravação segue por trás (src/lib/passos.ts). */
  darPasso: (viagem: HubViagem, tipo: TipoPasso) => void;
  sinalPassos: Sinal;
  recusas: Recusa[];
  fecharRecusa: (idPedido: string) => void;
  porGuardar: () => number;
  /** Pede já a lista de hoje, enquanto o nome ainda está a ser confirmado. Só se guarda: não se mostra. */
  prepararLista: (nome: string) => void;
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
  // 23/12: o dia da lista que está no ecrã, quando se pediu, e a hora do SERVIDOR quando a leu
  const [diaDaLista, setDiaDaLista] = useState('');
  const ultimaListaRef = useRef({ dia: '', em: 0, servidor: 0 });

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
      // Com limite: um pedido pendurado (rede fraca) não pode prender os seguintes, que esperam por ele
      const inicio = Date.now(), c = new AbortController(), h = setTimeout(() => c.abort(), LIMITE_LISTA_MS);
      try {
        const res = await fetch(url, { redirect: 'follow', signal: c.signal });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const json = await res.json();
        // Um erro do servidor não é um dia sem viagens: fica a lista que está. (Uma recusa, com «motivo», segue como sempre.)
        if (!Array.isArray(json) && !Array.isArray(json?.viagens) && !json?.motivo) throw new Error('sem lista');
        return { json, inicio };
      } finally {
        clearTimeout(h);
      }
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
      .then(({ json, inicio }) => {
        if (crachaRecusado(json) || chaveMotorista(driverNameRef.current) !== me) return;
        const raw: HubViagem[] = Array.isArray(json) ? json : (json.viagens || []);
        setCachedTrips(soAsDele(raw, me), amanha + ':' + me, inicio);
      })
      .catch(() => { preCarregadoRef.current = ''; });
  }, [pedirDia]);

  /** Uma lista acabada de chegar vai para o ecrã (se ainda for o dia que lá está). */
  const mostrarLista = useCallback((lista: HubViagem[], dia: string, inicio: number, servidor: number) => {
    if ((selectedDateRef.current || todayStr()) !== dia) return;
    if (ultimaListaRef.current.dia === dia && ultimaListaRef.current.em > inicio) return; // chegou depois de uma mais nova
    ultimaListaRef.current = { dia, em: inicio, servidor };
    setIsFromCache(false);
    setCacheAge(null);
    setLastSyncTime(horaDaLista(Date.now()));
    setDiaDaLista(dia);
    const key = JSON.stringify(lista);
    if (key !== prevViagensKeyRef.current) {
      prevViagensKeyRef.current = key;
      setViagens(lista);
    }
  }, []);

  /** A última lista guardada deste dia, com a hora a que foi actualizada. false = não há. */
  const mostrarGuardada = useCallback((me: string, dia: string): boolean => {
    const cached = getCachedTrips<HubViagem[]>(dia + ':' + me);
    if (!cached) return false;
    setViagens(soAsDele(cached.data, me));
    prevViagensKeyRef.current = '';
    ultimaListaRef.current = { dia, em: 0, servidor: 0 };
    setDiaDaLista(dia);
    setIsFromCache(true);
    setCacheAge(cached.age);
    setLastSyncTime(horaDaLista(cached.ts));
    return true;
  }, []);

  const syncViagensInternal = useCallback(async (silent: boolean) => {
    const name = driverNameRef.current;
    if (!name) return;

    const me = chaveMotorista(name);
    if (!me) return;

    // O dia deste pedido («» = hoje). Se, quando a resposta chegar, já estiver outro dia no ecrã, só se guarda.
    const dateParam = selectedDateRef.current || '';
    const dia = dateParam || todayStr();
    const dateKey = dia + ':' + me;
    if (silent) setBackgroundRefreshing(true);
    else setIsLoading(true);

    try {
      const { json, inicio } = await pedirDia(name, dia, dateParam);
      if (crachaRecusado(json)) { setSessaoRecusada(true); return; }
      const raw: HubViagem[] = Array.isArray(json) ? json : (json.viagens || []);
      // A resposta chegou depois de o motorista mudar ou sair: deita-a fora
      if (chaveMotorista(driverNameRef.current) !== me) return;

      // Cinto e suspensórios: só viagens cujo driver é EXACTAMENTE este motorista.
      const filtered = soAsDele(raw, me);
      setCachedTrips(filtered, dateKey, inicio);

      // Entretanto o motorista foi para outro dia: esta lista fica guardada, não vai para o ecrã
      mostrarLista(filtered, dia, inicio, Date.parse(json?.timestamp) || 0);
      listaLidaRef.current(dia, inicio, filtered);
      // Hoje no ecrã: o dia seguinte carrega-se por trás, para o «Amanhã» abrir logo
      if (dia === todayStr()) preCarregarAmanha(name);
    } catch (err) {
      console.error('[useDriverStore] sync error:', err);
    } finally {
      if (silent) setBackgroundRefreshing(false);
      else setIsLoading(false);
    }
  }, [pedirDia, preCarregarAmanha, mostrarLista]);

  const syncViagens = useCallback(() => syncViagensInternal(false), [syncViagensInternal]);
  const syncViagensSilent = useCallback(() => syncViagensInternal(true), [syncViagensInternal]);

  // ── Passos do motorista (23/12): o ecrã responde logo, a gravação segue por trás ──

  /** Na dúvida sobre um passo: a lista desse dia, pedida agora (não se junta a um pedido que já ia a caminho). */
  const lerDiaAgora = useCallback(async (dia: string): Promise<{ sessao: true } | { viagens: HubViagem[] }> => {
    const name = driverNameRef.current, me = chaveMotorista(name), inicio = Date.now();
    const c = new AbortController(), h = setTimeout(() => c.abort(), LIMITE_LISTA_MS);
    try {
      const url = `${gasUrl}?action=viagens&t=${inicio}&data=${encodeURIComponent(dia)}&motorista=${encodeURIComponent(name)}${crachaPara(gasUrl)}`;
      const res = await fetch(url, { redirect: 'follow', signal: c.signal });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const json = await res.json();
      if (crachaRecusado(json)) return { sessao: true };
      const raw = Array.isArray(json) ? json : json?.viagens;
      // sem lista (erro do servidor) não se conclui nada: nem que está gravado, nem que não está
      if (!Array.isArray(raw) || chaveMotorista(driverNameRef.current) !== me) throw new Error('sem lista');
      const lista = soAsDele(raw, me);
      setCachedTrips(lista, dia + ':' + me, inicio);
      mostrarLista(lista, dia, inicio, Date.parse(json?.timestamp) || 0);
      return { viagens: lista };
    } finally {
      clearTimeout(h);
    }
  }, [gasUrl, mostrarLista]);

  const passos = usePassos({
    lerDia: lerDiaAgora,
    aoSessaoRecusada: () => setSessaoRecusada(true),
    aoRecusar: () => { void syncViagensSilent(); },
  });
  // Chegou uma lista: os passos que ela já traz saem. Se ainda não trouxer um gravado há pouco, pede-se outra daí a pouco (24/12)
  const outraListaRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(outraListaRef.current), []);
  const listaLida = (dia: string, inicio: number, lista: HubViagem[]) => {
    const espera = passos.listaLida(dia, inicio, lista);
    clearTimeout(outraListaRef.current);
    if (espera !== null) outraListaRef.current = setTimeout(() => { if (document.visibilityState === 'visible') void syncViagensSilent(); }, espera + 100);
  };
  const listaLidaRef = useRef(listaLida);
  listaLidaRef.current = listaLida;

  // O que o ecrã mostra: a lista do servidor com os passos dele por cima
  const vistas = useMemo(
    () => aplicarPassos(viagens, passos.passos, diaDaLista, passos.agora, passos.desde),
    [viagens, passos.passos, passos.agora, passos.desde, diaDaLista],
  );
  const { dar, iniciar } = passos;
  const darPasso = useCallback((v: HubViagem, tipo: TipoPasso) => {
    const naLista = viagens.find((x) => x.id === v.id); // como o servidor a mostrou, sem os passos por cima
    dar(v, tipo, diaDaLista || todayStr(), naLista ? lugarNoServidor(naLista) : 0);
  }, [dar, diaDaLista, viagens]);

  const prepararLista = useCallback((nome: string) => {
    const me = chaveMotorista(nome), dia = todayStr();
    if (!me || driverNameRef.current) return;
    pedirDia(nome, dia, '')
      .then(({ json, inicio }) => {
        if (crachaRecusado(json)) return; // quem trata da sessão é o pedido da lista oficial
        const raw: HubViagem[] = Array.isArray(json) ? json : (json.viagens || []);
        // Já entrou (o pedido foi partilhado e ele próprio guarda) ou saiu entretanto: não se guarda nada aqui
        if (driverNameRef.current || !crachaPara(gasUrl)) return;
        setCachedTrips(soAsDele(raw, me), dia + ':' + me, inicio);
      })
      .catch(() => { /* o pedido normal volta a tentar */ });
  }, [pedirDia, gasUrl]);

  // ── Actions ─────────────────────────────────────────────

  const setDriverName = useCallback((name: string) => {
    const me = chaveMotorista(name), antes = chaveMotorista(driverNameRef.current), changed = me !== antes;
    if (changed) {
      // Sem contaminação entre identidades: limpa a memória antes de voltar a pedir. O que está guardado só se apaga ao sair ou ao
      // trocar de motorista (23/12: ao abrir a app ficava apagado e a última lista nunca aparecia). A chave leva o motorista.
      setViagens([]);
      prevViagensKeyRef.current = '';
      lastChangeRef.current = '';
      ultimaListaRef.current = { dia: '', em: 0, servidor: 0 };
      setIsFromCache(false);
      setCacheAge(null);
      if (antes) clearCachedTrips();
    }
    setDriverNameState(name);
    driverNameRef.current = name;
    if (changed) iniciar(name); // os passos dele entram no mesmo desenho que a lista guardada
    // O nome nunca se guarda no telemóvel: vem sempre da sessão do login (crachá).
    if (!name || !changed) return;
    const dia = selectedDateRef.current || todayStr(), guardada = getCachedTrips<HubViagem[]>(dia + ':' + me);
    if (!mostrarGuardada(me, dia)) { void syncViagens(); return; }
    if (guardada && Date.now() - guardada.ts < LISTA_ACABADA_DE_PEDIR_MS) {
      // Chegou agora mesmo, enquanto o nome se confirmava: não se pede outra vez
      ultimaListaRef.current = { dia, em: guardada.ts, servidor: 0 };
      setIsFromCache(false);
      setCacheAge(null);
      preCarregarAmanha(name);
      return;
    }
    void syncViagensSilent();
  }, [syncViagens, syncViagensSilent, mostrarGuardada, preCarregarAmanha, iniciar]);

  // Trocar de dia: mostra logo a última lista guardada desse dia (se houver) e actualiza por trás («a actualizar…»);
  // sem lista guardada, esvazia e mostra o «a carregar» até chegar. Nunca fica a lista do dia anterior no ecrã.
  const loadDate = useCallback(
    (dateStr: string) => {
      setSelectedDate(dateStr);
      // selectedDateRef will update on next render; force sync with the new value
      selectedDateRef.current = dateStr;
      prevViagensKeyRef.current = '';
      const me = chaveMotorista(driverNameRef.current);
      if (me && mostrarGuardada(me, dateStr || todayStr())) {
        syncViagensSilent();
      } else {
        setViagens([]);
        setDiaDaLista(dateStr || todayStr());
        setIsFromCache(false);
        setCacheAge(null);
        syncViagens();
      }
    },
    [syncViagens, syncViagensSilent, mostrarGuardada],
  );

  // O gesto de concluir (segurar e arrastar o cartão): também responde logo e segue por trás
  const darBaixa = useCallback(
    (id: string, rowIndex: string, cardId: string) => {
      const v = vistas.find((x) => (id ? x.id === id : (x.client || '').replace(/\W/g, '') === cardId));
      if (v) darPasso({ ...v, rowIndex: v.rowIndex ?? rowIndex }, 'CONCLUIR');
    },
    [vistas, darPasso],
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

  const sortedViagens: HubViagem[] = useMemo(() => {
    // Ordem cronológica pela hora que vale (a hora grande do cartão: a nova do voo, quando existe)
    return ordenarViagensPelaHora(semRepetidas(vistas));
  }, [vistas]);

  // ── Mount: auto-sync (a identidade é injectada pela página via setDriverName,
  //    depois de validada contra a lista oficial ?action=motoristas) ──

  useEffect(() => {
    // Ping leve: só pede a lista inteira se alguma coisa mudou DEPOIS da que está no ecrã
    const verSeMudou = async () => {
      if (!driverNameRef.current || document.visibilityState !== 'visible') return;
      try {
        const pingRes = await fetch(`${gasUrl}?action=lastChange&t=${Date.now()}${crachaPara(gasUrl)}`, { redirect: 'follow' });
        const pingJson = await pingRes.json();
        if (crachaRecusado(pingJson)) { setSessaoRecusada(true); return; }
        const lc = (pingJson?.lastChange || '').toString();
        const dantes = lastChangeRef.current;
        lastChangeRef.current = lc;
        const velha = Date.now() - ultimaListaRef.current.em >= LISTA_VELHA_MS;
        if (lc && lc === dantes && !velha) return;
        // Os dois relógios são do servidor. A lista lê a folha antes de carimbar a hora: 30 s de folga
        const mudou = Date.parse(lc), lida = ultimaListaRef.current.servidor;
        if (mudou && lida && mudou < lida - 30_000 && !velha) return;
      } catch {
        // Fallback: se ping falhar, faz sync completo
      }
      syncViagensSilent();
    };
    // a cada 60s
    const interval = setInterval(verSeMudou, 60_000);

    // Ao voltar à app: a lista inteira, a não ser que a do ecrã tenha menos de 1 minuto (idas e voltas ao Waze)
    const onVisibility = () => {
      if (document.visibilityState !== 'visible' || !driverNameRef.current) return;
      if (Date.now() - ultimaListaRef.current.em >= MIN_ENTRE_LISTAS_MS) syncViagensSilent();
    };
    // Voltou a rede: a lista do ecrã pode ser a guardada
    const onOnline = () => { if (driverNameRef.current && document.visibilityState === 'visible') syncViagensSilent(); };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('online', onOnline);

    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('online', onOnline);
    };
  }, [syncViagensSilent, gasUrl]);

  // ── Return ──────────────────────────────────────────────

  return {
    driverName,
    gasUrl,
    viagens: vistas,
    selectedDate,
    isLoading,
    isFromCache,
    lastSyncTime,
    cacheAge,
    nameplateOpen,
    nameplateName,
    sortedViagens,
    backgroundRefreshing,
    sessaoRecusada,
    setDriverName,
    loadDate,
    syncViagens,
    syncViagensSilent,
    darBaixa,
    darPasso,
    sinalPassos: passos.sinal,
    recusas: passos.recusas,
    fecharRecusa: passos.fecharRecusa,
    porGuardar: passos.porGuardar,
    prepararLista,
    showNameplate,
    closeNameplate,
  };
}
