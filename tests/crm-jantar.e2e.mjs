// 22/12: o jantar com a hora da mesa e o restaurante, e os passeios com o destino posto sozinho (iPhone e computador). Backend FALSO, com as
// regras do CRM_VENDA.js; dados inventados; datas daqui a 10 dias. Antes: npm run build. Correr: node --test tests/crm-jantar.e2e.mjs
import "./apoio/rede-fechada-browser.mjs";
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { chromium, webkit, devices } from "playwright";

const PORTA = 3133, PB = 3233, BASE = `http://127.0.0.1:${PORTA}`, CAPTURAS = process.env.CRM_CAPTURAS || "";
const dorme = (ms) => new Promise((r) => setTimeout(r, ms));
const HOJE = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Lisbon" }).format(new Date());
const DIA = new Date(Date.parse(`${HOJE}T12:00:00Z`) + 10 * 86400e3).toISOString().slice(0, 10);
const SERVICOS = [["TRANSFER", "Transfer (aeroporto ou entre moradas)", 1, true], ["MESA_IDA_VOLTA", "Mesa com ida e volta", 2], ["MESA_IDA", "Mesa com ida", 1], ["MESA", "Marcação de mesa", 0],
  ["PASSEIO_SINTRA", "Passeio a Sintra", 1], ["PASSEIO_FATIMA_OBIDOS", "Passeio a Fátima e Óbidos", 1]].map(([codigo, nome, viagens, transfer = false]) => ({ codigo, nome, viagens, transfer }));
const PRECO = { MESA: () => 3, MESA_IDA: () => 25, MESA_IDA_VOLTA: () => 44, PASSEIO_SINTRA: (n) => ({ 2: 159, 3: 201, 4: 268 })[n], PASSEIO_FATIMA_OBIDOS: (n) => ({ 2: 229, 3: 261, 4: 348 })[n], TRANSFER: () => 22 };

let B;
const repor = () => { B = { pedidos: [], ms: 0, antigo: false, cotarFalha: false, recusar: null }; };
const min = (h) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3)), hora = (m) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
function crm(p) {
  if (p.action === "crmEntrar") return { ok: true, cracha: "cracha-falso", nome: "Rita", expiraEm: new Date(Date.now() + 3.6e6).toISOString() };
  if (p.action === "crmFila") return { ok: true, hoje: HOJE, dia: HOJE, modo: "fila", total: 0, mostrados: 0, foraDaFila: {}, clientes: [], seguinte: null, feitas: [] };
  if (p.action === "crmNovoCliente") return { ok: true, criado: true, ref: "C-0999" };
  if (p.action === "crmVendaServicos") return { ok: true, servicos: SERVICOS, descontoMax: 15, admin: false, ensaio: false, falta: [], modos: { VIAGEM: "age" }, envio: "age" };
  const mesa = /^MESA/.test(p.servico || ""), sug = PRECO[p.servico]?.(p.pessoas) ?? null;
  if (p.action === "crmVendaCotar") {
    if (B.cotarFalha) return null;
    const rec = mesa && p.servico !== "MESA" && p.horaMesa ? hora(min(p.horaMesa) - (/Cascais/.test(p.destino?.texto || "") ? 45 : 30)) : "";
    return { ok: true, sugerido: sug, regra: "tabela", viatura: "MPV", descontoMax: 15, admin: false, valor: sug, desconto: 0, precisaAprovacao: sug === null, motivoAprovacao: "", ...(B.antigo ? {} : { horaRecolhaSugerida: rec }), erros: [], avisos: [] };
  }
  if (p.action === "crmVendaCriar") {
    if (B.recusar) return { ok: false, motivo: "dados", erros: B.recusar };
    const erros = [];
    if (mesa && !p.destino) erros.push({ campo: "destino", motivo: "invalido" });
    if (mesa && !p.horaMesa) erros.push({ campo: "horaMesa", motivo: "formato" });
    if (erros.length) return { ok: false, motivo: "dados", erros };
    return { ok: true, venda: { id: "V-0001", estado: "espera", servico: p.servico, resumo: `${SERVICOS.find((s) => s.codigo === p.servico).nome} · ${p.horaMesa ? `mesa ${p.horaMesa}${p.servico === "MESA" ? "" : ` (recolha ${p.hora})`}` : p.hora} · ${p.destino?.texto || ""} · ${p.pessoas} pax`, sugerido: sug, valor: p.preco, desconto: 0, aprovadoPor: "", carrinho: "", pagamento: "", enviado: false, reenvios: 2 } };
  }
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
      B.pedidos.push(p);
      if (p.action === "crmVendaCotar" && B.ms) await dorme(B.ms);
      const r = crm(p);
      res.writeHead(200, { "Content-Type": "application/json" }).end(r === null ? "<html>erro</html>" : JSON.stringify(r));
    });
  });
  await new Promise((r) => back.listen(PB, "127.0.0.1", r));
  site = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(PORTA), "-H", "127.0.0.1"], { stdio: "ignore", env: { ...process.env, GAS_WEBAPP_URL: `http://127.0.0.1:${PB}/exec`, CRM_LINK_SEGREDO: "", STRIPE_SECRET_KEY: "", GEMINI_API_KEY: "" } });
  for (let i = 0; i < 200; i++) { try { if ((await fetch(`${BASE}/assistente`)).ok) return; } catch { /* a arrancar */ } await dorme(300); }
  throw new Error("o site não arrancou");
});
after(() => { site?.kill(); back?.close(); back?.closeAllConnections(); });

