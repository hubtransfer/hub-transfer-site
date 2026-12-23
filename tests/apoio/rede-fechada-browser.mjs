// O mesmo que rede-fechada.mjs, mais os browsers: a única saída deles é esta sentinela, que recusa tudo e anota para onde queriam ir.
// Vale para qualquer pedido, também os que sobrevivem ao fecho da página. O próprio computador (127.0.0.1) fica livre.
import "./rede-fechada.mjs";
import { anotar } from "./rede-fechada-processo.mjs";
import { createServer } from "node:http";
import { chromium, firefox, webkit } from "playwright";

const alvoDe = (u) => { try { const x = new URL(u); return x.host; } catch { return String(u); } };
const sentinela = createServer((req, res) => { anotar("browser", alvoDe(req.url)); res.writeHead(403, { Connection: "close" }).end("rede fechada"); });
sentinela.on("connect", (req, s) => { anotar("browser", String(req.url).replace(/:443$/, "")); s.on("error", () => {}); s.end("HTTP/1.1 403 Rede fechada\r\nConnection: close\r\n\r\n"); });
sentinela.on("upgrade", (req, s) => { anotar("browser", alvoDe(req.url)); s.destroy(); });
await new Promise((r) => sentinela.listen(0, "127.0.0.1", r));
sentinela.unref();
const proxy = { server: `http://127.0.0.1:${sentinela.address().port}`, bypass: "127.0.0.1,localhost" };

for (const motor of [chromium, webkit, firefox]) {
  const fechar = (o = {}) => {
    if (o.proxy) throw new Error("REDE FECHADA: um teste não pode escolher outro proxy");
    const args = motor === chromium ? [...(o.args || []), "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost"] : o.args;
    return { ...o, ...(args ? { args } : {}), proxy };
  };
  const launch = motor.launch.bind(motor), persistente = motor.launchPersistentContext.bind(motor);
  motor.launch = async (o) => {
    const b = await launch(fechar(o)), novo = b.newContext.bind(b);
    b.newContext = (c = {}) => { if (c.proxy) throw new Error("REDE FECHADA: um teste não pode escolher outro proxy"); return novo(c); };
    return b;
  };
  motor.launchPersistentContext = (d, o) => persistente(d, fechar(o));
  for (const n of ["connect", "connectOverCDP", "launchServer"]) motor[n] = () => { throw new Error(`REDE FECHADA: ${n} não se usa nos testes`); };
}
