// Pastilhas do topo do Plano do Dia (14/12/2026): as que dão 0 escondem-se (o total fica sempre); ícones de traço
// (lucide-react) todos do mesmo tamanho e espessura, na cor do texto (≥ 7:1); dica com o nome ao passar o rato e
// ao tocar; se a pastilha escolhida desaparece, o filtro volta ao total.
// Números FIXOS do dia (14/12/2026): contam por fazer, em curso, concluídas e no-shows; só as canceladas saem.
// Concluir uma viagem (ou no-show) não faz descer o número do topo; cancelar faz.
// Antes: npm run build. Correr: node --test tests/pastilhas.e2e.mjs · Captura: PASTILHAS_CAPTURA=ficheiro.png
// Porta 3115; os pedidos ao Apps Script são interceptados. Dados todos inventados.
import "./apoio/rede-fechada-browser.mjs";
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { chromium, webkit } from "playwright";

const PORTA = 3115;
const BASE = `http://127.0.0.1:${PORTA}`;
let site;
before(async () => {
  site = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(PORTA), "-H", "127.0.0.1"], { stdio: "ignore" });
  const fim = Date.now() + 60_000;
  while (Date.now() < fim) {
    try { if ((await fetch(`${BASE}/login`)).status < 500) return; } catch { /* a arrancar */ }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error("o site não arrancou");
});
after(() => site?.kill());

const TELEMOVEL = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const hoje = new Date();
const DIA = `${String(hoje.getDate()).padStart(2, "0")}/${String(hoje.getMonth() + 1).padStart(2, "0")}/${hoje.getFullYear()}`;
const base = (o) => ({ date: DIA, phone: "", language: "PT", pax: "2", driver: "Motorista Teste", statusMotorista: "AGUARDANDO", destination: "Rua Inventada 10, Lisboa", platform: "HUB", sourceLabel: "HUB", ...o });

/** 2 chegadas (Sedan), 1 recolha (MPV); sem tours, restaurante, Business, Luxo nem sem categoria. */
function viagens({ comRecolha = true, estados = {} } = {}) {
  const l = [
    base({ id: "99900001", rowIndex: "99900001", client: "Cliente A", origin: "Aeroporto de Lisboa", flight: "TP1", pickupTime: "09:00", tipoViagem: "CHEGADA", categoriaNome: "Sedan" }),
    base({ id: "99900002", rowIndex: "99900002", client: "Cliente B", origin: "Aeroporto de Lisboa", flight: "TP2", pickupTime: "10:00", tipoViagem: "CHEGADA", categoriaNome: "Sedan" }),
  ];
  if (comRecolha) l.push(base({ id: "99900003", rowIndex: "99900003", client: "Cliente C", origin: "Hotel Inventado, Lisboa", pickupTime: "11:00", tipoViagem: "RECOLHA", categoriaNome: "MPV" }));
  return l.map((v) => ({ ...v, ...(estados[v.id] || {}) }));
}

