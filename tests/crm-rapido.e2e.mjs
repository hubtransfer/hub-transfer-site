// 22/12: o CRM a responder na hora com um servidor LENTO (iPhone e computador). Backend e Stripe FALSOS; dados todos inventados; a viagem
// do orçamento é para daqui a 10 dias. Antes: npm run build. Correr: node --test tests/crm-rapido.e2e.mjs
import "./apoio/rede-fechada-browser.mjs";
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { chromium, webkit, devices } from "playwright";

const D = Number(process.env.PORTA_MAIS) || 0, PORTA = 3131 + D, PB = 3231 + D, BASE = `http://127.0.0.1:${PORTA}`, SEG = "segredo-inventado", LENTO = 2500, CAPTURAS = process.env.CRM_CAPTURAS || "";
const dorme = (ms) => new Promise((r) => setTimeout(r, ms));
const HOJE = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Lisbon" }).format(new Date());
const agoraLx = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Lisbon", dateStyle: "short", timeStyle: "short" }).format(new Date());
const daqui = (n) => { const d = new Date(`${HOJE}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const novo = (i) => ({ ref: `C-010${i}`, nome: ["Marta", "James", "Lucia", "Paul"][i - 1], lingua: "PT", telefone: `35191000010${i}`, viagens: 1, ultimaViagem: `${daqui(-1)} 09:00`, canal: "DIRECTO", tipoViagem: "CHEGADA", viagemEm: `${daqui(-1)} 09:00`,
  chegada: { em: `${daqui(-1)} 09:00`, destino: "Hotel Inventado, Lisboa", pessoas: 2 }, etiqueta: "QUENTE", nota: null, notaEm: "", motivo: "", produtos: [], ultimasOfertas: [], ultimaChamada: "", resultadoChamada: "", ligarEm: "", aSeguir: { ofertas: [], presente: { pct: 10 } } });

let B; // o estado do servidor falso
const repor = () => { B = { ms: 0, clientes: [1, 2, 3, 4].map(novo), feitas: new Map(), pedidos: [], registar: "ok", gravadas: [], paga: false, sessao: "" }; };
const bilhete = () => {
  const c = Buffer.from(JSON.stringify({ v: "V-0001", c: 2200, L: "PT", n: "Marta", nc: "Marta Inventada", t: "351910000101", s: "TRANSFER", d: `${daqui(10)} 10:30`, k: B.k || 0, x: 24, e: Date.now() + 1.8e6 })).toString("base64url");
  return `${c}.${createHmac("sha256", SEG).update(c, "utf8").digest("hex")}`;
};
const venda = (estado) => ({ id: "V-0001", estado, servico: "TRANSFER", resumo: "Transfer inventado", sugerido: 22, valor: 22, desconto: 0, aprovadoPor: "", carrinho: "", pagamento: "", enviado: false, reenvios: 2 });
function crm(p) {
  if (p.action === "crmEntrar") return { ok: true, cracha: "cracha-falso", nome: "Rita", expiraEm: new Date(Date.now() + 3.6e6).toISOString() };
  if (p.action === "crmFila") { const l = B.clientes.filter((c) => !B.feitas.has(c.ref)); return { ok: true, hoje: HOJE, dia: HOJE, modo: "fila", total: l.length, mostrados: l.length, foraDaFila: {}, clientes: l, seguinte: null, feitas: [] }; }
  if (p.action === "crmCliente") return { ok: true, cliente: { ...B.clientes.find((c) => c.ref === p.ref), ...(B.feitas.get(p.ref) || {}) }, ficha: {}, naFila: true, eventos: [{ quando: `${daqui(-1)} 09:00`, viagem: "", tipo: "NO_LOCAL", produto: "", resultado: "", quem: "sistema", resumo: "" }] };
  if (p.action === "crmRegistar") {
    if (B.registar === "recusa") return { ok: false, motivo: "resultado_invalido", message: "Resultado inválido." };
    B.feitas.set(p.ref, { ultimaChamada: agoraLx(), resultadoChamada: p.resultado });
    B.gravadas.push(p);
    if (B.registar === "perde") return null; // gravou, mas a resposta perdeu-se
    return { ok: true, etiqueta: "QUENTE", link: null, avisos: [] };
  }
  if (p.action === "crmVendaServicos") return { ok: true, servicos: [{ codigo: "TRANSFER", nome: "Transfer", viagens: 1, transfer: true }], descontoMax: 15, admin: false, ensaio: false, falta: [], modos: { VIAGEM: "age" }, envio: "age" };
  if (p.action === "crmVendaCotar") return { ok: true, sugerido: 22, regra: "tabela", viatura: "MPV", descontoMax: 15, admin: false, valor: 22, desconto: 0, precisaAprovacao: false, motivoAprovacao: "", erros: [], avisos: [] };
  if (p.action === "crmVendaCriar") return { ok: true, bilhete: bilhete(), venda: venda("aprovada"), precisaAprovacao: false };
  if (p.action === "crmVendaEstado") return { ok: true, bilhete: bilhete(), venda: venda(B.paga ? "paga" : "link"), pago: B.paga };
  return { ok: true };
}

let site, back;
before(async () => {
  repor();
  back = createServer((req, res) => {
    let b = "";
    req.on("data", (c) => (b += c));
    req.on("end", async () => {
      let p = {};
      try { p = JSON.parse(b); } catch { /* nada */ }
      const estado = B;
      estado.pedidos.push(p);
      if (estado.ms) await dorme(estado.ms);
      const r = estado === B ? crm(p) : { ok: true };
      if (r === null) return res.writeHead(200).end("<html>erro</html>");
      res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify(r));
    });
  });
  await new Promise((r) => back.listen(PB, "127.0.0.1", r));
  site = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(PORTA), "-H", "127.0.0.1"], { stdio: "ignore",
    env: { ...process.env, GAS_WEBAPP_URL: `http://127.0.0.1:${PB}/exec`, CRM_LINK_SEGREDO: SEG, STRIPE_SECRET_KEY: "rk_test_falsa", HIBRIDO_PAGAR_SEGREDO: "x", STRIPE_FALSA: "1", STRIPE_FALSA_MS: "200", NODE_OPTIONS: "--import ./tests/apoio/stripe-falsa.mjs" } });
  for (let i = 0; i < 200; i++) { try { if ((await fetch(`${BASE}/assistente`)).ok) return; } catch { /* a arrancar */ } await dorme(300); }
  throw new Error("o site não arrancou");
});
after(() => { site?.kill(); back?.close(); back?.closeAllConnections(); });

