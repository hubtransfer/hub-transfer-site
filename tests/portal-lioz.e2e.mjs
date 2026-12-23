// O portal do hotel novo (Lioz, 18/12), de ponta a ponta, no iPhone (WebKit) e no computador (Chromium).
// Antes: npm run build. Correr: node --test tests/portal-lioz.e2e.mjs · Capturas (opcional): LIOZ_CAPTURAS=pasta
// Arranca o «next start» na porta 3120 com um backend FALSO (porta 3199) que imita as acções «hotel…» do HOTEL_PORTAL.js
// e uma Stripe FALSA dentro do servidor (tests/apoio/stripe-falsa.mjs). O login (script.google.com) é respondido no browser.
// Nada chama o HUB-Central nem a Stripe verdadeiros. Dados todos inventados.
import "./apoio/rede-fechada-browser.mjs";
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { createHmac } from "node:crypto";
import { chromium, webkit, devices } from "playwright";

const PORTA = 3120;
const PORTA_BACK = 3199;
const BASE = `http://127.0.0.1:${PORTA}`;
const CAPTURAS = process.env.LIOZ_CAPTURAS || "";
const SEG = "segredo-link-e2e-inventado";
const SEG_HUB = "segredo-hub-e2e-inventado";
const CRACHA = "cracha-hotel-e2e-falso";

// ── Datas (Lisboa) ──
const diaLisboa = (dias) => {
  const hoje = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Lisbon", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  const d = new Date(`${hoje}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
};
const AMANHA = diaLisboa(1);

// ── O backend falso ──
const recebidos = [];
let reservas = [];
let n = 0;
const chaves = new Map(); // chave → id (o backend: a mesma chave do mesmo hotel em 24 h → a reserva que já existe)
let lento = false;         // o hotelReservar demora mais do que o HOTEL_TEMPO_MS do site
const COR = { pago: { fundo: "#C6E03A", letra: "#000000" }, espera: { fundo: "#C5CAE9", letra: "#000000" }, urgente: { fundo: "#CC0000", letra: "#FFFFFF" }, balcao: { fundo: "#F08BD6", letra: "#000000" } };
const b64 = (s) => Buffer.from(s, "utf8").toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
function bilhete(r) {
  const c = b64(JSON.stringify({ v: r.id, o: "HOTEL", h: "LIOZ", c: Math.round(r.valor * 100), L: "EN", n: r.nome.split(" ")[0], nc: r.nome, t: r.tel, s: "TRANSFER_IDA",
    d: `${r.data} ${r.hora}`, k: r.k || 0, x: 24, e: Date.now() + 30 * 60000, ds: `Transfer · ${r.data} ${r.hora}` }));
  return c + "." + createHmac("sha256", SEG).update(c).digest("hex");
}
const vista = (r) => {
  const cor = r.urgente && r.pagamento === "espera" ? COR.urgente : COR[r.pagamento];
  const frase = r.pagamento === "pago" ? "✅ Pago pela Stripe em 17/12 às 14:32"
    : r.pagamento === "balcao" ? "🏨 Balcão — a faturar ao hotel"
    : r.valor === null ? "⏳ À espera do pagamento — preço por confirmar"
    : r.link ? "⏳ À espera do pagamento — link enviado em 18/12 às 10:05, vale até 19/12 às 10:05"
    : "⏳ À espera do pagamento — o link expirou em 18/12 às 09:00";
  const { tel, k, ...pub } = r; void tel; void k;
  return { ...pub, porConfirmar: r.valor === null, frase, cor };
};
function semear() {
  n = 99900003;
  reservas = [
    { id: "H-99900001", ref: "LIOZ - 99900001", nome: "Anna Inventada", data: diaLisboa(3), hora: "09:30", sentido: "partida", origem: "Hotel Lioz", destino: "Aeroporto de Lisboa", pessoas: 2, malas: 2, voo: "", valor: 40, pagamento: "pago", urgente: false, link: "", expiraEm: "", tel: "447700900001" },
    { id: "H-99900002", ref: "LIOZ - 99900002", nome: "Bruno Ficticio", data: diaLisboa(0), hora: "23:50", sentido: "chegada", origem: "Aeroporto de Lisboa", destino: "Hotel Lioz", pessoas: 3, malas: 3, voo: "BA500", valor: 45, pagamento: "espera", urgente: true, link: "", expiraEm: "", tel: "447700900002" },
    { id: "H-99900003", ref: "LIOZ - 99900003", nome: "Clara Exemplo", data: diaLisboa(2), hora: "11:00", sentido: "chegada", origem: "Aeroporto de Lisboa", destino: "Hotel Lioz", pessoas: 1, malas: 1, voo: "FR123", valor: 45, pagamento: "espera", urgente: false, link: "https://hubtransfer.pt/p/ABCDEF", expiraEm: `${diaLisboa(1)} 10:05`, tel: "447700900003" },
  ];
}

