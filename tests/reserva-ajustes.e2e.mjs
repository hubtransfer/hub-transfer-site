// Testes no telemóvel dos ajustes de 03/12 (reserva sem telefone + etiqueta «SITE»), no site construído.
// Antes: npm run build. Correr: node --test tests/reserva-ajustes.e2e.mjs
// Arranca o «next start» na porta 3108 com um segredo inventado e um backend FALSO local (porta 3198) para a /api/reserva;
// o painel e a app do motorista falam com o Apps Script pelo browser: esses pedidos são interceptados aqui.
// Nada chega ao HUB-Central verdadeiro. Dados todos inventados. Capturas (opcional): AJUSTES_CAPTURAS=pasta
import "./apoio/rede-fechada-browser.mjs";
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { chromium, webkit } from "playwright";

const PORTA = 3108;
const PORTA_BACK = 3198;
const BASE = `http://127.0.0.1:${PORTA}`;
const CAPTURAS = process.env.AJUSTES_CAPTURAS || "";
const TOKEN = "T".repeat(43);
const TEL = "+44 7000 000123";

let site;
let backend;
const recebidos = [];

async function esperar(url, ms = 60_000) {
  const fim = Date.now() + ms;
  while (Date.now() < fim) {
    try {
      const r = await fetch(url);
      if (r.status < 500) return;
    } catch {
      /* ainda a arrancar */
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error("o site não arrancou");
}

/** O Apps Script falso da /api/reserva: «pronto» → Revelar sem telefone = «falta_telefone»; com telefone = «a_pagar» (ensaio). */
function responderReserva(b) {
  if (b.action === "reservaAEstado") return { ok: true, estado: "pronto", via: "consultora", id: "W-0042" };
  if (b.action === "reservaARevelar") {
    if (!b.telefone) return { ok: false, estado: "falta_telefone", erros: [{ campo: "telefone", motivo: "falta" }] };
    return {
      ok: true,
      estado: "a_pagar",
      via: "consultora",
      valor: 45,
      moeda: "EUR",
      ensaio: true,
      expiraEm: new Date(Date.now() + 30 * 60_000).toISOString(),
      resumo: { id: "W-0042", sentido: "chegada", data: "2027-01-15", hora: "10:30", voo: "TP1234", origem: "Aeroporto (inventado)", destino: "Rua Inventada 10", pessoas: 3, malasGrandes: 2, malasCabine: 1, criancas: [4], viatura: "MPV", nome: "Ana", km: 12, minutos: 20 },
    };
  }
  return { ok: false, estado: "erro" };
}

before(async () => {
  backend = createServer((req, res) => {
    let b = "";
    req.on("data", (c) => (b += c));
    req.on("end", () => {
      let j = {};
      try {
        j = JSON.parse(b);
      } catch {
        /* */
      }
      recebidos.push(j);
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify(responderReserva(j)));
    });
  });
  await new Promise((r) => backend.listen(PORTA_BACK, "127.0.0.1", r));
  site = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(PORTA), "-H", "127.0.0.1"], {
    env: { ...process.env, HIBRIDO_PAGAR_SEGREDO: "segredo-e2e-inventado", GAS_WEBAPP_URL: `http://127.0.0.1:${PORTA_BACK}/exec` },
    stdio: "ignore",
  });
  await esperar(`${BASE}/reserva`);
});

after(async () => {
  site?.kill();
  await new Promise((r) => backend?.close(r));
});

const TELEMOVEL = { viewport: { width: 375, height: 740 }, isMobile: true, hasTouch: true };
const MOTORES = [
  ["chromium", chromium],
  ["webkit", webkit],
];
const PEDIR = { PT: "indique o seu telefone", EN: "add your phone number", ES: "indique su teléfono", FR: "indiquez votre téléphone", IT: "indichi il suo telefono" };

// ── 2 · Revelar sem telefone ─────────────────────────────────────────────────────────────

