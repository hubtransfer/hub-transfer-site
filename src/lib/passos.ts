// ─────────────────────────────────────────────────────────────
//  passos.ts — os passos do motorista respondem na hora (23/12/2026).
//
//  O motorista desliza → o passo fica GUARDADO no telemóvel e o ecrã muda logo; a gravação no HUB-Central segue por trás.
//  Regras:
//   · cada passo tem um idPedido (único, o mesmo em todas as tentativas) e feitoEm (a hora do toque);
//   · os passos de uma viagem seguem um de cada vez e pela ordem; só saem da fila quando o servidor confirma ou recusa;
//   · uma resposta perdida é uma DÚVIDA: o passo pode já ter ficado gravado. O backend de hoje não reconhece o idPedido e grava
//     (e avisa a equipa e o cliente) sempre que é chamado; por isso, na dúvida, primeiro lê-se o estado da viagem e só se repete
//     se lá não estiver e já tiver passado MARGEM_DUVIDA_MS (o pedido perdido ainda podia estar a correr no servidor);
//   · quando a resposta mostrar que o servidor reconhece o idPedido (devolve-o, ou diz «repetido», «atrasado» ou «repetir», como o
//     PASSOS_MOTORISTA.js do backend), na dúvida repete-se logo, com o mesmo;
//   · (24/12) um passo confirmado continua por cima da lista até haver uma lista pedida MARGEM_LISTA_MS depois de ele ficar gravado:
//     uma resposta com dados mais antigos nunca faz o ecrã recuar. Se a lista mostrar por começar uma viagem que o servidor já tinha
//     mostrado começada antes do passo, foi o gestor que a reabriu: vale logo a lista;
//   · cada passo pertence ao motorista que o deu: nunca segue com o crachá de outro. Sair da conta não perde os que faltam.
//
//  Lógica pura (sem window, sem React): tudo o que é do telemóvel entra por «dep». Testes: tests/passos.test.mjs.
// ─────────────────────────────────────────────────────────────
import { crachaRecusado, chaveNome } from "./motoristaSessao";

export type PassoBarra = "A_CAMINHO" | "NO_LOCAL" | "EM_VIAGEM" | "FINALIZADO";
/** Os quatro da barra, o gesto de concluir (action=completar) e o no-show (action=marcarNoShow). */
export type TipoPasso = PassoBarra | "CONCLUIR" | "NO_SHOW";

export interface Passo {
  idPedido: string;
  motorista: string;      // chave do nome (chaveNome)
  viagemId: string;
  rowIndex: string;
  dia: string;            // dd/mm/aaaa da lista onde foi dado
  tipo: TipoPasso;
  feitoEm: string;        // ISO — a hora do toque
  lat?: number;
  lng?: number;
  gps: "a_pedir" | "feito";
  estado: "pendente" | "confirmado";
  tentativas: number;
  /** ms da última tentativa SEM resposta certa. Preenchido = dúvida (pode já estar gravado). */
  enviadoEm?: number;
  proximaEm: number;
  /** O lugar da viagem na lista do servidor quando o passo foi dado (lugarNoServidor). */
  antes?: number;
  faltas?: number;        // vezes seguidas em que a viagem não apareceu na lista
  mensagem?: string;      // o que o servidor disse na última falha
  confirmadoEm?: number;
}

export interface Recusa { idPedido: string; motorista: string; viagemId: string; dia: string; tipo: TipoPasso; motivo: string; em: number }
export type Sinal = "a_guardar" | "guardado" | "sem_rede" | null;

/** O mínimo de uma viagem que esta lógica lê e muda. */
export interface ViagemPasso {
  id: string; rowIndex?: string | number; date?: string; status?: string; statusMotorista?: string; concluida?: boolean;
  horaACaminho?: string; horaNoLocal?: string; horaInicio?: string; horaFim?: string;
}