function hotel(p) {
  if (p.action === "vendaLinkCriado") {
    if (p.segredo !== SEG_HUB) return { ok: false };
    const r = reservas.find((x) => x.id === p.venda);
    if (r) { r.link = `https://hubtransfer.pt/p/${p.curto}`; r.expiraEm = `${AMANHA} 10:00`; }
    return { ok: true };
  }
  if (p.cracha !== CRACHA) return { ok: false, motivo: "cracha", message: "Sessão inválida ou expirada. Entre outra vez." };
  if (p.action === "hotelCotar") return { ok: true, valor: Number(p.pessoas) <= 4 ? 45 : null, porConfirmar: Number(p.pessoas) > 4 };
  if (p.action === "hotelReservas") return { ok: true, reservas: reservas.map(vista) };
  if (p.action === "hotelReservar") {
    if (p.chave !== undefined && !/^[A-Za-z0-9_-]{8,64}$/.test(String(p.chave))) return { ok: false, motivo: "dados", erros: [{ campo: "chave", motivo: "invalido" }] };
    if (p.chave && chaves.has(p.chave)) {
      const r = reservas.find((x) => x.id === chaves.get(p.chave));
      const v = vista(r);
      return { ok: true, repetida: true, reserva: v, bilhete: r.pagamento === "espera" && !r.link && r.valor ? bilhete(r) : "" };
    }
    const erros = [];
    if (!/^\+\d{8,15}$/.test(String(p.telefone || ""))) erros.push({ campo: "telefone", motivo: "indicativo" });
    if (p.sentido === "chegada" && !p.voo) erros.push({ campo: "voo", motivo: "em_falta" });
    if (/^teste$/i.test(String(p.nome || "").trim())) erros.push({ campo: "nome", motivo: "invalido" });
    if (erros.length) return { ok: false, motivo: "dados", message: "Faltam dados ou há dados errados.", erros };
    const id = "H-" + String(++n).padStart(4, "0");
    const valor = Number(p.pessoas) <= 4 ? 45 : null;
    const r = { id, ref: `LIOZ - ${n}`, nome: p.nome, data: p.data, hora: p.hora, sentido: p.sentido, origem: p.origem, destino: p.destino, pessoas: p.pessoas, malas: p.malas,
      voo: p.voo || "", valor, pagamento: p.pagamento === "balcao" ? "balcao" : "espera", urgente: false, link: "", expiraEm: "", tel: String(p.telefone).slice(1) };
    reservas.push(r);
    if (p.chave) chaves.set(p.chave, id);
    // a viagem entra na HUB-Central depois (fila): a resposta rápida traz a «LIOZ - n» vazia
    return { ok: true, reserva: { ...vista(r), ref: "", centralId: "" }, bilhete: r.pagamento === "espera" && valor ? bilhete(r) : "" };
  }
  if (p.action === "hotelBalcao") {
    const r = reservas.find((x) => x.id === p.id);
    if (!r) return { ok: false, motivo: "nao_encontrada" };
    if (r.pagamento === "pago") return { ok: false, motivo: "ja_pago", message: "Esta reserva já está paga pela Stripe.", reserva: vista(r) };
    r.pagamento = "balcao"; r.link = ""; r.expiraEm = "";
    return { ok: true, reserva: vista(r) };
  }
  if (p.action === "hotelNovoLink") {
    const r = reservas.find((x) => x.id === p.id);
    if (!r) return { ok: false, motivo: "nao_encontrada" };
    if (r.link) return { ok: false, motivo: "ainda_valido", reserva: vista(r) };
    r.k = (r.k || 0) + 1;
    return { ok: true, bilhete: bilhete(r), reserva: vista(r) };
  }
  return { ok: false, motivo: "acao_desconhecida" };
}

