// 22/12: o CRM abre na lista «Por ligar» (linhas baixas, a meta em cima), volta a ela depois de guardar, e a faixa do ensaio não tapa nada.
// HUB-Central FALSO, clientes inventados. Antes: npm run build. Correr: node --test tests/crm-lista.e2e.mjs · Capturas: CRM_CAPTURAS=pasta
import "./apoio/rede-fechada-browser.mjs";
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { chromium, webkit, devices } from "playwright";

const D = Number(process.env.PORTA_MAIS) || 0, PORTA = 3141 + D, PB = 3241 + D, BASE = `http://127.0.0.1:${PORTA}`, CAPTURAS = process.env.CRM_CAPTURAS || "";
const HOJE = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Lisbon" }).format(new Date());
const daqui = (n) => new Date(Date.parse(`${HOJE}T12:00:00Z`) + n * 86400e3).toISOString().slice(0, 10);
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const FONES = ["447700900123", "351910000101", "34600000101", "18095550101", "4915100000202", "33600000101"];
const NOMES = ["Marta Inventada", "Bruno Exemplo", "Maximiliano-Bartolomeu Exemplo", "Rosa Inventada", "Hans Exemplo", "", "Clara Exemplo", "Tomas Exemplo", "Irene Exemplo", "Oscar Exemplo", "Nadia Exemplo", "Victor Exemplo", "Elena Exemplo", "Simon Exemplo"];
const CLIENTES = NOMES.map((nome, i) => ({ ref: `C-${101 + i}`, nome, lingua: "EN", telefone: FONES[i % 6], viagens: i % 3 ? 2 : 1, novo: i % 3 === 0, ultimaViagem: `${daqui(-1)} 09:00`, canal: "DIRECTO", tipoViagem: i % 2 ? "PARTIDA" : "CHEGADA", viagemEm: `${daqui(-(i % 3))} 1${i % 9}:20`, etiqueta: ["QUENTE", "MORNO", "RECUPERAR", "AVALIAR_CHAMADA"][i % 4], nota: [5, 4, 3, null][i % 4], notaEm: "", motivo: i % 4 === 2 ? "o motorista chegou atrasado e o carro era pequeno para as malas todas que tínhamos" : "", produtos: [], ultimasOfertas: [], ultimaChamada: "", resultadoChamada: "", ligarEm: "", aSeguir: { ofertas: [], presente: { pct: 10 } },
  ...(i === 3 ? { voltaEm: `${daqui(5)} 10:00`, google: { pedidaEm: `${daqui(-1)} 12:00` } } : {}) }));
const meta = { meta: 10, feitas: 7, faltam: 3, premio: 10, ganho: 0 };
const GANHOS = { ok: true, dia: HOJE, moeda: "EUR", admin: false, configurado: true, nome: "Rita", porDefinir: [], hoje: { dia: HOJE, ganho: 14, comissoes: 14, premio: 0, vendas: 7, meta, lista: [] }, mes: { mes: HOJE.slice(0, 7), ganho: 134, comissoes: 134, premiosDia: 0, diasComPremio: [], premioMes: 0, vendas: 30, meta: { meta: 10, feitas: 4, faltam: 6, premio: 75, ganho: 0 } } };
let B;
const repor = () => { B = { pedidos: [], gravadas: [], ensaio: false }; };
repor();
function crm(p) {
  switch (p.action) {
    case "crmEntrar": return { ok: true, cracha: "cracha-falso", nome: "Rita", expiraEm: new Date(Date.now() + 3.6e6).toISOString() };
    case "crmFila": { const l = CLIENTES.filter((c) => !B.gravadas.includes(c.ref)); return { ok: true, hoje: HOJE, dia: HOJE, modo: "fila", total: l.length, mostrados: l.length, foraDaFila: {}, clientes: l, seguinte: null, feitas: [] }; }
    case "crmRegistar": if (!B.ensaio) B.gravadas.push(p.ref); return { ok: true, ensaio: B.ensaio };
    case "crmCliente": return { ok: true, cliente: CLIENTES[0], ficha: {}, naFila: true, eventos: [] };
    case "crmVendaServicos": return { ok: true, descontoMax: 15, admin: false, ensaio: false, falta: [], modos: { VIAGEM: "age" }, envio: "age", servicos: [{ codigo: "TRANSFER", nome: "Transfer", viagens: 1, transfer: true }] };
    case "crmGanhos": return GANHOS;
  }
  return { ok: true };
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
  for (let i = 0; i < 200; i++) { try { if ((await fetch(`${BASE}/assistente`)).ok) return; } catch { /* a arrancar */ } await espera(300); }
  throw new Error("o site não arrancou");
});
after(() => { site?.kill(); back?.close(); back?.closeAllConnections(); });

