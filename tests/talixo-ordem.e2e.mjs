// Testes no telemóvel de 14/12: viagens da Talixo (faixa, sem barra de passos), ordem pela hora que vale e
// totais de Sedan/MPV no Plano do Dia. Antes: npm run build. Correr: node --test tests/talixo-ordem.e2e.mjs
// Arranca o «next start» na porta 3112; os pedidos ao Apps Script são interceptados no browser.
// Nada chega ao HUB-Central verdadeiro. Dados todos inventados. Capturas (opcional): TALIXO_CAPTURAS=pasta
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { chromium, webkit } from "playwright";

const PORTA = 3112;
const BASE = `http://127.0.0.1:${PORTA}`;
const CAPTURAS = process.env.TALIXO_CAPTURAS || "";

let site;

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

before(async () => {
  site = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(PORTA), "-H", "127.0.0.1"], { stdio: "ignore" });
  await esperar(`${BASE}/login`);
});

after(() => {
  site?.kill();
});

const TELEMOVEL = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const MOTORES = [
  ["chromium", chromium],
  ["webkit", webkit],
];

const hoje = new Date();
const DIA = `${String(hoje.getDate()).padStart(2, "0")}/${String(hoje.getMonth() + 1).padStart(2, "0")}/${hoje.getFullYear()}`;
const MOTORISTA = "Motorista Teste";

const base = (o) => ({
  date: DIA,
  phone: "",
  language: "PT",
  pax: "2",
  driver: MOTORISTA,
  statusMotorista: "AGUARDANDO",
  destination: "Rua Inventada 10, Lisboa",
  ...o,
});

/** As viagens do dia, como o getViagens do GESTOR as manda (com a operadora). */
function viagensGestor({ vooAtrasado = true } = {}) {
  return [
    // Talixo: hora da Talixo 10:35 (a K era 10:00)
    base({ id: "801", rowIndex: "801", client: "Cliente Marta", origin: "Aeroporto de Lisboa", flight: "LH1166", pickupTime: "10:35", pickupOriginal: "10:00", tipoViagem: "CHEGADA", platform: "Talixo", platformCode: "TALIXO", sourceLabel: "TLX", referencia: "TLX-48931", categoria: "MPV", categoriaNome: "MPV", appTalixo: true, arrOriginal: "09:55", etaChegada: "10:05" }),
    // Heycars: voo programado 09:15; atrasado chega às 11:50 → passa para o fim
    base({ id: "802", rowIndex: "802", client: "Cliente Voo Atrasado", origin: "Aeroporto de Lisboa", flight: "TP1234", pickupTime: "09:30", tipoViagem: "CHEGADA", platform: "Heycars", platformCode: "HEY", sourceLabel: "HEY", referencia: "HEY - 7731", categoria: "NORMAL", categoriaNome: "Sedan", appTalixo: false, arrOriginal: "09:15", etaChegada: vooAtrasado ? "11:50" : "09:15", statusVoo: "EN_VOO", atrasoMin: vooAtrasado ? "155" : "0" }),
    base({ id: "803", rowIndex: "803", client: "Cliente Recolha 11h", origin: "Hotel Inventado, Lisboa", pickupTime: "11:00", tipoViagem: "RECOLHA", platform: "HUB", sourceLabel: "HUB", referencia: "W-0042", categoria: "NORMAL", categoriaNome: "Sedan", appTalixo: false }),
    base({ id: "804", rowIndex: "804", client: "Cliente Recolha 10h15", origin: "Hotel Exemplo, Lisboa", pickupTime: "10:15", tipoViagem: "RECOLHA", platform: "World Transfer", sourceLabel: "WT", referencia: "WT - 5520", categoria: "MPV", categoriaNome: "MPV", appTalixo: false }),
  ];
}

/** A mesma lista como o backend a manda ao MOTORISTA: sem operadora nem referência. */
function viagensMotorista(opcoes) {
  return viagensGestor(opcoes).map((v) => {
    const { platform, platformCode, sourceLabel, referencia, ...resto } = v;
    void platform; void platformCode; void referencia;
    return { ...resto, horaFixa: sourceLabel === "TLX" };
  });
}

