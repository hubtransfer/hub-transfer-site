// Histórico de trocas de motorista (14/12): a troca leva o id da viagem, o cartão desfaz a troca quando o backend a recusa, e só o
// gestor vê a linha «Histórico». Antes: npm run build. Correr: node --test tests/historico-trocas.e2e.mjs
// Os pedidos ao Apps Script são interceptados no browser; nada chega ao HUB-Central verdadeiro. Dados inventados.
// Capturas (opcional): HISTORICO_CAPTURAS=pasta
import "./apoio/rede-fechada-browser.mjs";
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { chromium } from "playwright";

const PORTA = 3114;
const BASE = `http://127.0.0.1:${PORTA}`;
const CAPTURAS = process.env.HISTORICO_CAPTURAS || "";
let site;

async function esperar(url, ms = 60_000) {
  const fim = Date.now() + ms;
  while (Date.now() < fim) {
    try { if ((await fetch(url)).status < 500) return; } catch { /* a arrancar */ }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error("o site não arrancou");
}
before(async () => {
  site = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(PORTA), "-H", "127.0.0.1"], { stdio: "ignore" });
  await esperar(`${BASE}/login`);
});
after(() => site?.kill());

const TELEMOVEL = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const h = new Date();
const DIA = `${String(h.getDate()).padStart(2, "0")}/${String(h.getMonth() + 1).padStart(2, "0")}/${h.getFullYear()}`;
const o = new Date(h.getTime() - 86_400_000);
const ONTEM = `${String(o.getDate()).padStart(2, "0")}/${String(o.getMonth() + 1).padStart(2, "0")}/${o.getFullYear()}`;
const ONTEM_DDMM = ONTEM.slice(0, 5);

const HISTORICO = [
  { quando: `${ONTEM} 22:15:03`, dia: ONTEM, hora: "22:15", de: "ninguém", para: "Lauber Costa", quem: "Junior", porOnde: "menu Distribuir Viagens HOJE" },
  { quando: `${DIA} 14:02:31`, dia: DIA, hora: "14:02", de: "Lauber Costa", para: "Daniel Silva", quem: "Roberta", porOnde: "site do gestor" },
  { quando: `${DIA} 16:40:00`, dia: DIA, hora: "16:40", de: "Daniel Silva", para: "ninguém", quem: "Roberta", porOnde: "WhatsApp «MUDAR»" },
];
const base = (x) => ({ date: DIA, phone: "", language: "PT", pax: "2", statusMotorista: "AGUARDANDO", destination: "Rua Inventada 10, Lisboa", tipoViagem: "RECOLHA", platform: "HUB", sourceLabel: "HUB", ...x });
const viagens = (comHistorico) => [
  base({ id: "HUB-99900901", rowIndex: "99900901", client: "Cliente Com Historico", origin: "Hotel Inventado, Lisboa", pickupTime: "18:00", driver: "Daniel Silva", ...(comHistorico ? { historico: HISTORICO } : {}) }),
  base({ id: "HUB-99900902", rowIndex: "99900902", client: "Cliente Sem Historico", origin: "Hotel Exemplo, Lisboa", pickupTime: "19:00", driver: "Lauber Costa" }),
];

async function interceptar(ctx, { comHistorico, respostaTroca, pedidos }) {
  await ctx.route(/script\.google(usercontent)?\.com/, (route) => {
    const u = new URL(route.request().url());
    const a = u.searchParams.get("action");
    pedidos.push({ a, q: Object.fromEntries(u.searchParams) });
    const corpo = a === "viagens" ? viagens(comHistorico)
      : a === "motoristas" ? [{ name: "Daniel Silva" }, { name: "Lauber Costa" }]
      : a === "lastChange" ? { lastChange: "1" }
      : a === "trocarMotorista" ? respostaTroca
      : { ok: true };
    return route.fulfill({ status: 200, contentType: "application/json", headers: { "Access-Control-Allow-Origin": "*" }, body: JSON.stringify(corpo) });
  });
}
const cartaoDe = (page, cliente) => page.locator("div.rounded-2xl.border-l-4", { has: page.getByText(cliente, { exact: true }) });
const abrir = (cartao) => cartao.evaluate((el) => el.querySelector(":scope > .cursor-pointer").click());

async function gestor(browser, opcoes) {
  const ctx = await browser.newContext(TELEMOVEL);
  await interceptar(ctx, opcoes);
  await ctx.addInitScript(() => localStorage.setItem("hub_session", JSON.stringify({ name: "Gestor Teste", role: "admin", expiresAt: Date.now() + 3_600_000 })));
  const page = await ctx.newPage();
  await page.goto(`${BASE}/admin/trips`);
  await page.locator("nav button, button").filter({ hasText: /^\s*\S*\s*Hoje\s*$/ }).last().click();
  await page.getByText("Cliente Com Historico").first().waitFor({ timeout: 30_000 });
  return { ctx, page };
}

