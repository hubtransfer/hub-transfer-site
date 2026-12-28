// A escala no painel (28/12): ON/OFF e «Automático», com uma HUB-Central de mentira. Rede fechada, pessoas inventadas. Antes: npm run build.
// Correr: TELEMOVEL=iphone|computador|android PORTA=3180 node --test tests/escala.e2e.mjs · Capturas (opcional): ESCALA_CAPTURAS=pasta
import "./apoio/rede-fechada-browser.mjs";
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { spawn } from "node:child_process";
import { chromium, webkit, devices } from "playwright";

const QUAL = process.env.TELEMOVEL || "computador", PORTA = Number(process.env.PORTA || 3180), BASE = `http://127.0.0.1:${PORTA}`, CAPTURAS = process.env.ESCALA_CAPTURAS || "";
if (CAPTURAS) mkdirSync(CAPTURAS, { recursive: true });
const { defaultBrowserType, ...IPHONE } = devices["iPhone 13"];
const ECRA = QUAL === "iphone" ? IPHONE : QUAL === "android" ? { viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { viewport: { width: 1366, height: 860 } };
let site, browser;
before(async () => {
  site = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(PORTA), "-H", "127.0.0.1", "--keepAliveTimeout", "70000"], { stdio: "ignore" });
  const fim = Date.now() + 60_000;
  while (true) { try { if ((await fetch(`${BASE}/login`)).status < 500) break; } catch { /* a arrancar */ } if (Date.now() > fim) throw new Error("o site não arrancou"); await new Promise((r) => setTimeout(r, 300)); }
  browser = await (QUAL === "iphone" ? webkit : chromium).launch();
});
after(async () => { await browser?.close(); site?.kill(); });

const dia = (n) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Lisbon", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(Date.now() + n * 86_400_000)).split("-").reverse().join("/");
const HOJE = dia(0), AMANHA = dia(1), GESTOR = "Gestora Inventada", TEL = "351900000001";
const ANA = "Ana Inventada", RUI = "Rui Exemplo", CARLOS = "Carlos Faz de Conta", LONGO = "Maximiliano Vasconcelos Inventado";
const cracha = (q, p) => `${Buffer.from(JSON.stringify({ q, e: Date.now() + 86_400_000, p })).toString("base64url")}.inventada`;
const sessao = (nome, papel) => JSON.stringify({ name: nome, role: papel, cracha: cracha(nome, papel), expiresAt: Date.now() + 3_600_000 });
const SEIS = [["v1", "09:00", "🇪🇸 MAD → 🇵🇹 LIS", "38.7318,-9.1516", "Sedan"], ["v2", "15:20", "🇫🇷 ORY → 🇵🇹 LIS", "38.7105,-9.1421", "Sedan"], ["v3", "15:40", "🇩🇪 MUC → 🇵🇹 LIS", "38.7249,-9.1511", "Sedan"],
  ["v4", "16:40", "🇪🇸 BCN → 🇵🇹 LIS", "38.7405,-9.1484", "MPV"], ["v5", "16:55", "🇬🇧 LHR → 🇵🇹 LIS", "38.7276,-9.1428", "MPV"], ["v6", "21:55", "🇺🇸 EWR → 🇵🇹 LIS", "38.7304,-9.1476", "Sedan"]];
const viagem = ([id, pickupTime, bandeira, coordsDestino, categoriaNome], x = {}) => ({
  id, rowIndex: `999${id.slice(1)}`, date: AMANHA, client: `Cliente ${id}`, phone: "+351900000099", origin: "Aeroporto de Lisboa", destination: "Hotel Inventado, Rua Falsa 10, Lisboa", tipoViagem: "CHEGADA",
  pickupTime, bandeira, coordsOrigem: "38.7742,-9.1342", coordsDestino, categoriaNome, language: "PT", pax: "2", bags: "2", driver: "", flight: "XX123", platform: "HUB", sourceLabel: "HUB", status: "SOLICITADO", statusMotorista: "AGUARDANDO", concluida: false, ...x });

