// HUB-Central FALSO da app do motorista (23/12): responde devagar, perde respostas, fica sem rede, recusa passos e acaba a sessão.
// Os pedidos são interceptados no browser e, por baixo, a rede está fechada (rede-fechada.mjs). Motoristas e viagens inventados.
//
// Modela o backend de hoje (CONFIG_E_CONSTANTES.js): o updateDriverStatus grava SEMPRE que é chamado (por isso uma repetição às
// cegas conta duas vezes em «gravacoes»). Com conheceIdPedido: true, modela o PASSOS_MOTORISTA.js (no ar desde 23/12): o mesmo
// idPedido grava uma vez só («repetido»), um passo atrasado não faz a viagem recuar («atrasado»), ocupado ou ainda a gravar pede
// para «repetir», e o idPedido volta em todas as respostas.

export const MOTORISTA = "Motorista Teste";
export const OUTRO = "Outro Inventado";
const dorme = (ms) => new Promise((r) => setTimeout(r, ms));

export function diaLisboa(mais = 0) {
  const [a, m, d] = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Lisbon" }).format(new Date()).split("-").map(Number);
  const x = new Date(Date.UTC(a, m - 1, d + mais));
  return `${String(x.getUTCDate()).padStart(2, "0")}/${String(x.getUTCMonth() + 1).padStart(2, "0")}/${x.getUTCFullYear()}`;
}

export function crachaFalso(quem = MOTORISTA, marca = "a") {
  const b = Buffer.from(JSON.stringify({ q: quem, e: Date.now() + 86_400_000, p: "driver" })).toString("base64url");
  return `${b}.assinatura-inventada-${marca}`;
}
export const sessaoDe = (quem = MOTORISTA, marca = "a") => ({ name: quem, role: "driver", cracha: crachaFalso(quem, marca), expiresAt: Date.now() + 7 * 86_400_000 });

/** Números que não podem existir na folha: nem o ID nem a linha (uma folha do Google não chega a 99 milhões de linhas) */
export const INVENTADO = 99_900_000;

export function viagem(n, x = {}) {
  return {
    id: `${INVENTADO + n} - test`, rowIndex: INVENTADO + n, date: diaLisboa(), client: `Cliente ${["Um", "Dois", "Tres", "Quatro", "Cinco"][n - 1]}`,
    phone: "351910000001", language: "PT", pax: "2", driver: MOTORISTA, origin: "Hotel Inventado, Lisboa", destination: "Rua Inventada 10, Lisboa",
    flight: "", pickupTime: `${String(9 + n).padStart(2, "0")}:00`, tipoViagem: "RECOLHA", categoriaNome: "Sedan", comissao: 9, status: "SOLICITADO",
    statusMotorista: "AGUARDANDO", concluida: false, horaFixa: false, appTalixo: false, horaACaminho: "", horaNoLocal: "", horaInicio: "", horaFim: "", ...x,
  };
}

const CAMPO_HORA = { A_CAMINHO: "horaACaminho", NO_LOCAL: "horaNoLocal", EM_VIAGEM: "horaInicio", FINALIZADO: "horaFim" };
const LUGAR = (s) => (/NO_?SHOW/.test(s) ? 9 : { A_CAMINHO: 1, NO_LOCAL: 2, EM_VIAGEM: 3, FINALIZADO: 4 }[s] || 0);
const horaLx = (iso) => new Intl.DateTimeFormat("pt-PT", { timeZone: "Europe/Lisbon", hour: "2-digit", minute: "2-digit" }).format(iso ? new Date(iso) : new Date());

