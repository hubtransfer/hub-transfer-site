// 26/12: «Em chamada com…», a lista do vendedor (dias do servidor, sem limite de clientes) e a «Equipa» só para ver.
// HUB-Central FALSO, clientes inventados; nenhuma chamada sai. Antes: npm run build.
// Correr: TELEMOVEL=iphone|android|computador PORTA=3172 node --import ./tests/apoio/resolver-ts.mjs --test tests/crm-vendedor.e2e.mjs · Capturas: CRM_CAPTURAS=pasta
import "./apoio/rede-fechada-browser.mjs";
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { chromium, webkit, devices } from "playwright";

const QUAL = process.env.TELEMOVEL || "iphone", PORTA = Number(process.env.PORTA) || 3172, PB = PORTA + 100, BASE = `http://127.0.0.1:${PORTA}`, CAPTURAS = process.env.CRM_CAPTURAS || "";
const [motor, ap] = { iphone: [webkit, devices["iPhone 13"]], android: [chromium, devices["Pixel 7"]], computador: [chromium, { viewport: { width: 1280, height: 860 } }] }[QUAL];
const { defaultBrowserType, ...opcoes } = ap; void defaultBrowserType;
const HOJE = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Lisbon" }).format(new Date());
const daqui = (n) => new Date(Date.parse(`${HOJE}T12:00:00Z`) + n * 86400e3).toISOString().slice(0, 10);
const curto = (d) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const NOMES = ["Marta Inventada", "Bruno Exemplo", "Rosa Inventada", "Hans Exemplo", "Clara Exemplo"];
const TODOS = Array.from({ length: 230 }, (_, i) => ({ ref: `C-${1001 + i}`, nome: NOMES[i] || `Cliente${i} Exemplo`, lingua: "PT", telefone: `3519100${String(10001 + i)}`, viagens: 1, ultimaViagem: `${daqui(-(i % 3))} 09:00`, canal: "DIRECTO", tipoViagem: "CHEGADA", viagemEm: `${daqui(-(i % 3))} 09:00`, etiqueta: "QUENTE", nota: 5, notaEm: "", motivo: "", produtos: [], ultimasOfertas: [], ultimaChamada: "", resultadoChamada: "", ligarEm: "", aSeguir: { ofertas: [], presente: { pct: 10 } } }));
const quem = (com = "Vendedor 2", restaS = 840) => ({ com, ate: `${HOJE} 15:30`, restaS, message: `Em chamada com ${com}` });
let B;
const repor = (o) => { B = { pedidos: [], papel: "assistente", quantos: 5, dias: 3, marcas: {}, reservas: null, reservar: null, ms: 0, equipa: "ligada", feitas: [], ...o }; };
repor();
const SEM = { ok: false, motivo: "acao_desconhecida" };
function crm(p) {
  const v = B.papel === "vendedor", desde = daqui(1 - B.dias), limite = v ? { limite: { dias: B.dias, desde } } : {};
  const com = (c) => ({ ...c, ...(B.marcas[c.ref] ? { emChamada: B.marcas[c.ref] } : {}) });
  switch (p.action) {
    case "crmEntrar": return { ok: true, papel: B.papel, cracha: "cracha-falso", nome: v ? "Vendedor 2" : "Rita", expiraEm: new Date(Date.now() + 3.6e6).toISOString() };
    case "crmFila": {
      if (p.dia && p.dia !== HOJE) {
        if (v && p.dia < desde) return { ok: false, motivo: "dia_fora_do_limite", message: `Só pode ver as viagens desde ${curto(desde)}.` };
        const l = TODOS.slice(0, B.quantos).filter((c) => c.viagemEm.startsWith(p.dia));
        return { ok: true, hoje: HOJE, dia: p.dia, modo: "dia", total: l.length, mostrados: l.length, foraDaFila: {}, clientes: l.map(com), seguinte: null, ...limite };
      }
      const l = TODOS.slice(0, B.quantos).filter((c) => !B.feitas.some((f) => f.ref === c.ref)), i = Number(p.desde) || 0, n = v ? 200 : Number(p.max) || 50, pag = l.slice(i, i + n);
      return { ok: true, hoje: HOJE, dia: HOJE, modo: "fila", total: l.length, mostrados: pag.length, porEntrar: 0, tarefas: [], foraDaFila: v ? {} : { STOP: 2 }, clientes: pag.map(com), seguinte: i + n < l.length ? i + n : null, ...(i ? {} : { feitas: B.feitas }), resumo: { chamadas: 4, faltam: 26, meta: 30, atendidas: 2, vendasHoje: 1, vendasSemana: 3, googlePedidas: 0, googleFeitas: 0 }, ...limite };
    }
    case "crmReservar": return p.largar ? { ok: true, largada: true } : B.reservar === "antigo" ? SEM : B.reservar || { ok: true, reservado: true, minutos: 15, ate: `${HOJE} 15:30` };
    case "crmReservas": return B.reservas ? { ok: true, reservas: B.reservas } : SEM;
    case "crmRegistar": B.feitas.push({ ...TODOS.find((c) => c.ref === p.ref), ultimaChamada: `${HOJE} 12:00`, resultadoChamada: p.resultado }); return { ok: true, etiqueta: "QUENTE" };
    case "crmCliente": return { ok: true, cliente: com(TODOS.find((c) => c.ref === p.ref) || TODOS[0]), ficha: {}, naFila: true, eventos: [] };
    case "crmVendaServicos": return { ok: true, descontoMax: 15, admin: false, ensaio: false, falta: [], modos: { VIAGEM: "age" }, envio: "age", servicos: [{ codigo: "TRANSFER", nome: "Transfer", viagens: 1, transfer: true }] };
    case "reservaAEquipa": return p.equipa && v ? { ok: false, estado: "so_ver", message: "Pode ver a equipa, mas não mudar." } : { ok: true, equipa: B.equipa, volta: null, mudouPor: "Exemplo", mudouEm: `${HOJE}T09:00:00Z`, espera: 1, prioridade: 0, ...(v ? { soVer: true } : {}) };
    case "crmGanhos": { const m = { meta: 10, feitas: 3, faltam: 7, premio: 10, ganho: 0 }; return { ok: true, dia: HOJE, moeda: "EUR", admin: false, configurado: true, nome: "Rita", porDefinir: [], hoje: { dia: HOJE, ganho: 0, comissoes: 0, premio: 0, vendas: 0, meta: m, lista: [] }, mes: { mes: HOJE.slice(0, 7), ganho: 0, comissoes: 0, premiosDia: 0, diasComPremio: [], premioMes: 0, vendas: 0, meta: m } }; }
  }
  return { ok: true };
}
let site, back, browser;
before(async () => {
  back = createServer((req, res) => {
    let b = "";
    req.on("data", (c) => (b += c));
    req.on("end", async () => {
      let p = {};
      try { p = JSON.parse(b); } catch { /* nada */ }
      const eu = B, r = crm(p);
      eu.pedidos.push(p);
      if (p.action === "crmReservar" && !p.largar && eu.ms) await espera(eu.ms);
      res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify(r));
    });
  });
  await new Promise((r) => back.listen(PB, "127.0.0.1", r));
  site = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(PORTA), "-H", "127.0.0.1", "--keepAliveTimeout", "70000"], { stdio: "ignore", env: { ...process.env, GAS_WEBAPP_URL: `http://127.0.0.1:${PB}/exec`, CRM_LINK_SEGREDO: "", STRIPE_SECRET_KEY: "", GEMINI_API_KEY: "" } });
  for (let i = 0; i < 200; i++) { try { if ((await fetch(`${BASE}/assistente`)).ok) break; } catch { /* a arrancar */ } await espera(300); }
  browser = await motor.launch();
});
after(async () => { await browser?.close(); site?.kill(); back?.close(); back?.closeAllConnections(); });

