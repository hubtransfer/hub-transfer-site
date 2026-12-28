// Escala automática: contas puras, sem ecrã e sem rede. Tempos em minutos desde a meia-noite.
// Só dá motorista às viagens que não têm; as que já têm ficam como estão e contam para as horas de cada um.
export type ViagemEscala = {
  id: string; hora: string; horaCerta?: string; // HH:MM · horaCerta = aterragem real ou prevista, só quando já se sabe
  tipo: 'CHEGADA' | 'RECOLHA' | 'PASSEIO'; coordsOrigem: string; coordsDestino: string;
  bandeira: string; categoria: string; motorista: string;
};
export type QuemTrabalha = { nome: string; mpv: boolean; prioridade: boolean; das?: string; as?: string };
export type Escala = {
  dar: { id: string; motorista: string }[]; sobram: { id: string; porque: string }[];
  resumo: { nome: string; viagens: number; das: string; as: string }[]; // o dia de cada um, com as que já tinha
};

type Ponto = [number, number] | null;
type V = { ch: boolean; h: number; g: number; off: number; dz: number; mpv: boolean };
type Dia = { v: V[]; dur: number[]; ir: number[][] };
type Sorte = { K: number; pr: Float64Array[]; ex: Float64Array[] };

const AEROPORTO: Ponto = [38.7685, -9.1282];
// quantos minutos os voos chegaram antes ou depois da hora, em 510 chegadas reais: Europa, Reino Unido e Irlanda, resto do mundo
const DESVIOS = [
  [-33, -23, -20, -13, -10, -8, -4, -2, 0, 1, 4, 6, 9, 12, 16, 22, 28, 37, 56, 95],
  [-33, -31, -26, -22, -20, -17, -16, -14, -13, -12, -8, -5, -1, 0, 4, 6, 10, 18, 26, 53],
  [-50, -32, -28, -23, -21, -19, -17, -15, -14, -9, -5, -3, 2, 5, 7, 10, 16, 26, 35, 71],
  [-6, -4, -2, 0, 0, 2, 4, 6, 8, 12], // a hora do voo já é certa
];
const SCHENGEN = 'AT BE BG HR CZ DK EE FI FR DE GR HU IS IT LV LI LT LU MT NL NO PL PT RO SK SI ES SE CH';
const PERTO = 'GB IE CY AL RS ME MK BA MD XK TR';
// [o cliente não sai antes de, saída habitual], em minutos depois de aterrar
const SAIDA = [[30, 41], [45, 60], [45, 74]];

const minutos = (s?: string) => { const m = /^(\d{1,2}):(\d{2})/.exec(String(s || '').trim()); return m ? +m[1] * 60 + +m[2] : null; };
const ponto = (s: string): Ponto => { const m = /(-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)/.exec(String(s || '')); return m ? [+m[1], +m[2]] : null; };
const zona = (bandeira: string) => {
  const c = Array.from(String(bandeira || '')).map(x => x.codePointAt(0)! - 0x1f1e6).filter(x => x >= 0 && x < 26).slice(0, 2);
  const p = c.length === 2 ? String.fromCharCode(65 + c[0], 65 + c[1]) : '';
  return !p ? 2 : SCHENGEN.includes(p) ? 0 : PERTO.includes(p) ? 1 : 2;
};
const km = (a: Ponto, b: Ponto) => {
  if (!a || !b) return 7;
  const r = Math.PI / 180, x = (b[1] - a[1]) * r * Math.cos((a[0] + b[0]) / 2 * r), y = (b[0] - a[0]) * r;
  return 6371 * Math.hypot(x, y);
};
// minutos de estrada, tirados das viagens reais: distância em linha reta e hora do dia
const reta = (k: number, h: number) => h < 7 ? 1.5 + 3.85 * k : h < 16 ? 2.3 + 3.74 * k : h < 20 ? -.6 + 4.68 * k : 1.5 + 3.22 * k;
const estrada = (a: Ponto, b: Ponto, t: number) => {
  const k = km(a, b), h = ((Math.floor(t / 60) % 24) + 24) % 24;
  if (k < .15) return 3;
  const para = !!b && km(b, AEROPORTO) < 1.2, de = !!a && km(a, AEROPORTO) < 1.2;
  let m = k <= 7 ? reta(k, h) : reta(7, h) + (k - 7) * .5;
  if (para && !de) m *= h < 8 ? .85 : h < 12 ? 1.15 : 1;
  return Math.max(para || de ? 8 : 4, Math.round(m));
};
const semente = (a: number) => () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

