// «Marcar volta» no painel (26/12), no iPhone ou no computador simulados, com uma HUB-Central de mentira que segue o contrato da marcarVolta.
// Rede fechada, clientes inventados. Antes: npm run build. Correr: TELEMOVEL=iphone|computador PORTA=3160 node --test tests/marcar-volta.e2e.mjs
// Capturas (opcional): VOLTA_CAPTURAS=pasta
import "./apoio/rede-fechada-browser.mjs";
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { spawn } from "node:child_process";
import { chromium, webkit, devices } from "playwright";

const QUAL = process.env.TELEMOVEL || "iphone", PORTA = Number(process.env.PORTA || 3160), BASE = `http://127.0.0.1:${PORTA}`, CAPTURAS = process.env.VOLTA_CAPTURAS || "";
if (CAPTURAS) mkdirSync(CAPTURAS, { recursive: true });
const { defaultBrowserType, ...IPHONE } = devices["iPhone 13"];
const OPCOES = { timezoneId: "Europe/Lisbon", locale: "pt-PT", ...(QUAL === "iphone" ? IPHONE : { viewport: { width: 1366, height: 860 } }) };
let site, browser;
before(async () => {
  site = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(PORTA), "-H", "127.0.0.1"], { stdio: "ignore" });
  const fim = Date.now() + 60_000;
  while (true) { try { if ((await fetch(`${BASE}/login`)).status < 500) break; } catch { /* a arrancar */ } if (Date.now() > fim) throw new Error("o site não arrancou"); await new Promise((r) => setTimeout(r, 300)); }
  browser = await (QUAL === "iphone" ? webkit : chromium).launch();
});
after(async () => { await browser?.close(); site?.kill(); });

const iso = (d) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Lisbon", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
const HOJE = iso(new Date()), DAQUI_4 = iso(new Date(Date.now() + 4 * 86_400_000)), pt = (i) => i.split("-").reverse().join("/");
const MOTORISTA = "Tomé Inventado";
const base = (x) => ({ date: pt(HOJE), language: "PT", statusMotorista: "AGUARDANDO", status: "SOLICITADO", concluida: false, platform: "HUB", sourceLabel: "HUB", bags: "2", driver: "", flight: "", ...x });
const cracha = (q, p) => `${Buffer.from(JSON.stringify({ q, e: Date.now() + 86_400_000, p })).toString("base64url")}.inventada`;
const sessao = (nome, papel) => JSON.stringify({ name: nome, role: papel, cracha: cracha(nome, papel), expiresAt: Date.now() + 3_600_000 });

