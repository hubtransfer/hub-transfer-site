"use client";

// 28/12: a escala do dia no painel do gestor — o interruptor ON/OFF e o «Automático». Só /admin/trips (papel admin) importa isto.
import { useCallback, useEffect, useRef, useState } from "react";
import { HUB_CENTRAL_URL, DRIVERS_FALLBACK, chaveMotorista, todayStr, type Driver, type HubViagem } from "@/lib/trips";
import { crachaParam } from "@/lib/cracha";
import { avisarSeRecusada } from "@/lib/motoristaSessao";
import { estadoDaViagem, motoristaDaViagem } from "@/lib/contagem";
import { distribuir, type Escala, type QuemTrabalha } from "@/lib/escalaAutomatica";
import {
  dadasPeloAutomatico, guardarLinhas, guardarRecentes, guardarTelemovel, horaLisboa, horaMarcada, idDoCartao, lerDadas, linhasDoDia,
  marcarDada, porDar, prepararViagens, quemTrabalha, telemovelDaLista, telemovelGuardado, type Linha, type Momento,
} from "@/lib/escalaPreparar";
import type { RespostaTroca } from "@/hooks/useTripsStore";

type Store = {
  drivers: Driver[]; diaList: HubViagem[]; selectedDate: string;
  darMotorista: (v: HubViagem, nome: string) => Promise<RespostaTroca>;
  lerDiaAgora: (dia: string) => Promise<HubViagem[] | null>;
  viagemAgora: (cardId: string) => HubViagem | undefined;
  diaSetDriver: (cardId: string, driver: string) => void;
};
type Resposta = { ok: boolean; ligado: boolean; motivo: string };
type Gravacao = { v: HubViagem; motorista: string };
export type PorDar = { id: string; hora: string; cliente: string; porque: string };
export type Resumo = { resumo: Escala["resumo"]; sobram: PorDar[]; falharam: PorDar[]; dadas: number };
/** escolher → a janela dos vistos · contas → a preparar · a_gravar → «7 de 20» · fim → o resumo */
export type FaseEscala = "fechada" | "escolher" | "contas" | "a_gravar" | "fim";

