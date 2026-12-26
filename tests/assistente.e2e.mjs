// Testes de ponta a ponta do CRM da assistente (/assistente): E20 + E21 («a próxima chamada») + 05/12 (tema escuro do /login,
// o dia escolhido no topo e a lista com temperatura, estrelas, motivo, chegada/partida, data, cliente novo e Ligar).
// Antes: npm run build. Correr: node --test tests/assistente.e2e.mjs
// Arranca o «next start» na porta 3108 com um backend FALSO local (porta 3198) que imita as acções
// crm* do CRM_ASSISTENTE.js: nada chama o HUB-Central verdadeiro. Dados todos inventados.
// Capturas (opcional): ASSISTENTE_CAPTURAS=pasta
import "./apoio/rede-fechada-browser.mjs";
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { chromium, webkit, devices } from "playwright";

const D = Number(process.env.PORTA_MAIS) || 0; // para correr partes ao mesmo tempo
const PORTA = 3108 + D;
const PORTA_BACK = 3198 + D;
const BASE = `http://127.0.0.1:${PORTA}`;
const CAPTURAS = process.env.ASSISTENTE_CAPTURAS || "";
const CODIGO = "ABCD-EFGH-JKLM";
const CRACHA = "cracha-falso-e2e";

// ── O backend falso ──────────────────────────────────────────────────────────────────────

let modo = "ligado"; // ligado | ensaio
let backendSemDia = false; // imita o Apps Script antigo, que ignora o «dia»
let comResumo = false; // 05/12: o crmFila novo manda o «resumo» (a meta de 30)
const HOJE = "2026-11-27";
let falhas = 0;
const recebidos = [];
const ligadosHoje = new Set(); // como o verdadeiro: quem já foi ligado hoje sai da fila
const feitasBack = new Map(); // 06/12 (2): as «Feitas» de hoje (ref → {quando, resultado}), como o crmFila verdadeiro as manda
const notasVoz = []; // 06/12: as notas por voz gravadas (fora do ensaio) — voltam no «O que já aconteceu»
const TRANSCRITO = "Quer mesa no sábado para dois, perto do hotel.";
// 07/12: a venda na chamada (CRM_VENDA.js) — o estado das vendas falsas; o teste aprova e paga quando quer
const vendas = new Map();
const vendaCtl = { aprovar: false, pagar: false, n: 0, bilhete: false, passe: false };
// 16/12: a avaliação no Google pelo cartão (pedido _pedidos/2026-12-16-avaliacao-google.md) — o estado por ref e o histórico
const googleBack = new Map();
const googleEventos = [];
const googleCont = { pedidas: 0, feitas: 0 };
const comGoogle = (c) => (c && googleBack.has(c.ref) ? { ...c, google: googleBack.get(c.ref) } : c);
const SERVICOS = [
  { codigo: "TRANSFER", nome: "Transfer (aeroporto ou entre moradas)", viagens: 1, transfer: true },
  { codigo: "TOUR", nome: "Passeio a Sintra", viagens: 1, transfer: false },
];

const presente = { pct: 10 };
const ofertas = [
  { codigo: "MESA", nome: "Mesa num restaurante", tipo: "MESA", momento: "jantar" },
  { codigo: "TOUR_SINTRA", nome: "Tour a Sintra", tipo: "TOUR", momento: "dia livre" },
];
const CLIENTES = [
  { ref: "C-0101", nome: "Marta Ribeiro Lopes", nomeFrase: "Marta", lingua: "PT", telefone: "351910000101", viagens: 3, ultimaViagem: "2026-11-25 09:40", canal: "DIRECTO", tipoViagem: "CHEGADA", viagemEm: "2026-11-25 09:40", chegada: { em: "2026-11-25 09:40", destino: "Hotel Avenida Palace, Rua 1.º de Dezembro 123, Lisboa", pessoas: 2 }, novo: false, etiqueta: "QUENTE", nota: 5, notaEm: "2026-11-25 12:00", motivo: "", produtos: ["TRANSFER"], ultimasOfertas: [], ultimaChamada: "", resultadoChamada: "", ligarEm: "", aSeguir: { ofertas, presente: null } },
  { ref: "C-0102", nome: "James Whitaker", lingua: "EN", telefone: "447700900102", viagens: 1, ultimaViagem: "2026-11-24 18:10", canal: "OPERADORA", tipoViagem: "PARTIDA", viagemEm: "2026-11-24 18:10", novo: true, etiqueta: "RECUPERAR", nota: 3, notaEm: "2026-11-24 21:00", motivo: "o atraso na recolha", produtos: [], ultimasOfertas: [{ produto: "MESA", em: "2026-11-24 19:00", resultado: "sem resposta" }], ultimaChamada: "", resultadoChamada: "", ligarEm: "", aSeguir: { ofertas, presente } },
  // 06/12: uma palavra só na ficha (pode ser o apelido) → o backend manda nomeFrase vazio: a frase-chave sai sem nome
  { ref: "C-0103", nome: "Lucía", nomeFrase: "", lingua: "ES", telefone: "34600000103", viagens: 2, ultimaViagem: "2026-11-23 07:15", canal: "DIRECTO", etiqueta: "AVALIAR_CHAMADA", nota: null, notaEm: "", motivo: "", produtos: [], ultimasOfertas: [], ultimaChamada: "", resultadoChamada: "", ligarEm: "", aSeguir: { ofertas, presente } },
  { ref: "C-0104", nome: "", lingua: "FR", telefone: "33600000104", viagens: 1, ultimaViagem: "2026-11-20", voltaEm: "2026-11-30 07:15", canal: "DIRECTO", etiqueta: "MORNO", nota: null, notaEm: "", motivo: "", produtos: [], ultimasOfertas: [], ultimaChamada: "", resultadoChamada: "", ligarEm: "", aSeguir: { ofertas, presente: null } },
];
// as viagens concluídas ontem (26/11): o que o crmFila devolve com dia=2026-11-26
const CLIENTES_ONTEM = [
  { ref: "C-0201", nome: "Sophie Martin", lingua: "FR", telefone: "33600000201", viagens: 1, ultimaViagem: "2026-11-26", tipoViagem: "CHEGADA", viagemEm: "2026-11-26 08:20", novo: true, canal: "DIRECTO", etiqueta: "AVALIAR_CHAMADA", nota: null, notaEm: "", motivo: "", produtos: [], ultimasOfertas: [], ultimaChamada: "", resultadoChamada: "", ligarEm: "", aSeguir: { ofertas, presente } },
  { ref: "C-0202", nome: "Hans Becker", lingua: "EN", telefone: "4915100000202", viagens: 2, ultimaViagem: "2026-11-26", tipoViagem: "PARTIDA", viagemEm: "2026-11-26 15:05", novo: false, canal: "OPERADORA", etiqueta: "RECUPERAR", nota: 2, notaEm: "2026-11-26 20:00", motivo: "o motorista não ajudou com as malas", produtos: [], ultimasOfertas: [], ultimaChamada: "2026-11-27 10:15", resultadoChamada: "NAO_ATENDEU", ligarEm: "", aSeguir: { ofertas, presente } },
];
// 05/12: 25/11 com 60 viagens concluídas — o backend manda-as em páginas de 50 («desde» / «seguinte»)
const CLIENTES_25 = Array.from({ length: 60 }, (_, i) => ({ ...CLIENTES_ONTEM[0], ref: `C-1${String(i).padStart(3, "0")}`, nome: `Cliente ${i + 1}`, telefone: `3360000${String(1000 + i)}`, viagemEm: "2026-11-25 10:00", ultimaViagem: "2026-11-25" }));
const pagina = (lista, p) => {
  const desde = Math.max(0, Number(p.desde) || 0), tam = Number(p.max) > 0 ? Math.min(200, Number(p.max)) : 50, fim = Math.min(lista.length, desde + tam);
  return { total: lista.length, mostrados: fim - desde, desde, seguinte: fim < lista.length ? fim : null, clientes: lista.slice(desde, fim) };
};
const RESULTADOS = ["NAO_ATENDEU", "LIGAR_DEPOIS", "INTERESSADO", "COMPROU", "NAO_QUER", "NUMERO_ERRADO"];

