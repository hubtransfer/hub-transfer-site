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
const iso = (d) => d.split("/").reverse().join("-");
const HOJE = dia(0), AMANHA = dia(1), GESTOR = "Gestora Inventada", TEL = "351900000001";
const ANA = "Ana Inventada", RUI = "Rui Exemplo", CARLOS = "Carlos Faz de Conta", LONGO = "Maximiliano Bartolomeu de Vasconcelos e Albuquerque", PARADO = "Zulmira Parada";
const LISTA = [ANA, RUI, CARLOS, LONGO, PARADO];
const chave = (n) => n.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const cracha = (q, p) => `${Buffer.from(JSON.stringify({ q, e: Date.now() + 86_400_000, p })).toString("base64url")}.inventada`;
const sessao = (nome, papel) => JSON.stringify({ name: nome, role: papel, cracha: cracha(nome, papel), expiresAt: Date.now() + 3_600_000 });
const SEIS = [["v1", "09:00", "🇪🇸 MAD → 🇵🇹 LIS", "38.7318,-9.1516", "Sedan"], ["v2", "15:20", "🇫🇷 ORY → 🇵🇹 LIS", "38.7105,-9.1421", "Sedan"], ["v3", "15:40", "🇩🇪 MUC → 🇵🇹 LIS", "38.7249,-9.1511", "Sedan"],
  ["v4", "16:40", "🇪🇸 BCN → 🇵🇹 LIS", "38.7405,-9.1484", "MPV"], ["v5", "16:55", "🇬🇧 LHR → 🇵🇹 LIS", "38.7276,-9.1428", "MPV"], ["v6", "21:55", "🇺🇸 EWR → 🇵🇹 LIS", "38.7304,-9.1476", "Sedan"]];
const viagem = ([id, pickupTime, bandeira, coordsDestino, categoriaNome], x = {}) => ({
  id, rowIndex: `999${id.slice(1)}`, date: AMANHA, client: `Cliente ${id}`, phone: "+351900000099", origin: "Aeroporto de Lisboa", destination: "Hotel Inventado, Rua Falsa 10, Lisboa", tipoViagem: "CHEGADA",
  pickupTime, bandeira, coordsOrigem: "38.7742,-9.1342", coordsDestino, categoriaNome, language: "PT", pax: "2", bags: "2", driver: "", flight: "XX123", platform: "HUB", sourceLabel: "HUB", status: "SOLICITADO", statusMotorista: "AGUARDANDO", concluida: false, ...x });

