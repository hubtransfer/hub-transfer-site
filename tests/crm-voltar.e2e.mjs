// 22/12: o «Voltar» em todos os ecrãs do CRM (o botão e o do navegador), o orçamento rápido com os quatro botões e o preço que tem de ser o
// certo (iPhone e computador). Backend FALSO e lento; dados inventados; datas daqui a 10 dias. Antes: npm run build.
// Correr: node --test tests/crm-voltar.e2e.mjs · Capturas (opcional): CRM_CAPTURAS=pasta
import "./apoio/rede-fechada-browser.mjs";
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { chromium, webkit, devices } from "playwright";

const D = Number(process.env.PORTA_MAIS) || 0, PORTA = 3135 + D, PB = 3235 + D, BASE = `http://127.0.0.1:${PORTA}`, CAPTURAS = process.env.CRM_CAPTURAS || "";
const dorme = (ms) => new Promise((r) => setTimeout(r, ms));
const HOJE = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Lisbon" }).format(new Date());
const daqui = (n) => new Date(Date.parse(`${HOJE}T12:00:00Z`) + n * 86400e3).toISOString().slice(0, 10);
const NOMES = ["Marta", "James", "Lucia", "Paul", "Sofia", "Hugo", "Clara", "Bruno", "Alice", "Tomas", "Irene", "Oscar", "Nadia", "Victor", "Elena", "Simon"];
const cliente = (n, dia) => ({ ref: `C-${dia}${String(n + 1).padStart(2, "0")}`, nome: NOMES[n], lingua: "PT", telefone: `3519100${String(10000 + n)}`, viagens: 1, ultimaViagem: `${daqui(-1)} 09:00`, canal: "DIRECTO", tipoViagem: "PARTIDA", viagemEm: `${daqui(-1)} 09:00`,
  etiqueta: "QUENTE", nota: null, notaEm: "", motivo: "", produtos: [], ultimasOfertas: [], ultimaChamada: "", resultadoChamada: "", ligarEm: "", aSeguir: { ofertas: [], presente: { pct: 10 } } });
const SERVICOS = [["TRANSFER", "Transfer (aeroporto ou entre moradas)", 1, true], ["MESA_IDA_VOLTA", "Mesa com ida e volta", 2], ["MESA_IDA", "Mesa com ida", 1], ["MESA", "Marcação de mesa", 0],
  ["PASSEIO_SINTRA", "Passeio a Sintra", 1], ["PASSEIO_FATIMA_OBIDOS", "Passeio a Fátima e Óbidos", 1], ["HORA_CARRO", "Carro à hora", 1]].map(([codigo, nome, viagens, transfer = false]) => ({ codigo, nome, viagens, transfer }));