// 120 dias possíveis: em cada um, os voos chegam com atrasos parecidos com os reais (o primeiro é o dia pela hora marcada)
function sorteia(d: Dia): Sorte {
  const r = semente(7), n = d.v.length, K = 121, pr: Float64Array[] = [], ex: Float64Array[] = [];
  for (let k = 0; k < K; k++) {
    const p = new Float64Array(n), e = new Float64Array(n);
    d.v.forEach((v, i) => {
      if (!v.ch) { p[i] = v.h; e[i] = v.h + 3; return; }
      const z = DESVIOS[v.dz], l = v.h + (k ? z[Math.floor(r() * z.length)] : 0);
      p[i] = l + v.g; e[i] = l + Math.max(v.g, v.off + (k ? 12 * Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(6.283185307 * r()) : 0));
    });
    pr.push(p); ex.push(e);
  }
  return { K, pr, ex };
}
// quanto custam estas viagens ao mesmo motorista: clientes à espera, horas de trabalho e viagens que não cabem pela hora marcada (fora)
function custoDe(d: Dia, s: Sorte, l: number[]) {
  let tot = 0, fora = 0, i0 = 1e9, f1 = -1e9; const o = l.slice();
  for (const i of l) { const v = d.v[i]; i0 = Math.min(i0, v.h + (v.ch ? v.g : 0)); f1 = Math.max(f1, v.h + (v.ch ? v.off : 3) + d.dur[i]); }
  if (l.length > 1) for (let k = 0; k < s.K; k++) {
    const pr = s.pr[k], ex = s.ex[k]; o.sort((a, b) => pr[a] - pr[b] || a - b); let t = 0;
    for (let q = 0; q < o.length; q++) {
      const j = o[q], v = d.v[j]; let la = -1e9;
      if (q) { la = t + d.ir[o[q - 1]][j]; const x = la - pr[j]; if (!k) fora += x >= 20 ? 1 : 0; else tot += x >= 20 ? 1 + (x - 20) * .02 : x > 0 ? x * .01 : 0; }
      t = Math.max(ex[j], v.ch ? la : la + 3) + d.dur[j] + (v.ch ? 3 : 0);
    }
  }
  return { custo: 12 * fora + tot / (s.K - 1) + .05 * (f1 - i0) / 60 + (f1 - i0 > 720 ? 5 + (f1 - i0 - 720) * .05 : 0), fora, i0, f1 };
}

