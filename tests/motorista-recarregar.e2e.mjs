// 24/12: recarregar a app do motorista nunca faz uma viagem voltar atrás, nem por um instante (caso real de 23/12: uma viagem finalizada
// reapareceu por concluir até a lista sincronizar). Um espião dentro da página anota TODOS os estados por que o ecrã passa desde que abre.
// HUB-Central FALSO, motoristas e viagens inventados, iPhone (WebKit) e Android (Chromium) simulados. Antes: npm run build.
// Correr: node --test tests/motorista-recarregar.e2e.mjs · Só um: TELEMOVEL=iphone|android · Porta: PORTA=3152 · Só alguns: SO=texto
import "./apoio/rede-fechada-browser.mjs";
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { chromium, webkit, devices } from "playwright";
import { criarBackend, sessaoDe, gpsFalso, cartaoDe, abrirCartao, arrastar, arrancarSite, LEGENDAS } from "./apoio/backend-motorista.mjs";

const PORTA = Number(process.env.PORTA) || 3152, BASE = `http://127.0.0.1:${PORTA}`, CAPTURAS = process.env.MOTORISTA_CAPTURAS || "";
const TELEMOVEIS = [["iphone", webkit, devices["iPhone 13"]], ["android", chromium, devices["Pixel 7"]]].filter(([n]) => !process.env.TELEMOVEL || process.env.TELEMOVEL === n);
const PARABENS = "Viagem concluída com sucesso!";
let site;
before(async () => { site = await arrancarSite(PORTA); });
after(() => site?.kill());

const dorme = (ms) => new Promise((r) => setTimeout(r, ms));
const sinal = (page, qual, ms = 15_000) => page.locator(`[data-testid=sinal-passos][data-sinal=${qual}]`).waitFor({ timeout: ms });
const ate = async (f, oque, ms = 20_000) => { const fim = Date.now() + ms; while (!(await f())) { if (Date.now() > fim) throw new Error(`não aconteceu: ${oque}`); await dorme(50); } };
/** Anota cada estado diferente da contagem do topo, da etiqueta do «Cliente Um» e dos avisos, a cada mudança do ecrã. */
const espiao = () => {
  window.__visto = []; window.__sinais = [];
  const ver = () => {
    const r = document.querySelector('[data-testid="resumo-dele"]');
    if (!r) return;
    const c = [...document.querySelectorAll("div.rounded-2xl.border-l-4")].find((x) => x.textContent.includes("Cliente Um"));
    const e = c?.querySelector('[data-testid="etiqueta-estado"]')?.textContent.trim() ?? "";
    const t = `${r.textContent.replace(/\s+/g, " ").trim()} | ${e}`;
    if (window.__visto.at(-1) !== t) window.__visto.push(t);
    const s = document.querySelector("[data-testid=sinal-passos]")?.dataset.sinal ?? "";
    if (window.__sinais.at(-1) !== s) window.__sinais.push(s);
  };
  new MutationObserver(ver).observe(document, { childList: true, subtree: true, characterData: true, attributes: true });
};