for (const [nomeMotor, motor] of MOTORES) {
  test(`reserva · falta_telefone · ${nomeMotor} · telemóvel`, async () => {
    const browser = await motor.launch();
    try {
      for (const lingua of ["PT", "EN", "ES", "FR", "IT"]) {
        const ctx = await browser.newContext(TELEMOVEL);
        await ctx.addInitScript(
          ([token, lingua]) => {
            sessionStorage.setItem(
              "hub_reserva_a",
              JSON.stringify({ token, id: "W-0042", nome: "Ana", lingua, via: "consultora", criadoEm: Date.now() - 60_000, pedido: { nome: "Ana Exemplo", telefone: "", entrada: "", pessoas: 3, malasGrandes: 2, sentido: "chegada", origem: { texto: "Aeroporto (inventado)" }, destino: { texto: "Rua Inventada 10" } } }),
            );
          },
          [TOKEN, lingua],
        );
        const page = await ctx.newPage();
        const onde = `${nomeMotor} ${lingua}`;
        recebidos.length = 0;
        await page.goto(`${BASE}/reserva?lang=${lingua.toLowerCase()}`);

        const botaoRevelar = page.getByRole("button", { name: /Revelar|Reveal|Révéler|Rivela/ }).first();
        await botaoRevelar.waitFor({ timeout: 20_000 });
        await page.waitForFunction(() => !document.querySelector("button[aria-disabled='true']"), null, { timeout: 20_000 }).catch(() => {});
        await botaoRevelar.click();

        // o campo do telefone aparece no lugar do aviso genérico, na língua da página
        const form = page.getByTestId("falta-telefone");
        await form.waitFor({ timeout: 15_000 });
        assert.ok((await form.innerText()).includes(PEDIR[lingua]), `${onde}: texto «${await form.innerText()}»`);
        const rev = recebidos.filter((x) => x.action === "reservaARevelar");
        assert.equal(rev.length, 1, onde);
        assert.equal("telefone" in rev[0], false, onde);
        if (CAPTURAS && lingua === "PT") await page.screenshot({ path: `${CAPTURAS}/reserva-telefone-${nomeMotor}.png`, fullPage: true });

        // número mal escrito: erro no campo, nada enviado
        const campo = page.locator("#resTelefone");
        await campo.fill("912");
        await form.locator("button[type=submit]").click();
        await page.locator("#resTelefoneErro").waitFor();
        assert.equal(recebidos.filter((x) => x.action === "reservaARevelar").length, 1, onde);
        assert.equal(await campo.getAttribute("aria-invalid"), "true", onde);

        // com indicativo: grava no pedido e repete o Revelar com o telefone → o valor abre
        await campo.fill(TEL);
        await form.locator("button[type=submit]").click();
        await page.getByTestId("falta-telefone").waitFor({ state: "detached", timeout: 15_000 });
        const rev2 = recebidos.filter((x) => x.action === "reservaARevelar");
        assert.equal(rev2.length, 2, onde);
        assert.equal(rev2[1].telefone, TEL, onde);
        const guardado = await page.evaluate(() => JSON.parse(sessionStorage.getItem("hub_reserva_a") || "{}"));
        assert.equal(guardado.pedido.telefone, TEL, onde);
        await page.waitForFunction(() => /€\s*45\b|\b45\s*€/.test(document.body.innerText.replace(/[  ]/g, " ")), null, { timeout: 10_000 });
        await page.waitForTimeout(1200); // o «abrir» acaba
        if (CAPTURAS && lingua === "PT") await page.screenshot({ path: `${CAPTURAS}/reserva-revelado-${nomeMotor}.png`, fullPage: true });
        await ctx.close();
      }
    } finally {
      await browser.close();
    }
  });
}

// ── 3 · Etiqueta «SITE» (gestor sim, motorista não) ──────────────────────────────────────