function crm(p) {
  if (p.action === "crmEntrar") {
    if (falhas >= 5) return { ok: false, motivo: "tentativas", message: "Demasiadas tentativas. Tente daqui a 10 minutos." };
    if (String(p.codigo || "").trim().toUpperCase() !== CODIGO) {
      falhas++;
      return { ok: false, motivo: "codigo", message: "Código incorrecto.", tentativasRestantes: Math.max(0, 5 - falhas) };
    }
    falhas = 0;
    return { ok: true, cracha: CRACHA, nome: "Rita Assistente", papel: "assistente", expiraEm: new Date(Date.now() + 12 * 3600e3).toISOString(), ...(vendaCtl.passe ? { passeIA: "passe-falso-e2e" } : {}) };
  }
  if (!p.cracha) return { ok: false, motivo: "sem_cracha", message: "Sem acesso." };
  if (p.cracha !== CRACHA) return { ok: false, motivo: "cracha", message: "Sem acesso." };
  const achar = () => comGoogle([...CLIENTES, ...CLIENTES_ONTEM].find((c) => c.ref === p.ref));
  if (p.action === "crmFila") {
    if (p.dia && p.dia !== HOJE && !backendSemDia) {
      if (p.dia > HOJE) return { ok: false, motivo: "dia_futuro" };
      const doDia = p.dia === "2026-11-26" ? CLIENTES_ONTEM : p.dia === "2026-11-25" ? CLIENTES_25 : [];
      return { ok: true, hoje: HOJE, dia: p.dia, modo: "dia", ...pagina(doDia, p), foraDaFila: {}, quem: "Rita Assistente" };
    }
    const clientes = CLIENTES.filter((c) => !ligadosHoje.has(c.ref)).map(comGoogle);
    const feitas = Number(p.desde) > 0 ? undefined : [...feitasBack.entries()]
      .map(([ref, f]) => ({ ...[...CLIENTES, ...CLIENTES_ONTEM].find((c) => c.ref === ref), ultimaChamada: f.quando, resultadoChamada: f.resultado, chamadaPor: "Rita" }))
      .sort((a, b) => b.ultimaChamada.localeCompare(a.ultimaChamada));
    return {
      ok: true,
      hoje: HOJE,
      ...(feitas ? { feitas } : {}),
      porEntrar: 2,
      ...(backendSemDia ? {} : { dia: HOJE, modo: "fila" }),
      total: clientes.length,
      mostrados: clientes.length,
      foraDaFila: { STOP: 1, NAO_QUER: 1, JA_CHAMADO_HOJE: ligadosHoje.size, ...(comResumo ? { sem_viagem_60_dias: 7 } : {}) },
      clientes,
      ...(comResumo ? { resumo: { chamadas: ligadosHoje.size, atendidas: 0, vendasHoje: 0, vendasSemana: 0, meta: 30, googlePedidas: googleCont.pedidas, googleFeitas: googleCont.feitas }, desde: 0, seguinte: null } : {}),
      quem: "Rita Assistente",
    };
  }
  if (p.action === "crmCliente") {
    const c = achar();
    if (!c) return { ok: false, motivo: "cliente_nao_encontrado" };
    return {
      ok: true,
      cliente: c,
      naFila: true,
      quem: "Rita Assistente",
      ficha: { "Ref C": c.ref, Nome: c.nome || "—", Idioma: c.lingua },
      eventos: [
        ...googleEventos
          .filter((g) => g.ref === c.ref)
          .reverse()
          .map((g) => ({ quando: g.quando, viagem: "", tipo: "AVALIACAO", produto: "", resultado: g.resultado, quem: "Rita Assistente", resumo: "" })),
        ...notasVoz
          .filter((n) => n.ref === c.ref)
          .reverse()
          .map((n) => ({ quando: "2026-11-27 12:00", viagem: "", tipo: "NOTA_VOZ", produto: "", resultado: "nota por voz", quem: "humano", resumo: `Rita Assistente: ${n.texto}` })),
        { quando: "2026-11-24 21:00", viagem: "V-9001", tipo: "AVALIACAO", produto: "", resultado: "3/5", quem: "cliente", resumo: "" },
        { quando: "2026-11-24 19:00", viagem: "V-9001", tipo: "OFERTA", produto: "MESA", resultado: "", quem: "IA", resumo: "" },
        { quando: "2026-11-24 18:10", viagem: "V-9001", tipo: "NO_LOCAL", produto: "", resultado: "", quem: "sistema", resumo: "" },
      ],
    };
  }
  if (p.action === "crmRegistar") {
    const c = achar();
    if (!c) return { ok: false, motivo: "cliente_nao_encontrado" };
    if (!RESULTADOS.includes(p.resultado)) return { ok: false, motivo: "resultado_invalido", aceites: RESULTADOS };
    if (p.resultado === "LIGAR_DEPOIS" && !p.ligarEm) return { ok: false, motivo: "ligarEm_em_falta" };
    const etiqueta = p.avaliacao === 5 ? "QUENTE" : p.avaliacao ? "RECUPERAR" : c.etiqueta;
    const link = null; // 16/12: a caixa «aceita o link do Google» saiu; o link sai pelo botão do cartão
    if (modo === "ensaio") return { ok: true, ensaio: true, gravaria: { ficha: {}, eventos: ["CHAMADA"], link: !!link }, etiqueta, avisos: [] };
    ligadosHoje.add(c.ref);
    feitasBack.set(c.ref, { quando: `${HOJE} 10:${String(10 + feitasBack.size).padStart(2, "0")}`, resultado: p.resultado });
    return { ok: true, etiqueta, link, avisos: [] };
  }
  if (p.action === "crmGooglePedir" || p.action === "crmGoogleAvaliou") {
    const c = achar();
    if (!c) return { ok: false, motivo: "cliente_nao_encontrado" };
    const g = { ...(googleBack.get(c.ref) || {}) };
    if (g.avaliouEm) return { ok: false, motivo: "ja_avaliou", google: g };
    if (p.action === "crmGooglePedir") {
      if (g.pedidaEm && !p.outraVez) return { ok: false, motivo: "ja_pedida", google: g };
      if (typeof c.nota === "number" && c.nota < 5 && !p.apesarNota) return { ok: false, motivo: "nota_baixa" };
      if (modo === "ensaio") return { ok: true, ensaio: true };
      if (!g.pedidaEm) googleCont.pedidas++;
      Object.assign(g, { pedidaEm: `${HOJE} 10:${String(20 + (g.vezes || 0)).padStart(2, "0")}`, vezes: (g.vezes || 0) + 1 });
      googleEventos.push({ ref: c.ref, quando: g.pedidaEm, resultado: p.outraVez ? "Google pedido outra vez" : "Google pedido" });
    } else {
      if (!g.pedidaEm) return { ok: false, motivo: "nao_pedida" };
      if (modo === "ensaio") return { ok: true, ensaio: true };
      g.avaliouEm = `${HOJE} 10:40`;
      googleCont.feitas++;
      googleEventos.push({ ref: c.ref, quando: g.avaliouEm, resultado: "avaliou no Google" });
    }
    googleBack.set(c.ref, g);
    return { ok: true, enviado: true, google: g };
  }
  if (p.action === "crmTranscrever") {
    // como o verdadeiro: só WAV (o site converte), nunca grava nada
    if (!/^UklGR/.test(String(p.audio || ""))) return { ok: false, motivo: "audio_invalido" };
    if (p.mime !== "audio/wav") return { ok: false, motivo: "audio_formato" };
    return { ok: true, texto: TRANSCRITO, vazio: false };
  }
  if (p.action === "crmNotaVoz") {
    const c = achar();
    if (!c) return { ok: false, motivo: "cliente_nao_encontrado" };
    if (!String(p.texto || "").trim()) return { ok: false, motivo: "nota_vazia" };
    if (modo === "ensaio") return { ok: true, ensaio: true, gravaria: { eventos: ["NOTA_VOZ"] } };
    notasVoz.push({ ref: c.ref, texto: String(p.texto).trim() });
    return { ok: true, quem: "Rita Assistente" };
  }
  if (p.action === "crmCarrinho") {
    if (!achar()) return { ok: false, motivo: "cliente_nao_encontrado" };
    if (!ofertas.some((o) => o.codigo === p.produto)) return { ok: false, motivo: "produto_desconhecido" };
    return { ok: true, carrinho: "K-0012", refCliente: "HUB-0012", total: 76.5, aDefinir: [], desconto: { pct: 10 } };
  }
  // ── 07/12: a venda na chamada ──
  const cotar = () => {
    const sug = p.servico === "TOUR" ? 120 : p.servico === "TRANSFER" && p.origem?.texto && p.destino?.texto && /aeroporto/i.test(`${p.origem.texto} ${p.destino.texto}`) ? 22 : null; // 15/12: nos dois sentidos, como o servidor
    const valor = typeof p.preco === "number" ? p.preco : sug;
    const desconto = sug && valor !== null && valor < sug ? Math.round(((sug - valor) * 1000) / sug) / 10 : 0;
    return { sug, valor, desconto, aprovar: sug === null || desconto > 15 };
  };
  const pub = (v) => ({ id: v.id, estado: v.estado, servico: v.servico, resumo: v.resumo, sugerido: v.sug, valor: v.valor, desconto: v.desconto, aprovadoPor: v.aprovadoPor || "", carrinho: v.carrinho || "", pagamento: v.pagamento || "", enviado: !!v.enviado, reenvios: 2 });
  if (p.action === "crmVendaServicos") return { ok: true, servicos: SERVICOS, descontoMax: 15, admin: false, ensaio: modo === "ensaio", falta: modo === "ensaio" ? ["HIBRIDO_CRM"] : [], modos: { VIAGEM: "age" }, envio: "age" };
  if (p.action === "crmVendaCotar") {
    const c = cotar();
    return { ok: true, sugerido: c.sug, regra: c.sug === 22 ? "aeroporto ↔ Lisboa" : "tabela", viatura: "MPV", descontoMax: 15, admin: false, valor: c.valor, desconto: c.desconto, precisaAprovacao: c.aprovar, motivoAprovacao: c.sug === null ? "sem_preco" : c.aprovar ? "desconto" : "", erros: [], avisos: [] };
  }
  if (p.action === "crmVendaCriar") {
    if (!String(p.nome || "").trim()) return { ok: false, motivo: "dados", erros: [{ campo: "nome", motivo: "invalido" }] };
    const c = cotar();
    if (c.valor === null) return { ok: false, motivo: "falta_preco" };
    const v = { id: modo === "ensaio" ? "ENSAIO" : `V-${String(++vendaCtl.n).padStart(4, "0")}`, estado: c.aprovar ? "espera" : "aprovada", servico: p.servico, resumo: `${p.servico === "TRANSFER" ? "🛬 Chegada" : "Passeio a Sintra"} · ${p.hora}`, sug: c.sug, valor: c.valor, desconto: c.desconto };
    if (modo !== "ensaio") vendas.set(v.id, v);
    return { ok: true, ...(modo === "ensaio" ? { ensaio: true, falta: ["HIBRIDO_CRM"] } : {}), ...(vendaCtl.bilhete ? { bilhete: "bilhete-falso-e2e" } : {}), venda: pub(v), precisaAprovacao: c.aprovar };
  }
  if (p.action === "crmVendaLink") {
    if (p.venda === "ENSAIO") return { ok: true, ensaio: true };
    const v = vendas.get(p.venda);
    if (!v) return { ok: false, motivo: "venda_invalida" };
    if (v.estado !== "aprovada" && v.estado !== "link") return { ok: false, motivo: "nao_aprovada" };
    Object.assign(v, { estado: "link", carrinho: "HUB-0042", pagamento: "P-0077" });
    return { ok: true, url: "https://checkout.stripe.com/c/pay/cs_test_E2E_FALSO", expiraEm: "2026-11-28 11:00:00", pagamento: "P-0077", carrinho: "HUB-0042", total: v.valor, venda: pub(v) };
  }
  if (p.action === "crmVendaEnviar") {
    if (p.venda === "ENSAIO") return { ok: true, ensaio: true };
    const v = vendas.get(p.venda);
    if (!v || v.estado !== "link") return { ok: false, motivo: "sem_link" };
    v.enviado = true;
    return { ok: true, enviado: true, venda: pub(v) };
  }
  if (p.action === "crmVendaEstado") {
    if (p.venda === "ENSAIO") return { ok: true, ensaio: true };
    const v = vendas.get(p.venda);
    if (!v) return { ok: false, motivo: "venda_invalida" };
    if (v.estado === "espera" && vendaCtl.aprovar) Object.assign(v, { estado: "aprovada", aprovadoPor: "Gestor" });
    if (v.estado === "link" && vendaCtl.pagar) v.estado = "paga";
    return { ok: true, venda: pub(v), pago: v.estado === "paga" };
  }
  if (p.action === "crmNovoCliente") {
    const d = String(p.telefone || "").replace(/\D/g, "");
    if (!/^\+/.test(String(p.telefone || "")) || d.length < 10) return { ok: false, motivo: "dados", erros: [{ campo: "telefone", motivo: "formato" }] };
    if (modo === "ensaio") return { ok: true, ensaio: true, cliente: { ref: `TEL-${d.slice(-9)}`, nome: p.nome, telefone: d, lingua: p.lingua } };
    return { ok: true, criado: true, ref: "C-0999", cliente: { ref: "C-0999", nome: p.nome, telefone: d, lingua: p.lingua } };
  }
  return { ok: false, motivo: "acao_desconhecida" };
}

// ── Arranque ─────────────────────────────────────────────────────────────────────────────

let site;
let backend;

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
  backend = createServer((req, res) => {
    let b = "";
    req.on("data", (c) => (b += c));
    req.on("end", () => {
      let p = {};
      try {
        p = JSON.parse(b);
      } catch {
        p = { invalido: b };
      }
      p._metodo = req.method;
      recebidos.push(p);
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify(crm(p)));
    });
  });
  await new Promise((r) => backend.listen(PORTA_BACK, "127.0.0.1", r));
  site = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(PORTA), "-H", "127.0.0.1"], {
    env: { ...process.env, GAS_WEBAPP_URL: `http://127.0.0.1:${PORTA_BACK}/exec` },
    stdio: "ignore",
  });
  await esperar(`${BASE}/assistente`);
});

after(async () => {
  site?.kill();
  await new Promise((r) => backend?.close(r));
});

// ── Ajudas ───────────────────────────────────────────────────────────────────────────────

const ECRAS = [
  { nome: "iphone", motor: webkit, ctx: { ...devices["iPhone 13"] } },
  { nome: "computador", motor: chromium, ctx: { viewport: { width: 1280, height: 860 } } },
];

const ultimo = (accao) => [...recebidos].reverse().find((r) => r.action === accao);
const limpo = (s) => s.replace(/\s+/g, " ").trim();