for (const [nome, motor, opcoes] of [["iphone", webkit, { ...devices["iPhone 13"] }], ["computador", chromium, { viewport: { width: 1280, height: 860 } }]]) {
  test(`jantar e passeios · ${nome}`, async (t) => {
    const browser = await motor.launch();
    const ultimo = (a) => B.pedidos.filter((p) => p.action === a).at(-1);
    const caso = (titulo, servico, f) => t.test(titulo, async () => {
      repor();
      const page = await (await browser.newContext(opcoes)).newPage();
      page.setDefaultTimeout(12_000);
      await page.route(/googleapis|script\.google/, (r) => r.abort());
      await page.goto(`${BASE}/assistente`);
      await page.getByTestId("codigo").fill("ABCD-EFGH-JKLM");
      await page.getByTestId("entrar").click();
      await page.getByTestId("novo-cliente-abrir").click();
      await page.getByTestId("novo-nome").fill("Cliente Exemplo");
      await page.getByTestId("novo-telefone").fill("+44 7700 900123");
      await page.getByTestId("novo-criar").click();
      const v = page.getByTestId("venda"), g = (id) => v.getByTestId(id);
      await g("venda-modo-completo").click();
      if (servico) await g(`servico-${servico}`).click();
      const valor = (id, x) => page.waitForFunction(([i, y]) => document.querySelector(`[data-testid="${i}"]`)?.value === y, [id, x]);
      const foto = async (n) => {
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), "sem deslize horizontal");
        if (!CAPTURAS) return;
        // só na captura: a barra do dia (presa ao topo) deixa de tapar o formulário
        await page.evaluate(() => { for (const e of document.querySelectorAll("*")) if (getComputedStyle(e).position === "sticky") { e.dataset.presa = "1"; e.style.position = "static"; } });
        await v.screenshot({ path: `${CAPTURAS}/${nome}-${n}.png` });
        await page.evaluate(() => { for (const e of document.querySelectorAll("[data-presa]")) e.style.position = ""; });
      };
      try { await f({ page, v, g, valor, foto }); } finally { await page.context().close(); }
    });
    try {
      await caso("mesa sozinha: pede o restaurante e a hora da mesa, e vende-se a 3 €", "MESA", async ({ v, g, valor, foto }) => {
        assert.equal(await g("lugar-origem").count(), 0, "sem recolha");
        assert.equal(await g("venda-hora").count(), 0, "sem hora de recolha");
        assert.match(await v.innerText(), /Restaurante/);
        assert.match(await g("venda-falta").innerText(), /a hora da mesa, o restaurante/);
        assert.ok(await g("venda-confirmar").isDisabled());
        await g("lugar-destino").fill("Restaurante Exemplo, Lisboa");
        await g("venda-data").fill(DIA);
        await g("venda-hora-mesa").selectOption("20:00");
        await g("venda-pessoas-mais").click();
        await valor("venda-preco", "3");
        await foto("1-mesa-sozinha");
        await g("venda-confirmar").click();
        await g("venda-estado").waitFor();
        const c = ultimo("crmVendaCriar");
        assert.deepEqual([c.servico, c.destino, c.horaMesa, c.hora, "origem" in c, c.data, c.pessoas, c.preco], ["MESA", { texto: "Restaurante Exemplo, Lisboa" }, "20:00", "20:00", false, DIA, 2, 3]);
      });

      await caso("mesa com ida e volta: a recolha sugerida entra sozinha, segue a mesa, e a escolhida à mão fica", "MESA_IDA_VOLTA", async ({ g, valor, foto }) => {
        await g("lugar-origem").fill("Hotel Exemplo, Lisboa");
        await g("lugar-destino").fill("Restaurante Exemplo, Lisboa");
        await g("venda-data").fill(DIA);
        await g("venda-pessoas-mais").click();
        await g("venda-hora-mesa").selectOption("20:00");
        await valor("venda-hora", "19:30");
        assert.equal(await g("venda-recolha-dica").innerText(), "Sugerida: 30 minutos antes da mesa. Pode mudar.");
        assert.equal(ultimo("crmVendaCotar").hora, "", "enquanto não lhe mexe, vai vazia");
        await valor("venda-preco", "44");
        await foto("2-mesa-ida-volta");
        B.ms = 1500;
        await g("venda-hora-mesa").selectOption("21:00");
        assert.equal(await g("venda-hora").inputValue(), "", "a sugestão antiga sai logo");
        assert.ok(await g("venda-confirmar").isDisabled());
        await valor("venda-hora", "20:30");
        B.ms = 0;
        await g("lugar-destino").fill("Restaurante Exemplo, Cascais");
        await valor("venda-hora", "20:15");
        assert.match(await g("venda-recolha-dica").innerText(), /45 minutos/);
        await g("venda-hora").selectOption("20:00");
        await g("venda-hora-mesa").selectOption("21:30");
        await dorme(1500);
        assert.equal(await g("venda-hora").inputValue(), "20:00", "a escolhida à mão nunca é substituída");
        await g("venda-hora").selectOption("22:00");
        assert.match(await g("venda-recolha-dica").innerText(), /antes da hora da mesa/);
        assert.ok(await g("venda-confirmar").isDisabled());
        await foto("3-recolha-depois-da-mesa");
        await g("venda-hora").selectOption("20:40");
        await g("venda-confirmar").click();
        await g("venda-estado").waitFor();
        const c = ultimo("crmVendaCriar");
        assert.deepEqual([c.origem?.texto, c.destino?.texto, c.horaMesa, c.hora, c.preco], ["Hotel Exemplo, Lisboa", "Restaurante Exemplo, Cascais", "21:30", "20:40", 44]);
      });

      await caso("mesa só com a ida: a sugerida vai na venda; com o HUB-Central antigo escreve-se à mão", "MESA_IDA", async ({ g, valor }) => {
        B.antigo = true;
        await g("lugar-origem").fill("Hotel Exemplo, Lisboa");
        await g("lugar-destino").fill("Restaurante Exemplo, Lisboa");
        await g("venda-data").fill(DIA);
        await g("venda-hora-mesa").selectOption("20:00");
        await valor("venda-preco", "25");
        assert.equal(await g("venda-recolha-dica").innerText(), "Escolha a hora de recolha.");
        assert.match(await g("venda-falta").innerText(), /a hora de recolha/);
        B.antigo = false;
        await g("venda-hora-mesa").selectOption("20:30");
        await valor("venda-hora", "20:00");
        B.recusar = [{ campo: "destino", motivo: "invalido" }];
        await g("venda-confirmar").click();
        assert.equal(await g("venda-erro").innerText(), "Escolha o restaurante.");
        B.recusar = null;
        await g("venda-confirmar").click();
        await g("venda-estado").waitFor();
        assert.deepEqual([ultimo("crmVendaCriar").horaMesa, ultimo("crmVendaCriar").hora], ["20:30", "20:00"]);
      });

      for (const [cod, destino, precos, n] of [["PASSEIO_FATIMA_OBIDOS", "Fátima e Óbidos", ["229", "261", "348"], "4-fatima"], ["PASSEIO_SINTRA", "Sintra e Cascais", ["159", "201", "268"], "5-sintra"]])
        await caso(`${destino}: o destino entra sozinho e o preço segue as pessoas`, cod, async ({ g, valor, foto }) => {
          assert.equal(await g("lugar-destino").inputValue(), destino);
          await g("lugar-origem").fill("Hotel Exemplo, Lisboa");
          await g("venda-data").fill(DIA);
          await g("venda-hora").selectOption("09:00");
          await g("venda-pessoas-mais").click();
          await valor("venda-preco", precos[0]);
          await foto(n);
          B.ms = 1500;
          await g("venda-pessoas-mais").click();
          assert.ok(await g("venda-confirmar").isDisabled(), "não se vende 3 pessoas com o preço de 2");
          assert.equal(await g("venda-preco").inputValue(), "");
          await valor("venda-preco", precos[1]);
          B.ms = 0;
          await g("venda-pessoas-mais").click();
          await valor("venda-preco", precos[2]);
          await g("venda-confirmar").click();
          await g("venda-estado").waitFor();
          const c = ultimo("crmVendaCriar");
          assert.deepEqual([c.servico, c.destino, c.pessoas, c.preco, c.hora, "horaMesa" in c], [cod, { texto: destino }, 4, Number(precos[2]), "09:00", false]);
        });

      await caso("trocar de serviço limpa o destino errado; voltar ao Rápido abre no botão certo", "PASSEIO_SINTRA", async ({ g }) => {
        await g("servico-MESA").click();
        assert.equal(await g("lugar-destino").inputValue(), "");
        await g("lugar-destino").fill("Restaurante Exemplo");
        await g("servico-PASSEIO_FATIMA_OBIDOS").click();
        assert.equal(await g("lugar-destino").inputValue(), "Fátima e Óbidos");
        await g("servico-TRANSFER").click();
        assert.equal(await g("lugar-destino").inputValue(), "");
        await g("servico-PASSEIO_SINTRA").click();
        await g("venda-modo-rapido").click();
        assert.equal(await g("tipo-passeio").getAttribute("aria-pressed"), "true");
        assert.equal(await g("lugar-destino").inputValue(), "Sintra e Cascais");
        await g("tipo-transfer").click();
        assert.equal(await g("lugar-destino").inputValue(), "");
      });

      await caso("o preço que não chega: diz-se, e «Tentar outra vez» resolve", "PASSEIO_SINTRA", async ({ g, valor }) => {
        B.cotarFalha = true;
        await g("venda-pessoas-mais").click();
        await g("venda-preco-outra-vez").waitFor();
        B.cotarFalha = false;
        await g("venda-preco-outra-vez").click();
        await valor("venda-preco", "159");
      });
    } finally { await browser.close(); }
  });
}
