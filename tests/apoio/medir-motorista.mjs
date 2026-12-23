// Mede, no ecrã, cada etapa da app do motorista com um HUB-Central FALSO que demora 2, 8 e 15 s e um GPS falso que demora 3 s.
// Telemóvel simulado (Chromium, 390×844, processador 4× mais lento). Dados inventados; nada chega ao servidor verdadeiro.
// Antes: npm run build. Correr: node tests/apoio/medir-motorista.mjs saida.json   (PORTA=3140, DEMORAS=2,8,15 por omissão)
// As três demoras e as três partes (entrar · passos 1-2 · passos 3-4) correm ao mesmo tempo, cada uma no seu telemóvel.
import "./rede-fechada-browser.mjs";
import { writeFileSync } from "node:fs";
import { chromium } from "playwright";
import { criarBackend, viagem, sessaoDe, gpsFalso, cartaoDe, abrirCartao, arrastar, arrancarSite, LEGENDAS, MOTORISTA } from "./backend-motorista.mjs";

const PORTA = Number(process.env.PORTA) || 3140, BASE = `http://127.0.0.1:${PORTA}`;
const DEMORAS = (process.env.DEMORAS || "2,8,15").split(",").map(Number);
const site = await arrancarSite(PORTA);
const browser = await chromium.launch({ args: ["--disable-gpu", "--disable-extensions"] });
const seg = (ms) => Math.round(ms / 10) / 100;

async function telemovel(srv, comSessao) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  await srv.ligar(ctx);
  await ctx.addInitScript(...gpsFalso({ demora: 3000 }));
  if (comSessao) await ctx.addInitScript((s) => { if (!localStorage.getItem("hub_session")) localStorage.setItem("hub_session", s); }, JSON.stringify(sessaoDe()));
  const page = await ctx.newPage();
  await (await ctx.newCDPSession(page)).send("Emulation.setCPUThrottlingRate", { rate: 4 });
  return { ctx, page };
}
const visivel = (page, txt, d) => page.getByText(txt, { exact: true }).first().waitFor({ timeout: d * 4000 + 15_000 });

async function entrar(d) {
  const srv = criarBackend({ demora: d * 1000 }), { ctx, page } = await telemovel(srv, false), r = {};
  let t = Date.now();
  await page.goto(`${BASE}/login`);
  await page.locator("input").first().waitFor();
  r.abrir = seg(Date.now() - t);
  await page.waitForLoadState("networkidle").catch(() => {});
  await page.locator("input").nth(0).fill(MOTORISTA);
  await page.locator("input[type=password]").fill("senha-inventada");
  t = Date.now();
  await page.locator("button[type=submit]").click();
  await visivel(page, "Cliente Um", d);
  r.entrar = seg(Date.now() - t);
  await page.waitForTimeout(500);
  // fechar e voltar a abrir a app, já com a sessão
  await page.goto("about:blank");
  t = Date.now();
  await page.goto(`${BASE}/driver/trips`, { waitUntil: "commit" });
  await visivel(page, "Cliente Um", d);
  r.reabrir = seg(Date.now() - t);
  await srv.fecharTudo(ctx);
  await ctx.close();
  return r;
}

async function passos(d, inicio, lista) {
  const srv = criarBackend({ demora: d * 1000, viagens: [viagem(1, { statusMotorista: inicio }), viagem(2)] });
  const { ctx, page } = await telemovel(srv, true), r = {};
  await page.goto(`${BASE}/driver/trips`);
  await visivel(page, "Cliente Um", d);
  const c = cartaoDe(page, "Cliente Um");
  const t = Date.now();
  await abrirCartao(c);
  await c.locator(".cursor-grab").first().waitFor();
  r.abrirViagem = seg(Date.now() - t);
  await page.waitForTimeout(3500); // o GPS que a barra pede ao abrir
  const antes = srv.conta(), gps0 = await page.evaluate(() => window.__gps.pedidos);
  for (const [nome, texto] of lista) r[nome] = seg(await arrastar(page, c, texto, d * 2000 + 15_000));
  await page.waitForTimeout(d * 1000 + 3500);
  r.pedidos = srv.conta() - antes;
  r.gps = (await page.evaluate(() => window.__gps.pedidos)) - gps0;
  r.gravacoes = srv.gravacoes.map((g) => g.status);
  await srv.fecharTudo(ctx);
  await ctx.close();
  return r;
}

// No máximo três telemóveis ao mesmo tempo (memória). Os mais demorados primeiro.
const saida = Object.fromEntries(DEMORAS.map((d) => [d, {}])), erros = [];
const tarefas = [...DEMORAS].sort((a, b) => b - a).flatMap((d) => [
  async () => Object.assign(saida[d], await entrar(d)),
  async () => { const { pedidos, gps, gravacoes, ...r } = await passos(d, "AGUARDANDO", [["A_CAMINHO", LEGENDAS.A_CAMINHO], ["NO_LOCAL", LEGENDAS.NO_LOCAL]]); Object.assign(saida[d], r, { p1: { pedidos, gps, gravacoes } }); },
  async () => { const { pedidos, gps, gravacoes, abrirViagem, ...r } = await passos(d, "NO_LOCAL", [["EM_VIAGEM", LEGENDAS.EM_VIAGEM], ["FINALIZADO", "Viagem concluída com sucesso!"]]); void abrirViagem; Object.assign(saida[d], r, { p2: { pedidos, gps, gravacoes } }); },
].filter((_, i) => !process.env.PARTE || i + 1 === Number(process.env.PARTE)).map((f, i) => async () => { try { await f(); } catch (e) { erros.push(`${d} s, parte ${i + 1}: ${String(e.message).split("\n")[0]}`); } }));
const t0 = Date.now();
await Promise.all([1, 2, 3].map(async () => { for (let f = tarefas.shift(); f; f = tarefas.shift()) await f(); }));
await browser.close();
site.kill();
for (const r of Object.values(saida)) {
  const { p1, p2 } = r; delete r.p1; delete r.p2;
  if (p1 && p2) Object.assign(r, { pedidosPassos: p1.pedidos + p2.pedidos, gpsPassos: p1.gps + p2.gps, gravacoes: [...p1.gravacoes, ...p2.gravacoes] });
}
console.log(`${Math.round((Date.now() - t0) / 1000)} s`, erros);
console.table(Object.fromEntries(Object.entries(saida).map(([d, r]) => [`${d} s`, { ...r, gravacoes: r.gravacoes?.length }])));
if (erros.length) process.exitCode = 1;
if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify(saida, null, 1));