let T;
const caso = (titulo, estado, f) => T.test(`${QUAL} · ${titulo}`, async () => {
  repor(estado);
  const ctx = await browser.newContext(opcoes), page = await ctx.newPage(), erros = [];
  page.setDefaultTimeout(12_000);
  page.on("pageerror", (e) => erros.push(e.message));
  await page.route(/googleapis|script\.google/, (r) => r.abort());
  // as chamadas que o telemóvel abriria: os toques em «tel:» que ninguém travou (e aqui param)
  await page.addInitScript(() => {
    window.__tel = [];
    window.addEventListener("click", (e) => { const a = e.target.closest?.('a[href^="tel:"]'); if (a && !e.defaultPrevented) { window.__tel.push(a.getAttribute("href")); e.preventDefault(); } });
  });
  try {
    await page.goto(`${BASE}/assistente`);
    await page.getByTestId("codigo").fill("ABCD-EFGH-JKLM");
    await page.getByTestId("entrar").click();
    const g = (id) => page.locator(`[data-testid="${id}"]:visible`);
    const linha = (ref) => page.locator(`[data-testid="item-lista"][data-ref="${ref}"]`);
    const foto = async (n, inteira = false) => {
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), "sem deslize horizontal");
      if (CAPTURAS && QUAL !== "android") { await espera(400); await page.screenshot({ path: `${CAPTURAS}/${QUAL}-${n}.png`, fullPage: inteira }); }
    };
    const tel = () => page.evaluate(() => window.__tel);
    const reservas = () => B.pedidos.filter((p) => p.action === "crmReservar" && !p.largar);
    const voltarAPagina = () => page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    await g("lista").waitFor();
    await f({ page, g, linha, foto, tel, reservas, voltarAPagina });
    assert.deepEqual(erros, []);
  } finally { await ctx.close(); }
});