function amanhaLisboa() {
  const hoje = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Lisbon", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  const d = new Date(`${hoje}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

async function semDeslize(page, onde) {
  const [sw, w] = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
  assert.ok(sw <= w, `${onde}: deslize horizontal ${sw} > ${w}`);
}

/** 22/12: os cartões em que já se mexeu ficam montados mas escondidos (para nada se perder): os testes olham só para o que se vê. */
function soVisiveis(page) {
  page.getByTestId = (id) => page.locator(`[data-testid="${id}"]:visible`);
  return page;
}

/** O cartão à vista. 22/12: o início é a lista e nenhum cliente abre sozinho; na lista, abre o que está marcado «a seguir». */
async function proxima(page) {
  const c = page.locator('[data-testid="proxima"]:visible'); // 22/12: os cartões em que já se mexeu ficam escondidos
  const aSeguir = page.locator('[data-testid="item-lista"]:has([data-testid="a-seguir"]):visible');
  await c.or(aSeguir).first().waitFor();
  if (await aSeguir.count()) await aSeguir.getByTestId("abrir-cliente").click();
  await c.waitFor();
  return c;
}

/** Espera pela celebração, confirma o texto e espera que passe sozinha. */
async function celebrar(page, texto, foto) {
  const cel = page.getByTestId("celebracao");
  await cel.waitFor();
  assert.match(await cel.innerText(), texto);
  if (foto) {
    await page.waitForTimeout(450); // depois de a animação de entrada acabar
    await foto();
  }
  await cel.waitFor({ state: "detached", timeout: 8000 });
}

/** 23/12: no telemóvel os números do dia abrem com um toque em «Mais» */
async function verMais(page) {
  const b = page.locator('[data-testid="resumo-mais"][aria-expanded="false"]:visible');
  if (await b.count()) await b.click();
}

async function contadores(page) {
  await verMais(page);
  return {
    contagem: limpo(await page.getByTestId("contagem").innerText()),
    incentivo: limpo(await page.getByTestId("incentivo").innerText()),
    atendidas: await page.getByTestId("cont-atendidas").innerText(),
    vendasHoje: await page.getByTestId("cont-vendas-hoje").innerText(),
    vendasSemana: await page.getByTestId("cont-vendas-semana").innerText(),
  };
}

async function escolherNaLista(page, ref) {
  if (await page.locator('[data-testid="ver-lista"]:visible').count()) await page.getByTestId("ver-lista").click();
  await page.locator(`[data-testid="item-lista"][data-ref="${ref}"]`).getByTestId("abrir-cliente").click();
  await page.locator(`[data-testid="proxima"][data-ref="${ref}"]`).waitFor();
}

// ── Testes ───────────────────────────────────────────────────────────────────────────────

test("a página e a rota nunca são indexadas; a rota só aceita as acções do CRM", async () => {
  const r = await fetch(`${BASE}/assistente`);
  assert.match(r.headers.get("x-robots-tag") || "", /noindex/);
  assert.match(await r.text(), /<meta name="robots" content="noindex/);
  const a = await fetch(`${BASE}/api/assistente`, { method: "POST", body: JSON.stringify({ action: "getViagens" }) });
  assert.equal(a.status, 400);
  assert.match(a.headers.get("x-robots-tag") || "", /noindex/);
  const n = recebidos.length;
  await fetch(`${BASE}/api/assistente`, { method: "POST", body: "não é json" });
  assert.equal(recebidos.length, n, "nada chega ao backend");
  // 06/12: só o crmTranscrever (o áudio) pode passar dos 16 kB (06/12, 2: a nota ditada de 5 min cabe nos 16 kB)
  const grande = await fetch(`${BASE}/api/assistente`, { method: "POST", body: JSON.stringify({ action: "crmNotaVoz", cracha: CRACHA, ref: "C-0101", texto: "x".repeat(17000) }) });
  assert.equal(grande.status, 400);
  const audio = await fetch(`${BASE}/api/assistente`, { method: "POST", body: JSON.stringify({ action: "crmTranscrever", cracha: CRACHA, ref: "C-0101", mime: "audio/wav", audio: "UklGR" + "A".repeat(20000) }) });
  assert.equal((await audio.json()).texto, TRANSCRITO);
  assert.equal(recebidos.length, n + 1, "só o áudio chegou ao backend");
});

for (const ecra of ECRAS) {
  test(`CRM da assistente · ${ecra.nome}`, async (t) => {
    const browser = await ecra.motor.launch();
    const ctx = await browser.newContext(ecra.ctx);
    const page = soVisiveis(await ctx.newPage());
    const foto = async (nome, inteira = true) => CAPTURAS && page.screenshot({ path: `${CAPTURAS}/${ecra.nome}-${nome}.png`, fullPage: inteira });
    try {
      modo = "ligado";
      falhas = 0;
      ligadosHoje.clear();
      feitasBack.clear();

      await t.test("entrada: código errado, depois certo", async () => {
        await page.goto(`${BASE}/assistente`);
        assert.equal(
          await page.evaluate(() => getComputedStyle(document.querySelector("main")).backgroundColor),
          "rgb(10, 10, 10)",
          "fundo escuro do /login",
        );
        await page.getByTestId("codigo").waitFor();
        assert.equal(await page.locator('img[alt="HUB Transfer"]').count(), 1, "o logótipo verdadeiro");
        const entrarCaixa = await page.getByTestId("entrar").boundingBox();
        assert.ok(entrarCaixa.height <= 52, `«Entrar» enorme: ${entrarCaixa.height}`);
        await foto("0-entrada");
        await page.getByTestId("codigo").fill("XXXX-0000-YYYY");
        await page.getByTestId("entrar").click();
        await page.getByTestId("erro-entrada").waitFor();
        assert.match(await page.getByTestId("erro-entrada").innerText(), /Código incorrecto\. Restam 4 tentativas\./);
        const pedido = ultimo("crmEntrar");
        assert.equal(pedido._metodo, "POST", "crmEntrar só por POST");
        assert.equal(pedido.codigo, "XXXX-0000-YYYY");

        await page.getByTestId("codigo").fill(CODIGO.toLowerCase());
        await page.getByTestId("entrar").click();
        await page.getByTestId("lista").waitFor();
        assert.equal(await page.locator('[data-testid="proxima"]:visible').count(), 0, "22/12: nenhum cliente abre sozinho");
        assert.equal(ultimo("crmEntrar").codigo, CODIGO, "o código vai em maiúsculas");
        const [ses, loc] = await page.evaluate(() => [sessionStorage.getItem("hub_crm_sessao"), JSON.stringify(localStorage)]);
        assert.match(ses, new RegExp(CRACHA));
        assert.ok(!loc.includes(CRACHA), "o crachá nunca vai para o localStorage");
      });

      await t.test("ecrã principal: progresso, contadores e UM cliente", async () => {
        assert.match(await page.getByTestId("saudacao").innerText(), /^(Bom dia|Boa tarde|Boa noite), Rita$/);
        assert.deepEqual(await contadores(page), {
          contagem: "0 de 4 chamadas",
          incentivo: "Vamos a isso! A primeira chamada abre o dia.",
          atendidas: "0",
          vendasHoje: "0",
          vendasSemana: "0",
        });
        const c = await proxima(page);
        assert.equal(await page.getByTestId("proxima").count(), 1, "só um cliente no ecrã");
        assert.equal(await c.getAttribute("data-ref"), "C-0101");
        assert.equal(await page.getByTestId("nome").innerText(), "Marta", "só o primeiro nome");
        assert.equal(limpo(await c.getByTestId("etiqueta").innerText()), "Gostou muito — agradecer e propor");
        assert.equal(await c.getByTestId("temperatura").innerText(), "Quente");
        assert.equal(await c.getByTestId("estrelas").getAttribute("aria-label"), "5 de 5 estrelas");
        // 06/12 (2): a viagem bem visível
        assert.equal(limpo(await c.getByTestId("quando-viagem").innerText()), "Chegou anteontem 09:40");
        assert.equal(await c.getByTestId("cliente-novo").count(), 0, "3 viagens: não é cliente novo");
        // o dia escolhido sempre visível: hoje
        assert.match(limpo(await page.getByTestId("dia-atual").innerText()), /^sexta-feira, 27 de novembro$/i);
        assert.equal(await page.getByTestId("dia-hoje").getAttribute("aria-pressed"), "true");
        assert.equal(ultimo("crmFila").dia, undefined, "hoje: a fila, sem dia");
        const txt = await c.innerText();
        // 06/12 (2): a bandeira é a do PAÍS do telefone (+351), e a língua a do backend
        assert.match(limpo(await c.getByTestId("pais-lingua").innerText()), /^🇵🇹 Portugal · Fala português$/);
        assert.match(txt, /Viajou há 2 dias · 3 viagens connosco/);
        assert.match(txt, /Já comprou: Transfer/);
        assert.match(txt, /Agradeça a avaliação\./);
        assert.ok(!/5 estrelas/.test(txt), "16/12: nunca «5 estrelas» no guião");
        // 06/12: o passo 3 — a mesa oferecida, o transporte vendido
        assert.match(txt, /Ofereça a reserva gratuita num bom restaurante; depois proponha levar e buscar \(pago\)\./);
        assert.ok(!/Proponha: uma mesa para jantar/.test(txt), "o passo 3 antigo saiu");
        assert.match(await page.getByTestId("frase-chave").innerText(), /Olá Marta, fala da HUB Transfer\. Posso mandar-lhe o link para deixar a sua avaliação no Google\?/);
        // o telefone só no botão Ligar; nada de apelido nem ref no ecrã
        const ligar = page.getByTestId("ligar");
        assert.equal(await ligar.getAttribute("href"), "tel:+351910000101");
        assert.match(await ligar.innerText(), /Ligar agora/);
        const tudo = await page.locator("main").innerText();
        for (const proibido of ["910000101", "351910000101", "Ribeiro", "C-0101"]) assert.ok(!tudo.includes(proibido), `no ecrã: ${proibido}`);
        assert.equal(ultimo("crmFila").cracha, CRACHA);
        await semDeslize(page, "principal");
        // botões de tamanho normal: o Ligar fácil de tocar mas não enorme; o «Sair» pequeno
        const caixa = await ligar.boundingBox();
        assert.ok(caixa.height >= 44 && caixa.height <= 52, `botão Ligar: ${caixa.height}`);
        if (ecra.nome === "iphone") assert.ok(caixa.width >= 300, `botão Ligar estreito: ${caixa.width}`);
        const sair = await page.getByTestId("sair").boundingBox();
        assert.ok(sair.height <= 40, `«Sair» enorme: ${sair.height}`);
        for (const r of await page.locator('[data-testid^="resultado-"]').all()) assert.ok((await r.boundingBox()).height <= 48, "resultado enorme");
        await foto("1-principal");
      });

      await t.test("a lista toda; o guião e a frase-chave mudam com a etiqueta e a língua", async () => {
        await page.getByTestId("ver-lista").click();
        const refs = await page.getByTestId("item-lista").evaluateAll((els) => els.map((e) => e.getAttribute("data-ref")));
        assert.deepEqual(refs, ["C-0101", "C-0102", "C-0103", "C-0104"]);
        const temps = await page.getByTestId("lista").getByTestId("temperatura").allInnerTexts();
        assert.deepEqual(temps, ["Quente", "Recuperar", "Avaliar chamada", "Morno"]);
        const james = page.locator('[data-testid="item-lista"][data-ref="C-0102"]');
        assert.equal(await james.getByTestId("estrelas").getAttribute("aria-label"), "3 de 5 estrelas");
        assert.equal(limpo(await james.getByTestId("motivo-cliente").innerText()), "Motivo: «o atraso na recolha»");
        assert.equal(limpo(await james.getByTestId("quando-viagem").innerText()), "Partiu a 24/11 18:10");
        assert.match(await james.innerText(), /🇬🇧/, "a bandeira do país do telefone (+44)");
        assert.equal(await james.getByTestId("cliente-novo").innerText(), "Cliente novo");
        assert.equal(await james.getByTestId("ligar").getAttribute("href"), "tel:+447700900102");
        assert.equal(await page.locator('[data-testid="item-lista"][data-ref="C-0101"]').getByTestId("motivo-cliente").count(), 0, "5 estrelas: sem motivo");
        assert.ok(!(await page.getByTestId("lista").innerText()).includes("Whitaker"));
        await semDeslize(page, "lista");
        await foto("1b-lista-hoje");
        assert.equal(await page.getByTestId("voltar").count(), 0, "22/12: a lista de hoje é o início");

        await escolherNaLista(page, "C-0102");
        assert.equal(await page.getByTestId("nome").innerText(), "James");
        assert.equal(limpo(await page.getByTestId("pais-lingua").innerText()), "🇬🇧 Reino Unido · Fala inglês");
        assert.equal(await page.getByTestId("volta-reservada").count(), 0);
        assert.match(await page.getByTestId("guiao").innerText(), /Peça desculpa por «o atraso na recolha»\./);
        assert.match(await page.getByTestId("frase-chave").innerText(), /Hello James, this is HUB Transfer\. We're very sorry\. We'd like to offer you 10% off your next booking\./);
        assert.equal(await page.getByTestId("frase-chave").getAttribute("lang"), "en");

        await escolherNaLista(page, "C-0103");
        // 06/12: só uma palavra na ficha (pode ser o apelido) → sem nome na frase-chave; o cartão continua a mostrar «Lucía»
        assert.match(await page.getByTestId("frase-chave").innerText(), /Hola, le llamo de HUB Transfer\. Del 1 al 5, ¿qué tal fue su viaje con nosotros\?/);
        assert.equal(await page.getByTestId("nome").innerText(), "Lucía");
        assert.match(await page.getByTestId("proxima").innerText(), /Ainda não comprou nada/);

        await escolherNaLista(page, "C-0104");
        assert.equal(await page.getByTestId("nome").innerText(), "Cliente sem nome");
        assert.match(await page.getByTestId("frase-chave").innerText(), /Bonjour, ici HUB Transfer\. Comment s'est passé votre séjour à Lisbonne \?/);
        // 06/12 (2): a volta já reservada — no cartão, e o guião não a propõe
        assert.equal(limpo(await page.getByTestId("volta-reservada").innerText()), "Já tem a volta: 30/11 às 07:15");
        const g4 = await page.getByTestId("guiao").innerText();
        assert.match(g4, /a volta ao aeroporto já está reservada: não a proponha/);
        assert.ok(!/proponha levar e buscar/.test(g4), "com a volta reservada, o guião não sugere o transporte");

        // o histórico só se pede quando se abre
        await page.getByTestId("historico").locator("summary").click();
        await page.getByTestId("eventos").waitFor();
        assert.match(await page.getByTestId("eventos").innerText(), /Recebeu uma oferta · Mesa num restaurante/);
        // 22/12: o histórico foi pedido antes de se abrir; abrir não faz outro pedido
        const doCartao = await page.getByTestId("proxima").getAttribute("data-ref");
        const pedidosDele = () => recebidos.filter((r) => r.action === "crmCliente" && r.ref === doCartao).length;
        const n0 = pedidosDele();
        assert.ok(n0 >= 1);
        await page.getByTestId("historico").locator("summary").click();
        await page.getByTestId("historico").locator("summary").click();
        assert.equal(pedidosDele(), n0);
      });

      await t.test("venda: Comprou + produto + carrinho → celebração e passa sozinho ao seguinte", async () => {
        await escolherNaLista(page, "C-0102");
        const gravar = () => page.getByTestId("gravar");
        assert.equal(await gravar().count(), 0, "sem resultado não há botão de gravar");
        await page.getByTestId("resultado-COMPROU").click();
        await page.getByTestId("produto-MESA").click();
        await page.getByTestId("criar-carrinho").click();
        await page.getByTestId("carrinho").waitFor();
        assert.equal(await page.getByTestId("ref-carrinho").innerText(), "HUB-0012");
        assert.match(await page.getByTestId("carrinho").innerText(), /K-0012 · 76,50 €/);
        const pc = ultimo("crmCarrinho");
        assert.deepEqual({ ref: pc.ref, produto: pc.produto, cracha: pc.cracha }, { ref: "C-0102", produto: "MESA", cracha: CRACHA });
        await semDeslize(page, "registar");
        await page.getByTestId("registar").scrollIntoViewIfNeeded();
        await foto("2-registar-chamada");
        if (ecra.nome === "iphone") await foto("2b-registar-ecra", false);
        await gravar().click();
        await celebrar(page, /Venda feita!/, () => foto("3-venda", false));
        const p = ultimo("crmRegistar");
        assert.deepEqual({ ref: p.ref, resultado: p.resultado, produto: p.produto, avaliacao: p.avaliacao }, { ref: "C-0102", resultado: "COMPROU", produto: "MESA", avaliacao: undefined });
        assert.deepEqual(await contadores(page), { contagem: "1 de 4 chamadas", incentivo: "Bom começo!", atendidas: "1", vendasHoje: "1", vendasSemana: "1" });
        const c = await proxima(page);
        assert.equal(await c.getAttribute("data-ref"), "C-0101", "James saiu da fila");
      });

      await t.test("Ligar depois: precisa do dia («Amanhã»)", async () => {
        await page.getByTestId("resultado-LIGAR_DEPOIS").click();
        assert.ok(await page.getByTestId("gravar").isDisabled(), "Ligar depois sem dia não grava");
        await page.getByRole("button", { name: "Amanhã" }).click();
        await page.getByTestId("gravar").click();
        await celebrar(page, /Chamada gravada/);
        const p = ultimo("crmRegistar");
        assert.deepEqual({ ref: p.ref, resultado: p.resultado, ligarEm: p.ligarEm }, { ref: "C-0101", resultado: "LIGAR_DEPOIS", ligarEm: amanhaLisboa() });
        assert.equal((await contadores(page)).incentivo, "A meio caminho!");
        assert.equal(await (await proxima(page)).getAttribute("data-ref"), "C-0103");
      });

      await t.test("ensaio: faixa amarela, nada conta, o cliente vai para o fim", async () => {
        modo = "ensaio";
        await page.getByTestId("resultado-NAO_ATENDEU").click();
        assert.equal(await page.getByTestId("estrela-1").count(), 0, "não atendeu: sem estrelas");
        await page.getByTestId("gravar").click();
        await celebrar(page, /Ensaio: nada foi gravado/);
        await page.getByTestId("faixa-ensaio").waitFor();
        assert.match(await page.getByTestId("faixa-ensaio").innerText(), /Modo de ensaio: nada foi gravado/);
        assert.equal(await page.getByTestId("faixa-ensaio").count(), 1);
        assert.equal((await contadores(page)).contagem, "2 de 4 chamadas");
        assert.equal(await (await proxima(page)).getAttribute("data-ref"), "C-0104");
        modo = "ligado";
      });

      await t.test("Interessado com nota 3, motivo e nota escrita", async () => {
        await page.getByTestId("resultado-INTERESSADO").click();
        await page.getByTestId("estrela-3").click();
        await page.getByTestId("motivo").fill("carro pequeno para as malas");
        assert.equal(await page.getByTestId("aceita-link").count(), 0, "16/12: a caixa do link do Google saiu");
        await page.getByTestId("produto-TOUR_SINTRA").click();
        // 06/12 (2): a caixa da nota está sempre à vista
        await page.getByTestId("nota").fill("volta em março");
        await page.getByTestId("gravar").click();
        await celebrar(page, /Chamada gravada/);
        const p = ultimo("crmRegistar");
        assert.deepEqual(
          { ref: p.ref, resultado: p.resultado, avaliacao: p.avaliacao, motivo: p.motivo, aceitaLink: p.aceitaLink, produto: p.produto, nota: p.nota },
          { ref: "C-0104", resultado: "INTERESSADO", avaliacao: 3, motivo: "carro pequeno para as malas", aceitaLink: undefined, produto: "TOUR_SINTRA", nota: "volta em março" },
        );
        assert.equal((await contadores(page)).incentivo, "Falta pouco!");
        assert.equal(await page.getByTestId("faixa-ensaio").count(), 0, "a faixa sai quando volta a gravar a sério");
      });

      await t.test("última chamada: 5★ → «Meta cumprida 🎉» (16/12: sem a caixa do link do Google)", async () => {
        assert.equal(await (await proxima(page)).getAttribute("data-ref"), "C-0103");
        await page.getByTestId("resultado-COMPROU").click();
        await page.getByTestId("estrela-5").click();
        assert.equal(await page.getByTestId("motivo").count(), 0);
        assert.equal(await page.getByTestId("aceita-link").count(), 0, "16/12: a caixa do link do Google saiu");
        await page.getByTestId("gravar").click();
        await celebrar(page, /Meta cumprida 🎉/, () => foto("4-meta-celebracao", false));
        const p = ultimo("crmRegistar");
        assert.deepEqual({ ref: p.ref, avaliacao: p.avaliacao, aceitaLink: p.aceitaLink, motivo: p.motivo }, { ref: "C-0103", avaliacao: 5, aceitaLink: undefined, motivo: undefined });
        await page.getByTestId("fila-vazia").waitFor();
        assert.match(await page.getByTestId("fila-vazia").innerText(), /1h30 depois da viagem[\s\S]*Ainda faltam entrar 2\./);
        assert.deepEqual(await contadores(page), {
          contagem: "4 de 4 chamadas",
          incentivo: "Meta cumprida 🎉",
          atendidas: "4",
          vendasHoje: "2",
          vendasSemana: "2",
        });
        await semDeslize(page, "meta");
        await foto("5-meta-cumprida");
        // 06/12 (2): as duas abas — «Feitas» com a hora e o resultado, a mais recente primeiro
        assert.equal(limpo(await page.getByTestId("aba-feitas").innerText()), "Feitas (4)");
        assert.equal(limpo(await page.getByTestId("aba-por-ligar").innerText()), "Por ligar (0)");
        await page.getByTestId("aba-feitas").click();
        await page.getByTestId("feitas").waitFor();
        const fe = await page.getByTestId("item-feita").evaluateAll((els) => els.map((e) => e.getAttribute("data-ref")));
        assert.deepEqual(fe, ["C-0103", "C-0104", "C-0101", "C-0102"]);
        const f1 = page.locator('[data-testid="item-feita"][data-ref="C-0103"]');
        assert.match(limpo(await f1.getByTestId("feita-resultado").innerText()), /^10:13 Comprou · Rita$/);
        assert.match(limpo(await page.locator('[data-testid="item-feita"][data-ref="C-0101"]').getByTestId("feita-resultado").innerText()), /^10:11 Ligar depois/);
        assert.equal(await page.getByTestId("proxima").count(), 0, "nas «Feitas» não há a próxima chamada");
        await semDeslize(page, "feitas");
        await foto("5b-feitas");
        await page.getByTestId("aba-por-ligar").click();
        await page.getByTestId("fila-vazia").waitFor();
        // a contagem fica neste aparelho depois de recarregar
        await page.reload();
        await page.getByTestId("fila-vazia").waitFor();
        assert.equal((await contadores(page)).contagem, "4 de 4 chamadas");
      });

      await t.test("escolher o dia: ontem, o calendário, o backend antigo e voltar a hoje", async () => {
        await page.getByTestId("dia-ontem").click();
        await page.getByTestId("lista").waitFor();
        assert.match(limpo(await page.getByTestId("dia-atual").innerText()), /^quinta-feira, 26 de novembro$/i);
        assert.equal(await page.getByTestId("dia-ontem").getAttribute("aria-pressed"), "true");
        assert.equal(ultimo("crmFila").dia, "2026-11-26");
        assert.equal(await page.getByTestId("progresso").count(), 0, "o progresso do dia só em «Hoje»");
        assert.equal(await page.getByTestId("abas").count(), 0, "as abas «Por ligar»/«Feitas» só em «Hoje»");
        assert.match(await page.getByTestId("titulo-lista").innerText(), /Viagens concluídas · Ontem \(2\)/);
        const refs = await page.getByTestId("item-lista").evaluateAll((els) => els.map((e) => e.getAttribute("data-ref")));
        assert.deepEqual(refs, ["C-0201", "C-0202"]);
        const sophie = page.locator('[data-testid="item-lista"][data-ref="C-0201"]');
        assert.equal(await sophie.getByTestId("temperatura").innerText(), "Avaliar chamada");
        assert.equal(limpo(await sophie.getByTestId("quando-viagem").innerText()), "Chegou ontem 08:20");
        assert.equal(await sophie.getByTestId("cliente-novo").innerText(), "Cliente novo");
        const hans = page.locator('[data-testid="item-lista"][data-ref="C-0202"]');
        assert.equal(await hans.getByTestId("estrelas").getAttribute("aria-label"), "2 de 5 estrelas");
        assert.match(await hans.getByTestId("motivo-cliente").innerText(), /o motorista não ajudou com as malas/);
        assert.equal(limpo(await hans.getByTestId("quando-viagem").innerText()), "Partiu ontem 15:05");
        assert.match(await hans.innerText(), /🇩🇪/, "+49 → a bandeira alemã (a língua continua inglês)");
        assert.match(await hans.getByTestId("ja-ligado").innerText(), /Já ligado: 27\/11\/2026 10:15 · Não atendeu/);
        assert.equal(await hans.getByTestId("ligar").getAttribute("href"), "tel:+4915100000202");
        await semDeslize(page, "ontem");
        await foto("6-ontem-lista");
        if (ecra.nome === "iphone") await foto("6b-ontem-ecra", false);

        // abrir um cliente de ontem: o cartão, e volta à lista
        await sophie.getByTestId("abrir-cliente").click();
        await page.locator('[data-testid="proxima"][data-ref="C-0201"]').waitFor();
        assert.equal(await page.getByTestId("nome").innerText(), "Sophie");
        assert.match(limpo(await page.getByTestId("dia-atual").innerText()), /26 de novembro/, "o dia continua visível no cartão");
        await foto("7-ontem-cliente", false);
        await page.getByTestId("voltar").click();
        await page.getByTestId("lista").waitFor();

        // o calendário: outro dia (sem viagens)
        await page.getByTestId("dia-escolher").fill("2026-11-20");
        await page.getByTestId("lista-vazia").waitFor();
        assert.equal(ultimo("crmFila").dia, "2026-11-20");
        assert.match(limpo(await page.getByTestId("dia-atual").innerText()), /^sexta-feira, 20 de novembro$/i);
        assert.equal(await page.getByTestId("dia-calendario").getAttribute("aria-pressed"), "true");
        assert.equal(await page.getByTestId("dia-escolher").getAttribute("max"), HOJE, "sem dias futuros");
        // as setas: o dia seguinte
        await page.getByTestId("dia-seguinte").click();
        await page.waitForFunction(() => /21 de novembro/.test(document.querySelector('[data-testid="dia-atual"]')?.textContent || ""));

        // 05/12: páginas de 50 — 25/11 tem 60: «Ver mais 50» junta os 10 que faltam, sem repetir, e desaparece
        await page.getByTestId("dia-escolher").fill("2026-11-25");
        await page.getByTestId("ver-mais").waitFor();
        assert.equal(await page.getByTestId("item-lista").count(), 50);
        assert.match(await page.getByTestId("titulo-lista").innerText(), /\(50 de 60\)/);
        await page.getByTestId("ver-mais").click();
        await page.waitForFunction(() => document.querySelectorAll('[data-testid="item-lista"]').length === 60);
        assert.equal(ultimo("crmFila").desde, 50);
        assert.equal(ultimo("crmFila").dia, "2026-11-25");
        assert.equal(await page.getByTestId("ver-mais").count(), 0, "no fim, sem «Ver mais»");
        const refs25 = await page.getByTestId("item-lista").evaluateAll((els) => els.map((e) => e.getAttribute("data-ref")));
        assert.equal(new Set(refs25).size, 60, "ninguém repetido");
        await foto("8-ver-mais", false);

        // o backend antigo (ignora o dia): avisa em vez de mostrar a fila de hoje como se fosse desse dia
        backendSemDia = true;
        await page.getByTestId("dia-ontem").click();
        await page.getByTestId("erro-fila").waitFor();
        assert.match(await page.getByTestId("erro-fila").innerText(), /ainda não mostra outros dias/);
        assert.equal(await page.getByTestId("item-lista").count(), 0);
        backendSemDia = false;

        comResumo = true; // 05/12: o crmFila novo manda o resumo (meta 30)
        await page.getByTestId("dia-hoje").click();
        await page.getByTestId("fila-vazia").waitFor();
        assert.equal(await page.getByTestId("dia-seguinte").isDisabled(), true, "não há dias futuros");
        assert.equal(await page.getByTestId("progresso").count(), 1);
        assert.match(await page.getByTestId("contagem").innerText(), /de 30 chamadas/, "a meta vem do resumo do backend");
        // «Procurar outra vez» pede a ordem refeita (fresco)
        await page.getByTestId("procurar").click();
        await page.waitForFunction(() => !/A procurar/.test(document.querySelector('[data-testid="procurar"]')?.textContent || ""));
        assert.equal(ultimo("crmFila").fresco, 1);
        comResumo = false;
      });

      await t.test("sair; sessão de mais de 12 h; crachá recusado", async () => {
        await page.getByTestId("sair").click();
        await page.getByTestId("codigo").waitFor();
        assert.equal(await page.evaluate(() => sessionStorage.getItem("hub_crm_sessao")), null);

        await page.evaluate(() =>
          sessionStorage.setItem("hub_crm_sessao", JSON.stringify({ cracha: "cracha-falso-e2e", nome: "A", fim: Date.now() - 1000 })),
        );
        await page.reload();
        await page.getByTestId("codigo").waitFor();

        await page.evaluate(() =>
          sessionStorage.setItem("hub_crm_sessao", JSON.stringify({ cracha: "cracha-velho", nome: "A", fim: Date.now() + 3600e3 })),
        );
        await page.reload();
        await page.getByTestId("codigo").waitFor();
        assert.match(await page.locator("main").innerText(), /A sessão terminou/);
        assert.equal(await page.evaluate(() => sessionStorage.getItem("hub_crm_sessao")), null);
      });
    } finally {
      await browser.close();
    }
  });
}

// ── 06/12: a nota por voz (06/12, 2: uma caixa de texto sempre à vista, com o microfone dentro; até 5 min em partes) ──
// O microfone é falso (os dois motores): o «MediaRecorder» devolve um WAV verdadeiro (um tom; 1,5 s, ou window.__micSegundos), que o
// site descodifica, passa a 16 kHz mono, parte em bocados de 90 s e manda em base64 — o caminho todo, menos a Gemini.

async function microfoneFalso(ctx) {
  await ctx.addInitScript(() => {
    const wavTom = (seg) => {
      const taxa = 16000, n = Math.round(taxa * seg), buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf);
      const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
      w(0, "RIFF"); v.setUint32(4, 36 + n * 2, true); w(8, "WAVE"); w(12, "fmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
      v.setUint32(24, taxa, true); v.setUint32(28, taxa * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, "data"); v.setUint32(40, n * 2, true);
      for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.round(Math.sin((2 * Math.PI * 440 * i) / taxa) * 8000), true);
      return new Blob([buf], { type: "audio/wav" });
    };
    window.__micLigado = 0;
    window.__micSegundos = 1.5;
    class GravadorFalso {
      constructor() { this.state = "inactive"; this.mimeType = "audio/wav"; }
      start() { this.state = "recording"; }
      stop() {
        if (this.state === "inactive") return;
        this.state = "inactive";
        setTimeout(() => { this.ondataavailable?.({ data: wavTom(window.__micSegundos) }); this.onstop?.(); }, 20);
      }
    }
    window.MediaRecorder = GravadorFalso;
    const fluxo = { getTracks: () => [{ stop: () => { window.__micLigado--; } }] };
    Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: { getUserMedia: async () => { window.__micLigado++; return fluxo; } } });
  });
}