test("gestor: a linha «Histórico» com os primeiros nomes, ninguém nos dois sentidos e o dia de ontem", async () => {
  const browser = await chromium.launch();
  try {
    const { page } = await gestor(browser, { comHistorico: true, respostaTroca: { success: true }, pedidos: [] });
    const com = cartaoDe(page, "Cliente Com Historico");
    await abrir(com);
    const hist = com.getByTestId("historico-trocas");
    await hist.waitFor({ timeout: 10_000 });
    const linhas = (await hist.locator("li").allInnerTexts()).map((s) => s.trim());
    assert.deepEqual(linhas, [
      `${ONTEM_DDMM} 22:15 · — → Lauber, por Junior`,
      "14:02 · Lauber → Daniel, por Roberta",
      "16:40 · Daniel → ninguém, por Roberta",
    ]);
    assert.equal(await hist.locator("li").nth(1).getAttribute("title"), "site do gestor", "o porOnde ao passar o rato");
    if (CAPTURAS) {
      await page.waitForTimeout(500);
      await hist.scrollIntoViewIfNeeded();
      await page.evaluate(() => { for (const el of document.querySelectorAll("body *")) { const p = getComputedStyle(el).position; if (p === "fixed") el.style.display = "none"; else if (p === "sticky") el.style.position = "static"; } });
      await com.screenshot({ path: `${CAPTURAS}/cartao-gestor-historico.png` });
    }
    const sem = cartaoDe(page, "Cliente Sem Historico");
    await abrir(sem);
    await page.waitForTimeout(400);
    assert.equal(await sem.getByTestId("historico-trocas").count(), 0, "sem o campo, sem linha");
  } finally {
    await browser.close();
  }
});

test("gestor: a troca leva o id; o backend recusa (atualizar) → o cartão volta ao motorista de antes, mostra a mensagem e recarrega", async () => {
  const browser = await chromium.launch();
  try {
    const pedidos = [];
    const MSG = "Esta viagem já não está na folha. Actualiza a página.";
    const { page } = await gestor(browser, { comHistorico: false, respostaTroca: { success: false, message: MSG, atualizar: true }, pedidos });
    const cartao = cartaoDe(page, "Cliente Sem Historico");
    await abrir(cartao);
    const sel = cartao.locator("select").first();
    await sel.waitFor({ timeout: 10_000 });
    assert.equal(await sel.inputValue(), "Lauber Costa");
    const antes = pedidos.filter((p) => p.a === "viagens").length;
    await sel.selectOption("Daniel Silva");
    await page.getByTestId("aviso-troca").waitFor({ timeout: 10_000 });
    assert.ok((await page.getByTestId("aviso-troca").innerText()).includes(MSG));
    const troca = pedidos.find((p) => p.a === "trocarMotorista");
    assert.equal(troca.q.id, "HUB-99900902");
    assert.equal(troca.q.rowIndex, "99900902");
    assert.equal(troca.q.motorista, "Daniel Silva");
    await page.waitForFunction(() => true);
    assert.equal(await sel.inputValue(), "Lauber Costa", "a troca foi desfeita");
    await page.waitForTimeout(800);
    assert.ok(pedidos.filter((p) => p.a === "viagens").length > antes, "a lista recarregou");
    await page.getByTestId("aviso-troca").getByRole("button", { name: "Fechar" }).click();
    assert.equal(await page.getByTestId("aviso-troca").count(), 0);
  } finally {
    await browser.close();
  }
});

test("gestor: a troca aceite fica; uma recusa sem «atualizar» também desfaz", async () => {
  const browser = await chromium.launch();
  try {
    const pedidos = [];
    const resposta = { success: true, row: 902, anterior: "Lauber Costa", motorista: "Daniel Silva" };
    const { page } = await gestor(browser, { comHistorico: false, respostaTroca: resposta, pedidos });
    const cartao = cartaoDe(page, "Cliente Sem Historico");
    await abrir(cartao);
    const sel = cartao.locator("select").first();
    await sel.waitFor({ timeout: 10_000 });
    await sel.selectOption("Daniel Silva");
    await page.waitForTimeout(800);
    assert.equal(await sel.inputValue(), "Daniel Silva");
    assert.equal(await page.getByTestId("aviso-troca").count(), 0);
    // agora o backend recusa sem pedir para actualizar
    Object.keys(resposta).forEach((k) => delete resposta[k]);
    Object.assign(resposta, { success: false, message: "Não é possível trocar: viagem concluída." });
    await sel.selectOption("Lauber Costa");
    await page.getByTestId("aviso-troca").waitFor({ timeout: 10_000 });
    assert.equal(await sel.inputValue(), "Daniel Silva", "volta ao de antes da recusa");
  } finally {
    await browser.close();
  }
});

test("motorista: nunca vê o histórico, mesmo que o campo viesse", async () => {
  const browser = await chromium.launch();
  try {
    const ctx = await browser.newContext(TELEMOVEL);
    await interceptar(ctx, { comHistorico: true, respostaTroca: {}, pedidos: [] });
    const cracha = `${Buffer.from(JSON.stringify({ q: "Daniel Silva", e: Date.now() + 86_400_000, p: "driver" })).toString("base64url")}.inventada`;
    await ctx.addInitScript((c) => localStorage.setItem("hub_session", JSON.stringify({ name: "Daniel Silva", role: "driver", cracha: c, expiresAt: Date.now() + 3_600_000 })), cracha);
    const page = await ctx.newPage();
    await page.goto(`${BASE}/driver/trips`);
    await page.getByText("Cliente Com Historico").first().waitFor({ timeout: 30_000 });
    const cartao = cartaoDe(page, "Cliente Com Historico");
    await abrir(cartao).catch(() => {});
    await page.waitForTimeout(600);
    assert.equal(await page.getByTestId("historico-trocas").count(), 0);
    assert.ok(!(await page.locator("body").innerText()).includes("Histórico"));
  } finally {
    await browser.close();
  }
});
