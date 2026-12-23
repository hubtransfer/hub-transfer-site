// Contraste do texto (14/12): no motorista e no Plano do Dia, com TODOS os cartões abertos, mede cada texto
// (cinzento e colorido, sobre fundo escuro ou claro) e exige pelo menos 7:1 (o nível para ler ao sol, WCAG AAA).
// Ficam de fora, por decisão do Junior: o dourado da marca, os botões coloridos (WhatsApp, Maps, Waze, No-show),
// o cartão da Talixo e o aviso «INICIE NA APP TALIXO». Esses aparecem no relatório como «excluido». Mede também a linha
// dos estados junto do carrinho (rótulos, pontos e linha tracejada).
// Antes: npm run build. Correr: node --test tests/contraste.e2e.mjs
// Relatório (lista de cores e contraste): CONTRASTE_RELATORIO=ficheiro.json · Capturas: CONTRASTE_CAPTURAS=pasta
// Arranca o «next start» na porta 3113; os pedidos ao Apps Script são interceptados. Dados todos inventados.
import "./apoio/rede-fechada-browser.mjs";
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";
import { chromium } from "playwright";

const PORTA = 3113;
const BASE = `http://127.0.0.1:${PORTA}`;
const RELATORIO = process.env.CONTRASTE_RELATORIO || "";
const CAPTURAS = process.env.CONTRASTE_CAPTURAS || "";
const MINIMO = 7;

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
const MOTORISTA = "Motorista Teste";
const base = (o) => ({ date: DIA, phone: "+351910000000", language: "PT", pax: "2", bags: "2", driver: MOTORISTA, statusMotorista: "AGUARDANDO", destination: "Rua Inventada 10, Lisboa", ...o });

