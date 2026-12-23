// Testes no telemóvel de 14/12: viagens da Talixo (cartão dourado, «INICIE NA APP TALIXO», sem barra de passos), ordem pela hora que vale e
// totais de Sedan/MPV no Plano do Dia. Antes: npm run build. Correr: node --test tests/talixo-ordem.e2e.mjs
// Arranca o «next start» na porta 3112; os pedidos ao Apps Script são interceptados no browser.
// Nada chega ao HUB-Central verdadeiro. Dados todos inventados. Capturas (opcional): TALIXO_CAPTURAS=pasta
import "./apoio/rede-fechada-browser.mjs";
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { chromium, webkit } from "playwright";

const PORTA = 3112;
const BASE = `http://127.0.0.1:${PORTA}`;
const CAPTURAS = process.env.TALIXO_CAPTURAS || "";

let site;

async function esperar(url, ms = 60_000) {
  const fim = Date.now() + ms;
  while (Date.now() < fim) {
    try {
      const r = await fetch(url);
      if (r.status < 500) return;
    } catch {
      /* ainda a arrancar */
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error("o site não arrancou");
}

before(async () => {
  site = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(PORTA), "-H", "127.0.0.1"], { stdio: "ignore" });
  await esperar(`${BASE}/login`);
});

after(() => {
  site?.kill();
});

const TELEMOVEL = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const MOTORES = [
  ["chromium", chromium],
  ["webkit", webkit],
];

const hoje = new Date();
const DIA = `${String(hoje.getDate()).padStart(2, "0")}/${String(hoje.getMonth() + 1).padStart(2, "0")}/${hoje.getFullYear()}`;
const MOTORISTA = "Motorista Teste";

const base = (o) => ({
  date: DIA,
  phone: "",
  language: "PT",
  pax: "2",
  driver: MOTORISTA,
  statusMotorista: "AGUARDANDO",
  destination: "Rua Inventada 10, Lisboa",
  ...o,
});

/** As viagens do dia, como o getViagens do GESTOR as manda (com a operadora). */
function viagensGestor({ vooAtrasado = true } = {}) {
  return [
    // Talixo: hora da Talixo 10:35 (a K era 10:00)
    base({ id: "99900801", rowIndex: "99900801", client: "Cliente Marta", origin: "Aeroporto de Lisboa", flight: "LH1166", pickupTime: "10:35", pickupOriginal: "10:00", tipoViagem: "CHEGADA", platform: "Talixo", platformCode: "TALIXO", sourceLabel: "TLX", referencia: "TLX-48931", categoria: "MPV", categoriaNome: "MPV", appTalixo: true, arrOriginal: "09:55", etaChegada: "10:05" }),
    // Heycars: voo programado 09:15; atrasado chega às 11:50 → passa para o fim
    base({ id: "99900802", rowIndex: "99900802", client: "Cliente Voo Atrasado", origin: "Aeroporto de Lisboa", flight: "TP1234", pickupTime: "09:30", tipoViagem: "CHEGADA", platform: "Heycars", platformCode: "HEY", sourceLabel: "HEY", referencia: "HEY - 7731", categoria: "NORMAL", categoriaNome: "Sedan", appTalixo: false, arrOriginal: "09:15", etaChegada: vooAtrasado ? "11:50" : "09:15", statusVoo: "EN_VOO", atrasoMin: vooAtrasado ? "155" : "0" }),
    base({ id: "99900803", rowIndex: "99900803", client: "Cliente Recolha 11h", origin: "Hotel Inventado, Lisboa", pickupTime: "11:00", tipoViagem: "RECOLHA", platform: "HUB", sourceLabel: "HUB", referencia: "W-0042", categoria: "NORMAL", categoriaNome: "Sedan", appTalixo: false }),
    base({ id: "99900804", rowIndex: "99900804", client: "Cliente Recolha 10h15", origin: "Hotel Exemplo, Lisboa", pickupTime: "10:15", tipoViagem: "RECOLHA", platform: "World Transfer", sourceLabel: "WT", referencia: "WT - 5520", categoria: "MPV", categoriaNome: "MPV", appTalixo: false }),
  ];
}

