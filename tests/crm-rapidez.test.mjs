// 22/12: o CRM a responder na hora (src/lib/crm/rapidez.ts). Dados inventados; nada sai para a rede.
// Correr: node --import ./tests/apoio/resolver-ts.mjs --test tests/crm-rapidez.test.mjs
import "./apoio/rede-fechada.mjs";
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
const caixa = new Map();
globalThis.sessionStorage = { getItem: (k) => caixa.get(k) ?? null, setItem: (k, v) => caixa.set(k, String(v)), removeItem: (k) => caixa.delete(k) };
const R = await import("../src/lib/crm/rapidez.ts");
beforeEach(() => caixa.clear());

const cartao = { ref: "C-0101", nome: "Cliente Inventado", telefone: "351910000101", ultimaChamada: "", resultadoChamada: "", etiqueta: "QUENTE" };
const fila = (n = 1) => ({ ok: true, hoje: "2026-11-27", total: n, mostrados: n, foraDaFila: {}, clientes: Array.from({ length: n }, () => cartao) });
const item = (o = {}) => ({ chave: "chave-0001", quem: "Rita", cartao, resultado: "NAO_ATENDEU", corpo: { action: "crmRegistar", ref: "C-0101", resultado: "NAO_ATENDEU" }, em: "2026-11-27 10:00", estado: "a-guardar", saiuEm: 0, ...o });
const falha = (motivo) => Object.assign(new Error(motivo), { motivo });

test("a última lista: só da mesma sessão, do mesmo dia e com menos de 2 h", () => {
  R.guardarLista("cracha-a", "2026-11-27", null, fila(), 1000);
  assert.equal(R.lerLista("cracha-a", "2026-11-27", null, 2000).r.total, 1);
  assert.equal(R.lerLista("cracha-b", "2026-11-27", null, 2000), null, "outra sessão");
  assert.equal(R.lerLista("cracha-a", "2026-11-28", null, 2000), null, "outro dia");
  assert.equal(R.lerLista("cracha-a", "2026-11-27", "2026-11-26", 2000), null);
  assert.equal(R.lerLista("cracha-a", "2026-11-27", null, 1000 + R.LISTA_MAX_MS), null, "velha");
  R.guardarLista("cracha-b", "2026-11-27", null, fila(2), 3000);
  assert.equal(R.lerLista("cracha-a", "2026-11-27", null, 3001), null, "a sessão nova apaga as da outra");
  R.apagarListas();
  assert.equal(caixa.size, 0);
});

test("preparar e depois abrir é um só pedido; uma gravação deita fora o histórico preparado; uma falha não fica guardada", async () => {
  const pedidos = [];
  let falhar = false;
  const p = R.comPreparacao(async (c) => { pedidos.push(c.action + ":" + c.ref); if (falhar) throw falha("rede"); return { ok: true, n: pedidos.length }; });
  await p.preparar([[{ action: "crmCliente", ref: "C-1" }]]);
  assert.equal((await p.pedir({ action: "crmCliente", ref: "C-1" })).n, 1);
  assert.equal(pedidos.length, 1);
  await p.pedir({ action: "crmGooglePedir", ref: "C-1" });
  assert.equal((await p.pedir({ action: "crmCliente", ref: "C-1" })).n, 3, "lê outra vez");
  falhar = true;
  await p.preparar([[{ action: "crmCliente", ref: "C-2" }]]);
  falhar = false;
  assert.equal((await p.pedir({ action: "crmCliente", ref: "C-2" })).ok, true);
  await p.pedir({ action: "crmVendaCriar", ref: "C-1" });
  await p.pedir({ action: "crmVendaCriar", ref: "C-1" });
  assert.equal(pedidos.filter((x) => x === "crmVendaCriar:C-1").length, 2, "as gravações nunca vêm da memória");
});

