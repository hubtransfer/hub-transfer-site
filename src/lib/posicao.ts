// A localização na app do motorista (23/12/2026): um só pedido ao GPS de cada vez, partilhado pela barra e pelos passos.
// Antes, cada barra aberta e cada passo pediam uma posição nova, e o passo só seguia depois dela (até 10 s de espera).
// Cada passo continua a levar a posição do toque: se há uma com menos de 10 s usa-se essa; senão pede-se, sem parar o ecrã.

export interface Posicao { lat: number; lng: number }

let ultima: (Posicao & { em: number }) | null = null;
let emCurso: Promise<Posicao | null> | null = null;

/** A última posição boa, se tiver menos de maxMs. */
export function posicaoRecente(maxMs: number): Posicao | null {
  return ultima && Date.now() - ultima.em < maxMs ? { lat: ultima.lat, lng: ultima.lng } : null;
}

/** Uma posição de agora. Se já houver um pedido a correr, espera por esse. null = sem GPS (o passo segue sem posição, como sempre). */
export function pedirPosicao(): Promise<Posicao | null> {
  if (emCurso) return emCurso;
  if (typeof navigator === "undefined" || !navigator.geolocation) return Promise.resolve(null);
  emCurso = new Promise<Posicao | null>((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        ultima = { lat: pos.coords.latitude, lng: pos.coords.longitude, em: Date.now() };
        resolve({ lat: ultima.lat, lng: ultima.lng });
      },
      () => resolve(null),
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 0 },
    );
  }).finally(() => { emCurso = null; });
  return emCurso;
}

/** Ao abrir uma viagem: aquece o GPS (se não houver posição dos últimos 2 min). false = localização bloqueada. */
export async function prepararPosicao(): Promise<boolean> {
  if (posicaoRecente(120_000)) return true;
  return (await pedirPosicao()) !== null;
}
