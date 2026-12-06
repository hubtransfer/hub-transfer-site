// ───────────────────────────────────────────────────────────────
//  crm/voz.ts — a nota por voz da assistente (06/12).
//  A assistente dita o resumo DEPOIS de desligar (a chamada com o
//  cliente nunca é gravada). Aqui: gravar o microfone, passar o
//  áudio para WAV mono de 16 kHz (o formato que a Gemini lê em
//  qualquer telemóvel: o Chrome grava webm, o Safari mp4) e em
//  base64. O áudio só vive na memória do navegador até ser enviado.
// ───────────────────────────────────────────────────────────────

import { useCallback, useEffect, useRef, useState } from "react";

/** O máximo de uma nota por voz (s). 90 s a 16 kHz ≈ 2,9 MB de WAV (3,8 MB em base64), abaixo dos 4,5 MB da Vercel. */
export const VOZ_MAX_S = 90;
export const VOZ_TAXA = 16_000;

export const podeGravarVoz = () =>
  typeof window !== "undefined" &&
  typeof window.MediaRecorder !== "undefined" &&
  !!navigator.mediaDevices &&
  typeof navigator.mediaDevices.getUserMedia === "function";

/** PURA: mistura os canais e reduz para «para» Hz (média de cada janela; fala, não música). */
export function reduzirMono(canais: Float32Array[], de: number, para = VOZ_TAXA, maxS = VOZ_MAX_S): Float32Array {
  const n = canais.length ? canais[0].length : 0;
  const passo = de / para;
  const total = Math.min(Math.floor(n / passo), Math.floor(maxS * para));
  const out = new Float32Array(Math.max(0, total));
  for (let i = 0; i < total; i++) {
    const a = Math.floor(i * passo);
    const b = Math.min(n, Math.max(a + 1, Math.floor((i + 1) * passo)));
    let soma = 0;
    for (let j = a; j < b; j++) for (const c of canais) soma += c[j];
    out[i] = soma / ((b - a) * canais.length);
  }
  return out;
}

/** PURA: PCM 16 bits mono num ficheiro WAV. */
export function wav(amostras: Float32Array, taxa = VOZ_TAXA): Uint8Array {
  const buf = new ArrayBuffer(44 + amostras.length * 2);
  const v = new DataView(buf);
  const txt = (o: number, s: string) => {
    for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i));
  };
  txt(0, "RIFF");
  v.setUint32(4, 36 + amostras.length * 2, true);
  txt(8, "WAVE");
  txt(12, "fmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); // PCM
  v.setUint16(22, 1, true); // mono
  v.setUint32(24, taxa, true);
  v.setUint32(28, taxa * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  txt(36, "data");
  v.setUint32(40, amostras.length * 2, true);
  for (let i = 0; i < amostras.length; i++) {
    const x = Math.max(-1, Math.min(1, amostras[i]));
    v.setInt16(44 + i * 2, x < 0 ? x * 0x8000 : x * 0x7fff, true);
  }
  return new Uint8Array(buf);
}

/** PURA: bytes → base64 (aos bocados, para não rebentar a pilha com 3 MB). */
export function base64(b: Uint8Array): string {
  let s = "";
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}

/** Os formatos que a Gemini lê tal e qual (sem Web Audio, só estes podem seguir sem conversão). */
const MIMES_DIRECTOS = ["audio/wav", "audio/x-wav", "audio/ogg", "audio/mpeg", "audio/mp3", "audio/aac", "audio/flac"];
const MAX_DIRECTO = 3_000_000;

/**
 * O que o microfone gravou (webm, mp4, ogg…) → WAV 16 kHz mono em base64. «segundos» = null quando não se sabe.
 * Sem Web Audio (raro), segue tal e qual se já for um formato que a Gemini lê; senão erro «sem_audio».
 */
export async function audioParaEnviar(blob: Blob): Promise<{ audio: string; mime: string; segundos: number | null }> {
  const W = window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext };
  const AC = W.AudioContext || W.webkitAudioContext;
  if (!AC) {
    const mime = String(blob.type || "").toLowerCase().split(";")[0].trim();
    if (!MIMES_DIRECTOS.includes(mime) || blob.size > MAX_DIRECTO) throw new Error("sem_audio");
    return { audio: base64(new Uint8Array(await blob.arrayBuffer())), mime: mime === "audio/x-wav" ? "audio/wav" : mime, segundos: null };
  }
  const ctx = new AC();
  try {
    const dados = await blob.arrayBuffer();
    const a = await new Promise<AudioBuffer>((ok, ko) => {
      const p = ctx.decodeAudioData(dados, ok, ko);
      if (p && typeof p.then === "function") p.then(ok, ko);
    });
    const canais = Array.from({ length: a.numberOfChannels }, (_, i) => a.getChannelData(i));
    const mono = reduzirMono(canais, a.sampleRate);
    return { audio: base64(wav(mono)), mime: "audio/wav", segundos: Math.round(mono.length / VOZ_TAXA) };
  } finally {
    ctx.close().catch(() => {});
  }
}

export type EstadoGravador = "parado" | "a-gravar";

/** O gravador: começar, parar (devolve o áudio) e cancelar. Pára sozinho aos VOZ_MAX_S segundos. */
export function useGravador(onFim: (blob: Blob | null) => void) {
  const [estado, setEstado] = useState<EstadoGravador>("parado");
  const [segundos, setSegundos] = useState(0);
  const rec = useRef<MediaRecorder | null>(null);
  const fluxo = useRef<MediaStream | null>(null);
  const bocados = useRef<Blob[]>([]);
  const relogio = useRef<ReturnType<typeof setInterval> | null>(null);
  const cancelado = useRef(false);
  const fim = useRef(onFim);
  useEffect(() => {
    fim.current = onFim;
  });

  const largar = useCallback(() => {
    if (relogio.current) clearInterval(relogio.current);
    relogio.current = null;
    fluxo.current?.getTracks().forEach((t) => t.stop());
    fluxo.current = null;
  }, []);

  const parar = useCallback(() => {
    const r = rec.current;
    if (r && r.state !== "inactive") r.stop();
  }, []);

  const cancelar = useCallback(() => {
    cancelado.current = true;
    parar();
  }, [parar]);

  const comecar = useCallback(async () => {
    if (rec.current && rec.current.state !== "inactive") return;
    const s = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } });
    fluxo.current = s;
    bocados.current = [];
    cancelado.current = false;
    const r = new MediaRecorder(s);
    rec.current = r;
    r.ondataavailable = (e) => {
      if (e.data && e.data.size) bocados.current.push(e.data);
    };
    r.onstop = () => {
      largar();
      setEstado("parado");
      const blob = bocados.current.length ? new Blob(bocados.current, { type: r.mimeType || bocados.current[0].type }) : null;
      bocados.current = [];
      rec.current = null;
      fim.current(cancelado.current ? null : blob);
    };
    r.start(1000);
    const t0 = Date.now();
    setSegundos(0);
    setEstado("a-gravar");
    relogio.current = setInterval(() => {
      const n = Math.floor((Date.now() - t0) / 1000);
      setSegundos(n);
      if (n >= VOZ_MAX_S) parar();
    }, 250);
  }, [largar, parar]);

  // sair da página (ou mudar de cliente) a meio: o microfone desliga-se e nada é enviado
  useEffect(
    () => () => {
      cancelado.current = true;
      fim.current = () => {};
      const r = rec.current;
      if (r && r.state !== "inactive") r.stop();
      largar();
    },
    [largar],
  );

  return { estado, segundos, comecar, parar, cancelar };
}

export const relogioTxt = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
