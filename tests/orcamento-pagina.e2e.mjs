// A página do orçamento (/p/…) com os textos definitivos (15/12), no telemóvel. Usa /p/ENSAIO, que só existe com
// ORCAMENTO_ENSAIO=1 no servidor (dados inventados; nada vai à Stripe). Antes: npm run build.
// Correr: node --test tests/orcamento-pagina.e2e.mjs · Capturas (opcional): ORCAMENTO_CAPTURAS=pasta
import "./apoio/rede-fechada-browser.mjs";
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { chromium, webkit } from "playwright";

const PORTA = 3116;
const BASE = `http://127.0.0.1:${PORTA}`;
const CAPTURAS = process.env.ORCAMENTO_CAPTURAS || "";
let site;

async function esperar(url, ms = 60_000) {
  const fim = Date.now() + ms;
  while (Date.now() < fim) {
    try { if ((await fetch(url)).status < 500) return; } catch { /* a arrancar */ }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error("o site não arrancou");
}
before(async () => {
  site = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(PORTA), "-H", "127.0.0.1"], { stdio: "ignore", env: { ...process.env, ORCAMENTO_ENSAIO: "1", ORCAMENTO_PAGINA: "" } });
  await esperar(`${BASE}/login`);
});
after(() => site?.kill());

const TELEMOVEL = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };

