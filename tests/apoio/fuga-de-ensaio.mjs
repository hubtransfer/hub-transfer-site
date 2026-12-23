// Um teste de propósito mal feito, para provar que o bloqueio o faz falhar. Só o tests/rede-fechada.e2e.mjs o corre.
// O endereço acaba em .invalid: não existe nem pode vir a existir.
import "./rede-fechada-browser.mjs";
import { test } from "node:test";
import { createServer } from "node:http";
import { chromium, webkit } from "playwright";
const caso = process.env.FUGA_CASO, FORA = "https://servidor-verdadeiro.invalid/exec?action=updateDriverStatus";
test(`ensaio ${caso}`, async () => {
  if (caso === "node") { await fetch(FORA).catch(() => {}); return; }
  if (caso === "filho") { const { spawnSync } = await import("node:child_process"); spawnSync(process.execPath, ["-e", `fetch(${JSON.stringify(FORA)}).catch(()=>{})`], { env: { PATH: process.env.PATH } }); return; }
  const s = createServer((_, r) => r.writeHead(200, { "Content-Type": "text/html" }).end("<h1>ensaio</h1>"));
  await new Promise((r) => s.listen(0, "127.0.0.1", r));
  const b = await (process.env.FUGA_MOTOR === "webkit" ? webkit : chromium).launch();
  const ctx = await b.newContext(), page = await ctx.newPage();
  await page.goto(`http://127.0.0.1:${s.address().port}/`);
  if (caso === "directo") await page.evaluate((u) => fetch(u, { mode: "no-cors" }).catch(() => {}), FORA);
  if (caso === "fechar") {                       // como hoje às 08:37: interceptado, mas a página fecha antes da resposta
    let preso; const chegou = new Promise((r) => { preso = r; });
    await ctx.route(/servidor-verdadeiro/, () => { preso(); });
    await page.evaluate((u) => { void fetch(u, { mode: "no-cors", keepalive: true }).catch(() => {}); }, FORA);
    await chegou;
    await page.close();
    await new Promise((r) => setTimeout(r, 700));
  }
  await b.close(); s.close();
});