for (const [nome, motor, aparelho] of TELEMOVEIS) {
  const correr = (titulo, f) => (process.env.SO && !titulo.includes(process.env.SO) ? null : test(`${nome}: ${titulo}`, { timeout: 110_000 }, async () => {
    const browser = await motor.launch(motor === chromium ? { args: ["--disable-gpu"] } : {});
    try {
      const { defaultBrowserType, ...opc } = aparelho; void defaultBrowserType;
      const ctx = await browser.newContext(opc), srv = criarBackend({ conheceIdPedido: true });
      await srv.ligar(ctx);
      await ctx.addInitScript(...gpsFalso());
      await ctx.addInitScript(espiao);
      await ctx.addInitScript((s) => { if (!localStorage.getItem("__ja")) { localStorage.setItem("__ja", "1"); localStorage.setItem("hub_session", s); } }, JSON.stringify(sessaoDe()));
      const abrir = async () => { const page = await ctx.newPage(); await page.goto(`${BASE}/driver/trips`); await page.getByTestId("resumo-dele").waitFor({ timeout: 20_000 }); return page; };
      const recarregar = async (page) => { await page.reload(); await page.getByTestId("resumo-dele").waitFor({ timeout: 20_000 }); };
      const cartao = async (page) => { const c = cartaoDe(page, "Cliente Um"); await abrirCartao(c); await c.locator(".cursor-grab").waitFor(); return c; };
      const visto = (page) => page.evaluate(() => window.__visto);
      /** tudo o que se viu desde que a página abriu tem de ser isto */
      const so = async (page, re, oque) => { const v = await visto(page); assert.ok(v.length > 0 && v.every((x) => re.test(x)), `${oque}: ${JSON.stringify(v)}`); };
      const foto = (page, n) => (CAPTURAS ? page.screenshot({ path: `${CAPTURAS}/${nome}-${n}.png` }) : null);
      await f({ ctx, srv, abrir, recarregar, cartao, visto, so, foto });
      await srv.fecharTudo(ctx);
    } finally { await browser.close(); }
  }));
  const FEITA = /^3 viagens hoje: 1 por fazer · 2 concluídas \| (?!.*(No local|A caminho|Em viagem|Cliente a bordo))/;
  /** a viagem começa já com o cliente a bordo: falta só finalizar */
  const aBordo = (srv) => { Object.assign(srv.viagens[0], { statusMotorista: "EM_VIAGEM", horaACaminho: "08:00", horaNoLocal: "08:20", horaInicio: "08:30" }); };
  const finalizar = async (page, cartao) => { const c = await cartao(page); await arrastar(page, c, PARABENS); return c; };

  correr("1. finalizar, guardar e recarregar logo: concluída desde o primeiro instante, com o servidor lento", async ({ srv, abrir, recarregar, cartao, so, foto }) => {
    aBordo(srv);
    const page = await abrir();
    await finalizar(page, cartao);
    await sinal(page, "guardado");
    srv.demora = 3000;
    await recarregar(page);                                                  // ainda dentro dos 4 s dos parabéns
    await so(page, FEITA, "ao abrir");
    await foto(page, "recarregada");
    await dorme(4500);                                                       // chegou a lista do servidor
    await so(page, FEITA, "depois de sincronizar");
    assert.equal(await page.locator(".cursor-grab").count(), 0);
  });

  correr("2. o servidor responde com dados antigos depois de guardar: a app não volta atrás, nem ao recarregar", async ({ srv, abrir, recarregar, cartao, visto, so }) => {
    aBordo(srv);
    const antiga = srv.fotografar(), page = await abrir();
    await finalizar(page, cartao);
    await sinal(page, "guardado");
    await dorme(4300);
    await page.evaluate(() => { window.__visto = []; });
    srv.listaAntiga = antiga;                                                // pedida depois de guardar, mas ainda sem o passo
    const n = srv.conta("viagens");
    await page.evaluate(() => window.dispatchEvent(new Event("online")));
    await ate(() => srv.conta("viagens") > n, "pediu a lista");
    await dorme(800);
    assert.ok((await visto(page)).every((x) => FEITA.test(x)), `com a lista antiga: ${JSON.stringify(await visto(page))}`);
    srv.demora = 2500;
    await recarregar(page);
    await so(page, FEITA, "ao recarregar");
    await dorme(3500);
    await so(page, FEITA, "a lista antiga outra vez");
    srv.listaAntiga = null;
  });

  correr("3. cada passo: recarregar mostra logo o estado certo", async ({ srv, abrir, recarregar, cartao, so }) => {
    const page = await abrir(), antiga = srv.fotografar();
    srv.listaAntiga = antiga;                                                // o pior caso: a lista nunca traz os passos
    for (const [legenda, etiqueta] of [[LEGENDAS.A_CAMINHO, /A caminho$/], [LEGENDAS.NO_LOCAL, /No local$/], [LEGENDAS.EM_VIAGEM, /(Em viagem|Cliente a bordo|Com cliente)$/i]]) {
      await arrastar(page, await cartao(page), legenda);
      await sinal(page, "guardado");
      await recarregar(page);
      await dorme(700);
      await so(page, new RegExp(`^3 viagens hoje: 1 por fazer · 1 em curso · 1 concluída \\|.*${etiqueta.source}`, "i"), legenda);
    }
    await finalizar(page, cartao);
    await sinal(page, "guardado");
    await recarregar(page);
    await dorme(700);
    await so(page, FEITA, "finalizada");
  });

  correr("4. no-show: recarregar mostra-o logo", async ({ srv, abrir, recarregar, cartao, so }) => {
    const page = await abrir(), antiga = srv.fotografar(), c = await cartao(page);
    await c.getByRole("button", { name: "Cliente No-Show" }).click();
    await page.locator("input[type=file]").first().setInputFiles({ name: "p.png", mimeType: "image/png", buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64") });
    await page.locator("textarea").fill("Esperei 65 minutos com a placa.");
    await page.getByRole("button", { name: "Submeter Provas" }).click();
    await page.getByText(/No-show \(1\)/).waitFor({ timeout: 10_000 });
    await ate(() => srv.gravou("marcarNoShow") === 1, "gravado");
    await dorme(300);
    srv.listaAntiga = antiga;
    await recarregar(page);
    await dorme(900);
    await so(page, /^3 viagens hoje: 1 por fazer · 1 concluída · 1 no-show \|/, "no-show");
    assert.equal(await page.locator(".cursor-grab").count(), 0);
  });

  correr("5. sem internet: finalizar, fechar e abrir — concluída e ainda por guardar; nunca «Guardado» antes de tempo", async ({ ctx, srv, abrir, cartao, so, foto }) => {
    aBordo(srv);
    let page = await abrir();
    const c = await cartao(page);
    srv.semRede = true; await ctx.setOffline(true);
    await arrastar(page, c, PARABENS);
    await sinal(page, "sem_rede");
    await srv.fecharApp(page);
    await ctx.addInitScript(() => Object.defineProperty(navigator, "onLine", { configurable: true, get: () => !!window.__rede }));
    await ctx.setOffline(false);                                             // a página abre; o telemóvel diz que não tem rede e nada sai
    page = await abrir();
    await sinal(page, "sem_rede");
    await foto(page, "sem-rede");
    await dorme(1500);
    await so(page, FEITA, "sem rede");
    assert.ok(!(await page.evaluate(() => window.__sinais)).includes("guardado"));
    assert.equal(srv.gravacoes.length, 0);
    srv.semRede = false;
    await page.evaluate(() => { window.__rede = true; window.dispatchEvent(new Event("online")); });
    await sinal(page, "guardado");
    assert.equal(srv.gravou("FINALIZADO"), 1);
    await so(page, FEITA, "a rede voltou");
  });

  correr("6. servidor lento: fechar a meio e abrir — concluída e «A guardar» até o servidor confirmar", async ({ srv, abrir, cartao, so, foto }) => {
    aBordo(srv);
    let page = await abrir();
    const c = await cartao(page);
    srv.demora = 6000;
    await arrastar(page, c, PARABENS);
    await ate(() => srv.conta("updateDriverStatus") === 1, "o pedido saiu");
    await srv.fecharApp(page);                                               // antes de o servidor gravar
    page = await abrir();
    await sinal(page, "a_guardar");
    await foto(page, "a-guardar");
    await so(page, FEITA, "a meio");
    assert.ok(!(await page.evaluate(() => window.__sinais)).includes("guardado"));
    srv.demora = 200;
    await sinal(page, "guardado", 40_000);
    assert.equal(srv.gravou("FINALIZADO"), 1, "gravou uma vez");
    await so(page, FEITA, "no fim");
  });

  correr("7. o gestor reabre, cancela ou dá a outro: o motorista vê, no ecrã e ao recarregar", async ({ srv, abrir, recarregar, cartao, visto }) => {
    aBordo(srv);
    const page = await abrir(), pedir = () => page.evaluate(() => window.dispatchEvent(new Event("online")));
    await finalizar(page, cartao);
    await sinal(page, "guardado");
    await dorme(4300);
    Object.assign(srv.viagens[0], { statusMotorista: "", status: "", concluida: false, horaNoLocal: "", horaInicio: "", horaFim: "" }); // «Reactivar»
    await pedir();
    await page.getByText("2 por fazer · 1 concluída").waitFor({ timeout: 8000 });
    await recarregar(page);
    await dorme(700);
    assert.ok((await visto(page)).every((x) => x.includes("2 por fazer · 1 concluída")), JSON.stringify(await visto(page)));
    await arrastar(page, await cartao(page), LEGENDAS.A_CAMINHO);             // e pode voltar a fazê-la
    await sinal(page, "guardado");
    srv.viagens[0].status = "CANCELADO";
    await pedir();
    await page.getByText("1 cancelada").waitFor({ timeout: 8000 });
    await recarregar(page);
    await page.getByText("1 cancelada").waitFor();
    srv.viagens[0].driver = "Outro Inventado";
    await pedir();
    await page.getByText(/2 viagens hoje/).waitFor({ timeout: 8000 });
  });

  correr("8. reaberta logo a seguir a passos dados de seguida: aparece sozinha, sem tocar em nada", async ({ srv, abrir, cartao }) => {
    const page = await abrir(), c = await cartao(page);
    for (const l of [LEGENDAS.A_CAMINHO, LEGENDAS.NO_LOCAL, LEGENDAS.EM_VIAGEM, PARABENS]) await arrastar(page, c, l);
    await sinal(page, "guardado");
    Object.assign(srv.viagens[0], { statusMotorista: "", status: "", concluida: false, horaNoLocal: "", horaInicio: "", horaFim: "" });
    await page.evaluate(() => window.dispatchEvent(new Event("online")));
    await page.getByText("2 por fazer · 1 concluída").waitFor({ timeout: 75_000 }); // até lá não se distingue de uma resposta antiga
  });
}