for (const ecra of ECRAS) {
  test(`nota por voz · ${ecra.nome}`, async (t) => {
    const browser = await ecra.motor.launch();
    const ctx = await browser.newContext(ecra.ctx);
    await microfoneFalso(ctx);
    const page = soVisiveis(await ctx.newPage());
    const foto = async (nome, inteira = true) => CAPTURAS && page.screenshot({ path: `${CAPTURAS}/${ecra.nome}-voz-${nome}.png`, fullPage: inteira });
    const quantos = (accao) => recebidos.filter((r) => r.action === accao).length;
    try {
      modo = "ligado";
      falhas = 0;
      ligadosHoje.clear();
      feitasBack.clear();
      notasVoz.length = 0;
      await page.goto(`${BASE}/assistente`);
      await page.evaluate(() => sessionStorage.clear());
      await page.reload();
      await page.getByTestId("codigo").fill(CODIGO);
      await page.getByTestId("entrar").click();
      const c = await proxima(page);
      assert.equal(await c.getAttribute("data-ref"), "C-0101");
      const reg = page.getByTestId("registar");

      await t.test("a caixa da nota está sempre à vista, com o microfone dentro; já não há nota por voz à parte no cartão", async () => {
        assert.equal(await page.getByTestId("nota-voz-cartao").count(), 0);
        await reg.getByTestId("nota").waitFor();
        assert.equal(await reg.getByTestId("gravar").count(), 0, "sem resultado não há «Gravar e seguir»");
        const caixa = await reg.getByTestId("nota").boundingBox(), mic = await reg.getByTestId("voz-gravar-audio").boundingBox();
        assert.ok(mic.x >= caixa.x && mic.x + mic.width <= caixa.x + caixa.width + 1 && mic.y >= caixa.y && mic.y + mic.height <= caixa.y + caixa.height + 1, "o microfone está dentro da caixa");
        assert.match(await reg.innerText(), /A chamada não é gravada/);
      });

      await t.test("escrever, ditar: o texto ditado junta-se ao escrito (nada se grava antes do «Gravar e seguir»)", async () => {
        await reg.getByTestId("nota").fill("Nota escrita.");
        const nT = quantos("crmTranscrever");
        await reg.getByTestId("voz-gravar-audio").click();
        await reg.getByTestId("voz-parar").waitFor();
        assert.match(limpo(await reg.getByTestId("voz-a-gravar").innerText()), /A gravar 0:0\d \/ 5:00/);
        await foto("1-a-gravar", false);
        await page.waitForTimeout(400);
        await reg.getByTestId("voz-parar").click();
        await page.waitForFunction((t) => document.querySelector('[data-testid="nota"]')?.value.includes(t), TRANSCRITO);
        assert.equal(await reg.getByTestId("nota").inputValue(), `Nota escrita. ${TRANSCRITO}`);
        assert.equal(await page.evaluate(() => window.__micLigado), 0, "o microfone desliga-se ao parar");
        assert.equal(quantos("crmTranscrever"), nT + 1);
        const tr = ultimo("crmTranscrever");
        assert.equal(tr.mime, "audio/wav");
        assert.equal(tr.ref, "C-0101");
        assert.equal(tr.cracha, CRACHA);
        const bytes = Buffer.from(tr.audio, "base64");
        assert.equal(bytes.subarray(0, 4).toString(), "RIFF");
        assert.equal(bytes.readUInt32LE(24), 16000, "16 kHz");
        assert.equal(bytes.readUInt16LE(22), 1, "mono");
        const seg = (bytes.length - 44) / 2 / 16000;
        assert.ok(seg > 1.3 && seg < 1.7, `duração ${seg}`);
        assert.equal(notasVoz.length, 0, "transcrever não grava nada");
        await foto("2-texto-junto", false);
      });

      await t.test("cancelar a meio: nada vai ao backend e o texto fica", async () => {
        const nT = quantos("crmTranscrever"), antes = await reg.getByTestId("nota").inputValue();
        await reg.getByTestId("voz-gravar-audio").click();
        await reg.getByTestId("voz-cancelar").click();
        await reg.getByTestId("voz-gravar-audio").waitFor();
        await page.waitForTimeout(300);
        assert.equal(quantos("crmTranscrever"), nT);
        assert.equal(await page.evaluate(() => window.__micLigado), 0);
        assert.equal(await reg.getByTestId("nota").inputValue(), antes);
      });

      await t.test("uma nota de 2 min 30 vai em 2 partes (abaixo dos 4,5 MB da Vercel) e os textos juntam-se pela ordem", async () => {
        await page.evaluate(() => { window.__micSegundos = 150; });
        const nT = quantos("crmTranscrever");
        await reg.getByTestId("voz-gravar-audio").click();
        await reg.getByTestId("voz-parar").click();
        await page.waitForFunction((n) => (document.querySelector('[data-testid="nota"]')?.value.match(/Quer mesa/g) || []).length === n, 3, { timeout: 30000 }).catch(async (e) => {
          const err = await reg.getByTestId("voz-erro").count() ? await reg.getByTestId("voz-erro").innerText() : "(sem erro)";
          throw new Error(`${e.message} · erro no ecrã: ${err} · pedidos: ${quantos("crmTranscrever") - nT} · tamanhos: ${recebidos.filter((r) => r.action === "crmTranscrever").slice(-2).map((r) => String(r.audio || "").length).join(",")}`);
        });
        assert.equal(quantos("crmTranscrever"), nT + 2, "duas partes");
        const partes = recebidos.filter((r) => r.action === "crmTranscrever").slice(-2).map((r) => (Buffer.from(r.audio, "base64").length - 44) / 2 / 16000);
        assert.deepEqual(partes.map(Math.round).sort((a, b) => b - a), [90, 60]);
        for (const r of recebidos.filter((x) => x.action === "crmTranscrever").slice(-2)) assert.ok(JSON.stringify(r).length < 4_300_000, "cada parte cabe num pedido");
        await page.evaluate(() => { window.__micSegundos = 1.5; });
      });

      await t.test("«Gravar e seguir»: a nota ditada vai inteira no crmRegistar (notaVoz), sem pedido à parte", async () => {
        await reg.getByTestId("nota").fill(`Nota escrita. ${TRANSCRITO} Ligar sexta.`);
        await reg.getByTestId("resultado-INTERESSADO").click();
        await reg.getByTestId("voz-gravar-audio").click();
        await page.waitForFunction(() => document.querySelector('[data-testid="gravar"]')?.disabled === true, null, { timeout: 3000 }); // a gravar: o «Gravar e seguir» espera
        await reg.getByTestId("voz-cancelar").click();
        await page.waitForFunction(() => document.querySelector('[data-testid="gravar"]')?.disabled === false, null, { timeout: 3000 });
        const nN = quantos("crmNotaVoz");
        await reg.getByTestId("gravar").click();
        await celebrar(page, /Chamada gravada|Vamos à próxima/);
        const r = ultimo("crmRegistar");
        assert.equal(r.ref, "C-0101");
        assert.equal(r.notaVoz, `Nota escrita. ${TRANSCRITO} Ligar sexta.`);
        assert.equal(r.nota, undefined, "ditada: vai como nota por voz");
        assert.equal(quantos("crmNotaVoz"), nN, "vai no crmRegistar, não num pedido à parte");
        await semDeslize(page, "nota");
      });
    } finally {
      await browser.close();
    }
  });
}

