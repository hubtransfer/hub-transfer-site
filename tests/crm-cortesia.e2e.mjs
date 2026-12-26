// 22/12: o botão «Juntar mesa de cortesia» no Rápido e no Completo (iPhone e computador). Backend FALSO, dados inventados, datas daqui a 10 dias.
// Antes: npm run build. Correr: node --test tests/crm-cortesia.e2e.mjs · Capturas (opcional): CRM_CAPTURAS=pasta
import "./apoio/rede-fechada-browser.mjs";
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { chromium, webkit, devices } from "playwright";

const D = Number(process.env.PORTA_MAIS) || 0, PORTA = 3138 + D, PB = 3238 + D, BASE = `http://127.0.0.1:${PORTA}`, CAPTURAS = process.env.CRM_CAPTURAS || "";
const HOJE = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Lisbon" }).format(new Date());
const daqui = (n) => new Date(Date.parse(`${HOJE}T12:00:00Z`) + n * 86400e3).toISOString().slice(0, 10), DIA = daqui(10), OUTRO = daqui(11);
let B;
const repor = () => { B = { pedidos: [], antigo: false, recusar: null }; };
repor();
function crm(p) {
  const mesa = /^MESA/.test(p.servico || ""), sug = { TRANSFER: 22, PASSEIO_SINTRA: 159, MESA_IDA_VOLTA: 44, MESA: 3 }[p.servico] ?? null;
  switch (p.action) {
    case "crmEntrar": return { ok: true, cracha: "cracha-falso", nome: "Rita", expiraEm: new Date(Date.now() + 3.6e6).toISOString() };
    case "crmFila": return { ok: true, hoje: HOJE, dia: HOJE, modo: "fila", total: 0, mostrados: 0, foraDaFila: {}, clientes: [], seguinte: null, feitas: [] };
    case "crmNovoCliente": return { ok: true, criado: true, ref: "C-0999" };
    case "crmVendaServicos": return { ok: true, descontoMax: 15, admin: false, ensaio: false, falta: [], modos: { VIAGEM: "age" }, envio: "age", servicos: [["TRANSFER", "Transfer", 1, true], ["PASSEIO_SINTRA", "Passeio a Sintra", 1, true], ["MESA_IDA_VOLTA", "Mesa com ida e volta", 2, false], ["MESA", "Marcação de mesa", 0, false]].map(([codigo, nome, viagens, cortesia]) => ({ codigo, nome, viagens, transfer: codigo === "TRANSFER", ...(B.antigo ? {} : { cortesia }) })) };
    case "crmVendaCotar": return { ok: true, sugerido: sug, regra: "tabela", viatura: "", descontoMax: 15, admin: false, valor: sug, desconto: 0, precisaAprovacao: false, motivoAprovacao: "", horaRecolhaSugerida: "", erros: [], avisos: [] };
    case "crmVendaCriar": {
      if (B.recusar) return { ok: false, motivo: "dados", erros: B.recusar };
      if (mesa && p.cortesia) return { ok: false, motivo: "dados", erros: [{ campo: "cortesia", motivo: "servico" }] };
      B.venda = { id: "V-0001", estado: "espera", servico: p.servico, resumo: `Venda inventada · ${p.pessoas} pax`, cortesia: p.cortesia ? { ...p.cortesia, restaurante: p.cortesia.restaurante.texto } : null, sugerido: sug, valor: p.preco, desconto: 0, aprovadoPor: "", carrinho: "", pagamento: "", enviado: false, reenvios: 2 };
      return { ok: true, venda: B.venda };
    }
    case "crmVendaEstado": return { ok: true, venda: B.venda };
  }
  return { ok: false, motivo: "acao_desconhecida" };
}
let site, back;
before(async () => {
  back = createServer((req, res) => {
    let b = "";
    req.on("data", (c) => (b += c));
    req.on("end", () => {
      let p = {};
      try { p = JSON.parse(b); } catch { /* nada */ }
      B.pedidos.push(p);
      res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify(crm(p)));
    });
  });
  await new Promise((r) => back.listen(PB, "127.0.0.1", r));
  site = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(PORTA), "-H", "127.0.0.1"], { stdio: "ignore", env: { ...process.env, GAS_WEBAPP_URL: `http://127.0.0.1:${PB}/exec`, CRM_LINK_SEGREDO: "", STRIPE_SECRET_KEY: "", GEMINI_API_KEY: "" } });
  for (let i = 0; i < 200; i++) { try { if ((await fetch(`${BASE}/assistente`)).ok) return; } catch { /* a arrancar */ } await new Promise((r) => setTimeout(r, 300)); }
  throw new Error("o site não arrancou");
});
after(() => { site?.kill(); back?.close(); back?.closeAllConnections(); });