/** A HUB-Central de mentira. modo: "ok" | "perde" (grava, a resposta não chega) | "em_curso" | "dados" | "sessao"; vai um por pedido, depois «ok». */
function central() {
  const s = {
    demora: 0, modos: [], pedidos: [], feitos: new Map(), n: 99900800,
    folha: [
      base({ id: "99900701", rowIndex: "99900701", client: "Ana Inventada", phone: "+351900000001", origin: "Aeroporto de Lisboa, Terminal 1", destination: "Hotel Inventado, Rua Falsa 10, Lisboa", tipoViagem: "CHEGADA", pickupTime: "23:50", pax: "3", flight: "XX123" }),
      base({ id: "99900702", rowIndex: "99900702", client: "Rui Exemplo", phone: "+351900000002", origin: "Aeroporto de Lisboa", destination: "Rua de Mentira 5, Lisboa", tipoViagem: "CHEGADA", pickupTime: "00:05", pax: "2", status: "CONCLUIDA", statusMotorista: "FINALIZADO", concluida: true, driver: MOTORISTA }),
      base({ id: "99900703", rowIndex: "99900703", client: "Cliente Do Motorista", phone: "+351900000003", origin: "Hotel Exemplo", destination: "Aeroporto de Lisboa", tipoViagem: "RECOLHA", pickupTime: "23:55", pax: "1", driver: MOTORISTA }),
    ],
  };
  s.volta = (p) => {
    const papel = JSON.parse(Buffer.from(String(p.cracha || "").split(".")[0] || "e30", "base64url").toString() || "{}").p;
    if (papel !== "admin") return { ok: false, motivo: papel ? "so_gestao" : "sessao", idPedido: p.idPedido };
    const modo = s.modos.shift() || "ok";
    if (modo === "em_curso") return { ok: false, repetir: true, motivo: "em_curso", idPedido: p.idPedido };
    if (modo === "dados") return { ok: false, motivo: "dados", erros: ["A data e a hora já passaram"], idPedido: p.idPedido };
    if (modo === "sessao") return { ok: false, motivo: "sessao", message: "A sessão terminou.", idPedido: p.idPedido };
    let r = s.feitos.get(p.idPedido), repetido = !!r;
    if (!r) {
      const id = String(++s.n); r = { ok: true, id, referencia: `HUB-${id.slice(-4)}`, data: pt(p.data) }; s.feitos.set(p.idPedido, r);
      s.folha.push(base({ id, rowIndex: id, date: pt(p.data), client: p.nomeCliente, phone: p.contacto, origin: p.origem, destination: p.destino, tipoViagem: /aeroporto/i.test(p.destino) ? "RECOLHA" : "TRANSFER", pickupTime: p.horaPickup, pax: String(p.numeroPessoas), bags: String(p.numeroBagagens), referencia: r.referencia }));
    }
    return modo === "perde" ? null : { ...r, ...(repetido ? { repetido } : {}), idPedido: p.idPedido };
  };
  s.ligar = (ctx) => ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, async (route) => {
    const q = route.request(), u = new URL(q.url());
    if (!/script\.google(usercontent)?\.com$/.test(u.hostname)) return route.abort();
    const da = (o) => route.fulfill({ status: 200, contentType: "application/json", headers: { "Access-Control-Allow-Origin": "*" }, body: JSON.stringify(o) });
    if (q.method() === "POST") {
      const p = JSON.parse(q.postData() || "{}");
      if (p.action !== "marcarVolta") return da({ ok: true });
      s.pedidos.push(p); const r = s.volta(p);
      if (s.demora) await new Promise((ok) => setTimeout(ok, s.demora));
      return (r ? da(r) : route.abort()).catch(() => {});
    }
    const a = u.searchParams.get("action");
    if (a === "viagens") { const dia = u.searchParams.get("data") || pt(HOJE), m = u.searchParams.get("motorista"); return da(s.folha.filter((v) => v.date === dia && (!m || v.driver === m))); }
    if (a === "motoristas") return da([{ name: MOTORISTA, phone: "351900000009" }]);
    if (a === "trocarMotorista") { const v = s.folha.find((x) => x.id === u.searchParams.get("id")); if (v) v.driver = u.searchParams.get("motorista"); return da({ success: true }); }
    return da(a === "lastChange" ? { lastChange: "1" } : { ok: true, success: true });
  });
  return s;
}
async function abrirPainel(s = central()) {
  const ctx = await browser.newContext(OPCOES);
  await s.ligar(ctx);
  await ctx.addInitScript((x) => { if (!sessionStorage.getItem("__ja")) { sessionStorage.setItem("__ja", "1"); localStorage.setItem("hub_session", x); } }, sessao("Gestor Teste", "admin"));
  const p = await ctx.newPage();
  await irAoDia(p, true);
  return { ctx, p, s };
}
async function irAoDia(p, abre = false) {
  if (abre) await p.goto(`${BASE}/admin/trips`);
  await p.locator("nav button, aside button, button").filter({ hasText: QUAL === "iphone" ? /^\s*Hoje\s*$/ : /Dia Completo/ }).last().click();
  await p.getByText("Ana Inventada").first().waitFor();
}
const cartao = (p, nome) => p.locator("div.rounded-2xl.border-l-4", { has: p.getByText(nome, { exact: true }) });
const abrirCartao = (c) => c.evaluate((el) => el.querySelector(":scope > .cursor-pointer").click());
const janela = (p) => p.getByTestId("volta-janela"), campo = (p, c) => p.getByTestId(`volta-${c}`);
const fase = (p, f, ms = 15_000) => p.locator(`[data-testid=volta-janela][data-fase=${f}]`).waitFor({ timeout: ms });
async function abrirVolta(p, nome = "Ana Inventada") { const c = cartao(p, nome); if (!(await c.getByTestId("marcar-volta").count())) await abrirCartao(c); await c.getByTestId("marcar-volta").click(); await fase(p, "formulario"); }
async function preencher(p, x = {}) { for (const [c, v] of Object.entries({ data: DAQUI_4, horaPickup: "09:30", valorTotal: "35,50", modoPagamento: "Cartão", ...x })) await (c === "modoPagamento" ? campo(p, c).selectOption(v) : campo(p, c).fill(v)); }
const foto = async (p, nome) => { if (CAPTURAS) { await p.waitForTimeout(500); await p.screenshot({ path: `${CAPTURAS}/${QUAL}-${nome}.png` }); } };
const semSairDoEcra = async (p) => assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && [...document.querySelectorAll("[data-testid=volta-janela] *")].every((e) => { const r = e.getBoundingClientRect(); return !r.width || (r.left >= -1 && r.right <= innerWidth + 1); })), "nada sai pelos lados");
const caso = (nome, fn) => test(`${QUAL}: ${nome}`, { timeout: 90_000 }, fn);

