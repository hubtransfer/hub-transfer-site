"use client";

// 28/12: a escala do dia no painel do gestor — o interruptor ON/OFF e o «Automático». Só /admin/trips (papel admin) importa isto.
import { useCallback, useEffect, useRef, useState } from "react";
import { HUB_CENTRAL_URL, DRIVERS_FALLBACK, chaveMotorista, dateToISO, todayStr, type Driver, type HubViagem } from "@/lib/trips";
import { crachaParam } from "@/lib/cracha";
import { avisarSeRecusada } from "@/lib/motoristaSessao";
import { estadoDaViagem, motoristaDaViagem } from "@/lib/contagem";
import { distribuir, type Escala, type QuemTrabalha } from "@/lib/escalaAutomatica";
import {
  dadasPeloAutomatico, diasAntes, eMpv, guardarLinhas, guardarTelemovel, horaLisboa, horaMarcada, idDoCartao, juntarDia, lerDadas, lerSemana, linhasDoDia,
  marcarDada, porDar, prepararViagens, quemFez, quemTrabalha, razaoCurta, semMotorista as estaSemMotorista, telemovelDaLista, telemovelGuardado, tipoEscala,
  type Linha, type Momento, type Semana,
} from "@/lib/escalaPreparar";
import type { RespostaTroca, RespostaVarias } from "@/hooks/useTripsStore";

type Store = {
  drivers: Driver[]; diaList: HubViagem[]; selectedDate: string; hubViagensSyncStatus: string;
  darMotorista: (v: HubViagem, nome: string) => Promise<RespostaTroca>;
  darVarias: (dia: string, dar: Gravacao[]) => Promise<RespostaVarias>;
  lerDiaAgora: (dia: string) => Promise<HubViagem[] | null>;
  espreitarDia: (dia: string) => Promise<HubViagem[] | null>;
  diaGuardado: (dia: string) => HubViagem[];
  loadDate: (dia: string) => void;
  viagemAgora: (cardId: string) => HubViagem | undefined;
  diaSetDriver: (cardId: string, driver: string) => void;
};
type Resposta = { ok: boolean; ligado: boolean; motivo: string; porDia?: boolean };
type Gravacao = { v: HubViagem; motorista: string };
/** «16:55» e a razão, ou para quem era */
export type PorDar = { id: string; hora: string; texto: string };
export type Resumo = { resumo: Escala["resumo"]; sobram: PorDar[]; falharam: PorDar[]; falharamCom: boolean; dadas: number };
/** escolher → a janela dos vistos · contas → a preparar · a_gravar → «7 de 20» · fim → o resumo */
export type FaseEscala = "fechada" | "escolher" | "contas" | "a_gravar" | "fim";

const naoRespondeu = "O servidor não respondeu.";
/** Um pedido da escala. As recusas do portão da sessão trazem «message»; as da escala, só «motivo». */
async function pedir(query: string): Promise<Resposta> {
  try {
    const res = await fetch(`${HUB_CENTRAL_URL}?${query}&t=${Date.now()}${crachaParam()}`, { redirect: "follow", signal: AbortSignal.timeout(90_000) });
    const r = (await res.json()) as { ok?: boolean; ligado?: boolean; porDia?: boolean; motivo?: string; message?: string };
    if (avisarSeRecusada(r)) return { ok: false, ligado: false, motivo: "A sessão terminou." };
    if (r?.ok === true && typeof r.ligado === "boolean") return { ok: true, ligado: r.ligado, motivo: "", porDia: r.porDia === true };
    return { ok: false, ligado: false, motivo: String(r?.message || r?.motivo || "O servidor não confirmou.") };
  } catch {
    return { ok: false, ligado: false, motivo: naoRespondeu };
  }
}