/** A mesma lista como o backend a manda ao MOTORISTA: sem operadora nem referência. */
function viagensMotorista(opcoes) {
  return viagensGestor(opcoes).map((v) => {
    const { platform, platformCode, sourceLabel, referencia, ...resto } = v;
    void platform; void platformCode; void referencia;
    return { ...resto, horaFixa: sourceLabel === "TLX" };
  });
}

function crachaFalso(quem) {
  const b = Buffer.from(JSON.stringify({ q: quem, e: Date.now() + 86_400_000, p: "driver" })).toString("base64url");
  return `${b}.assinaturainventada`;
}

async function interceptar(ctx, viagens, pedidos = []) {
  await ctx.route(/script\.google(usercontent)?\.com/, (route) => {
    const u = new URL(route.request().url());
    const a = u.searchParams.get("action");
    pedidos.push(a);
    const corpo = a === "viagens" ? viagens() : a === "motoristas" ? [{ name: MOTORISTA }] : a === "lastChange" ? { lastChange: "1" } : { ok: true };
    return route.fulfill({ status: 200, contentType: "application/json", headers: { "Access-Control-Allow-Origin": "*" }, body: JSON.stringify(corpo) });
  });
}

/** Os clientes pela ordem em que aparecem no ecrã. */
async function ordemNoEcra(page) {
  return page.evaluate(() => {
    const nomes = ["Cliente Marta", "Cliente Voo Atrasado", "Cliente Recolha 11h", "Cliente Recolha 10h15"];
    const els = [...document.querySelectorAll("p")].filter((p) => nomes.includes(p.textContent.trim()));
    return els.map((p) => p.textContent.trim());
  });
}

/** Abre o cartão (toque na parte de cima; o nome do cliente abre a placa, não o cartão). */
async function abrirCartao(cartao) {
  await cartao.evaluate((el) => el.querySelector(":scope > .cursor-pointer").click());
}

/** Para as capturas da página inteira: tira o que está preso ao ecrã (barra de baixo) e solta o cabeçalho. */
async function esconderFixos(page) {
  await page.evaluate(() => {
    for (const el of document.querySelectorAll("body *")) {
      const pos = getComputedStyle(el).position;
      if (pos === "fixed") el.style.display = "none";
      else if (pos === "sticky") el.style.position = "static";
    }
  });
}