/** No browser: o contraste de cada pastilha (texto e ícone) sobre o fundo real, pelo canvas (oklab/oklch incluídos). */
function medirPastilhas() {
  const cv = document.createElement("canvas"); cv.width = cv.height = 1;
  const cx = cv.getContext("2d", { willReadFrequently: true });
  const rgba = (s) => { cx.clearRect(0, 0, 1, 1); cx.fillStyle = "rgba(0,0,0,0)"; cx.fillStyle = s; cx.fillRect(0, 0, 1, 1); const d = cx.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
  const L = ([r, g, b]) => [r, g, b].map((x) => { const v = x / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
  return [...document.querySelectorAll("[data-testid^='filtro-tipo-'], [data-testid^='total-categoria-']")].map((p) => {
    const pilha = [];
    for (let e = p; e; e = e.parentElement) { const c = rgba(getComputedStyle(e).backgroundColor); if (c[3] > 0) { pilha.push(c); if (c[3] >= 1) break; } }
    let f = [10, 10, 10];
    for (let i = pilha.length - 1; i >= 0; i--) f = [0, 1, 2].map((k) => pilha[i][k] * pilha[i][3] + f[k] * (1 - pilha[i][3]));
    const t = rgba(getComputedStyle(p).color);
    const [a, b] = [L(t), L(f)].sort((x, y) => y - x);
    return { nome: p.getAttribute("title"), contraste: (a + 0.05) / (b + 0.05) };
  });
}


for (const [nomeMotor, motor] of [["chromium", chromium], ["webkit", webkit]]) {
  test(`Plano do Dia · pastilhas do topo · ${nomeMotor}`, async () => {
    const browser = await motor.launch();
    try {
      const ctx = await browser.newContext(TELEMOVEL);
      let comRecolha = true;
      let mudanca = 1;
      const estados = {};
      await ctx.route(/script\.google(usercontent)?\.com/, (route) => {
        const a = new URL(route.request().url()).searchParams.get("action");
        const corpo = a === "viagens" ? viagens({ comRecolha, estados }) : a === "motoristas" ? [{ name: "Motorista Teste" }] : a === "lastChange" ? { lastChange: String(mudanca) } : { ok: true };
        return route.fulfill({ status: 200, contentType: "application/json", headers: { "Access-Control-Allow-Origin": "*" }, body: JSON.stringify(corpo) });
      });
      await ctx.addInitScript(() => localStorage.setItem("hub_session", JSON.stringify({ name: "Gestor Teste", role: "admin", expiresAt: Date.now() + 3_600_000 })));
      const page = await ctx.newPage();
      await page.goto(`${BASE}/admin/trips`);
      await page.locator("nav button, button").filter({ hasText: /^\s*\S*\s*Hoje\s*$/ }).last().click();
      await page.getByText("Cliente C", { exact: true }).first().waitFor({ timeout: 30_000 });

      // 1 · as que dão 0 escondem-se; o total fica sempre
      const visiveis = async () => page.evaluate(() => [...document.querySelectorAll("[data-testid^='filtro-tipo-'], [data-testid^='total-categoria-']")].map((e) => e.dataset.testid));
      assert.deepEqual(await visiveis(), ["filtro-tipo-TODOS", "filtro-tipo-CHEGADA", "filtro-tipo-RECOLHA", "total-categoria-Sedan", "total-categoria-MPV"]);
      assert.equal((await page.getByTestId("filtro-tipo-TODOS").innerText()).trim(), "3");
      assert.equal((await page.getByTestId("total-categoria-Sedan").innerText()).trim(), "Sedan 2");

      // 2 · ícones: SVG de traço, todos do mesmo tamanho e espessura, na cor do texto, sem emojis
      const icones = await page.evaluate(() => [...document.querySelectorAll("[data-testid^='filtro-tipo-'], [data-testid^='total-categoria-']")].map((p) => {
        const svg = p.querySelector("svg");
        const r = svg.getBoundingClientRect();
        return { tam: `${Math.round(r.width)}x${Math.round(r.height)}`, traco: svg.getAttribute("stroke-width"), fill: svg.getAttribute("fill"), traçoCor: getComputedStyle(svg).stroke, cor: getComputedStyle(p).color,
          emoji: /\p{Extended_Pictographic}/u.test(p.textContent), nome: p.getAttribute("title") };
      }));
      for (const i of icones) {
        assert.equal(i.tam, "14x14");
        assert.equal(i.traco, "2");
        assert.equal(i.fill, "none");
        assert.equal(i.traçoCor, i.cor, `ícone na cor do texto (${i.nome})`);
        assert.equal(i.emoji, false, `sem emoji (${i.nome})`);
      }
      assert.deepEqual(icones.map((i) => i.nome), ["Total", "Chegadas", "Recolhas", "Sedan", "MPV"]);
      // contraste real (fundo da pastilha misturado com o da página), escolhida e não escolhida
      for (const chave of ["CHEGADA", "RECOLHA", "TODOS"]) {
        await page.getByTestId(`filtro-tipo-${chave}`).click();
        await page.waitForTimeout(350);
        const medidas = await page.evaluate(medirPastilhas);
        for (const m of medidas) assert.ok(m.contraste >= 7, `${m.nome} (${chave} escolhida): ${m.contraste.toFixed(1)}:1`);
      }

      // 3 · dica com o nome: com o rato por cima aparece e sai quando o rato sai; ao tocar aparece e some sozinha
      await page.getByTestId("total-categoria-Sedan").hover();
      assert.equal((await page.getByTestId("total-categoria-Sedan").getByTestId("pastilha-dica").innerText()).trim(), "Sedan");
      await page.mouse.move(380, 830);
      await page.getByTestId("pastilha-dica").waitFor({ state: "detached", timeout: 3_000 });
      await page.getByTestId("total-categoria-MPV").tap();
      await page.getByTestId("total-categoria-MPV").getByTestId("pastilha-dica").waitFor({ timeout: 3_000 });
      assert.equal((await page.getByTestId("total-categoria-MPV").getByTestId("pastilha-dica").innerText()).trim(), "MPV");
      await page.getByTestId("pastilha-dica").waitFor({ state: "detached", timeout: 4_000 });
      if (process.env.PASTILHAS_CAPTURA && nomeMotor === "chromium") {
        await page.getByTestId("filtro-tipo-CHEGADA").tap();
        await page.waitForTimeout(400);
        await page.evaluate(() => scrollTo(0, 0));
        await page.screenshot({ path: process.env.PASTILHAS_CAPTURA, clip: { x: 0, y: 0, width: 390, height: 560 } });
        await page.getByTestId("filtro-tipo-TODOS").click();
        await page.getByTestId("pastilha-dica").waitFor({ state: "detached", timeout: 4_000 }).catch(() => {});
      }

      // 4 · filtro escolhido que desaparece → volta ao total
      await page.getByTestId("filtro-tipo-RECOLHA").click();
      assert.equal(await page.getByTestId("filtro-tipo-RECOLHA").getAttribute("aria-pressed"), "true");
      comRecolha = false;
      mudanca = 2;
      await page.getByRole("button", { name: "Sincronizar" }).click();
      await page.getByTestId("filtro-tipo-RECOLHA").waitFor({ state: "detached", timeout: 15_000 });
      await page.waitForFunction(() => document.querySelector("[data-testid='filtro-tipo-TODOS']")?.getAttribute("aria-pressed") === "true", null, { timeout: 5_000 });
      assert.equal(await page.getByTestId("total-categoria-MPV").count(), 0, "MPV a 0 também se esconde");
      await page.getByText("Cliente A", { exact: true }).first().waitFor();

      // 5 · números FIXOS do dia: concluir e no-show não fazem descer; cancelar faz
      const numeros = () => page.evaluate(() => Object.fromEntries([...document.querySelectorAll("[data-testid^='filtro-tipo-'], [data-testid^='total-categoria-']")].map((e) => [e.dataset.testid, e.innerText.trim()])));
      const sincronizar = async () => { mudanca++; await page.getByRole("button", { name: "Sincronizar" }).click(); };
      comRecolha = true;
      await sincronizar();
      await page.getByText("Cliente C", { exact: true }).first().waitFor({ timeout: 15_000 });
      const doDia = { "filtro-tipo-TODOS": "3", "filtro-tipo-CHEGADA": "2", "filtro-tipo-RECOLHA": "1", "total-categoria-Sedan": "Sedan 2", "total-categoria-MPV": "MPV 1" };
      assert.deepEqual(await numeros(), doDia);
      // concluída: sai da lista de por fazer, mas o número do topo fica
      estados["99900001"] = { statusMotorista: "FINALIZADO", status: "CONCLUIDA", concluida: true };
      await sincronizar();
      await page.getByText("Cliente A", { exact: true }).first().waitFor({ state: "hidden", timeout: 15_000 });
      assert.deepEqual(await numeros(), doDia, "concluir não faz descer o topo");
      // no-show: também conta
      estados["99900002"] = { statusMotorista: "NO_SHOW", status: "NO_SHOW" };
      await sincronizar();
      await page.getByText("Cliente B", { exact: true }).first().waitFor({ state: "hidden", timeout: 15_000 });
      assert.deepEqual(await numeros(), doDia, "no-show não faz descer o topo");
      // ao tocar numa pastilha a lista de baixo continua a filtrar (só as por fazer): Recolhas → Cliente C
      await page.getByTestId("filtro-tipo-RECOLHA").click();
      await page.getByText("Cliente C", { exact: true }).first().waitFor();
      await page.getByTestId("filtro-tipo-TODOS").click();
      // cancelada: sai das contas
      estados["99900003"] = { status: "CANCELADA" };
      await sincronizar();
      await page.getByTestId("filtro-tipo-RECOLHA").waitFor({ state: "detached", timeout: 15_000 });
      assert.deepEqual(await numeros(), { "filtro-tipo-TODOS": "2", "filtro-tipo-CHEGADA": "2", "total-categoria-Sedan": "Sedan 2" }, "a cancelada sai do topo");
      await ctx.close();
    } finally {
      await browser.close();
    }
  });
}