/** Um servidor falso com relógio falso: «respostas» diz o que cada crmRegistar faz. */
function mundo(respostas, { x = item(), agora = 0 } = {}) {
  const m = { agora, pedidos: [], estados: [], gravadas: 0, horaGravada: "2026-11-27 10:01", x };
  const pedir = async (c) => {
    m.pedidos.push(c.action);
    if (c.action === "crmCliente") return { ok: true, cliente: { ...cartao, ...(m.gravadas ? { ultimaChamada: m.horaGravada, resultadoChamada: x.resultado } : {}) }, eventos: [] };
    const r = respostas.shift();
    if (r.grava) m.gravadas++;
    if (r.erro) throw falha(r.erro);
    return { ok: true, etiqueta: "QUENTE", avisos: [] };
  };
  m.correr = () => R.guardarChamada(x, { pedir, motivo: (e) => e.motivo, muda: (o) => m.estados.push(o.estado), agora: () => m.agora, esperar: async (ms) => { m.agora += ms; } });
  return m;
}

test("guardar: resposta boa → um pedido só", async () => {
  const m = mundo([{ grava: 1 }]);
  assert.equal((await m.correr()).ok, true);
  assert.deepEqual(m.pedidos, ["crmRegistar"]);
});
test("a resposta perdeu-se mas ficou gravado → confirma e NÃO grava duas vezes; só pergunta 20 s depois de ter saído", async () => {
  const m = mundo([{ grava: 1, erro: "tempo" }]);
  assert.equal((await m.correr()).ok, true);
  assert.deepEqual(m.pedidos, ["crmRegistar", "crmCliente"]);
  assert.equal(m.gravadas, 1);
  assert.equal(m.agora, R.FOLGA_ESCRITA_MS);
  assert.deepEqual(m.estados, ["a-guardar", "a-confirmar"]);
});
test("não ficou gravado → repete uma vez sozinha; à segunda falha, avisa", async () => {
  const m = mundo([{ erro: "rede" }, { grava: 1 }]);
  await m.correr();
  assert.deepEqual(m.pedidos, ["crmRegistar", "crmCliente", "crmRegistar"]);
  const n = mundo([{ erro: "rede" }, { erro: "rede" }]);
  await assert.rejects(n.correr(), /rede/);
  assert.equal(n.gravadas, 0);
});
test("recusa certa → não repete", async () => {
  const m = mundo([{ erro: "cliente_nao_encontrado" }]);
  await assert.rejects(m.correr(), /cliente_nao_encontrado/);
  assert.deepEqual(m.pedidos, ["crmRegistar"]);
});
test("a página foi recarregada a meio → primeiro confirma", async () => {
  const x = item({ saiuEm: 1000 }), m = mundo([], { x, agora: 3000 });
  m.gravadas = 1;
  assert.equal((await m.correr()).ok, true);
  assert.deepEqual(m.pedidos, ["crmCliente"]);
});
test("uma chamada antiga ou de outro resultado não conta como guardada", () => {
  const r = (o) => ({ ok: true, cliente: { ...cartao, ...o } });
  assert.equal(R.jaFicouGuardada(item(), r({ ultimaChamada: "2026-11-27 09:30", resultadoChamada: "NAO_ATENDEU" })), false);
  assert.equal(R.jaFicouGuardada(item(), r({ ultimaChamada: "2026-11-27 10:01", resultadoChamada: "COMPROU" })), false);
  assert.equal(R.jaFicouGuardada(item({ cartao: { ...cartao, ultimaChamada: "2026-11-27 09:58" } }), r({ ultimaChamada: "2026-11-27 09:58", resultadoChamada: "NAO_ATENDEU" })), false);
  assert.equal(R.jaFicouGuardada(item(), r({ ultimaChamada: "2026-11-27 10:00", resultadoChamada: "NAO_ATENDEU" })), true);
});
test("as que ficaram por guardar são de quem as fez", () => {
  R.gravarPorGuardar("Rita", [item()]);
  R.gravarPorGuardar("Ana", [item({ quem: "Ana", chave: "chave-0002" })]);
  assert.equal(R.lerPorGuardar("Rita").length, 1);
  R.gravarPorGuardar("Rita", []);
  assert.equal(R.lerPorGuardar("Rita").length, 0);
  assert.equal(R.lerPorGuardar("Ana").length, 1);
});
