// O total do dia e as partes, no painel e na app do motorista (23/12), em iPhone e Android simulados. HUB-Central FALSO; tudo inventado.
// Antes: npm run build. Correr: node --test tests/contagem.e2e.mjs · TELEMOVEL=iphone|android · PORTA=3155 · CONTAGEM_CAPTURAS=pasta
import "./apoio/rede-fechada-browser.mjs";
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { chromium, webkit, devices } from "playwright";
import { criarBackend, viagem, sessaoDe, gpsFalso, arrancarSite, cartaoDe, abrirCartao, arrastar, LEGENDAS, MOTORISTA, OUTRO, INVENTADO } from "./apoio/backend-motorista.mjs";

const PORTA = Number(process.env.PORTA) || 3155, BASE = `http://127.0.0.1:${PORTA}`, CAPTURAS = process.env.CONTAGEM_CAPTURAS || "";
const TELEMOVEIS = [["iphone", webkit, devices["iPhone 13"]], ["android", chromium, devices["Pixel 7"]]].filter(([n]) => !process.env.TELEMOVEL || process.env.TELEMOVEL === n);
let site;
before(async () => { site = await arrancarSite(PORTA); });
after(() => site?.kill());

const feita = { status: "CONCLUIDA", concluida: true, statusMotorista: "FINALIZADO" }, CANC = { status: "CANCELADO" };
/** 9 linhas: 7 viagens (3 por fazer, 1 em curso, 2 concluídas, 1 no-show) e 2 canceladas. Motorista Teste 4, Outro 2, sem motorista 1 */
const dia = () => {
  const n = (i, c, x) => ({ ...viagem(1, x), id: `${INVENTADO + i} - test`, rowIndex: INVENTADO + i, client: `Cliente ${c}`, pickupTime: `${String(8 + i).padStart(2, "0")}:00` });
  return [n(1, "Um", feita), n(2, "Dois", feita), n(3, "Tres", { statusMotorista: "A_CAMINHO" }), n(4, "Quatro", {}), n(5, "Cinco", { driver: OUTRO }), n(6, "Seis", { driver: OUTRO, statusMotorista: "NO_SHOW" }),
    n(7, "Sete", { driver: "" }), n(8, "Oito", { ...CANC, driver: "" }), n(9, "Nove", CANC)];
};
const foto = (page, nome, fullPage = false) => (CAPTURAS ? page.screenshot({ path: `${CAPTURAS}/${nome}.png`, fullPage }) : null);
const cabe = async (page) => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "nada sai do ecrã para o lado");