for (const [nome, motor, opcoes] of [["iphone", webkit, devices["iPhone 13"]], ["computador", chromium, { viewport: { width: 1366, height: 650 } }]])
  test(`abre na lista · ${nome}`, async (t) => {
    const browser = await motor.launch(), pc = nome === "computador";
    const caso = (titulo, f, extra = {}) => t.test(titulo, async () => {
      repor();
      const page = await (await browser.newContext({ ...opcoes, ...extra })).newPage();
      page.setDefaultTimeout(12_000);
      await page.route(/googleapis|script\.google/, (r) => r.abort());
      await page.route("**/api/reserva/equipa**", (r) => r.fulfill({ json: { ok: true, equipa: "ligada", espera: 0, prioridade: 0, mudouPor: "Exemplo", mudouEm: `${HOJE} 09:00` } }));
      await page.goto(`${BASE}/assistente`);
      await page.getByTestId("codigo").fill("ABCD-EFGH-JKLM");
      await page.getByTestId("entrar").click();
      const g = (id) => page.locator(`[data-testid="${id}"]:visible`);
      const linha = (ref) => page.locator(`[data-testid="item-lista"][data-ref="${ref}"]`);
      const foto = async (n) => {
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), "sem deslize horizontal");
        if (CAPTURAS) { await espera(400); await page.screenshot({ path: `${CAPTURAS}/${nome}-${n}.png` }); }
      };
      const cartao = (ref) => page.locator(`[data-testid="proxima"][data-ref="${ref}"]:visible`).waitFor();
      const marcado = async () => { await g("a-seguir").waitFor(); assert.equal(await g("a-seguir").count(), 1); return page.locator('[data-testid="item-lista"]:has([data-testid="a-seguir"])').getAttribute("data-ref"); };
      const rola = async (ref) => { await linha(ref).evaluate((e) => window.scrollTo(0, e.getBoundingClientRect().top + scrollY - 300)); await espera(100); };
      const topo = async (ref) => Math.round((await linha(ref).boundingBox()).y);
      await g("lista").waitFor();
      await page.waitForFunction(() => document.querySelectorAll('[data-testid="bolinhas"] [data-pintada="1"]').length === 7);
      try { await f({ page, g, linha, foto, cartao, marcado, rola, topo }); } finally { await page.context().close(); }
    });
    try {
      await caso("o início: a lista, a meta em cima, nenhum cliente aberto; linhas baixas com tudo", async ({ page, g, linha, foto, marcado }) => {
        await espera(2500);
        assert.equal(await g("proxima").count(), 0);
        assert.equal(await g("voltar").count(), 0);
        assert.equal(await marcado(), "C-101");
        assert.equal(await g("item-lista").count(), 14);
        const m = await g("ganhos").boundingBox(), l1 = await linha("C-101").boundingBox(), l2 = await linha("C-102").boundingBox();
        assert.ok(m.y + m.height < l1.y, "a meta por cima da lista");
        if (pc) assert.ok(l2.y + l2.height <= 650, `os primeiros clientes à vista num portátil: ${l2.y + l2.height}`);
        await foto("1-inicio");
        for (const r of ["C-101", "C-102", "C-103", "C-104", "C-106"]) {
          const c = await linha(r).boundingBox(), a = await linha(r).getByTestId("ligar").boundingBox(), o = await linha(r).getByTestId("fazer-orcamento").boundingBox();
          const max = r === "C-104" ? (pc ? 120 : 170) : r === "C-103" ? (pc ? 95 : 145) : pc ? 76 : 126; // C-104 tem todas as etiquetas; C-103 tem o motivo
          assert.ok(c.height <= max, `${r}: linha com ${c.height}`);
          assert.ok(Math.abs(a.y - o.y) < 2 && a.x + a.width < o.x, "lado a lado");
          assert.ok(a.height >= (pc ? 34 : 40) && o.height >= (pc ? 34 : 40) && a.width >= (pc ? 60 : 120), `${r}: fáceis de tocar`);
        }
        const x = (await linha("C-104").innerText()).replace(/\s+/g, " ");
        assert.doesNotMatch(await g("lista").innerText(), /[A-Z]{2,}_[A-Z]/, "nenhum código em bruto");
        assert.match(x, /Avaliar chamada/);
        assert.match(x, /Rosa .*(Morno|Quente|Avaliar|AVALIAR).*Partiu .*Sem avaliação.*Cliente novo.*Já tem a volta: .*Avaliação pedida/i);
        assert.match(await linha("C-103").innerText(), /Motivo: «o motorista chegou/);
        await linha("C-103").evaluate((e) => window.scrollTo(0, e.getBoundingClientRect().top + scrollY - 200));
        await foto("2-lista");
      });
      if (!pc) await caso("23/12: ao abrir veem-se dois clientes inteiros sem deslizar; a meta em cima, ao centro; o resto abre com um toque", async ({ page, g, linha, foto }) => {
        await g("equipa-fila").waitFor({ state: "detached" }).catch(() => {});
        await page.getByRole("button", { name: /Equipa · Ligada/ }).waitFor();
        const vp = page.viewportSize(), l1 = await linha("C-101").boundingBox(), l2 = await linha("C-102").boundingBox();
        assert.equal(await page.evaluate(() => scrollY), 0);
        assert.ok(l2.y + l2.height <= vp.height - 12, `o 2.º cliente acaba em ${l2.y + l2.height} de ${vp.height}`);
        const v = await g("ganho-hoje").boundingBox(), b = await g("bolinhas").boundingBox(), es = await g("passeios-hoje").boundingBox(), q = await g("resumo").boundingBox(), eq = await page.getByRole("button", { name: /Equipa ·/ }).boundingBox();
        assert.ok(Math.abs((b.x + es.x + es.width) / 2 - vp.width / 2) < 3 && v.y < b.y && b.y < eq.y && q.y + q.height < l1.y, "a meta em cima e ao centro");
        for (const id of ["contagem", "ganho-premio", "resumo-mais"]) assert.equal(await g(id).count(), 1, id);
        const resto = ["ganho-mes", "ganho-passeios", "ganhos-abrir", "equipa-fila", "incentivo", "cont-atendidas", "cont-vendas-hoje", "cont-vendas-semana", "cont-google-pedidas", "cont-google-feitas"];
        for (const id of resto) assert.equal(await g(id).count(), 0, `${id} recolhido`);
        await g("resumo-mais").click();
        for (const id of resto) assert.equal(await g(id).count(), 1, `${id} abre com um toque`);
        await foto("8-mais-aberto");
        await g("resumo-mais").click();
        assert.equal(Math.round((await linha("C-101").boundingBox()).y), Math.round(l1.y), "fecha e fica como estava");
        await page.getByRole("button", { name: /Equipa · Ligada/ }).click(); // desligar continua a perguntar a hora
        const sel = await page.locator("#equipa-volta").boundingBox();
        assert.ok(sel.x >= 0 && sel.x + sel.width <= vp.width);
        await foto("9-equipa-desligar");
      });
      if (pc) await caso("23/12: no computador está tudo à vista, sem «Mais»", async ({ g }) => {
        assert.equal(await g("resumo-mais").count(), 0);
        for (const id of ["ganho-mes", "ganho-passeios", "ganhos-abrir", "equipa-fila", "incentivo", "cont-google-feitas"]) assert.equal(await g(id).count(), 1, id);
      });
      await caso("num telemóvel estreito também cabe", async ({ page, g, linha, foto }) => {
        await foto("7-estreito");
        if (pc) return;
        for (const largura of [320, 360, 390]) for (const [equipa, espera_] of [["ligada", 0], ["desligada", 12]]) {
          await page.setViewportSize({ width: largura, height: 664 });
          await page.route("**/api/reserva/equipa**", (r) => r.fulfill({ json: { ok: true, equipa, espera: espera_, prioridade: 3, mudouPor: "Exemplo", mudouEm: `${HOJE} 09:00` } }));
          await page.reload();
          await g("lista").waitFor();
          const bt = page.getByRole("button", { name: new RegExp(`Equipa · ${equipa}`, "i") });
          await bt.waitFor();
          assert.equal(await g("equipa-espera").count(), espera_ ? 1 : 0);
          const cx = [await bt.boundingBox(), await g("resumo-mais").boundingBox(), await page.evaluate(() => { const r = document.createRange(); r.selectNodeContents(document.querySelector('[data-testid="contagem"]')); const b = r.getBoundingClientRect(); return { x: b.x, y: b.y, width: b.width, height: b.height }; })];
          for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) { const [a, b] = [cx[i], cx[j]]; assert.ok(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y, `${largura} ${equipa}: ${JSON.stringify([a, b])}`); }
          if (largura === 390) { const c2 = await linha("C-102").boundingBox(); assert.ok(c2.y + c2.height <= 660, `${equipa}: o 2.º cliente acaba em ${c2.y + c2.height}`); }
          if (largura === 390 && espera_) await foto("6-equipa-desligada");
        }
      }, pc ? {} : { viewport: { width: 320, height: 568 } });

      await caso("tocar na linha abre o cartão; voltar e guardar regressam ao mesmo sítio; o escrito noutro cartão fica", async ({ page, g, linha, foto, cartao, marcado, rola, topo }) => {
        await rola("C-109");
        const antes = await topo("C-109");
        const c = await linha("C-109").boundingBox();
        await page.mouse.click(c.x + (pc ? c.width * 0.45 : c.width - 100), c.y + 12); // um sítio vazio da linha
        await cartao("C-109");
        const nomeY = (await g("nome").boundingBox()).y;
        assert.ok(nomeY < (pc ? 350 : 400), `o cliente logo à vista: ${nomeY}`);
        await foto("3-cartao");
        await g("nota").fill("a meio de escrever");
        await g("voltar").click();
        await g("lista").waitFor();
        assert.ok(Math.abs((await topo("C-109")) - antes) <= 2);
        assert.equal(await marcado(), "C-101", "abrir um cliente não muda o seguinte");
        await linha("C-110").getByTestId("abrir-cliente").click();
        await cartao("C-110");
        await g("resultado-NAO_ATENDEU").click();
        const y = (await linha("C-109").count()) ? 0 : antes;
        await g("gravar").click();
        await g("lista").waitFor();
        assert.equal(await g("proxima").count(), 0, "não abre outro sozinho");
        assert.ok(Math.abs((await topo("C-109")) - y) <= 2, "o mesmo sítio da lista depois de guardar");
        assert.equal(await marcado(), "C-101");
        assert.equal(await linha("C-110").count(), 0);
        for (let i = 0; i < 50 && !B.gravadas.length; i++) await espera(100);
        assert.deepEqual(B.gravadas, ["C-110"]);
        await espera(1200); // a lista nova chegou por trás
        assert.ok(Math.abs((await topo("C-109")) - y) <= 2);
        await linha("C-109").getByTestId("abrir-cliente").click();
        await cartao("C-109");
        assert.equal(await g("nota").inputValue(), "a meio de escrever");
        await g("voltar").click();
        await linha("C-101").getByTestId("abrir-cliente").click();
        await cartao("C-101");
        await g("resultado-NAO_ATENDEU").click();
        await g("gravar").click();
        await g("lista").waitFor();
        assert.equal(await marcado(), "C-102", "o seguinte fica marcado");
      });

      await caso("a faixa do ensaio não tapa o «Voltar» nem o topo, em nenhum ponto da página", async ({ page, g, linha, foto, cartao }) => {
        B.ensaio = true;
        await linha("C-101").getByTestId("abrir-cliente").click();
        await cartao("C-101");
        await g("resultado-NAO_ATENDEU").click();
        await g("gravar").click();
        await g("faixa-ensaio").waitFor();
        const livre = (id) => page.evaluate((i) => { const e = [...document.querySelectorAll(`[data-testid="${i}"]`)].find((x) => x.offsetParent), r = e.getBoundingClientRect(); return [r.top + 2, r.bottom - 2].every((y) => { const a = document.elementFromPoint(r.left + r.width / 2, y); return !!a && (e.contains(a) || a.contains(e)) && !a.closest('[data-testid="faixa-ensaio"]'); }); }, id);
        for (const y of [0, 60, 100, 400, 900]) {
          await page.evaluate((v) => window.scrollTo(0, v), y);
          await espera(60);
          for (const id of ["dia-atual", "dia-hoje"]) assert.ok(await livre(id), `${id} tapado (lista, ${y})`);
        }
        await foto("4-ensaio-lista");
        await linha("C-108").getByTestId("abrir-cliente").click();
        await cartao("C-108");
        for (const y of [0, 60, 100, 400, 700]) {
          await page.evaluate((v) => window.scrollTo(0, v), y);
          await espera(60);
          for (const id of ["voltar", "dia-atual", "dia-hoje", "faixa-meta"]) assert.ok(await livre(id), `${id} tapado (cartão, ${y})`);
        }
        await foto("5-ensaio-cartao");
        await g("voltar").click();
        await g("lista").waitFor();
      });
    } finally { await browser.close(); }
  });
