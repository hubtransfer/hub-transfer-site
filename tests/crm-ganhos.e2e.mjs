// 22/12: o quadro dos ganhos no CRM e o aviso «A sua sessão acabou» no painel e no portal (iPhone e computador). Tudo falso e inventado.
// Antes: npm run build. Correr: node --test tests/crm-ganhos.e2e.mjs · Capturas (opcional): CRM_CAPTURAS=pasta
import "./apoio/rede-fechada-browser.mjs";
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { chromium, webkit, devices } from "playwright";

const D = Number(process.env.PORTA_MAIS) || 0, PORTA = 3137 + D, PB = 3237 + D, BASE = `http://127.0.0.1:${PORTA}`, CAPTURAS = process.env.CRM_CAPTURAS || "";
const HOJE = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Lisbon" }).format(new Date());
const maisInfo = async (page) => { const b = page.locator('[data-testid="resumo-mais"][aria-expanded="false"]:visible'); if (await b.count()) await b.click(); }; // no telemóvel o resto abre com um toque
const daqui = (n) => new Date(Date.parse(`${HOJE}T12:00:00Z`) + n * 86400e3).toISOString().slice(0, 10);
const cli = { ref: "C-101", nome: "Marta", lingua: "PT", telefone: "351910010000", viagens: 1, ultimaViagem: `${daqui(-1)} 09:00`, canal: "DIRECTO", tipoViagem: "PARTIDA", viagemEm: `${daqui(-1)} 09:00`, etiqueta: "QUENTE", nota: null, notaEm: "", motivo: "", produtos: [], ultimasOfertas: [], ultimaChamada: "", resultadoChamada: "", ligarEm: "", aSeguir: { ofertas: [], presente: { pct: 10 } } };
const meta = (o) => ({ meta: 10, feitas: 0, faltam: 10, premio: 10, ganho: 0, ...o });
const lista = [
  { id: "V-1", tipo: "transfer", nome: "Transfer", comissao: 2, contaMeta: true, conta: 1, motivoMeta: "" },
  { id: "V-5", tipo: "jantar", nome: "Jantar ida e volta", comissao: 4, contaMeta: true, conta: 2, motivoMeta: "" },
  { id: "V-6", tipo: "mesa", nome: "Marcação de mesa", comissao: 0, contaMeta: false, conta: 0, motivoMeta: "outro_tipo" },
  { id: "V-2", tipo: "transfer", nome: "Transfer", comissao: 2, contaMeta: false, motivoMeta: "desconto" },
  { id: "V-3", tipo: "passeio", nome: "Passeio · 2 pessoas", comissao: 10, contaMeta: false, motivoMeta: "outro_tipo" },
  { id: "V-4", tipo: "jantar", nome: "Jantar só ida", comissao: null, contaMeta: false, motivoMeta: "por_definir" },
];
const pessoa = (nome, o = {}) => ({ nome, hoje: { dia: HOJE, ganho: 14, comissoes: 14, premio: 0, vendas: 4, meta: meta({ feitas: 1, faltam: 9 }), lista, ...o }, mes: { mes: HOJE.slice(0, 7), ganho: 24, comissoes: 24, premiosDia: 0, diasComPremio: [], premioMes: 0, vendas: 9, meta: meta({ feitas: 1, faltam: 9, premio: 75 }) }, porDefinir: [{ chave: "COM_JANTAR_SO_IDA", nome: "Jantar só ida", vendas: 1 }] });
const certo = () => ({ ok: true, dia: HOJE, moeda: "EUR", admin: false, configurado: true, ...pessoa("Rita") });
let B;
const repor = () => { B = { ganhos: certo(), msGanhos: 0, n: 0, pago: false, acoes: [] }; };
repor();
function crm(p) {
  const venda = { id: "V-0009", estado: B.pago ? "paga" : "espera", servico: "PASSEIO_SINTRA", resumo: "Venda inventada", sugerido: 159, valor: 159, desconto: 0, aprovadoPor: "", carrinho: "", pagamento: "", enviado: false, reenvios: 2 };
  switch (p.action) {
    case "crmEntrar": return { ok: true, cracha: "cracha-falso", nome: "Rita", expiraEm: new Date(Date.now() + 3.6e6).toISOString() };
    case "crmFila": return { ok: true, hoje: HOJE, dia: HOJE, modo: "fila", total: 1, mostrados: 1, foraDaFila: {}, clientes: [cli], seguinte: null, feitas: [] };
    case "crmCliente": return { ok: true, cliente: cli, ficha: {}, naFila: true, eventos: [] };
    case "crmVendaServicos": return { ok: true, servicos: [["TRANSFER", "Transfer", 1, true], ["PASSEIO_SINTRA", "Passeio a Sintra", 1, false]].map(([codigo, nome, viagens, transfer]) => ({ codigo, nome, viagens, transfer })), descontoMax: 15, admin: false, ensaio: false, falta: [], modos: { VIAGEM: "age" }, envio: "age" };
    case "crmVendaCotar": return { ok: true, sugerido: 159, regra: "tabela", viatura: "MPV", descontoMax: 15, admin: false, valor: 159, desconto: 0, precisaAprovacao: false, motivoAprovacao: "", horaRecolhaSugerida: "", erros: [], avisos: [] };
    case "crmVendaCriar": case "crmVendaEstado": return { ok: true, venda };
    case "crmGanhos": B.n++; return B.ganhos;
  }
  return { ok: true };
}
let site, back;
before(async () => {
  back = createServer((req, res) => {
    let b = "";
    req.on("data", (c) => (b += c));
    req.on("end", async () => {
      let p = {};
      try { p = JSON.parse(b); } catch { /* nada */ }
      B.acoes.push(p);
      if (p.action === "crmGanhos" && B.msGanhos) await new Promise((r) => setTimeout(r, B.msGanhos));
      res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify(crm(p)));
    });
  });
  await new Promise((r) => back.listen(PB, "127.0.0.1", r));
  site = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(PORTA), "-H", "127.0.0.1"], { stdio: "ignore", env: { ...process.env, GAS_WEBAPP_URL: `http://127.0.0.1:${PB}/exec`, CRM_LINK_SEGREDO: "", STRIPE_SECRET_KEY: "", GEMINI_API_KEY: "" } });
  for (let i = 0; i < 200; i++) { try { if ((await fetch(`${BASE}/login`)).ok) return; } catch { /* a arrancar */ } await new Promise((r) => setTimeout(r, 300)); }
  throw new Error("o site não arrancou");
});
after(() => { site?.kill(); back?.close(); back?.closeAllConnections(); });

