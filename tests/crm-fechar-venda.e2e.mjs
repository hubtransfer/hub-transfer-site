// 26/12: «Fechar a venda» (pedido do Junior): o bloqueio sem a criação de viagens, «Voltar à morada do cliente», o resultado à vista, um só
// botão e as malas da última viagem. Backend, Google e Stripe FALSOS; clientes inventados. Antes: npm run build.
// Correr: TELEMOVEL=iphone|computador node --test tests/crm-fechar-venda.e2e.mjs · Capturas (opcional): CRM_CAPTURAS=pasta
import "./apoio/rede-fechada-browser.mjs";
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { chromium, webkit, devices } from "playwright";

const D = Number(process.env.PORTA) || 3170, PORTA = D, PB = D + 100, BASE = `http://127.0.0.1:${PORTA}`, SEG = "segredo-inventado", CAPTURAS = process.env.CRM_CAPTURAS || "";
const dorme = (ms) => new Promise((r) => setTimeout(r, ms));
const HOJE = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Lisbon" }).format(new Date());
const daqui = (n) => new Date(Date.parse(`${HOJE}T12:00:00Z`) + n * 86400e3).toISOString().slice(0, 10);
const HOTEL = "Hotel Inventado, Cascais";
const ofertas = [{ codigo: "TRANSFER", nome: "Transfer", preco: 22, presente: null }];
const cliente = () => ({ ref: "C-0101", nome: "Marta Inventada", lingua: "PT", telefone: "351910000101", viagens: 1, ultimaViagem: `${daqui(-1)} 09:00`, canal: "DIRECTO", tipoViagem: "CHEGADA", viagemEm: `${daqui(-1)} 09:00`,
  chegada: { em: `${daqui(-1)} 09:00`, destino: B.hotel, pessoas: 2 }, etiqueta: "QUENTE", nota: null, notaEm: "", motivo: "", produtos: [], ultimasOfertas: [], ultimaChamada: "", resultadoChamada: "", ligarEm: "", aSeguir: { ofertas, presente: { pct: 10 } }, ...(B.malas === undefined ? {} : { malasUltima: B.malas }) });