function crachaFalso(quem) {
  const b = Buffer.from(JSON.stringify({ q: quem, e: Date.now() + 86_400_000, p: "driver" })).toString("base64url");
  return `${b}.assinaturainventada`;
}

async function interceptar(ctx, viagens, pedidos = []) {
  await ctx.route(/script\.google(usercontent)?\.com/, (route) => {
    const u = new URL(route.request().url());
    const a = u.searchParams.get("action");
    pedidos.push(a);
    const corpo = a === "viagens" ? viagens() : a === "motoristas" ? [{ name: MOTORISTA }] : a === "lastChange" ? { lastChange: "1" } : { ok: true };
    return route.fulfill({ status: 200, contentType: "application/json", headers: { "Access-Control-Allow-Origin": "*" }, body: JSON.stringify(corpo) });
  });
}

/** Os clientes pela ordem em que aparecem no ecrã. */
async function ordemNoEcra(page) {
  return page.evaluate(() => {
    const nomes = ["Cliente Marta", "Cliente Voo Atrasado", "Cliente Recolha 11h", "Cliente Recolha 10h15"];
    const els = [...document.querySelectorAll("p")].filter((p) => nomes.includes(p.textContent.trim()));
    return els.map((p) => p.textContent.trim());
  });
}

/** Abre o cartão (toque na parte de cima; o nome do cliente abre a placa, não o cartão). */
async function abrirCartao(cartao) {
  await cartao.evaluate((el) => el.querySelector(":scope > .cursor-pointer").click());
}

/** Para as capturas da página inteira: tira o que está preso ao ecrã (barra de baixo) e solta o cabeçalho. */
async function esconderFixos(page) {
  await page.evaluate(() => {
    for (const el of document.querySelectorAll("body *")) {
      const pos = getComputedStyle(el).position;
      if (pos === "fixed") el.style.display = "none";
      else if (pos === "sticky") el.style.position = "static";
    }
  });
}

/** Captura do cartão inteiro, sem o cabeçalho fixo da página por cima. */
async function capturarCartao(page, cartao, path) {
  await page.waitForTimeout(600); // o cartão acaba de abrir
  const caixa = await cartao.evaluate((el) => {
    const r = el.getBoundingClientRect();
    return { x: r.x + scrollX, y: r.y + scrollY, width: r.width, height: r.height };
  });
  await page.evaluate(() => scrollTo(0, 0));
  await esconderFixos(page);
  await page.screenshot({ path, fullPage: true, clip: { x: Math.max(0, caixa.x - 8), y: Math.max(0, caixa.y - 8), width: caixa.width + 16, height: caixa.height + 16 } });
}

async function abrirPlanoDoDia(page) {
  await page.goto(`${BASE}/admin/trips`);
  await page.locator("nav button, button").filter({ hasText: /^\s*\S*\s*Hoje\s*$/ }).last().click();
  await page.getByText("Cliente Recolha 11h").first().waitFor({ timeout: 30_000 });
}