/** Um pouco de tudo: voo atrasado (horas riscadas), voo sem dados («Dados em breve»), estados a meio, recolha simples. */
function viagensGestor() {
  return [
    base({ id: "99900901", rowIndex: "99900901", client: "Cliente Voo Atrasado", origin: "Aeroporto de Lisboa", flight: "TP1234", pickupTime: "09:30", tipoViagem: "CHEGADA", platform: "Heycars", platformCode: "HEY", sourceLabel: "HEY", referencia: "HEY - 7731", categoria: "NORMAL", categoriaNome: "Sedan", arrOriginal: "09:15", etaChegada: "11:50", statusVoo: "EN_VOO", atrasoMin: "155", depIata: "OPO", depTime: "10:50" }),
    base({ id: "99900902", rowIndex: "99900902", client: "Cliente Sem Dados", origin: "Aeroporto de Lisboa", flight: "FR8821", bandeira: "❓", pickupTime: "12:40", tipoViagem: "CHEGADA", platform: "HUB", sourceLabel: "HUB", referencia: "W-0099", categoria: "NORMAL", categoriaNome: "Sedan" }),
    base({ id: "99900903", rowIndex: "99900903", client: "Cliente No Local", origin: "Hotel Inventado, Lisboa", pickupTime: "10:15", tipoViagem: "RECOLHA", platform: "World Transfer", sourceLabel: "WT", referencia: "WT - 5520", categoria: "MPV", categoriaNome: "MPV", statusMotorista: "NO_LOCAL", passo: { n: 3 }, esperaEstado: "ESPERA desde 10:25 · incluída até 11:55 · PERG 3 · 11:05 · R1 NÃO 10:46" }),
    base({ id: "99900904", rowIndex: "99900904", client: "Cliente Recolha 14h", origin: "Hotel Exemplo, Lisboa", pickupTime: "14:00", tipoViagem: "RECOLHA", platform: "HUB", sourceLabel: "HUB", referencia: "W-0042", categoria: "NORMAL", categoriaNome: "Sedan" }),
    // mais estados e tipos, para aparecerem as cores todas
    base({ id: "99900905", rowIndex: "99900905", client: "Cliente Aterrou", origin: "Aeroporto de Lisboa", flight: "IB3100", pickupTime: "08:40", tipoViagem: "CHEGADA", platform: "HUB", sourceLabel: "HUB", referencia: "W-0101", categoriaNome: "Business", arrOriginal: "08:30", etaChegada: "08:20", arrTime: "08:20", statusVoo: "ATERRISADO", depIata: "MAD", depTime: "07:10", statusMotorista: "EM_VIAGEM", passo: { n: 4 } }),
    base({ id: "99900906", rowIndex: "99900906", client: "Cliente Aproximacao", origin: "Aeroporto de Lisboa", flight: "BA500", pickupTime: "13:10", tipoViagem: "CHEGADA", platform: "HUB", sourceLabel: "HUB", referencia: "W-0102", categoriaNome: "Luxo", arrOriginal: "13:00", etaChegada: "13:00", statusVoo: "APROXIMACAO", depIata: "LHR", depTime: "10:40", statusMotorista: "A_CAMINHO", passo: { n: 2 } }),
    base({ id: "99900907", rowIndex: "99900907", client: "Cliente Cancelado", origin: "Aeroporto de Lisboa", flight: "AF1024", pickupTime: "15:30", tipoViagem: "CHEGADA", platform: "HUB", sourceLabel: "HUB", referencia: "W-0103", categoriaNome: "Sedan", statusVoo: "CANCELADO" }),
    base({ id: "99900908", rowIndex: "99900908", client: "Cliente Tour", origin: "Hotel Exemplo, Lisboa", destination: "Sintra", pickupTime: "16:00", tipoViagem: "TOUR", platform: "HUB", sourceLabel: "HUB", referencia: "W-0104", categoriaNome: "MPV" }),
    base({ id: "99900909", rowIndex: "99900909", client: "Cliente Transfer", origin: "Hotel Exemplo, Lisboa", destination: "Hotel Outro, Cascais", pickupTime: "17:00", tipoViagem: "TRANSFER", platform: "HUB", sourceLabel: "HUB", referencia: "W-0105", categoriaNome: "Sedan" }),
  ];
}
function viagensMotorista() {
  return viagensGestor().map((v) => {
    const { platform, platformCode, sourceLabel, referencia, ...resto } = v;
    void platform; void platformCode; void referencia;
    return { ...resto, horaFixa: sourceLabel === "TLX" };
  });
}
function crachaFalso(quem) {
  return `${Buffer.from(JSON.stringify({ q: quem, e: Date.now() + 86_400_000, p: "driver" })).toString("base64url")}.assinaturainventada`;
}
async function interceptar(ctx, viagens) {
  await ctx.route(/script\.google(usercontent)?\.com/, (route) => {
    const a = new URL(route.request().url()).searchParams.get("action");
    const corpo = a === "viagens" ? viagens() : a === "motoristas" ? [{ name: MOTORISTA }] : a === "lastChange" ? { lastChange: "1" } : { ok: true };
    return route.fulfill({ status: 200, contentType: "application/json", headers: { "Access-Control-Allow-Origin": "*" }, body: JSON.stringify(corpo) });
  });
}

/** Abre todos os cartões (toque na parte de cima de cada um). */
async function abrirTodos(page) {
  const n = await page.locator(".rounded-2xl.border-l-4").count();
  for (let i = 0; i < n; i++) {
    await page.locator(".rounded-2xl.border-l-4").nth(i).evaluate((el) => el.querySelector(":scope > .cursor-pointer")?.click());
    await page.waitForTimeout(150);
  }
  await page.waitForTimeout(700);
}

/**
 * Mede no browser cada texto visível: cor (com a transparência e a opacidade dos pais) sobre o fundo real
 * (o primeiro fundo pintado dos pais, misturado se for transparente). Só conta o texto sobre fundo escuro.
 * «cinzento» = cor sem tom (diferença entre canais < 30): são esses que têm de passar 7:1.
 */
