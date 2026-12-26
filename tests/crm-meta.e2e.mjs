// 22/12: a meta do dia no CRM (as bolinhas, a faixa do cartão, «O que pode ganhar com esta chamada» e a meta batida), em iPhone e computador.
// HUB-Central FALSO, clientes inventados. Antes: npm run build. Correr: node --test tests/crm-meta.e2e.mjs · Capturas: CRM_CAPTURAS=pasta
import "./apoio/rede-fechada-browser.mjs";
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { chromium, webkit, devices } from "playwright";

const D = Number(process.env.PORTA_MAIS) || 0, PORTA = 3139 + D, PB = 3239 + D, BASE = `http://127.0.0.1:${PORTA}`, CAPTURAS = process.env.CRM_CAPTURAS || "";
const HOJE = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Lisbon" }).format(new Date());
const maisInfo = async (page) => { const b = page.locator('[data-testid="resumo-mais"][aria-expanded="false"]:visible'); if (await b.count()) await b.click(); }; // no telemóvel o resto abre com um toque
const daqui = (n) => new Date(Date.parse(`${HOJE}T12:00:00Z`) + n * 86400e3).toISOString().slice(0, 10);
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const cli = (ref, nome, o = {}) => ({ ref, nome, lingua: "EN", telefone: "447700900123", viagens: 1, ultimaViagem: `${daqui(-1)} 09:00`, canal: "DIRECTO", tipoViagem: "CHEGADA", viagemEm: `${daqui(-1)} 09:00`, etiqueta: "QUENTE", nota: 5, notaEm: "", motivo: "", produtos: [], ultimasOfertas: [], ultimaChamada: "", resultadoChamada: "", ligarEm: "", aSeguir: { ofertas: [], presente: { pct: 10 } }, chegada: { em: `${daqui(-1)} 09:00`, destino: "Hotel Exemplo, Lisboa", pessoas: 2 }, ...o });
const CLIENTES = [cli("C-101", "Marta Inventada"), cli("C-102", "Bruno Exemplo", { reservadas: [{ tipo: "PARTIDA", em: `${daqui(4)} 10:00` }] })];
const SERVICOS = [{ servico: "TRANSFER", comissao: 2, conta: 1 }, { servico: "MESA_IDA_VOLTA", comissao: 4, conta: 2 }, { servico: "PASSEIO", pessoas: 2, comissao: 10, conta: 0 }, { servico: "PASSEIO", pessoas: 4, comissao: 35, conta: 0 }];
/** n trajetos a 2 € numa meta de 10 com 10 € de prémio */
function ganhos(n, servicos = SERVICOS) {
  const premio = n >= 10 ? 10 : 0, meta = { meta: 10, feitas: n, faltam: Math.max(0, 10 - n), premio: 10, ganho: premio };
  return { ok: true, dia: HOJE, moeda: "EUR", admin: false, configurado: true, nome: "Rita", porDefinir: [], ...(servicos ? { servicos } : {}),
    hoje: { dia: HOJE, ganho: n * 2 + premio, comissoes: n * 2, premio, vendas: n, meta, lista: Array.from({ length: n }, (_, i) => ({ id: `V-${i}`, tipo: "transfer", nome: "Transfer", comissao: 2, contaMeta: true, conta: 1, motivoMeta: "" })) },
    mes: { mes: HOJE.slice(0, 7), ganho: 120 + n * 2 + premio, comissoes: 120 + n * 2, premiosDia: premio, diasComPremio: [], premioMes: 0, vendas: 30, meta: { meta: 10, feitas: 4, faltam: 6, premio: 75, ganho: 0 } } };
}
/** junta n passeios a 10 €: a meta dos trajetos fica igual, os passeios do mês sobem */
function comPasseios(G, n) {
  const m = G.mes.meta, feitas = m.feitas + n;
  return { ...G, hoje: { ...G.hoje, ganho: G.hoje.ganho + n * 10, comissoes: G.hoje.comissoes + n * 10, vendas: G.hoje.vendas + n, lista: [...G.hoje.lista, ...Array.from({ length: n }, (_, i) => ({ id: `V-P${i}`, tipo: "passeio", nome: "Passeio · 2 pessoas", comissao: 10, contaMeta: false, conta: 0, motivoMeta: "outro_tipo" }))] },
    mes: { ...G.mes, ganho: G.mes.ganho + n * 10, meta: { ...m, feitas, faltam: 10 - feitas } } };
}
let B;
const repor = () => { B = { ganhos: ganhos(0), ms: 0, n: 0, pago: false, pedidos: [] }; };
repor();
function crm(p) {
  const sug = { TRANSFER: 22, MESA_IDA_VOLTA: 44, PASSEIO_SINTRA: 159 }[p.servico] ?? null;
  const venda = { id: "V-0009", estado: B.pago ? "paga" : "espera", servico: p.servico, resumo: "Venda inventada", cortesia: null, sugerido: 44, valor: 44, desconto: 0, aprovadoPor: "", carrinho: "", pagamento: "", enviado: false, reenvios: 2 };
  switch (p.action) {
    case "crmEntrar": return { ok: true, cracha: "cracha-falso", nome: "Rita", expiraEm: new Date(Date.now() + 3.6e6).toISOString() };
    case "crmFila": return { ok: true, hoje: HOJE, dia: HOJE, modo: "fila", total: 2, mostrados: 2, foraDaFila: {}, clientes: CLIENTES, seguinte: null, feitas: [] };
    case "crmCliente": return { ok: true, cliente: CLIENTES[0], ficha: {}, naFila: true, eventos: [] };
    case "crmVendaServicos": return { ok: true, descontoMax: 15, admin: false, ensaio: false, falta: [], modos: { VIAGEM: "age" }, envio: "age", servicos: [["TRANSFER", "Transfer", 1], ["MESA_IDA_VOLTA", "Mesa com ida e volta", 2], ["PASSEIO_SINTRA", "Passeio a Sintra", 1]].map(([codigo, nome, viagens]) => ({ codigo, nome, viagens, transfer: codigo === "TRANSFER" })) };
    case "crmVendaCotar": return { ok: true, sugerido: sug, regra: "tabela", viatura: "", descontoMax: 15, admin: false, valor: sug, desconto: 0, precisaAprovacao: false, motivoAprovacao: "", horaRecolhaSugerida: p.horaMesa ? "19:30" : "", erros: [], avisos: [] };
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
      B.pedidos.push(p);
      if (p.action === "crmGanhos" && B.ms) await espera(B.ms);
      res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify(crm(p)));
    });
  });
  await new Promise((r) => back.listen(PB, "127.0.0.1", r));
  site = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(PORTA), "-H", "127.0.0.1"], { stdio: "ignore", env: { ...process.env, GAS_WEBAPP_URL: `http://127.0.0.1:${PB}/exec`, CRM_LINK_SEGREDO: "", STRIPE_SECRET_KEY: "", GEMINI_API_KEY: "" } });
  for (let i = 0; i < 200; i++) { try { if ((await fetch(`${BASE}/assistente`)).ok) return; } catch { /* a arrancar */ } await espera(300); }
  throw new Error("o site não arrancou");
});
after(() => { site?.kill(); back?.close(); back?.closeAllConnections(); });