function central(x = {}) {
  const s = { ligado: false, folha: SEIS.map((v) => viagem(v)), pedidos: [], offFalha: "", trocaFalha: new Set(), trocaPerde: new Set(), demora: 0, telsCertos: [TEL], gestorNaLista: true, tel: TEL, ...x };
  s.dono = (id) => s.folha.find((v) => v.id === id).driver;
  s.trocas = () => s.pedidos.filter((p) => p.a === "trocarMotorista");
  s.definicoes = () => s.pedidos.filter((p) => p.a === "escalaDefinir");
  s.ligar = (ctx) => ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, async (route) => {
    const q = route.request(), u = new URL(q.url());
    if (!/script\.google(usercontent)?\.com$/.test(u.hostname)) return route.abort();
    const da = (o) => route.fulfill({ status: 200, contentType: "application/json", headers: { "Access-Control-Allow-Origin": "*" }, body: JSON.stringify(o) }).catch(() => {});
    if (q.method() === "POST") return da({ ok: true });
    const p = Object.fromEntries(u.searchParams), a = p.action;
    s.pedidos.push({ a, ...p });
    if (a === "viagens" || a === "viagensMotorista") { const d = p.data || HOJE; return da(s.folha.filter((v) => v.date === d && (!p.motorista || v.driver === p.motorista))); }
    if (a === "motoristas") return da([...(s.gestorNaLista ? [{ name: GESTOR, phone: `+${s.tel}` }] : []), ...[ANA, RUI, CARLOS, LONGO].map((name, i) => ({ name, phone: `35190000001${i}` }))]);
    if (a === "escalaEstado") return da({ ok: true, ligado: s.ligado, visivelAte: s.ligado ? "" : HOJE, escondidas: 0, motoristasComRegraPropria: [] });
    if (a === "escalaDefinir") {
      if (!p.cracha || !s.telsCertos.includes(p.admin)) return da({ ok: false, motivo: "sem permissão" });
      if (s.offFalha) return da({ ok: false, motivo: s.offFalha });
      await new Promise((ok) => setTimeout(ok, 250)); s.ligado = p.ligado === "true";
      return da({ ok: true, ligado: s.ligado, visivelAte: s.ligado ? "" : HOJE, jaEstava: false });
    }
    if (a === "trocarMotorista") {
      if (s.demora) await new Promise((ok) => setTimeout(ok, s.demora));
      const v = s.folha.find((y) => y.id === p.id && y.rowIndex === p.rowIndex);
      if (s.trocaFalha.has(p.id) || !v) return da({ success: false, message: "A folha está ocupada" });
      v.driver = p.motorista;
      if (s.prende && s.trocas().length === s.prende) await new Promise((ok) => { s.larga = ok; });   // gravou, mas a resposta não chega
      return s.trocaPerde.has(p.id) ? route.abort().catch(() => {}) : da({ success: true, motorista: p.motorista });
    }
    return da(a === "lastChange" ? { lastChange: String(s.pedidos.length) } : { ok: true, success: true });
  });
  return s;
}
async function contexto(s, nome = GESTOR, papel = "admin") {
  const ctx = await browser.newContext({ timezoneId: "Europe/Lisbon", locale: "pt-PT", ...ECRA });
  await s.ligar(ctx);
  await ctx.addInitScript((x) => { if (!localStorage.getItem("hub_session")) localStorage.setItem("hub_session", x); }, sessao(nome, papel));
  return ctx;
}
const T = (p, id) => p.getByTestId(id);
async function abrir(s, quando = "Amanhã", ctx = null) {
  ctx ??= await contexto(s);
  const p = await ctx.newPage();
  await p.goto(`${BASE}/admin/trips`);
  await p.locator("nav button, aside button, button").filter({ hasText: QUAL === "computador" ? /Dia Completo/ : /^\s*Hoje\s*$/ }).last().click();
  if (quando !== "Hoje") await p.getByRole("button", { name: quando }).first().click();
  await p.locator("div.rounded-2xl.border-l-4").first().waitFor();
  await p.waitForFunction(() => !/A ler/.test(document.querySelector("[data-testid=escala-estado]")?.textContent || "A ler"));
  return { ctx, p, s };
}
const linha = (p, nome) => p.locator(`[data-testid=escala-linha][data-nome="${nome}"]`);
const visto = (p, nome) => linha(p, nome).locator("input[type=checkbox]").check();
async function escolher(p, x = [[ANA, true], [RUI], [CARLOS, true]]) {
  await T(p, "escala-automatico").click(); await T(p, "escala-janela").waitFor();
  for (const [nome, mpv] of x) { await visto(p, nome); if (mpv && (await linha(p, nome).getByTestId("escala-mpv").getAttribute("aria-pressed")) === "false") await linha(p, nome).getByTestId("escala-mpv").click(); }
}
const distribuir = async (p) => { await T(p, "escala-distribuir").click(); await T(p, "escala-fim").waitFor({ timeout: 30_000 }); };
const CERTO = { v1: RUI, v2: CARLOS, v3: RUI, v4: ANA, v5: CARLOS, v6: ANA };
const daFolha = (s) => Object.fromEntries(s.folha.map((v) => [v.id, v.driver]));
const texto = async (p, id) => (await T(p, id).innerText()).replace(/\s+/g, " ").trim();
const foto = async (p, nome) => { if (CAPTURAS) { await T(p, "escala-barra").evaluate((e) => e.scrollIntoView({ block: "center" })); await p.mouse.move(2, 2); await p.waitForTimeout(400); await p.screenshot({ path: `${CAPTURAS}/${QUAL}-${nome}.png` }); } };
const cabe = async (p, onde) => assert.deepEqual(await p.evaluate((largura) => {
  const fora = [...document.querySelectorAll("[data-testid^=escala-], [data-testid^=escala-] *")].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.left < -1 || r.right > largura + 1); }).map((e) => e.outerHTML.slice(0, 90));
  return document.documentElement.scrollWidth > largura + 1 || innerWidth > largura ? ["a página", ...fora] : fora;
}, ECRA.viewport.width), [], `nada sai do ecrã: ${onde}`);