const hoje = new Date();
const DIA = `${String(hoje.getDate()).padStart(2, "0")}/${String(hoje.getMonth() + 1).padStart(2, "0")}/${hoje.getFullYear()}`;
const viagem = (id, referencia, hora) => ({
  id,
  rowIndex: id,
  date: DIA,
  client: `Cliente ${id}`,
  phone: "",
  origin: "Aeroporto de Lisboa",
  destination: "Rua Inventada 10, Lisboa",
  pickupTime: hora,
  flight: "TP1234",
  language: "PT",
  pax: "2",
  driver: "Motorista Teste",
  platform: "HUB",
  sourceLabel: "HUB",
  referencia,
  tipoViagem: "CHEGADA",
  statusMotorista: "AGUARDANDO",
});
const VIAGENS = [viagem("99900901", "Site · W-0042 · P-0007", "22:00"), viagem("99900902", "HEY - 7731", "22:30")];

function crachaFalso(quem) {
  const b = Buffer.from(JSON.stringify({ q: quem, e: Date.now() + 86_400_000, p: "driver" })).toString("base64url");
  return `${b}.assinaturainventada`;
}

async function interceptarAppsScript(ctx) {
  await ctx.route(/script\.google(usercontent)?\.com/, (route) => {
    const u = new URL(route.request().url());
    const a = u.searchParams.get("action");
    const corpo = a === "viagens" ? VIAGENS : a === "motoristas" ? [{ name: "Motorista Teste" }] : a === "lastChange" ? { lastChange: "1" } : { ok: true };
    return route.fulfill({ status: 200, contentType: "application/json", headers: { "Access-Control-Allow-Origin": "*" }, body: JSON.stringify(corpo) });
  });
}

for (const [nomeMotor, motor] of MOTORES) {
  test(`etiqueta SITE · ${nomeMotor} · telemóvel`, async () => {
    const browser = await motor.launch();
    try {
      // gestor
      const ctx = await browser.newContext(TELEMOVEL);
      await interceptarAppsScript(ctx);
      await ctx.addInitScript(() => {
        localStorage.setItem("hub_session", JSON.stringify({ name: "Gestor Teste", role: "admin", expiresAt: Date.now() + 3_600_000 }));
      });
      const page = await ctx.newPage();
      await page.goto(`${BASE}/admin/trips`);
      // abre em «Current» (só as viagens em curso): o separador «Hoje» mostra o dia
      await page.locator("nav button, button").filter({ hasText: /^\s*\S*\s*Hoje\s*$/ }).last().click();
      await page.getByText("Cliente 99900902").first().waitFor({ timeout: 30_000 });
      const selos = page.getByTestId("selo-site");
      await selos.first().waitFor({ timeout: 10_000 });
      assert.equal(await selos.count(), 1, "gestor: uma só viagem do site");
      assert.equal((await selos.first().innerText()).trim(), "SITE");
      const cor = await selos.first().evaluate((el) => getComputedStyle(el).backgroundColor);
      assert.equal(cor, "rgb(29, 78, 216)", "azul-real #1D4ED8");
      if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/gestor-site-${nomeMotor}.png` });
      await ctx.close();

      // motorista: os mesmos dados (até com a referência) e nenhuma etiqueta
      const ctxM = await browser.newContext(TELEMOVEL);
      await interceptarAppsScript(ctxM);
      await ctxM.addInitScript((cracha) => {
        localStorage.setItem("hub_session", JSON.stringify({ name: "Motorista Teste", role: "driver", cracha, expiresAt: Date.now() + 3_600_000 }));
      }, crachaFalso("Motorista Teste"));
      const pm = await ctxM.newPage();
      await pm.goto(`${BASE}/driver/trips`);
      await pm.getByText("Cliente 99900902").first().waitFor({ timeout: 30_000 });
      assert.equal(await pm.getByTestId("selo-site").count(), 0, "o motorista nunca vê «SITE»");
      const texto = await pm.locator("body").innerText();
      assert.ok(!/\bSITE\b/.test(texto), "nem a palavra SITE");
      assert.ok(!texto.includes("W-0042"), "nem a referência");
      if (CAPTURAS) await pm.screenshot({ path: `${CAPTURAS}/motorista-sem-site-${nomeMotor}.png` });
      await ctxM.close();
    } finally {
      await browser.close();
    }
  });
}