function contraste(a, b) {
  const lum = (c) => {
    const [r, g, bl] = c.match(/[\d.]+/g).slice(0, 3).map((x) => { const v = Number(x) / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [l1, l2] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}

/** a ordem das partes na página, de cima para baixo */
async function ordem(page) {
  return page.evaluate(() => {
    const ids = ["orcamento-titulo", "orcamento-subtitulo", "orcamento-rota", "orcamento-data", "orcamento-passageiros", "orcamento-nota", "orcamento-pontos", "orcamento-precos", "orcamento-pagar", "orcamento-rodape"];
    return ids.filter((id) => document.querySelector(`[data-testid="${id}"]`)).sort((a, b) => document.querySelector(`[data-testid="${a}"]`).getBoundingClientRect().top - document.querySelector(`[data-testid="${b}"]`).getBoundingClientRect().top);
  });
}

for (const [nomeMotor, motor] of [["chromium", chromium], ["webkit", webkit]]) {
  test(`página do orçamento · ${nomeMotor}`, async (t) => {
    const browser = await motor.launch();
    const ctx = await browser.newContext(TELEMOVEL);
    const page = await ctx.newPage();
    const foto = async (nome) => CAPTURAS && nomeMotor === "chromium" && page.screenshot({ path: `${CAPTURAS}/${nome}.png`, fullPage: true });
    try {
      await t.test("PT com desconto: a ordem, os textos, o riscado grande, o prazo, um só botão", async () => {
        await page.goto(`${BASE}/p/ENSAIO?L=PT&desconto=1`);
        await page.getByTestId("orcamento-titulo").waitFor();
        assert.deepEqual(await ordem(page), ["orcamento-titulo", "orcamento-subtitulo", "orcamento-rota", "orcamento-data", "orcamento-passageiros", "orcamento-nota", "orcamento-pontos", "orcamento-precos", "orcamento-pagar", "orcamento-rodape"]);
        assert.equal(await page.getByTestId("orcamento-titulo").innerText(), "O seu transfer, com o preço já fechado");
        assert.equal(await page.getByTestId("orcamento-subtitulo").innerText(), "Falta só confirmar. Depois disso, o transporte deixa de ser assunto.");
        const rota = await page.getByTestId("orcamento-rota").innerText();
        assert.match(rota, /DE[\s\S]*Aeroporto de Lisboa[\s\S]*PARA[\s\S]*Hotel Inventado/i);
        assert.ok(!/Humberto|Alameda/.test(rota), "o aeroporto de Lisboa aparece só com o nome curto");
        assert.equal(await page.getByTestId("orcamento-passageiros").innerText(), "2");
        assert.match(await page.locator(".or-det").innerText(), /Passageiros/);
        assert.match(await page.getByTestId("orcamento-nota").innerText(), /^Uma nota da sua consultora/i);
        const pontos = (await page.getByTestId("orcamento-pontos").locator("li").allInnerTexts()).map((s) => s.replace(/\s+/g, " ").trim());
        assert.deepEqual(pontos, ["Preço fechado O valor fica fechado hoje, antes da viagem.", "Voo acompanhado Seguimos o seu voo em tempo real.", "Na sua língua Qualquer alteração trata-se por WhatsApp, em português."]);
        const precos = await page.getByTestId("orcamento-precos").innerText();
        assert.match(precos, /Preço da tabela/i);
        assert.match(precos, /O seu preço hoje/i);
        assert.match(await page.getByTestId("orcamento-tabela").innerText(), /22,00/);
        assert.match(await page.getByTestId("orcamento-valor").innerText(), /19,80/);
        const [grande, pequeno] = await page.evaluate(() => ["orcamento-tabela", "orcamento-valor"].map((id) => parseFloat(getComputedStyle(document.querySelector(`[data-testid="${id}"]`)).fontSize)));
        assert.ok(grande > pequeno, `a tabela riscada (${grande}px) maior do que o preço de hoje (${pequeno}px)`);
        assert.equal(await page.locator('[data-testid="orcamento-tabela"] s').count(), 1, "riscado");
        assert.equal(await page.getByTestId("orcamento-prazo").innerText(), "Condição para quem reserva hoje, válida até às 23:59 (hora de Lisboa). Depois, este link passa ao preço da tabela.");
        assert.match(await page.getByTestId("orcamento-pagar").innerText(), /^Confirmar e pagar 19,80\s?€$/);
        assert.equal(await page.locator("main a, main button").count(), 1, "um só botão");
        assert.equal(await page.getByTestId("orcamento-rodape").innerText(), "Pagamento seguro por cartão, através da Stripe. HUB Transfer · RNAVT 12529");
        assert.ok(!/\bCarro\b/.test(await page.locator("main").innerText()), "sem o rótulo «Carro»");
        // todo o texto ≥ 7:1 (ao sol)
        const pares = await page.evaluate(() => {
          const fundo = (el) => { while (el) { const c = getComputedStyle(el).backgroundColor; if (c !== "rgba(0, 0, 0, 0)" && c !== "transparent") return c; el = el.parentElement; } return "rgb(255, 255, 255)"; };
          return [...document.querySelectorAll("main *")].filter((el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())).map((el) => ({ t: el.textContent.trim().slice(0, 30), cor: getComputedStyle(el).color, fundo: fundo(el) }));
        });
        for (const p of pares) assert.ok(contraste(p.cor, p.fundo) >= 7, `«${p.t}» ${contraste(p.cor, p.fundo).toFixed(2)}:1`);
        await foto("orcamento-PT-com-desconto");
      });

      await t.test("PT sem desconto: «Preço fechado», sem riscado nem prazo", async () => {
        await page.goto(`${BASE}/p/ENSAIO?L=PT`);
        await page.getByTestId("orcamento-titulo").waitFor();
        assert.equal(await page.getByTestId("orcamento-tabela").count(), 0);
        assert.equal(await page.getByTestId("orcamento-prazo").count(), 0);
        assert.match(await page.getByTestId("orcamento-precos").innerText(), /^Preço fechado/i);
        assert.match(await page.getByTestId("orcamento-pagar").innerText(), /^Confirmar e pagar 22,00\s?€$/);
        await foto("orcamento-PT-sem-desconto");
      });

      await t.test("EN com e sem desconto", async () => {
        await page.goto(`${BASE}/p/ENSAIO?L=EN&desconto=1`);
        await page.getByTestId("orcamento-titulo").waitFor();
        assert.equal(await page.getByTestId("orcamento-titulo").innerText(), "Your transfer, with the price already set");
        assert.match(await page.getByTestId("orcamento-nota").innerText(), /^A note from your consultant/i);
        assert.match(await page.getByTestId("orcamento-precos").innerText(), /Standard price[\s\S]*Your price today/i);
        assert.match(await page.getByTestId("orcamento-pagar").innerText(), /^Confirm and pay /);
        assert.match(await page.getByTestId("orcamento-pontos").innerText(), /in English\./);
        assert.match(await page.getByTestId("orcamento-rota").innerText(), /FROM[\s\S]*Lisbon Airport[\s\S]*TO[\s\S]*Hotel Inventado, Rossio, Lisboa/i, "o aeroporto em inglês, o hotel como vem do Google");
        await foto("orcamento-EN-com-desconto");
        await page.goto(`${BASE}/p/ENSAIO?L=EN`);
        await page.getByTestId("orcamento-titulo").waitFor();
        assert.match(await page.getByTestId("orcamento-precos").innerText(), /^Fixed price/i);
        await foto("orcamento-EN-sem-desconto");
      });

      await t.test("partida (não começa no aeroporto): «Empresa licenciada» em vez do voo; sem nota → sem caixa", async () => {
        await page.goto(`${BASE}/p/ENSAIO?L=IT&partida=1&semNota=1`);
        await page.getByTestId("orcamento-titulo").waitFor();
        const p = await page.getByTestId("orcamento-pontos").innerText();
        assert.match(p, /Azienda autorizzata/);
        assert.ok(!/Volo monitorato/.test(p));
        assert.equal(await page.getByTestId("orcamento-nota").count(), 0);
        assert.match(await page.getByTestId("orcamento-rota").innerText(), /Hotel Inventado, Rossio, Lisboa[\s\S]*Aeroporto di Lisbona/i, "o aeroporto em italiano no «Para»");
      });
    } finally {
      await browser.close();
    }
  });
}