export const CHAVE_FILA = "hub_passos_fila";
export const CHAVE_SERVIDOR = "hub_passos_servidor";       // «1» = o servidor já devolve o idPedido
export const MARGEM_DUVIDA_MS = 60_000;                    // antes disto nunca se repete um passo em dúvida
export const MARGEM_LISTA_MS = 60_000;                     // uma lista pedida antes disto pode ainda não trazer o passo já gravado
export const LIMITE_PEDIDO_MS = 50_000;
export const ATRASADO_MS = 120_000;                        // passo por enviar há mais do que isto: ver primeiro o estado
export const GPS_DO_TOQUE_MS = 30_000;                     // uma posição mais tardia já não é a do toque
const GPS_ESPERA_MS = 12_000;
export const PARABENS_MS = 4_000;                          // quanto tempo fica o «Viagem concluída com sucesso!» no cartão
const GUARDADO_MS = 2_500;
const UM_DIA_MS = 86_400_000;
const CONFIRMADO_MS = 2 * UM_DIA_MS;                       // mais do que as 36 h da lista guardada (trips-cache.ts): nunca fica ela sozinha
const MAX_RECUSAS_SERVIDOR = 5;

const ORDEM: Record<TipoPasso, number> = { A_CAMINHO: 1, NO_LOCAL: 2, EM_VIAGEM: 3, FINALIZADO: 4, CONCLUIR: 5, NO_SHOW: 5 };
const HORA_DO_PASSO: Partial<Record<TipoPasso, "horaACaminho" | "horaNoLocal" | "horaInicio" | "horaFim">> = {
  A_CAMINHO: "horaACaminho", NO_LOCAL: "horaNoLocal", EM_VIAGEM: "horaInicio", FINALIZADO: "horaFim",
};

// ─── a viagem e os passos ───

const limpo = (s: unknown) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().replace(/[^A-Z]+/g, "_");
const ehNoShow = (v: ViagemPasso) => /NO_?SHOW/.test(limpo(v.status)) || /NO_?SHOW/.test(limpo(v.statusMotorista));
const ehCancelada = (v: ViagemPasso) => /CANCEL/.test(limpo(v.status));
const ehConcluida = (v: ViagemPasso) => v.concluida === true || /^(CONCLUIDA|FINALIZOU|COMPLETED)$/.test(limpo(v.status));

/** 0 (por começar) … 4 (finalizada), pelo estado que o servidor mandou. */
export function nivel(status: unknown): number {
  const s = limpo(status);
  if (/FINALIZ|CONCLUIDA/.test(s)) return 4;
  if (/EM_VIAGEM|INICIOU|CLIENTE_COMIGO/.test(s)) return 3;
  if (/NO_LOCAL|CHEGOU/.test(s)) return 2;
  if (/A_CAMINHO/.test(s)) return 1;
  return 0;
}

/** 0 (por começar) … 4 (concluída), 5 (no-show): até onde vai a viagem nesta lista. */
export const lugarNoServidor = (v: ViagemPasso): number => (ehNoShow(v) ? 5 : ehConcluida(v) ? 4 : nivel(v.statusMotorista));

/** O servidor já tem este passo (ou um mais adiantado)? */
export function jaGravado(v: ViagemPasso, tipo: TipoPasso): boolean {
  if (tipo === "NO_SHOW") return ehNoShow(v);
  if (tipo === "CONCLUIR") return ehConcluida(v);
  return !ehNoShow(v) && Math.max(nivel(v.statusMotorista), ehConcluida(v) ? 4 : 0) >= ORDEM[tipo];
}

const mesmaViagem = (v: ViagemPasso, p: { viagemId: string; rowIndex: string }) =>
  p.viagemId ? String(v.id ?? "") === p.viagemId : !!p.rowIndex && String(v.rowIndex ?? "") === p.rowIndex;