const preco = (p) => {
  const n = p.pessoas;
  if (p.servico === "TRANSFER") { const t = `${p.origem?.texto || ""} ${p.destino?.texto || ""}`; return n > 4 || !/Aeroporto/.test(t) ? null : /Cascais/.test(t) ? 35 : /Lisboa$/.test(t) ? 22 : null; }
  if (B.semPreco === p.servico) return null;
  return { MESA: 3, MESA_IDA: n > 4 ? null : 25, MESA_IDA_VOLTA: n > 4 ? null : 44, HORA_CARRO: 40, PASSEIO_SINTRA: { 2: 159, 3: 201, 4: 268 }[n], PASSEIO_FATIMA_OBIDOS: { 2: 229, 3: 261, 4: 348 }[n] }[p.servico] ?? null;
};
let B;
const repor = () => { B = { pedidos: [], ms: 0, semPreco: "" }; };
repor();
function crm(p) {
  if (p.action === "crmEntrar") return { ok: true, cracha: "cracha-falso", nome: "Rita", expiraEm: new Date(Date.now() + 3.6e6).toISOString() };
  if (p.action === "crmFila") { const l = NOMES.map((_, n) => cliente(n, p.dia ? "2" : "1")); return { ok: true, hoje: HOJE, dia: p.dia || HOJE, modo: p.dia ? "dia" : "fila", total: l.length, mostrados: l.length, foraDaFila: {}, clientes: l, seguinte: null, feitas: [] }; }
  if (p.action === "crmCliente") return { ok: true, cliente: cliente(0, "1"), ficha: {}, naFila: true, eventos: [] };
  if (p.action === "crmNovoCliente") return { ok: true, criado: true, ref: "C-0999" };
  if (p.action === "crmVendaServicos") return { ok: true, servicos: SERVICOS, descontoMax: 15, admin: false, ensaio: false, falta: [], modos: { VIAGEM: "age" }, envio: "age" };
  if (p.action === "crmVendaCotar") { const s = preco(p); return { ok: true, sugerido: s, regra: "tabela", viatura: "MPV", descontoMax: 15, admin: false, valor: s, desconto: 0, precisaAprovacao: s === null, motivoAprovacao: "", horaRecolhaSugerida: p.horaMesa ? "19:30" : "", erros: [], avisos: [] }; }
  if (p.action === "crmVendaCriar") return { ok: true, venda: { id: "V-0001", estado: "espera", servico: p.servico, resumo: "Venda inventada", sugerido: preco(p), valor: p.preco, desconto: 0, aprovadoPor: "", carrinho: "", pagamento: "", enviado: false, reenvios: 2 } };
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
      if (p.action === "crmVendaCotar" && B.ms) await dorme(B.ms);
      res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify(crm(p)));
    });
  });
  await new Promise((r) => back.listen(PB, "127.0.0.1", r));
  site = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(PORTA), "-H", "127.0.0.1"], { stdio: "ignore", env: { ...process.env, GAS_WEBAPP_URL: `http://127.0.0.1:${PB}/exec`, CRM_LINK_SEGREDO: "", STRIPE_SECRET_KEY: "", GEMINI_API_KEY: "" } });
  for (let i = 0; i < 200; i++) { try { if ((await fetch(`${BASE}/assistente`)).ok) return; } catch { /* a arrancar */ } await dorme(300); }
  throw new Error("o site não arrancou");
});
after(() => { site?.kill(); back?.close(); back?.closeAllConnections(); });