for (const [nomeMotor, motor] of MOTORES) {
  test(`motorista · Talixo sem barra de passos, com a faixa · ${nomeMotor}`, async () => {
    const browser = await motor.launch();
    try {
      const ctx = await browser.newContext(TELEMOVEL);
      const pedidos = [];
      await interceptar(ctx, () => viagensMotorista(), pedidos);
      await ctx.addInitScript((cracha) => {
        localStorage.setItem("hub_session", JSON.stringify({ name: "Motorista Teste", role: "driver", cracha, expiresAt: Date.now() + 3_600_000 }));
      }, crachaFalso(MOTORISTA));
      const page = await ctx.newPage();
      await page.goto(`${BASE}/driver/trips`);
      await page.getByText("Cliente Marta").first().waitFor({ timeout: 30_000 });

      // ordem pela hora que vale: 10:15, Talixo 10:35, 11:00, voo atrasado 11:50
      assert.deepEqual(await ordemNoEcra(page), ["Cliente Recolha 10h15", "Cliente Marta", "Cliente Recolha 11h", "Cliente Voo Atrasado"]);

      // uma só faixa, só no cartão da Talixo
      const faixas = page.getByTestId("faixa-talixo");
      assert.equal(await faixas.count(), 1);
      const cartaoTalixo = page.locator("[data-talixo='1']");
      assert.equal(await cartaoTalixo.count(), 1);
      assert.ok((await cartaoTalixo.innerText()).includes("Cliente Marta"));
      assert.equal(await cartaoTalixo.evaluate((el) => el.classList.contains("talixo-brilho")), true);
      // só o aviso: sem botão nem links
      assert.equal((await faixas.innerText()).replace(/\s+/g, " ").trim(), "Faça esta viagem na app da Talixo");
      assert.equal(await faixas.locator("a, button").count(), 0, "sem botão nem link");

      // «Talixo» só dentro da faixa
      const textoSemFaixa = await page.evaluate(() => {
        const f = document.querySelector("[data-testid='faixa-talixo']");
        f.style.display = "none";
        const t = document.body.innerText;
        f.style.display = "";
        return t;
      });
      assert.ok(!/talixo|\bTLX\b/i.test(textoSemFaixa), "o nome da operadora só aparece na faixa");
      if (CAPTURAS && nomeMotor === "chromium") await page.screenshot({ path: `${CAPTURAS}/motorista-lista.png` });

      // abrir o cartão da Talixo: sem barra de passos; o No-Show fica
      await abrirCartao(cartaoTalixo);
      await cartaoTalixo.getByText("Cliente No-Show").waitFor({ timeout: 10_000 });
      const textoTalixo = await cartaoTalixo.innerText();
      assert.ok(!/Arraste/.test(textoTalixo), "sem barra de 4 passos");
      if (CAPTURAS && nomeMotor === "chromium") await capturarCartao(page, cartaoTalixo, `${CAPTURAS}/motorista-cartao-talixo.png`);

      // o gesto de concluir (Ctrl + arrastar o cartão aberto) não faz nada no cartão da Talixo…
      async function arrastar(cartao) {
        await cartao.evaluate((el) => el.scrollIntoView({ block: "center" }));
        const caixa = await cartao.boundingBox();
        const y = caixa.y + 20;
        await page.keyboard.down("Control");
        await page.mouse.move(caixa.x + 20, y);
        await page.mouse.down();
        await page.mouse.move(caixa.x + 300, y, { steps: 12 });
        await page.mouse.up();
        await page.keyboard.up("Control");
        await page.waitForTimeout(900);
      }
      await arrastar(cartaoTalixo);
      assert.equal(pedidos.filter((a) => a === "completar" || a === "updateDriverStatus").length, 0, "nenhum passo enviado");

      // …e uma viagem que não é da Talixo continua com a barra e com o gesto (prova de que o teste mede alguma coisa)
      const outro = page.locator("div.rounded-2xl", { has: page.getByText("Cliente Recolha 11h") }).last();
      await abrirCartao(outro);
      await outro.getByText("Arraste ao sair para o cliente").waitFor({ timeout: 10_000 });
      if (nomeMotor === "chromium") {
        await arrastar(outro);
        assert.equal(pedidos.filter((a) => a === "completar").length, 1, "o gesto continua nas outras viagens");
      }
      await ctx.close();

      // animações desligadas: a luz pára (o contorno fica)
      const ctxR = await browser.newContext({ ...TELEMOVEL, reducedMotion: "reduce" });
      await interceptar(ctxR, () => viagensMotorista());
      await ctxR.addInitScript((cracha) => {
        localStorage.setItem("hub_session", JSON.stringify({ name: "Motorista Teste", role: "driver", cracha, expiresAt: Date.now() + 3_600_000 }));
      }, crachaFalso(MOTORISTA));
      const pr = await ctxR.newPage();
      await pr.goto(`${BASE}/driver/trips`);
      await pr.getByTestId("faixa-talixo").waitFor({ timeout: 30_000 });
      const anim = await pr.evaluate(() => ({
        contorno: getComputedStyle(document.querySelector("[data-talixo='1']"), "::before").animationName,
        faixa: getComputedStyle(document.querySelector("[data-testid='faixa-talixo']"), "::before").animationName,
        sombra: getComputedStyle(document.querySelector("[data-talixo='1']")).boxShadow,
      }));
      assert.equal(anim.contorno, "none");
      assert.equal(anim.faixa, "none");
      assert.notEqual(anim.sombra, "none", "o contorno dourado fica");
      await ctxR.close();
    } finally {
      await browser.close();
    }
  });

  test(`Plano do Dia · ordem, «mudou», Talixo com rede de segurança e totais · ${nomeMotor}`, async () => {
    const browser = await motor.launch();
    try {
      const ctx = await browser.newContext(TELEMOVEL);
      let atrasado = true;
      await interceptar(ctx, () => viagensGestor({ vooAtrasado: atrasado }));
      await ctx.addInitScript(() => {
        localStorage.setItem("hub_session", JSON.stringify({ name: "Gestor Teste", role: "admin", expiresAt: Date.now() + 3_600_000 }));
      });
      const page = await ctx.newPage();
      await abrirPlanoDoDia(page);

      assert.deepEqual(await ordemNoEcra(page), ["Cliente Recolha 10h15", "Cliente Marta", "Cliente Recolha 11h", "Cliente Voo Atrasado"]);

      // totais: Sedan 2 (Heycars + recolha 11h), MPV 2 (Talixo + WT); sem Business/Luxo
      assert.equal((await page.getByTestId("total-categoria-Sedan").innerText()).trim(), "🚗 Sedan 2");
      assert.equal((await page.getByTestId("total-categoria-MPV").innerText()).trim(), "🚐 MPV 2");
      assert.equal(await page.getByTestId("total-categoria-Business").count(), 0);

      // «mudou»: o voo atrasado e a Talixo (hora nova da Talixo); as recolhas não
      assert.equal(await page.getByTestId("hora-mudou").count(), 2);

      // Talixo no gestor: brilho, sem a faixa do motorista
      assert.equal(await page.locator("[data-talixo='1']").count(), 1);
      assert.equal(await page.getByTestId("faixa-talixo").count(), 0);
      if (CAPTURAS && nomeMotor === "chromium") {
        await page.screenshot({ path: `${CAPTURAS}/plano-do-dia-topo.png` });
        await esconderFixos(page);
        await page.screenshot({ path: `${CAPTURAS}/plano-do-dia-lista.png`, fullPage: true });
      }

      // rede de segurança: o gestor abre a Talixo e tem a barra, com o aviso
      const cartao = page.locator("[data-talixo='1']");
      await abrirCartao(cartao);
      await cartao.getByTestId("talixo-rede-seguranca").waitFor({ timeout: 10_000 });
      await cartao.getByText("Arraste ao sair para o cliente").waitFor();
      if (CAPTURAS && nomeMotor === "chromium") await capturarCartao(page, cartao, `${CAPTURAS}/plano-do-dia-talixo-aberto.png`);

      // o voo volta à hora: ao actualizar, a viagem volta para o início
      atrasado = false;
      await page.reload();
      await page.locator("nav button, button").filter({ hasText: /^\s*\S*\s*Hoje\s*$/ }).last().click();
      await page.waitForFunction(() => {
        const p = [...document.querySelectorAll("p")].find((x) => ["Cliente Voo Atrasado", "Cliente Recolha 10h15"].includes(x.textContent.trim()));
        return p && p.textContent.trim() === "Cliente Voo Atrasado";
      }, null, { timeout: 30_000 });
      assert.deepEqual(await ordemNoEcra(page), ["Cliente Voo Atrasado", "Cliente Recolha 10h15", "Cliente Marta", "Cliente Recolha 11h"]);
      await ctx.close();
    } finally {
      await browser.close();
    }
  });
}