/** Um servidor falso. Mexe-se nele a meio do teste: srv.demora = 8000, srv.semRede = true, srv.perderResposta = 1… */
export function criarBackend(o = {}) {
  const srv = {
    demora: 0,
    semRede: false,          // nenhum pedido chega
    perderResposta: 0,       // os próximos N passos GRAVAM mas a resposta perde-se
    falharAntes: 0,          // os próximos N passos falham sem gravar nada
    recusar: null,           // {ok:false, success:false, motivo, message} para o próximo passo
    sessaoAcabada: false,
    conheceIdPedido: false,
    ocupado: 0,              // (backend novo) os próximos N passos ouvem «repetir» sem gravar
    listaAntiga: null,       // uma fotografia das viagens: enquanto lá estiver, a lista responde com ela (dados mais antigos do que o que já gravou)
    emCurso: new Set(),
    presas: new Set(),       // pedidos interceptados ainda sem resposta
    viagens: [viagem(1), viagem(2), viagem(3, { statusMotorista: "FINALIZADO", status: "CONCLUIDA", concluida: true })],
    motoristas: [MOTORISTA, OUTRO],
    pedidos: [],             // {a, q, em}
    gravacoes: [],           // {id, status, idPedido, feitoEm, lat, lng} — cada escrita na «folha»
    vistos: new Map(),
    atrasados: [],
    mudou: new Date(Date.now() - 3_600_000).toISOString(),
    ...o,
  };
  srv.conta = (a) => srv.pedidos.filter((p) => !a || p.a === a).length;
  srv.gravou = (status) => srv.gravacoes.filter((g) => !status || g.status === status).length;
  srv.fotografar = () => structuredClone(srv.viagens);
  srv.achar = (q) => srv.viagens.find((v) => (q.id ? v.id === q.id : String(v.rowIndex) === String(q.rowIndex ?? q.row)));

  function gravar(a, q) {
    if (srv.conheceIdPedido && q.idPedido && srv.vistos.has(q.idPedido)) return { ...srv.vistos.get(q.idPedido), repetido: true };
    const v = srv.achar(q);
    if (!v) return { success: false, message: "Esta viagem já não está na folha. Actualiza a página.", atualizar: true };
    if (srv.conheceIdPedido && a === "updateDriverStatus" && LUGAR(v.statusMotorista) > LUGAR(q.status)) {
      const r = { success: true, status: q.status, row: Number(q.rowIndex), atrasado: true, estadoActual: v.statusMotorista, idPedido: q.idPedido };
      srv.vistos.set(q.idPedido, r); srv.atrasados.push(q.status);
      return r;
    }
    let r;
    if (a === "completar") { v.concluida = true; v.status = "CONCLUIDA"; r = { success: true, id: v.id, status: "CONCLUIDA" }; }
    else if (a === "marcarNoShow") { v.statusMotorista = "NO_SHOW"; r = { success: true, estado: "NO_SHOW" }; }
    else {
      v.statusMotorista = q.status;
      v[CAMPO_HORA[q.status]] = horaLx(q.timestamp);
      if (q.status === "FINALIZADO") { v.concluida = true; v.status = "CONCLUIDA"; }
      r = { success: true, status: q.status, row: Number(q.rowIndex) };
    }
    if (a !== "completar") srv.mudou = new Date().toISOString();
    srv.gravacoes.push({ id: v.id, status: a === "updateDriverStatus" ? q.status : a, idPedido: q.idPedido || "", feitoEm: q.feitoEm || "", timestamp: q.timestamp || "", lat: q.lat || "", lng: q.lng || "" });
    if (srv.conheceIdPedido && q.idPedido) { r = { ...r, idPedido: q.idPedido }; srv.vistos.set(q.idPedido, r); }
    return r;
  }

  srv.responder = async (route) => {
    const u = new URL(route.request().url()), q = Object.fromEntries(u.searchParams), a = q.action;
    const largar = () => route.abort("internetdisconnected").catch(() => {});
    if (srv.semRede) { await largar(); return; }
    srv.pedidos.push({ a, q, em: Date.now() });
    srv.presas.add(route);
    try { await atender(route, a, q, largar); } finally { srv.presas.delete(route); }
  };
  async function atender(route, a, q, largar) {
    const mandar = (corpo) => route.fulfill({ status: 200, contentType: "application/json", headers: { "Access-Control-Allow-Origin": "*" }, body: JSON.stringify(corpo) }).catch(() => {});
    const t = srv.demora;
    if (a === "updateDriverStatus" || a === "completar" || a === "marcarNoShow") {
      await dorme(t / 2);
      if (srv.semRede) { await largar(); return; }
      if (srv.sessaoAcabada) { await dorme(t / 2); await mandar({ ok: false, success: false, motivo: "sessao" }); return; }
      if (srv.falharAntes > 0) { srv.falharAntes--; await largar(); return; }
      if (srv.recusar) { const r = srv.recusar; srv.recusar = null; await dorme(t / 2); await mandar(r); return; }
      if (srv.conheceIdPedido && q.idPedido && (srv.ocupado > 0 || srv.emCurso.has(q.idPedido))) {
        const motivo = srv.emCurso.has(q.idPedido) ? "em_curso" : "ocupado";
        if (motivo === "ocupado") srv.ocupado--;
        await mandar({ success: false, repetir: true, motivo, message: "Ainda não ficou gravado. A app tenta outra vez daqui a pouco.", idPedido: q.idPedido });
        return;
      }
      srv.emCurso.add(q.idPedido);
      const r = gravar(a, q);
      await dorme(t / 2);
      srv.emCurso.delete(q.idPedido);
      if (srv.perderResposta > 0) { srv.perderResposta--; await largar(); return; }
      await mandar(r);
      return;
    }
    await dorme(t);
    if (srv.semRede) { await largar(); return; }
    if (a === "trocarMotorista") { // o gestor
      const v = srv.achar(q);
      if (v) { v.driver = q.motorista; srv.mudou = new Date().toISOString(); }
      await mandar({ success: !!v }); return;
    }
    if (a === "validateLogin") { await mandar(q.password === "senha-inventada" ? { success: true, name: q.name, role: "driver", cracha: crachaFalso(q.name, "novo") } : { success: false, message: "Nome ou senha incorrectos" }); return; }
    if (srv.sessaoAcabada) { await mandar({ ok: false, motivo: "sessao" }); return; }
    if (a === "motoristas") { await mandar(srv.motoristas.map((name) => ({ name }))); return; }
    if (a === "lastChange") { await mandar({ lastChange: srv.mudou }); return; }
    if (a === "viagens") {
      const dia = q.data || diaLisboa();
      await mandar({ viagens: (srv.listaAntiga ?? srv.viagens).filter((v) => v.date === dia && (!q.motorista || v.driver === q.motorista)), data: dia, timestamp: new Date().toISOString() });
      return;
    }
    await mandar({ ok: false, motivo: "desligada" }); // a ajuda entre colegas, desligada
  }
  /** Fecha a app como o motorista a fecha, com pedidos a meio. NUNCA usar page.close() com pedidos presos: o interceptor desliga-se
   *  e um pedido «keepalive» segue para a rede (foi assim que, a 23/12, os testes chegaram à HUB-Central verdadeira).
   *  A página sai primeiro (já não vê a resposta), os pedidos presos cortam-se e só então se fecha. O servidor falso grava na mesma. */
  srv.fecharApp = async (page) => {
    await page.goto("about:blank").catch(() => {});
    await Promise.all([...srv.presas].map((r) => r.abort().catch(() => {})));
    srv.presas.clear();
    await page.close();
  };
  srv.fecharTudo = async (ctx) => { for (const p of ctx.pages()) await srv.fecharApp(p); };
  srv.ligar = async (ctx) => {
    await ctx.route(/script\.google(usercontent)?\.com/, srv.responder);
    await ctx.route(/\/api\/motorista\/mensagem-enviada/, (r) => r.fulfill({ status: 204, body: "" }));
  };
  return srv;
}