let B;
const repor = () => { B = { pedidos: [], hotel: HOTEL, malas: undefined, viagem: "age", ensaio: false, servicosErro: false, ms: 0, espera: false, venda: null, links: 0, visto: [] }; };
repor();
const bilhete = () => {
  const c = Buffer.from(JSON.stringify({ v: "V-0001", c: Math.round(B.venda.valor * 100), L: "PT", n: "Marta", nc: "Marta Inventada", t: "351910000101", s: "TRANSFER", d: `${daqui(10)} 10:30`, k: Date.now(), x: 24, e: Date.now() + 1.8e6 })).toString("base64url");
  return `${c}.${createHmac("sha256", SEG).update(c, "utf8").digest("hex")}`;
};
/** Cascais 35 €, Lisboa 22 €; escrita à mão (sem o concelho do Google) ou noutro sítio: sem preço. */
const preco = (p) => ({ Cascais: 35, Lisboa: 22 })[p.origem?.concelho] ?? null;
function crm(p) {
  switch (p.action) {
    case "crmEntrar": return { ok: true, cracha: "cracha-falso", nome: "Rita", expiraEm: new Date(Date.now() + 3.6e6).toISOString() };
    case "crmFila": return { ok: true, hoje: HOJE, dia: HOJE, modo: "fila", total: 1, mostrados: 1, foraDaFila: {}, clientes: [cliente()], seguinte: null, feitas: [] };
    case "crmCliente": return { ok: true, cliente: cliente(), ficha: {}, naFila: true, eventos: [] };
    case "crmVendaServicos": return B.servicosErro ? { ok: false, motivo: "erro" } : { ok: true, servicos: [{ codigo: "TRANSFER", nome: "Transfer (aeroporto ou entre moradas)", viagens: 1, transfer: true }], descontoMax: 15, admin: false, ensaio: B.ensaio, falta: [],
      ...(B.viagem === null ? {} : { modos: { CRM: B.ensaio ? "regista" : "age", VIAGEM: B.viagem } }), envio: "age" };
    case "crmVendaCotar": { const s = preco(p); return { ok: true, sugerido: s, regra: "tabela", viatura: "MPV", descontoMax: 15, admin: false, valor: s, desconto: 0, precisaAprovacao: s === null, motivoAprovacao: "", horaRecolhaSugerida: "", erros: [], avisos: [] }; }
    case "crmVendaCriar": {
      if (B.recusa) return { ok: false, motivo: "viagens_desligadas", message: "Não é possível vender agora. Fale com o Junior." };
      const s = preco(p), pct = s ? Math.round(((s - p.preco) / s) * 1000) / 10 : 0;
      B.venda = { id: B.ensaio ? "ENSAIO" : "V-0001", estado: s === null || pct > 15 ? "espera" : "aprovada", servico: p.servico, resumo: "Transfer inventado · 2 pessoas", sugerido: s, valor: p.preco, desconto: pct, aprovadoPor: "", carrinho: "", pagamento: "", enviado: false, reenvios: 2 };
      return { ok: true, ...(B.ensaio ? { ensaio: true } : {}), venda: B.venda, bilhete: B.ensaio || B.venda.estado === "espera" ? "" : bilhete() };
    }
    case "crmVendaEstado": if (B.espera === "ok") B.venda = { ...B.venda, estado: "aprovada" }; return { ok: true, venda: B.venda, bilhete: B.venda.estado === "aprovada" ? bilhete() : "" };
    case "crmVendaLink": return B.ensaio ? { ok: true, ensaio: true } : { ok: false, motivo: "erro" };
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
      const r = JSON.stringify(crm(p));
      if (B.ms) await dorme(B.ms);
      res.writeHead(200, { "Content-Type": "application/json" }).end(r);
    });
  });
  await new Promise((r) => back.listen(PB, "127.0.0.1", r));
  site = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(PORTA), "-H", "127.0.0.1", "--keepAliveTimeout", "70000"], { stdio: "ignore",
    env: { ...process.env, GAS_WEBAPP_URL: `http://127.0.0.1:${PB}/exec`, CRM_LINK_SEGREDO: SEG, STRIPE_SECRET_KEY: "rk_test_falsa", HIBRIDO_PAGAR_SEGREDO: "x", GEMINI_API_KEY: "", STRIPE_FALSA: "1", STRIPE_FALSA_MS: "200", NODE_OPTIONS: "--import ./tests/apoio/stripe-falsa.mjs" } });
  for (let i = 0; i < 200; i++) { try { if ((await fetch(`${BASE}/assistente`)).ok) return; } catch { /* a arrancar */ } await dorme(300); }
  throw new Error("o site não arrancou");
});
after(() => { site?.kill(); back?.close(); back?.closeAllConnections(); });

/** O Google falso: o concelho sai do texto (Cascais ou Lisboa). E regista tudo o que o botão do link chegou a dizer, imagem a imagem. */
const noEcra = () => {
  const det = (t) => ({ place_id: "id:" + t, name: t, formatted_address: t, types: [], geometry: { location: { lat: () => (/Aeroporto/.test(t) ? 38.7742 : 38.7), lng: () => (/Aeroporto/.test(t) ? -9.1342 : -9.42) } },
    address_components: [{ long_name: /Cascais/.test(t) ? "Cascais" : /Lisboa/.test(t) ? "Lisboa" : "Évora", types: ["administrative_area_level_2"] }] });
  window.google = { maps: { event: { clearInstanceListeners() {} }, places: {
    Autocomplete: class { addListener() {} getPlace() { return null; } },
    AutocompleteService: class { getPlacePredictions(r, cb) { setTimeout(() => cb([{ place_id: r.input, description: r.input }], "OK"), 50); } },
    PlacesService: class { getDetails(r, cb) { cb(det(r.placeId), "OK"); } } } } };
  window.__botao = [];
  const ver = () => { const b = document.querySelector('[data-testid="venda-gerar-link"]'); const t = b ? b.innerText.trim() : ""; if (t && window.__botao.at(-1) !== t) window.__botao.push(t); requestAnimationFrame(ver); };
  requestAnimationFrame(ver);
};

