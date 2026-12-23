// O portal antigo por conta (23/12): a TEST regista e lista pela HUB-Central; os hotéis verdadeiros nunca lá chegam.
// Antes: npm run build. Correr: node --test tests/portal-conta-test.e2e.mjs · Capturas (opcional): PORTAL_CAPTURAS=pasta
// Todo o script.google.com é respondido dentro do browser: nada chama a HUB-Central nem cria viagens. Dados inventados.
import "./apoio/rede-fechada-browser.mjs";
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { chromium, webkit, devices } from "playwright";
import { WEBAPP_URL as CENTRAL } from "../src/lib/transfers.ts";

const PORTA = 3140 + Number(process.env.PORTA_MAIS || 0);
const BASE = `http://127.0.0.1:${PORTA}`;
const CAPTURAS = process.env.PORTAL_CAPTURAS || "";
const PROPRIA = (c) => `https://script.google.com/macros/s/FALSO-${c}/exec`;
const DIA = new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10);

const CONTAS = {
  TEST: { nome: "Teste Sistema Validado", url: CENTRAL },
  ELH: { nome: "Empire Lisbon Hotel", url: PROPRIA("ELH") },
  EMH: { nome: "Empire Marques Hotel", url: PROPRIA("EMH") },
  GDA: { nome: "Gota d'Água", url: CENTRAL }, // hotel verdadeiro com a Central gravada por engano
  XPT: { nome: "Hotel Sem Ligacao", url: "" },
};
const viagem = (ID, Cliente) => ({ ID, id: ID, nomeCliente: Cliente, Cliente, data: DIA, horaPickup: "10:00", origem: "Aeroporto de Lisboa", destino: "Hotel", numeroPessoas: 2, valorTotal: 25, status: "Solicitado" });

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
after(() => { site?.kill(); });

const ate = async (cond, ms = 15_000) => {
  const fim = Date.now() + ms;
  while (Date.now() < fim) { if (await cond()) return true; await new Promise((r) => setTimeout(r, 150)); }
  return false;
};

async function abrir(ecra, codigo) {
  const conta = CONTAS[codigo];
  const cracha = `cracha-falso-${codigo}`;
  const central = [viagem("99901253 - test", "Ana Inventada"), viagem("LIOZ - 99900007", "Outro Hotel Um"), viagem("99900008 - elh", "Outro Hotel Dois")];
  const doHotel = [viagem("99900041", `Cliente ${codigo}`)];
  const pedidos = [];
  const browser = await ecra.motor.launch();
  const ctx = await browser.newContext(ecra.ctx);
  await ctx.route("https://script.google.com/**", (route) => {
    const req = route.request(), u = new URL(req.url());
    let p = Object.fromEntries(u.searchParams);
    if (req.method() === "POST") p = JSON.parse(req.postData() || "{}");
    const naCentral = (u.origin + u.pathname) === CENTRAL;
    pedidos.push({ ...p, naCentral });
    let r = {};
    if (p.action === "validateLogin") r = { success: true, role: "hotel", name: conta.nome, code: codigo, hotelName: conta.nome, portalCentral: false, hotelCode: codigo, cracha };
    else if (p.action === "getHotelUrl") r = { success: true, url: conta.url };
    else if (p.action === "getAllData") {
      // como o hubHotelFiltrarDados_: sem crachá vai tudo; com o da TEST só as «n - test»; outro hotel, nada
      const d = !naCentral ? doHotel : !p.cracha ? central : p.cracha === "cracha-falso-TEST" ? central.filter((v) => / - test$/.test(v.ID)) : [];
      r = { success: true, data: d };
    } else if (p.action === "addTransfer") {
      const id = naCentral ? "99901254 - test" : "99900042";
      (naCentral ? central : doHotel).push(viagem(id, p.nomeCliente));
      r = { status: "success", message: "ok", transfer: { id, cliente: p.nomeCliente } };
    } else if (p.action === "viagens") r = { viagens: [] };
    return route.fulfill({ status: 200, contentType: "application/json", headers: { "Access-Control-Allow-Origin": "*" }, body: JSON.stringify(r) });
  });
  await ctx.route(/maps\.googleapis\.com|maps\.gstatic\.com/, (r) => r.abort());
  const page = await ctx.newPage();
  page.on("dialog", (d) => d.accept());
  await page.goto(`${BASE}/login`);
  await page.waitForLoadState("networkidle");
  await page.getByPlaceholder("Nome do hotel ou email").fill(conta.nome);
  await page.getByPlaceholder("Senha de acesso").fill("senha-inventada");
  await page.getByPlaceholder("Senha de acesso").press("Enter");
  await page.waitForURL("**/portal");
  await page.getByRole("button", { name: "Registar Transfer" }).waitFor();
  assert.ok(await ate(() => pedidos.some((p) => p.action === "getHotelUrl")));
  const guardadas = () => page.evaluate(() => JSON.parse(localStorage.getItem("partnershipTransferData_v2") || "[]").map((v) => String(v.id)));
  return { browser, page, pedidos, guardadas };
}