test(`vendedor e em chamada · ${QUAL}`, async (t) => {
T = t;
await caso("livre: reserva primeiro e só depois abre a chamada; dois toques são um pedido", { ms: 900 }, async ({ page, g, linha, tel, reservas, foto }) => {
  const b = linha("C-1001").getByTestId("ligar");
  await b.evaluate((e) => { e.click(); e.click(); });
  await b.filter({ hasText: "A reservar…" }).waitFor();
  await linha("C-1002").getByTestId("ligar").click({ force: true });
  assert.deepEqual(await tel(), [], "ainda não abriu");
  await foto("5-a-reservar");
  await page.locator('[data-testid="proxima"][data-ref="C-1001"]:visible').waitFor();
  assert.deepEqual(await tel(), ["tel:+351910010001"]);
  assert.equal(reservas().length, 1);
  assert.equal(await g("aviso-ligar").count(), 0);
  // o segundo toque (se o telemóvel travou a chamada) é um link normal: abre logo e renova por trás
  await g("segundo-toque").waitFor();
  await g("ligar").filter({ hasText: "Ligar agora" }).click();
  assert.equal((await tel()).length, 2, "abriu sem esperar");
  assert.equal(await g("segundo-toque").count(), 0);
  await espera(1200);
  assert.equal(reservas().length, 2, "renovou");
});
await caso("«Foi engano» larga a reserva", {}, async ({ g, linha, reservas }) => {
  await linha("C-1001").getByTestId("ligar").click();
  await g("largar").click();
  await espera(400);
  assert.deepEqual(B.pedidos.filter((p) => p.largar).map((p) => p.ref), ["C-1001"]);
  assert.equal(await g("largar").count(), 0);
  await g("ligar").click();
  await g("largar").waitFor();
  assert.equal(reservas().length, 2, "ligar outra vez reserva outra vez");
});
await caso("reservado por outra pessoa: não abre e mostra o nome; acaba o tempo e volta o «Ligar»", { reservar: { ok: false, motivo: "em_chamada", message: "Em chamada com Vendedor 2", emChamada: quem("Vendedor 2", 4) } }, async ({ g, linha, tel }) => {
  await linha("C-1002").getByTestId("ligar").click();
  assert.equal(await linha("C-1002").getByTestId("em-chamada").innerText(), "Em chamada com Vendedor 2");
  assert.equal(await linha("C-1002").getByTestId("ligar").count(), 0);
  assert.equal(await g("lista").count(), 1, "fica na lista");
  assert.deepEqual(await tel(), []);
  await linha("C-1002").getByTestId("ligar").waitFor({ timeout: 6000 });
});
await caso("as marcas vêm na lista e no cartão, e o crmReservas substitui-as todas", { marcas: { "C-1002": quem("Vendedor 2"), "C-1003": quem("Maria Bartolomeu Exemplo Comprid") }, reservas: [{ ref: "C-1004", ...quem("Junior Exemplo") }] }, async ({ page, g, linha, foto, voltarAPagina, tel }) => {
  await linha("C-1002").getByTestId("em-chamada").waitFor();
  await linha("C-1003").getByTestId("em-chamada").waitFor();
  for (const ref of ["C-1002", "C-1003"]) {
    const [q, m] = [await linha(ref).getByTestId("quando-viagem").boundingBox(), await linha(ref).getByTestId("em-chamada").boundingBox()];
    assert.ok(q.x + q.width <= m.x || q.y + q.height <= m.y, `${ref}: um nome comprido não tapa a viagem`);
    assert.ok(await linha(ref).getByTestId("em-chamada").evaluate((e) => e.scrollHeight <= e.clientHeight + 1), `${ref}: o texto cabe`);
  }
  await foto("3-em-chamada-lista");
  await linha("C-1002").getByTestId("abrir-cliente").click();
  await page.locator('[data-testid="proxima"][data-ref="C-1002"]:visible').waitFor();
  assert.equal(await g("em-chamada").innerText(), "Em chamada com Vendedor 2");
  assert.equal(await g("ligar").count(), 0);
  await foto("4-em-chamada-cartao");
  await voltarAPagina();
  await g("ligar").waitFor();
  await g("voltar").click();
  assert.equal(await linha("C-1004").getByTestId("em-chamada").innerText(), "Em chamada com Junior Exemplo");
  assert.equal(await g("em-chamada").count(), 1);
  assert.deepEqual(await tel(), []);
});
await caso("servidor antigo ou ocupado: a chamada abre na mesma, com o aviso", { reservar: "antigo" }, async ({ g, linha, tel, voltarAPagina, foto }) => {
  await linha("C-1001").getByTestId("ligar").click();
  await g("aviso-ligar").waitFor();
  assert.equal(await g("aviso-ligar").innerText(), "Não foi possível confirmar se há outra pessoa a ligar");
  assert.equal((await tel()).length, 1);
  assert.equal(await g("largar").count(), 0, "nada para largar");
  await foto("6-sem-confirmar");
  for (let i = 0; i < 3; i++) { await voltarAPagina(); await espera(200); }
  assert.equal(B.pedidos.filter((p) => p.action === "crmReservas").length, 1, "não insiste com um servidor antigo");
});
await caso("sem rede: a chamada abre na mesma, com o aviso", {}, async ({ page, g, linha, tel }) => {
  await page.route("**/api/assistente", (r) => (r.request().postData().includes("crmReservar") ? r.abort() : r.fallback()));
  await linha("C-1001").getByTestId("ligar").click();
  await g("aviso-ligar").waitFor();
  assert.equal((await tel()).length, 1);
});
await caso("mais de 6 s: abre com o aviso; a resposta atrasada ainda marca o cartão", { ms: 8000, reservar: { ok: false, motivo: "em_chamada", message: "Em chamada com Vendedor 2", emChamada: quem() } }, async ({ g, linha, tel }) => {
  const t = Date.now();
  await linha("C-1001").getByTestId("ligar").click();
  await g("aviso-ligar").waitFor();
  assert.ok(Date.now() - t >= 5900 && Date.now() - t < 7800);
  assert.equal((await tel()).length, 1);
  await g("em-chamada").waitFor();
});
await caso("mudou de ecrã durante a espera: não abre a chamada e larga o cliente", { ms: 1200 }, async ({ page, linha, tel }) => {
  await linha("C-1001").getByTestId("ligar").click();
  await linha("C-1003").getByTestId("abrir-cliente").click();
  await page.locator('[data-testid="proxima"][data-ref="C-1003"]:visible').waitFor();
  await espera(1800);
  assert.deepEqual(await tel(), []);
  assert.deepEqual(B.pedidos.filter((p) => p.largar).map((p) => p.ref), ["C-1001"]);
});
await caso("a sessão acabou: sai, sem abrir a chamada", { reservar: { ok: false, motivo: "cracha" } }, async ({ g, linha, tel }) => {
  await linha("C-1001").getByTestId("ligar").click();
  await g("codigo").waitFor();
  assert.deepEqual(await tel(), []);
});
await caso("«Ligar outra vez» nas Feitas também reserva; depois de registar, liga-se de novo com reserva", {}, async ({ g, linha, tel, reservas, page }) => {
  await linha("C-1001").getByTestId("ligar").click();
  await page.getByRole("button", { name: "Interessado" }).locator("visible=true").click();
  await g("gravar").click();
  await g("aba-feitas").click();
  await g("item-feita").getByTestId("ligar").click();
  await espera(500);
  assert.deepEqual(reservas().map((p) => p.ref), ["C-1001", "C-1001"]);
  assert.equal((await tel()).length, 2);
});
await caso("vendedor: a frase, todos os clientes e «Ver mais» acima de 200", { papel: "vendedor", quantos: 230 }, async ({ page, g, foto }) => {
  await g("frase-limite").waitFor();
  assert.equal(await g("frase-limite").innerText(), "Clientes com viagem nos últimos 3 dias, a contar com hoje.");
  assert.match(await g("aba-por-ligar").innerText(), /230/);
  assert.equal(await g("item-lista").count(), 200);
  await foto("1-lista-do-vendedor");
  assert.equal(await g("ver-mais").innerText(), "Ver mais");
  await g("ver-mais").scrollIntoViewIfNeeded();
  await foto("1b-ver-mais");
  await g("ver-mais").click();
  await page.waitForFunction(() => document.querySelectorAll('[data-testid="item-lista"]').length === 230);
  assert.equal(await g("ver-mais").count(), 0);
  assert.equal(await page.getByText("Fora da lista").count(), 0);
});
await caso("vendedor: o calendário começa em limite.desde (o número vem do servidor)", { papel: "vendedor", dias: 2 }, async ({ page, g, linha }) => {
  assert.equal(await g("frase-limite").innerText(), "Clientes com viagem nos últimos 2 dias, a contar com hoje.");
  const cal = page.getByTestId("dia-escolher"), antes = B.pedidos.filter((p) => p.dia).length;
  assert.equal(await cal.getAttribute("min"), daqui(-1));
  assert.ok(await g("dia-anteontem").isDisabled());
  await cal.evaluate((e, d) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(e, d); e.dispatchEvent(new Event("input", { bubbles: true })); }, daqui(-9));
  await g("aviso-dia").waitFor();
  assert.equal(await g("aviso-dia").innerText(), `Só pode ver as viagens desde ${curto(daqui(-1))}.`);
  assert.equal(B.pedidos.filter((p) => p.dia).length, antes, "nem pede ao servidor");
  await g("dia-ontem").click();
  await linha("C-1002").waitFor();
  assert.equal(await g("aviso-dia").count(), 0);
  assert.ok(await g("dia-anterior").isDisabled());
  assert.equal(await g("frase-limite").count(), 0);
});
await caso("vendedor: cliente fora da lista → a mensagem tal e qual, sem sair nem ligar", { papel: "vendedor", reservar: { ok: false, motivo: "fora_da_lista", message: "Este cliente não está na sua lista. Fale com o Junior." } }, async ({ g, linha, tel }) => {
  await linha("C-1001").getByTestId("ligar").click();
  assert.equal(await linha("C-1001").getByTestId("aviso-ligar").innerText(), "Este cliente não está na sua lista. Fale com o Junior.");
  assert.deepEqual(await tel(), []);
  assert.equal(await g("lista").count(), 1);
});
await caso("vendedor: «Equipa» só para ver", { papel: "vendedor" }, async ({ page, g, foto }) => {
  const b = page.getByRole("button", { name: /Equipa · Ligada/ });
  await b.waitFor();
  assert.ok(await b.isDisabled());
  await g("equipa-so-ver").waitFor();
  await b.click({ force: true });
  assert.equal(await page.locator("#equipa-volta").count(), 0);
  assert.ok(!B.pedidos.some((p) => p.action === "reservaAEquipa" && p.equipa));
  await foto("2-equipa-bloqueada");
  if (QUAL !== "computador") {
    await page.setViewportSize({ width: 320, height: 568 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), "cabe em 320");
    const [x, y] = [await b.boundingBox(), await g("resumo-mais").boundingBox()];
    assert.ok(x.x + x.width <= y.x || x.y + x.height <= y.y || y.y + y.height <= x.y, "«Equipa» e «Mais» não se tapam");
  }
  const r = await page.evaluate(() => fetch("/api/reserva/equipa", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ cracha: "cracha-falso", equipa: "desligada" }) }).then((x) => x.json()));
  assert.deepEqual(r, { ok: false, estado: "so_ver", message: "Pode ver a equipa, mas não mudar." });
});
await caso("assistente: tudo como antes (sem limite, «Ver mais 50», «Equipa» muda)", { quantos: 80 }, async ({ page, g }) => {
  assert.equal(await g("frase-limite").count(), 0);
  assert.equal(await g("ver-mais").innerText(), "Ver mais 50");
  assert.equal(await page.getByTestId("dia-escolher").getAttribute("min"), null);
  assert.equal(await g("equipa-so-ver").count(), 0);
  await page.getByText("Fora da lista").waitFor();
  await page.getByRole("button", { name: /Equipa · Ligada/ }).click();
  await page.locator("#equipa-volta").waitFor();
});
});