// ── 07/12: fechar a venda durante a chamada (CRM_VENDA.js) ─────────────────────────────────

for (const ecra of ECRAS) {
  test(`venda na chamada · ${ecra.nome}`, async (t) => {
    const browser = await ecra.motor.launch();
    const ctx = await browser.newContext(ecra.ctx);
    const page = soVisiveis(await ctx.newPage());
    const foto = async (nome, inteira = true) => CAPTURAS && page.screenshot({ path: `${CAPTURAS}/${ecra.nome}-venda-${nome}.png`, fullPage: inteira });
    const v = () => page.getByTestId("venda");
    try {
      modo = "ligado";
      falhas = 0;
      ligadosHoje.clear();
      feitasBack.clear();
      vendas.clear();
      Object.assign(vendaCtl, { aprovar: false, pagar: false, n: 0 });
      await page.goto(`${BASE}/assistente`);
      await page.evaluate(() => sessionStorage.clear());
      await page.reload();
      await page.getByTestId("codigo").fill(CODIGO);
      await page.getByTestId("entrar").click();
      assert.equal(await (await proxima(page)).getAttribute("data-ref"), "C-0101");

      await t.test("Comprou → transfer do aeroporto ao preço da tabela → link → WhatsApp → «✅ Pago» sozinho", async () => {
        assert.equal(await page.getByTestId("fechar-venda-abrir").count(), 0, "sem resultado não há venda");
        await page.getByTestId("resultado-COMPROU").click();
        await page.getByTestId("fechar-venda-abrir").click();
        await v().getByTestId("venda-modo-completo").click();
        await v().getByTestId("servico-TRANSFER").click();
        assert.ok(recebidos.some((r) => r.action === "crmVendaServicos" && r.ref === "C-0101")); // 22/12: também se prepara o do seguinte
        await v().getByTestId("pastilha-aeroporto-origem").click();
        await v().getByTestId("lugar-destino").fill("Hotel Avenida Palace, Lisboa");
        assert.match(await v().getByTestId("venda-sentido").innerText(), /hegada/);
        await v().getByTestId("venda-data").fill(amanhaLisboa());
        await v().getByTestId("venda-hora").selectOption("10:30");
        await v().getByTestId("venda-voo").fill("tp1351");
        await v().getByTestId("venda-pessoas-mais").click();
        await v().getByTestId("venda-malas-mais").click();
        await v().getByTestId("venda-criancas-mais").click();
        await page.waitForFunction(() => document.querySelector('[data-testid="venda-preco"]')?.value === "22", null, { timeout: 5000 });
        assert.match(await v().getByTestId("venda-tabela").innerText(), /22,00 €/);
        assert.equal(await v().getByTestId("venda-aviso-aprovacao").count(), 0, "preço da tabela: sem grupo");
        await semDeslize(page, "venda");
        await foto("1-formulario");
        await v().getByTestId("venda-confirmar").click();
        // 08/12: aprovada pela tabela → o link é pedido sozinho (sem carregar em «Gerar link»)
        await v().getByTestId("venda-link").waitFor();
        const c = ultimo("crmVendaCriar");
        assert.equal(c._metodo, "POST");
        assert.deepEqual(
          { ref: c.ref, servico: c.servico, sentido: c.sentido, preco: c.preco, pessoas: c.pessoas, malas: c.malasGrandes, criancas: c.criancas, voo: c.voo, nome: c.nome, origem: c.origem?.texto, destino: c.destino?.texto },
          { ref: "C-0101", servico: "TRANSFER", sentido: "chegada", preco: 22, pessoas: 2, malas: 1, criancas: [5], voo: "TP1351", nome: "Marta Ribeiro Lopes", origem: "Aeroporto de Lisboa", destino: "Hotel Avenida Palace, Lisboa" },
        );
        assert.equal(ultimo("crmVendaLink").venda, "V-0001", "o link foi pedido sozinho");
        assert.match(await v().getByTestId("venda-link").inputValue(), /^https:\/\/checkout\.stripe\.com\//);
        assert.match(await v().getByTestId("venda-estado").innerText(), /À espera do pagamento/);
        await v().getByTestId("venda-enviar").click();
        await v().getByTestId("venda-envio").waitFor();
        assert.match(await v().getByTestId("venda-envio").innerText(), /Enviado pelo WhatsApp/);
        assert.equal(ultimo("crmVendaEnviar").venda, "V-0001");
        await foto("2-a-espera");
        vendaCtl.pagar = true;
        await v().getByTestId("venda-pago").waitFor({ timeout: 15_000 });
        assert.match(await v().getByTestId("venda-pago").innerText(), /✅ Pago/);
        await foto("3-pago");
        vendaCtl.pagar = false;
      });

      await t.test("«+ Novo cliente» → passeio com desconto acima do máximo → grupo HUB Preços → aprovada", async () => {
        await page.getByTestId("novo-cliente-abrir-principal").click();
        await page.getByTestId("novo-cliente").waitFor();
        assert.ok(await page.getByTestId("novo-criar").isDisabled());
        await page.getByTestId("novo-nome").fill("Oliver Grant");
        await page.getByTestId("novo-telefone").fill("+44 7700 900123");
        assert.equal(await page.getByTestId("novo-lingua-EN").getAttribute("aria-pressed"), "true", "a língua pelo indicativo");
        await page.getByTestId("novo-criar").click();
        await v().waitFor();
        const n = ultimo("crmNovoCliente");
        assert.deepEqual({ nome: n.nome, telefone: n.telefone, lingua: n.lingua }, { nome: "Oliver Grant", telefone: "+447700900123", lingua: "EN" });
        await v().getByTestId("venda-modo-completo").click();
        await v().getByTestId("servico-TOUR").click();
        assert.equal(await v().getByTestId("venda-nome").inputValue(), "Oliver Grant");
        await v().getByTestId("lugar-origem").fill("Hotel Tivoli, Lisboa");
        await v().getByTestId("lugar-destino").fill("Palácio da Pena, Sintra");
        await v().getByTestId("venda-data").fill(amanhaLisboa());
        await v().getByTestId("venda-hora").selectOption("09:00");
        await page.waitForFunction(() => document.querySelector('[data-testid="venda-preco"]')?.value === "120", null, { timeout: 5000 });
        await v().getByTestId("venda-preco").fill("90");
        await v().getByTestId("venda-aviso-aprovacao").waitFor();
        assert.match(await v().getByTestId("venda-desconto").innerText(), /25 %/);
        assert.match(await v().getByTestId("venda-confirmar").innerText(), /Pedir aprovação/);
        await v().getByTestId("venda-confirmar").click();
        await v().getByTestId("venda-estado").waitFor();
        assert.match(await v().getByTestId("venda-estado").innerText(), /aprovação do grupo/);
        const c = ultimo("crmVendaCriar");
        assert.deepEqual({ ref: c.ref, telefone: c.telefone, lingua: c.lingua, preco: c.preco }, { ref: "C-0999", telefone: "+447700900123", lingua: "EN", preco: 90 });
        assert.equal(await v().getByTestId("venda-gerar-link").count(), 0, "o link só sai depois de aprovado");
        vendaCtl.aprovar = true;
        await v().getByTestId("venda-link").waitFor({ timeout: 15_000 });   // 08/12: aprovada pelo grupo → o link aparece sozinho
        vendaCtl.aprovar = false;
        await semDeslize(page, "venda aprovada");
        await v().getByTestId("venda-fechar").click();
        await proxima(page);
      });

      await t.test("ensaio: aviso, nada criado; «Simular … (ensaio)» mostra o caminho todo", async () => {
        modo = "ensaio";
        const antes = vendas.size;
        await page.getByTestId("novo-cliente-abrir-principal").click();
        await page.getByTestId("novo-nome").fill("Ana Teste");
        // 20/12: a sugestão usa a tabela do backend (já não a lista curta): +55 português, América Latina espanhol, +212 francês
        for (const [tel, L] of [["+55 11 91234 5678", "PT"], ["+52 55 1234 5678", "ES"], ["+212 612 345 678", "FR"], ["+49 151 2345 6789", "EN"]]) {
          await page.getByTestId("novo-telefone").fill(tel);
          assert.equal(await page.getByTestId(`novo-lingua-${L}`).getAttribute("aria-pressed"), "true", `${tel} → ${L}`);
        }
        // a assistente continua a poder trocar no botão, e a escolha fica mesmo que o número mude
        await page.getByTestId("novo-lingua-IT").click();
        await page.getByTestId("novo-telefone").fill("+52 55 1234 5678");
        assert.equal(await page.getByTestId("novo-lingua-IT").getAttribute("aria-pressed"), "true", "a escolha à mão manda");
        await page.getByTestId("novo-lingua-PT").click();
        await page.getByTestId("novo-telefone").fill("+351 912 345 678");
        assert.equal(await page.getByTestId("novo-lingua-PT").getAttribute("aria-pressed"), "true");
        await page.getByTestId("novo-criar").click();
        await v().getByTestId("venda-ensaio").waitFor();
        await v().getByTestId("venda-modo-completo").click();
        await v().getByTestId("servico-TOUR").click();
        await v().getByTestId("lugar-origem").fill("Hotel Tivoli, Lisboa");
        await v().getByTestId("lugar-destino").fill("Cascais");
        await v().getByTestId("venda-data").fill(amanhaLisboa());
        await v().getByTestId("venda-hora").selectOption("14:00");
        await page.waitForFunction(() => document.querySelector('[data-testid="venda-preco"]')?.value === "120", null, { timeout: 5000 });
        await v().getByTestId("venda-confirmar").click();
        await v().getByTestId("venda-gerar-link").click();
        await v().getByTestId("venda-link-ensaio").waitFor();
        assert.equal(await v().getByTestId("venda-link").count(), 0, "em ensaio não há link");
        await v().getByTestId("venda-enviar").click();
        await v().getByTestId("venda-envio").waitFor();
        assert.match(await v().getByTestId("venda-envio").innerText(), /Ensaio: a mensagem não foi enviada/);
        await v().getByTestId("venda-simular-pago").click();
        assert.match(await v().getByTestId("venda-pago").innerText(), /Ensaio: nada foi cobrado/);
        assert.equal(vendas.size, antes, "nada criado no backend");
        assert.equal(recebidos.filter((r) => r.action === "crmVendaEstado" && r.venda === "ENSAIO").length, 0, "em ensaio não pergunta o estado");
        modo = "ligado";
      });
    } finally {
      await browser.close();
    }
  });
}

// ── 14/12: o ORÇAMENTO RÁPIDO (desenho v2) ────────────────────────────────────────────────
// A IA (vendaMelhorar / vendaTraduzir) e o link do site (crmLinkCriar) correm na rota do site com chaves que o ensaio não tem:
// aqui são simulados no browser (page.route), para ver o ecrã todo. O resto vai ao backend falso, como nos outros testes.

for (const ecra of ECRAS) {
  test(`orçamento rápido · ${ecra.nome}`, async (t) => {
    const browser = await ecra.motor.launch();
    const ctx = await browser.newContext(ecra.ctx);
    const page = soVisiveis(await ctx.newPage());
    const foto = async (nome) => CAPTURAS && page.screenshot({ path: `${CAPTURAS}/${ecra.nome}-rapido-${nome}.png`, fullPage: true });
    const v = () => page.getByTestId("venda");
    const ia = { pedidos: [], melhorar: null, traduzir: null, link: null };
    await page.route("**/api/assistente", async (route) => {
      const p = JSON.parse(route.request().postData() || "{}");
      const resp = p.action === "vendaMelhorar" ? ia.melhorar : p.action === "vendaTraduzir" ? ia.traduzir : p.action === "crmLinkCriar" ? ia.link : p.action === "crmLinkPago" ? { ok: true, pago: false, estado: "open" } : undefined;
      if (resp === undefined) return route.continue();
      ia.pedidos.push(p);
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(typeof resp === "function" ? await resp(p) : resp) });
    });
    const ultimoIA = (a) => [...ia.pedidos].reverse().find((x) => x.action === a);
    try {
      modo = "ligado";
      falhas = 0;
      ligadosHoje.clear();
      feitasBack.clear();
      vendas.clear();
      Object.assign(vendaCtl, { aprovar: false, pagar: false, n: 0, bilhete: true, passe: true });
      await page.goto(`${BASE}/assistente`);
      await page.evaluate(() => sessionStorage.clear());
      await page.reload();
      await page.getByTestId("codigo").fill(CODIGO);
      await page.getByTestId("entrar").click();
      await proxima(page);
      await page.getByTestId("resultado-COMPROU").click();
      await page.getByTestId("fechar-venda-abrir").click();
      await v().getByTestId("rapido").waitFor();

      await t.test("15/12: sem o De e o Para, o «Melhorar» fica parado («Escolha primeiro o De e o Para»)", async () => {
        await v().getByTestId("rapido-nota").fill("hotel perto do rossio, vem a um casamento");
        await v().getByTestId("rapido-nota-ok").waitFor();
        const b = v().getByTestId("rapido-melhorar");
        assert.ok(await b.isDisabled());
        assert.equal((await b.innerText()).trim(), "Escolha primeiro o De e o Para");
        await b.click({ force: true });
        assert.equal(ia.pedidos.filter((p) => p.action === "vendaMelhorar").length, 0, "nada vai à IA");
        await v().getByTestId("rapido-nota").fill("");
      });

      await t.test("De / Para: o Google sempre à vista, botões com os preços da tabela (Sedan); hora de 5 em 5 min", async () => {
        assert.equal(await v().getByTestId("venda-modo-rapido").getAttribute("aria-pressed"), "true", "começa no Rápido");
        assert.equal(await v().getByTestId("lugar-origem").count(), 1);
        assert.equal(await v().getByTestId("lugar-destino").count(), 1);
        const precos = [];
        for (const z of ["LISBOA", "SINTRA", "CASCAIS", "CAPARICA"]) precos.push(await v().getByTestId(`rapido-preco-${z}`).innerText());
        assert.deepEqual(precos, ["22 €", "35 €", "35 €", "42 €"]);
        await v().getByTestId("rapido-de-AERO").click();
        await v().getByTestId("rapido-para-LISBOA").click();
        assert.equal(await v().getByTestId("lugar-origem").inputValue(), "Aeroporto de Lisboa");
        assert.equal(await v().getByTestId("lugar-destino").inputValue(), "Lisboa");
        await v().getByTestId("rapido-amanha").click();
        const horas = await v().getByTestId("rapido-hora").locator("option").allInnerTexts();
        assert.equal(horas.length, 289, "—:— + 288 horas");
        assert.ok(horas.slice(1).every((h) => /^\d{2}:[0-5][05]$/.test(h)), "só de 5 em 5 minutos");
        await v().getByTestId("rapido-hora").selectOption("10:30");
        await page.waitForFunction(() => /22,00/.test(document.querySelector('[data-testid="rapido-valor"]')?.textContent || ""), null, { timeout: 5000 });
        assert.match(await v().getByTestId("rapido-carro").innerText(), /Um carro/);
        await v().getByTestId("rapido-desconto-10").click();
        await page.waitForFunction(() => /19,80/.test(document.querySelector('[data-testid="rapido-valor"]')?.textContent || ""), null, { timeout: 5000 });
        assert.match(await v().getByTestId("rapido-tabela").innerText(), /22,00 €/, "o riscado é o preço da tabela");
        await semDeslize(page, "orçamento rápido");
        await foto("1-rota-preco");
      });

      await t.test("o vigia trava a nota dela, em português simples, e o botão fica parado", async () => {
        await v().getByTestId("rapido-nota").fill("Cliente simpático. O motorista espera 60 minutos com uma placa, custa 35 euros.");
        const avisos = await v().getByTestId("rapido-avisos").innerText();
        for (const a of [/tire o preço da nota/, /tire os minutos de espera/, /tire a placa/, /tire o que observou sobre a pessoa/]) assert.match(avisos, a);
        assert.ok(await v().getByTestId("rapido-gerar").isDisabled());
        assert.match(await v().getByTestId("rapido-gerar").innerText(), /Corrija a nota para enviar/);
        assert.equal(ia.pedidos.length, 0, "uma nota com avisos nem vai à IA");
        await foto("2-vigia");
      });

      await t.test("Melhorar → sugestão → «Usar»; língua EN → a tradução que o cliente vai ver", async () => {
        const SUG = "Do aeroporto à porta do seu hotel, junto ao Rossio: o transporte fica tratado para que o dia do casamento comece sem preocupações.";
        const EN = "From the airport to the door of your hotel, near Rossio: your transport is taken care of so that your wedding day starts without worries.";
        ia.melhorar = { ok: true, texto: SUG, daIA: true, sugestao: SUG, motivos: [], avisos: [], ms: 600 };
        const VOLTA = "Do aeroporto à porta do seu hotel, junto ao Rossio: o seu transporte está tratado para que o dia do casamento comece sem preocupações.";
        ia.traduzir = { ok: true, texto: EN, daIA: true, sugestao: EN, deVolta: VOLTA, motivos: [], avisos: [], ms: 1100 };
        await v().getByTestId("rapido-nota").fill("hotel bonito perto do rossio, vai a um casamento");
        await v().getByTestId("rapido-nota-ok").waitFor();
        assert.equal(await v().getByTestId("rapido-lingua-PT").getAttribute("aria-pressed"), "true", "a Marta é PT");
        await v().getByTestId("rapido-melhorar").click();
        await v().getByTestId("rapido-sugestao").waitFor();
        const m = ultimoIA("vendaMelhorar");
        assert.equal(m.passeIA, "passe-falso-e2e", "a IA leva o passe");
        assert.deepEqual(Object.keys(m.viagem).sort(), ["categoria", "dataHora", "destino", "lingua", "origem", "pessoas"], "a viagem sem nome, telefone nem preço");
        assert.equal(m.viagem.categoria, "um carro (até 4 pessoas e 4 malas)");
        assert.ok(!JSON.stringify(m).includes("Marta"), "sem o nome do cliente");
        await v().getByTestId("rapido-usar").click();
        assert.equal(await v().getByTestId("rapido-nota").inputValue(), SUG);
        await v().getByTestId("rapido-lingua-EN").click();
        await v().getByTestId("rapido-traducao").waitFor({ timeout: 5000 });
        assert.match(await v().getByTestId("rapido-traducao").innerText(), /your wedding day/);
        assert.match(await v().getByTestId("rapido-traducao").innerText(), /Tradução verificada/);
        assert.equal(ultimoIA("vendaTraduzir").lingua, "EN");
        assert.equal(ultimoIA("vendaTraduzir").nota, SUG, "traduz o texto que está no ecrã (a sugestão que ela usou)");
        // 15/12: a tradução de volta à vista, para ela confirmar o sentido
        const volta = v().getByTestId("rapido-volta");
        assert.match(await volta.innerText(), /O cliente vai ler isto \(em português\):/);
        assert.match(await volta.innerText(), /comece sem preocupações/);
        assert.match(await v().getByTestId("rapido-gerar").innerText(), /^Gerar o link/);
        await foto("3-nota-traducao");
      });

      await t.test("tradução recusada: a nota não vai, a assistente é avisada, o orçamento segue", async () => {
        ia.traduzir = { ok: true, texto: "", daIA: false, sugestao: "", motivos: ["palavra:garantido"], avisos: [], aviso: "A nota não foi traduzida…", ms: 900 };
        await v().getByTestId("rapido-lingua-IT").click();
        await v().getByTestId("rapido-sem-traducao").waitFor({ timeout: 5000 });
        assert.match(await v().getByTestId("rapido-gerar").innerText(), /sem a nota/);
        assert.ok(!(await v().getByTestId("rapido-gerar").isDisabled()), "o orçamento não fica preso");
        await foto("4-sem-traducao");
        ia.traduzir = { ok: true, texto: "From the airport to your hotel, your transport is taken care of.", daIA: true, sugestao: "x", motivos: [], avisos: [], ms: 900 };
        await v().getByTestId("rapido-lingua-EN").click();
        await v().getByTestId("rapido-traducao").waitFor({ timeout: 5000 });
      });

      await t.test("15/12: o texto muda enquanto a tradução vem a caminho → a tradução velha não aparece; refaz-se a do texto novo", async () => {
        const A = "hotel perto do rossio, vem a um casamento", B = "O transporte do aeroporto ao hotel junto ao Rossio fica tratado.";
        ia.traduzir = async (p) => {
          if (p.nota === A) {
            await new Promise((r) => setTimeout(r, 700));
            return { ok: true, texto: "OLD translation of the first note", daIA: true, sugestao: "x", deVolta: "velha", motivos: [], avisos: [], ms: 700 };
          }
          return { ok: true, texto: "From the airport to your hotel, your transport is taken care of.", daIA: true, sugestao: "x", deVolta: "Do aeroporto ao seu hotel, o seu transporte está tratado.", motivos: [], avisos: [], ms: 300 };
        };
        await v().getByTestId("rapido-nota").fill(A);
        await v().getByTestId("rapido-a-traduzir").waitFor({ timeout: 5000 });
        await v().getByTestId("rapido-nota").fill(B);
        // a resposta de A chega antes de o pedido de B sair: não pode aparecer
        await page.waitForTimeout(900);
        assert.ok(!/OLD translation/.test(await v().innerText()), "a tradução de A não aparece com o texto B");
        await page.waitForFunction(() => /your transport is taken care of/.test(document.querySelector('[data-testid="rapido-traducao"]')?.textContent || ""), null, { timeout: 5000 });
        assert.equal(ultimoIA("vendaTraduzir").nota, B);
        // volta ao texto do teste seguinte (a sugestão), com a tradução dele
        await v().getByTestId("rapido-nota").fill("Do aeroporto à porta do seu hotel, junto ao Rossio: o transporte fica tratado para que o dia do casamento comece sem preocupações.");
        await v().getByTestId("rapido-traducao").waitFor({ timeout: 5000 });
      });

      await t.test("4 pessoas: o preço da tabela, sem bloquear; mais de 4 → não cabe, vai ao HUB Preços", async () => {
        for (let i = 0; i < 3; i++) await v().getByTestId("rapido-pessoas-mais").click();
        assert.match(await v().getByTestId("rapido-carro").innerText(), /4 pessoas/);
        assert.equal(await v().getByTestId("rapido-preco-LISBOA").innerText(), "22 €");
        await page.waitForFunction(() => !document.querySelector('[data-testid="rapido-gerar"]')?.disabled, null, { timeout: 5000 }); // 4 pessoas não bloqueia (22/12: espera pelo preço)
        await v().getByTestId("rapido-pessoas-mais").click();
        assert.match(await v().getByTestId("rapido-carro").innerText(), /não cabe num carro/);
        assert.equal(await v().getByTestId("rapido-preco-LISBOA").innerText(), "pede preço");
        await v().getByTestId("rapido-grupo").waitFor();
        await foto("5-mpv-grupo");
        for (let i = 0; i < 3; i++) await v().getByTestId("rapido-pessoas-menos").click();
        await page.waitForFunction(() => /19,80/.test(document.querySelector('[data-testid="rapido-valor"]')?.textContent || ""), null, { timeout: 5000 });
      });

      await t.test("Gerar o link: a venda ao preço com desconto; a nota (PT + tradução) vai com o link", async () => {
        ia.link = { ok: true, url: "https://hubtransfer.pt/p/ABCDEF", curto: "ABCDEF", sessao: "cs_test_rapido", expiraEm: "2026-12-15 23:59", total: 19.8, nota: "foi" };
        await v().getByTestId("rapido-gerar").click();
        await v().getByTestId("venda-link").waitFor({ timeout: 10_000 });
        const c = ultimo("crmVendaCriar");
        assert.deepEqual({ servico: c.servico, sentido: c.sentido, preco: c.preco, pessoas: c.pessoas, hora: c.hora, origem: c.origem?.texto, destino: c.destino?.texto }, { servico: "TRANSFER", sentido: "chegada", preco: 19.8, pessoas: 2, hora: "10:30", origem: "Aeroporto de Lisboa", destino: "Lisboa" });
        assert.equal(c.passeIA, undefined, "o passe da IA não vai ao HUB-Central");
        const l = ultimoIA("crmLinkCriar");
        assert.equal(l.bilhete, "bilhete-falso-e2e");
        assert.match(l.nota, /junto ao Rossio/);
        assert.match(l.notaCliente, /your transport is taken care of/);
        assert.equal(await v().getByTestId("venda-link").inputValue(), "https://hubtransfer.pt/p/ABCDEF");
        await foto("6-link");
      });
    } finally {
      Object.assign(vendaCtl, { bilhete: false, passe: false });
      await browser.close();
    }
  });
}