for (const [nome, motor, opcoes] of [["iphone", webkit, { ...devices["iPhone 13"] }], ["computador", chromium, { viewport: { width: 1280, height: 860 } }]]) {
  test(`CRM rápido com o servidor lento · ${nome}`, async (t) => {
    const browser = await motor.launch();
    const abrir = async () => {
      repor();
      const page = await (await browser.newContext(opcoes)).newPage();
      page.getByTestId = (id) => page.locator(`[data-testid="${id}"]:visible`); // 22/12: os cartões em que já se mexeu ficam escondidos
      page.setDefaultTimeout(15_000);
      await page.route(/script\.google|googleapis/, (r) => r.abort());
      await page.goto(`${BASE}/assistente`);
      await page.getByTestId("codigo").fill("ABCD-EFGH-JKLM");
      await page.getByTestId("entrar").click();
      await abreSeguinte(page, "C-0101");
      return page;
    };
    // 22/12: o início é a lista; o cliente marcado «a seguir» abre com um toque
    const marcado = (page, ref) => page.locator(`[data-testid="item-lista"][data-ref="${ref}"]:has([data-testid="a-seguir"])`);
    const abreSeguinte = async (page, ref) => { await marcado(page, ref).locator('[data-testid="abrir-cliente"]').click(); await naFrente(page, ref); };
    const naFrente = (page, ref) => page.locator(`[data-testid="proxima"][data-ref="${ref}"]`).waitFor();
    /** Até 1 s, contado no próprio ecrã. */
    const depressa = async (o, f) => { const t0 = Date.now(); await f(); const ms = Date.now() - t0; assert.ok(ms < 1000, `${o}: ${ms} ms`); };
    const semDeslize = async (page) => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), "sem deslize horizontal");
    try {
      await t.test("o histórico e o orçamento do cliente, e do seguinte, já estão prontos", async () => {
        const page = await abrir();
        B.ms = LENTO;
        await dorme(300 + 2 * LENTO + 1200);
        for (const ref of ["C-0101", "C-0102"]) {
          if (ref === "C-0102") await abreSeguinte(page, ref);
          await naFrente(page, ref);
          await depressa("histórico", async () => { await page.getByTestId("historico").locator("summary").click(); await page.getByTestId("eventos").waitFor(); });
          await depressa("orçamento", async () => { await page.getByTestId("proxima").getByTestId("fazer-orcamento").click(); await page.getByTestId("rapido").waitFor(); });
          if (ref === "C-0101") await page.getByTestId("saltar").click();
        }
        assert.equal(B.pedidos.filter((p) => p.action === "crmCliente" && p.ref === "C-0101").length, 1, "preparado e aberto: um só pedido");
        await page.context().close();
      });

      await t.test("guardar: passa logo ao seguinte, «A guardar…», e «gravada» só com a resposta", async () => {
        const page = await abrir();
        B.ms = LENTO;
        await page.getByTestId("resultado-COMPROU").click();
        await depressa("cliente seguinte", async () => { await page.getByTestId("gravar").click(); await marcado(page, "C-0102").waitFor(); });
        assert.match(await page.getByTestId("a-guardar").innerText(), /A guardar… Marta · Comprou/);
        assert.equal(await page.getByTestId("celebracao").count(), 0, "ainda não há resposta");
        if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/${nome}-a-guardar.png` });
        await semDeslize(page);
        await abreSeguinte(page, "C-0102");
        await page.getByTestId("resultado-NAO_ATENDEU").click(); // continua a trabalhar entretanto
        await page.getByTestId("celebracao").waitFor();
        assert.match(await page.getByTestId("celebracao").innerText(), /Venda feita!/);
        assert.equal(await page.getByTestId("a-guardar").count(), 0);
        assert.equal(await page.getByTestId("resultado-NAO_ATENDEU").getAttribute("aria-pressed"), "true", "o que ela já marcou no seguinte não se perde");
        await dorme(LENTO + 700); // a lista nova chega por trás
        await naFrente(page, "C-0102");
        assert.equal(await page.getByTestId("resultado-NAO_ATENDEU").getAttribute("aria-pressed"), "true");
        assert.equal(B.gravadas.length, 1);
        assert.match(B.gravadas[0].chave, /^[A-Za-z0-9_-]{8,64}$/);
        await page.context().close();
      });

      await t.test("recusado: aviso claro; «Voltar ao cliente» traz o que estava escrito; «Tentar outra vez» grava", async () => {
        const page = await abrir();
        B.registar = "recusa";
        await page.getByTestId("resultado-INTERESSADO").click();
        await page.getByTestId("nota").fill("volta em março");
        await page.getByTestId("gravar").click();
        await page.getByTestId("guardar-erro").waitFor();
        assert.match(await page.getByTestId("guardar-erro").innerText(), /Não ficou guardado[\s\S]*Marta · Interessado/);
        assert.equal(await page.getByTestId("celebracao").count(), 0);
        if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/${nome}-nao-guardado.png` });
        await semDeslize(page);
        await page.getByTestId("guardar-voltar").click();
        await naFrente(page, "C-0101");
        assert.equal(await page.getByTestId("nota").inputValue(), "volta em março");
        assert.equal(await page.getByTestId("resultado-INTERESSADO").getAttribute("aria-pressed"), "true");
        await page.getByTestId("gravar").click();
        await page.getByTestId("guardar-erro").waitFor();
        B.registar = "ok";
        await page.getByTestId("guardar-tentar").click();
        await page.getByTestId("celebracao").waitFor();
        assert.equal(B.gravadas.length, 1);
        assert.equal(B.gravadas[0].nota, "volta em março");
        await page.context().close();
      });

      await t.test("recarregar: a última lista aparece logo e atualiza-se; a chamada a meio não se perde nem grava duas vezes", async () => {
        const page = await abrir();
        await page.getByTestId("resultado-NAO_ATENDEU").click();
        B.registar = "perde";
        await page.getByTestId("gravar").click();
        await page.waitForFunction(() => /a confirmar/.test(document.querySelector('[data-testid="a-guardar"]')?.textContent || ""));
        await dorme(600);
        B.ms = LENTO;
        page.on("dialog", (d) => d.accept());
        await page.reload({ waitUntil: "commit" });
        const t0 = Date.now();
        await marcado(page, "C-0102").waitFor();
        assert.ok(Date.now() - t0 < 1500, `a lista guardada: ${Date.now() - t0} ms`);
        await page.getByTestId("lista-de-memoria").waitFor();
        B.clientes = B.clientes.filter((c) => c.ref !== "C-0103"); // entretanto outra pessoa tratou da Lucia
        await page.getByTestId("a-guardar").waitFor();
        await page.getByTestId("lista-de-memoria").waitFor({ state: "detached" });
        assert.match(await page.getByTestId("aba-por-ligar").innerText(), /\(2\)/, "a lista nova substituiu a guardada");
        await page.getByTestId("celebracao").waitFor({ timeout: 40_000 });
        assert.equal(B.gravadas.length, 1, "nunca duas vezes");
        await page.getByTestId("sair").click();
        await page.getByTestId("codigo").waitFor();
        assert.equal(await page.evaluate(() => sessionStorage.getItem("hub_crm_listas")), null, "sair apaga a lista guardada");
        await page.context().close();
      });

      await t.test("o cliente em que ela mexe não lhe foge, mesmo que saia da lista", async () => {
        const page = await abrir();
        B.ms = LENTO;
        await page.reload();
        await page.getByTestId("lista-de-memoria").waitFor();
        await abreSeguinte(page, "C-0101");
        await page.getByTestId("nota").fill("a meio");
        await page.getByTestId("resultado-INTERESSADO").click();
        B.clientes = B.clientes.filter((c) => c.ref !== "C-0101");
        await page.getByTestId("saiu-da-lista").waitFor();
        assert.equal(await page.getByTestId("nota").inputValue(), "a meio");
        await page.context().close();
      });

      await t.test("link: resposta na hora, o link só com a Stripe, e «Pago» só com a confirmação", async () => {
        const page = await abrir();
        B.k = nome === "iphone" ? 1 : 2; // cada ecrã a sua sessão na Stripe falsa
        await page.getByTestId("proxima").getByTestId("fazer-orcamento").click();
        await page.getByTestId("rapido-dia").fill(daqui(10));
        await page.getByTestId("rapido-hora").selectOption("10:30");
        await page.waitForFunction(() => /22,00/.test(document.querySelector('[data-testid="rapido-valor"]')?.textContent || ""));
        B.ms = LENTO;
        await depressa("aviso", async () => { await page.getByTestId("rapido-gerar").click(); await page.getByTestId("rapido-espera").waitFor(); });
        assert.equal(await page.getByTestId("venda-link").count(), 0);
        await page.getByTestId("venda-link").waitFor();
        assert.match(await page.getByTestId("venda-link").inputValue(), /^https:\/\/hubtransfer\.pt\/p\/[A-Z2-9]{6}$/);
        await dorme(6000); // uma volta inteira de perguntas
        assert.equal(await page.getByTestId("venda-pago").count(), 0, "por pagar: nunca «Pago»");
        B.paga = true;
        await page.getByTestId("venda-pago").waitFor();
        await page.context().close();
      });
    } finally {
      await browser.close();
    }
  });
}