const QUAIS = [["iphone", webkit, { ...devices["iPhone 13"] }], ["computador", chromium, { viewport: { width: 1280, height: 860 } }]].filter(([n]) => !process.env.TELEMOVEL || n === process.env.TELEMOVEL);
for (const [nome, motor, opcoes] of QUAIS) {
  test(`fechar a venda · ${nome}`, async (t) => {
    const browser = await motor.launch();
    const caso = (titulo, prep, f) => t.test(titulo, async () => {
      repor();
      Object.assign(B, prep);
      const page = await (await browser.newContext(opcoes)).newPage();
      page.setDefaultTimeout(12_000);
      await page.addInitScript(noEcra);
      await page.route(/googleapis|script\.google/, (r) => r.abort());
      page.on("request", (r) => { if (/\/api\/assistente/.test(r.url()) && /"crmLinkCriar"/.test(r.postData() || "")) B.links++; });
      await page.goto(`${BASE}/assistente`);
      const g = (id) => page.locator(`[data-testid="${id}"]:visible`);
      await g("codigo").fill("ABCD-EFGH-JKLM");
      await g("entrar").click();
      await g("abrir-cliente").first().click();
      await g("proxima").waitFor();
      const u = {
        page, g,
        texto: async (id, re) => { for (let i = 0; i < 100 && !re.test(await g(id).innerText().catch(() => "")); i++) await dorme(100); assert.match(await g(id).innerText(), re); },
        orcamento: async () => { await g("fazer-orcamento").click(); await g("rapido").waitFor(); },
        diaHora: async () => { await g("rapido-dia").fill(daqui(10)); await g("rapido-hora").selectOption("10:30"); },
        ultimo: (a) => B.pedidos.filter((p) => p.action === a).at(-1),
        quantos: (a) => B.pedidos.filter((p) => p.action === a).length,
        /** o elemento está todo no ecrã e não está tapado pela barra de cima */
        aVista: async (id) => { const r = await g(id).evaluate((e) => { const b = e.getBoundingClientRect(), x = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2); return { topo: b.top, fundo: b.bottom, alto: window.innerHeight, destapado: e === x || e.contains(x) }; });
          assert.ok(r.topo >= 0 && r.fundo <= r.alto && r.destapado, `${id} à vista: ${JSON.stringify(r)}`); },
        fotoVenda: async (n) => {
          if (!CAPTURAS) return;
          await page.evaluate(() => { for (const e of document.querySelectorAll('[data-testid="barra-dia"]')) e.style.position = "static"; });
          await dorme(700);
          await g("venda").screenshot({ path: `${CAPTURAS}/${nome}-${n}.png` });
          await page.evaluate(() => { for (const e of document.querySelectorAll('[data-testid="barra-dia"]')) e.style.position = ""; });
        },
        foto: async (n) => {
          assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), "sem deslize horizontal");
          if (CAPTURAS) { await dorme(700); await page.screenshot({ path: `${CAPTURAS}/${nome}-${n}.png` }); }
        },
      };
      try { await f(u); } finally { await page.context().close(); }
    });
    try {
      for (const [como, prep] of [["desligada", { viagem: "nada" }], ["em ensaio para este cliente", { viagem: "regista" }], ["sem o estado na resposta", { viagem: null }], ["o servidor falha", { servicosErro: true }]])
        await caso(`1 · criação de viagens ${como}: aviso e botão bloqueado`, prep, async ({ g, texto, foto, quantos, page }) => {
          await g("fazer-orcamento").click();
          await texto("venda-bloqueada", /Não é possível vender agora\. Fale com o Junior\./);
          if (!prep.servicosErro) {
            await g("rapido-dia").fill(daqui(10));
            await g("rapido-hora").selectOption("10:30");
            await texto("rapido-valor", /35,00/);
            await texto("rapido-gerar", /Não é possível vender agora/);
            assert.ok(await g("rapido-gerar").isDisabled());
            await g("venda-modo-completo").click();
            await texto("venda-confirmar", /Não é possível vender agora/);
            assert.ok(await g("venda-confirmar").isDisabled());
            await g("venda-modo-rapido").click();
          }
          if (como === "desligada") {
            await g("venda-bloqueada").evaluate((e) => window.scrollTo(0, e.getBoundingClientRect().top + window.scrollY - 230));
            await foto("1a-bloqueado-aviso");
            await g("rapido-gerar").evaluate((e) => e.scrollIntoView({ block: "center" }));
            await foto("1b-bloqueado-botao");
          }
          assert.equal(quantos("crmVendaCriar") + B.links, 0);
          // o Junior liga: «Tentar outra vez» desbloqueia
          Object.assign(B, { viagem: "age", servicosErro: false });
          await g("venda-bloqueada-tentar").click();
          await g("venda-bloqueada").waitFor({ state: "detached" });
          await g("rapido-dia").fill(daqui(10));
          await g("rapido-hora").selectOption("10:30");
          await texto("rapido-gerar", /^Gerar o link/);
          assert.ok(!(await g("rapido-gerar").isDisabled()));
          await page.evaluate(() => 0);
        });

      await caso("1 · desligam-na com o formulário já aberto: nunca sai link; ao voltar a ligar, sai", {}, async ({ g, texto, orcamento, diaHora, foto, aVista }) => {
        await orcamento();
        await diaHora();
        await texto("rapido-gerar", /^Gerar o link/);
        B.viagem = "nada";
        await g("rapido-gerar").click();
        await texto("venda-bloqueada", /Não é possível vender agora/);
        await g("venda-resultado").waitFor();
        await dorme(1500);
        assert.equal(B.links, 0, "nenhum link pedido");
        assert.equal(await g("venda-link").count(), 0);
        assert.equal(await g("venda-gerar-link").count(), 0);
        await texto("venda-estado", /O link não foi gerado/);
        await aVista("venda-bloqueada");
        await foto("1c-desligada-a-meio");
        B.viagem = "age";
        await g("venda-bloqueada-tentar").click();
        await g("venda-link").waitFor();
        assert.equal(B.links, 1);
      });

      await caso("1 · o próprio servidor recusa a venda: o aviso junto ao botão, sem venda nem link; ao ligar, vende-se", { recusa: true }, async ({ g, texto, orcamento, diaHora, aVista }) => {
        await orcamento();
        await diaHora();
        await texto("rapido-gerar", /^Gerar o link/);
        B.viagem = "nada";
        await g("rapido-gerar").click();
        await texto("venda-erro", /^Não é possível vender agora\. Fale com o Junior\.$/);
        await texto("rapido-gerar", /Não é possível vender agora/);
        await aVista("venda-erro");
        assert.equal(await g("venda-resultado").count() + B.links, 0);
        Object.assign(B, { viagem: "age", recusa: false });
        await g("venda-bloqueada-tentar").click();
        await texto("rapido-gerar", /^Gerar o link/);
        assert.equal(await g("venda-erro").count(), 0);
        await g("rapido-gerar").click();
        await g("venda-link").waitFor();
      });

      await caso("1 e 4 · em ensaio treina-se até ao fim, mesmo com as viagens desligadas; aí o segundo botão é à mão", { ensaio: true, viagem: "nada" }, async ({ g, texto, orcamento, diaHora, page, foto }) => {
        await orcamento();
        await diaHora();
        await texto("rapido-gerar", /^Gerar o link/);
        assert.equal(await g("venda-bloqueada").count(), 0);
        await g("rapido-gerar").click();
        await texto("venda-gerar-link", /Gerar link de pagamento/);
        await foto("4-ensaio-segundo-botao");
        await g("venda-gerar-link").click();
        await g("venda-link-ensaio").waitFor();
        await g("venda-simular-pago").click();
        await g("venda-pago").waitFor();
        assert.equal(B.links, 0);
        assert.ok((await page.evaluate(() => window.__botao)).includes("Gerar link de pagamento"));
      });

      await caso("2 · «Voltar à morada do cliente»: a morada, a zona e o preço exatos (com o desconto)", {}, async ({ g, texto, orcamento, diaHora, foto, ultimo }) => {
        await orcamento();
        await diaHora();
        await texto("rapido-valor", /35,00/);
        await g("rapido-desconto-10").click();
        await texto("rapido-valor", /31,50/);
        assert.equal(await g("voltar-morada").count(), 0, "sem mudança não há botão");
        await texto("rapido-gerar", /^Gerar o link/);
        const original = ultimo("crmVendaCotar").origem;
        assert.equal(original.concelho, "Cascais");
        // pelo botão da zona
        await g("rapido-de-LISBOA").click();
        await texto("rapido-valor", /19,80/);
        await g("rapido-desconto-0").click();
        await texto("rapido-valor", /22,00/);
        await g("lugar-origem").evaluate((e) => window.scrollTo(0, e.getBoundingClientRect().top + window.scrollY - 230));
        await foto("2a-outra-morada");
        B.ms = 1500; // o preço original volta logo, sem esperar pelo servidor
        await g("voltar-morada").click();
        assert.equal(await g("lugar-origem").inputValue(), HOTEL);
        assert.equal(await g("rapido-de-CASCAIS").getAttribute("aria-pressed"), "true");
        assert.match(await g("rapido-valor").innerText(), /31,50/);
        assert.equal(await g("rapido-desconto-10").getAttribute("aria-pressed"), "true");
        assert.equal(await g("voltar-morada").count(), 0);
        await foto("2b-morada-reposta");
        await dorme(2600);
        await texto("rapido-valor", /31,50/);
        B.ms = 0;
        // escrita à mão, para um sítio sem preço
        await g("lugar-origem").fill("Rua Inventada 5, Évora");
        await g("rapido-preco").waitFor();
        await g("rapido-preco").fill("90");
        await g("voltar-morada").click();
        await texto("rapido-valor", /31,50/);
        // e no «Completo»
        await g("venda-modo-completo").click();
        await g("lugar-origem").fill("Rua Inventada 7, Lisboa");
        await g("voltar-morada").click();
        assert.equal(await g("lugar-origem").inputValue(), HOTEL);
        await g("venda-modo-rapido").click();
        await texto("rapido-gerar", /^Gerar o link/);
        await g("rapido-gerar").click();
        await g("venda-link").waitFor();
        assert.deepEqual(ultimo("crmVendaCriar").origem, original, "o mesmo sítio do Google, com a zona");
      });

      await caso("2 · a morada do cliente sem preço na tabela: volta o preço que se tinha proposto", { hotel: "Monte Inventado, Alentejo" }, async ({ g, texto, orcamento, diaHora, ultimo }) => {
        await orcamento();
        await diaHora();
        await g("rapido-preco").waitFor();
        await g("rapido-preco").fill("60");
        await texto("rapido-valor", /60,00/);
        await g("rapido-de-LISBOA").click();
        await texto("rapido-valor", /22,00/);
        await g("voltar-morada").click();
        await dorme(1500);
        await texto("rapido-valor", /60,00/);
        // mudou também o destino: o preço antigo já não serve, pede-se outro
        await g("rapido-de-LISBOA").click();
        await texto("rapido-valor", /22,00/);
        await g("rapido-pessoas-mais").click();
        await dorme(1500);
        await g("voltar-morada").click();
        await dorme(1500);
        assert.equal(await g("rapido-preco").inputValue(), "", "os 22 € de Lisboa não passam por proposta");
        assert.equal(ultimo("crmVendaCotar").origem.texto, "Monte Inventado, Alentejo");
      });

      await caso("3 e 4 · a sério: um só toque; o link e «Copiar link» ficam à vista", {}, async ({ g, texto, orcamento, diaHora, page, aVista, foto, quantos }) => {
        await orcamento();
        await diaHora();
        await texto("rapido-gerar", /^Gerar o link/);
        await g("rapido-gerar").click();
        await g("venda-link").waitFor();
        await dorme(900);
        for (const id of ["venda-link", "venda-copiar", "venda-enviar", "venda-estado"]) await aVista(id);
        await foto("3-resultado-com-o-link");
        const botoes = await page.evaluate(() => window.__botao);
        assert.deepEqual(botoes, [], `o segundo botão nunca se oferece: ${JSON.stringify(botoes)}`);
        assert.equal(B.links, 1, "um toque, um link");
        assert.equal(quantos("crmVendaCriar"), 1);
        // continua no sítio nas voltas do «À espera do pagamento…»
        const y = await page.evaluate(() => window.scrollY);
        await dorme(5500);
        assert.ok(Math.abs((await page.evaluate(() => window.scrollY)) - y) < 3);
      });

      await caso("3 · pelo «Fechar a venda agora», dentro de «Como correu a chamada?», também", {}, async ({ g, texto, aVista, page }) => {
        await g("resultado-INTERESSADO").click();
        await g("fechar-venda-abrir").click();
        await g("rapido").waitFor();
        await g("rapido-de-CASCAIS").click();
        await g("rapido-para-AERO").click();
        await g("rapido-dia").fill(daqui(10));
        await g("rapido-hora").selectOption("10:30");
        await texto("rapido-gerar", /^Gerar o link/);
        await g("rapido-gerar").click();
        await g("venda-link").waitFor();
        await dorme(900);
        await aVista("venda-link");
        await aVista("venda-copiar");
        assert.ok(page);
      });

      await caso("4 · desconto acima do limite: continua a precisar da aprovação; só depois sai o link, sozinho", { espera: true }, async ({ g, texto, orcamento, diaHora, page, aVista }) => {
        await orcamento();
        await diaHora();
        await texto("rapido-valor", /35,00/);
        await g("venda-modo-completo").click();
        await g("venda-preco").fill("28"); // 20 %
        await texto("venda-confirmar", /Pedir aprovação/);
        await g("venda-confirmar").click();
        await texto("venda-estado", /aprovação do grupo HUB Preços/);
        assert.equal(await g("venda-gerar-link").count(), 0);
        await dorme(5500);
        assert.equal(B.links, 0, "sem aprovação não há link");
        // ela está a escrever a nota da chamada quando a aprovação chega: o ecrã não lhe foge
        await g("nota").click();
        const y = await page.evaluate(() => window.scrollY);
        B.espera = "ok";
        await g("venda-link").waitFor({ timeout: 15_000 });
        await dorme(500);
        assert.ok(Math.abs((await page.evaluate(() => window.scrollY)) - y) < 260, "sem salto para o resultado");
        assert.equal(B.links, 1);
        assert.deepEqual(await page.evaluate(() => window.__botao), []);
        assert.ok(aVista);
      });

      await caso("4 · a sério, o link falha: diz que não saiu e deixa tentar outra vez", {}, async ({ g, texto, orcamento, diaHora, page }) => {
        await orcamento();
        await diaHora();
        await texto("rapido-gerar", /^Gerar o link/);
        let cortar = true;
        await page.route("**/api/assistente", (r) => (cortar && /"crmLinkCriar"/.test(r.request().postData() || "") ? r.fulfill({ status: 200, contentType: "application/json", body: '{"ok":false,"motivo":"erro"}' }) : r.fallback()));
        await g("rapido-gerar").click();
        await texto("venda-gerar-link", /Tentar gerar o link outra vez/);
        await texto("venda-estado", /O link não foi gerado/);
        cortar = false;
        await g("venda-gerar-link").click();
        await g("venda-link").waitFor();
      });

      await caso("5 · as malas: sem o dado, 0 como até aqui", {}, async ({ g, orcamento }) => {
        await orcamento();
        assert.equal(await g("rapido-malas").innerText(), "0");
      });
      await caso("5 · as malas: quando o servidor as mandar, vêm preenchidas e mudam-se", { malas: 3 }, async ({ g, texto, orcamento, diaHora, ultimo, fotoVenda }) => {
        await orcamento();
        assert.equal(await g("rapido-malas").innerText(), "3");
        await diaHora();
        await texto("rapido-gerar", /^Gerar o link/);
        await fotoVenda("0-preenchido");
        await g("rapido-malas-menos").click();
        await texto("rapido-gerar", /^Gerar o link/);
        await g("rapido-gerar").click();
        await g("venda-link").waitFor();
        assert.equal(ultimo("crmVendaCriar").malasGrandes, 2);
      });
    } finally {
      await browser.close();
    }
  });
}