/** O dourado da marca (--hub-gold #F0D030), o preto do texto e o branco do aviso. */
const DOURADO = "rgb(240, 208, 48)";
const PRETO = "rgb(10, 10, 10)";
const BRANCO = "rgb(255, 255, 255)";
/** Contraste WCAG entre duas cores «rgb(r, g, b)». 7:1 = AAA (o que se pede para ler ao sol). */
function contraste(a, b) {
  const lum = (c) => {
    const [r, g, bl] = c.match(/\d+/g).slice(0, 3).map((x) => { const v = Number(x) / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [l1, l2] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}

/** Cartão fechado: a Talixo não tem a linha dos estados; as outras viagens têm. Com TALIXO_ALTURA, escreve a altura. */
async function verificarLinhaFechado(page, cartaoTalixo, vista) {
  const altura = await cartaoTalixo.evaluate((el) => Math.round(el.getBoundingClientRect().height));
  if (process.env.TALIXO_ALTURA) console.log(`ALTURA ${vista}: ${altura}px`);
  if (process.env.TALIXO_ALTURA === "antes") return;
  assert.equal(await cartaoTalixo.getByTestId("linha-estados").count(), 0, "Talixo fechada: sem linha dos estados");
  const outras = await page.evaluate(() => [...document.querySelectorAll(".rounded-2xl.border-l-4:not([data-talixo])")].map((el) => el.querySelectorAll("[data-testid='linha-estados']").length));
  assert.ok(outras.length >= 3 && outras.every((n) => n === 1), `as outras viagens mantêm a linha (${outras})`);
}

/** O aviso «INICIE NA APP TALIXO»: letras do tamanho da hora ou maiores, largura toda do cartão, sem botão nem link. */
async function verificarAviso(cartao) {
  const aviso = cartao.getByTestId("aviso-talixo");
  assert.equal(await aviso.count(), 1);
  const m = await aviso.evaluate((el) => {
    const c = el.closest("[data-talixo]");
    const p = el.querySelector("p");
    return { texto: el.innerText.replace(/\s+/g, " ").trim(), letra: parseFloat(getComputedStyle(p).fontSize), cor: getComputedStyle(p).color,
      fundo: getComputedStyle(el).backgroundColor, largura: el.getBoundingClientRect().width, larguraCartao: c.getBoundingClientRect().width,
      botoes: el.querySelectorAll("a, button").length, borda: getComputedStyle(el).borderTop, bordaBaixo: getComputedStyle(el).borderBottom,
      luzZ: getComputedStyle(el, "::before").zIndex, textoPos: getComputedStyle(p).position };
  });
  assert.equal(m.texto, "INICIE NA APP TALIXO");
  assert.ok(m.letra >= 24, `letras do tamanho da hora ou maiores (${m.letra}px)`);
  assert.equal(m.cor, PRETO);
  assert.equal(m.fundo, BRANCO);
  assert.ok(contraste(m.cor, m.fundo) >= 7, "aviso legível ao sol (AAA)");
  assert.ok(m.borda === "2px solid rgb(10, 10, 10)" && m.bordaBaixo === "2px solid rgb(10, 10, 10)", `contorno preto em cima e em baixo (${m.borda} / ${m.bordaBaixo})`);
  // a luz passa por TRÁS do texto
  assert.equal(m.luzZ, "0");
  assert.equal(m.textoPos, "relative");
  assert.ok(m.largura >= m.larguraCartao - 12, `largura toda do cartão (${m.largura} de ${m.larguraCartao})`);
  assert.equal(m.botoes, 0);
}

/** Captura do cartão inteiro, sem o cabeçalho fixo da página por cima. */
async function capturarCartao(page, cartao, path) {
  await page.waitForTimeout(600); // o cartão acaba de abrir
  const caixa = await cartao.evaluate((el) => {
    const r = el.getBoundingClientRect();
    return { x: r.x + scrollX, y: r.y + scrollY, width: r.width, height: r.height };
  });
  await page.evaluate(() => scrollTo(0, 0));
  await esconderFixos(page);
  await page.screenshot({ path, fullPage: true, clip: { x: Math.max(0, caixa.x - 8), y: Math.max(0, caixa.y - 8), width: caixa.width + 16, height: caixa.height + 16 } });
}

async function abrirPlanoDoDia(page) {
  await page.goto(`${BASE}/admin/trips`);
  await page.locator("nav button, button").filter({ hasText: /^\s*\S*\s*Hoje\s*$/ }).last().click();
  await page.getByText("Cliente Recolha 11h").first().waitFor({ timeout: 30_000 });
}

for (const [nomeMotor, motor] of MOTORES) {
  test(`motorista · Talixo: cartão dourado, ecrã de paragem, sem barra de passos · ${nomeMotor}`, async () => {
    const browser = await motor.launch();
    try {
      const ctx = await browser.newContext(TELEMOVEL);
      const pedidos = [];
      await interceptar(ctx, () => viagensMotorista(), pedidos);
      await ctx.addInitScript((cracha) => {
        localStorage.setItem("hub_session", JSON.stringify({ name: "Motorista Teste", role: "driver", cracha, expiresAt: Date.now() + 3_600_000 }));
        // conta as vibrações (o WebKit/iPhone não tem vibração: fica a função falsa)
        window.__vibracoes = 0;
        try { Object.defineProperty(navigator, "vibrate", { configurable: true, value: () => { window.__vibracoes++; return true; } }); } catch { /* */ }
      }, crachaFalso(MOTORISTA));
      const page = await ctx.newPage();
      await page.goto(`${BASE}/driver/trips`);
      await page.getByText("Cliente Marta").first().waitFor({ timeout: 30_000 });

      // ordem pela hora que vale: 10:15, Talixo 10:35, 11:00, voo atrasado 11:50
      assert.deepEqual(await ordemNoEcra(page), ["Cliente Recolha 10h15", "Cliente Marta", "Cliente Recolha 11h", "Cliente Voo Atrasado"]);

      // 1 · o cartão inteiro dourado, «TALIXO» do tamanho da hora, texto preto; os outros cartões não
      const cartaoTalixo = page.locator("[data-talixo='1']");
      assert.equal(await cartaoTalixo.count(), 1);
      const estilo = await cartaoTalixo.evaluate((el) => {
        const titulo = el.querySelector("[data-testid='talixo-titulo']");
        const nome = [...el.querySelectorAll("p")].find((p) => p.textContent.trim() === "Cliente Marta");
        return {
          fundo: getComputedStyle(el).backgroundColor,
          titulo: titulo?.textContent.trim(),
          tamanhoTitulo: titulo ? getComputedStyle(titulo).fontSize : "",
          corTitulo: titulo ? getComputedStyle(titulo).color : "",
          corNome: nome ? getComputedStyle(nome).color : "",
        };
      });
      assert.equal(estilo.fundo, DOURADO);
      assert.equal(estilo.titulo, "TALIXO");
      assert.equal(estilo.tamanhoTitulo, "24px", "do tamanho da hora (1.5rem)");
      assert.equal(estilo.corTitulo, "rgb(10, 10, 10)");
      assert.equal(estilo.corNome, "rgb(10, 10, 10)");
      assert.ok(contraste(estilo.corNome, estilo.fundo) >= 7, "texto do cartão legível ao sol (AAA)");
      const outrosFundos = await page.evaluate(() => [...document.querySelectorAll(".rounded-2xl.border-l-4:not([data-talixo])")].map((el) => getComputedStyle(el).backgroundColor));
      assert.ok(outrosFundos.length >= 3 && outrosFundos.every((c) => c !== DOURADO), "só o cartão da Talixo é dourado");

      // 3 · só o aviso, sem botão nem link para a app
      await verificarAviso(cartaoTalixo);
      assert.ok(!/abrir app/i.test(await cartaoTalixo.innerText()));

      // a operadora só aparece no cartão da Talixo (exceção pedida pelo Junior)
      const textoFora = await page.evaluate(() => {
        const c = document.querySelector("[data-talixo='1']");
        c.style.display = "none";
        const t = document.body.innerText;
        c.style.display = "";
        return t;
      });
      assert.ok(!/talixo|\bTLX\b/i.test(textoFora), "o nome da operadora só no cartão da Talixo");
      if (CAPTURAS && nomeMotor === "chromium") await page.screenshot({ path: `${CAPTURAS}/motorista-lista.png` });

      // 1b · cartão FECHADO da Talixo sem a linha dos estados (mais baixo); as outras viagens mantêm-na
      await verificarLinhaFechado(page, cartaoTalixo, "motorista");

      // 2 · abrir o cartão: o ecrã de paragem aparece antes de tudo
      await abrirCartao(cartaoTalixo);
      const paragem = page.getByTestId("paragem-talixo");
      await paragem.waitFor({ timeout: 10_000 });
      const textoParagem = (await paragem.innerText()).replace(/\s+/g, " ");
      assert.ok(textoParagem.includes("PARE ESTA VIAGEM É DA TALIXO"), textoParagem);
      assert.ok(textoParagem.includes("Faça tudo na app da Talixo: chegada, cliente a bordo e fim"), textoParagem);
      // cores da marca: fundo dourado, texto preto, «Entendi» num botão preto
      const coresParagem = await paragem.evaluate((el) => {
        const b = el.querySelector("[data-testid='paragem-entendi']");
        return { fundo: getComputedStyle(el).backgroundColor, texto: getComputedStyle(el).color, botao: getComputedStyle(b).backgroundColor };
      });
      assert.equal(coresParagem.fundo, DOURADO);
      assert.equal(coresParagem.texto, PRETO);
      assert.equal(coresParagem.botao, PRETO);
      assert.ok(contraste(coresParagem.texto, coresParagem.fundo) >= 7, "ecrã de paragem legível ao sol (AAA)");
      if (CAPTURAS && nomeMotor === "chromium") await page.screenshot({ path: `${CAPTURAS}/motorista-paragem.png` });

      // segurar menos de 2 s não chega (a barra volta a zero)
      const entendi = page.getByTestId("paragem-entendi");
      const cx = await entendi.boundingBox();
      await page.mouse.move(cx.x + cx.width / 2, cx.y + cx.height / 2);
      await page.mouse.down();
      await page.waitForTimeout(900);
      const meio = await page.getByTestId("paragem-barra").evaluate((el) => parseFloat(el.style.width));
      assert.ok(meio > 20 && meio < 80, `a barra a encher (${meio}%)`);
      if (CAPTURAS && nomeMotor === "chromium") await page.screenshot({ path: `${CAPTURAS}/motorista-paragem-a-segurar.png` });
      await page.mouse.up();
      await page.waitForTimeout(400);
      assert.equal(await paragem.isVisible(), true, "largou antes dos 2 s: o ecrã fica");
      assert.equal(await page.getByTestId("paragem-barra").evaluate((el) => parseFloat(el.style.width)), 0);

      // segurar 2 s: passa
      await page.mouse.down();
      await page.waitForTimeout(2300);
      await page.mouse.up();
      await paragem.waitFor({ state: "detached", timeout: 5_000 });

      // sem barra de passos; o No-Show fica; no lugar da barra, a zona
      await cartaoTalixo.getByText("Cliente No-Show").waitFor({ timeout: 10_000 });
      assert.ok(!/Arraste/.test(await cartaoTalixo.innerText()), "sem barra de 4 passos");
      if (CAPTURAS && nomeMotor === "chromium") await capturarCartao(page, cartaoTalixo, `${CAPTURAS}/motorista-cartao-talixo.png`);

      // tocar na zona onde estava a barra: vibra e o ecrã de paragem volta
      const antes = await page.evaluate(() => window.__vibracoes);
      assert.equal(await cartaoTalixo.getByTestId("linha-estados").count(), 1, "aberto: a linha dos estados continua");
      const zona = cartaoTalixo.locator("[data-testid='aviso-talixo'][data-zona='1']");
      assert.equal(await cartaoTalixo.getByTestId("aviso-talixo").count(), 1, "um só aviso com o cartão aberto (no lugar da barra)");
      await zona.evaluate((el) => el.scrollIntoView({ block: "center" }));
      await zona.click();
      await paragem.waitFor({ timeout: 5_000 });
      assert.equal(await page.evaluate(() => window.__vibracoes), antes + 1, "vibrou");
      const eb = await entendi.boundingBox();
      await page.mouse.move(eb.x + eb.width / 2, eb.y + eb.height / 2);
      await page.mouse.down();
      await page.waitForTimeout(2300);
      await page.mouse.up();
      await paragem.waitFor({ state: "detached", timeout: 5_000 });

      // o gesto de concluir (Ctrl + arrastar o cartão aberto) não faz nada no cartão da Talixo…
      async function arrastar(cartao) {
        await cartao.evaluate((el) => el.scrollIntoView({ block: "center" }));
        const caixa = await cartao.boundingBox();
        const y = caixa.y + 20;
        await page.keyboard.down("Control");
        await page.mouse.move(caixa.x + 20, y);
        await page.mouse.down();
        await page.mouse.move(caixa.x + 300, y, { steps: 12 });
        await page.mouse.up();
        await page.keyboard.up("Control");
        await page.waitForTimeout(900);
      }
      await arrastar(cartaoTalixo);
      assert.equal(pedidos.filter((a) => a === "completar" || a === "updateDriverStatus").length, 0, "nenhum passo enviado");

      // uma vez por viagem: fechar e voltar a abrir não mostra o ecrã
      await abrirCartao(cartaoTalixo);
      await abrirCartao(cartaoTalixo);
      await page.waitForTimeout(500);
      assert.equal(await paragem.count(), 0, "já foi passado nesta viagem");

      // …e uma viagem que não é da Talixo continua com a barra e com o gesto (prova de que o teste mede alguma coisa)
      const outro = page.locator("div.rounded-2xl", { has: page.getByText("Cliente Recolha 11h") }).last();
      await abrirCartao(outro);
      await outro.getByText("Arraste ao sair para o cliente").waitFor({ timeout: 10_000 });
      assert.equal(await paragem.count(), 0, "sem ecrã de paragem nas outras viagens");
      if (nomeMotor === "chromium") {
        await arrastar(outro);
        assert.equal(pedidos.filter((a) => a === "completar").length, 1, "o gesto continua nas outras viagens");
      }

      // guardado no telemóvel: depois de recarregar, a mesma viagem já não pára
      await page.reload();
      await page.getByText("Cliente Marta").first().waitFor({ timeout: 30_000 });
      await abrirCartao(page.locator("[data-talixo='1']"));
      await page.waitForTimeout(600);
      assert.equal(await page.getByTestId("paragem-talixo").count(), 0);
      await ctx.close();

      // animações desligadas: a luz pára, a cor fica
      const ctxR = await browser.newContext({ ...TELEMOVEL, reducedMotion: "reduce" });
      await interceptar(ctxR, () => viagensMotorista());
      await ctxR.addInitScript((cracha) => {
        localStorage.setItem("hub_session", JSON.stringify({ name: "Motorista Teste", role: "driver", cracha, expiresAt: Date.now() + 3_600_000 }));
      }, crachaFalso(MOTORISTA));
      const pr = await ctxR.newPage();
      await pr.goto(`${BASE}/driver/trips`);
      await pr.locator("[data-talixo='1']").waitFor({ timeout: 30_000 });
      const anim = await pr.evaluate(() => {
        const c = document.querySelector("[data-talixo='1']");
        const a = c.querySelector("[data-testid='aviso-talixo']");
        return { luz: getComputedStyle(c, "::before").animationName, fundo: getComputedStyle(c).backgroundColor,
          avisoPulso: getComputedStyle(a).animationName, avisoLuz: getComputedStyle(a, "::before").display, avisoFundo: getComputedStyle(a).backgroundColor };
      });
      assert.equal(anim.luz, "none");
      assert.equal(anim.fundo, DOURADO, "a cor fica");
      assert.equal(anim.avisoPulso, "none", "o aviso não pulsa");
      assert.equal(anim.avisoLuz, "none", "a luz do aviso pára");
      assert.equal(anim.avisoFundo, BRANCO, "o aviso fica branco");
      await ctxR.close();
    } finally {
      await browser.close();
    }
  });

  test(`Plano do Dia · ordem, «mudou», Talixo com rede de segurança e totais · ${nomeMotor}`, async () => {
    const browser = await motor.launch();
    try {
      const ctx = await browser.newContext(TELEMOVEL);
      let atrasado = true;
      await interceptar(ctx, () => viagensGestor({ vooAtrasado: atrasado }));
      await ctx.addInitScript(() => {
        localStorage.setItem("hub_session", JSON.stringify({ name: "Gestor Teste", role: "admin", expiresAt: Date.now() + 3_600_000 }));
      });
      const page = await ctx.newPage();
      await abrirPlanoDoDia(page);

      assert.deepEqual(await ordemNoEcra(page), ["Cliente Recolha 10h15", "Cliente Marta", "Cliente Recolha 11h", "Cliente Voo Atrasado"]);

      // totais: Sedan 2 (Heycars + recolha 11h), MPV 2 (Talixo + WT); sem Business/Luxo
      assert.equal((await page.getByTestId("total-categoria-Sedan").innerText()).trim(), "Sedan 2");
      assert.equal((await page.getByTestId("total-categoria-MPV").innerText()).trim(), "MPV 2");
      assert.equal(await page.getByTestId("total-categoria-Business").count(), 0);

      // «mudou»: o voo atrasado e a Talixo (hora nova da Talixo); as recolhas não
      assert.equal(await page.getByTestId("hora-mudou").count(), 2);

      // Talixo no gestor: o cartão inteiro dourado como no motorista, «TALIXO» no topo e o aviso
      const cartao = page.locator("[data-talixo='1']");
      assert.equal(await cartao.count(), 1);
      assert.equal(await cartao.evaluate((el) => getComputedStyle(el).backgroundColor), DOURADO);
      assert.equal((await cartao.getByTestId("talixo-titulo").innerText()).trim(), "TALIXO");
      await verificarAviso(cartao);
      const outros = await page.evaluate(() => [...document.querySelectorAll(".rounded-2xl.border-l-4:not([data-talixo])")].map((el) => getComputedStyle(el).backgroundColor));
      assert.ok(outros.length >= 3 && outros.every((c) => c !== DOURADO), "só o cartão da Talixo é dourado");
      if (CAPTURAS && nomeMotor === "chromium") {
        await page.screenshot({ path: `${CAPTURAS}/plano-do-dia-topo.png` });
        await esconderFixos(page);
        await page.screenshot({ path: `${CAPTURAS}/plano-do-dia-lista.png`, fullPage: true });
      }

      await verificarLinhaFechado(page, cartao, "gestor");
      // rede de segurança: escondida. Aberto o cartão, só o aviso e «A sincronização falhou?»
      await abrirCartao(cartao);
      await cartao.getByTestId("linha-estados").first().waitFor({ timeout: 10_000 });
      assert.equal(await cartao.getByTestId("linha-estados").count(), 1, "aberto: a linha dos estados continua");
      await cartao.getByTestId("talixo-rede-abrir").waitFor({ timeout: 10_000 });
      assert.equal(await page.getByTestId("paragem-talixo").count(), 0, "o gestor não tem ecrã de paragem");
      assert.equal(await cartao.getByTestId("aviso-talixo").count(), 1);
      assert.ok(!/Arraste/.test(await cartao.innerText()), "sem barra à vista");
      if (CAPTURAS && nomeMotor === "chromium") await capturarCartao(page, cartao, `${CAPTURAS}/plano-do-dia-talixo-aberto.png`);
      // «A sincronização falhou?» → confirmação; Cancelar → nada
      await cartao.getByTestId("talixo-rede-abrir").click();
      const confirmar = cartao.getByTestId("talixo-rede-confirmar");
      assert.ok((await confirmar.innerText()).includes("Tem a certeza? Isto muda a viagem no sistema"));
      if (CAPTURAS && nomeMotor === "chromium") await capturarCartao(page, cartao, `${CAPTURAS}/plano-do-dia-talixo-confirmar.png`);
      await confirmar.getByRole("button", { name: "Cancelar" }).click();
      assert.ok(!/Arraste/.test(await cartao.innerText()), "cancelado: continua sem barra");
      // …e só depois de confirmar aparece a barra, com a nota
      await cartao.getByTestId("talixo-rede-abrir").click();
      await cartao.getByTestId("talixo-rede-confirmar").getByRole("button", { name: "Sim, mostrar a barra" }).click();
      await cartao.getByTestId("talixo-rede-seguranca").waitFor({ timeout: 10_000 });
      await cartao.getByText("Arraste ao sair para o cliente").waitFor();
      // fechar e voltar a abrir: a barra volta a ficar escondida
      await abrirCartao(cartao);
      await abrirCartao(cartao);
      await cartao.getByTestId("talixo-rede-abrir").waitFor({ timeout: 10_000 });
      assert.ok(!/Arraste/.test(await cartao.innerText()), "volta a esconder-se");

      // o voo volta à hora: ao actualizar, a viagem volta para o início
      atrasado = false;
      await page.reload();
      await page.locator("nav button, button").filter({ hasText: /^\s*\S*\s*Hoje\s*$/ }).last().click();
      await page.waitForFunction(() => {
        const p = [...document.querySelectorAll("p")].find((x) => ["Cliente Voo Atrasado", "Cliente Recolha 10h15"].includes(x.textContent.trim()));
        return p && p.textContent.trim() === "Cliente Voo Atrasado";
      }, null, { timeout: 30_000 });
      assert.deepEqual(await ordemNoEcra(page), ["Cliente Voo Atrasado", "Cliente Recolha 10h15", "Cliente Marta", "Cliente Recolha 11h"]);
      await ctx.close();
    } finally {
      await browser.close();
    }
  });
}