// ── 15/12: «Fazer orçamento» a um cliente da fila (pedido do Junior) ──────────────────────────
// Na lista e no cartão: abre o «Fechar a venda» (Rápido) desse cliente, sem marcar resultado e sem largar a chamada. Chegou e não
// tem a volta → De = o hotel onde o deixámos, Para = Aeroporto, as pessoas da chegada. Já tem a volta → em branco + o aviso.

for (const ecra of ECRAS) {
  test(`fazer orçamento a um cliente da fila · ${ecra.nome}`, async (t) => {
    const browser = await ecra.motor.launch();
    const ctx = await browser.newContext(ecra.ctx);
    const page = soVisiveis(await ctx.newPage());
    const foto = async (nome) => CAPTURAS && page.screenshot({ path: `${CAPTURAS}/${ecra.nome}-orcamento-${nome}.png`, fullPage: true });
    const o = () => page.getByTestId("orcamento-cliente");
    try {
      modo = "ligado";
      falhas = 0;
      ligadosHoje.clear();
      feitasBack.clear();
      vendas.clear();
      const desde = recebidos.length;
      await page.goto(`${BASE}/assistente`);
      await page.evaluate(() => sessionStorage.clear());
      await page.reload();
      await page.getByTestId("codigo").fill(CODIGO);
      await page.getByTestId("entrar").click();
      await proxima(page);

      await t.test("na lista: cada cliente tem «Fazer orçamento»; abre o cartão com o orçamento já preenchido (a volta)", async () => {
        await page.getByTestId("ver-lista").click();
        await page.getByTestId("lista").waitFor();
        assert.equal(await page.getByTestId("lista").getByTestId("fazer-orcamento").count(), 4, "um por cliente");
        const marta = page.locator('[data-testid="item-lista"][data-ref="C-0101"]');
        assert.equal(limpo(await marta.getByTestId("fazer-orcamento").innerText()), "Fazer orçamento");
        const fr = page.locator('[data-testid="item-lista"][data-ref="C-0104"]');
        assert.equal(limpo(await fr.getByTestId("ja-tem").innerText()), "Já tem a volta: 30/11 às 07:15", "o aviso também na lista");
        await foto("1-lista");
        const antes = recebidos.filter((r) => r.action === "crmRegistar").length;
        await marta.getByTestId("fazer-orcamento").click();
        await page.locator('[data-testid="proxima"][data-ref="C-0101"]').waitFor();
        await o().getByTestId("rapido").waitFor();
        assert.equal(await o().getByTestId("venda-modo-rapido").getAttribute("aria-pressed"), "true", "abre no Rápido");
        assert.equal(await o().getByTestId("lugar-origem").inputValue(), "Hotel Avenida Palace, Rua 1.º de Dezembro 123, Lisboa", "De = onde o deixámos");
        assert.equal(await o().getByTestId("lugar-destino").inputValue(), "Aeroporto de Lisboa", "Para = Aeroporto");
        assert.equal(await o().getByTestId("rapido-para-AERO").getAttribute("aria-pressed"), "true");
        assert.equal(await o().getByTestId("rapido-pessoas").innerText(), "2", "as pessoas da chegada");
        assert.equal(await o().getByTestId("rapido-hora").inputValue(), "", "o dia e a hora ficam para a assistente");
        // 22/12: o CRM prepara também o cliente seguinte (C-0102): o pedido dele pode chegar depois do da Marta
        assert.ok(recebidos.slice(desde).some((r) => r.action === "crmVendaServicos" && r.ref === "C-0101"), "os serviços pedem-se para a cliente aberta");
        assert.equal(recebidos.filter((r) => r.action === "crmRegistar").length, antes, "não marca resultado nenhum");
        assert.equal(await page.getByTestId("fechar-venda-abrir").count(), 0, "o resultado continua à parte, por marcar");
        assert.equal(await page.getByTestId("ligar").getAttribute("href"), "tel:+351910000101", "o «Ligar» continua lá");
        if (CAPTURAS) {
          await page.waitForTimeout(1200); // a entrada do cartão acaba (a captura sai desbotada a meio dela)
          const cartao = page.getByTestId("proxima");
          await cartao.locator("> div").first().screenshot({ path: `${CAPTURAS}/${ecra.nome}-orcamento-2a-cartao.png` });
          await o().screenshot({ path: `${CAPTURAS}/${ecra.nome}-orcamento-2b-preenchido.png` });
        }
      });

      await t.test("a assistente muda tudo; o resultado marca-se à parte com o orçamento aberto", async () => {
        // só falta o dia e a hora da volta: com eles, o preço da tabela (hotel em Lisboa → aeroporto, 2 pessoas)
        await o().getByTestId("rapido-amanha").click();
        await o().getByTestId("rapido-hora").selectOption("10:30");
        await page.waitForFunction(() => /22,00/.test(document.querySelector('[data-testid="orcamento-cliente"] [data-testid="rapido-valor"]')?.textContent || ""), null, { timeout: 8000 });
        if (CAPTURAS) await o().screenshot({ path: `${CAPTURAS}/${ecra.nome}-orcamento-3-com-hora.png` });
        await o().getByTestId("rapido-pessoas-mais").click();
        assert.equal(await o().getByTestId("rapido-pessoas").innerText(), "3");
        await o().getByTestId("rapido-de-AERO").click();
        assert.equal(await o().getByTestId("lugar-origem").inputValue(), "Aeroporto de Lisboa");
        await page.getByTestId("resultado-INTERESSADO").click();
        await page.getByTestId("fechar-venda-abrir").waitFor();
        await o().getByTestId("rapido").waitFor();
      });

      await t.test("no cartão: o botão abre e fecha o orçamento; quem já tem a volta → em branco e o aviso", async () => {
        await escolherNaLista(page, "C-0104");
        assert.ok(!(await o().isVisible()), "escolher o cliente na lista não abre o orçamento");
        assert.equal(limpo(await page.getByTestId("volta-reservada").innerText()), "Já tem a volta: 30/11 às 07:15");
        const b = page.getByTestId("proxima").getByTestId("fazer-orcamento");
        assert.equal(await b.getAttribute("aria-expanded"), "false");
        await b.click();
        await o().getByTestId("rapido").waitFor();
        assert.equal(await o().getByTestId("lugar-origem").inputValue(), "", "não sugere a volta");
        assert.equal(await o().getByTestId("lugar-destino").inputValue(), "");
        assert.equal(await o().getByTestId("rapido-pessoas").innerText(), "1");
        assert.equal(limpo(await b.innerText()), "Fechar o orçamento");
        await b.click();
        assert.ok(!(await o().isVisible()));

        // partiu (a última viagem é a partida) → em branco também
        await escolherNaLista(page, "C-0102");
        await page.getByTestId("proxima").getByTestId("fazer-orcamento").click();
        await o().getByTestId("rapido").waitFor();
        assert.equal(await o().getByTestId("lugar-destino").inputValue(), "");
        assert.ok(recebidos.some((r) => r.action === "crmVendaServicos" && r.ref === "C-0102"));
      });
    } finally {
      await browser.close();
    }
  });
}

