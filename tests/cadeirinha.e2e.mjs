// 22/12: a etiqueta «Cadeirinha» no cartão FECHADO, na gestão e no motorista (iPhone e computador). Os pedidos ao Apps Script são
// interceptados no browser; dados inventados, só de hoje. Antes: npm run build. Correr: node --test tests/cadeirinha.e2e.mjs
import "./apoio/rede-fechada-browser.mjs";
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { chromium, webkit, devices } from "playwright";
const PORTA = 3132, BASE = `http://127.0.0.1:${PORTA}`, CAPTURAS = process.env.CRM_CAPTURAS || "", MOTORISTA = "Motorista Teste";
let site;
before(async () => {
  site = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(PORTA), "-H", "127.0.0.1"], { stdio: "ignore" });
  for (let i = 0; i < 200; i++) { try { if ((await fetch(`${BASE}/login`)).ok) return; } catch { /* a arrancar */ } await new Promise((r) => setTimeout(r, 300)); }
  throw new Error("o site não arrancou");
});
after(() => site?.kill());
const [y, m, d] = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Lisbon" }).format(new Date()).split("-");
const v = (id, client, o) => ({ id, rowIndex: id, client, date: `${d}/${m}/${y}`, phone: "", language: "PT", pax: "3", driver: MOTORISTA, statusMotorista: "AGUARDANDO", origin: "Hotel Inventado, Lisboa", destination: "Rua Inventada 10, Lisboa", tipoViagem: "RECOLHA", categoria: "NORMAL", categoriaNome: "Sedan", concluida: false, pickupTime: `23:${50 + Number(id) % 10}`, ...o });
const VIAGENS = [
  v("99900801", "Cliente Um", { cadeirinha: { estado: "SIM", quantidade: 3, itens: [{ tipo: "BEBE", quantidade: 1 }, { tipo: "CRIANCA", quantidade: 2 }] } }),
  v("99900802", "Cliente Dois", { cadeirinha: { estado: "CONFIRMAR" } }),
  v("99900803", "Cliente Tres", {}),
  v("99900804", "Cliente Quatro", { cadeirinha: { estado: "SIM", quantidade: 1 }, appTalixo: true, platform: "Talixo", platformCode: "TALIXO", sourceLabel: "TLX" }),
];
const ESPERADO = { "Cliente Um": "Cadeirinha: 1 de bebé + 2 de criança", "Cliente Dois": "Confirmar cadeirinha", "Cliente Tres": null, "Cliente Quatro": "Cadeirinha: 1" };
for (const [nome, motor, opcoes] of [["iphone", webkit, { ...devices["iPhone 13"] }], ["computador", chromium, { viewport: { width: 1280, height: 900 } }]])
  for (const papel of ["admin", "driver"])
    test(`${papel === "admin" ? "gestão" : "motorista"} · ${nome}`, async () => {
      const browser = await motor.launch();
      try {
        const ctx = await browser.newContext(opcoes);
        await ctx.route(/script\.google(usercontent)?\.com/, (r) => {
          const a = new URL(r.request().url()).searchParams.get("action");
          const corpo = a === "viagens" ? VIAGENS : a === "motoristas" ? [{ name: MOTORISTA }] : a === "lastChange" ? { lastChange: "1" } : { ok: true };
          return r.fulfill({ status: 200, contentType: "application/json", headers: { "Access-Control-Allow-Origin": "*" }, body: JSON.stringify(corpo) });
        });
        const cracha = `${Buffer.from(JSON.stringify({ q: MOTORISTA, e: Date.now() + 86_400_000, p: "driver" })).toString("base64url")}.assinaturainventada`;
        await ctx.addInitScript(([papel, nomeM, cracha]) => {
          localStorage.setItem("hub_session", JSON.stringify({ name: papel === "admin" ? "Gestor Teste" : nomeM, role: papel, ...(papel === "driver" ? { cracha } : {}), expiresAt: Date.now() + 3_600_000 }));
        }, [papel, MOTORISTA, cracha]);
        const page = await ctx.newPage();
        page.setDefaultTimeout(30_000);
        await page.goto(`${BASE}/${papel}/trips`);
        if (papel === "admin") await page.locator("nav button, button").filter({ hasText: /^\s*\S*\s*(Hoje|Dia Completo)\s*\d*\s*$/ }).filter({ visible: true }).first().click();
        await page.getByText("Cliente Tres").first().waitFor();
        for (const [c, texto] of Object.entries(ESPERADO)) {
          const selo = page.locator(".rounded-2xl.border-l-4").filter({ hasText: c }).getByTestId("selo-cadeirinha");
          assert.equal(await selo.count(), texto ? 1 : 0, c);
          if (!texto) continue;
          assert.equal((await selo.innerText()).trim(), texto);
          assert.ok(await selo.isVisible());
          assert.equal(await selo.evaluate((el) => getComputedStyle(el).color), "rgb(10, 10, 10)");
          assert.equal(await selo.evaluate((el) => getComputedStyle(el).backgroundColor), texto.startsWith("Confirmar") ? "rgb(245, 158, 11)" : "rgb(255, 255, 255)");
        }
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), "sem deslize horizontal");
        if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/cadeirinha-${papel}-${nome}.png`, fullPage: true });
      } finally {
        await browser.close();
      }
    });