caso("1. o botão está no cartão; o formulário vem preenchido, tudo se muda e o preço é obrigatório", async () => {
  const { ctx, p, s } = await abrirPainel();
  const c = cartao(p, "Ana Inventada"); await abrirCartao(c);
  await c.getByTestId("marcar-volta").scrollIntoViewIfNeeded(); await p.waitForTimeout(500);
  await c.getByTestId("marcar-volta").evaluate((e) => e.scrollIntoView({ block: "center" })); await foto(p, "1-botao-no-cartao");
  await abrirVolta(p);
  const v = Object.fromEntries(await Promise.all(["origem", "destino", "nomeCliente", "contacto", "numeroPessoas", "data", "horaPickup", "valorTotal", "modoPagamento"].map(async (k) => [k, await campo(p, k).inputValue()])));
  assert.deepEqual(v, { origem: "Hotel Inventado, Rua Falsa 10, Lisboa", destino: "Aeroporto de Lisboa, Terminal 1", nomeCliente: "Ana Inventada", contacto: "+351900000001", numeroPessoas: "3", data: "", horaPickup: "", valorTotal: "", modoPagamento: "" });
  assert.equal(await campo(p, "data").getAttribute("type"), "date"); assert.equal(await campo(p, "horaPickup").getAttribute("type"), "time");
  await semSairDoEcra(p); await foto(p, "2-formulario");
  await p.getByTestId("volta-confirmar").click();
  for (const k of ["data", "horaPickup", "valorTotal", "modoPagamento"]) await campo(p, `${k}-erro`).waitFor();
  assert.equal(s.pedidos.length, 0, "nada saiu"); await foto(p, "3-falta-preencher");
  for (const [k, v] of [["data", DAQUI_4], ["horaPickup", "09:30"], ["valorTotal", "35,50"]]) await campo(p, k).fill(v);
  await p.getByTestId("volta-confirmar").click(); await campo(p, "modoPagamento-erro").waitFor(); await campo(p, "modoPagamento").scrollIntoViewIfNeeded(); await foto(p, "3b-falta-o-pagamento");
  assert.equal(s.pedidos.length, 0, "só falta o pagamento: também não sai");
  await preencher(p, { origem: "Outra Morada 7, Lisboa", destino: "Estação Inventada", nomeCliente: "Ana I.", contacto: "+351900000099", numeroPessoas: "4", numeroBagagens: "1" });
  await semSairDoEcra(p); await foto(p, "4-formulario-preenchido");
  await p.getByTestId("volta-confirmar").click(); await fase(p, "marcada");
  const [q] = s.pedidos; assert.equal(q.modoPagamento, "Cartão");
  assert.deepEqual([q.origem, q.destino, q.nomeCliente, q.contacto, q.numeroPessoas, q.numeroBagagens, q.valorTotal, q.data, q.horaPickup, q.idViagemOrigem], ["Outra Morada 7, Lisboa", "Estação Inventada", "Ana I.", "+351900000099", 4, 1, 35.5, DAQUI_4, "09:30", "99900701"]);
  await ctx.close();
});