export function horaLisboa(iso: string): string {
  return new Intl.DateTimeFormat("pt-PT", { timeZone: "Europe/Lisbon", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(iso));
}

/** A lista do servidor com os passos do motorista por cima: é isto que o ecrã mostra. Sem passos, devolve a MESMA lista.
 *  desde = quando a app abriu: os parabéns só ficam no cartão a quem viu o toque; ao reabrir, a viagem já está nas concluídas. */
export function aplicarPassos<T extends ViagemPasso>(viagens: T[], passos: readonly Passo[], dia: string, agora: number, desde = 0): T[] {
  const doDia = passos.filter((p) => p.dia === dia);
  if (!doDia.length) return viagens;
  return viagens.map((v) => {
    let r = v;
    for (const p of doDia) {
      if (!mesmaViagem(v, p) || ehCancelada(r) || ehNoShow(r)) continue;
      if (p.tipo === "NO_SHOW") { r = { ...r, statusMotorista: "NO_SHOW" }; continue; }
      if (p.tipo === "CONCLUIR") { r = { ...r, concluida: true, status: "CONCLUIDA" }; continue; }
      const campo = HORA_DO_PASSO[p.tipo]!;
      if (nivel(r.statusMotorista) < ORDEM[p.tipo]) r = { ...r, statusMotorista: p.tipo, [campo]: r[campo] || horaLisboa(p.feitoEm) };
      // O «Viagem concluída com sucesso!» fica uns segundos no cartão; só depois a viagem passa para as concluídas
      if (p.tipo === "FINALIZADO" && !ehConcluida(r) && (Date.parse(p.feitoEm) < desde || agora - Date.parse(p.feitoEm) >= PARABENS_MS)) r = { ...r, concluida: true, status: "CONCLUIDA" };
    }
    return r;
  });
}

// ─── o que o servidor respondeu ───

/** Um número único para cada toque (o mesmo em todas as repetições dele). */
export function novoIdPedido(): string {
  try { return crypto.randomUUID(); } catch { return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`; }
}

export type Leitura =
  | { r: "gravado"; conhece: boolean; atrasado?: boolean }   // atrasado: a viagem já ia mais à frente no servidor
  | { r: "recusado"; motivo: string }
  | { r: "sessao" }
  | { r: "repetir" }                       // de certeza que não gravou: pode seguir outra vez
  | { r: "duvida"; mensagem: string };

const GENERICO = "O servidor não aceitou este passo. Fale com a gestão.";
/** O motorista nunca vê a operadora: uma mensagem do servidor que fale dela não se mostra. */
export function motivoLimpo(m: unknown): string {
  const t = String(m ?? "").trim();
  if (!t || t.length > 200 || /talixo|\btlx\b|hey\s?cars|\bhey\b|world\s?transfer|\bwt\b|lioz|empire/i.test(t)) return GENERICO;
  return t;
}

export function lerResposta(json: unknown, idPedido: string): Leitura {
  // «sem_cracha» («Entre outra vez com a sua senha»): também é a sessão. O passo fica guardado até entrar outra vez
  if (crachaRecusado(json) || (json as { motivo?: unknown } | null)?.motivo === "sem_cracha") return { r: "sessao" };
  if (!json || typeof json !== "object" || Array.isArray(json)) return { r: "duvida", mensagem: "" };
  const j = json as { ok?: unknown; success?: unknown; motivo?: unknown; message?: unknown; error?: unknown; texto?: unknown; atualizar?: unknown; repetir?: unknown; repetido?: unknown; atrasado?: unknown; idPedido?: unknown };
  if (j.success === true || (j.ok === true && j.success !== false)) return { r: "gravado", conhece: j.idPedido === idPedido || j.repetido === true || j.atrasado === true, ...(j.atrasado === true ? { atrasado: true } : {}) };
  if (j.repetir === true || j.motivo === "ocupado") return { r: "repetir" };
  const msg = j.message ?? j.texto ?? j.error;
  // Com «motivo» ou «atualizar» o servidor recusou à porta, antes de escrever. Um erro solto pode ter ficado a meio: é dúvida.
  if ((typeof j.motivo === "string" && j.motivo) || j.atualizar === true) return { r: "recusado", motivo: motivoLimpo(msg) };
  return { r: "duvida", mensagem: j.success === false || j.error ? motivoLimpo(msg) : "" };
}

/** Os parâmetros do pedido, sem o crachá. O «timestamp» de sempre leva a hora do toque: o backend de hoje já grava a hora certa. */
export function parametrosDoPasso(p: Passo): Record<string, string> {
  const comum = { ...(p.viagemId ? { id: p.viagemId } : {}), idPedido: p.idPedido, feitoEm: p.feitoEm };
  if (p.tipo === "CONCLUIR") return { action: "completar", row: p.rowIndex, ...comum };
  if (p.tipo === "NO_SHOW") return { action: "marcarNoShow", rowIndex: p.rowIndex, ...comum };
  return { action: "updateDriverStatus", rowIndex: p.rowIndex, status: p.tipo, lat: p.lat === undefined ? "" : String(p.lat), lng: p.lng === undefined ? "" : String(p.lng), timestamp: p.feitoEm, ...comum };
}

// ─── o que fica no telemóvel ───

interface Guardado { v: 1; passos: Passo[]; recusas: Recusa[] }
export interface ArmazemPassos { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void }
const vazio = (): Guardado => ({ v: 1, passos: [], recusas: [] });

function lerGuardado(a: ArmazemPassos | null): Guardado | null {
  try {
    const g = JSON.parse(a?.getItem(CHAVE_FILA) || "null") as Guardado | null;
    return g && g.v === 1 && Array.isArray(g.passos) ? { v: 1, passos: g.passos, recusas: Array.isArray(g.recusas) ? g.recusas : [] } : vazio();
  } catch {
    return null;
  }
}

/** Ao entrar e ao sair da conta: só ficam os passos que o servidor ainda não confirmou (sem nomes nem moradas de clientes). */
export function limparPassosAoSair(a: ArmazemPassos | null | undefined): void {
  if (!a) return;
  try {
    const passos = (lerGuardado(a)?.passos ?? []).filter((p) => p.estado === "pendente");
    if (passos.length) a.setItem(CHAVE_FILA, JSON.stringify({ v: 1, passos, recusas: [] }));
    else a.removeItem(CHAVE_FILA);
  } catch { /* */ }
}

// ─── o motor ───

export interface Dependencias {
  armazem: ArmazemPassos | null;
  agora(): number;
  /** GET à HUB-Central com o crachá deste motorista. Rejeita sem rede, por tempo esgotado ou resposta ilegível. */
  pedir(params: Record<string, string>, limiteMs: number): Promise<unknown>;
  /** A lista do dia, pedida AGORA (nunca a de um pedido que já ia a caminho). */
  lerDia(dia: string): Promise<{ sessao: true } | { viagens: ViagemPasso[] }>;
  /** A sessão guardada é deste motorista e ainda vale? */
  temSessao(motorista: string): boolean;
  emLinha(): boolean;
  /** Uma posição boa com menos de maxMs, sem a pedir. */
  posicaoRecente(maxMs: number): { lat: number; lng: number } | null;
  pedirPosicao(): Promise<{ lat: number; lng: number } | null>;
  novoId(): string;
  agendar(f: () => void, ms: number): unknown;
  cancelar(h: unknown): void;
  /** Só um separador trata de cada viagem ao mesmo tempo (navigator.locks). false = está ocupado. */
  trancar(chave: string, f: () => Promise<void>): Promise<boolean>;
  aoMudar(): void;
  aoSessaoRecusada(): void;
  /** O servidor recusou um passo ou já ia mais à frente: é preciso ir buscar a lista certa. */
  aoRecusar(): void;
  /** Sem espaço no telemóvel: apaga o que se pode voltar a pedir. */
  libertarEspaco?(): void;
}

export type Motor = ReturnType<typeof criarMotor>;

export function criarMotor(dep: Dependencias) {
  let motorista = "";
  let memoria: Guardado | null = null;      // só quando o telemóvel não deixa guardar
  let suspenso = false;                     // sessão recusada: espera por outro login
  let falhouRede = false;
  let guardadoAte = 0;
  let relogio: unknown = null;
  const emCurso = new Set<string>();
  const gpsEmCurso = new Map<string, Promise<void>>();
  const soltarGps = new Map<string, (pos: { lat: number; lng: number } | null) => void>();

  const ler = (): Guardado => memoria ?? lerGuardado(dep.armazem) ?? vazio();
  function gravar(g: Guardado) {
    const txt = JSON.stringify(g);
    for (let i = 0; i < 2; i++) {
      try {
        if (!dep.armazem) break;
        dep.armazem.setItem(CHAVE_FILA, txt);
        memoria = null;
        return;
      } catch {
        if (i === 0) dep.libertarEspaco?.();
      }
    }
    memoria = g;
  }
  function mudar(f: (g: Guardado) => void) { const g = ler(); f(g); gravar(g); dep.aoMudar(); }
  const um = (id: string) => ler().passos.find((p) => p.idPedido === id);
  const alterar = (id: string, x: Partial<Passo>) => mudar((g) => { const i = g.passos.findIndex((p) => p.idPedido === id); if (i >= 0) g.passos[i] = { ...g.passos[i], ...x }; });
  const chave = (p: { dia: string; viagemId: string; rowIndex: string }) => `${p.dia}|${p.viagemId || p.rowIndex}`;
  const conhece = () => { try { return dep.armazem?.getItem(CHAVE_SERVIDOR) === "1"; } catch { return false; } };
  function notarServidor(sim: boolean) { try { if (sim) dep.armazem?.setItem(CHAVE_SERVIDOR, "1"); else dep.armazem?.removeItem(CHAVE_SERVIDOR); } catch { /* */ } }
  const recuo = (n: number) => Math.min(60_000, 3_000 * 2 ** Math.max(0, n - 1));
  const meus = () => ler().passos.filter((p) => p.motorista === motorista);
  const pendentes = () => (motorista ? meus().filter((p) => p.estado === "pendente") : []);

  function confirmar(p: Passo) {
    alterar(p.idPedido, { estado: "confirmado", confirmadoEm: dep.agora(), enviadoEm: undefined, mensagem: undefined });
    if (!pendentes().length) {
      guardadoAte = dep.agora() + GUARDADO_MS;
      dep.agendar(dep.aoMudar, GUARDADO_MS + 20);
    }
  }
  function recusar(p: Passo, motivo: string) {
    mudar((g) => {
      // Cai este e os que vinham a seguir na mesma viagem: assentavam nele
      const i = g.passos.findIndex((x) => x.idPedido === p.idPedido);
      g.passos = g.passos.filter((x, j) => j < i || x.motorista !== p.motorista || chave(x) !== chave(p));
      g.recusas = [...g.recusas.filter((r) => r.viagemId !== p.viagemId || r.dia !== p.dia), { idPedido: p.idPedido, motorista: p.motorista, viagemId: p.viagemId, dia: p.dia, tipo: p.tipo, motivo, em: dep.agora() }];
    });
    dep.aoRecusar();
  }
  function sessaoAcabou(p: Passo) {
    suspenso = true;
    alterar(p.idPedido, { proximaEm: 0 });
    dep.aoSessaoRecusada();
  }

  /** A posição do toque, uma só espera por passo. */
  function esperarGps(p: Passo): Promise<void> {
    const ja = gpsEmCurso.get(p.idPedido);
    if (ja) return ja;
    const f = (async () => {
      const cedo = () => dep.agora() - Date.parse(p.feitoEm) < GPS_DO_TOQUE_MS;
      let pos: { lat: number; lng: number } | null = null;
      if (cedo()) {
        pos = await new Promise<{ lat: number; lng: number } | null>((fim) => {
          const h = dep.agendar(() => fim(null), GPS_ESPERA_MS);
          const chegou = (x: { lat: number; lng: number } | null) => { dep.cancelar(h); fim(x); };
          soltarGps.set(p.idPedido, chegou);
          dep.pedirPosicao().then(chegou, () => chegou(null));
        });
      }
      soltarGps.delete(p.idPedido);
      gpsEmCurso.delete(p.idPedido);
      alterar(p.idPedido, { gps: "feito", ...(pos && cedo() ? { lat: pos.lat, lng: pos.lng } : {}) });
    })();
    // se acabou logo (sem pedir nada), já não está em curso
    if (dep.agora() - Date.parse(p.feitoEm) < GPS_DO_TOQUE_MS) gpsEmCurso.set(p.idPedido, f);
    return f;
  }

  /** Na dúvida (ou muito atrasado): o que diz a viagem? true = pode seguir. */
  async function podeEnviar(p: Passo): Promise<boolean> {
    let r: Awaited<ReturnType<Dependencias["lerDia"]>>;
    try { r = await dep.lerDia(p.dia); falhouRede = false; } catch {
      falhouRede = true;
      alterar(p.idPedido, { tentativas: p.tentativas + 1, proximaEm: dep.agora() + recuo(p.tentativas + 1) });
      return false;
    }
    if ("sessao" in r) { sessaoAcabou(p); return false; }
    const v = r.viagens.find((x) => mesmaViagem(x, p)), agora = dep.agora();
    if (!v) {
      const faltas = (p.faltas ?? 0) + 1;
      if (faltas >= 3) recusar(p, "Esta viagem já não está na sua lista. Fale com a gestão.");
      else alterar(p.idPedido, { faltas, proximaEm: agora + 5_000 });
      return false;
    }
    if (jaGravado(v, p.tipo)) {
      // Ficou a meio no servidor (estado finalizado, viagem por concluir): conclui-se com o pedido próprio, que não avisa ninguém
      if (p.tipo === "FINALIZADO" && !ehConcluida(v) && !/AGUARDA/.test(limpo(v.status))) {
        mudar((g) => { g.passos.push({ ...p, idPedido: dep.novoId(), tipo: "CONCLUIR", estado: "pendente", gps: "feito", tentativas: 0, proximaEm: 0, enviadoEm: undefined, mensagem: undefined }); });
      }
      confirmar(p);
      return false;
    }
    if (ehCancelada(v) || ehNoShow(v)) { recusar(p, ehCancelada(v) ? "Esta viagem foi cancelada." : "Esta viagem está marcada como no-show."); return false; }
    if (p.mensagem && p.tentativas >= MAX_RECUSAS_SERVIDOR) { recusar(p, p.mensagem); return false; }
    if (p.enviadoEm !== undefined && agora < p.enviadoEm + MARGEM_DUVIDA_MS) {
      alterar(p.idPedido, { faltas: 0, proximaEm: Math.min(agora + 15_000, p.enviadoEm + MARGEM_DUVIDA_MS) });
      return false;
    }
    return true;
  }

  async function enviar(p: Passo) {
    // Marcado ANTES de sair: se a app fechar agora, ao voltar sabe-se que pode já estar gravado
    alterar(p.idPedido, { enviadoEm: dep.agora(), tentativas: p.tentativas + 1, faltas: 0 });
    let l: Leitura;
    try { l = lerResposta(await dep.pedir(parametrosDoPasso(p), LIMITE_PEDIDO_MS), p.idPedido); falhouRede = false; }
    catch { falhouRede = true; l = { r: "duvida", mensagem: "" }; }
    if (l.r === "repetir") notarServidor(true);
    // Uma resposta sem sinal nenhum apaga o que se sabia: o backend pode ter voltado à versão anterior, que grava outra vez
    if (l.r === "gravado") { notarServidor(l.conhece); confirmar(p); if (l.atrasado) dep.aoRecusar(); return; }
    if (l.r === "recusado") { recusar(p, l.motivo); return; }
    if (l.r === "sessao") { alterar(p.idPedido, { enviadoEm: undefined }); sessaoAcabou(p); return; }
    alterar(p.idPedido, {
      ...(l.r === "repetir" ? { enviadoEm: undefined } : { mensagem: l.mensagem || p.mensagem }),
      proximaEm: dep.agora() + recuo(p.tentativas + 1),
    });
  }

  async function tratar(id: string) {
    let p = um(id);
    if (!p || p.estado !== "pendente") return;
    if (p.gps === "a_pedir") { await esperarGps(p); p = um(id); if (!p) return; }
    if (suspenso || !dep.emLinha() || p.motorista !== motorista || !dep.temSessao(p.motorista)) return;
    const duvida = p.enviadoEm !== undefined, atrasado = !duvida && dep.agora() - Date.parse(p.feitoEm) > ATRASADO_MS;
    if ((duvida && !conhece()) || atrasado || (duvida && p.mensagem && p.tentativas >= MAX_RECUSAS_SERVIDOR)) {
      if (!(await podeEnviar(p))) return;
      p = um(id);
      if (!p || !dep.temSessao(p.motorista)) return;
    }
    await enviar(p);
  }

  /** Põe a andar o primeiro passo por guardar de cada viagem (um de cada vez, pela ordem). */
  function bombear() {
    if (relogio !== null) { dep.cancelar(relogio); relogio = null; }
    if (!motorista || suspenso) return;
    const vistas = new Set<string>();
    let espera = Infinity;
    for (const p of pendentes()) {
      const k = chave(p);
      if (vistas.has(k)) continue;
      vistas.add(k);
      if (emCurso.has(k)) continue;
      if (!dep.emLinha() && p.gps === "feito") { espera = Math.min(espera, 15_000); continue; }
      const falta = p.proximaEm - dep.agora();
      if (falta > 0) { espera = Math.min(espera, falta); continue; }
      emCurso.add(k);
      let ocupado = false;
      void dep.trancar(k, () => tratar(p.idPedido))
        .then((sim) => { ocupado = !sim; }, () => { ocupado = true; })
        .then(() => {
          emCurso.delete(k);
          const depois = um(p.idPedido);
          // Parado sem motivo novo (sem rede, outro separador): não insiste em ciclo
          if (ocupado || (depois && depois.estado === "pendente" && depois.proximaEm <= dep.agora() && (!dep.emLinha() || !dep.temSessao(p.motorista)))) agendarBombear(5_000);
          else bombear();
          dep.aoMudar();
        });
    }
    if (espera < Infinity) agendarBombear(espera);
  }
  function agendarBombear(ms: number) {
    if (relogio !== null) dep.cancelar(relogio);
    relogio = dep.agendar(() => { relogio = null; bombear(); }, Math.max(50, ms));
  }

  return {
    /** Entrou este motorista (ou "" quando saiu): só os passos DELE andam. */
    iniciar(nome: string) {
      motorista = chaveNome(nome);
      suspenso = false;
      const agora = dep.agora();
      const g = ler(), n = g.passos.length + g.recusas.length;
      g.passos = g.passos.filter((p) => p.estado === "pendente" || agora - (p.confirmadoEm ?? 0) < CONFIRMADO_MS);
      g.recusas = g.recusas.filter((r) => agora - r.em < UM_DIA_MS);
      if (g.passos.length + g.recusas.length !== n) gravar(g);
      dep.aoMudar();
      bombear();
    },

    /** O toque. Guarda e devolve logo; false = este passo já lá está (toque repetido). antes = o lugar da viagem na lista do servidor. */
    dar(v: ViagemPasso, tipo: TipoPasso, dia: string, antes = 0): boolean {
      if (!motorista) return false;
      const viagemId = String(v.id ?? ""), rowIndex = String(v.rowIndex ?? ""), alvo = { dia, viagemId, rowIndex };
      if (jaGravado(v, tipo) || meus().some((p) => chave(p) === chave(alvo) && ORDEM[p.tipo] >= ORDEM[tipo])) return false;
      const barra = tipo !== "CONCLUIR" && tipo !== "NO_SHOW", pos = barra ? dep.posicaoRecente(10_000) : null;
      const p: Passo = {
        idPedido: dep.novoId(), motorista, viagemId, rowIndex, dia, tipo, feitoEm: new Date(dep.agora()).toISOString(),
        ...(pos ?? {}), gps: barra && !pos ? "a_pedir" : "feito", estado: "pendente", tentativas: 0, proximaEm: 0, antes,
      };
      mudar((g) => { g.passos.push(p); g.recusas = g.recusas.filter((r) => r.viagemId !== viagemId || r.dia !== dia); });
      // Um segundo passo dado enquanto o primeiro grava: a posição é a deste toque, pede-se já
      if (p.gps === "a_pedir" && emCurso.has(chave(p))) void esperarGps(p).then(() => bombear());
      bombear();
      return true;
    },

    /** Voltou a rede ou a app ao ecrã: tenta já (a margem da dúvida mantém-se). */
    acordar() {
      if (!pendentes().some((p) => p.proximaEm > 0)) { bombear(); return; }
      mudar((g) => { for (const p of g.passos) if (p.estado === "pendente" && p.motorista === motorista) p.proximaEm = 0; });
      bombear();
    },

    /** A app vai para trás (abriu o Waze, fechou): não espera mais pelo GPS, manda com a última posição conhecida ou sem ela. */
    adormecer() {
      const pos = dep.posicaoRecente(GPS_DO_TOQUE_MS);
      for (const f of [...soltarGps.values()]) f(pos);
    },

    /** Chegou uma lista pedida em «inicio»: saem os passos confirmados que ela já não pode ignorar. Devolve daqui a quantos ms é preciso
     *  pedir outra (a lista ainda não traz um passo gravado há pouco: ou é antiga, ou o gestor mexeu na viagem), ou null. */
    listaLida(dia: string, inicio: number, viagens: readonly ViagemPasso[]): number | null {
      const vistos = meus().filter((p) => p.estado === "confirmado" && p.dia === dia && (p.confirmadoEm ?? 0) <= inicio);
      if (!vistos.length) return null;
      const da = (p: Passo) => viagens.find((v) => mesmaViagem(v, p));
      // Está outra vez por começar e o servidor já a tinha mostrado começada antes do passo: o gestor reabriu-a
      const reabertas = new Set(vistos.filter((p) => { const v = da(p); return !!v && lugarNoServidor(v) === 0 && (p.antes ?? 0) > 0; }).map(chave));
      const saem = new Set(vistos.filter((p) => reabertas.has(chave(p)) || inicio - (p.confirmadoEm ?? 0) >= MARGEM_LISTA_MS).map((p) => p.idPedido));
      if (saem.size) mudar((g) => { g.passos = g.passos.filter((p) => !saem.has(p.idPedido)); });
      const faltam = vistos.filter((p) => { const v = da(p); return !saem.has(p.idPedido) && !!v && !ehCancelada(v) && lugarNoServidor(v) < Math.min(4, ORDEM[p.tipo]); });
      return faltam.length ? Math.max(1_000, Math.max(...faltam.map((p) => p.confirmadoEm ?? 0)) + MARGEM_LISTA_MS - dep.agora()) : null;
    },
    fecharRecusa(idPedido: string) { mudar((g) => { g.recusas = g.recusas.filter((r) => r.idPedido !== idPedido); }); },
    passos: () => (motorista ? meus() : []),
    recusas: () => (motorista ? ler().recusas.filter((r) => r.motorista === motorista) : []),
    porGuardar: () => pendentes().length,
    sinal(): Sinal {
      if (pendentes().length) return !dep.emLinha() || falhouRede ? "sem_rede" : "a_guardar";
      return dep.agora() < guardadoAte ? "guardado" : null;
    },
    parar() { if (relogio !== null) dep.cancelar(relogio); relogio = null; motorista = ""; },
  };
}
