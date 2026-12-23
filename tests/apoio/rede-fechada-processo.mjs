// Fecha a rede DESTE processo Node (o teste, ou o «next start» que ele arranca): só se liga ao próprio computador.
// Qualquer outra ligação é cortada antes de sair e fica escrita no registo de fugas. Nunca reencaminha nada.
import net from "node:net";
import { appendFileSync } from "node:fs";

export const local = (h) => !h || /^(localhost|127(\.\d+){3}|\[?::1\]?|\[?::ffff:127(\.\d+){3}\]?)$/i.test(String(h));
export const anotar = (onde, alvo) => { try { if (process.env.REDE_FECHADA_REGISTO) appendFileSync(process.env.REDE_FECHADA_REGISTO, JSON.stringify({ onde, alvo }) + "\n"); } catch { /* a ligação é cortada na mesma */ } };

if (!globalThis.__redeFechada) {
  globalThis.__redeFechada = true;
  const ligar = net.Socket.prototype.connect;
  net.Socket.prototype.connect = function (...a) {
    const n = Array.isArray(a[0]) ? a[0] : a;                       // o Node às vezes já traz os argumentos arrumados
    const o = n[0] && typeof n[0] === "object" ? n[0] : typeof n[0] === "string" && !/^\d+$/.test(n[0]) ? { path: n[0] } : { port: n[0], host: typeof n[1] === "string" ? n[1] : "" };
    if (o.path || local(o.host)) return ligar.apply(this, a);
    anotar(process.env.REDE_FECHADA_ONDE || "teste", `${o.host}:${o.port}`);
    process.nextTick(() => this.destroy(Object.assign(new Error(`REDE FECHADA: ligação a ${o.host} cortada`), { code: "REDE_FECHADA" })));
    return this;
  };
}