async function registar(page, nome) {
  const f = page.locator("form");
  await f.getByPlaceholder("Nome completo").fill(nome);
  await f.locator('input[type="date"]').fill(DIA);
  await f.locator('input[type="time"]').fill("10:00");
  await f.locator('input[type="tel"]').fill("910000000");
  await f.getByRole("button", { name: "Aeroporto", exact: true }).first().click();
  await f.getByRole("button", { name: "Hotel", exact: true }).last().click();
  await f.getByRole("button", { name: "€25", exact: true }).click();
  await f.getByRole("button", { name: "Dinheiro", exact: true }).click();
  await f.getByRole("button", { name: "Motorista", exact: true }).click();
  await f.getByRole("button", { name: "Registar Transfer" }).click();
}

const ECRAS = [
  { nome: "iphone", motor: webkit, ctx: { ...devices["iPhone 13"] } },
  { nome: "computador", motor: chromium, ctx: { viewport: { width: 1280, height: 860 } } },
];

for (const ecra of ECRAS) {
  test(`conta TEST regista e lista pela HUB-Central · ${ecra.nome}`, async () => {
    const { browser, page, pedidos, guardadas } = await abrir(ecra, "TEST");
    try {
      assert.ok(await ate(async () => (await guardadas()).includes("99901253 - test")), "a lista chegou");
      assert.deepEqual(await guardadas(), ["99901253 - test"], "só as da conta TEST");
      await registar(page, "Rui Inventado");
      assert.ok(await ate(async () => (await guardadas()).includes("99901254 - test")), "ficou com o ID da folha");
      const add = pedidos.filter((p) => p.action === "addTransfer");
      assert.equal(add.length, 1);
      assert.ok(add[0].naCentral);
      assert.equal(add[0].cracha, "cracha-falso-TEST");
      assert.equal(add[0].nomeCliente, "Rui Inventado");
      assert.equal(add[0].data, DIA);
      for (const p of pedidos.filter((x) => x.action === "getAllData")) assert.equal(p.cracha, "cracha-falso-TEST", "a lista nunca se pede sem crachá");

      // abrir outra vez: a viagem continua lá, e nada dos outros hotéis
      await page.reload();
      await page.getByRole("button", { name: /^Viagens/ }).click();
      await page.getByText("Rui Inventado").first().waitFor();
      assert.deepEqual((await guardadas()).sort(), ["99901253 - test", "99901254 - test"]);
      assert.equal(await page.getByText(/Outro Hotel/).count(), 0);
      assert.equal(await page.getByText(/URL (do WebApp )?não configurada|Portal em configuração/).count(), 0);
      if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/${ecra.nome}-test.png`, fullPage: true });
    } finally { await browser.close(); }
  });

  for (const c of ["ELH", "EMH"]) {
    test(`${c} regista e lista na ligação dele, nunca na HUB-Central · ${ecra.nome}`, async () => {
      const { browser, page, pedidos, guardadas } = await abrir(ecra, c);
      try {
        assert.ok(await ate(async () => (await guardadas()).includes("99900041")));
        await registar(page, "Rui Inventado");
        assert.ok(await ate(async () => (await guardadas()).includes("99900042")));
        const dados = pedidos.filter((p) => ["getAllData", "addTransfer"].includes(p.action));
        assert.ok(dados.length >= 2 && dados.every((p) => !p.naCentral && !p.cracha), "sem Central e sem levar o crachá");
      } finally { await browser.close(); }
    });
  }

  test(`GDA com a HUB-Central gravada continua bloqueado · ${ecra.nome}`, async () => {
    const { browser, page, pedidos, guardadas } = await abrir(ecra, "GDA");
    try {
      await page.getByText("URL do WebApp não configurada").first().waitFor();
      await registar(page, "Rui Inventado");
      await page.waitForTimeout(1500);
      assert.equal(pedidos.filter((p) => ["getAllData", "addTransfer"].includes(p.action)).length, 0);
      assert.ok((await guardadas()).every((id) => id.startsWith("tmp-")));
    } finally { await browser.close(); }
  });

  test(`hotel sem ligação: «Portal em configuração» · ${ecra.nome}`, async () => {
    const { browser, page, pedidos, guardadas } = await abrir(ecra, "XPT");
    try {
      await page.getByText("Portal em configuração").waitFor();
      assert.deepEqual(await guardadas(), []);
      assert.equal(pedidos.filter((p) => ["getAllData", "addTransfer"].includes(p.action)).length, 0);
    } finally { await browser.close(); }
  });
}