let backend, site;
async function esperar(url, ms = 60_000) {
  const fim = Date.now() + ms;
  while (Date.now() < fim) {
    try { if ((await fetch(url)).status < 500) return; } catch { /* a arrancar */ }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error("o site não arrancou");
}

before(async () => {
  backend = createServer((req, res) => {
    let b = "";
    req.on("data", (c) => (b += c));
    req.on("end", () => {
      let p = {};
      try { p = JSON.parse(b); } catch { p = { invalido: b }; }
      recebidos.push(p);
      const resposta = JSON.stringify(hotel(p));
      const enviar = () => { res.writeHead(200, { "Content-Type": "application/json" }); res.end(resposta); };
      if (lento && p.action === "hotelReservar") setTimeout(enviar, 4000); else enviar();
    });
  });
  await new Promise((r) => backend.listen(PORTA_BACK, "127.0.0.1", r));
  site = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(PORTA), "-H", "127.0.0.1"], {
    env: {
      ...process.env,
      GAS_WEBAPP_URL: `http://127.0.0.1:${PORTA_BACK}/exec`,
      CRM_LINK_SEGREDO: SEG,
      STRIPE_SECRET_KEY: "rk_test_falsa_e2e",
      HIBRIDO_PAGAR_SEGREDO: SEG_HUB,
      HOTEL_TEMPO_MS: "2500",
      STRIPE_FALSA: "1",
      NODE_OPTIONS: `${process.env.NODE_OPTIONS || ""} --import ./tests/apoio/stripe-falsa.mjs`.trim(),
    },
    stdio: "ignore",
  });
  await esperar(`${BASE}/login`);
});

after(async () => {
  site?.kill();
  await new Promise((r) => backend?.close(r));
});

const ECRAS = [
  { nome: "iphone", motor: webkit, ctx: { ...devices["iPhone 13"] }, toque: true },
  { nome: "computador", motor: chromium, ctx: { viewport: { width: 1280, height: 860 } }, toque: false },
];
const RGB = { pago: "rgb(198, 224, 58)", espera: "rgb(197, 202, 233)", urgente: "rgb(204, 0, 0)", balcao: "rgb(240, 139, 214)" };
const fundo = (loc) => loc.evaluate((e) => getComputedStyle(e).backgroundColor);
const letra = (loc) => loc.evaluate((e) => getComputedStyle(e).color);
const ate = async (cond, ms = 10_000) => {
  const fim = Date.now() + ms;
  while (Date.now() < fim) { if (await cond()) return true; await new Promise((r) => setTimeout(r, 150)); }
  return false;
};

