// NENHUM teste fala com o mundo real (23/12/2026). Hoje, um teste fechou a página com um pedido a meio e o pedido seguiu para a
// HUB-Central verdadeira: interceptar no browser (route) não chega, porque ao fechar a página o interceptor desliga-se e um pedido
// «keepalive» continua. Aqui o bloqueio está por baixo, na rede, e não depende do que cada teste intercepta:
//   · o processo do teste e os que ele arranca (next start) só se ligam ao próprio computador (rede-fechada-processo.mjs);
//   · os browsers (rede-fechada-browser.mjs) têm como única saída uma sentinela local que recusa e anota tudo.
// Qualquer tentativa de sair faz o teste FALHAR. Tem de ser o PRIMEIRO import de cada teste: tests/rede-fechada.test.mjs confirma-o.
import cp from "node:child_process";
import { syncBuiltinESMExports } from "node:module";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const REGISTO = join(tmpdir(), `hub-fugas-${process.pid}-${Date.now()}.txt`);
writeFileSync(REGISTO, "");
process.env.REDE_FECHADA_REGISTO = REGISTO;
process.env.REDE_FECHADA_ONDE = "teste";
process.env.NEXT_TELEMETRY_DISABLED = "1";
const { local } = await import("./rede-fechada-processo.mjs");
const alvo = (u) => { try { return new URL(u).hostname; } catch { return ""; } };

// Cada processo Node que um teste arranque leva o mesmo bloqueio, mesmo que o teste lhe dê outras variáveis
const GUARDA = `--import ${new URL("./rede-fechada-processo.mjs", import.meta.url).href}`;
const eNode = (c) => c === process.execPath || /(^|[\\/])(node|npx|npm)(\.exe|\.cmd)?$/i.test(String(c));
for (const nome of ["spawn", "spawnSync", "execFile", "execFileSync", "fork"]) {
  const original = cp[nome];
  cp[nome] = function (cmd, ...resto) {
    if (nome !== "fork" && !eNode(cmd)) return original.call(this, cmd, ...resto);
    const args = Array.isArray(resto[0]) ? resto.shift() : [];
    const opc = resto[0] && typeof resto[0] === "object" ? resto.shift() : {};
    const env = { ...(opc.env || process.env), REDE_FECHADA_REGISTO: REGISTO, REDE_FECHADA_ONDE: "servidor local", NEXT_TELEMETRY_DISABLED: "1" };
    // Sem isto, o servidor do site usa o endereço verdadeiro da HUB-Central quando o teste não lhe dá um falso (foi a 2.ª saída, 23/12)
    for (const v of ["GAS_WEBAPP_URL", "INSCRICOES_WEBAPP_URL", "MOTORISTAS_WEBAPP_URL"]) if (!env[v] || !local(alvo(env[v]))) env[v] = "http://127.0.0.1:9/fechado";
    if (!String(env.NODE_OPTIONS || "").includes("rede-fechada-processo")) env.NODE_OPTIONS = `${GUARDA} ${env.NODE_OPTIONS || ""}`.trim();
    return original.call(this, cmd, args, { ...opc, env }, ...resto);
  };
}
syncBuiltinESMExports();

// Recursos públicos que as páginas pedem (letras, mapa, cartão) e ruído dos browsers: também são cortados, mas não fazem falhar.
// Nada aqui grava coisas nossas. O script.google.com e tudo o resto fazem falhar.
const INOFENSIVOS = /^(maps\.googleapis\.com|maps\.gstatic\.com|fonts\.googleapis\.com|fonts\.gstatic\.com|js\.stripe\.com|cdnjs\.cloudflare\.com|connect\.facebook\.net|update\.googleapis\.com|clients2\.google\.com|accounts\.google\.com|optimizationguide-pa\.googleapis\.com|content-autofill\.googleapis\.com|www\.google\.com|edgedl\.me\.gvt1\.com|redirector\.gvt1\.com)(:\d+)?$/i;
export const inofensivo = (alvo) => INOFENSIVOS.test(alvo);

let vistas = 0;
export const todasAsSaidas = () => (existsSync(REGISTO) ? readFileSync(REGISTO, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);
/** As fugas novas desde a última pergunta. */
export function fugasNovas() { const t = todasAsSaidas(), n = t.slice(vistas).filter((f) => !inofensivo(f.alvo)); vistas = t.length; return n; }
const texto = (f) => `REDE FECHADA: ${f.length} pedido(s) tentaram sair do computador e foram cortados → ${[...new Set(f.map((x) => `${x.alvo} (${x.onde})`))].join(", ")}`;
export function exigirSemFugas() { const f = fugasNovas(); if (f.length) { process.exitCode = 1; throw new Error(texto(f)); } }

if (process.env.NODE_TEST_CONTEXT || /\.(test|e2e)\.mjs$/.test(process.argv[1] || "")) {
  const { after, afterEach } = await import("node:test");
  afterEach(() => exigirSemFugas());
  after(async () => { await new Promise((r) => setTimeout(r, 400)); exigirSemFugas(); });   // as que só saem depois de fechar o browser
}
process.on("exit", () => {                                                                   // e os scripts que não são testes (medidores)
  const f = fugasNovas();
  if (f.length) { console.error(texto(f)); process.exitCode = 1; }
  try { rmSync(REGISTO); } catch { /* */ }
});