for (const [nome, motor, opcoes] of [["iphone", webkit, devices["iPhone 13"]], ["computador", chromium, { viewport: { width: 1280, height: 860 } }]]) {
  const foto = async (page, n) => {
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), "sem deslize horizontal");
    if (CAPTURAS) { await page.waitForTimeout(400); await page.screenshot({ path: `${CAPTURAS}/${nome}-${n}.png` }); }
  };
  test(`ganhos · ${nome}`, async (t) => {
    const browser = await motor.launch();
    const caso = (titulo, prepara, f) => t.test(titulo, async () => {
      repor(); prepara?.();
      const page = await (await browser.newContext(opcoes)).newPage();
      page.setDefaultTimeout(10_000);
      await page.route(/googleapis|script\.google/, (r) => r.abort());
      await page.goto(`${BASE}/assistente`);
      await page.getByTestId("codigo").fill("ABCD-EFGH-JKLM");
      await page.getByTestId("entrar").click();
      const g = (id) => page.locator(`[data-testid="${id}"]:visible`);
      const texto = async (id, re) => { for (let i = 0; i < 80 && !re.test((await g(id).innerText().catch(() => "")).replace(/\s+/g, " ")); i++) await page.waitForTimeout(100); assert.match((await g(id).innerText()).replace(/\s+/g, " "), re); };
      await g("lista").waitFor();
      try { await f({ page, g, texto }); } finally { await page.context().close(); }
    });
    try {
      await caso("o quadro: hoje, o que falta para o prémio, o mês; ao tocar, as vendas e porque não contam", () => { B.msGanhos = 1500; }, async ({ page, g, texto }) => {
        const altura = async () => Math.round((await g("ganhos").boundingBox()).height);
        const antes = await altura(); // a fila já está à vista e os ganhos ainda não chegaram
        await texto("ganho-premio", /A ver os ganhos/);
        await texto("ganho-hoje", /^14 €$/);
        assert.equal(await altura(), antes, "ao chegar, não empurra o resto");
        await texto("ganho-premio", /Faltam 9 trajetos para ganhar \+10 €/);
        await maisInfo(page);
        await texto("ganhos", /14 €.*Este mês: 24 €.*Passeios: 1 de 10 \(\+75 €\).*Ver as vendas de hoje \(6\)/);
        assert.deepEqual(B.acoes.find((x) => x.action === "crmGanhos"), { action: "crmGanhos", cracha: "cracha-falso" });
        await foto(page, "1-ganhos");
        await g("ganhos-abrir").click();
        await texto("ganhos-lista", /Transfer Conta 1 2 €.*Jantar ida e volta Conta 2 4 €.*Marcação de mesa Não conta para o prémio do dia 0 €.*Com desconto: não conta para o prémio.*Não conta para o prémio do dia 10 €.*Jantar só ida Comissão por definir por definir.*Por definir: Jantar só ida \(1\).*Conta quando o cliente paga. O dia é o da venda. A ida e volta conta 2/);
        await foto(page, "2-ganhos-aberto");
        assert.equal(await g("ganhos").count(), 1, "sempre à vista");
      });
      await caso("prémio ganho", () => { B.ganhos = { ...certo(), ...pessoa("Rita", { ganho: 30, comissoes: 20, premio: 10, meta: meta({ feitas: 10, faltam: 0, ganho: 10 }) }) }; }, async ({ page, texto }) => {
        await texto("ganho-premio", /Meta batida! Prémio de 10 € ganho/);
        await maisInfo(page);
        await page.locator('[data-testid="ganhos-abrir"]:visible').click();
        await texto("ganhos", /20 € de comissões \+ 10 € de prémio/);
        await foto(page, "3-ganhos-premio");
      });
      await caso("a folha ainda não existe → mensagem simples, sem 0 € nem erro", () => { B.ganhos = { ...certo(), configurado: false }; }, async ({ page, g, texto }) => {
        await texto("ganhos-por-configurar", /Comissões por configurar/);
        assert.doesNotMatch(await g("ganhos").innerText(), /€/);
        await foto(page, "4-ganhos-por-configurar");
      });
      await caso("o HUB-Central ainda não conhece os ganhos → sem quadro, e a fila igual", () => { B.ganhos = { ok: false, motivo: "acao_desconhecida" }; }, async ({ page, g }) => {
        await g("ganhos").waitFor({ state: "detached" });
        assert.equal(await g("lista").count(), 1);
        assert.equal(await page.getByRole("alert").filter({ hasText: /ganho/i }).count(), 0);
      });
      await caso("uma venda paga → pede outra vez; se falhar, fica o último valor", null, async ({ page, g, texto }) => {
        await texto("ganho-hoje", /^14 €$/);
        await page.locator('[data-testid="item-lista"]:has([data-testid="a-seguir"]):visible').getByTestId("abrir-cliente").click();
        await g("fazer-orcamento").click();
        await g("tipo-passeio").click();
        await g("opcao-PASSEIO_SINTRA").click();
        await g("lugar-origem").fill("Hotel Exemplo, Lisboa");
        await g("venda-data").fill(daqui(10));
        await g("venda-hora").selectOption("09:00");
        await g("venda-confirmar").click();
        await g("venda-estado").waitFor();
        const n = B.n;
        assert.equal(n, 1, "sem venda paga não volta a pedir antes dos 2 minutos");
        B.ganhos = { ...certo(), ...pessoa("Rita", { ganho: 24, comissoes: 24 }) };
        B.pago = true;
        for (let i = 0; i < 150 && B.n === n; i++) await new Promise((r) => setTimeout(r, 100));
        assert.equal(B.n, n + 1);
        await texto("faixa-meta", /^24 €/);
        B.ganhos = { ok: false, motivo: "rede" };
        for (let i = 0; i < 230 && B.n === n + 1; i++) await new Promise((r) => setTimeout(r, 100));
        assert.equal(B.n, n + 2);
        await new Promise((r) => setTimeout(r, 300));
        await texto("faixa-meta", /^24 €/);
      });
      await caso("o Junior (admin) vê a tabela das assistentes", () => { B.ganhos = { ok: true, dia: HOJE, moeda: "EUR", admin: true, configurado: true, pessoas: [pessoa("Assistente Um"), pessoa("Assistente Dois", { ganho: 30, meta: meta({ faltam: 0, ganho: 10 }) })] }; }, async ({ page, texto }) => {
        if (nome === "iphone") await texto("ganhos-equipa-curto", /Assistente Um 14 €.*Assistente Dois 30 €/);
        await maisInfo(page);
        await texto("ganhos-equipa", /Assistente Um.*14 € 9 24 €.*Assistente Dois.*30 € Ganho 24 €/);
        await foto(page, "5-ganhos-admin");
      });
    } finally { await browser.close(); }
  });

  test(`sessão acabada · ${nome}`, async (t) => {
    const browser = await motor.launch();
    /** papel null = ninguém entrou; r(accao) = a resposta do HUB-Central (null = a boa) */
    const abrir = async (sessao, caminho, r) => {
      const ctx = await browser.newContext(opcoes), pedidos = [];
      await ctx.route(/script\.google(usercontent)?\.com/, (route) => {
        const a = new URL(route.request().url()).searchParams.get("action");
        pedidos.push(a);
        const boa = a === "viagens" ? { viagens: [] } : a === "motoristas" ? [{ name: "Motorista Teste" }] : a === "lastChange" ? { lastChange: "1" } : { success: true };
        return route.fulfill({ status: 200, contentType: "application/json", headers: { "Access-Control-Allow-Origin": "*" }, body: JSON.stringify(r(a) || boa) });
      });
      await ctx.route("**/api/hotel", (route) => route.fulfill({ json: r("hotel") || { ok: true, reservas: [] } }));
      if (sessao) { const p0 = await ctx.newPage(); await p0.goto(`${BASE}/login`); await p0.evaluate((s) => localStorage.setItem("hub_session", JSON.stringify({ ...s, cracha: "falso", expiresAt: Date.now() + 3.6e6 })), sessao); await p0.close(); }
      const page = await ctx.newPage();
      page.setDefaultTimeout(10_000);
      await page.goto(BASE + caminho);
      return { page, pedidos, fim: () => ctx.close() };
    };
    const hojeNoPainel = (page) => page.locator("nav button, button").filter({ hasText: /^\s*(\S+\s+)?(Dia Completo|Hoje)\s*\d*\s*$/ }).locator("visible=true").last().click();
    const recusa = (motivo) => ({ ok: false, success: false, motivo });
    const GESTOR = { name: "Gestor Teste", role: "admin" }, HOTEL = { name: "Hotel Teste", role: "hotel", code: "TST" }, NOVO = { ...HOTEL, portalCentral: true, hotelCode: "TST" };
    const foiParaEntrada = async (page) => {
      await page.waitForURL(/\/login\?sessao=acabou/);
      assert.equal((await page.getByTestId("sessao-acabou").innerText()).trim(), "A sua sessão acabou. Entre outra vez.");
      assert.equal(await page.evaluate(() => localStorage.getItem("hub_session")), null);
    };
    try {
      await t.test("painel: a sessão acabou → a entrada, com o aviso", async () => {
        const { page, fim } = await abrir(GESTOR, "/admin/trips", () => recusa("sessao"));
        await foiParaEntrada(page);
        await foto(page, "6-sessao-acabou");
        await fim();
      });
      await t.test("painel: acaba a meio, com o ecrã aberto → a entrada", async () => {
        let mau = false;
        const { page, fim } = await abrir(GESTOR, "/admin/trips", (a) => (mau && a === "viagens" ? recusa("sessao") : null));
        await hojeNoPainel(page);
        await page.getByText("Nenhuma viagem para esta data").waitFor();
        mau = true;
        await page.evaluate(() => { for (const b of document.querySelectorAll("button")) if (/amanhã/i.test(b.textContent || "")) { b.click(); break; } });
        const foi = await page.waitForURL(/sessao=acabou/, { timeout: 4000 }).then(() => true, () => false);
        if (!foi) await page.waitForURL(/sessao=acabou/, { timeout: 35_000 }); // a atualização dos 30 s
        await foiParaEntrada(page);
        await fim();
      });
      await t.test("parceiros: a mesma coisa", async () => {
        const { page, fim } = await abrir(GESTOR, "/admin/partners", () => recusa("sessao"));
        await foiParaEntrada(page);
        await fim();
      });
      await t.test("painel: antes de entrar não se pede nada ao HUB-Central, e a entrada não mostra o aviso", async () => {
        for (const caminho of ["/admin/trips", "/admin/partners"]) {
          const { page, pedidos, fim } = await abrir(null, caminho, () => null);
          await page.waitForURL(/\/login$/);
          await page.waitForTimeout(500);
          assert.deepEqual(pedidos, []);
          assert.equal(await page.getByTestId("sessao-acabou").count(), 0);
          await fim();
        }
      });
      await t.test("painel: «Sem acesso», nunca uma lista vazia; a sessão fica", async () => {
        const { page, fim } = await abrir(GESTOR, "/admin/trips", (a) => (a === "viagens" ? recusa("outro_papel") : null));
        await page.getByTestId("sem-acesso").waitFor(); // já no separador com que o painel abre
        assert.equal(await page.getByText(/Nenhuma viagem/).count(), 0);
        await hojeNoPainel(page);
        await page.getByTestId("sem-acesso").waitFor();
        assert.equal(await page.getByText(/Nenhuma viagem/).count(), 0);
        assert.match(page.url(), /admin\/trips/);
        await foto(page, "7-sem-acesso");
        await fim();
      });
      await t.test("portal antigo e portal novo do hotel: a sessão acabou → a entrada", async () => {
        const antigo = await abrir(HOTEL, "/portal", () => recusa("sessao"));
        await foiParaEntrada(antigo.page);
        await antigo.fim();
        const novo = await abrir(NOVO, "/portal", (a) => (a === "hotel" ? { ok: false, motivo: "cracha" } : null));
        await foiParaEntrada(novo.page);
        await novo.fim();
      });
      await t.test("portal do hotel: no LIVE, «Sem acesso»", async () => {
        const { page, fim } = await abrir(NOVO, "/portal", (a) => (a === "viagens" ? recusa("outro_papel") : null));
        await page.getByRole("button", { name: /LIVE/ }).click();
        await page.getByTestId("sem-acesso").waitFor();
        assert.match(page.url(), /portal/);
        await foto(page, "8-portal-sem-acesso");
        await fim();
      });
    } finally { await browser.close(); }
  });
}