for (const [nome, motor, opcoes] of [["iphone", webkit, { ...devices["iPhone 13"] }], ["computador", chromium, { viewport: { width: 1280, height: 860 } }]]) {
  test(`voltar e orçamento rápido · ${nome}`, async (t) => {
    const browser = await motor.launch();
    const ultimo = (a) => B.pedidos.filter((p) => p.action === a).at(-1);
    const caso = (titulo, f) => t.test(titulo, async () => {
      repor();
      const page = await (await browser.newContext(opcoes)).newPage();
      page.setDefaultTimeout(10_000);
      await page.route(/googleapis|script\.google/, (r) => r.abort());
      await page.goto(`${BASE}/assistente`);
      await page.getByTestId("codigo").fill("ABCD-EFGH-JKLM");
      await page.getByTestId("entrar").click();
      const g = (id) => page.locator(`[data-testid="${id}"]:visible`);
      await g("a-seguir").waitFor();
      await page.locator('[data-testid="item-lista"]:has([data-testid="a-seguir"])').getByTestId("abrir-cliente").click(); // 22/12: o início é a lista
      await g("proxima").waitFor();
      const u = {
        page, g,
        valor: async (id, x) => { for (let i = 0; i < 80 && (await g(id).inputValue().catch(() => null)) !== x; i++) await dorme(100); assert.equal(await g(id).inputValue(), x); },
        texto: async (id, re) => { for (let i = 0; i < 80 && !re.test(await g(id).innerText().catch(() => "")); i++) await dorme(100); assert.match(await g(id).innerText(), re); },
        na: (ref) => page.locator(`[data-testid="proxima"][data-ref="${ref}"]:visible`).waitFor(),
        abrir: async (ref) => page.locator(`[data-testid="item-lista"][data-ref="${ref}"]`).getByTestId("abrir-cliente").click(),
        y: () => page.evaluate(() => Math.round(window.scrollY)),
        // o voltar do navegador/telemóvel
        atras: async () => { await page.evaluate(() => window.history.back()); await dorme(400); assert.match(page.url(), /\/assistente$/); },
        foto: async (n, inteira = false) => {
          assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), "sem deslize horizontal");
          if (CAPTURAS) { await dorme(400); await page.screenshot({ path: `${CAPTURAS}/${nome}-${n}.png`, fullPage: inteira }); }
        },
        fotoVenda: async (n) => {
          if (!CAPTURAS) return;
          await page.evaluate(() => { for (const e of document.querySelectorAll('[data-testid="barra-dia"]')) e.style.position = "static"; });
          await g("venda").screenshot({ path: `${CAPTURAS}/${nome}-${n}.png` });
          await page.evaluate(() => { for (const e of document.querySelectorAll('[data-testid="barra-dia"]')) e.style.position = ""; });
        },
      };
      try { await f(u); } finally { await page.context().close(); }
    });
    try {
      await caso("do cartão, «Voltar às viagens» regressa à lista na mesma posição (botão e navegador), sem perder o que se escreveu", async ({ page, g, na, abrir, y, atras, texto, foto }) => {
        await texto("voltar", /Voltar às viagens/);
        const sitio = await g("voltar").boundingBox();
        await foto("1-voltar-cartao");
        await g("voltar").click();
        await g("lista").waitFor();
        assert.equal(await g("voltar").count(), 0, "22/12: a lista de hoje é o início");
        for (const [ref, voltar] of [["C-112", () => g("voltar").click()], ["C-114", atras]]) {
          await page.locator(`[data-testid="item-lista"][data-ref="${ref}"]`).evaluate((e) => window.scrollTo(0, e.getBoundingClientRect().top + window.scrollY - 320));
          const antes = await y();
          const topo = async () => Math.round((await page.locator(`[data-testid="item-lista"][data-ref="${ref}"]`).boundingBox()).y);
          const sitioCliente = await topo();
          assert.ok(antes > 300, "a lista está mesmo rolada");
          if (ref === "C-112") await foto("2-lista-antes");
          await abrir(ref);
          await na(ref);
          assert.ok(Math.abs((await g("voltar").boundingBox()).x - sitio.x) < 2);
          await g("nota").fill(`nota de ${ref}`);
          await g("resultado-INTERESSADO").click();
          await voltar();
          await g("lista").waitFor();
          assert.ok(Math.abs((await y()) - antes) <= 2, `a mesma posição: ${antes} → ${await y()}`);
          assert.ok(Math.abs((await topo()) - sitioCliente) <= 2, `o cliente no mesmo sítio do ecrã: ${sitioCliente} → ${await topo()}`);
          if (ref === "C-112") await foto("3-lista-depois");
        }
        await abrir("C-112");
        await na("C-112");
        assert.equal(await g("nota").inputValue(), "nota de C-112");
        assert.equal(await g("resultado-INTERESSADO").getAttribute("aria-pressed"), "true");
      });

      await caso("noutro dia: cartão → lista desse dia → hoje, com o voltar do navegador; nunca sai do CRM", async ({ g, na, abrir, atras, texto }) => {
        await g("nota").fill("a meio de escrever");
        await g("dia-ontem").click();
        await abrir("C-203");
        await na("C-203");
        await atras();
        await g("lista").waitFor();
        await texto("voltar", /Voltar a hoje/);
        await atras();
        await g("lista").waitFor();
        assert.equal(await g("voltar").count(), 0);
        await abrir("C-101");
        await na("C-101");
        assert.equal(await g("nota").inputValue(), "a meio de escrever");
        await atras();
        await g("aba-feitas").click();
        await g("feitas").waitFor();
        await atras();
        await g("lista").waitFor();
        for (let i = 0; i < 5; i++) await atras();
        assert.equal(await g("lista").count(), 1, "continua dentro do CRM");
      });

      await caso("o orçamento e o «Novo cliente»: voltar fecha, e ao abrir outra vez está tudo lá", async ({ g, na, abrir, atras, texto, valor }) => {
        await g("fazer-orcamento").click();
        await g("tipo-passeio").click();
        await g("opcao-PASSEIO_FATIMA_OBIDOS").click();
        await g("lugar-origem").fill("Hotel Exemplo, Lisboa");
        await g("venda-data").fill(daqui(10));
        await texto("voltar", /Voltar ao cliente/);
        await atras();
        await na("C-101");
        assert.equal(await g("venda").count(), 0);
        await g("voltar").click();
        await g("lista").waitFor();
        await abrir("C-101");
        await na("C-101");
        await g("fazer-orcamento").click();
        assert.equal(await g("lugar-origem").inputValue(), "Hotel Exemplo, Lisboa");
        assert.equal(await g("venda-data").inputValue(), daqui(10));
        await valor("venda-preco", "229");
        await g("voltar").click();

        await g("novo-cliente-abrir-principal").click();
        await g("novo-nome").fill("Cliente Exemplo");
        await atras();
        await na("C-101");
        await g("novo-cliente-abrir-principal").click();
        assert.equal(await g("novo-nome").inputValue(), "Cliente Exemplo");
        await g("novo-telefone").fill("+44 7700 900123");
        await g("novo-criar").click();
        await g("rapido").waitFor();
        await g("voltar").click();
        await g("novo-cliente-abrir-principal").click();
        await g("rapido").waitFor();
        await g("novo-outro").click();
        assert.equal(await g("novo-nome").inputValue(), "", "«Outro cliente novo» começa em branco");
      });

      await caso("transfer rápido: outro destino ou outras pessoas → só se gera o link com o preço certo", async ({ g, texto, fotoVenda }) => {
        await g("fazer-orcamento").click();
        await g("rapido-de-AERO").click();
        await g("rapido-para-LISBOA").click();
        await g("rapido-dia").fill(daqui(10));
        await g("rapido-hora").selectOption("10:30");
        await texto("rapido-gerar", /Gerar o link/);
        await texto("rapido-valor", /22,00/);
        await g("rapido-desconto-10").click();
        await texto("rapido-valor", /19,80/);
        const alturaCaixa = async () => Math.round((await g("rapido-preco-caixa").boundingBox()).height);
        const comPreco = await alturaCaixa();
        B.ms = 1500;
        await g("lugar-destino").fill("Hotel Exemplo, Cascais");
        assert.ok(await g("rapido-gerar").isDisabled(), "o preço de Lisboa não serve para Cascais");
        assert.equal(await g("rapido-valor").count(), 0, "o preço antigo sai do ecrã");
        assert.equal(await alturaCaixa(), comPreco, "a caixa não muda de altura à espera do preço: empurrava os botões de baixo e o toque perdia-se");
        await fotoVenda("4-transfer-a-espera-do-preco");
        await texto("rapido-valor", /31,50/); // 35 € com os mesmos 10 %
        await texto("rapido-gerar", /Gerar o link/);
        await g("lugar-destino").fill("Évora");
        assert.ok(await g("rapido-gerar").isDisabled());
        await g("rapido-grupo").waitFor({ state: "detached" });
        await g("rapido-preco").waitFor();
        assert.equal(await g("rapido-preco").inputValue(), "", "o valor do destino anterior não passa por proposta");
        await g("lugar-destino").fill("Hotel Exemplo, Cascais");
        await texto("rapido-valor", /31,50/);
        await g("rapido-pessoas-mais").click();
        assert.ok(await g("rapido-gerar").isDisabled(), "outras pessoas: espera pelo preço");
        await texto("rapido-gerar", /Gerar o link/);
        await g("rapido-gerar").click();
        await g("venda-estado").waitFor();
        assert.deepEqual([ultimo("crmVendaCriar").preco, ultimo("crmVendaCriar").pessoas, ultimo("crmVendaCriar").destino.texto], [31.5, 2, "Hotel Exemplo, Cascais"]);
      });

      await caso("transfer completo: o mesmo", async ({ g, valor }) => {
        await g("fazer-orcamento").click();
        await g("venda-modo-completo").click();
        await g("lugar-origem").fill("Aeroporto de Lisboa");
        await g("lugar-destino").fill("Hotel Exemplo, Lisboa");
        await g("venda-data").fill(daqui(10));
        await g("venda-hora").selectOption("10:30");
        await valor("venda-preco", "22");
        assert.ok(!(await g("venda-confirmar").isDisabled()));
        B.ms = 1200;
        await g("lugar-destino").fill("Hotel Exemplo, Cascais");
        assert.ok(await g("venda-confirmar").isDisabled());
        assert.equal(await g("venda-preco").inputValue(), "");
        await valor("venda-preco", "35");
        assert.ok(!(await g("venda-confirmar").isDisabled()));
      });

      await caso("passeio: 2 pessoas já escolhidas e os preços à vista; 3 e 4 mudam; 1 ou 5 vão ao grupo", async ({ g, texto, valor, fotoVenda }) => {
        await g("fazer-orcamento").click();
        await g("tipo-passeio").click();
        assert.equal(await g("venda-pessoas").innerText(), "2");
        await texto("opcao-preco-PASSEIO_SINTRA", /159,00 €/);
        await texto("opcao-preco-PASSEIO_FATIMA_OBIDOS", /229,00 €/);
        assert.match(await g("opcao-PASSEIO_SINTRA").innerText(), /Sintra e Cascais/);
        await fotoVenda("5-passeio");
        await g("opcao-PASSEIO_FATIMA_OBIDOS").click();
        assert.equal(await g("lugar-destino").inputValue(), "Fátima e Óbidos");
        for (const [n, a, b] of [[3, /261,00/, /201,00/], [4, /348,00/, /268,00/]]) {
          await g("venda-pessoas-mais").click();
          await texto("opcao-preco-PASSEIO_FATIMA_OBIDOS", a);
          await texto("opcao-preco-PASSEIO_SINTRA", b);
          assert.equal(await g("venda-pessoas").innerText(), String(n));
        }
        await g("lugar-origem").fill("Hotel Exemplo, Lisboa");
        await g("venda-data").fill(daqui(10));
        await g("venda-hora").selectOption("09:00");
        await valor("venda-preco", "348");
        await fotoVenda("6-passeio-4-pessoas");
        await g("venda-pessoas-mais").click();
        await texto("venda-tabela", /Sem preço na tabela/);
        await g("venda-preco").fill("400");
        await texto("venda-confirmar", /Pedir aprovação/);
        await fotoVenda("7-passeio-5-pessoas");
        await g("venda-confirmar").click();
        await texto("venda-estado", /grupo HUB Preços/);
        assert.deepEqual([ultimo("crmVendaCriar").servico, ultimo("crmVendaCriar").pessoas, ultimo("crmVendaCriar").preco], ["PASSEIO_FATIMA_OBIDOS", 5, 400]);
      });

      await caso("jantar: três escolhas com preço; se faltar o preço, «Preço por confirmar» e não se gera o link", async ({ g, texto, valor, fotoVenda }) => {
        B.semPreco = "MESA_IDA";
        await g("fazer-orcamento").click();
        await g("tipo-jantar").click();
        await texto("opcao-preco-MESA_IDA_VOLTA", /44,00 €/);
        await texto("opcao-preco-MESA", /3,00 €/);
        await texto("opcao-preco-MESA_IDA", /Preço por confirmar/);
        await g("opcao-MESA_IDA").click();
        await g("lugar-origem").fill("Hotel Exemplo, Lisboa");
        await g("lugar-destino").fill("Restaurante Exemplo, Lisboa");
        await g("venda-data").fill(daqui(10));
        await g("venda-hora-mesa").selectOption("20:00");
        await texto("venda-tabela", /Preço por confirmar/);
        assert.equal(await g("venda-preco").count(), 0);
        assert.ok(await g("venda-confirmar").isDisabled());
        await fotoVenda("8-jantar-sem-preco");
        await g("opcao-MESA_IDA_VOLTA").click();
        assert.equal(await g("lugar-destino").inputValue(), "Restaurante Exemplo, Lisboa", "entre jantares fica tudo");
        await valor("venda-preco", "44");
        await valor("venda-hora", "19:30");
        await fotoVenda("9-jantar");
        await g("venda-confirmar").click();
        await g("venda-estado").waitFor();
        assert.equal(ultimo("crmVendaCriar").horaMesa, "20:00");
      });

      await caso("outro: o que a tabela tem a mais; o Transfer volta a 1 pessoa", async ({ g, texto, fotoVenda }) => {
        await g("fazer-orcamento").click();
        await g("tipo-passeio").click();
        await g("tipo-outro").click();
        await texto("opcao-HORA_CARRO", /Carro à hora[\s\S]*40,00 €/);
        await fotoVenda("10-outro");
        await g("tipo-transfer").click();
        assert.equal(await g("rapido-pessoas").innerText(), "1");
        await fotoVenda("11-transfer");
      });
    } finally { await browser.close(); }
  });
}