function central(x = {}) {
  const s = { ligado: false, folha: SEIS.map((v) => viagem(v)), pedidos: [], offFalha: "", trocaFalha: new Set(), trocaPerde: new Set(), demora: 0, telsCertos: [TEL], gestorNaLista: true, tel: TEL, semanaLida: true, diaFalha: "", novo: false, dias: {}, lento: {}, lote: "", lotes: [], ...x };
  s.on = (d) => (s.novo ? d === iso(HOJE) || !!s.dias[d] : s.ligado); s.leituras = () => s.pedidos.filter((p) => p.a === "escalaEstado").map((p) => p.dia);
  s.dono = (id) => s.folha.find((v) => v.id === id).driver;
  s.trocas = () => s.pedidos.filter((p) => p.a === "trocarMotorista");
  s.definicoes = () => s.pedidos.filter((p) => p.a === "escalaDefinir");
  s.ligar = (ctx) => ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, async (route) => {
    const q = route.request(), u = new URL(q.url());
    if (!/script\.google(usercontent)?\.com$/.test(u.hostname)) return route.abort();
    const da = (o) => route.fulfill({ status: 200, contentType: "application/json", headers: { "Access-Control-Allow-Origin": "*" }, body: JSON.stringify(o) }).catch(() => {});
    if (q.method() === "POST") {
      const c = JSON.parse(q.postData() || "{}"); if (c.action !== "escalaGravar") return da({ ok: true });
      s.lotes.push(c); if (s.demora) await new Promise((ok) => setTimeout(ok, s.demora));
      if (s.lote === "desconhecida") return da({ status: "error", action: c.action, message: "Ação desconhecida: escalaGravar" });
      if (s.lote === "recusa") return da({ ok: false, motivo: "folha ocupada" });
      const gravadas = [], falhadas = [], gravar = () => { for (const g of c.dar) { const v = s.folha.find((y) => y.id === g.id && y.rowIndex === g.rowIndex); if (!v || s.trocaFalha.has(g.id) || v.driver !== g.de) falhadas.push({ id: g.id, motivo: "já tem outro motorista" }); else { v.driver = g.para; gravadas.push(g.id); } } };
      if (s.lote === "perde") { setTimeout(gravar, 3000); return route.abort().catch(() => {}); }   // o servidor acaba sozinho, mas a resposta não chega
      gravar(); return da({ ok: true, gravadas, falhadas });
    }
    const p = Object.fromEntries(u.searchParams), a = p.action;
    s.pedidos.push({ a, ...p });
    if (a === "viagens" || a === "viagensMotorista") { const d = p.data || HOJE; if (d === s.diaFalha) return route.abort().catch(() => {}); return da(s.folha.filter((v) => v.date === d && (!p.motorista || v.driver === p.motorista))); }
    if (a === "motoristas") return da([...(s.gestorNaLista ? [{ name: GESTOR, phone: `+${s.tel}` }] : []), ...LISTA.map((name, i) => ({ name, phone: `35190000001${i}` }))]);
    if (a === "escalaEstado") { const r = s.novo ? { ok: true, porDia: true, dia: p.dia, ligado: s.on(p.dia) } : null; if (s.lento[p.dia]) await new Promise((ok) => setTimeout(ok, s.lento[p.dia])); if (r) return da(r); }
    if (a === "escalaEstado") return da({ ok: true, ligado: s.ligado, visivelAte: s.ligado ? "" : HOJE, escondidas: 0, motoristasComRegraPropria: [] });
    if (a === "escalaDefinir") {
      if (!p.cracha || !s.telsCertos.includes(p.admin)) return da({ ok: false, motivo: "sem permissão" });
      if (s.offFalha) return da({ ok: false, motivo: s.offFalha });
      await new Promise((ok) => setTimeout(ok, 250));
      if (s.novo) { s.dias[p.dia] = p.ligado === "true"; return da({ ok: true, porDia: true, dia: p.dia, ligado: s.dias[p.dia] }); }
      s.ligado = p.ligado === "true";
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
  const ctx = await browser.newContext({ timezoneId: "Europe/Lisbon", locale: "pt-PT", ...ECRA, ...(s.ecra || {}) });
  await s.ligar(ctx);
  await ctx.route("**/api/reserva/equipa**", (r) => r.fulfill({ json: { ok: true, equipa: "ligada", espera: 0, prioridade: 0, mudouPor: "Exemplo", mudouEm: `${HOJE} 09:00` } }));
  await ctx.addInitScript(([x, semana]) => { if (!localStorage.getItem("hub_session")) { localStorage.setItem("hub_session", x); if (semana) localStorage.setItem("hub_escala_semana", semana); } },
    [sessao(nome, papel), s.semanaLida ? JSON.stringify({ dia: HOJE, lidos: [1, 2, 3, 4, 5, 6, 7].map((n) => dia(-n)), nomes: [ANA, RUI, CARLOS, LONGO].map(chave), mpv: [] }) : ""]);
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
  await p.waitForFunction(() => !/A ler/.test(document.querySelector("[data-testid=escala-estado]")?.textContent || "A ler") && !/por ler/.test(document.querySelector("[data-testid=escala-conta]")?.textContent || ""));
  return { ctx, p, s };
}
const linha = (p, nome) => p.locator(`[data-testid=escala-linha][data-nome="${nome}"]`);
const caixa = (p, nome) => linha(p, nome).locator("button[role=checkbox]");
const visto = async (p, nome) => { if ((await caixa(p, nome).getAttribute("aria-checked")) === "false") await caixa(p, nome).click(); };
const tirar = async (p, nome) => { if ((await caixa(p, nome).getAttribute("aria-checked")) === "true") await caixa(p, nome).click(); };
const radio = (p, qual) => T(p, "escala-interruptor").getByRole("radio", { name: qual, exact: true });
const posto = (p) => T(p, "escala-interruptor").locator("[aria-checked=true]").innerText();
const conta = (p) => texto(p, "escala-conta");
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
  const cartaoV = (p, n) => p.locator("div.rounded-2xl.border-l-4", { has: p.getByText(`Cliente ${n}`, { exact: true }) });
  const listaDoCartao = async (p, n) => { const c = cartaoV(p, n), sel = c.locator("select").filter({ hasText: "Atribuir motorista" }); if (!(await sel.count())) await c.evaluate((el) => el.querySelector(":scope > .cursor-pointer").click()); return sel; };
  const voltarAPagina = (p) => p.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));

  await caso("ON/OFF: só muda com a resposta; o telemóvel vem da lista pelo nome da sessão", async () => {
    const { ctx, p, s } = await abrir(central());
    assert.equal(await texto(p, "escala-estado"), "Os motoristas não veem"); assert.equal(await posto(p), "OFF"); await cabe(p, "a linha"); await foto(p, "1-off");
    await radio(p, "OFF").click(); assert.equal(s.definicoes().length, 0, "tocar no que já está não pede nada");
    await radio(p, "ON").click(); await p.waitForFunction(() => document.querySelector("[data-testid=escala-estado]").textContent === "A mudar…");
    assert.equal(await posto(p), "OFF", "antes da resposta fica como estava"); assert.ok(await radio(p, "ON").isDisabled());
    assert.equal(await T(p, "escala-interruptor").evaluate((e) => getComputedStyle(e).opacity), "0.6");
    await p.getByText("Os motoristas já veem").waitFor(); assert.equal(await posto(p), "ON");
    assert.deepEqual([s.definicoes()[0].admin, s.definicoes()[0].ligado, !!s.definicoes()[0].cracha], [TEL, "true", true]);
    s.offFalha = "folha ocupada"; await radio(p, "OFF").click(); await p.getByText("Não mudou: folha ocupada").waitFor(); assert.equal(await posto(p), "ON"); await cabe(p, "a falha");
    s.ligado = false; await voltarAPagina(p); await p.getByText("Os motoristas não veem").waitFor();
    await ctx.close();
  });

  await caso("sem permissão: pede o telemóvel uma vez e guarda-o neste aparelho", async () => {
    const s = central({ tel: "351900000077" }), { ctx, p } = await abrir(s);
    await radio(p, "ON").click(); await T(p, "escala-telemovel").waitFor(); await cabe(p, "o telemóvel"); await foto(p, "2-telemovel");
    assert.equal(await p.evaluate(() => document.activeElement.getAttribute("type")), "tel", "já se pode escrever");
    await T(p, "escala-telemovel").locator("input").fill("+351 900 000 001"); await p.getByRole("button", { name: "Guardar" }).click();
    await p.getByText("Os motoristas já veem").waitFor();
    await radio(p, "OFF").click(); await p.getByText("Os motoristas não veem").waitFor();
    assert.deepEqual(s.definicoes().map((d) => d.admin), ["351900000077", TEL, TEL]);
    await ctx.close();
    const s2 = central({ gestorNaLista: false }), b = await abrir(s2);
    await radio(b.p, "ON").click(); await T(b.p, "escala-telemovel").waitFor(); assert.equal(s2.definicoes().length, 0, "sem número não se pede nada");
    await b.p.keyboard.press("Escape"); await b.p.getByText("Não mudou: Falta o teu telemóvel.").waitFor(); assert.equal(s2.ligado, false); await b.ctx.close();
  });

  await caso("em ON, para amanhã: OFF primeiro, depois as seis, uma de cada vez", async () => {
    const { ctx, p, s } = await abrir(central({ ligado: true, demora: 700 }));
    assert.equal(await conta(p), "6 sem motorista de 6 viagens amanhã"); assert.equal(await texto(p, "escala-automatico"), "Automático");
    await T(p, "escala-automatico").click();
    assert.equal(await p.locator("#escala-janela-titulo").innerText(), "Quem trabalha amanhã"); assert.match(await texto(p, "escala-quantas"), new RegExp(`^6 viagens por dar (na|no) .*, ${AMANHA.slice(0, 5)}\\. Duas são MPV\\.$`));
    assert.equal(await p.locator("[data-testid=escala-linha] [role=checkbox][aria-checked=true]").count(), 0, "ninguém nasce com visto"); assert.ok(await T(p, "escala-distribuir").isDisabled());
    await p.keyboard.press("Escape"); await T(p, "escala-janela").waitFor({ state: "detached" });
    await escolher(p, [[RUI]]); assert.equal(await texto(p, "escala-aviso-mpv"), "Falta marcar quem faz MPV. Sem isso, 2 viagens ficam por dar."); await p.keyboard.press("Escape");
    await escolher(p); assert.equal(await T(p, "escala-aviso-mpv").count(), 0); await cabe(p, "a janela"); await foto(p, "3-quem-trabalha");
    assert.equal(await texto(p, "escala-distribuir"), "Distribuir 6 viagens");
    await T(p, "escala-distribuir").evaluate((b) => { b.click(); b.click(); });   // dois toques
    await p.waitForFunction(() => /[1-5] de 6/.test(document.querySelector("[data-testid=escala-progresso]")?.textContent || "")); await cabe(p, "o progresso"); await foto(p, "4-a-gravar"); assert.ok(await radio(p, "ON").isDisabled(), "não se liga a escala a meio");
    await T(p, "escala-progresso").getByRole("button", { name: "Fechar" }).click(); assert.match(await conta(p), /^A dar motoristas \d de 6$/, "com a janela fechada continua a gravar");
    await T(p, "escala-fim").waitFor({ timeout: 30_000 });   // aparece sozinho
    assert.deepEqual(daFolha(s), CERTO); assert.equal(s.trocas().length, 6, "dois toques correm uma vez"); assert.equal(s.ligado, false);
    assert.ok(s.pedidos.findIndex((x) => x.a === "escalaDefinir") < s.pedidos.findIndex((x) => x.a === "trocarMotorista"), "o OFF vai antes");
    assert.ok(s.trocas().every((x) => x.id && x.rowIndex && x.cracha));
    assert.equal(await p.locator("#escala-fim-titulo").innerText(), "Escala de amanhã"); assert.match(await texto(p, "escala-fim"), /6 viagens dadas Muda o que quiseres\. No fim, põe ON\./);
    assert.match(await texto(p, "escala-resumo"), new RegExp(`${ANA} \\d\\d:\\d\\d–\\d\\d:\\d\\d 2 viagens ${CARLOS} .* 2 viagens ${RUI} .* 2 viagens`)); await cabe(p, "o resultado"); await foto(p, "5-resultado");
    await T(p, "escala-fechar").click(); assert.equal(await conta(p), "Todas com motorista 6 viagens amanhã"); await foto(p, "6-refazer");
    for (const nome of [ANA, RUI, CARLOS]) assert.ok(await p.locator("div.rounded-2xl.border-l-4").filter({ hasText: nome }).count() || await p.locator("option:checked", { hasText: nome }).count(), `${nome} nos cartões`);
    await ctx.close();
  });

  await caso("o OFF falha: não grava nada e diz porquê", async () => {
    const { ctx, p, s } = await abrir(central({ ligado: true, offFalha: "folha ocupada" })); await escolher(p);
    await T(p, "escala-distribuir").click(); await T(p, "escala-recusa").waitFor();
    assert.match(await texto(p, "escala-recusa"), /Não distribuí nada.*OFF.*folha ocupada/); assert.equal(s.trocas().length, 0); assert.equal(s.ligado, true); await cabe(p, "a recusa"); await ctx.close();
  });

  await caso("uma dada à mão não muda e conta; as que ficam por dar trazem a hora e a razão curta", async () => {
    const s = central(); s.folha[0].driver = ANA;
    s.folha.push(viagem(["v7", "10:00", "", "38.7,-9.4", "Sedan"], { tipoViagem: "TRANSFER", pontoAPonto: "PASSEIO" }), viagem(["v8", "11:00", "", "38.73,-9.14", "Business"]), viagem(["v9", "12:00", "", "38.73,-9.14", "Sedan"], { status: "Cancelado" }));
    const { ctx, p } = await abrir(s); assert.equal(await conta(p), "7 sem motorista de 8 viagens amanhã");
    await escolher(p); assert.match(await linha(p, ANA).innerText(), /já tem 1/); await distribuir(p);
    assert.equal(s.dono("v1"), ANA); assert.ok(!s.trocas().some((x) => ["v1", "v7", "v8", "v9"].includes(x.id)));
    assert.equal(await texto(p, "escala-sobram"), "10:00 É um passeio 11:00 É Business"); assert.match(await texto(p, "escala-fim"), /2 ficaram por dar/); await ctx.close();
    const b = await abrir(central()); await escolher(b.p, [[RUI]]); await distribuir(b.p);
    assert.equal(await texto(b.p, "escala-sobram"), "15:40 Não cabe: o cliente esperava 20 min 16:40 É MPV e falta quem faça MPV 16:55 É MPV e falta quem faça MPV"); await cabe(b.p, "as que sobram"); await b.ctx.close();
  });

  await caso("uma gravação falha a meio: as outras seguem, essa volta a «sem motorista» e tenta-se outra vez", async () => {
    const s = central({ trocaFalha: new Set(["v3"]), trocaPerde: new Set(["v5"]) }), { ctx, p } = await abrir(s); await escolher(p); await distribuir(p);
    assert.deepEqual(daFolha(s), { ...CERTO, v3: "" });
    assert.equal(await texto(p, "escala-falharam"), `15:40 Era para ${RUI}`, "a v5 perdeu a resposta mas a folha tem-na"); assert.match(await texto(p, "escala-fim"), /5 viagens dadas.*1 não ficou gravada Continua sem motorista\./); await cabe(p, "as que falharam"); await foto(p, "8-falhou");
    await p.waitForFunction(() => /^1 sem motorista/.test(document.querySelector("[data-testid=escala-conta]").textContent));
    s.trocaFalha.clear(); await T(p, "escala-repetir").click(); await T(p, "escala-falharam").waitFor({ state: "detached" }); await T(p, "escala-fim").waitFor();
    assert.deepEqual(daFolha(s), CERTO); assert.match(await texto(p, "escala-fim"), /6 viagens dadas/); await ctx.close();
  });

  await caso("fechar a página a meio: ao voltar, dá só as que faltam", async () => {
    const s = central({ prende: 3 }), { ctx, p } = await abrir(s); await escolher(p); await T(p, "escala-distribuir").click();
    await p.getByText(/2 de 6/).waitFor(); await p.waitForTimeout(500); await p.goto(`${BASE}/images/logo.png`); s.larga(); s.prende = 0;   // sai com a terceira a caminho
    const antes = daFolha(s), n = s.trocas().length, dadas = Object.values(antes).filter(Boolean).length; assert.equal(dadas, 3);
    const b = await abrir(s, "Amanhã", ctx); await b.p.waitForFunction(() => /^3 sem motorista/.test(document.querySelector("[data-testid=escala-conta]").textContent));
    await T(b.p, "escala-automatico").click(); assert.equal(await b.p.locator("[data-testid=escala-linha] [role=checkbox][aria-checked=true]").count(), 3, "os vistos deste dia ficaram");
    assert.match(await texto(b.p, "escala-refazer"), /as 3 do Automático/, "a que ia a caminho também ficou anotada"); assert.equal(await T(b.p, "escala-refazer").getAttribute("aria-checked"), "false", "com viagens por dar, nasce por pôr");
    await distribuir(b.p); assert.equal(s.trocas().length, n + 3); for (const [id, nome] of Object.entries(antes)) if (nome) assert.equal(s.dono(id), nome);
    await ctx.close();
  });

  await caso("refazer: com tudo dado, em OFF e dado pelo Automático; só as que ninguém mudou", async () => {
    const s = central(), { ctx, p } = await abrir(s); await escolher(p); await distribuir(p); await T(p, "escala-fechar").click();
    await (await listaDoCartao(p, "v1")).selectOption(CARLOS); await p.waitForTimeout(300); assert.equal(s.dono("v1"), CARLOS);
    assert.equal(await texto(p, "escala-automatico"), "Refazer"); await T(p, "escala-automatico").click();
    assert.equal(await texto(p, "escala-refazer"), "Distribuir outra vez as 5 do Automático"); assert.equal(await T(p, "escala-refazer").getAttribute("aria-checked"), "true"); assert.equal(await texto(p, "escala-distribuir"), "Distribuir 5 viagens"); await cabe(p, "refazer"); await foto(p, "9-refazer");
    await T(p, "escala-refazer").click(); assert.ok(await T(p, "escala-distribuir").isDisabled()); await T(p, "escala-refazer").click();
    await tirar(p, ANA); assert.ok(await linha(p, ANA).count(), "sem visto continua à vista"); await distribuir(p);
    assert.equal(s.dono("v1"), CARLOS, "a mudada à mão fica"); assert.ok(!["v2", "v3", "v5"].some((id) => s.dono(id) === ANA));
    for (const l of await T(p, "escala-sobram").locator("li").allInnerTexts().catch(() => [])) assert.match(l, /Continua com/);
    await T(p, "escala-fechar").click(); s.folha.push(viagem(["v7", "23:30", "", "38.73,-9.14", "Sedan"])); await p.getByRole("button", { name: "Sincronizar" }).click(); await p.getByText("1 sem motorista", { exact: true }).waitFor();
    assert.equal(await texto(p, "escala-automatico"), "Automático"); await T(p, "escala-automatico").click(); assert.equal(await T(p, "escala-refazer").getAttribute("aria-checked"), "false"); assert.equal(await texto(p, "escala-distribuir"), "Distribuir 1 viagem"); await p.keyboard.press("Escape");
    s.dono7 = s.folha.at(-1); s.dono7.driver = RUI; s.ligado = true; await voltarAPagina(p); await p.getByText("Os motoristas já veem").waitFor(); await p.getByRole("button", { name: "Sincronizar" }).click(); await p.getByText("Todas com motorista").waitFor();
    assert.equal(await texto(p, "escala-automatico"), "Automático"); assert.ok(await T(p, "escala-automatico").isDisabled(), "em ON fica apagado"); await ctx.close();
  });

  await caso("tudo dado à mão: apagado; sem viagens: apagado; dia passado: a linha não aparece", async () => {
    const s = central(); s.folha.forEach((v) => (v.driver = RUI)); const { ctx, p } = await abrir(s);
    assert.equal(await conta(p), "Todas com motorista 6 viagens amanhã"); assert.equal(await texto(p, "escala-automatico"), "Automático"); assert.ok(await T(p, "escala-automatico").isDisabled());
    const dias = p.getByTestId("filtros"); await dias.getByRole("button", { name: "Amanhã" }).click(); await p.getByText("Sem viagens", { exact: true }).waitFor(); assert.equal(await conta(p), `Sem viagens a ${dia(2).slice(0, 5)}`); assert.ok(await T(p, "escala-automatico").isDisabled());
    await dias.getByRole("button", { name: "Hoje" }).click(); await dias.getByRole("button", { name: "Ontem" }).click(); await T(p, "escala-barra").waitFor({ state: "detached" }); assert.ok(!s.leituras().includes(iso(dia(-1))), "de um dia passado não se pergunta nada"); await ctx.close();
  });

  await caso("escolher à mão enquanto o Automático grava: manda a escolha à mão", async () => {
    const s = central({ demora: 700 }), { ctx, p } = await abrir(s), sel = await listaDoCartao(p, "v6");
    await escolher(p); await T(p, "escala-distribuir").click(); await T(p, "escala-progresso").waitFor(); await T(p, "escala-progresso").getByRole("button", { name: "Fechar" }).click(); await sel.selectOption(LONGO); await T(p, "escala-fim").waitFor({ timeout: 30_000 });
    assert.deepEqual(daFolha(s), { ...CERTO, v6: LONGO }); await ctx.close();
  });

  await caso("hoje: avisa, não mexe no ON/OFF e só dá as que ainda não começaram", async () => {
    const h = (min) => new Intl.DateTimeFormat("pt-PT", { timeZone: "Europe/Lisbon", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(Date.now() + min * 60_000)), agora = h(0);
    if (agora < "00:30" || agora > "23:00") return;   // perto da meia-noite não há «antes» nem «depois» no mesmo dia
    const s = central({ ligado: true }); s.folha = [viagem(["v1", h(-25), "", "38.73,-9.14", "Sedan"], { date: HOJE }), viagem(["v2", h(50), "", "38.73,-9.14", "Sedan"], { date: HOJE })];
    const { ctx, p } = await abrir(s, "Hoje"); assert.equal(await conta(p), "1 sem motorista de 2 viagens hoje");
    await escolher(p, [[RUI]]); assert.equal(await p.locator("#escala-janela-titulo").innerText(), "Quem trabalha hoje"); assert.equal(await texto(p, "escala-aviso-hoje"), "Hoje os motoristas veem logo."); await distribuir(p);
    assert.match(await texto(p, "escala-fim"), /1 viagem dada Muda o que quiseres\. Os motoristas já veem\./); await T(p, "escala-fechar").click(); assert.equal(await conta(p), "Nenhuma por dar 2 viagens hoje", "há uma sem motorista, mas a hora já passou");
    assert.deepEqual([s.dono("v1"), s.dono("v2"), s.ligado, s.definicoes().length], ["", RUI, true, 0]); await ctx.close();
  });

  await caso("quem aparece: os dos últimos 7 dias, por ordem; os outros na procura; o MPV já marcado e a mão manda", async () => {
    const s = central({ semanaLida: false });
    s.folha.push(viagem(["v20", "10:00", "", "38.73,-9.14", "MPV"], { date: dia(-2), driver: RUI, status: "CONCLUIDA", concluida: true }), viagem(["v21", "10:00", "", "38.73,-9.14", "Sedan"], { date: dia(-6), driver: ANA, status: "CONCLUIDA", concluida: true }),
      viagem(["v22", "10:00", "", "38.73,-9.14", "Sedan"], { date: dia(-9), driver: LONGO, status: "CONCLUIDA", concluida: true }), viagem(["v23", "10:00", "", "38.73,-9.14", "Sedan"], { date: AMANHA, driver: CARLOS }));
    const { ctx, p } = await abrir(s), nomes = () => p.locator("[data-testid=escala-linha]").evaluateAll((l) => l.map((x) => x.dataset.nome));
    await T(p, "escala-automatico").click(); assert.deepEqual(await nomes(), [CARLOS], "antes da leitura só os do dia");
    await linha(p, RUI).waitFor({ timeout: 15_000 }); await linha(p, ANA).waitFor({ timeout: 15_000 }); assert.deepEqual((await nomes())[0], CARLOS, "os que chegam depois vão para o fim"); await p.waitForTimeout(400);
    await visto(p, RUI); assert.equal((await nomes())[0], CARLOS, "pôr o visto não muda ninguém de lugar"); assert.equal(await linha(p, RUI).getByTestId("escala-mpv").getAttribute("aria-pressed"), "true", "fez MPV"); await tirar(p, RUI);
    const lidos = s.pedidos.filter((x) => x.a === "viagens" && [1, 2, 3, 4, 5, 6, 7].some((n) => x.data === dia(-n))).map((x) => x.data); assert.deepEqual(lidos, [1, 2, 3, 4, 5, 6, 7].map((n) => dia(-n)));
    await p.keyboard.press("Escape"); await T(p, "escala-automatico").click(); assert.deepEqual(await nomes(), [ANA, CARLOS, RUI], "por ordem alfabética");
    await T(p, "escala-procura").fill("zul"); assert.deepEqual(await nomes(), [PARADO]); await visto(p, PARADO); await T(p, "escala-procura").fill("");
    assert.deepEqual(await nomes(), [ANA, CARLOS, RUI, PARADO]); await tirar(p, PARADO); assert.equal((await nomes()).length, 4);
    await visto(p, RUI); await linha(p, RUI).getByTestId("escala-mpv").click(); await linha(p, RUI).getByTestId("escala-com-horas").click(); assert.deepEqual(await linha(p, RUI).locator("input[type=time]").evaluateAll((l) => l.map((x) => x.value)), ["08:00", "20:00"]);
    await linha(p, RUI).locator("input[type=time]").first().fill("10:30"); await linha(p, RUI).getByTestId("escala-com-horas").click(); assert.equal(await linha(p, RUI).locator("input[type=time]").count(), 0); await linha(p, RUI).getByTestId("escala-com-horas").click();
    assert.deepEqual(await linha(p, RUI).locator("input[type=time]").evaluateAll((l) => l.map((x) => x.value)), ["10:30", "20:00"], "as últimas deste motorista");
    const n = s.pedidos.length; await p.close(); const b = await abrir(s, "Amanhã", ctx); await b.p.waitForTimeout(4000); await T(b.p, "escala-automatico").click();
    assert.ok(!s.pedidos.slice(n).some((x) => x.a === "viagens" && x.data === dia(-3)), "uma vez por dia em cada aparelho"); assert.equal(await linha(b.p, RUI).getByTestId("escala-mpv").getAttribute("aria-pressed"), "false", "o que se mudou à mão manda");
    assert.ok(!(await b.p.evaluate(() => localStorage.getItem("hub_escala_semana"))).includes("Cliente"), "guarda só os nomes"); await ctx.close();
    const f = await abrir(central({ semanaLida: false, diaFalha: dia(-1) })); await f.p.waitForTimeout(4500); await T(f.p, "escala-automatico").click(); assert.equal(await f.p.locator("[data-testid=escala-linha]").count(), 6, "se a leitura falha, mostra todos"); await f.ctx.close();
  });

  for (const largura of QUAL === "computador" ? [1280, 1536] : [360, 390]) await caso(`alinhamentos a ${largura} px`, async () => {
    const telemovel = largura < 640, s = central({ ecra: { viewport: { width: largura, height: telemovel ? 740 : 860 } } }), { ctx, p } = await abrir(s);
    const r = (l) => l.evaluate((e) => { const x = e.getBoundingClientRect(); return { e: x.left + scrollX, d: x.right + scrollX, c: x.top + scrollY, w: x.width, h: x.height }; });
    const perto = (a, b, que) => assert.ok(Math.abs(a - b) <= 0.6, `${que}: ${a} e ${b}`);
    /** Nenhum botão corta nem parte o texto; nada passa do ecrã */
    const limpo = async (onde) => assert.deepEqual(await p.evaluate((larg) => {
      const mal = document.documentElement.scrollWidth > larg ? ["a página"] : [];
      for (const b of document.querySelectorAll("[data-testid=filtros] button, [data-testid=filtros] select, [data-testid=escala-barra] button, [data-testid^=escala-] button")) {
        const c = b.getBoundingClientRect(), linhas = new Set();
        if (!c.width) continue;
        const w = document.createTreeWalker(b, NodeFilter.SHOW_TEXT); while (w.nextNode()) { if (!w.currentNode.data.trim() || w.currentNode.parentElement.closest("option")) continue; const g = document.createRange(); g.selectNodeContents(w.currentNode); for (const x of g.getClientRects()) { linhas.add(Math.round((x.top + x.bottom) / 20)); if (!w.currentNode.parentElement.closest(".truncate") && (x.left < c.left - 1 || x.right > c.right + 1)) mal.push(`corta: ${b.textContent}`); } }
        if (linhas.size > 1 && !b.getAttribute("role")?.includes("checkbox")) mal.push(`parte: ${b.textContent}`);
        if (c.left < -1 || c.right > larg + 1 || (b.tagName === "BUTTON" && b.scrollWidth > b.clientWidth + 1)) mal.push(`sai: ${b.textContent}`);
      }
      return mal;
    }, largura), [], `${onde} a ${largura}`);
    const cartao = await r(p.locator("div.rounded-2xl.border-l-4").first()), filtros = p.getByTestId("filtros").locator("button, [data-caixa]"), F = []; for (let i = 0; i < await filtros.count(); i++) F.push(await r(filtros.nth(i)));
    assert.equal(F.length, 6); for (const f of F) perto(f.h, 36, "filtro com 36 px"); perto(F[0].e, cartao.e, "o primeiro começa na margem"); perto(F[5].d, cartao.d, "o último acaba na margem");
    if (telemovel) { perto(F[2].d, cartao.d, "Amanhã na margem"); perto(F[4].d, cartao.d, "a lista na margem"); } else for (const f of F) perto(f.c, F[0].c, "tudo numa fila");
    const DH = p.getByTestId("filtros").locator("[data-caixa] > input, [data-caixa] > select"); perto((await r(DH.nth(0))).h, 34, "a data dentro da caixa"); perto((await r(DH.nth(1))).h, 34, "a lista dentro da caixa"); perto((await r(DH.nth(0))).c, (await r(DH.nth(1))).c - F[4].c + F[3].c, "à mesma altura");
    if (telemovel) { const abas = p.locator("nav").last(), nomes = (await abas.innerText()).replace(/\s+/g, " ").trim(); assert.equal(nomes, "Hoje Chegadas Recolhas Passadas Canceladas Restaur."); const b = abas.locator("button"); for (let i = 0; i < 6; i++) { const x = await b.nth(i).locator("span").last().evaluate((e) => { const c = e.getBoundingClientRect(); return [c.left, c.right, e.scrollWidth <= e.clientWidth + 1 || getComputedStyle(e).display === "inline"]; }); assert.ok(x[0] >= 0 && x[1] <= largura && x[2], `o nome ${i + 1} da barra cabe: ${x}`); } }
    if (!telemovel) { const a = await r(p.locator("[aria-label='Equipa a trabalhar']")), b = await r(p.locator("[aria-label='Procurar por referência']")); perto(a.h, b.h, "Equipa e Procurar"); perto(a.c, b.c, "Equipa e Procurar"); }
    const pecas = async () => [await r(T(p, "escala-barra")), await r(T(p, "escala-interruptor")), await r(T(p, "escala-automatico")), await r(radio(p, "ON")), await r(p.locator("div.rounded-2xl.border-l-4").first())];
    const off = await pecas(); perto(off[0].e, cartao.e, "a linha na margem"); perto(off[0].d, cartao.d, "a linha na margem"); perto(off[1].w, off[2].w, "comutador e botão"); perto(off[1].h, 40, "altura do comutador"); perto(off[2].h, 40, "altura do botão"); if (telemovel) perto(off[1].d, off[2].d, "margem direita"); else perto(off[1].c, off[2].c, "mesma fila");
    if (CAPTURAS) { await T(p, "escala-barra").evaluate((e, m) => (m ? e.scrollIntoView({ block: "center" }) : scrollTo(0, 0)), telemovel); await p.mouse.move(2, 2); await p.waitForTimeout(300); await p.screenshot({ path: `${CAPTURAS}/${QUAL}-${largura}-pagina.png` }); }
    await limpo("a página"); await radio(p, "ON").click(); await p.getByText("A mudar…").waitFor(); assert.deepEqual(await pecas(), off, "a mudar, nada mexe"); await p.getByText("Os motoristas já veem").waitFor(); assert.deepEqual(await pecas(), off, "de OFF a ON nada mexe");
    const caixas = async () => [await r(T(p, "escala-barra")), await r(T(p, "escala-interruptor")), await r(T(p, "escala-automatico")), await r(T(p, "escala-titulo")).then((x) => [x.e, x.c, x.h]), await r(T(p, "escala-estado")).then((x) => [x.e, x.c, x.h])], amanha = await caixas();
    // as mesmas viagens nos dois dias: as pastilhas por cima mudam com as viagens de cada dia, e aqui mede-se a escala
    s.folha.push(...SEIS.map(([id, ...x]) => viagem([`v5${id.slice(1)}`, ...x], { date: HOJE }))); await p.getByTestId("filtros").getByRole("button", { name: "Hoje" }).click(); await p.getByText("Os motoristas veem sempre").waitFor(); await cartaoV(p, "v51").waitFor(); assert.deepEqual(await caixas(), amanha, "de amanhã para hoje nada mexe"); await limpo("hoje");
    if (CAPTURAS) { await T(p, "escala-barra").evaluate((e, m) => (m ? e.scrollIntoView({ block: "center" }) : scrollTo(0, 0)), telemovel); await p.waitForTimeout(300); await p.screenshot({ path: `${CAPTURAS}/${QUAL}-${largura}-hoje.png` }); }
    await p.getByTestId("filtros").getByRole("button", { name: "Amanhã" }).click(); await p.getByText("Os motoristas já veem").waitFor(); await p.getByText("6 sem motorista").waitFor();
    await escolher(p, [[ANA, true], [RUI], [LONGO]]); await linha(p, RUI).getByTestId("escala-com-horas").click(); await linha(p, ANA).getByTestId("escala-estrela").click(); await p.mouse.move(2, 2); await limpo("a janela");
    const procura = await r(T(p, "escala-procura").locator("..")), dourado = await r(T(p, "escala-distribuir")), O = [];
    for (const nome of [ANA, RUI, LONGO]) { const b = linha(p, nome).getByTestId("escala-opcoes").locator("button"); O.push([await r(b.nth(0)), await r(b.nth(1)), await r(b.nth(2))]); }
    for (const l of O) for (const i of [0, 1, 2]) { perto(l[i].e, O[0][i].e, `botão ${i} começa no mesmo sítio`); perto(l[i].w, O[0][i].w, `botão ${i} com a mesma largura`); perto(l[i].h, 36, "botão com 36 px"); }
    perto(O[0][2].d, procura.d, "acaba na margem da procura"); perto(O[0][2].d, dourado.d, "acaba na margem do dourado");
    const h = linha(p, RUI).getByTestId("escala-horas").locator("label"); perto((await r(h.nth(0))).e, O[1][0].e, "o Das começa com o primeiro"); perto((await r(h.nth(1))).d, O[1][2].d, "o Às acaba com o último");
    assert.ok(await linha(p, RUI).locator("input[type=time]").evaluateAll((l) => l.every((x) => x.scrollWidth <= x.clientWidth + 1)), "as horas cabem");
    const nome = linha(p, LONGO).locator(".truncate"); assert.deepEqual(await nome.evaluate((e) => [getComputedStyle(e).textOverflow, getComputedStyle(e).whiteSpace]), ["ellipsis", "nowrap"]); assert.ok((await r(nome)).d <= (telemovel ? procura.d : O[2][0].e) + 1, "o nome comprido não passa por cima");
    await linha(p, ANA).scrollIntoViewIfNeeded(); if (CAPTURAS) await p.screenshot({ path: `${CAPTURAS}/${QUAL}-${largura}-janela.png` });
    s.trocaFalha.add("v3"); s.folha.push(viagem(["v8", "11:00", "", "38.73,-9.14", "Business"])); await distribuir(p); await limpo("o resultado"); if (CAPTURAS) await p.screenshot({ path: `${CAPTURAS}/${QUAL}-${largura}-resultado.png` });
    await p.keyboard.press("Escape");
    await ctx.close();
  });

  const irPara = async (p, d) => { await p.locator("[data-caixa] input[type=date]").fill(iso(d)); };
  const titulo = (p) => texto(p, "escala-titulo"), estado = (p, t) => p.waitForFunction((x) => document.querySelector("[data-testid=escala-estado]")?.textContent === x, t);
  const D2 = dia(2), D3 = dia(3);
  await caso("hoje: ON fixo e sem se carregar; amanhã continua em OFF", async () => {
    const { ctx, p, s } = await abrir(central({ novo: true })); assert.equal(await titulo(p), "Escala de amanhã"); assert.equal(await posto(p), "OFF"); assert.equal(await texto(p, "escala-estado"), "Os motoristas não veem");
    await irPara(p, HOJE); await estado(p, "Os motoristas veem sempre"); assert.equal(await titulo(p), "Escala de hoje"); assert.equal(await texto(p, "escala-interruptor"), "ON"); assert.equal(await T(p, "escala-interruptor").locator("button, [role=radio]").count(), 0); await T(p, "escala-interruptor").click(); await foto(p, "10-hoje");
    await irPara(p, AMANHA); await estado(p, "Os motoristas não veem"); assert.equal(await posto(p), "OFF"); assert.equal(s.definicoes().length, 0); await ctx.close();
  });

  await caso("cada dia com o seu; mudar um não mexe nem pergunta pelo outro", async () => {
    const { ctx, p, s } = await abrir(central({ novo: true, dias: { [iso(AMANHA)]: true } })); assert.equal(await posto(p), "ON"); assert.equal(await texto(p, "escala-estado"), "Os motoristas já veem");
    await irPara(p, D2); await estado(p, "Os motoristas não veem"); assert.equal(await titulo(p), `Escala de ${D2.slice(0, 5)}`); assert.equal(await posto(p), "OFF"); const n = s.pedidos.length;
    await radio(p, "ON").click(); await estado(p, "Os motoristas já veem"); await radio(p, "OFF").click(); await estado(p, "Os motoristas não veem"); assert.deepEqual(s.definicoes().map((x) => [x.dia, x.ligado]), [[iso(D2), "true"], [iso(D2), "false"]]);
    assert.ok(!s.pedidos.slice(n).some((x) => /^escala/.test(x.a) && x.dia !== iso(D2)), "nada sobre o outro dia");
    await irPara(p, AMANHA); await estado(p, "Os motoristas já veem"); assert.equal(await posto(p), "ON"); await ctx.close();
  });

  await caso("três mudanças de dia com respostas lentas e trocadas: cada dia mostra só o seu", async () => {
    const s = central({ novo: true, dias: { [iso(D2)]: true } }), { ctx, p } = await abrir(s); s.lento = { [iso(D2)]: 1500, [iso(D3)]: 700, [iso(AMANHA)]: 200 };
    await irPara(p, D2); await irPara(p, D3); await irPara(p, D2); await irPara(p, D3); assert.equal(await titulo(p), `Escala de ${D3.slice(0, 5)}`); assert.equal(await texto(p, "escala-estado"), "A ler…"); assert.equal(await T(p, "escala-interruptor").locator("[aria-checked=true]").count(), 0, "não mostra o do outro dia");
    await estado(p, "Os motoristas não veem"); await p.waitForTimeout(1700); assert.equal(await texto(p, "escala-estado"), "Os motoristas não veem", "a do D2 chegou depois e não aparece aqui");
    await irPara(p, D2); await estado(p, "Os motoristas já veem"); await irPara(p, AMANHA); await estado(p, "Os motoristas não veem"); await p.waitForTimeout(1600); assert.equal(await posto(p), "OFF"); await ctx.close();
    // o servidor antigo, com um só estado: muda-se num dia e muda em todos a seguir a hoje
    const v = central(), b = await abrir(v); await radio(b.p, "ON").click(); await estado(b.p, "Os motoristas já veem"); await irPara(b.p, D2); await estado(b.p, "Os motoristas já veem"); await radio(b.p, "OFF").click(); await estado(b.p, "Os motoristas não veem"); await irPara(b.p, AMANHA); await estado(b.p, "Os motoristas não veem"); await b.ctx.close();
  });

  const DEZ = () => [...SEIS, ["v7", "07:00", "🇪🇸 MAD → 🇵🇹 LIS", "38.7318,-9.1516", "Sedan"], ["v8", "11:30", "🇪🇸 MAD → 🇵🇹 LIS", "38.7318,-9.1516", "Sedan"], ["v9", "12:30", "🇪🇸 MAD → 🇵🇹 LIS", "38.7318,-9.1516", "Sedan"], ["v10", "19:00", "🇪🇸 MAD → 🇵🇹 LIS", "38.7318,-9.1516", "Sedan"]].map((x) => viagem(x));
  await caso("escalaGravar: dez viagens, um só pedido; OFF só nesse dia; a falhada aparece e tenta-se outra vez", async () => {
    const s = central({ novo: true, folha: DEZ(), demora: 900, trocaFalha: new Set(["v8"]), dias: { [iso(AMANHA)]: true, [iso(D2)]: true } }), { ctx, p } = await abrir(s); await escolher(p); await T(p, "escala-distribuir").click();
    await p.waitForFunction(() => /10 viagens Podes fechar/.test((document.querySelector("[data-testid=escala-progresso]")?.innerText || "").replace(/\s+/g, " "))); await cabe(p, "o progresso de uma vez"); await foto(p, "11-de-uma-vez");
    await T(p, "escala-fim").waitFor({ timeout: 30_000 }); assert.equal(s.lotes.length, 1); assert.equal(s.trocas().length, 0); const c = s.lotes[0]; assert.equal(c.dar.length, 10); assert.equal(c.dia, iso(AMANHA)); assert.ok(c.cracha); assert.ok(c.dar.every((g) => g.id && g.rowIndex && g.de === "" && g.para));
    assert.deepEqual([s.dias[iso(AMANHA)], s.dias[iso(D2)], s.definicoes().length], [false, true, 1], "OFF só no dia que distribui");
    assert.match(await texto(p, "escala-fim"), /9 viagens dadas.*1 não ficou gravada/); assert.match(await texto(p, "escala-falharam"), /^11:30 Era para /); await p.waitForFunction(() => /^1 sem motorista/.test(document.querySelector("[data-testid=escala-conta]").textContent));
    s.trocaFalha.clear(); await T(p, "escala-repetir").click(); await T(p, "escala-falharam").waitFor({ state: "detached" }); await T(p, "escala-fim").waitFor(); assert.match(await texto(p, "escala-fim"), /10 viagens dadas/); assert.equal(s.lotes.length, 2); assert.equal(s.lotes[1].dar.length, 1); assert.ok(s.folha.every((v) => v.driver)); await ctx.close();
  });

  await caso("escalaGravar: ação desconhecida → uma a uma; recusa → nada gravado; resposta perdida → a folha é que diz; servidor antigo → nem se pede", async () => {
    const s = central({ novo: true, lote: "desconhecida", demora: 400 }), { ctx, p } = await abrir(s); await escolher(p); await T(p, "escala-distribuir").click(); await p.waitForFunction(() => /[1-5] de 6[\s\S]*Não saias desta página até acabar\./.test(document.querySelector("[data-testid=escala-progresso]")?.innerText || "")); await cabe(p, "o aviso"); await foto(p, "12-uma-a-uma");
    await T(p, "escala-fim").waitFor({ timeout: 30_000 }); assert.deepEqual(daFolha(s), CERTO); assert.equal(s.lotes.length, 1); assert.equal(s.trocas().length, 6); await ctx.close();
    const r = central({ novo: true, lote: "recusa" }), b = await abrir(r); await escolher(b.p); await distribuir(b.p); assert.equal(r.trocas().length, 0); assert.match(await texto(b.p, "escala-fim"), /^.*6 não ficaram gravadas/); await b.ctx.close();
    const l = central({ novo: true, lote: "perde" }), f = await abrir(l); await escolher(f.p); await distribuir(f.p); assert.equal(l.trocas().length, 0); assert.deepEqual(daFolha(l), CERTO); assert.match(await texto(f.p, "escala-fim"), /6 viagens dadas/); assert.equal(await T(f.p, "escala-falharam").count(), 0); await f.ctx.close();
    const a = central(), g = await abrir(a); await escolher(g.p); await distribuir(g.p); assert.equal(a.lotes.length, 0); assert.equal(a.trocas().length, 6); await g.ctx.close();
  });

  await caso("escalaGravar: escolher à mão enquanto grava: manda a escolha à mão", async () => {
    const s = central({ novo: true, demora: 1500 }), { ctx, p } = await abrir(s), sel = await listaDoCartao(p, "v6"); await escolher(p); await T(p, "escala-distribuir").click(); await T(p, "escala-progresso").getByRole("button", { name: "Fechar" }).click(); await sel.selectOption(LONGO); await T(p, "escala-fim").waitFor({ timeout: 30_000 });
    assert.deepEqual(daFolha(s), { ...CERTO, v6: LONGO }); await ctx.close();
  });

  await caso("o motorista e a assistente não veem nada disto", async () => {
    for (const [papel, onde] of [["driver", "/driver"], ["driver", "/admin/trips"], ["admin", "/assistente"]]) {
      const s = central({ semanaLida: false }), ctx = await contexto(s, papel === "driver" ? ANA : GESTOR, papel), p = await ctx.newPage();
      await p.goto(BASE + onde); await p.waitForTimeout(2000);
      assert.equal(await p.locator("[data-testid^=escala-]").count(), 0, onde); assert.ok(!s.pedidos.some((x) => /^escala/.test(x.a)), `${onde} não pergunta pela escala`); await ctx.close();
    }
  });
});