caso("2. servidor lento: «A guardar» até ele confirmar; dois toques são uma viagem; aparece no dia, atribui-se e chega à app do motorista", async () => {
  const { ctx, p, s } = await abrirPainel(); s.demora = 33_000; // mais de 30 segundos, como pode acontecer
  await abrirVolta(p); await preencher(p);
  await p.getByTestId("volta-confirmar").evaluate((b) => { b.click(); b.click(); });
  await fase(p, "a_guardar"); await foto(p, "5-a-guardar");
  for (let i = 0; i < 60; i++) { assert.ok(!/Volta marcada/.test(await janela(p).innerText()), "nunca antes de o servidor confirmar"); await p.waitForTimeout(500); }
  await fase(p, "marcada"); s.demora = 0; await foto(p, "6-volta-marcada");
  assert.equal(s.pedidos.length, 1); assert.equal(s.feitos.size, 1);
  await p.getByTestId("volta-ver-dia").click();
  const c = cartao(p, "Ana Inventada"); await c.waitFor(); await p.getByText("09:30").first().waitFor(); await foto(p, "7-no-dia-escolhido");
  await abrirCartao(c); await c.locator("select").first().selectOption(MOTORISTA);
  await p.waitForFunction(() => true); await p.waitForTimeout(500);
  assert.equal(s.folha.at(-1).driver, MOTORISTA);
  await ctx.close();
  const cm = await browser.newContext(OPCOES); await s.ligar(cm); await cm.addInitScript((x) => localStorage.setItem("hub_session", x), sessao(MOTORISTA, "driver"));
  const m = await cm.newPage(); await m.goto(`${BASE}/driver/trips`); await m.getByText("Cliente Do Motorista").first().waitFor();
  await m.locator("input[type=date]").first().fill(DAQUI_4); await m.getByText("Ana Inventada").first().waitFor();
  assert.equal(await m.getByTestId("marcar-volta").count(), 0);
  await cm.close();
});

caso("3. a resposta perde-se e o servidor ainda grava: repete sempre o mesmo idPedido e fica uma só viagem", async () => {
  const { ctx, p, s } = await abrirPainel(); s.modos = ["perde", "em_curso"];
  await abrirVolta(p); await preencher(p); await p.getByTestId("volta-confirmar").click();
  await janela(p).getByText("Estamos a perguntar outra vez").waitFor(); assert.ok(!/Volta marcada/.test(await janela(p).innerText()));
  await fase(p, "marcada", 20_000);
  assert.equal(s.pedidos.length, 3); assert.equal(new Set(s.pedidos.map((x) => x.idPedido)).size, 1); assert.equal(s.feitos.size, 1);
  await ctx.close();
});

caso("4. recarregar a página a meio: continua sozinha, com o mesmo idPedido; no fim não fica nada guardado", async () => {
  const { ctx, p, s } = await abrirPainel(); s.demora = 4000;
  await abrirVolta(p); await preencher(p); await p.getByTestId("volta-confirmar").click(); await fase(p, "a_guardar");
  await p.waitForTimeout(500); await irAoDia(p, true);
  await p.getByTestId("volta-faixa").waitFor(); await p.locator("[data-testid=volta-faixa][data-fase=marcada]").waitFor({ timeout: 20_000 });
  assert.equal(new Set(s.pedidos.map((x) => x.idPedido)).size, 1); assert.equal(s.feitos.size, 1);
  assert.equal(await p.evaluate(() => localStorage.getItem("hub_volta_pendente")), null);
  await p.getByTestId("volta-faixa").getByRole("button").click(); await fase(p, "marcada");
  await ctx.close();
});