export function distribuir(viagens: ViagemEscala[], quem: QuemTrabalha[]): Escala {
  const sobram: Escala['sobram'] = [], T = viagens.filter(x => minutos(x.hora) !== null), nomes = quem.map(q => q.nome.trim().toLowerCase());
  const de = T.map(x => x.tipo === 'CHEGADA' ? AEROPORTO : ponto(x.coordsOrigem)), para = T.map(x => ponto(x.coordsDestino));
  const v: V[] = T.map(x => {
    const ch = x.tipo === 'CHEGADA', z = zona(x.bandeira), h = minutos(x.hora)!, c = ch ? minutos(x.horaCerta) : null;
    const certa = c === null ? null : c < h - 720 ? c + 1440 : c > h + 720 ? c - 1440 : c; // passou para o dia seguinte ou veio da véspera
    return { ch, h: certa ?? h, g: ch ? SAIDA[z][0] : 0, off: ch ? SAIDA[z][1] : 3, dz: certa === null ? z : 3, mpv: /mpv/i.test(x.categoria) };
  });
  const s0 = v.map(x => x.h + x.off), dur = T.map((x, i) => x.tipo === 'PASSEIO' ? 540 : estrada(de[i], para[i], s0[i])), f = v.map((x, i) => s0[i] + dur[i] + (x.ch ? 3 : 0));
  const d: Dia = { v, dur, ir: v.map((_, i) => v.map((y, j) => estrada(para[i], de[j], f[i]) + (y.ch ? 5 : 0))) };
  const horas = quem.map(q => { const a = minutos(q.das), b = minutos(q.as); return (h: number) => a === null && b === null || (a ?? 0) <= (b ?? 1440) ? h >= (a ?? 0) && h <= (b ?? 1440) : h >= a! || h <= b!; });
  const dono = T.map(x => x.motorista.trim() ? nomes.indexOf(x.motorista.trim().toLowerCase()) : -1), livres: number[] = [];
  T.forEach((x, i) => {
    if (x.motorista.trim()) return;
    if (x.tipo === 'PASSEIO') sobram.push({ id: x.id, porque: 'é um passeio' });
    else if (/business|execut|lux/i.test(x.categoria)) sobram.push({ id: x.id, porque: 'é ' + x.categoria });
    else if (v[i].mpv && !quem.some(q => q.mpv)) sobram.push({ id: x.id, porque: 'é MPV e ninguém da lista está marcado para MPV' });
    else if (!quem.some((q, k) => (!v[i].mpv || q.mpv) && horas[k](v[i].h))) sobram.push({ id: x.id, porque: 'ninguém da lista trabalha a essa hora' });
    else livres.push(i);
  });
  const m = quem.length, pode = quem.map((q, k) => v.map(x => (!x.mpv || q.mpv) && horas[k](x.h))), S = sorteia(d), memo = new Map<string, ReturnType<typeof custoDe>>(), SEM = 10;
  const conta = (l: number[]) => { const o = l.slice().sort((a, b) => a - b), c = o.join(); let t = memo.get(c); if (!t) { t = custoDe(d, S, o); memo.set(c, t); } return t; };
  const custo = (k: number, l: number[]) => {
    if (!l.length) return 1; // quem foi escolhido leva pelo menos uma
    return conta(l).custo + (quem[k].prioridade ? .02 * l.length * l.length - .35 * l.length : .05 * l.length * l.length);
  };
  const L: number[][] = quem.map((_, k) => T.map((_, i) => i).filter(i => dono[i] === k)), c = L.map((l, k) => custo(k, l));
  for (const i of livres.slice().sort((a, b) => v[a].h - v[b].h)) {
    let bk = -1, bd = SEM;
    for (let k = 0; k < m; k++) if (pode[k][i]) { const x = custo(k, [...L[k], i]) - c[k]; if (x < bd) { bd = x; bk = k; } }
    if (bk >= 0) { L[bk].push(i); dono[i] = bk; c[bk] = custo(bk, L[bk]); }
  }
  const r = semente(11), N = livres.length && m ? 8000 : 0; let F = 0, Fb = 0, melhor = dono.slice();
  for (let z = 0; z < N; z++) {
    const T_ = .6 * Math.pow(1 / 60, z / N), x = livres[Math.floor(r() * livres.length)], A = dono[x];
    const y = r() < .5 ? livres[Math.floor(r() * livres.length)] : -1, B = y >= 0 ? dono[y] : Math.floor(r() * (m + 1)) - 1;
    if (A === B || B >= 0 && !pode[B][x] || y >= 0 && A >= 0 && !pode[A][y]) continue;
    const LA = A >= 0 ? L[A].filter(i => i !== x).concat(y >= 0 ? [y] : []) : null, LB = B >= 0 ? L[B].filter(i => i !== y).concat([x]) : null;
    const fa = LA ? custo(A, LA) : 0, fb = LB ? custo(B, LB) : 0, sem = (y >= 0 ? 0 : (B < 0 ? SEM : 0) - (A < 0 ? SEM : 0));
    const dif = (LA ? fa - c[A] : 0) + (LB ? fb - c[B] : 0) + sem;
    if (dif <= 0 || r() < Math.exp(-dif / T_)) {
      if (LA) { L[A] = LA; c[A] = fa; } if (LB) { L[B] = LB; c[B] = fb; }
      dono[x] = B; if (y >= 0) dono[y] = A; F += dif; if (F < Fb - 1e-9) { Fb = F; melhor = dono.slice(); }
    }
  }
  const F1 = quem.map((_, k) => T.map((_, i) => i).filter(i => melhor[i] === k)), hm = (t: number) => { const x = ((Math.round(t) % 1440) + 1440) % 1440; return String(Math.floor(x / 60)).padStart(2, '0') + ':' + String(x % 60).padStart(2, '0'); };
  for (const i of livres) if (melhor[i] < 0) { // se cabe pela hora, alguém a leva, mesmo com um dia comprido
    const k = quem.map((_, k) => k).filter(k => pode[k][i] && conta([...F1[k], i]).fora === (F1[k].length ? conta(F1[k]).fora : 0)).sort((a, b) => custo(a, [...F1[a], i]) - custo(a, F1[a]) - custo(b, [...F1[b], i]) + custo(b, F1[b]))[0];
    if (k === undefined) sobram.push({ id: T[i].id, porque: 'não cabe a ninguém da lista sem o cliente esperar 20 minutos ou mais' }); else { melhor[i] = k; F1[k].push(i); }
  }
  return {
    dar: livres.filter(i => melhor[i] >= 0).map(i => ({ id: T[i].id, motorista: quem[melhor[i]].nome })), sobram,
    resumo: quem.map((q, k) => { const c = F1[k].length ? conta(F1[k]) : null; return { nome: q.nome, viagens: F1[k].length, das: c ? hm(c.i0) : '', as: c ? hm(c.f1) : '' }; }),
  };
}