/** Um GPS falso no telemóvel, com demora e contagem (window.__gps). */
export function gpsFalso({ demora = 0, lat = 38.72, lng = -9.14, recusado = false } = {}) {
  return [({ demora, lat, lng, recusado }) => {
    window.__gps = { pedidos: 0, demora, lat, lng, recusado };
    const pedir = (ok, erro) => {
      window.__gps.pedidos++;
      setTimeout(() => (window.__gps.recusado ? erro?.({ code: 1, message: "negado" }) : ok({ coords: { latitude: window.__gps.lat, longitude: window.__gps.lng, accuracy: 12 }, timestamp: Date.now() })), window.__gps.demora);
    };
    Object.defineProperty(navigator, "geolocation", { configurable: true, value: { getCurrentPosition: pedir, watchPosition: () => 0, clearWatch: () => {} } });
  }, { demora, lat, lng, recusado }];
}

// ─── no ecrã ───
export const LEGENDAS = { PENDENTE: "Arraste ao sair para o cliente", A_CAMINHO: "Arraste para confirmar chegada", NO_LOCAL: "Arraste quando o cliente entrar", EM_VIAGEM: "Arraste ao chegar no destino" };
export const cartaoDe = (page, cliente) => page.locator("div.rounded-2xl.border-l-4", { has: page.getByText(cliente, { exact: true }) });
export const abrirCartao = (cartao) => cartao.evaluate((el) => el.querySelector(":scope > .cursor-pointer").click());

/** Arrasta o avião até ao fim (rato: igual nos dois motores) e mede, dentro da página, quanto demora a legenda a mudar. */
export async function arrastar(page, cartao, esperado, limite = 60_000) {
  const barra = cartao.locator(".cursor-grab").first();
  await barra.waitFor({ timeout: 10_000 });
  await barra.scrollIntoViewIfNeeded();
  await page.waitForTimeout(350); // o avião volta ao início em 0,3 s
  const b = await barra.boundingBox();
  const pista = await barra.evaluate((el) => el.parentElement.getBoundingClientRect().width);
  await page.evaluate((txt) => {
    window.__t = { largou: 0, mudou: 0 };
    window.addEventListener("mouseup", () => {
      window.__t.largou = performance.now();
      const ver = () => { if (document.body.innerText.includes(txt)) window.__t.mudou = performance.now(); else requestAnimationFrame(ver); };
      requestAnimationFrame(ver);
    }, { once: true, capture: true });
  }, esperado);
  const x = b.x + b.width / 2, y = b.y + b.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + pista * 0.5, y, { steps: 4 });
  await page.mouse.move(x + pista - 50, y, { steps: 4 });
  await page.waitForTimeout(150); // o dedo pára no fim antes de largar
  await page.mouse.up();
  if (!limite) return null;
  await page.waitForFunction(() => window.__t.mudou > 0, null, { timeout: limite });
  return page.evaluate(() => Math.round(window.__t.mudou - window.__t.largou));
}

export async function arrancarSite(porta) {
  const { spawn } = await import("node:child_process");
  const site = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(porta), "-H", "127.0.0.1"], { stdio: "ignore" });
  for (let i = 0; i < 200; i++) {
    try { if ((await fetch(`http://127.0.0.1:${porta}/login`)).status < 500) return site; } catch { /* a arrancar */ }
    await dorme(300);
  }
  site.kill();
  throw new Error("o site não arrancou");
}
