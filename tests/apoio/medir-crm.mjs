// Mede, no ecrã, cada etapa do CRM da assistente com um backend FALSO que demora o que o verdadeiro demora
// (22/12: um pedido qualquer ao HUB-Central leva 5 a 10 s; aqui, 7 s) e uma Stripe FALSA (0,4 s por pedido).
// Nada chama o HUB-Central nem a Stripe verdadeiros. Dados todos inventados; a viagem do orçamento é para daqui a 10 dias.
// Antes: npm run build. Correr: node tests/apoio/medir-crm.mjs   (BACK_MS=7000 STRIPE_MS=400 PORTA=3130 por omissão)
import "./rede-fechada-browser.mjs";
import { createHmac } from "node:crypto";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { chromium } from "playwright";

const PORTA = Number(process.env.PORTA) || 3130, PB = PORTA + 100, MS = Number(process.env.BACK_MS) || 7000, BASE = `http://127.0.0.1:${PORTA}`;
const SEG = "segredo-inventado-medicao";
const dorme = (ms) => new Promise((r) => setTimeout(r, ms));
const HOJE = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Lisbon" }).format(new Date());
const daqui = (n) => { const d = new Date(`${HOJE}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const cliente = (i) => ({ ref: `C-010${i}`, nome: `Cliente ${"ABCD"[i - 1]} Inventado`, lingua: "PT", telefone: `35191000010${i}`, viagens: 1, ultimaViagem: `${daqui(-1)} 09:00`, canal: "DIRECTO", tipoViagem: "CHEGADA", viagemEm: `${daqui(-1)} 09:00`,
  chegada: { em: `${daqui(-1)} 09:00`, destino: "Hotel Inventado, Lisboa", pessoas: 2 }, etiqueta: "QUENTE", nota: null, notaEm: "", motivo: "", produtos: [], ultimasOfertas: [], ultimaChamada: "", resultadoChamada: "", ligarEm: "", aSeguir: { ofertas: [], presente: { pct: 10 } } });
const CL = [1, 2, 3, 4].map(cliente), feitos = new Set();
const bilhete = (v) => {
  const c = Buffer.from(JSON.stringify({ v, c: 2200, L: "PT", n: "Cliente", nc: "Cliente Inventado", t: "351910000101", s: "TRANSFER", d: `${daqui(10)} 10:30`, k: 0, x: 24, e: Date.now() + 1.8e6 })).toString("base64url");
  return `${c}.${createHmac("sha256", SEG).update(c, "utf8").digest("hex")}`;
};
const venda = (estado) => ({ id: "V-0001", estado, servico: "TRANSFER", resumo: "Transfer inventado", sugerido: 22, valor: 22, desconto: 0, aprovadoPor: "", carrinho: "", pagamento: "", enviado: false, reenvios: 2 });
const responder = (p) => ({
  crmEntrar: () => ({ ok: true, cracha: "cracha-falso", nome: "Teste", expiraEm: new Date(Date.now() + 3.6e6).toISOString() }),
  crmFila: () => { const l = CL.filter((c) => !feitos.has(c.ref)); return { ok: true, hoje: HOJE, dia: HOJE, modo: "fila", total: l.length, mostrados: l.length, foraDaFila: {}, clientes: l, seguinte: null, feitas: [] }; },
  crmCliente: () => ({ ok: true, cliente: CL.find((c) => c.ref === p.ref), ficha: {}, naFila: true, eventos: [{ quando: `${daqui(-1)} 09:00`, viagem: "", tipo: "NO_LOCAL", produto: "", resultado: "", quem: "sistema", resumo: "" }] }),
  crmRegistar: () => (feitos.add(p.ref), { ok: true, etiqueta: "QUENTE", link: null, avisos: [] }),
  crmVendaServicos: () => ({ ok: true, servicos: [{ codigo: "TRANSFER", nome: "Transfer", viagens: 1, transfer: true }], descontoMax: 15, admin: false, ensaio: false, falta: [], modos: { VIAGEM: "age" }, envio: "age" }),
  crmVendaCotar: () => ({ ok: true, sugerido: 22, regra: "tabela", viatura: "MPV", descontoMax: 15, admin: false, valor: 22, desconto: 0, precisaAprovacao: false, motivoAprovacao: "", erros: [], avisos: [] }),
  crmVendaCriar: () => ({ ok: true, bilhete: bilhete("V-0001"), venda: venda("aprovada"), precisaAprovacao: false }),
  crmVendaEstado: () => ({ ok: true, bilhete: bilhete("V-0001"), venda: venda("link"), pago: false }),
}[p.action]?.() || { ok: true });

const back = createServer((req, res) => { let b = ""; req.on("data", (c) => (b += c)); req.on("end", async () => { let p = {}; try { p = JSON.parse(b); } catch { /* GET */ } await dorme(MS); res.writeHead(200, { "Content-Type": "application/json" }); res.end(JSON.stringify(responder(p))); }); });
await new Promise((r) => back.listen(PB, "127.0.0.1", r));
const site = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(PORTA), "-H", "127.0.0.1"], { stdio: "ignore", env: { ...process.env, GAS_WEBAPP_URL: `http://127.0.0.1:${PB}/exec`, CRM_LINK_SEGREDO: SEG, STRIPE_SECRET_KEY: "rk_test_falsa", HIBRIDO_PAGAR_SEGREDO: "x", STRIPE_FALSA: "1", STRIPE_FALSA_MS: process.env.STRIPE_MS || "400", NODE_OPTIONS: "--import ./tests/apoio/stripe-falsa.mjs" } });
let browser;
const T = {};
try {
  for (let i = 0; i < 100; i++) { try { if ((await fetch(`${BASE}/assistente`)).ok) break; } catch { /* a arrancar */ } await dorme(300); }
  browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  await page.route(/script\.google|googleapis|reserva\/equipa/, (r) => r.abort());
  page.setDefaultTimeout(45_000);
  const id = (x) => page.getByTestId(x);
  const mede = async (nome, f) => { const t = Date.now(); await f(); T[nome] = (Date.now() - t) / 1000; };
  await page.goto(`${BASE}/assistente`);
  await id("codigo").fill("ABCD-EFGH-JKLM");
  await id("entrar").click();
  await id("saudacao").waitFor();
  await mede("abrir a fila (1.ª vez, depois do código)", () => id("proxima").waitFor());
  await dorme(8000); // a assistente lê o cartão
  await mede("abrir um cliente (o que já aconteceu)", async () => { await id("historico").locator("summary").click(); await id("eventos").waitFor(); });
  await mede("abrir o orçamento", async () => { await id("proxima").getByTestId("fazer-orcamento").click(); await id("rapido").waitFor(); });
  await id("rapido-dia").fill(daqui(10));
  await id("rapido-hora").selectOption("10:30");
  await page.waitForFunction(() => /22,00/.test(document.querySelector('[data-testid="rapido-valor"]')?.textContent || ""));
  const botao = page.getByTestId("rapido-gerar").or(page.getByTestId("rapido-confirmar")).first();
  await mede("gerar o link (link verdadeiro no ecrã)", async () => { await botao.click(); await id("venda-link").waitFor(); });
  await id("venda-fechar").click();
  const ref = await id("proxima").getAttribute("data-ref");
  await id("resultado-NAO_ATENDEU").click();
  await mede("guardar o resultado (cliente seguinte pronto)", async () => { await id("gravar").click(); await page.waitForFunction((r) => { const c = document.querySelector('[data-testid="proxima"]'); return c && c.getAttribute("data-ref") !== r && !document.querySelector(".fixed.inset-0"); }, ref); });
  await dorme(Number(process.env.PAUSA) || 0);
  await mede("voltar a abrir a página (fila)", async () => { await page.reload({ waitUntil: "commit" }); await id("proxima").waitFor(); });
} finally {
  for (const [k, v] of Object.entries(T)) console.log(`${v.toFixed(2).padStart(6)} s  ${k}`);
  await browser?.close(); site.kill(); back.close(); back.closeAllConnections();
}
