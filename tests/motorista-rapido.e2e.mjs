// A app do motorista responde na hora e nada se perde (23/12): rede lenta, sem rede, app fechada a meio, toque duplo, dois passos
// seguidos, resposta perdida, recusa e sessão acabada, em iPhone (WebKit) e Android (Chromium) simulados. HUB-Central FALSO
// (tests/apoio/backend-motorista.mjs); motoristas e viagens inventados. Antes: npm run build.
// Correr: node --test tests/motorista-rapido.e2e.mjs · Só um: TELEMOVEL=iphone|android · Porta: PORTA=3150 · Capturas: MOTORISTA_CAPTURAS=pasta
import "./apoio/rede-fechada-browser.mjs";
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { chromium, webkit, devices } from "playwright";
import { criarBackend, viagem, sessaoDe, gpsFalso, cartaoDe, abrirCartao, arrastar, arrancarSite, LEGENDAS, MOTORISTA, OUTRO, INVENTADO, diaLisboa } from "./apoio/backend-motorista.mjs";

const PORTA = Number(process.env.PORTA) || 3150, BASE = `http://127.0.0.1:${PORTA}`, CAPTURAS = process.env.MOTORISTA_CAPTURAS || "";
const TELEMOVEIS = [["iphone", webkit, devices["iPhone 13"]], ["android", chromium, devices["Pixel 7"]]].filter(([n]) => !process.env.TELEMOVEL || process.env.TELEMOVEL === n);
const NA_HORA_MS = 200;
const naHora = (ms) => assert.ok(ms < NA_HORA_MS, `na hora: ${ms} ms`);
let site;
before(async () => { site = await arrancarSite(PORTA); });
after(() => site?.kill());

const sinal = (page, qual, ms = 15_000) => page.locator(`[data-testid=sinal-passos][data-sinal=${qual}]`).waitFor({ timeout: ms });
const ate = async (f, oque, ms = 20_000) => { const fim = Date.now() + ms; while (!f()) { if (Date.now() > fim) throw new Error(`não aconteceu: ${oque}`); await new Promise((r) => setTimeout(r, 50)); } };
const foto = (page, nome) => (CAPTURAS ? page.screenshot({ path: `${CAPTURAS}/${nome}.png` }) : null);