function medirNaPagina(MINIMO) {
  // qualquer cor do CSS (rgb, oklab, oklch, color-mix…) → [r, g, b, a] pelo canvas
  const cv = document.createElement("canvas"); cv.width = cv.height = 1;
  const cx = cv.getContext("2d", { willReadFrequently: true });
  const rgba = (s) => { cx.clearRect(0, 0, 1, 1); cx.fillStyle = "rgba(0,0,0,0)"; cx.fillStyle = s; cx.fillRect(0, 0, 1, 1); const d = cx.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
  const sobre = (c, f) => [0, 1, 2].map((i) => c[i] * c[3] + f[i] * (1 - c[3]));
  const lum = ([r, g, b]) => [r, g, b].map((x) => { const v = x / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const hex = (c) => "#" + c.slice(0, 3).map((v) => Math.round(v).toString(16).padStart(2, "0")).join("").toUpperCase();
  function fundo(el) {
    const pilha = [];
    for (let e = el; e; e = e.parentElement) { const c = rgba(getComputedStyle(e).backgroundColor); if (c[3] > 0) { pilha.push(c); if (c[3] >= 1) break; } }
    let f = [10, 10, 10];
    for (let i = pilha.length - 1; i >= 0; i--) f = sobre(pilha[i], f);
    return f;
  }
  function opacidade(el) { let o = 1; for (let e = el; e; e = e.parentElement) o *= Number(getComputedStyle(e).opacity); return o; }
  const res = [];
  for (const el of document.querySelectorAll("body *")) {
    const proprio = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    // ícones de traço (lucide, 14/12/2026): medidos como o texto — a cor deles é a do texto (currentColor)
    const icone = el instanceof SVGElement && el.hasAttribute("data-icone");
    if (!proprio && !icone) continue;
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    if (cs.visibility === "hidden" || cs.display === "none" || r.width === 0 || r.height === 0) continue;
    if ((icone ? el.parentElement : el)?.closest("[aria-hidden='true'], .sr-only, script, style, noscript")) continue;
    const c = rgba(cs.color); c[3] *= opacidade(el);
    if (c[3] < 0.02) continue;
    const f = fundo(el);
    const visto = sobre(c, f);
    const cinzento = Math.max(...visto) - Math.min(...visto) < 30;
    const botao = el.closest("a, button");
    const excluido =
      (botao && /whatsapp|google maps|waze|no-show/i.test(botao.textContent)) ? "botão colorido" :
      el.closest("[data-talixo], [data-testid='aviso-talixo'], [data-testid='paragem-talixo']") ? "Talixo" :
      ["#F0D030", "#D4A017"].includes(hex(visto)) ? "dourado da marca" : "";
    const texto = icone ? `ícone ${(el.getAttribute("class").match(/lucide-(?!icon\b)([a-z0-9-]+)/) || [])[1]}`
      : [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join(" ").replace(/\s+/g, " ").trim().slice(0, 40);
    if (icone) res.icones = [...(res.icones || []), { texto, tam: Math.round(r.width), traco: el.getAttribute("stroke-width") }];
    res.push({ cor: cs.color, visto: hex(visto), fundo: hex(f), contraste: Math.round(ratio(visto, f) * 10) / 10, cinzento, excluido, texto, letra: cs.fontSize, peso: cs.fontWeight, riscado: /line-through/.test(cs.textDecorationLine) });
  }
  const emojis = document.body.innerText.match(/\p{Extended_Pictographic}/gu) || [];
  return { medidas: res.map((x) => ({ ...x, falha: !x.excluido && x.contraste < MINIMO })), icones: res.icones || [], emojis };
}

/** Sem emojis no ecrã; os ícones todos com traço 2 e numa das medidas fixas (14 no texto, 18 na barra de baixo e botões de ícone, 32 nos ecrãs vazios). */
function verificarIcones(nome, ...leituras) {
  const icones = leituras.flatMap((l) => l.icones);
  assert.ok(icones.length > 0, `${nome}: há ícones`);
  for (const i of icones) {
    assert.equal(i.traco, "2", `${nome}: ${i.texto} com traço 2`);
    assert.ok([14, 18, 32].includes(i.tam), `${nome}: ${i.texto} com ${i.tam} px`);
  }
  for (const l of leituras) assert.deepEqual(l.emojis, [], `${nome}: emojis no ecrã`);
}

/** A linha dos estados: rótulos por fazer, o actual, os pontos e o tracejado. */
function medirEstados() {
  // qualquer cor do CSS (rgb, oklab, oklch, color-mix…) → [r, g, b, a] pelo canvas
  const cv = document.createElement("canvas"); cv.width = cv.height = 1;
  const cx = cv.getContext("2d", { willReadFrequently: true });
  const rgba0 = (s) => { cx.clearRect(0, 0, 1, 1); cx.fillStyle = "rgba(0,0,0,0)"; cx.fillStyle = s; cx.fillRect(0, 0, 1, 1); const d = cx.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
  const norm = (s) => { const [r, g, b, a] = rgba0(s); return `rgba(${r}, ${g}, ${b}, ${Math.round(a * 100) / 100})`; };
  const corDoGradiente = (bg) => norm((bg.match(/(rgba?|oklab|oklch|color|color-mix)\((?:[^()]|\([^()]*\))*\)/) || ["transparent"])[0]);
  const tiras = [...document.querySelectorAll("[data-testid='linha-estados']")];
  return tiras.map((t) => ({
    pontos: [...t.querySelectorAll("[data-testid='estado-ponto']")].map((p) => ({ borda: norm(getComputedStyle(p).borderTopColor), feito: p.dataset.feito === "1" })),
    rotulos: [...t.querySelectorAll("[data-testid='estado-rotulo']")].map((p) => ({ texto: p.textContent.trim(), cor: norm(getComputedStyle(p).color), peso: getComputedStyle(p).fontWeight, estado: p.dataset.estado })),
    tracejado: corDoGradiente(getComputedStyle(t.querySelector("[data-testid='estado-tracejado']")).backgroundImage),
  }));
}

const relatorio = {};

async function sessao(ctx, papel) {
  await ctx.addInitScript(([papel, cracha, dia]) => {
    localStorage.setItem("hub_session", JSON.stringify(papel === "driver"
      ? { name: "Motorista Teste", role: "driver", cracha, expiresAt: Date.now() + 3_600_000 }
      : { name: "Gestor Teste", role: "admin", expiresAt: Date.now() + 3_600_000 }));
    void dia;
  }, [papel, crachaFalso(MOTORISTA), DIA]);
}

function verificar(nome, medidas) {
  const falhas = medidas.filter((m) => m.falha);
  relatorio[nome] = medidas;
  const lista = falhas.map((f) => `${f.visto} sobre ${f.fundo} = ${f.contraste}:1 «${f.texto}»`).join("\n");
  assert.equal(falhas.length, 0, `${nome}: ${falhas.length} textos abaixo de ${MINIMO}:1\n${lista}`);
}

test("motorista · todos os textos ≥ 7:1 (cartões abertos)", async () => {
  const browser = await chromium.launch();
  try {
    const ctx = await browser.newContext(TELEMOVEL);
    await interceptar(ctx, viagensMotorista);
    await sessao(ctx, "driver");
    const page = await ctx.newPage();
    await page.goto(`${BASE}/driver/trips`);
    await page.getByText("Cliente Recolha 14h").first().waitFor({ timeout: 30_000 });
    await page.waitForTimeout(500);
    const fechado = await page.evaluate(medirNaPagina, MINIMO);
    await abrirTodos(page);
    if (CAPTURAS) await capturar(page, "Cliente No Local", `${CAPTURAS}/motorista-cartao-aberto.png`);
    const aberto = await page.evaluate(medirNaPagina, MINIMO);
    relatorio["motorista-estados"] = await page.evaluate(medirEstados);
    verificar("motorista", [...fechado.medidas, ...aberto.medidas]);
    verificarIcones("motorista", fechado, aberto);
    verificarEstados(relatorio["motorista-estados"]);
  } finally {
    await browser.close();
  }
});

test("Plano do Dia · todos os textos ≥ 7:1 (cartões abertos)", async () => {
  const browser = await chromium.launch();
  try {
    const ctx = await browser.newContext(TELEMOVEL);
    await interceptar(ctx, viagensGestor);
    await sessao(ctx, "admin");
    const page = await ctx.newPage();
    await page.goto(`${BASE}/admin/trips`);
    await page.locator("nav button, button").filter({ hasText: /^\s*\S*\s*Hoje\s*$/ }).last().click();
    await page.getByText("Cliente Recolha 14h").first().waitFor({ timeout: 30_000 });
    await page.waitForTimeout(500);
    const fechado = await page.evaluate(medirNaPagina, MINIMO);
    await abrirTodos(page);
    if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/plano-do-dia-barra-de-baixo.png`, clip: { x: 0, y: 844 - 72, width: 390, height: 72 } });
    if (CAPTURAS) await capturar(page, "Cliente No Local", `${CAPTURAS}/plano-do-dia-cartao-aberto.png`);
    const aberto = await page.evaluate(medirNaPagina, MINIMO);
    relatorio["plano-estados"] = await page.evaluate(medirEstados);
    verificar("plano-do-dia", [...fechado.medidas, ...aberto.medidas]);
    verificarIcones("plano-do-dia", fechado, aberto);
    verificarEstados(relatorio["plano-estados"]);
  } finally {
    await browser.close();
    if (RELATORIO) writeFileSync(RELATORIO, JSON.stringify(relatorio, null, 1));
  }
});

/** Linha dos estados: por fazer em cinzento claro (≥ 7:1), o actual dourado e mais grosso, pontos e tracejado visíveis. */
function verificarEstados(tiras) {
  assert.ok(tiras.length > 0, "há linhas de estados");
  const lumC = (s) => { const m = s.match(/[\d.]+/g).map(Number); return m.slice(0, 3).map((x) => { const v = x / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0); };
  const alfa = (s) => Number(s.match(/[\d.]+/g)[3] ?? 1);
  const PRETO = lumC("rgb(10,10,10)");
  const r = (l) => (l + 0.05) / (PRETO + 0.05);
  for (const t of tiras) {
    for (const p of t.rotulos.filter((x) => x.estado === "por-fazer")) assert.ok(r(lumC(p.cor)) >= MINIMO, `«${p.texto}» por fazer: ${p.cor}`);
    const atual = t.rotulos.find((x) => x.estado === "atual");
    if (atual) {
      assert.equal(atual.cor, "rgba(240, 208, 48, 1)", "o estado atual é dourado");
      assert.ok(Number(atual.peso) >= 700, "e mais grosso");
      for (const p of t.rotulos.filter((x) => x.estado === "por-fazer")) assert.ok(Number(p.peso) < Number(atual.peso));
    }
    for (const p of t.pontos.filter((x) => !x.feito)) assert.ok(r(lumC(p.borda)) >= 4.5 && alfa(p.borda) >= 0.9, `pontos por fazer visíveis (${p.borda})`);
    assert.ok(alfa(t.tracejado) >= 0.9 && r(lumC(t.tracejado)) >= 4.5, `tracejado visível (${t.tracejado})`);
  }
}

async function capturar(page, cliente, path) {
  const cartao = page.locator(".rounded-2xl.border-l-4").filter({ hasText: cliente }).first();
  const caixa = await cartao.evaluate((el) => { const r = el.getBoundingClientRect(); return { x: r.x + scrollX, y: r.y + scrollY, width: r.width, height: r.height }; });
  await page.evaluate(() => {
    scrollTo(0, 0);
    for (const el of document.querySelectorAll("body *")) {
      const pos = getComputedStyle(el).position;
      if (pos === "fixed") el.style.display = "none"; else if (pos === "sticky") el.style.position = "static";
    }
  });
  await page.screenshot({ path, fullPage: true, clip: { x: Math.max(0, caixa.x - 8), y: Math.max(0, caixa.y - 8), width: caixa.width + 16, height: caixa.height + 16 } });
}