for (const [nome, motor, aparelho] of TELEMOVEIS) {
  const correr = (titulo, papel, f) => test(`${nome}: ${titulo}`, { timeout: 90_000 }, async () => {
    const browser = await motor.launch(motor === chromium ? { args: ["--disable-gpu"] } : {});
    try {
      const { defaultBrowserType, ...opc } = aparelho; void defaultBrowserType;
      const ctx = await browser.newContext(opc), srv = criarBackend({ viagens: dia() });
      await srv.ligar(ctx);
      await ctx.addInitScript(...gpsFalso());
      await ctx.addInitScript((s) => localStorage.setItem("hub_session", s), JSON.stringify({ ...sessaoDe(papel === "admin" ? "Gestor Teste" : MOTORISTA), role: papel }));
      const page = await ctx.newPage();
      if (papel === "admin") await page.clock.install();
      await page.goto(`${BASE}/${papel}/trips`);
      if (papel === "admin") await page.locator("nav button").filter({ hasText: /^\s*Hoje\s*$/ }).last().click();
      await f({ page, srv });
      await srv.fecharTudo(ctx);
    } finally { await browser.close(); }
  });

  const ler = (page) => page.evaluate(() => {
    const t = (id) => document.querySelector(`[data-testid=${id}]`)?.innerText.trim() ?? "";
    return { total: t("resumo-total"), canceladas: t("resumo-canceladas"), estados: ["por_fazer", "em_curso", "concluida", "noshow"].map((e) => parseInt(t(`resumo-estado-${e}`), 10)),
      motoristas: [...document.querySelectorAll("[data-testid=resumo-motorista]")].map((e) => e.innerText.replace(/\s+/g, " ").trim()) };
  });
  const nomes = (page) => page.evaluate(() => [...document.querySelectorAll("div.rounded-2xl.border-l-4")].map((c) => /Cliente (\w+)/.exec(c.innerText)?.[1]).sort());
  const espera = async (page, texto) => page.getByTestId("resumo-total").filter({ hasText: texto }).waitFor({ timeout: 15_000 });

  correr("painel: o total, as partes que o somam, e tocar numa parte mostra só essas", "admin", async ({ page }) => {
    await espera(page, "7 viagens hoje");
    const l = await ler(page);
    assert.deepEqual(l.estados, [3, 1, 2, 1]);
    assert.equal(l.canceladas, "2 canceladas");
    assert.deepEqual(l.motoristas, ["Motorista Teste 4 viagens · €36", "Outro Inventado 2 viagens · €18", "Sem motorista 1 viagem"]);
    assert.deepEqual(await nomes(page), ["Cinco", "Quatro", "Sete", "Tres"]);
    assert.match(await page.getByTestId("lista-faltam").innerText(), /4 de 7/);
    assert.equal(await page.getByText(/carregadas/).count(), 0);
    await cabe(page);
    await page.waitForTimeout(300);
    await foto(page, `${nome}-painel-1-total`);
    const tocar = async (loc, esperado, faixa) => {
      await loc.click();
      await page.getByTestId("filtro-ligado").waitFor();
      assert.deepEqual(await nomes(page), esperado);
      assert.match(await page.getByTestId("filtro-ligado").innerText(), faixa);
      assert.equal((await ler(page)).total, "7 viagens hoje", "os números de cima não mudam com o filtro");
    };
    await tocar(page.getByTestId("resumo-estado-concluida"), ["Dois", "Um"], /concluídas\. Só 2 de 7 viagens de hoje/);
    await tocar(page.getByTestId("resumo-estado-por_fazer"), ["Cinco", "Quatro", "Sete"], /por fazer\. Só 3 de 7/);
    await tocar(page.getByTestId("resumo-estado-em_curso"), ["Tres"], /em curso\. Só 1 de 7/);
    await tocar(page.getByTestId("resumo-estado-noshow"), ["Seis"], /no-show\. Só 1 de 7/);
    await tocar(page.getByTestId("resumo-motorista").nth(0), ["Dois", "Quatro", "Tres", "Um"], /Motorista Teste\. Só 4 de 7/);
    await cabe(page);
    await page.getByTestId("filtro-ligado").scrollIntoViewIfNeeded();
    await foto(page, `${nome}-painel-2-filtro-motorista`);
    await tocar(page.getByTestId("resumo-motorista").nth(2), ["Sete"], /Sem motorista\. Só 1 de 7/);
    await tocar(page.getByTestId("resumo-canceladas"), ["Nove", "Oito"], /canceladas\. 2 viagens, fora do total de 7/);
    await page.getByTestId("filtro-ligado").scrollIntoViewIfNeeded();
    await foto(page, `${nome}-painel-3-canceladas`);
    await page.getByRole("button", { name: "Tirar filtro" }).click();
    assert.deepEqual(await nomes(page), ["Cinco", "Quatro", "Sete", "Tres"]);
    // a caixa dos motoristas é o mesmo filtro
    await page.locator("select").first().selectOption({ label: OUTRO });
    assert.deepEqual(await nomes(page), ["Cinco", "Seis"]);
  });

  correr("painel: enquanto a lista não chega não diz «0 viagens»; num dia sem viagens diz", "admin", async ({ page }) => {
    await espera(page, "7 viagens hoje");
    let soltar; const preso = new Promise((r) => { soltar = r; });
    await page.route(/action=viagens/, async (r) => { await preso; await r.fallback(); });
    await page.locator("input[type=date]").first().fill("2027-01-20");
    await page.getByTestId("resumo-total").waitFor({ state: "detached", timeout: 5_000 });
    soltar();
    await espera(page, "0 viagens em 20/01");
  });

  correr("painel: cancelar e trocar de motorista atualizam os números sozinhos, também sem sinal de mudança", "admin", async ({ page, srv }) => {
    await espera(page, "7 viagens hoje");
    // cancelada noutro sítio, com sinal: no ping seguinte (30 s)
    Object.assign(srv.viagens[3], CANC); srv.mudou = new Date().toISOString();
    await page.clock.runFor(31_000);
    await espera(page, "6 viagens hoje");
    let l = await ler(page);
    assert.deepEqual([l.canceladas, ...l.estados], ["3 canceladas", 2, 1, 2, 1]);
    assert.match(l.motoristas[0], /Motorista Teste 3 viagens/);
    // mudou de motorista à mão na folha, SEM sinal: ao fim de 5 minutos
    await page.clock.runFor(31_000);
    srv.viagens[4].driver = MOTORISTA;
    await page.clock.runFor(330_000);
    await page.getByTestId("resumo-motorista").filter({ hasText: "Motorista Teste 4 viagens" }).or(page.getByTestId("resumo-motorista").filter({ hasText: /Motorista Teste\s*4 viagens/ })).first().waitFor({ timeout: 15_000 });
    l = await ler(page);
    assert.match(l.motoristas[1], /Outro Inventado 1 viagem/);
    // o gestor troca aqui; depois alguém troca outra vez noutro sítio: vale a última
    const c = cartaoDe(page, "Cliente Tres"), linha = (t) => page.getByTestId("resumo-motorista").filter({ hasText: t }).first().waitFor({ timeout: 15_000 });
    await abrirCartao(c);
    await c.locator("select").first().selectOption(OUTRO);
    await linha(/Outro Inventado\s*2 viagens/);
    for (let i = 0; i < 100 && srv.viagens[2].driver !== OUTRO; i++) await new Promise((r) => setTimeout(r, 50));
    assert.equal(srv.viagens[2].driver, OUTRO);
    await page.clock.runFor(31_000);
    srv.viagens[2].driver = MOTORISTA; srv.mudou = new Date(Date.now() + 5000).toISOString();
    await page.clock.runFor(31_000);
    await linha(/Motorista Teste\s*4 viagens/);
    assert.equal((await ler(page)).total, "6 viagens hoje");
  });

  correr("app do motorista: só as dele; a cancelada à parte; o passo muda a conta na hora; a que passou a outro desaparece", "driver", async ({ page, srv }) => {
    const resumo = page.getByTestId("resumo-dele"), diz = (t) => resumo.filter({ hasText: t }).waitFor({ timeout: 15_000 });
    await diz(/4 viagens hoje: 1 por fazer · 1 em curso · 2 concluídas/);
    assert.match(await resumo.innerText(), /1 cancelada$/);
    assert.ok(!/Outro|Sem motorista/.test(await page.locator("body").innerText()));
    await cabe(page);
    await foto(page, `${nome}-motorista-1`);
    const c = cartaoDe(page, "Cliente Quatro");
    await abrirCartao(c);
    await arrastar(page, c, LEGENDAS.A_CAMINHO);
    await diz(/4 viagens hoje: 2 em curso · 2 concluídas/);
    await page.locator("[data-testid=sinal-passos][data-sinal=guardado]").waitFor({ timeout: 15_000 });
    srv.viagens[2].driver = OUTRO;
    await page.evaluate(() => window.dispatchEvent(new Event("online")));
    await diz(/3 viagens hoje: 1 em curso · 2 concluídas/);
    assert.equal(await page.getByText("Cliente Tres").count(), 0);
    await page.evaluate(() => scrollTo(0, 0));
    await page.waitForTimeout(300);
    await foto(page, `${nome}-motorista-2-passou-a-outro`);
    await page.getByRole("button", { name: "Amanhã" }).click();
    await page.getByText(/Nenhuma viagem para/).waitFor();
    assert.equal(await resumo.count(), 0);
  });
}