caso("5. fechar a janela não pára a gravação; o botão de outro cliente mostra a que está a guardar", async () => {
  const { ctx, p, s } = await abrirPainel(); s.demora = 5000;
  await abrirVolta(p); await preencher(p); await p.getByTestId("volta-confirmar").click(); await fase(p, "a_guardar");
  await janela(p).getByRole("button", { name: "Continuar no painel" }).click(); await p.locator("[data-testid=volta-faixa][data-fase=a_guardar]").waitFor(); await foto(p, "8-faixa-a-guardar");
  const c = cartao(p, "Cliente Do Motorista"); await abrirCartao(c); await c.getByTestId("marcar-volta").click();
  await fase(p, "a_guardar"); assert.match(await janela(p).innerText(), /Ana Inventada/);
  await fase(p, "marcada"); assert.equal(s.feitos.size, 1);
  await janela(p).getByRole("button", { name: "Fechar" }).last().click();
  await c.getByTestId("marcar-volta").click(); await fase(p, "formulario");
  assert.deepEqual([await campo(p, "origem").inputValue(), await campo(p, "destino").inputValue()], ["Aeroporto de Lisboa", "Hotel Exemplo"], "quem ficou no aeroporto");
  await preencher(p, { valorTotal: "40" }); await p.getByTestId("volta-confirmar").click(); await fase(p, "marcada");
  assert.equal(s.feitos.size, 2, "outra volta, outro idPedido");
  await ctx.close();
});

caso("6. o servidor recusa: diz porquê, nada fica marcado e corrige-se; sessão acabada: vai à entrada e continua depois", async () => {
  const { ctx, p, s } = await abrirPainel(); s.modos = ["dados"];
  await abrirVolta(p); await preencher(p); await p.getByTestId("volta-confirmar").click();
  await p.getByTestId("volta-recusa").getByText("A data e a hora já passaram").waitFor(); assert.equal(s.feitos.size, 0);
  assert.equal(await campo(p, "valorTotal").inputValue(), "35,50", "o que se escreveu fica");
  s.modos = ["sessao"]; await p.getByTestId("volta-confirmar").click();
  await p.waitForURL(/\/login\?sessao=acabou/); assert.equal(s.feitos.size, 0);
  await p.evaluate((x) => localStorage.setItem("hub_session", x), sessao("Gestor Teste", "admin")); await irAoDia(p, true);
  await p.locator("[data-testid=volta-faixa][data-fase=marcada]").waitFor({ timeout: 20_000 });
  assert.equal(new Set(s.pedidos.map((x) => x.idPedido)).size, 1); assert.equal(s.feitos.size, 1);
  await ctx.close();
});

caso("7. nas «Passadas» também há botão; o motorista não vê botão nenhum, nem com uma volta por confirmar no aparelho", async () => {
  const { ctx, p } = await abrirPainel();
  await p.locator("button").filter({ hasText: QUAL === "iphone" ? /^\s*Passadas\s*$/ : /Passadas/ }).last().click();
  await p.getByText("Rui Exemplo").first().waitFor(); await foto(p, "9-botao-nas-passadas");
  await p.getByTestId("marcar-volta").first().click(); await fase(p, "formulario"); assert.equal(await campo(p, "origem").inputValue(), "Rua de Mentira 5, Lisboa");
  await ctx.close();
  const s = central(), cm = await browser.newContext(OPCOES); await s.ligar(cm);
  await cm.addInitScript((x) => { localStorage.setItem("hub_session", x); localStorage.setItem("hub_volta_pendente", JSON.stringify({ quem: "Gestor Teste", idPedido: "pedido-0001", idViagem: "1", form: {}, desde: Date.now() })); }, sessao(MOTORISTA, "driver"));
  const m = await cm.newPage(); await m.goto(`${BASE}/driver/trips`); await m.getByText("Cliente Do Motorista").first().waitFor();
  await abrirCartao(cartao(m, "Cliente Do Motorista")); await m.waitForTimeout(800);
  assert.equal(await m.getByTestId("marcar-volta").count(), 0); assert.ok(!/marcar volta/i.test(await m.locator("body").innerText()));
  await m.goto(`${BASE}/admin/trips`); await m.waitForURL(/\/(login|driver)/); assert.equal(await m.getByTestId("marcar-volta").count(), 0);
  assert.equal(s.pedidos.length, 0, "nada saiu do aparelho do motorista");
  assert.equal(s.volta({ cracha: cracha(MOTORISTA, "driver"), idPedido: "pedido-0002" }).motivo, "so_gestao");
  await cm.close();
});