for (const ecra of ECRAS) {
  test(`Portal do Lioz · ${ecra.nome}`, async (t) => {
    semear();
    recebidos.length = 0;
    chaves.clear();
    lento = false;
    const browser = await ecra.motor.launch();
    const ctx = await browser.newContext(ecra.ctx);
    const google = []; // tudo o que o browser pediu à HUB-Central verdadeira (respondido aqui, nunca sai)
    await ctx.route("https://script.google.com/**", (route) => {
      const u = new URL(route.request().url());
      google.push(u.searchParams.get("action") || route.request().method());
      const a = u.searchParams.get("action");
      const corpo = a === "validateLogin"
        ? { success: true, role: "hotel", name: "Hotel Lioz", code: "LIOZ", hotelName: "Hotel Lioz", portalCentral: true, hotelCode: "LIOZ", cracha: CRACHA }
        : a === "viagens" ? { viagens: [] } : a === "lastChange" ? { lastChange: "x" } : {};
      return route.fulfill({ status: 200, contentType: "application/json", headers: { "Access-Control-Allow-Origin": "*" }, body: JSON.stringify(corpo) });
    });
    await ctx.route(/maps\.googleapis\.com|maps\.gstatic\.com/, (r) => r.abort());
    const page = await ctx.newPage();
    page.on("dialog", (d) => d.accept());
    const foto = async (nome) => CAPTURAS && page.screenshot({ path: `${CAPTURAS}/${ecra.nome}-${nome}.png`, fullPage: true });
    try {
      await t.test("o login com portalCentral abre o portal novo (sem «Portal em configuração», sem getHotelUrl nem lista antiga)", async () => {
        await page.goto(`${BASE}/login`);
        await page.waitForLoadState("networkidle"); // o WebKit escrevia antes de o React estar pronto (o campo ficava vazio)
        await page.getByPlaceholder("Nome do hotel ou email").fill("Hotel Lioz");
        await page.getByPlaceholder("Senha de acesso").fill("senha-inventada");
        await page.getByPlaceholder("Senha de acesso").press("Enter");
        await page.getByTestId("portal-lioz").waitFor();
        const s = await page.evaluate(() => JSON.parse(localStorage.getItem("hub_session")));
        assert.equal(s.portalCentral, true);
        assert.equal(s.hotelCode, "LIOZ");
        assert.equal(await page.getByText("Portal em configuração").count(), 0);
        for (const a of ["getHotelUrl", "getAllData", "addTransfer"]) assert.ok(!google.includes(a), `o browser não pede ${a}`);
        assert.equal(await page.evaluate(() => localStorage.getItem("partnershipTransferData_v2")), null);
        await foto("1-formulario");
      });

      await t.test("o ecrã é o do portal antigo: separadores, campos pela mesma ordem, «Registar Transfer» + «Limpar»", async () => {
        for (const s of ["Novo Transfer", "Viagens", "LIVE"]) await page.getByRole("button", { name: new RegExp(`^${s}`) }).first().waitFor();
        assert.equal(await page.getByRole("button", { name: /^Reservas/ }).count(), 0);
        const form = page.getByTestId("lioz-form");
        const rotulos = await form.locator("label, span.uppercase").allTextContents();
        const ordem = ["Nome do Cliente", "Referência", "Tipo de Serviço", "Bagagens", "Pessoas", "Data", "Hora Pick-up", "Contacto", "Número do Voo", "Origem", "Destino", "Valor €", "Pagamento", "Observações"];
        const pos = ordem.map((o) => rotulos.findIndex((x) => x.includes(o)));
        assert.ok(pos.every((p) => p >= 0), `todos os campos: ${JSON.stringify(rotulos)}`);
        assert.deepEqual([...pos].sort((a, b) => a - b), pos, "a mesma ordem do portal antigo");
        for (const b of ["Transfer", "14:00", "Bagagem Extra", "VIP", "Registar Transfer", "Limpar"]) await form.getByRole("button", { name: b, exact: true }).waitFor();
        assert.equal(await form.getByRole("button", { name: "Tour Regular" }).isDisabled(), true);
      });

      await t.test("o pagamento: «Pagar com cartão (link)» / «Paga no balcão», sem «Pago para» nem «Motorista»; o valor é da tabela, só para ler", async () => {
        const form = page.getByTestId("lioz-form");
        await form.getByRole("radio", { name: /Pagar com cartão \(link\)/ }).waitFor();
        await form.getByRole("radio", { name: /Paga no balcão/ }).waitFor();
        assert.equal(await page.getByText(/Pago para/i).count(), 0);
        assert.equal(await page.getByText(/Motorista/).count(), 0);
        assert.equal(await form.locator('input[type="number"]').count(), 0);
        await form.getByRole("button", { name: "Amanhã" }).click();
        await page.getByTestId("lioz-origem-rapida").getByRole("button", { name: "Aeroporto" }).click();
        await page.getByTestId("lioz-destino-rapida").getByRole("button", { name: "Hotel" }).click();
        await page.getByTestId("lioz-preco").filter({ hasText: "45,00" }).waitFor();
      });

      await t.test("erros: faltas no aparelho, depois os do backend por baixo de cada campo", async () => {
        await page.getByRole("button", { name: "Registar Transfer" }).click();
        await page.getByText("Falta o nome.").waitFor();
        await page.getByText("Falta como se paga.").waitFor();
        await page.getByText("Falta a hora.").waitFor();
        await page.getByText("Falta o voo (obrigatório nas chegadas).").waitFor();
        await page.locator("#lioz-tel").fill("7700900123");
        await page.getByRole("button", { name: "Registar Transfer" }).click();
        await page.getByText("O telefone tem de começar por + ou 00 (com o indicativo do país).").waitFor();
        // o backend recusa o nome (a regra do nome verdadeiro): o erro aparece por baixo do nome
        await page.locator("#lioz-nome").fill("Teste");
        await page.locator("#lioz-ref").fill("BK-123");
        await page.locator("#lioz-tel").fill("+44 7700 900123");
        await page.locator("#lioz-voo").fill("tp 1234");
        await page.getByRole("button", { name: "14:00", exact: true }).click();
        await page.locator("#lioz-hora").fill("14:20");
        await page.getByRole("radio", { name: /Pagar com cartão/ }).click();
        await page.getByRole("button", { name: "Registar Transfer" }).click();
        await page.getByText("Escreva o nome verdadeiro do hóspede (nome e apelido).").waitFor();
      });

      await t.test("reserva com link: QR no ecrã com o /p/…, e o backend avisado (vendaLinkCriado H-…)", async () => {
        await page.locator("#lioz-nome").fill("Daniel Inventado");
        await page.getByRole("button", { name: "Registar Transfer" }).click();
        await page.getByTestId("lioz-feito").waitFor();
        const r = recebidos.find((x) => x.action === "hotelReservar" && x.nome === "Daniel Inventado");
        assert.equal(r.cracha, CRACHA);
        assert.equal(r.telefone, "+447700900123");
        assert.equal(r.voo, "TP1234");
        assert.equal(r.pagamento, "link");
        assert.equal(r.sentido, "chegada");
        assert.equal(r.hora, "14:20");
        assert.equal(r.data, AMANHA);
        assert.equal(r.observacoes, "Ref.: BK-123");
        const tentativas = recebidos.filter((x) => x.action === "hotelReservar");
        assert.match(r.chave, /^[A-Za-z0-9_-]{8,64}$/);
        assert.ok(tentativas.every((x) => x.chave === r.chave), "a mesma chave em todas as tentativas do mesmo formulário");
        assert.equal((await page.getByTestId("lioz-feito-ref").textContent()).trim(), "H-99900004 · a registar…");
        assert.equal(await page.getByTestId("lioz-repetida").count(), 0);
        assert.equal(r.origem, "Aeroporto de Lisboa, 1700-008 Lisboa, Portugal");
        assert.equal(r.destino, "LIOZ Lisboa, Campo das Cebolas 24, 1200-225 Lisboa, Portugal");
        for (const k of ["valor", "valorTotal", "pagoPara", "pagoParaQuem", "referencia"]) assert.equal(k in r, false);
        await page.getByTestId("lioz-qr-img").waitFor();
        const url = (await page.getByTestId("lioz-qr-url").textContent()).trim();
        assert.match(url, /^https:\/\/hubtransfer\.pt\/p\/[A-HJ-NP-Z2-9]{6}$/);
        assert.ok(await ate(() => recebidos.some((x) => x.action === "vendaLinkCriado" && x.venda === "H-99900004")), "vendaLinkCriado com a venda H-99900004");
        await foto("2-qr");
        await page.getByTestId("lioz-novo").click();
      });

      await t.test("reserva paga no balcão (hotel → aeroporto = partida): sem link", async () => {
        await page.getByRole("button", { name: "Amanhã" }).click();
        await page.getByTestId("lioz-origem-rapida").getByRole("button", { name: "Hotel" }).click();
        await page.getByTestId("lioz-destino-rapida").getByRole("button", { name: "Aeroporto" }).click();
        await page.locator("#lioz-nome").fill("Eva Ficticia");
        await page.locator("#lioz-tel").fill("+351 912 345 678");
        await page.locator("#lioz-hora").fill("08:00");
        await page.getByRole("button", { name: "2 pessoas" }).click();
        await page.getByRole("radio", { name: /Paga no balcão/ }).click();
        await page.getByRole("button", { name: "Registar Transfer" }).click();
        await page.getByText("🏨 Paga no balcão — a HUB fatura o hotel no fim do mês.").waitFor();
        assert.equal(await page.getByTestId("lioz-qr").count(), 0);
        const r = recebidos.find((x) => x.action === "hotelReservar" && x.nome === "Eva Ficticia");
        assert.equal(r.sentido, "partida");
        assert.equal(r.pessoas, 2);
        assert.equal(r.destino, "Aeroporto de Lisboa, 1700-008 Lisboa, Portugal");
        assert.equal(r.origem, "LIOZ Lisboa, Campo das Cebolas 24, 1200-225 Lisboa, Portugal");
        assert.equal(r.pagamento, "balcao");
        assert.equal("voo" in r, false);
        const daniel = recebidos.find((x) => x.action === "hotelReservar" && x.nome === "Daniel Inventado");
        assert.notEqual(r.chave, daniel.chave, "chave nova depois de limpar o formulário");
      });

      await t.test("o sistema demora: «A reserva pode já estar registada…»; carregar outra vez com a mesma chave → «Esta reserva já estava feita.», sem outra", async () => {
        await page.getByTestId("lioz-novo").click();
        await page.getByRole("button", { name: "Amanhã" }).click();
        await page.getByTestId("lioz-origem-rapida").getByRole("button", { name: "Hotel" }).click();
        await page.getByTestId("lioz-destino-rapida").getByRole("button", { name: "Aeroporto" }).click();
        await page.locator("#lioz-nome").fill("Filipa Inventada");
        await page.locator("#lioz-tel").fill("+351 913 000 111");
        await page.locator("#lioz-hora").fill("09:00");
        await page.getByRole("radio", { name: /Paga no balcão/ }).click();
        lento = true;
        await page.getByRole("button", { name: "Registar Transfer" }).click();
        await page.getByText("A reserva pode já estar registada. Veja as Viagens antes de tentar outra vez.").waitFor();
        lento = false;
        await new Promise((r) => setTimeout(r, 1800)); // o backend acaba de gravar (a resposta chegou tarde demais)
        const antes = reservas.length;
        await page.getByRole("button", { name: "Registar Transfer" }).click();
        await page.getByTestId("lioz-repetida").filter({ hasText: "Esta reserva já estava feita." }).waitFor();
        assert.equal(reservas.length, antes, "não criou outra");
        const t2 = recebidos.filter((x) => x.action === "hotelReservar" && x.nome === "Filipa Inventada");
        assert.equal(t2.length, 2);
        assert.equal(t2[0].chave, t2[1].chave);
        assert.equal(reservas.filter((x) => x.nome === "Filipa Inventada").length, 1);
        await page.getByTestId("lioz-novo").click();
      });

      await t.test("a lista: só as do hotel, com as cores combinadas", async () => {
        await page.getByRole("button", { name: /^Viagens/ }).click();
        await page.getByRole("button", { name: "Sincronizar" }).click();
        await page.locator('[data-testid="lioz-reserva"][data-id="H-99900006"]').waitFor();
        assert.equal(await page.getByTestId("lioz-reserva").count(), 6);
        // a «LIOZ - n» vazia logo a seguir à reserva aparece no hotelReservas seguinte
        await page.locator('[data-testid="lioz-reserva"][data-id="H-99900004"] td').nth(1).filter({ hasText: "LIOZ - 99900004" }).waitFor();
        const nome = (id) => page.locator(`[data-testid="lioz-reserva"][data-id="${id}"]`).getByTestId("lioz-nome");
        assert.equal(await fundo(nome("H-99900001")), RGB.pago);
        assert.equal(await fundo(nome("H-99900002")), RGB.urgente);
        assert.equal(await letra(nome("H-99900002")), "rgb(255, 255, 255)");
        assert.equal(await fundo(nome("H-99900003")), RGB.espera);
        assert.equal(await fundo(nome("H-99900005")), RGB.balcao);
        assert.equal(await letra(nome("H-99900001")), "rgb(0, 0, 0)");
        await foto("3-lista");
      });

      await t.test(`a frase do estado ${ecra.toque ? "ao tocar" : "ao passar o rato"} sobre o nome`, async () => {
        const item = page.locator('[data-testid="lioz-reserva"][data-id="H-99900001"]');
        if (ecra.toque) await item.getByTestId("lioz-nome").tap();
        else await item.getByTestId("lioz-nome").hover();
        const frase = item.getByTestId("lioz-frase");
        await frase.waitFor();
        assert.equal((await frase.textContent()).trim(), "✅ Pago pela Stripe em 17/12 às 14:32");
        assert.equal(await fundo(frase), RGB.pago);
        await foto("4-frase");
        if (ecra.toque) {
          await page.getByText("Receita:").tap();
          await frase.waitFor({ state: "detached" });
        } else {
          await page.mouse.move(5, 5);
          await frase.waitFor({ state: "detached" });
        }
      });

      await t.test("«Pagou no balcão» passa a reserva à espera para o balcão (rosa)", async () => {
        const item = page.locator('[data-testid="lioz-reserva"][data-id="H-99900003"]');
        await item.getByRole("button", { name: "Mostrar QR" }).waitFor();
        await item.getByRole("button", { name: "Pagou no balcão" }).click();
        await page.locator('[data-testid="lioz-reserva"][data-id="H-99900003"][data-estado="balcao"]').waitFor();
        assert.equal(await fundo(item.getByTestId("lioz-nome")), RGB.balcao);
        assert.equal(await item.getByRole("button", { name: "Pagou no balcão" }).count(), 0);
        assert.equal(await item.getByRole("button", { name: "Mostrar QR" }).count(), 0);
        assert.equal(recebidos.filter((x) => x.action === "hotelBalcao").at(-1).id, "H-99900003");
      });

      await t.test("«Enviar outro link» (link expirado): novo /p/… no QR", async () => {
        const item = page.locator('[data-testid="lioz-reserva"][data-id="H-99900002"]');
        assert.equal(await item.getByRole("button", { name: "Pagou no balcão" }).count(), 1);
        await item.getByRole("button", { name: "Enviar outro link" }).click();
        await page.getByTestId("lioz-qr-img").waitFor();
        assert.match((await page.getByTestId("lioz-qr-url").textContent()).trim(), /^https:\/\/hubtransfer\.pt\/p\/[A-HJ-NP-Z2-9]{6}$/);
        assert.ok(await ate(() => recebidos.some((x) => x.action === "vendaLinkCriado" && x.venda === "H-99900002")));
        await foto("5-novo-link");
        await page.getByRole("button", { name: "Fechar" }).click();
        await item.getByRole("button", { name: "Mostrar QR" }).waitFor();
        assert.equal(await item.getByRole("button", { name: "Enviar outro link" }).count(), 0);
      });

      await t.test("nada foi ao HUB-Central pelo caminho antigo", () => {
        for (const a of ["getHotelUrl", "getAllData", "addTransfer", "POST"]) assert.ok(!google.includes(a), `sem ${a}`);
        for (const r of recebidos) assert.ok(/^hotel|^vendaLink/.test(String(r.action)), `só acções hotel… (${r.action})`);
      });
    } finally {
      await browser.close();
    }
  });
}