for (const [nome, motor, opcoes] of [["iphone", webkit, devices["iPhone 13"]], ["computador", chromium, { viewport: { width: 1280, height: 860 } }]])
  test(`mesa de cortesia · ${nome}`, async (t) => {
    const browser = await motor.launch();
    const quantos = (a) => B.pedidos.filter((p) => p.action === a).length, ultimo = (a) => B.pedidos.filter((p) => p.action === a).at(-1);
    const caso = (titulo, prepara, f) => t.test(titulo, async () => {
      repor(); prepara?.();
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
      await g("tipo-transfer").waitFor();
      const foto = async (n, id) => {
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), "sem deslize horizontal");
        if (!CAPTURAS) return;
        await page.evaluate((i) => {
          for (const e of document.querySelectorAll("*")) if (getComputedStyle(e).position === "sticky") { e.dataset.presa = "1"; e.style.position = "static"; }
          document.querySelector(`[data-testid="venda"] [data-testid="${i}"]`).scrollIntoView({ block: "center" });
        }, id);
        await page.waitForTimeout(300);
        await page.screenshot({ path: `${CAPTURAS}/${nome}-${n}.png` });
        await page.evaluate(() => { for (const e of document.querySelectorAll("[data-presa]")) e.style.position = ""; });
      };
      const transfer = async () => {
        await g("lugar-origem").fill("Aeroporto de Lisboa");
        await g("lugar-destino").fill("Hotel Exemplo, Lisboa");
        await g("rapido-dia").fill(DIA);
        await g("rapido-hora").selectOption("14:20");
        await g("rapido-pessoas-mais").click();
        await g("rapido-valor").waitFor();
        await page.waitForFunction(() => !document.querySelector('[data-testid="rapido-gerar"]').disabled);
      };
      try { await f({ page, v, g, foto, transfer }); } finally { await page.context().close(); }
    });
    try {
      await caso("Rápido, transfer: juntar, preencher, mudar o dia e as pessoas; o preço não se pede outra vez; a venda mostra a mesa", null, async ({ page, g, foto, transfer }) => {
        await transfer();
        await foto("1-botao", "cortesia-juntar");
        const n = quantos("crmVendaCotar"), preco = await g("rapido-valor").innerText();
        await g("cortesia-juntar").click();
        assert.deepEqual([await g("cortesia-data").inputValue(), await g("cortesia-pessoas").innerText()], [DIA, "2"], "começa com o dia e as pessoas da viagem");
        assert.match(await g("venda-falta").innerText(), /o restaurante da mesa, a hora da mesa/);
        assert.ok(await g("rapido-gerar").isDisabled());
        await g("lugar-mesa").fill("Restaurante Exemplo, Lisboa");
        await g("cortesia-data").fill(OUTRO);
        await g("cortesia-hora").selectOption("20:30");
        await g("cortesia-pessoas-mais").click();
        await foto("2-campos", "cortesia");
        await page.waitForTimeout(1200);
        assert.equal(quantos("crmVendaCotar"), n, "a mesa não pede o preço outra vez");
        assert.equal(await g("rapido-valor").innerText(), preco);
        await g("rapido-gerar").click();
        await g("venda-cortesia").waitFor();
        const c = ultimo("crmVendaCriar");
        assert.deepEqual(c.cortesia, { restaurante: { texto: "Restaurante Exemplo, Lisboa" }, data: OUTRO, horaMesa: "20:30", pessoas: 3 });
        assert.deepEqual([c.preco, c.pessoas, c.data, "horaMesa" in c], [22, 2, DIA, false]);
        assert.match(await g("venda-cortesia").innerText(), /0 €[\s\S]*Restaurante Exemplo, Lisboa · \d\d\/\d\d\/\d{4} às 20:30 · 3 pessoas[\s\S]*Ainda não está garantida/);
        assert.ok(B.pedidos.every((p) => p.action !== "crmVendaCotar" || !("cortesia" in p)));
        await foto("3-resumo", "venda-cortesia");
      });
      await caso("«Tirar a mesa» deixa de a enviar", null, async ({ g, transfer }) => {
        await transfer();
        await g("cortesia-juntar").click();
        await g("lugar-mesa").fill("Restaurante Exemplo");
        await g("cortesia-tirar").click();
        await g("rapido-gerar").click();
        await g("venda-estado").waitFor();
        assert.equal("cortesia" in ultimo("crmVendaCriar"), false);
        assert.equal(await g("venda-cortesia").count(), 0);
      });
      await caso("um erro do HUB-Central aparece em português", () => { B.recusar = [{ campo: "cortesia.data", motivo: "passado" }]; }, async ({ g, transfer, foto }) => {
        await transfer();
        await g("cortesia-juntar").click();
        await g("lugar-mesa").fill("Restaurante Exemplo");
        await g("cortesia-hora").selectOption("20:30");
        await g("rapido-gerar").click();
        await g("venda-erro").waitFor();
        assert.equal(await g("venda-erro").innerText(), "O dia e a hora da mesa já passaram.");
        assert.match(await g("cortesia").innerText(), /O dia e a hora da mesa já passaram/);
        await foto("4-erro", "cortesia");
      });
      await caso("passeio leva; jantar e mesa sozinha não; ao mudar, a mesa sai", null, async ({ g }) => {
        await g("tipo-passeio").click();
        await g("opcao-PASSEIO_SINTRA").click();
        await g("cortesia-juntar").click();
        await g("lugar-mesa").fill("Restaurante Exemplo");
        await g("tipo-jantar").click();
        for (const c of ["MESA_IDA_VOLTA", "MESA"]) {
          await g(`opcao-${c}`).click();
          await g("venda-hora-mesa").waitFor();
          assert.equal(await g("cortesia-juntar").count() + await g("cortesia").count(), 0);
        }
        await g("tipo-transfer").click();
        await g("cortesia-juntar").waitFor();
        assert.equal(await g("cortesia").count(), 0, "a mesa anterior saiu");
      });
      await caso("Completo: passeio com a mesa; trocar de modo não perde o que está escrito", null, async ({ g, foto }) => {
        await g("venda-modo-completo").click();
        await g("servico-PASSEIO_SINTRA").click();
        await g("lugar-origem").fill("Hotel Exemplo, Lisboa");
        await g("venda-data").fill(DIA);
        await g("venda-hora").selectOption("09:00");
        await g("venda-pessoas-mais").click();
        await g("cortesia-juntar").click();
        await g("lugar-mesa").fill("Restaurante Exemplo, Lisboa");
        await g("cortesia-hora").selectOption("20:00");
        await g("venda-modo-rapido").click();
        assert.equal(await g("lugar-mesa").inputValue(), "Restaurante Exemplo, Lisboa");
        await foto("5-passeio", "cortesia");
        await g("venda-modo-completo").click();
        await g("venda-confirmar").click();
        await g("venda-cortesia").waitFor();
        assert.deepEqual(ultimo("crmVendaCriar").cortesia, { restaurante: { texto: "Restaurante Exemplo, Lisboa" }, data: DIA, horaMesa: "20:00", pessoas: 2 });
      });
      await caso("o HUB-Central antigo (sem o campo): não há botão", () => { B.antigo = true; }, async ({ g, transfer }) => {
        await transfer();
        assert.equal(await g("cortesia-juntar").count(), 0);
        await g("venda-modo-completo").click();
        await g("servico-PASSEIO_SINTRA").click();
        assert.equal(await g("cortesia-juntar").count(), 0);
      });
    } finally { await browser.close(); }
  });