const naoRespondeu = "O servidor não respondeu.";
/** Um pedido da escala. As recusas do portão da sessão trazem «message»; as da escala, só «motivo». */
async function pedir(query: string): Promise<Resposta> {
  try {
    const res = await fetch(`${HUB_CENTRAL_URL}?${query}&t=${Date.now()}${crachaParam()}`, { redirect: "follow", signal: AbortSignal.timeout(90_000) });
    const r = (await res.json()) as { ok?: boolean; ligado?: boolean; motivo?: string; message?: string };
    if (avisarSeRecusada(r)) return { ok: false, ligado: false, motivo: "A sessão terminou." };
    if (r?.ok === true && typeof r.ligado === "boolean") return { ok: true, ligado: r.ligado, motivo: "" };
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
  const [ligado, setLigado] = useState<boolean | null>(null);
  const [aMudar, setAMudar] = useState(false);
  const [erro, setErro] = useState("");
  const aMudarRef = useRef(false);
  const vez = useRef(0);   // uma leitura antiga nunca passa por cima de uma mudança

  const lerEstado = useCallback(async (): Promise<Resposta> => {
    const minha = ++vez.current, r = await pedir("action=escalaEstado");
    if (minha === vez.current && vivo.current) {
      if (r.ok) { setLigado(r.ligado); setErro(""); }
      else setErro(`Não consegui ler o estado da escala. ${r.motivo}`);
    }
    return r;
  }, []);
  useEffect(() => {
    if (!nomeSessao) return;
    void lerEstado();
    const voltou = () => { if (document.visibilityState === "visible" && !aMudarRef.current) void lerEstado(); };
    document.addEventListener("visibilitychange", voltou);
    return () => document.removeEventListener("visibilitychange", voltou);
  }, [nomeSessao, lerEstado]);

  // ── «O teu telemóvel» ──
  const [pedeTel, setPedeTel] = useState<{ aviso: string } | null>(null);
  const respostaTel = useRef<((tel: string) => void) | null>(null);
  const perguntarTel = (aviso: string) => new Promise<string>((ok) => { respostaTel.current = ok; setPedeTel({ aviso }); });
  const responderTel = (tel: string) => { setPedeTel(null); respostaTel.current?.(tel.replace(/\D/g, "")); respostaTel.current = null; };

  /** Só muda no ecrã com a resposta do backend. Devolve o motivo («» = confirmado). */
  const definir = async (querer: boolean): Promise<string> => {
    if (aMudarRef.current) return "A escala já está a mudar.";
    aMudarRef.current = true; setAMudar(true); setErro("");
    const mandar = (tel: string) => { vez.current++; return pedir(`action=escalaDefinir&admin=${encodeURIComponent(tel)}&ligado=${querer}`); };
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
      if (r.motivo === naoRespondeu) { const agora = await pedir("action=escalaEstado"); if (agora.ok) { r = agora; if (r.ligado !== querer) { setLigado(r.ligado); return naoRespondeu; } } }
      if (!r.ok) return r.motivo;
      setLigado(r.ligado);
      return r.ligado === querer ? "" : "O servidor não confirmou a mudança.";
    } finally { aMudarRef.current = false; setAMudar(false); }
  };
  const alternar = async () => {
    if (ligado === null || ocupado.current) return;
    const querer = !ligado, motivo = await definir(querer);
    if (motivo) setErro(`A escala não mudou para ${querer ? "ON" : "OFF"}. ${motivo}`);
  };

  // ── Automático ──
  const [fase, setFase] = useState<FaseEscala>("fechada");
  const [dia, setDia] = useState("");
  const [linhas, setLinhas] = useState<Linha[]>([]);
  const [refazer, setRefazer] = useState(false);
  const [recusa, setRecusa] = useState("");
  const [progresso, setProgresso] = useState({ feitas: 0, total: 0 });
  const [fim, setFim] = useState<Resumo | null>(null);
  const plano = useRef<{ quem: QuemTrabalha[]; lista: HubViagem[]; sobram: PorDar[]; falharam: Gravacao[]; dadas: number } | null>(null);

  const momento = (d: string): Momento => ({ dia: d, hoje: todayStr(), agora: horaLisboa() });
  const diaNoEcra = store.selectedDate || todayStr();
  const semMotorista = porDar(store.diaList, momento(diaNoEcra)).length;
  const doAutomatico = fase === "escolher" && ligado === false ? dadasPeloAutomatico(store.diaList, lerDadas(dia), momento(dia)) : [];
  const comRefazer = refazer && doAutomatico.length > 0;
  const aDistribuir = semMotorista + (comRefazer ? doAutomatico.length : 0);
  const listaFalhou = store.drivers === DRIVERS_FALLBACK;
  const idsRefazer = new Set(comRefazer ? doAutomatico.map(idDoCartao) : []);
  const jaTem: Record<string, number> = {};
  for (const v of store.diaList) if (estadoDaViagem(v) !== "cancelada" && !idsRefazer.has(idDoCartao(v))) jaTem[motoristaDaViagem(v)] = (jaTem[motoristaDaViagem(v)] ?? 0) + 1;

  const abrir = () => {
    if (ocupado.current) return;
    setDia(diaNoEcra); setLinhas(linhasDoDia(listaFalhou ? [] : store.drivers, diaNoEcra)); setRefazer(false); setRecusa(""); setFase("escolher");
  };
  const fechar = () => { if (!ocupado.current) setFase("fechada"); };
  const mudarLinha = (nome: string, x: Partial<Linha>) => {
    const novas = linhas.map((l) => (l.nome === nome ? { ...l, ...x } : l));
    setLinhas(novas); guardarLinhas(novas, dia, todayStr());
  };

  const comoLinha = (v: HubViagem, porque: string): PorDar => ({ id: idDoCartao(v), hora: horaMarcada(v) || "sem hora", cliente: String(v.client || ""), porque });
  /** De amanhã em diante, com a escala ON, os motoristas viam tudo a meio: primeiro OFF, e confirmado */
  const garantirOff = async (d: string): Promise<string> => {
    if (d === todayStr()) return "";
    const agora = await lerEstado();
    if (!agora.ok) return `Não consegui ler o estado da escala. ${agora.motivo}`;
    if (!agora.ligado) return "";
    const motivo = await definir(false);
    return motivo ? `A escala não passou a OFF. ${motivo}` : "";
  };

  /** Uma de cada vez, à espera da resposta */
  const gravarTodas = async (d: string, lista: Gravacao[]) => {
    const p = plano.current!, hoje = todayStr();
    p.falharam = [];
    const motivos = new Map<string, string>(), porSaber = new Map<string, string>(), ficou = new Map<string, string>();   // cartão → o motorista com que ficou mesmo
    setProgresso({ feitas: 0, total: lista.length }); setFase("a_gravar");
    for (let i = 0; i < lista.length && vivo.current; i++) {
      const { v, motorista } = lista[i], id = idDoCartao(v), agora = storeRef.current.viagemAgora(id);
      // entretanto alguém escolheu à mão, cancelou ou começou esta viagem: fica como está
      const mudou = agora && (motoristaDaViagem(agora) !== motoristaDaViagem(v) || estadoDaViagem(agora) !== "por_fazer");
      if (mudou) ficou.set(id, String(agora.driver ?? ""));
      else {
        const antes = lerDadas(d)[id] ?? "";
        marcarDada(d, id, motorista, hoje);   // antes de gravar: se a página se fechar a meio, sabe-se de quem foi
        const r = await storeRef.current.darMotorista(v, motorista);
        // Sem resposta pode ser a página a fechar-se (o pedido cai antes do aviso): espera um instante e não segue
        if (r.semResposta) await new Promise((ok) => setTimeout(ok, 300));
        if (!vivo.current) return;
        if (r.ok) { p.dadas++; ficou.set(id, motorista); }
        else { if (r.semResposta) porSaber.set(id, antes); else marcarDada(d, id, antes, hoje); p.falharam.push(lista[i]); motivos.set(id, r.motivo); }
        // escolheu-se outro neste cartão enquanto se gravava: essa escolha grava-se por último
        const mao = aMao.current[id];
        if (mao) { delete aMao.current[id]; marcarDada(d, id, "", hoje); p.falharam = p.falharam.filter((x) => x.v !== v); ficou.set(id, mao); await storeRef.current.darMotorista(v, mao); }
      }
      if (vivo.current) setProgresso({ feitas: i + 1, total: lista.length });
    }
    if (!vivo.current) return;
    // Sem resposta não se sabe se ficou: a folha é que diz
    const lida = p.falharam.length ? await storeRef.current.lerDiaAgora(d) : null;
    if (lida) {
      const naFolha = new Map(lida.map((v) => [idDoCartao(v), v]));
      p.falharam = p.falharam.filter((g) => {
        const v = naFolha.get(idDoCartao(g.v)), gravou = !!v && motoristaDaViagem(v) === chaveMotorista(g.motorista);
        if (gravou) { p.dadas++; ficou.set(idDoCartao(g.v), g.motorista); marcarDada(d, idDoCartao(g.v), g.motorista, hoje); }
        else if (porSaber.has(idDoCartao(g.v))) marcarDada(d, idDoCartao(g.v), porSaber.get(idDoCartao(g.v))!, hoje);
        return !gravou;
      });
    }
    for (const [id, nome] of Object.entries(aMao.current)) ficou.set(id, nome);
    p.lista = p.lista.map((v) => { const nome = ficou.get(idDoCartao(v)); return nome === undefined ? v : { ...v, driver: nome }; });
    // O dia de cada um com o que ficou mesmo gravado
    const nomes = storeRef.current.drivers.map((x) => x.name);
    setFim({
      resumo: distribuir(prepararViagens(p.lista, new Set(), nomes, momento(d)), p.quem).resumo,
      sobram: p.sobram, falharam: p.falharam.map((g) => comoLinha(g.v, motivos.get(idDoCartao(g.v)) || "não ficou gravada")), dadas: p.dadas,
    });
    setFase("fim");
  };

  const correr = async (fazer: () => Promise<string>, seFalhar: FaseEscala) => {
    if (ocupado.current) return;   // dois toques: corre uma vez
    ocupado.current = true; aMao.current = {}; setRecusa(""); setFase("contas");
    try {
      const motivo = await fazer();
      if (motivo) { setRecusa(motivo); setFase(seFalhar); }
    } catch (e) {
      console.error("escala automática:", e);
      setRecusa("Alguma coisa falhou. Tenta outra vez."); setFase(seFalhar);
    } finally { if (vivo.current) ocupado.current = false; }
  };

  const distribuirDia = () => correr(async () => {
    const quem = quemTrabalha(linhas), d = dia;
    guardarRecentes(quem.map((q) => q.nome));
    const off = await garantirOff(d);
    if (off) return `Não distribuí nada. ${off}`;
    const lista = await storeRef.current.lerDiaAgora(d);
    if (!lista) return "Não distribuí nada. Não consegui ler as viagens do dia.";
    const m = momento(d), livres = [...porDar(lista, m), ...(comRefazer ? dadasPeloAutomatico(lista, lerDadas(d), m) : [])];
    if (!livres.length) return "Já não há viagens por dar neste dia.";
    await new Promise((ok) => setTimeout(ok, 60));   // deixa o ecrã mostrar «A fazer as contas»
    const ids = new Set(livres.map(idDoCartao)), porId = new Map(livres.map((v) => [idDoCartao(v), v]));
    const r = distribuir(prepararViagens(lista, ids, storeRef.current.drivers.map((x) => x.name), m), quem);
    const ficaCom = (v: HubViagem, porque: string) => comoLinha(v, v.driver && motoristaDaViagem(v) !== "(sem)" ? `${porque}. Continua com ${v.driver}` : porque);
    const sobram = [
      ...r.sobram.map((s) => ficaCom(porId.get(s.id)!, s.porque)),
      ...livres.filter((v) => !horaMarcada(v)).map((v) => ficaCom(v, "não tem hora")),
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
    ligado, aMudar, erro, lerEstado, alternar, pedeTel, responderTel,
    fase, dia, linhas, mudarLinha, abrir, fechar, semMotorista, aDistribuir, jaTem, listaFalhou, recusa, progresso, fim,
    doAutomatico: doAutomatico.length, refazer: comRefazer, setRefazer, distribuirDia, tentarOutraVez, escolherAMao,
    aTrabalhar: fase === "contas" || fase === "a_gravar",
  };
}
export type EscalaEstado = ReturnType<typeof useEscala>;