// ── 16/12: «Pedir avaliação no Google» e «Cliente avaliou» no cartão (pedido do Junior) ────────────────────
// Um toque e envia (crmGooglePedir / crmGoogleAvaliou: o backend escreve e envia as mensagens). Depois do 1: «⭐ Avaliação pedida» + a hora,
// o botão 1 bloqueado («enviar outra vez» pede confirmação) e o 2 à vista. Depois do 2: «✅ Avaliou no Google» e nada mais.
// Nota < 5: o botão 1 apagado com «Trate primeiro do que correu mal», que a assistente pode ativar. Os dois contadores do dia.

for (const ecra of ECRAS) {
  test(`avaliação no Google pelo cartão · ${ecra.nome}`, async (t) => {
    const browser = await ecra.motor.launch();
    const ctx = await browser.newContext(ecra.ctx);
    const page = soVisiveis(await ctx.newPage());
    const foto = async (nome, alvo) => CAPTURAS && (alvo || page).screenshot({ path: `${CAPTURAS}/${ecra.nome}-google-${nome}.png`, ...(alvo ? {} : { fullPage: true }) });
    const cartao = () => page.getByTestId("proxima");
    const g = (id) => cartao().getByTestId(id);
    // 22/12: os números do dia estão na lista (o início). Com um cartão aberto: volta à lista, lê, e abre outra vez o mesmo cliente
    const cont = async () => {
      const ref = (await cartao().count()) ? await cartao().getAttribute("data-ref") : "";
      if (ref) await page.getByTestId("ver-lista").click();
      await verMais(page);
      const n = [await page.getByTestId("cont-google-pedidas").innerText(), await page.getByTestId("cont-google-feitas").innerText()];
      if (ref) {
        await page.locator(`[data-testid="item-lista"][data-ref="${ref}"]`).getByTestId("abrir-cliente").click();
        await cartao().waitFor();
      }
      return n;
    };
    const quantos = (accao) => recebidos.filter((r) => r.action === accao).length;
    try {
      modo = "ligado";
      comResumo = false;
      falhas = 0;
      ligadosHoje.clear();
      feitasBack.clear();
      googleBack.clear();
      googleEventos.length = 0;
      Object.assign(googleCont, { pedidas: 0, feitas: 0 });
      await page.goto(`${BASE}/assistente`);
      await page.evaluate(() => sessionStorage.clear());
      await page.reload();
      await page.getByTestId("codigo").fill(CODIGO);
      await page.getByTestId("entrar").click();
      await proxima(page);

      await t.test("nota 5: um toque → «Enviado ✓», «⭐ Avaliação pedida» com a hora, o botão 1 bloqueado e o «Cliente avaliou»", async () => {
        assert.equal(await cartao().getAttribute("data-ref"), "C-0101");
        assert.deepEqual(await cont(), ["0", "0"]);
        await page.getByTestId("ver-lista").click();
        assert.equal(await page.getByTestId("progresso").getByText("avaliações pedidas").count(), 1);
        assert.equal(await page.getByTestId("progresso").getByText("avaliações feitas").count(), 1);
        await escolherNaLista(page, "C-0101");
        assert.equal(limpo(await g("google-pedir").innerText()), "Pedir avaliação no Google");
        assert.ok(await g("google-pedir").isEnabled());
        for (const id of ["google-avaliou", "google-estado", "google-nota-baixa", "google-outra-vez"]) assert.equal(await g(id).count(), 0, id);
        // ao lado de «Fazer orçamento»
        const [orc, ped] = [await g("fazer-orcamento").boundingBox(), await g("google-pedir").boundingBox()];
        assert.ok(ped.y > orc.y && ped.y - (orc.y + orc.height) < 24, "logo abaixo do «Fazer orçamento»");
        if (ecra.nome === "iphone") assert.ok(ped.width >= 300, `botão estreito: ${ped.width}`);
        await g("google-pedir").click();
        await g("google-envio").waitFor();
        assert.equal(limpo(await g("google-envio").innerText()), "Enviado ✓");
        const p = ultimo("crmGooglePedir");
        assert.deepEqual({ ref: p.ref, cracha: p.cracha, outraVez: p.outraVez, apesarNota: p.apesarNota }, { ref: "C-0101", cracha: CRACHA, outraVez: undefined, apesarNota: undefined });
        assert.equal(await g("google-estado").getAttribute("data-fase"), "pedida");
        assert.equal(limpo(await g("google-estado").innerText()), "⭐ Avaliação pedida · 27/11 às 10:20");
        assert.ok(await g("google-pedir").isDisabled(), "não envia duas vezes");
        assert.ok(await g("google-avaliou").isEnabled());
        assert.deepEqual(await cont(), ["1", "0"]);
        await page.getByTestId("ver-lista").click();
        assert.match(limpo(await page.locator('[data-testid="item-lista"][data-ref="C-0101"]').getByTestId("google-estado").innerText()), /Avaliação pedida/, "a linha da lista também o diz logo");
        await escolherNaLista(page, "C-0101");
        await semDeslize(page, "google pedida");
        if (CAPTURAS) {
          await page.waitForTimeout(1200);
          await foto("1-pedida", cartao().locator("> div").first());
        }
      });

      await t.test("«enviar outra vez» pede confirmação; «Não» não envia; «Sim» envia com outraVez e não conta outra vez", async () => {
        const antes = quantos("crmGooglePedir");
        await g("google-outra-vez").click();
        await g("google-confirmar").waitFor();
        assert.match(await g("google-confirmar").innerText(), /Enviar o link outra vez\?/);
        if (CAPTURAS) await foto("2-confirmar", g("google"));
        await g("google-confirmar-nao").click();
        assert.equal(await g("google-confirmar").count(), 0);
        assert.equal(quantos("crmGooglePedir"), antes, "«Não» não envia nada");
        await g("google-outra-vez").click();
        await g("google-confirmar-sim").click();
        await page.waitForFunction(() => /10:21/.test(document.querySelector('[data-testid="proxima"] [data-testid="google-estado"]')?.textContent || ""));
        assert.equal(ultimo("crmGooglePedir").outraVez, true);
        assert.equal(quantos("crmGooglePedir"), antes + 1);
        assert.equal(limpo(await g("google-envio").innerText()), "Enviado ✓");
        assert.deepEqual(await cont(), ["1", "0"], "o «outra vez» não conta");
      });

      await t.test("«Cliente avaliou» → «✅ Avaliou no Google», os botões saem, conta; tudo no histórico", async () => {
        await g("google-avaliou").click();
        await page.waitForFunction(() => document.querySelector('[data-testid="proxima"] [data-testid="google-estado"]')?.getAttribute("data-fase") === "avaliou");
        assert.equal(ultimo("crmGoogleAvaliou").ref, "C-0101");
        assert.equal(limpo(await g("google-estado").innerText()), "✅ Avaliou no Google");
        assert.equal(limpo(await g("google-envio").innerText()), "Enviado ✓");
        for (const id of ["google-pedir", "google-avaliou", "google-outra-vez"]) assert.equal(await g(id).count(), 0, id);
        assert.deepEqual(await cont(), ["1", "1"]);
        await cartao().getByTestId("historico").locator("summary").click();
        await page.waitForFunction(() => /avaliou no Google/.test(document.querySelector('[data-testid="proxima"] [data-testid="historico"]')?.textContent || ""));
        const h = await g("historico").innerText();
        for (const r of ["Google pedido", "Google pedido outra vez", "avaliou no Google"]) assert.ok(h.includes(r), `no histórico: ${r}`);
        if (CAPTURAS) await foto("3-avaliou", cartao().locator("> div").first());
      });

      await t.test("nota 3: o botão apagado com «Trate primeiro do que correu mal»; ativado à mão envia (apesarNota)", async () => {
        await escolherNaLista(page, "C-0102");
        assert.ok(await g("google-pedir").isDisabled(), "apagado");
        assert.equal(limpo(await g("google-nota-baixa").innerText()), "Trate primeiro do que correu mal. Ativar o botão");
        if (CAPTURAS) await foto("4-nota-baixa", g("google"));
        await g("google-ativar").click();
        assert.ok(await g("google-pedir").isEnabled());
        assert.equal(await g("google-nota-baixa").count(), 0);
        await g("google-pedir").click();
        await g("google-envio").waitFor();
        assert.deepEqual({ ref: ultimo("crmGooglePedir").ref, apesarNota: ultimo("crmGooglePedir").apesarNota }, { ref: "C-0102", apesarNota: true });
        assert.equal(await g("google-estado").getAttribute("data-fase"), "pedida");
        assert.deepEqual(await cont(), ["2", "1"]);
      });

      await t.test("ensaio: nada sai, nada muda no cartão nem nos números", async () => {
        modo = "ensaio";
        try {
          await escolherNaLista(page, "C-0103");
          await g("google-pedir").click();
          await g("google-envio").waitFor();
          assert.equal(limpo(await g("google-envio").innerText()), "Ensaio: a mensagem não foi enviada.");
          assert.equal(await g("google-estado").count(), 0);
          assert.ok(await g("google-pedir").isEnabled());
          assert.deepEqual(await cont(), ["2", "1"]);
        } finally {
          modo = "ligado";
        }
      });

      await t.test("o estado vem do backend (o OK automático do cliente): na lista e no cartão; os números do backend", async () => {
        googleBack.set("C-0104", { pedidaEm: "2026-11-26 18:00", avaliouEm: "2026-11-27 09:05", vezes: 1 });
        googleCont.feitas++;
        comResumo = true;
        try {
          await page.reload();
          await page.getByTestId("lista").waitFor();
          // 22/12: ao recarregar aparece logo a lista guardada; os números do servidor chegam a seguir
          for (let i = 0; i < 40 && (await cont()).join() !== "2,2"; i++) await page.waitForTimeout(100);
          assert.deepEqual(await cont(), ["2", "2"], "os do backend (toda a equipa)");
          await page.getByTestId("lista").waitFor();
          const item = (ref) => page.locator(`[data-testid="item-lista"][data-ref="${ref}"]`).getByTestId("google-estado");
          assert.equal(limpo(await item("C-0101").innerText()), "✅ Avaliou no Google");
          assert.equal(limpo(await item("C-0102").innerText()), "⭐ Avaliação pedida · 27/11 às 10:20");
          assert.equal(await item("C-0103").count(), 0);
          assert.equal(limpo(await item("C-0104").innerText()), "✅ Avaliou no Google");
          await semDeslize(page, "lista com o Google");
          if (CAPTURAS) await foto("5-lista");
          await page.locator('[data-testid="item-lista"][data-ref="C-0104"]').getByTestId("abrir-cliente").click();
          await page.locator('[data-testid="proxima"][data-ref="C-0104"]').waitFor();
          assert.equal(limpo(await g("google-estado").innerText()), "✅ Avaliou no Google");
          assert.equal(await g("google").count(), 0, "sem botões: a mensagem 2 só sai uma vez");
        } finally {
          comResumo = false;
        }
      });

      await t.test("o servidor já tinha (outro aparelho): «Cliente avaliou» recusado → mostra o estado dele, sem contar", async () => {
        await escolherNaLista(page, "C-0102");
        // outro aparelho marcou entretanto
        googleBack.set("C-0102", { ...googleBack.get("C-0102"), avaliouEm: "2026-11-27 10:50" });
        await g("google-avaliou").click();
        await g("google-envio").waitFor();
        assert.equal(limpo(await g("google-envio").innerText()), "Este cliente já avaliou no Google.");
        assert.equal(await g("google-estado").getAttribute("data-fase"), "avaliou");
        assert.equal(await g("google-avaliou").count(), 0);
      });
    } finally {
      await browser.close();
    }
  });
}