for (const [nome, motor, opcoes] of [["iphone", webkit, devices["iPhone 13"]], ["computador", chromium, { viewport: { width: 1280, height: 860 } }]])
  test(`meta do dia · ${nome}`, async (t) => {
    const browser = await motor.launch();
    const caso = (titulo, prepara, f, extra = {}) => t.test(titulo, async () => {
      repor(); prepara?.();
      const page = await (await browser.newContext({ ...opcoes, ...extra })).newPage();
      page.setDefaultTimeout(12_000);
      await page.route(/googleapis|script\.google/, (r) => r.abort());
      await page.route("**/api/reserva/equipa**", (r) => r.fulfill({ json: { ok: true, ligada: true } }));
      await page.goto(`${BASE}/assistente`);
      await page.getByTestId("codigo").fill("ABCD-EFGH-JKLM");
      await page.getByTestId("entrar").click();
      const g = (id) => page.locator(`[data-testid="${id}"]:visible`);
      const texto = async (id, re, ms = 8000) => { for (const fim = Date.now() + ms; Date.now() < fim && !re.test((await g(id).first().innerText().catch(() => "")).replace(/\s+/g, " ")); ) await espera(80); assert.match((await g(id).first().innerText()).replace(/\s+/g, " "), re); };
      /** as que estão mesmo douradas no ecrã (o dourado já cresceu), por ordem */
      const douradas = (id = "bolinhas") => page.evaluate((i) => [...document.querySelectorAll(`[data-testid="${i}"] .crm-bola`)].map((e) => Number(new DOMMatrix(getComputedStyle(e, "::after").transform).a.toFixed(2))), id);
      const cheias = async (n, id) => { for (let i = 0; i < 80 && (await douradas(id)).filter((x) => x === 1).length !== n; i++) await espera(80); const d = await douradas(id); assert.deepEqual(d, d.map((_, i) => (i < n ? 1 : 0))); };
      const foto = async (n) => {
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), "sem deslize horizontal");
        if (CAPTURAS) { await page.waitForTimeout(350); await page.screenshot({ path: `${CAPTURAS}/${nome}-${n}.png` }); }
      };
      await g("lista").waitFor();
      const abre = () => page.locator('[data-testid="item-lista"]:has([data-testid="a-seguir"]):visible').getByTestId("abrir-cliente").click(); // 22/12: o início é a lista
      try { await f({ page, g, texto, douradas, cheias, foto, abre }); } finally { await page.context().close(); }
    });
    try {
      for (const [n, frase, valor] of [[0, /Faltam 10 trajetos para ganhar \+10 €/, /^0 €$/], [7, /Faltam 3 trajetos para ganhar \+10 €/, /^14 €$/], [8, /Um jantar com ida e volta e ganha \+10 €/, /^16 €$/], [9, /Só mais 1 trajeto e ganha \+10 €/, /^18 €$/], [10, /Meta batida! Prémio de 10 € ganho/, /^30 €$/], [12, /Meta batida! Prémio de 10 € ganho/, /^34 €$/]])
        await caso(`${n} trajetos`, () => { B.ganhos = ganhos(n); B.ms = n === 7 ? 1200 : 0; }, async ({ page, g, texto, douradas, cheias, foto }) => {
          if (n === 7) {
            const alto = async () => Math.round((await g("ganhos").boundingBox()).height), antes = await alto();
            await g("bolinhas").waitFor();
            assert.equal(await alto(), antes, "ao chegar, não empurra o resto");
            await espera(700);
            const a = await douradas(), k = a.filter((x) => x > 0).length;
            assert.ok(k > 0 && k < 7, `uma a uma e devagar (${a})`);
          }
          await texto("ganho-hoje", valor);
          await texto("ganho-premio", frase);
          await foto(`meta-${n}-fechada`);
          await maisInfo(page);
          await texto("ganhos", /Passeios: 4 de 10 \(\+75 €\)/);
          assert.equal(await g("bolinhas").locator(".crm-bola").count(), 10);
          await cheias(Math.min(n, 10));
          const [penultima, ultima] = await page.evaluate(() => [...document.querySelectorAll('[data-testid="bolinhas"] .crm-bola')].slice(-2).map((e) => e.getBoundingClientRect().width));
          assert.ok(ultima > penultima * 1.8, "a última é maior");
          assert.match(await g("bolinhas").innerText(), /^\+10\s€$/);
          if (n >= 10) { await g("meta-batida").waitFor(); await foto(`meta-${n}-destaque`); await g("meta-batida").waitFor({ state: "detached" }); }
          else assert.equal(await g("meta-batida").count(), 0);
          await foto(`meta-${n}`);
          if (n >= 10) { // uma vez por dia: recarregar não o repete
            await page.reload();
            await cheias(10);
            await espera(900);
            assert.equal(await page.getByTestId("meta-batida").count(), 0);
          }
        });

      const TEXTOS = [/^Passeio de hoje$/, /^1 passeio vendido hoje$/, /^2 passeios vendidos hoje$/];
      const ouro = (page, raiz) => page.evaluate((i) => { const e = [...document.querySelectorAll(`[data-testid="${i}"] .crm-estrela-ouro`)].find((x) => x.getClientRects().length); return Number(new DOMMatrix(getComputedStyle(e).transform).a.toFixed(2)); }, raiz);
      const estrelaA = async (page, raiz, v) => { for (let i = 0; i < 60 && (await ouro(page, raiz)) !== v; i++) await espera(80); assert.equal(await ouro(page, raiz), v); };
      for (const n of [0, 1, 2])
        await caso(`24/12: ${n} passeios vendidos: a estrela, sem pintar bolinhas, no início e no cartão`, () => { B.ganhos = comPasseios(ganhos(3), n); }, async ({ page, g, texto, cheias, foto }) => {
          await texto("passeios-hoje", TEXTOS[n]);
          await cheias(3);
          await estrelaA(page, "passeios-hoje", n ? 1 : 0);
          await texto("ganho-premio", /Faltam 7 trajetos/);
          const b = await g("bolinhas").boundingBox(), e = await g("passeios-hoje").boundingBox(), v = page.viewportSize();
          assert.ok(b.x + b.width < e.x && e.x + e.width <= v.width && e.y < b.y + b.height && b.y < e.y + e.height, "ao lado das bolinhas, separada");
          const l2 = await g("item-lista").nth(1).boundingBox();
          assert.ok(l2.y + l2.height <= v.height, `dois clientes à vista: ${l2.y + l2.height} de ${v.height}`);
          await foto(`passeios-${n}-inicio`);
          await maisInfo(page);
          await texto("ganho-passeios", new RegExp(`^Passeios: ${4 + n} de 10 \\(\\+75 €\\)$`));
          await g("abrir-cliente").first().click();
          await g("proxima").waitFor();
          assert.equal(await g("faixa-passeios").getAttribute("aria-label"), ["Passeio de hoje", "1 passeio vendido hoje", "2 passeios vendidos hoje"][n]);
          await estrelaA(page, "faixa-passeios", n ? 1 : 0);
          await cheias(3, "faixa-bolinhas");
          await foto(`passeios-${n}-cartao`);
          if (nome === "iphone") { // estreito: a faixa não sai do ecrã nem toca no «Voltar»
            await page.setViewportSize({ width: 320, height: 568 });
            const f = await page.evaluate(() => { const r = document.createRange(); r.selectNodeContents(document.querySelector('[data-testid="faixa-meta"] p')); const b = r.getBoundingClientRect(); return { x: b.x, y: b.y, width: b.width, height: b.height }; }), bo = await g("faixa-bolinhas").boundingBox(), s = await g("faixa-passeios").boundingBox(), vo = await g("voltar").boundingBox();
            assert.ok(vo.x + vo.width <= f.x && f.x + f.width < s.x && s.x + s.width <= 320 && bo.width >= 80 && vo.x + vo.width <= bo.x, JSON.stringify([vo, f, bo, s]));
            await foto(`estreito-passeios-${n}-cartao`);
            await g("voltar").click();
            await g("passeios-hoje").waitFor();
            await foto(`estreito-passeios-${n}-inicio`);
          }
        });
      await caso("24/12: o primeiro passeio pinta devagar; cancelado ou dia novo, a estrela volta a ficar vazia", () => { B.ganhos = ganhos(3); }, async ({ page, texto, cheias }) => {
        await cheias(3);
        const chega = async (G) => { B.ganhos = G; await page.evaluate(() => window.dispatchEvent(new Event("crm:venda-paga"))); };
        assert.equal(await ouro(page, "passeios-hoje"), 0);
        await page.evaluate(() => { window.__v = []; const l = () => { const e = document.querySelector('[data-testid="passeios-hoje"] .crm-estrela-ouro'); window.__v.push([performance.now(), new DOMMatrix(getComputedStyle(e).transform).a]); requestAnimationFrame(l); }; l(); });
        await chega(comPasseios(ganhos(3), 1));
        await texto("passeios-hoje", TEXTOS[1]);
        await estrelaA(page, "passeios-hoje", 1);
        const v = await page.evaluate(() => window.__v), meio = v.filter(([, a]) => a > 0 && a < 1);
        assert.ok(meio.length > 3 && meio.at(-1)[0] - meio[0][0] > 600, `devagar: ${meio.length} passos`);
        await cheias(3);
        await chega(comPasseios(ganhos(3), 2));
        await texto("passeios-hoje", TEXTOS[2]);
        assert.equal(await ouro(page, "passeios-hoje"), 1, "continua dourada");
        await chega(comPasseios(ganhos(3), 1)); // um cancelado
        await texto("passeios-hoje", TEXTOS[1]);
        const G = comPasseios(ganhos(0), 0); // dia novo: a lista de hoje vazia, o mês mantém os passeios
        await chega({ ...G, dia: daqui(1), hoje: { ...G.hoje, dia: daqui(1) }, mes: { ...G.mes, meta: { ...G.mes.meta, feitas: 6, faltam: 4 } } });
        await texto("passeios-hoje", TEXTOS[0]);
        await estrelaA(page, "passeios-hoje", 0);
        await cheias(0);
      });

      await caso("animações desligadas: aparece já pintado", () => { B.ganhos = comPasseios(ganhos(7), 1); }, async ({ page, g, douradas }) => {
        await g("bolinhas").waitFor();
        await espera(120);
        assert.equal((await douradas()).filter((x) => x === 1).length, 7);
        assert.equal(await ouro(page, "passeios-hoje"), 1);
      }, { reducedMotion: "reduce" });

      await caso("o cartão aberto: a faixa sempre no topo, sem tapar o nome, o «Voltar» nem o «Ligar»", () => { B.ganhos = ganhos(7); }, async ({ page, g, texto, cheias, foto }) => {
        await g("bolinhas").waitFor();
        assert.equal(await g("faixa-meta").count(), 0, "com a meta grande à vista não se repete");
        await g("abrir-cliente").first().click();
        await g("proxima").waitFor();
        assert.equal(await g("ganhos").count(), 0, "a meta grande dá lugar à faixa");
        await texto("faixa-meta", /14 € ?faltam 3/);
        await cheias(7, "faixa-bolinhas");
        const caixa = async (id) => g(id).first().boundingBox(), toca = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
        await page.evaluate(() => { const e = [...document.querySelectorAll('[data-testid="nome"]')].find((x) => x.offsetParent); window.scrollTo(0, e.getBoundingClientRect().top + scrollY - document.querySelector('[data-testid="barra-dia"]').offsetHeight - 60); });
        const [f, v, no, li, barra] = [await caixa("faixa-meta"), await caixa("voltar"), await caixa("nome"), await caixa("ligar"), await caixa("barra-dia")];
        assert.ok(!toca(f, v) && !toca(f, no) && !toca(f, li), "não tapa nada");
        assert.ok(f.y >= barra.y && f.y + f.height <= barra.y + barra.height, "vive dentro da barra do topo");
        await foto("cartao");
        await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
        await espera(200);
        assert.ok((await caixa("faixa-meta")).y < 60, "sempre visível");
        await g("voltar").click();
        await g("lista").waitFor();
        assert.equal(await g("ganhos").count(), 1);
      });

      await caso("«O que pode ganhar»: abre o orçamento rápido já no serviço", () => { B.ganhos = ganhos(7); }, async ({ g, texto, foto, abre }) => {
        await abre();
        await texto("pode-ganhar", /Volta ao aeroporto Conta 1 trajeto 2 €.*Jantar com ida e volta Conta 2 trajetos 4 €.*Passeio Conta para os passeios do mês 10 a 35 €/);
        await g("pode-ganhar-MESA_IDA_VOLTA").click();
        await g("venda-hora-mesa").waitFor();
        assert.equal(await g("opcao-MESA_IDA_VOLTA").getAttribute("aria-pressed"), "true");
        assert.equal(await g("lugar-origem").inputValue(), "Hotel Exemplo, Lisboa", "a recolha é o hotel dele");
        await espera(700);
        await foto("orcamento-jantar");
        await g("pode-ganhar-PASSEIO").click();
        await g("opcao-PASSEIO_SINTRA").waitFor();
        assert.equal(await g("tipo-passeio").getAttribute("aria-pressed"), "true");
        await g("pode-ganhar-TRANSFER").click();
        await g("rapido").waitFor();
        assert.deepEqual([await g("lugar-origem").inputValue(), await g("lugar-destino").inputValue()], ["Hotel Exemplo, Lisboa", "Aeroporto de Lisboa"]);
      });
      await caso("quem já tem a volta não a vê; sem os valores do HUB-Central, nenhum valor inventado", () => { B.ganhos = ganhos(7, null); }, async ({ g, foto }) => {
        await g("abrir-cliente").nth(1).click();
        await g("pode-ganhar").waitFor();
        assert.equal(await g("pode-ganhar-TRANSFER").count(), 0);
        assert.doesNotMatch(await g("pode-ganhar").innerText(), /€|trajeto/);
        await foto("cartao-sem-valores");
      });

      await caso("uma venda paga: pinta as novas, o valor sobe e a meta festeja-se, sem recarregar", () => { B.ganhos = ganhos(8); }, async ({ page, g, texto, cheias, douradas, foto, abre }) => {
        await cheias(8);
        await abre();
        await page.evaluate(() => (window.__mesma = 1));
        await g("pode-ganhar-MESA_IDA_VOLTA").click();
        await g("lugar-destino").fill("Restaurante Exemplo, Lisboa");
        await g("venda-data").fill(daqui(10));
        await g("venda-hora-mesa").selectOption("20:00");
        await page.waitForFunction(() => [...document.querySelectorAll('[data-testid="venda-confirmar"]')].some((b) => b.offsetParent && !b.disabled));
        await g("venda-confirmar").click();
        await g("venda-estado").waitFor();
        await espera(6000);
        assert.equal((await douradas("faixa-bolinhas")).filter((x) => x === 1).length, 8, "por pagar não conta");
        B.ganhos = ganhos(10); B.pago = true;
        await g("venda-pago").waitFor();
        await g("meta-batida").waitFor();
        await foto("venda-paga");
        await cheias(10, "faixa-bolinhas");
        await texto("faixa-meta", /30 € ?meta batida/);
        assert.equal(await page.evaluate(() => window.__mesma), 1);
        // depois de paga, o seguinte começa uma venda nova
        await g("pode-ganhar-PASSEIO").click();
        await g("opcao-PASSEIO_SINTRA").waitFor();
        assert.equal(await g("venda-pago").count(), 0);
      });
    } finally { await browser.close(); }
  });