test(`${QUAL}: a escala no painel`, { timeout: 420_000 }, async (t) => {
  const caso = (nome, fn) => t.test(nome, { timeout: 60_000 }, fn);

  await caso("ON/OFF: só muda com a resposta; o telemóvel vem da lista pelo nome da sessão", async () => {
    const { ctx, p, s } = await abrir(central());
    assert.equal(await texto(p, "escala-estado"), "Escala OFF · os motoristas só veem hoje"); await cabe(p, "a barra"); await foto(p, "1-off");
    await T(p, "escala-interruptor").click();
    assert.equal(await T(p, "escala-interruptor").getAttribute("aria-checked"), "false", "antes da resposta fica como estava");
    await p.getByText("os motoristas veem tudo").waitFor();
    assert.deepEqual([s.definicoes()[0].admin, s.definicoes()[0].ligado, !!s.definicoes()[0].cracha], [TEL, "true", true]);
    s.offFalha = "folha ocupada"; await T(p, "escala-interruptor").click(); await T(p, "escala-erro").waitFor();
    assert.match(await texto(p, "escala-erro"), /não mudou para OFF.*folha ocupada/); assert.equal(await T(p, "escala-interruptor").getAttribute("aria-checked"), "true");
    s.ligado = false; await p.evaluate(() => document.dispatchEvent(new Event("visibilitychange"))); await p.getByText("os motoristas só veem hoje").waitFor();
    await ctx.close();
  });

  await caso("sem permissão: pede o telemóvel uma vez e guarda-o neste aparelho", async () => {
    const s = central({ tel: "351900000077" }), { ctx, p } = await abrir(s);
    await T(p, "escala-interruptor").click(); await T(p, "escala-telemovel").waitFor(); await cabe(p, "o telemóvel"); await foto(p, "2-telemovel");
    await T(p, "escala-telemovel").locator("input").fill("+351 900 000 001"); await p.getByRole("button", { name: "Guardar e continuar" }).click();
    await p.getByText("os motoristas veem tudo").waitFor();
    await T(p, "escala-interruptor").click(); await p.getByText("os motoristas só veem hoje").waitFor();
    assert.deepEqual(s.definicoes().map((d) => d.admin), ["351900000077", TEL, TEL]);
    await ctx.close();
    const s2 = central({ gestorNaLista: false }), b = await abrir(s2);
    await T(b.p, "escala-interruptor").click(); await T(b.p, "escala-telemovel").waitFor(); assert.equal(s2.definicoes().length, 0, "sem número não se pede nada");
    await b.p.keyboard.press("Escape"); await T(b.p, "escala-erro").waitFor(); assert.equal(s2.ligado, false); await b.ctx.close();
  });

  await caso("em ON, para amanhã: OFF primeiro, depois as seis, uma de cada vez, com os nomes nos cartões", async () => {
    const { ctx, p, s } = await abrir(central({ ligado: true, demora: 200 }));
    assert.equal(await texto(p, "escala-automatico"), "Automático · 6 sem motorista");
    await T(p, "escala-automatico").click();
    assert.equal(await p.locator("#escala-titulo").innerText(), `Quem trabalha amanhã, ${AMANHA.slice(0, 5)}`);
    assert.equal(await p.locator("[data-testid=escala-linha] input:checked").count(), 0, "nasce tudo sem visto"); assert.ok(await T(p, "escala-distribuir").isDisabled());
    await p.keyboard.press("Escape"); await T(p, "escala-janela").waitFor({ state: "detached" });
    await escolher(p); await visto(p, LONGO); await cabe(p, "a janela"); await foto(p, "3-quem-trabalha"); await linha(p, LONGO).locator("input[type=checkbox]").uncheck();
    assert.equal(await texto(p, "escala-distribuir"), "Distribuir as 6");
    await T(p, "escala-distribuir").evaluate((b) => { b.click(); b.click(); });   // dois toques
    await p.getByText(/[1-5] de 6/).waitFor(); await cabe(p, "o progresso"); await foto(p, "4-progresso"); assert.ok(await T(p, "escala-interruptor").isDisabled(), "não se liga a escala a meio");
    await T(p, "escala-fim").waitFor({ timeout: 30_000 });
    assert.deepEqual(daFolha(s), CERTO); assert.equal(s.trocas().length, 6, "dois toques correm uma vez"); assert.equal(s.ligado, false);
    assert.ok(s.pedidos.findIndex((x) => x.a === "escalaDefinir") < s.pedidos.findIndex((x) => x.a === "trocarMotorista"), "o OFF vai antes");
    assert.ok(s.trocas().every((x) => x.id && x.rowIndex && x.cracha));
    assert.match(await texto(p, "escala-resumo"), new RegExp(`${ANA} 2, das \\d\\d:\\d\\d às \\d\\d:\\d\\d · ${RUI} 2, .* · ${CARLOS} 2, `)); await cabe(p, "o resumo"); await foto(p, "5-resumo");
    await T(p, "escala-fechar").click();
    assert.ok(await T(p, "escala-automatico").isDisabled(), "com tudo dado fica apagado"); assert.equal(await texto(p, "escala-automatico"), "Automático"); await foto(p, "6-tudo-dado");
    for (const nome of [ANA, RUI, CARLOS]) assert.ok(await p.locator("div.rounded-2xl.border-l-4").filter({ hasText: nome }).count() || await p.locator("option:checked", { hasText: nome }).count(), `${nome} nos cartões`);
    await ctx.close();
  });

  await caso("o OFF falha: não grava nada e diz porquê", async () => {
    const { ctx, p, s } = await abrir(central({ ligado: true, offFalha: "folha ocupada" })); await escolher(p);
    await T(p, "escala-distribuir").click(); await T(p, "escala-recusa").waitFor();
    assert.match(await texto(p, "escala-recusa"), /Não distribuí nada.*OFF.*folha ocupada/); assert.equal(s.trocas().length, 0); assert.equal(s.ligado, true); await ctx.close();
  });

  await caso("uma dada à mão não muda e conta; passeio e business ficam por dar, com a hora e o porquê", async () => {
    const s = central(); s.folha[0].driver = ANA;
    s.folha.push(viagem(["v7", "10:00", "", "38.7,-9.4", "Sedan"], { tipoViagem: "TRANSFER", pontoAPonto: "PASSEIO" }), viagem(["v8", "11:00", "", "38.73,-9.14", "Business"]), viagem(["v9", "12:00", "", "38.73,-9.14", "Sedan"], { status: "Cancelado" }));
    const { ctx, p } = await abrir(s); assert.equal(await texto(p, "escala-automatico"), "Automático · 7 sem motorista");
    await escolher(p); assert.match(await linha(p, ANA).innerText(), /já tem 1/); await distribuir(p);
    assert.equal(s.dono("v1"), ANA); assert.ok(!s.trocas().some((x) => ["v1", "v7", "v8", "v9"].includes(x.id)));
    const l = await texto(p, "escala-sobram"); assert.match(l, /10:00 · Cliente v7 · é um passeio/); assert.match(l, /11:00 · Cliente v8 · é Business/); await cabe(p, "as que sobram"); await foto(p, "7-sobram");
    await ctx.close();
  });

  await caso("uma gravação falha a meio: as outras seguem, essa volta a «sem motorista» e tenta-se outra vez", async () => {
    const s = central({ trocaFalha: new Set(["v3"]), trocaPerde: new Set(["v5"]) }), { ctx, p } = await abrir(s); await escolher(p); await distribuir(p);
    assert.deepEqual(daFolha(s), { ...CERTO, v3: "" });
    const l = await texto(p, "escala-falharam"); assert.match(l, /15:40 · Cliente v3 · A folha está ocupada/); assert.doesNotMatch(l, /v5/, "a resposta perdeu-se mas a folha tem-na"); await cabe(p, "as que falharam"); await foto(p, "8-falhou");
    await p.waitForFunction(() => /1 sem motorista/.test(document.querySelector("[data-testid=escala-automatico]").textContent));
    s.trocaFalha.clear(); await T(p, "escala-repetir").click(); await T(p, "escala-falharam").waitFor({ state: "detached" }); await T(p, "escala-fim").waitFor();
    assert.deepEqual(daFolha(s), CERTO); assert.match(await texto(p, "escala-resumo"), new RegExp(`${RUI} 2`)); await ctx.close();
  });

  await caso("fechar a página a meio: ao voltar, dá só as que faltam", async () => {
    const s = central({ prende: 3 }), { ctx, p } = await abrir(s); await escolher(p); await T(p, "escala-distribuir").click();
    await p.getByText(/2 de 6/).waitFor(); await p.waitForTimeout(500); await p.goto(`${BASE}/images/logo.png`); s.larga(); s.prende = 0;   // sai com a terceira a caminho
    const antes = daFolha(s), n = s.trocas().length, dadas = Object.values(antes).filter(Boolean).length; assert.equal(dadas, 3);
    const b = await abrir(s, "Amanhã", ctx); await b.p.waitForFunction((k) => document.querySelector("[data-testid=escala-automatico]").textContent.includes(`${k} sem motorista`), 6 - dadas);
    await T(b.p, "escala-automatico").click(); assert.equal(await b.p.locator("[data-testid=escala-linha] > label input:checked").count(), 3, "os vistos deste dia ficaram"); assert.match(await T(b.p, "escala-janela").innerText(), /também as 3 que o Automático deu/, "a que ia a caminho também ficou anotada");
    await distribuir(b.p); assert.equal(s.trocas().length, n + 6 - dadas); for (const [id, nome] of Object.entries(antes)) if (nome) assert.equal(s.dono(id), nome);
    await ctx.close();
  });

  await caso("refazer: só as do Automático que ninguém mudou, e só com a escala OFF", async () => {
    const s = central(), { ctx, p } = await abrir(s); await escolher(p); await distribuir(p); await T(p, "escala-fechar").click();
    const c = p.locator("div.rounded-2xl.border-l-4", { has: p.getByText("Cliente v1", { exact: true }) }), sel = c.locator("select").filter({ hasText: "Atribuir motorista" });
    if (!(await sel.count())) await c.evaluate((el) => el.querySelector(":scope > .cursor-pointer").click());
    await sel.selectOption(CARLOS); await p.waitForTimeout(300); assert.equal(s.dono("v1"), CARLOS);
    s.folha.push(viagem(["v7", "23:30", "", "38.73,-9.14", "Sedan"])); await p.getByRole("button", { name: "Sincronizar" }).click(); await p.getByText("1 sem motorista").waitFor();
    await T(p, "escala-automatico").click(); assert.match(await T(p, "escala-janela").innerText(), /Voltar a distribuir também as 5 que o Automático deu/); await T(p, "escala-refazer").check(); await cabe(p, "refazer"); await foto(p, "9-refazer");
    assert.equal(await texto(p, "escala-distribuir"), "Distribuir as 6");
    await linha(p, ANA).locator("input[type=checkbox]").uncheck(); await distribuir(p);
    assert.equal(s.dono("v1"), CARLOS, "a mudada à mão fica"); assert.ok(s.dono("v7")); assert.ok(!["v2", "v3", "v5", "v7"].some((id) => s.dono(id) === ANA));
    for (const l of await T(p, "escala-sobram").locator("li").allInnerTexts().catch(() => [])) assert.match(l, /Continua com/);
    await T(p, "escala-fechar").click(); s.folha.push(viagem(["v8", "23:50", "", "38.73,-9.14", "Sedan"])); s.ligado = true;
    await p.evaluate(() => document.dispatchEvent(new Event("visibilitychange"))); await p.getByText("os motoristas veem tudo").waitFor(); await p.getByRole("button", { name: "Sincronizar" }).click(); await p.getByText("1 sem motorista").waitFor();
    await T(p, "escala-automatico").click(); assert.equal(await T(p, "escala-refazer").count(), 0, "em ON não aparece"); await ctx.close();
  });

  await caso("escolher à mão enquanto o Automático grava: manda a escolha à mão", async () => {
    const s = central({ demora: 700 }), { ctx, p } = await abrir(s);
    const c = p.locator("div.rounded-2xl.border-l-4", { has: p.getByText("Cliente v6", { exact: true }) }), sel = c.locator("select").filter({ hasText: "Atribuir motorista" });
    if (!(await sel.count())) await c.evaluate((el) => el.querySelector(":scope > .cursor-pointer").click());
    await escolher(p); await T(p, "escala-distribuir").click(); await p.getByText(/1 de 6/).waitFor(); await sel.selectOption(LONGO); await T(p, "escala-fim").waitFor({ timeout: 30_000 });
    assert.deepEqual(daFolha(s), { ...CERTO, v6: LONGO }); await ctx.close();
  });

  await caso("hoje: avisa, não mexe no ON/OFF e só dá as que ainda não começaram", async () => {
    const h = (min) => new Intl.DateTimeFormat("pt-PT", { timeZone: "Europe/Lisbon", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(Date.now() + min * 60_000)), agora = h(0);
    if (agora < "00:30" || agora > "23:00") return;   // perto da meia-noite não há «antes» nem «depois» no mesmo dia
    const s = central({ ligado: true }); s.folha = [viagem(["v1", h(-25), "", "38.73,-9.14", "Sedan"], { date: HOJE }), viagem(["v2", h(50), "", "38.73,-9.14", "Sedan"], { date: HOJE })];
    const { ctx, p } = await abrir(s, "Hoje"); assert.equal(await texto(p, "escala-automatico"), "Automático · 1 sem motorista");
    await escolher(p, [[RUI]]); assert.equal(await texto(p, "escala-aviso-hoje"), "Hoje os motoristas veem logo."); await distribuir(p);
    assert.deepEqual([s.dono("v1"), s.dono("v2"), s.ligado, s.definicoes().length], ["", RUI, true, 0]); await ctx.close();
  });

  await caso("o motorista e a assistente não veem nada disto", async () => {
    for (const [papel, onde] of [["driver", "/driver"], ["driver", "/admin/trips"], ["admin", "/assistente"]]) {
      const s = central(), ctx = await contexto(s, papel === "driver" ? ANA : GESTOR, papel), p = await ctx.newPage();
      await p.goto(BASE + onde); await p.waitForTimeout(2000);
      assert.equal(await p.locator("[data-testid^=escala-]").count(), 0, onde); assert.ok(!s.pedidos.some((x) => /^escala/.test(x.a)), `${onde} não pergunta pela escala`); await ctx.close();
    }
  });
});