export function useEscala(store: Store, nomeSessao: string) {
  const storeRef = useRef(store);
  storeRef.current = store;
  const vivo = useRef(true), ocupado = useRef(false);
  useEffect(() => {
    vivo.current = true;
    // A página fecha-se a meio: não segue mais nada, e a que ia a caminho fica anotada como do Automático
    const saiu = () => { vivo.current = false; };
    const voltou = (e: PageTransitionEvent) => { if (!e.persisted) return; if (ocupado.current) window.location.reload(); else vivo.current = true; };
    window.addEventListener("pagehide", saiu); window.addEventListener("pageshow", voltou);
    return () => { vivo.current = false; window.removeEventListener("pagehide", saiu); window.removeEventListener("pageshow", voltou); };
  }, []);

  // ── ON/OFF ──
  // Cada dia tem o seu; hoje está sempre em ON e os dias passados não têm. O servidor antigo só tem um estado, igual para todos os dias
  // a seguir a hoje: responde sem «porDia», e então o que ele diz de um dia apaga o que se sabia dos outros.
  const diaNoEcra = store.selectedDate || todayStr();
  const diaRef = useRef(diaNoEcra);
  diaRef.current = diaNoEcra;
  const [estados, setEstados] = useState<Record<string, boolean>>({});
  const [erros, setErros] = useState<Record<string, string>>({});
  const [diaAMudar, setDiaAMudar] = useState("");
  const aMudarRef = useRef(false), porDia = useRef<boolean | null>(null);
  const vez = useRef(0), certa = useRef<Record<string, number>>({});   // por dia: a leitura ou mudança mais nova; uma resposta mais antiga não conta

  const porErro = (d: string, texto: string) => setErros((x) => ({ ...x, [d]: texto }));
  const porEstado = (d: string, on: boolean) => setEstados((x) => (porDia.current ? { ...x, [d]: on } : { [d]: on, [diaRef.current]: on }));
  const lerEstado = useCallback(async (d: string): Promise<Resposta> => {
    const minha = ++vez.current;
    certa.current[d] = minha;
    const r = await pedir(`action=escalaEstado&dia=${dateToISO(d)}`);
    if (certa.current[d] === minha && vivo.current) {
      if (r.ok) porDia.current = !!r.porDia;
      // o servidor antigo só tem um estado: vale o da leitura mais nova, seja de que dia for
      if (r.ok && (r.porDia || minha === vez.current)) { porEstado(d, r.ligado); porErro(d, ""); }
      else if (!r.ok) porErro(d, `Não li o ON/OFF: ${r.motivo}`);
    }
    return r;
  }, []);
  useEffect(() => {
    if (!nomeSessao) return;
    const ler = () => { if (!aMudarRef.current && dateToISO(diaNoEcra) >= dateToISO(todayStr())) void lerEstado(diaNoEcra); };
    ler();
    const voltou = () => { if (document.visibilityState === "visible") ler(); };
    document.addEventListener("visibilitychange", voltou);
    return () => document.removeEventListener("visibilitychange", voltou);
  }, [nomeSessao, diaNoEcra, lerEstado]);

  // ── «O teu telemóvel» ──
  const [pedeTel, setPedeTel] = useState<{ aviso: string } | null>(null);
  const respostaTel = useRef<((tel: string) => void) | null>(null);
  const perguntarTel = (aviso: string) => new Promise<string>((ok) => { respostaTel.current = ok; setPedeTel({ aviso }); });
  const responderTel = (tel: string) => { setPedeTel(null); respostaTel.current?.(tel.replace(/\D/g, "")); respostaTel.current = null; };

  /** Só muda no ecrã com a resposta do backend. Devolve o motivo («» = confirmado). */
  const definir = async (d: string, querer: boolean): Promise<string> => {
    if (aMudarRef.current) return "A escala já está a mudar.";
    aMudarRef.current = true; setDiaAMudar(d); porErro(d, "");
    const nova = () => { certa.current[d] = ++vez.current; };
    const mandar = (tel: string) => { nova(); return pedir(`action=escalaDefinir&admin=${encodeURIComponent(tel)}&ligado=${querer}&dia=${dateToISO(d)}`); };
    try {
      let tel = telemovelGuardado(nomeSessao) || telemovelDaLista(storeRef.current.drivers, nomeSessao), r: Resposta | null = null;
      if (tel) r = await mandar(tel);
      if (!r || /sem permiss/i.test(r.motivo)) {
        tel = await perguntarTel(r ? "O número que tenho não tem permissão para mudar a escala." : "");
        if (!tel) return "Falta o teu telemóvel.";
        r = await mandar(tel);
        if (r.ok) guardarTelemovel(nomeSessao, tel);
      }
      if (/sem permiss/i.test(r.motivo)) return "Esse telemóvel não tem permissão para mudar a escala.";
      // a resposta perdeu-se: o que o backend diz agora é que conta
      if (r.motivo === naoRespondeu) { const agora = await pedir(`action=escalaEstado&dia=${dateToISO(d)}`); if (agora.ok) { r = agora; if (r.ligado !== querer) { nova(); porEstado(d, r.ligado); return naoRespondeu; } } }
      if (!r.ok) return r.motivo;
      if (r.porDia) porDia.current = true;
      nova(); porEstado(d, r.ligado);
      return r.ligado === querer ? "" : "O servidor não confirmou a mudança.";
    } finally {
      aMudarRef.current = false; setDiaAMudar("");
      // mudou-se de dia entretanto: o que está agora no ecrã ainda não foi lido, ou (servidor antigo) mudou também
      const agora = diaRef.current;
      if (vivo.current && agora !== d && dateToISO(agora) >= dateToISO(todayStr())) void lerEstado(agora);
    }
  };
  const mudarPara = async (querer: boolean) => {
    const d = diaNoEcra;
    if (d === todayStr() || passado || ligado === null || ligado === querer || ocupado.current || aMudarRef.current) return;
    const motivo = await definir(d, querer);
    if (motivo) porErro(d, `Não mudou: ${motivo}`);
  };

  // ── Quem trabalhou nos últimos 7 dias: um dia de cada vez, por trás, uma vez por dia neste aparelho ──
  const [semana, setSemana] = useState<Semana>({ dia: "", lidos: [], nomes: [], mpv: [] });
  const [semanaFalhou, setSemanaFalhou] = useState(false);
  const [paginaAberta, setPaginaAberta] = useState(false);
  useEffect(() => { if (store.hubViagensSyncStatus === "online") setPaginaAberta(true); }, [store.hubViagensSyncStatus]);
  useEffect(() => {
    if (!nomeSessao || !paginaAberta) return;
    let parar = false;
    const espera = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
    void (async () => {
      const hoje = todayStr();
      let s = lerSemana(hoje);
      setSemana(s);
      const faltam = diasAntes(hoje, 7).filter((d) => !s.lidos.includes(d));
      if (faltam.length) await espera(3000);   // primeiro a página
      for (const d of faltam) {
        while (!parar && (ocupado.current || document.hidden)) await espera(1000);
        if (parar) return;
        const lista = await storeRef.current.espreitarDia(d);
        if (parar) return;
        if (!lista) { setSemanaFalhou(true); return; }
        s = juntarDia(s, d, lista);
        setSemana(s);
      }
    })();
    return () => { parar = true; };
  }, [nomeSessao, paginaAberta]);

  // ── Automático ──
  const [fase, setFase] = useState<FaseEscala>("fechada");
  const [janela, setJanela] = useState(false);   // fechar a janela a meio não pára a gravação
  const [abertos, setAbertos] = useState<Set<string>>(new Set());
  const [doDiaHoje, setDoDiaHoje] = useState<{ nomes: string[]; mpv: string[] }>({ nomes: [], mpv: [] });
  const [dia, setDia] = useState("");
  const [linhas, setLinhas] = useState<Linha[]>([]);
  const [refazer, setRefazer] = useState(false);
  const [recusa, setRecusa] = useState("");
  const [progresso, setProgresso] = useState({ feitas: 0, total: 0, deUmaVez: false });
  const [fim, setFim] = useState<Resumo | null>(null);
  const plano = useRef<{ quem: QuemTrabalha[]; lista: HubViagem[]; sobram: PorDar[]; falharam: Gravacao[]; dadas: number } | null>(null);

  const momento = (d: string): Momento => ({ dia: d, hoje: todayStr(), agora: horaLisboa() });
  const noEcra = momento(diaNoEcra), passado = dateToISO(diaNoEcra) < dateToISO(noEcra.hoje), eHoje = diaNoEcra === noEcra.hoje;
  const ligado = eHoje ? true : estados[diaNoEcra] ?? null;
  const livres = porDar(store.diaList, noEcra), semMotorista = livres.length;
  const doDia = store.diaList.filter((v) => estadoDaViagem(v) !== "cancelada");
  const doAutomatico = ligado === false && !passado ? dadasPeloAutomatico(store.diaList, lerDadas(diaNoEcra), noEcra) : [];
  const comRefazer = refazer && doAutomatico.length > 0;
  const aDistribuir = comRefazer ? [...livres, ...doAutomatico] : livres;
  const mpvADistribuir = aDistribuir.filter((v) => eMpv(v) && tipoEscala(v) !== "PASSEIO").length;
  const listaFalhou = store.drivers === DRIVERS_FALLBACK;
  const idsRefazer = new Set(comRefazer ? doAutomatico.map(idDoCartao) : []);
  const jaTem: Record<string, number> = {};
  for (const v of doDia) if (!idsRefazer.has(idDoCartao(v))) jaTem[motoristaDaViagem(v)] = (jaTem[motoristaDaViagem(v)] ?? 0) + 1;

  // Quem aparece: com viagens nos últimos 7 dias, hoje ou no dia do ecrã. Se a leitura falhou, todos.
  const trabalhou = (k: string) => semana.nomes.includes(k) || doDiaHoje.nomes.includes(k);
  const todos = semanaFalhou || (semana.lidos.length >= 7 && !linhas.some((l) => trabalhou(chaveMotorista(l.nome))));
  const fazMpv = (l: Linha) => l.mpv ?? (semana.mpv.includes(chaveMotorista(l.nome)) || doDiaHoje.mpv.includes(chaveMotorista(l.nome)));
  /** Por ordem alfabética; os que chegaram com a janela já aberta ficam no fim. Procurar junta outros, cada um no seu lugar. */
  const aVista = (procura: string): Linha[] => {
    const q = chaveMotorista(procura), tarde: Linha[] = [], cedo: Linha[] = [];
    for (const l of linhas) {
      const k = chaveMotorista(l.nome), aberto = abertos.has(k), chegou = !aberto && (todos || trabalhou(k));
      if (q ? !(l.visto || k.includes(q)) : !(aberto || chegou || l.visto)) continue;
      (chegou ? tarde : cedo).push(l);
    }
    return [...cedo, ...tarde];
  };

  const abrir = () => {
    if (ocupado.current) return;
    const novas = linhasDoDia(listaFalhou ? [] : store.drivers, diaNoEcra), a = quemFez(store.diaList), b = quemFez(store.diaGuardado(noEcra.hoje));
    const fez = { nomes: [...a.nomes, ...b.nomes], mpv: [...a.mpv, ...b.mpv] };
    const recente = (k: string) => semana.nomes.includes(k) || fez.nomes.includes(k), nenhum = !novas.some((l) => recente(chaveMotorista(l.nome)));
    setAbertos(new Set(novas.filter((l) => l.visto || semanaFalhou || (nenhum && semana.lidos.length >= 7) || recente(chaveMotorista(l.nome))).map((l) => chaveMotorista(l.nome))));
    setDoDiaHoje(fez); setDia(diaNoEcra); setLinhas(novas); setRefazer(!semMotorista && doAutomatico.length > 0); setRecusa(""); setFase("escolher"); setJanela(true);
  };
  const fechar = () => { setJanela(false); if (!ocupado.current) setFase("fechada"); };
  const verEscala = () => { fechar(); if (dia !== diaNoEcra) store.loadDate(dia); };
  const mudarLinha = (nome: string, x: Partial<Linha>) => {
    const novas = linhas.map((l) => (l.nome === nome ? { ...l, ...x } : l)), k = chaveMotorista(nome);
    // encontrado na procura: fica à vista, no lugar onde estava
    if (!abertos.has(k) && !todos && !trabalhou(k)) setAbertos(new Set([...abertos, k]));
    setLinhas(novas); guardarLinhas(novas, dia, todayStr());
  };

  /** Ao refazer, uma viagem que não muda fica com quem já a tinha */
  const comoLinha = (v: HubViagem, texto: string): PorDar =>
    ({ id: idDoCartao(v), hora: horaMarcada(v) || "--:--", texto: estaSemMotorista(v) ? texto : `${texto}. Continua com ${v.driver}` });
  /** De amanhã em diante, com esse dia em ON, os motoristas viam tudo a meio: primeiro OFF só nesse dia, e confirmado. Hoje não tem OFF. */
  const garantirOff = async (d: string): Promise<string> => {
    if (d === todayStr()) return "";
    const agora = await lerEstado(d);
    if (!agora.ok) return `Não consegui ler o estado da escala. ${agora.motivo}`;
    if (!agora.ligado) return "";
    const motivo = await definir(d, false);
    return motivo ? `A escala não passou a OFF. ${motivo}` : "";
  };

  /** Só se manda tudo de uma vez a um servidor novo: o antigo não conhece o pedido e guardava-o no registo dele */
  const semVarias = useRef(false);
  const deUmaVez = async (d: string): Promise<boolean> => {
    if (semVarias.current) return false;
    if (porDia.current === null) await lerEstado(d);
    return porDia.current === true;
  };

  /** Todas num só pedido ou, se o servidor ainda não souber, uma de cada vez à espera da resposta */
  const gravarTodas = async (d: string, lista: Gravacao[]) => {
    const p = plano.current!, hoje = todayStr();
    p.falharam = [];
    const porSaber = new Map<string, string>(), ficou = new Map<string, string>();   // cartão → o motorista com que ficou mesmo
    /** entretanto alguém escolheu à mão, cancelou ou começou esta viagem: fica como está */
    const mudou = (g: Gravacao): boolean => {
      const id = idDoCartao(g.v), agora = storeRef.current.viagemAgora(id);
      if (!agora || (motoristaDaViagem(agora) === motoristaDaViagem(g.v) && estadoDaViagem(agora) === "por_fazer")) return false;
      ficou.set(id, String(agora.driver ?? ""));
      return true;
    };
    const guardar = async (g: Gravacao, antes: string, r: RespostaTroca) => {
      const { v, motorista } = g, id = idDoCartao(v);
      if (r.ok) { p.dadas++; ficou.set(id, motorista); }
      else { if (r.semResposta) porSaber.set(id, antes); else marcarDada(d, id, antes, hoje); p.falharam.push(g); }
      // escolheu-se outro neste cartão enquanto se gravava: essa escolha grava-se por último
      const mao = aMao.current[id];
      if (mao) { delete aMao.current[id]; marcarDada(d, id, "", hoje); p.falharam = p.falharam.filter((x) => x.v !== v); ficou.set(id, mao); await storeRef.current.darMotorista(v, mao); }
    };
    const marcar = (g: Gravacao): string => {   // antes de gravar: se a página se fechar a meio, sabe-se de quem foi
      const id = idDoCartao(g.v), antes = lerDadas(d)[id] ?? "";
      marcarDada(d, id, g.motorista, hoje);
      return antes;
    };
    let porGravar = lista, perdida = false;
    if (lista.length && (await deUmaVez(d))) {
      const juntas = lista.filter((g) => g.v.id && g.v.rowIndex && !mudou(g)), antes = juntas.map(marcar);
      setProgresso({ feitas: 0, total: juntas.length, deUmaVez: true }); setFase("a_gravar");
      const r = juntas.length ? await storeRef.current.darVarias(d, juntas) : {};
      if (r !== "desconhecida" && Object.values(r).some((x) => x.semResposta)) await new Promise((ok) => setTimeout(ok, 300));
      if (!vivo.current) return;
      if (r === "desconhecida") { semVarias.current = true; juntas.forEach((g, i) => marcarDada(d, idDoCartao(g.v), antes[i], hoje)); }
      else {
        for (let i = 0; i < juntas.length; i++) await guardar(juntas[i], antes[i], r[idDoCartao(juntas[i].v)]);
        perdida = porSaber.size > 0;
        porGravar = lista.filter((g) => !(g.v.id && g.v.rowIndex));
      }
    }
    if (porGravar.length) { setProgresso({ feitas: 0, total: porGravar.length, deUmaVez: false }); setFase("a_gravar"); }
    for (let i = 0; i < porGravar.length && vivo.current; i++) {
      const g = porGravar[i];
      if (!mudou(g)) {
        const antes = marcar(g), r = await storeRef.current.darMotorista(g.v, g.motorista);
        // Sem resposta pode ser a página a fechar-se (o pedido cai antes do aviso): espera um instante e não segue
        if (r.semResposta) await new Promise((ok) => setTimeout(ok, 300));
        if (!vivo.current) return;
        await guardar(g, antes, r);
      }
      if (vivo.current) setProgresso({ feitas: i + 1, total: porGravar.length, deUmaVez: false });
    }
    if (!vivo.current) return;
    // Sem resposta não se sabe se ficou: a folha é que diz. Se foram todas de uma vez, o servidor pode ainda estar a gravar: vê-se mais vezes
    let lida = p.falharam.length ? await storeRef.current.lerDiaAgora(d) : null;
    const falta = () => !lida || p.falharam.some((g) => porSaber.has(idDoCartao(g.v)) && !lida!.some((v) => idDoCartao(v) === idDoCartao(g.v) && motoristaDaViagem(v) === chaveMotorista(g.motorista)));
    for (let n = 0; perdida && n < 4 && vivo.current && falta(); n++) { await new Promise((ok) => setTimeout(ok, 4000)); lida = (await storeRef.current.lerDiaAgora(d)) ?? lida; }
    if (!vivo.current) return;
    if (lida) {
      const naFolha = new Map(lida.map((v) => [idDoCartao(v), v]));
      p.falharam = p.falharam.filter((g) => {
        const v = naFolha.get(idDoCartao(g.v)), gravou = !!v && motoristaDaViagem(v) === chaveMotorista(g.motorista);
        if (gravou) { p.dadas++; ficou.set(idDoCartao(g.v), g.motorista); marcarDada(d, idDoCartao(g.v), g.motorista, hoje); }
        else if (porSaber.has(idDoCartao(g.v))) marcarDada(d, idDoCartao(g.v), porSaber.get(idDoCartao(g.v))!, hoje);
        // na folha já está outro motorista: alguém escolheu entretanto, e fica como está
        if (!gravou && v && motoristaDaViagem(v) !== motoristaDaViagem(g.v)) { marcarDada(d, idDoCartao(g.v), "", hoje); ficou.set(idDoCartao(g.v), String(v.driver ?? "")); return false; }
        return !gravou;
      });
    }
    for (const [id, nome] of Object.entries(aMao.current)) ficou.set(id, nome);
    p.lista = p.lista.map((v) => { const nome = ficou.get(idDoCartao(v)); return nome === undefined ? v : { ...v, driver: nome }; });
    // O dia de cada um com o que ficou mesmo gravado
    const nomes = storeRef.current.drivers.map((x) => x.name);
    setFim({
      resumo: distribuir(prepararViagens(p.lista, new Set(), nomes, momento(d)), p.quem).resumo,
      sobram: p.sobram, falharam: p.falharam.map((g) => comoLinha(g.v, `Era para ${g.motorista}`)), falharamCom: p.falharam.some((g) => !estaSemMotorista(g.v)), dadas: p.dadas,
    });
    setFase("fim"); setJanela(true);
  };

  const correr = async (fazer: () => Promise<string>, seFalhar: FaseEscala) => {
    if (ocupado.current) return;   // dois toques: corre uma vez
    ocupado.current = true; aMao.current = {}; setRecusa(""); setFase("contas");
    try {
      const motivo = await fazer();
      if (motivo) { setRecusa(motivo); setFase(seFalhar); setJanela(true); }
    } catch (e) {
      console.error("escala automática:", e);
      setRecusa("Alguma coisa falhou. Tenta outra vez."); setFase(seFalhar); setJanela(true);
    } finally { if (vivo.current) ocupado.current = false; }
  };

  const distribuirDia = () => correr(async () => {
    const lugar = (nome: string) => storeRef.current.drivers.findIndex((x) => x.name === nome);
    const quem = quemTrabalha(linhas, fazMpv).sort((a, b) => lugar(a.nome) - lugar(b.nome)), d = dia;   // às contas vai a ordem da lista, como sempre
    const off = await garantirOff(d);
    if (off) return `Não distribuí nada. ${off}`;
    const lista = await storeRef.current.lerDiaAgora(d);
    if (!lista) return "Não distribuí nada. Não consegui ler as viagens do dia.";
    const m = momento(d), livres = [...porDar(lista, m), ...(comRefazer ? dadasPeloAutomatico(lista, lerDadas(d), m) : [])];
    if (!livres.length) return "Já não há viagens por dar neste dia.";
    await new Promise((ok) => setTimeout(ok, 60));   // deixa o ecrã mostrar «A fazer as contas»
    const ids = new Set(livres.map(idDoCartao)), porId = new Map(livres.map((v) => [idDoCartao(v), v]));
    const r = distribuir(prepararViagens(lista, ids, storeRef.current.drivers.map((x) => x.name), m), quem);
    const sobram = [
      ...r.sobram.map((s) => comoLinha(porId.get(s.id)!, razaoCurta(s.porque))),
      ...livres.filter((v) => !horaMarcada(v)).map((v) => comoLinha(v, "Não tem hora")),
    ].sort((a, b) => a.hora.localeCompare(b.hora));
    plano.current = { quem, lista, sobram, falharam: [], dadas: 0 };
    const dar = r.dar.map((x) => ({ v: porId.get(x.id)!, motorista: x.motorista })).sort((a, b) => horaMarcada(a.v).localeCompare(horaMarcada(b.v)));
    const iguais = dar.filter((g) => motoristaDaViagem(g.v) === chaveMotorista(g.motorista));
    plano.current.dadas = iguais.length;   // ao refazer, as que ficam com o mesmo motorista já estão gravadas
    await gravarTodas(d, dar.filter((g) => !iguais.includes(g)));
    return "";
  }, "escolher");

  const tentarOutraVez = () => correr(async () => {
    const off = await garantirOff(dia);
    if (off) return `Não gravei. ${off}`;
    await gravarTodas(dia, plano.current?.falharam ?? []);
    return "";
  }, "fim");

  // ── A lista do cartão, à mão: deixa de ser do Automático ──
  const aMao = useRef<Record<string, string>>({});
  const escolherAMao = (cardId: string, driver: string) => {
    if (ocupado.current && driver) aMao.current[cardId] = driver;
    marcarDada(diaNoEcra, cardId, "", todayStr());
    store.diaSetDriver(cardId, driver);
  };

  return {
    ligado, aMudar: diaAMudar === diaNoEcra, mudaOutro: !!diaAMudar && diaAMudar !== diaNoEcra, eHoje, erro: eHoje ? "" : erros[diaNoEcra] ?? "", lerEstado: () => lerEstado(diaNoEcra), mudarPara, pedeTel, responderTel,
    diaNoEcra, passado, total: doDia.length, porLer: !doDia.length && store.hubViagensSyncStatus !== "online",
    semMotorista, algumaSem: doDia.some(estaSemMotorista), podeRefazer: !semMotorista && doAutomatico.length > 0,
    fase, janela, dia, linhas, aVista, mudarLinha, fazMpv, abrir, fechar, verEscala, aDistribuir: aDistribuir.length, mpvADistribuir, jaTem, listaFalhou, recusa, progresso, fim,
    doAutomatico: doAutomatico.length, refazer: comRefazer, setRefazer, distribuirDia, tentarOutraVez, escolherAMao,
    aTrabalhar: fase === "contas" || fase === "a_gravar",
  };
}
export type EscalaEstado = ReturnType<typeof useEscala>;