for (const [nome, motor, aparelho] of TELEMOVEIS) {
  const correr = (titulo, f, { sessao = true, gps = {} } = {}) => test(`${nome}: ${titulo}`, { timeout: 110_000 }, async () => {
    const browser = await motor.launch(motor === chromium ? { args: ["--disable-gpu"] } : {});
    try {
      const { defaultBrowserType, ...opc } = aparelho; void defaultBrowserType;
      const ctx = await browser.newContext(opc), srv = criarBackend();
      await srv.ligar(ctx);
      await ctx.addInitScript(...gpsFalso(gps));
      if (sessao) await ctx.addInitScript((s) => { if (!localStorage.getItem("__ja")) { localStorage.setItem("__ja", "1"); localStorage.setItem("hub_session", s); } }, JSON.stringify(sessaoDe()));
      const abrirApp = async () => { const page = await ctx.newPage(); await page.goto(`${BASE}/driver/trips`); await page.getByText("Cliente Um", { exact: true }).waitFor({ timeout: 20_000 }); return page; };
      const abrirViagem = async (page, cliente = "Cliente Um") => { const c = cartaoDe(page, cliente); await abrirCartao(c); await c.locator(".cursor-grab").waitFor(); return c; };
      await f({ ctx, srv, abrirApp, abrirViagem });
      await srv.fecharTudo(ctx);
    } finally { await browser.close(); }
  });

  correr("rede lenta (8 s) e GPS lento: os quatro passos seguidos mudam na hora e gravam-se pela ordem", async ({ srv, abrirApp, abrirViagem }) => {
    const page = await abrirApp(), c = await abrirViagem(page);
    srv.demora = 8000;
    const t = [];
    t.push(await arrastar(page, c, LEGENDAS.A_CAMINHO));
    await sinal(page, "a_guardar");
    await foto(page, `${nome}-1-a-guardar`);
    t.push(await arrastar(page, c, LEGENDAS.NO_LOCAL));
    srv.demora = 400;
    t.push(await arrastar(page, c, LEGENDAS.EM_VIAGEM));
    t.push(await arrastar(page, c, "Viagem concluída com sucesso!"));
    await foto(page, `${nome}-2-concluida`);
    console.log(`   ${nome}: ms por passo ${t.join(" · ")}`);
    assert.ok(t.every((ms) => ms < NA_HORA_MS), `na hora: ${t}`);
    await page.getByText("Concluídas (2)").waitFor({ timeout: 10_000 });     // os parabéns ficam uns segundos e a viagem passa para baixo
    await sinal(page, "guardado", 30_000);
    await foto(page, `${nome}-3-guardado`);
    assert.deepEqual(srv.gravacoes.map((g) => g.status), ["A_CAMINHO", "NO_LOCAL", "EM_VIAGEM", "FINALIZADO"]);
    assert.equal(new Set(srv.gravacoes.map((g) => g.idPedido)).size, 4);
    assert.ok(srv.gravacoes.every((g) => g.feitoEm && g.feitoEm === g.timestamp && g.lat && g.lng), "hora do toque e localização em todos");
    assert.equal(srv.conta("completar"), 0, "o FINALIZADO já conclui: sem segundo pedido");
    assert.equal(srv.conta("viagens"), 2, "a lista de hoje e a de amanhã; nenhuma por passo");
  }, { gps: { demora: 1500 } });

  correr("sem rede: guarda, avisa, sobrevive a fechar a app e segue pela ordem quando a rede volta", async ({ ctx, srv, abrirApp, abrirViagem }) => {
    let page = await abrirApp();
    const c = await abrirViagem(page);
    srv.semRede = true; await ctx.setOffline(true);
    naHora(await arrastar(page, c, LEGENDAS.A_CAMINHO));
    naHora(await arrastar(page, c, LEGENDAS.NO_LOCAL));
    await sinal(page, "sem_rede");
    await page.getByText("Sem rede: guardamos assim que voltar").waitFor();
    await foto(page, `${nome}-4-sem-rede`);
    await srv.fecharApp(page);                                                       // fechou a app sem rede
    // Volta a abri-la ainda sem rede: a página é servida pelo site local, mas o telemóvel diz que não tem rede e nada sai
    await ctx.addInitScript(() => Object.defineProperty(navigator, "onLine", { configurable: true, get: () => !!window.__rede }));
    await ctx.setOffline(false);
    page = await abrirApp();
    await cartaoDe(page, "Cliente Um").getByTestId("etiqueta-estado").getByText("No local").waitFor();
    assert.equal(srv.gravacoes.length, 0);
    await sinal(page, "sem_rede");
    srv.semRede = false;
    await page.evaluate(() => { window.__rede = true; window.dispatchEvent(new Event("online")); });
    await sinal(page, "guardado");
    assert.deepEqual(srv.gravacoes.map((g) => g.status), ["A_CAMINHO", "NO_LOCAL"]);
  });

  // O telemóvel julga ter rede mas o pedido perde-se: é dúvida. Só repete passado um minuto e depois de ver que não está gravado
  correr("pedido perdido pelo caminho: não repete antes de 1 minuto e grava uma vez só", async ({ srv, abrirApp, abrirViagem }) => {
    const page = await abrirApp(), c = await abrirViagem(page);
    srv.falharAntes = 1;
    await arrastar(page, c, LEGENDAS.A_CAMINHO);
    await sinal(page, "guardado", 80_000);
    const envios = srv.pedidos.filter((p) => p.a === "updateDriverStatus");
    assert.equal(envios.length, 2);
    assert.ok(envios[1].em - envios[0].em >= 59_000, `${envios[1].em - envios[0].em} ms`);
    assert.equal(envios[0].q.idPedido, envios[1].q.idPedido);
    assert.equal(envios[0].q.feitoEm, envios[1].q.feitoEm);
    assert.ok(srv.pedidos.some((p) => p.a === "viagens" && p.em > envios[0].em && p.em < envios[1].em), "viu o estado antes de repetir");
    assert.deepEqual(srv.gravacoes.map((g) => g.status), ["A_CAMINHO"]);
  });

  correr("app fechada a meio do envio: ao abrir confirma o estado e não grava duas vezes", async ({ srv, abrirApp, abrirViagem }) => {
    let page = await abrirApp();
    const c = await abrirViagem(page);
    srv.demora = 3000;
    await arrastar(page, c, LEGENDAS.A_CAMINHO);
    await ate(() => srv.conta("updateDriverStatus") === 1, "o pedido saiu");
    await srv.fecharApp(page);
    await ate(() => srv.gravacoes.length === 1, "o servidor acabou de gravar");
    srv.demora = 100;
    page = await abrirApp();
    await sinal(page, "guardado");
    await cartaoDe(page, "Cliente Um").getByTestId("etiqueta-estado").getByText("A caminho").waitFor();
    assert.equal(srv.gravou("A_CAMINHO"), 1);
    assert.equal(srv.conta("updateDriverStatus"), 1);
  });

  correr("toque duplo e resposta perdida: uma gravação só", async ({ srv, abrirApp, abrirViagem }) => {
    const page = await abrirApp(), c = await abrirViagem(page);
    srv.demora = 600; srv.perderResposta = 1;
    await arrastar(page, c, LEGENDAS.A_CAMINHO);
    // segundo arrasto em cima do primeiro, sem dar tempo ao avião de voltar
    const b = await c.locator(".cursor-grab").boundingBox();
    await page.mouse.move(b.x + 20, b.y + 20); await page.mouse.down(); await page.mouse.move(b.x + 400, b.y + 20, { steps: 3 }); await page.mouse.up();
    await page.waitForTimeout(300);
    assert.ok(await c.getByText(LEGENDAS.A_CAMINHO).isVisible(), "o segundo toque não saltou um passo");
    await sinal(page, "guardado");
    assert.deepEqual(srv.gravacoes.map((g) => g.status), ["A_CAMINHO"]);
    assert.equal(srv.conta("updateDriverStatus"), 1, "não repetiu: confirmou pela lista");
  });

  correr("o servidor recusa: o motorista vê porquê e o ecrã volta ao estado certo", async ({ srv, abrirApp, abrirViagem }) => {
    const page = await abrirApp(), c = await abrirViagem(page);
    srv.demora = 5000;
    srv.recusar = { ok: false, success: false, motivo: "viagem_de_outro", message: "Esta viagem não está atribuída a si." };
    await arrastar(page, c, LEGENDAS.A_CAMINHO);
    await arrastar(page, c, LEGENDAS.NO_LOCAL);
    const aviso = page.getByTestId("passo-recusado");
    await aviso.waitFor({ timeout: 10_000 });
    assert.match(await aviso.innerText(), /«A caminho» não ficou guardado · Cliente Um[\s\S]*Esta viagem não está atribuída a si\./);
    await c.getByText(LEGENDAS.PENDENTE).waitFor({ timeout: 5000 });
    await foto(page, `${nome}-5-recusado`);
    assert.equal(srv.gravacoes.length, 0);
    await aviso.getByRole("button", { name: "OK" }).click();
    await aviso.waitFor({ state: "detached" });
  });

  correr("sessão acabada: volta à senha, o passo não se perde nem segue com outro motorista", async ({ srv, abrirApp, abrirViagem }) => {
    const page = await abrirApp(), c = await abrirViagem(page);
    srv.sessaoAcabada = true;
    await arrastar(page, c, LEGENDAS.A_CAMINHO, 0);
    await page.waitForURL(/\/login/, { timeout: 15_000 });
    const guardado = await page.evaluate(() => ({ fila: localStorage.getItem("hub_passos_fila") || "", lista: localStorage.getItem("hub_trips_cache"), sessao: localStorage.getItem("hub_session") }));
    assert.equal(guardado.lista, null); assert.equal(guardado.sessao, null);
    assert.ok(guardado.fila.includes("A_CAMINHO") && !/Cliente|Hotel|Rua/.test(guardado.fila), "fica o passo, sem dados do cliente");
    srv.sessaoAcabada = false;
    const entrar = async (quem) => { await page.locator("input").nth(0).fill(quem); await page.locator("input[type=password]").fill("senha-inventada"); await page.locator("button[type=submit]").click(); await page.waitForURL(/driver\/trips/); };
    await entrar(OUTRO);
    await page.getByText("Nenhuma viagem para hoje").waitFor({ timeout: 15_000 });
    await page.waitForTimeout(1500);
    assert.equal(srv.gravacoes.length, 0, "não segue com o crachá de outro");
    await page.getByRole("button", { name: OUTRO }).click();                  // sair
    await page.waitForURL(/\/login/);
    await entrar(MOTORISTA);
    await ate(() => srv.gravou("A_CAMINHO") === 1, "seguiu quando ele voltou a entrar");
  });

  correr("abre logo com a última lista e a hora; sair apaga tudo o que está guardado", async ({ srv, abrirApp }) => {
    let page = await abrirApp();
    await page.waitForTimeout(500);
    await srv.fecharApp(page);
    srv.demora = 5000;
    srv.viagens[1].client = "Cliente Novo";
    const t = Date.now();
    page = await abrirApp();
    const ms = Date.now() - t;
    console.log(`   ${nome}: reabrir com o servidor a 5 s → ${ms} ms`);
    assert.ok(ms < 4000, `mostrou a guardada (${ms} ms)`);
    assert.match(await page.locator("header").innerText(), /Sync: \d\d:\d\d/);
    await foto(page, `${nome}-6-lista-guardada`);
    srv.demora = 200;
    await page.evaluate(() => window.dispatchEvent(new Event("online")));
    await page.getByText("Cliente Novo").waitFor({ timeout: 15_000 });
    await page.getByRole("button", { name: MOTORISTA }).click();
    await page.waitForURL(/\/login/);
    const sobra = await page.evaluate(() => Object.entries(localStorage).filter(([k, v]) => /^hub_(session|driver|trips|passos_fila)/.test(k) || /Cliente/.test(v)).map(([k]) => k));
    assert.deepEqual(sobra, []);
  });

  correr("nome fora da lista oficial: a lista guardada sai do ecrã e do telemóvel", async ({ srv, abrirApp }) => {
    let page = await abrirApp();
    await srv.fecharApp(page);
    srv.motoristas = [OUTRO]; srv.demora = 1500;
    page = await abrirApp();
    await page.getByText("Peça ajuda à gestão").waitFor({ timeout: 15_000 });
    assert.equal(await page.getByText("Cliente Um").count(), 0);
    assert.equal(await page.evaluate(() => localStorage.getItem("hub_trips_cache")), null);
  });

  correr("«Cliente No-Show»: a viagem sai logo das ativas; o texto do servidor nunca mostra a operadora", async ({ srv, abrirApp, abrirViagem }) => {
    srv.viagens.push(viagem(4, { appTalixo: true, horaFixa: true, date: diaLisboa() }));
    const page = await abrirApp(), c = await abrirViagem(page);
    assert.equal(await cartaoDe(page, "Cliente Quatro").locator(".cursor-grab").count(), 0, "a viagem da app de fora continua sem barra");
    await c.getByRole("button", { name: "Cliente No-Show" }).click();
    await page.locator("input[type=file]").first().setInputFiles({ name: "prova.png", mimeType: "image/png", buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64") });
    await page.locator("textarea").fill("Esperei 65 minutos com a placa.");
    srv.recusar = { ok: false, success: false, motivo: "sem_viagem", message: "A reserva TLX-99 da Talixo não existe." };
    await page.getByRole("button", { name: "Submeter Provas" }).click();
    const aviso = page.getByTestId("passo-recusado");
    await aviso.waitFor({ timeout: 15_000 });
    assert.ok(!/talixo|tlx/i.test(await aviso.innerText()));
    await aviso.getByRole("button", { name: "OK" }).click();
    await abrirViagem(page);                                                 // voltou às ativas, fechado
    await c.getByRole("button", { name: "Cliente No-Show" }).click();
    await page.locator("input[type=file]").first().setInputFiles({ name: "p.png", mimeType: "image/png", buffer: Buffer.from("x") });
    await page.locator("textarea").fill("Esperei.");
    await page.getByRole("button", { name: "Submeter Provas" }).click();
    await page.getByText(/No-show \(1\)/).waitFor({ timeout: 10_000 });
    await ate(() => srv.gravou("marcarNoShow") === 1, "no-show gravado");
  });

  // ─── o backend novo, no ar desde 23/12 (PASSOS_MOTORISTA.js): gravado, repetido, atrasado, «repetir» e recusado ───
  correr("backend novo: gravado — os quatro passos levam idPedido, feitoEm e o ID da viagem", async ({ srv, abrirApp, abrirViagem }) => {
    srv.conheceIdPedido = true;
    const page = await abrirApp(), c = await abrirViagem(page);
    srv.demora = 1500;
    for (const l of [LEGENDAS.A_CAMINHO, LEGENDAS.NO_LOCAL, LEGENDAS.EM_VIAGEM, "Viagem concluída com sucesso!"]) naHora(await arrastar(page, c, l));
    await sinal(page, "guardado", 30_000);
    const envios = srv.pedidos.filter((p) => p.a === "updateDriverStatus").map((p) => p.q);
    assert.deepEqual(envios.map((q) => q.status), ["A_CAMINHO", "NO_LOCAL", "EM_VIAGEM", "FINALIZADO"]);
    for (const q of envios) {
      assert.match(q.idPedido, /^[0-9a-f-]{36}$/);
      assert.equal(new Date(q.feitoEm).toISOString(), q.feitoEm);
      assert.equal(q.id, `${INVENTADO + 1} - test`);
      assert.ok(q.cracha, "com o crachá do motorista");
    }
    assert.equal(new Set(envios.map((q) => q.idPedido)).size, 4);
    assert.equal(srv.gravacoes.length, 4);
  });

  correr("backend novo: «repetir» e resposta perdida — segue sozinho com o mesmo idPedido e grava uma vez", async ({ srv, abrirApp, abrirViagem }) => {
    srv.conheceIdPedido = true;
    const page = await abrirApp(), c = await abrirViagem(page);
    srv.ocupado = 1;
    naHora(await arrastar(page, c, LEGENDAS.A_CAMINHO));                      // ouve «repetir»: o ecrã não recua
    await sinal(page, "a_guardar");
    await sinal(page, "guardado");
    assert.ok(await c.getByText(LEGENDAS.A_CAMINHO).isVisible());
    srv.perderResposta = 1;
    naHora(await arrastar(page, c, LEGENDAS.NO_LOCAL));                       // gravou e a resposta perdeu-se: «repetido»
    await ate(() => srv.gravou("NO_LOCAL") === 1, "gravou");
    await sinal(page, "guardado");
    const envios = srv.pedidos.filter((p) => p.a === "updateDriverStatus").map((p) => p.q);
    assert.deepEqual(envios.map((q) => q.status), ["A_CAMINHO", "A_CAMINHO", "NO_LOCAL", "NO_LOCAL"]);
    for (const [a, b] of [[0, 1], [2, 3]]) { assert.equal(envios[a].idPedido, envios[b].idPedido); assert.equal(envios[a].feitoEm, envios[b].feitoEm); }
    assert.deepEqual(srv.gravacoes.map((g) => g.status), ["A_CAMINHO", "NO_LOCAL"]);
    assert.equal(await page.getByTestId("passo-recusado").count(), 0);
  });

  correr("backend novo: atrasado — a viagem já ia mais à frente e o ecrã mostra o estado certo", async ({ srv, abrirApp, abrirViagem }) => {
    srv.conheceIdPedido = true;
    const page = await abrirApp(), c = await abrirViagem(page);
    srv.viagens[0].statusMotorista = "EM_VIAGEM";                             // o gestor adiantou-a entretanto
    await arrastar(page, c, LEGENDAS.A_CAMINHO, 0);
    await c.getByText(LEGENDAS.EM_VIAGEM).waitFor({ timeout: 15_000 });
    assert.deepEqual(srv.atrasados, ["A_CAMINHO"]);
    assert.equal(srv.gravacoes.length, 0);
    assert.equal(srv.viagens[0].statusMotorista, "EM_VIAGEM");
    assert.equal(await page.getByTestId("passo-recusado").count(), 0);
  });

  correr("backend novo: recusado — a viagem saiu da folha, o motorista vê porquê e a lista atualiza-se", async ({ srv, abrirApp, abrirViagem }) => {
    srv.conheceIdPedido = true;
    const page = await abrirApp(), c = await abrirViagem(page);
    srv.viagens.shift();
    await arrastar(page, c, LEGENDAS.A_CAMINHO, 0);
    const aviso = page.getByTestId("passo-recusado");
    await aviso.waitFor();
    assert.match(await aviso.innerText(), /Esta viagem já não está na folha/);
    await page.locator("div.rounded-2xl.border-l-4", { hasText: "Cliente Um" }).waitFor({ state: "detached", timeout: 15_000 });
    assert.equal(srv.conta("updateDriverStatus"), 1, "não insiste");
  });
}
