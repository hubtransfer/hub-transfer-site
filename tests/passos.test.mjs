// A fila dos passos do motorista (src/lib/passos.ts): nada se perde, nada se repete às cegas, a ordem mantém-se. Relógio, rede,
// telemóvel e servidor de mentira; motoristas e viagens inventados. Correr: node --import ./tests/apoio/resolver-ts.mjs --test tests/passos.test.mjs
import "./apoio/rede-fechada.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { criarMotor, aplicarPassos, lerResposta, motivoLimpo, limparPassosAoSair, jaGravado, CHAVE_FILA, MARGEM_DUVIDA_MS, MARGEM_LISTA_MS } from "../src/lib/passos.ts";
import { getCachedTrips, setCachedTrips } from "../src/lib/trips-cache.ts";
import { confirmacaoGuardada, guardarConfirmacao, chaveNome, CHAVES_DADOS_MOTORISTA } from "../src/lib/motoristaSessao.ts";

const EU = "Tomé Inventado", DIA = "23/12/2026";
const assenta = async () => { for (let i = 0; i < 60; i++) await Promise.resolve(); };

/** Um telemóvel, um relógio e um servidor. O servidor é o de hoje: grava sempre que o updateDriverStatus chega. */
function mundo(o = {}) {
  const m = {
    t: Date.UTC(2026, 11, 23, 10, 0, 0), timers: new Map(), n: 0, disco: new Map(), rede: true, sessao: true, conhece: false, gps: { lat: 38.7, lng: -9.1 }, recente: null,
    folha: { "901": { id: "901", rowIndex: "901", statusMotorista: "AGUARDANDO", status: "SOLICITADO", concluida: false }, "902": { id: "902", rowIndex: "902", statusMotorista: "AGUARDANDO", concluida: false } },
    gravacoes: [], pedidos: [], leituras: 0, vistos: new Map(), recusadas: 0, sessoes: 0, id: 0, cheio: false, ...o,
  };
  // o que acontece ao próximo envio: "ok" | "perde" (grava, resposta perdida) | "falha" (não chega) | objecto (resposta do servidor, sem gravar)
  m.proximos = o.proximos ?? [];
  const disco = {
    getItem: (k) => m.disco.get(k) ?? null, removeItem: (k) => void m.disco.delete(k),
    setItem: (k, v) => { if (m.cheio) throw new Error("quota"); m.disco.set(k, v); },
  };
  m.ligar = (nome = EU) => {
    const motor = criarMotor({
      armazem: disco, agora: () => m.t, emLinha: () => m.rede, temSessao: () => m.sessao,
      posicaoRecente: () => m.recente, pedirPosicao: async () => (m.gps === "nunca" ? new Promise(() => {}) : m.gps), novoId: () => `p${++m.id}`,
      agendar: (f, ms) => { const h = ++m.n; m.timers.set(h, { f, em: m.t + ms }); return h; }, cancelar: (h) => m.timers.delete(h),
      trancar: async (_k, f) => { await f(); return true; }, aoMudar: () => {}, aoSessaoRecusada: () => m.sessoes++, aoRecusar: () => m.recusadas++,
      lerDia: async () => { m.leituras++; if (!m.rede) throw new Error("rede"); return { viagens: Object.values(m.folha).map((v) => ({ ...v })) }; },
      pedir: async (q) => {
        m.pedidos.push({ ...q, em: m.t });
        const que = m.proximos.shift() ?? "ok";
        if (!m.rede || que === "falha") throw new Error("rede");
        if (typeof que === "object") return que;
        if (m.conhece && m.vistos.has(q.idPedido)) return { success: true, idPedido: q.idPedido, repetido: true };
        const v = m.folha[q.id];
        if (q.action === "completar") { v.concluida = true; v.status = "CONCLUIDA"; }
        else if (q.action === "marcarNoShow") v.statusMotorista = "NO_SHOW";
        else { v.statusMotorista = q.status; if (q.status === "FINALIZADO") { v.concluida = true; v.status = "CONCLUIDA"; } }
        m.gravacoes.push(`${q.id}:${q.status ?? q.action}`);
        m.vistos.set(q.idPedido, 1);
        if (que === "perde") throw new Error("resposta perdida");
        return { success: true, ...(m.conhece ? { idPedido: q.idPedido } : {}) };
      },
    });
    motor.iniciar(nome);
    return motor;
  };
  m.passar = async (ms) => {
    const fim = m.t + ms;
    await assenta();
    for (;;) {
      const [h, prox] = [...m.timers].sort((a, b) => a[1].em - b[1].em)[0] ?? [];
      if (!prox || prox.em > fim) break;
      m.timers.delete(h); m.t = Math.max(m.t, prox.em); prox.f(); await assenta();
    }
    m.t = fim;
  };
  return m;
}
const v1 = (m) => m.folha["901"];

test("dois passos seguidos, sem esperar: ficam logo no telemóvel e gravam-se pela ordem, com idPedido próprio e a hora do toque", async () => {
  const m = mundo(), f = m.ligar();
  assert.equal(f.dar(v1(m), "A_CAMINHO", DIA), true);
  assert.equal(JSON.parse(m.disco.get(CHAVE_FILA)).passos.length, 1, "guardado antes de qualquer resposta");
  const t1 = new Date(m.t).toISOString();
  m.t += 1000;
  assert.equal(f.dar({ ...v1(m), statusMotorista: "A_CAMINHO" }, "NO_LOCAL", DIA), true);
  assert.equal(f.sinal(), "a_guardar");
  await m.passar(1000);
  assert.deepEqual(m.gravacoes, ["901:A_CAMINHO", "901:NO_LOCAL"]);
  assert.notEqual(m.pedidos[0].idPedido, m.pedidos[1].idPedido);
  assert.equal(m.pedidos[0].feitoEm, t1);
  assert.equal(m.pedidos[0].timestamp, t1, "o backend de hoje grava a hora do toque");
  assert.equal(m.pedidos[0].id, "901", "o id vai junto: a linha pode ter mudado");
  assert.equal(m.pedidos[0].lat, "38.7");
  assert.equal(f.porGuardar(), 0);
  assert.equal(m.leituras, 0, "sem dúvidas, não se lê a lista");
});

test("toque duplo: o mesmo passo só entra uma vez", async () => {
  const m = mundo(), f = m.ligar();
  assert.equal(f.dar(v1(m), "A_CAMINHO", DIA), true);
  assert.equal(f.dar(v1(m), "A_CAMINHO", DIA), false);
  await m.passar(1000);
  assert.equal(f.dar(v1(m), "A_CAMINHO", DIA), false, "nem depois de confirmado, com a lista antiga no ecrã");
  assert.deepEqual(m.gravacoes, ["901:A_CAMINHO"]);
});

test("resposta perdida com o backend de hoje: confirma o estado e NÃO grava outra vez", async () => {
  const m = mundo({ proximos: ["perde"] }), f = m.ligar();
  f.dar(v1(m), "NO_LOCAL", DIA);
  await m.passar(10_000);
  assert.deepEqual(m.gravacoes, ["901:NO_LOCAL"]);
  assert.equal(m.leituras, 1);
  assert.equal(f.porGuardar(), 0);
});

test("falhou sem gravar: só repete depois de ver que não está e de passar a margem; com o MESMO idPedido", async () => {
  const m = mundo({ proximos: ["falha"] }), f = m.ligar();
  f.dar(v1(m), "A_CAMINHO", DIA);
  await m.passar(MARGEM_DUVIDA_MS - 5000);
  assert.equal(m.pedidos.length, 1, "antes da margem nunca repete");
  assert.ok(m.leituras >= 1);
  await m.passar(10_000);
  assert.deepEqual(m.gravacoes, ["901:A_CAMINHO"]);
  assert.equal(m.pedidos.length, 2);
  assert.equal(m.pedidos[0].idPedido, m.pedidos[1].idPedido);
  assert.ok(m.pedidos[1].em - m.pedidos[0].em >= MARGEM_DUVIDA_MS);
  assert.equal(m.pedidos[0].feitoEm, m.pedidos[1].feitoEm);
});

test("o pedido perdido ainda estava a correr no servidor e grava mais tarde: continua a ser uma gravação só", async () => {
  const m = mundo({ proximos: ["falha"] }), f = m.ligar();
  f.dar(v1(m), "NO_LOCAL", DIA);
  await m.passar(20_000);
  m.folha["901"].statusMotorista = "NO_LOCAL"; m.gravacoes.push("901:NO_LOCAL"); // o primeiro pedido acabou agora
  await m.passar(120_000);
  assert.deepEqual(m.gravacoes, ["901:NO_LOCAL"]);
  assert.equal(f.porGuardar(), 0);
});

test("backend novo (devolve o idPedido): na dúvida repete logo com o mesmo, sem ler a lista, e grava uma vez", async () => {
  const m = mundo({ conhece: true }), f = m.ligar();
  f.dar(v1(m), "A_CAMINHO", DIA);
  await m.passar(1000);
  m.proximos = ["perde"];
  f.dar({ ...v1(m) }, "NO_LOCAL", DIA);
  await m.passar(5000);
  assert.deepEqual(m.gravacoes, ["901:A_CAMINHO", "901:NO_LOCAL"]);
  assert.equal(m.leituras, 0);
  assert.equal(m.pedidos[1].idPedido, m.pedidos[2].idPedido);
  assert.equal(f.porGuardar(), 0);
});

test("sem rede: guarda, avisa, não tenta; com a app fechada e reaberta segue pela ordem quando a rede volta", async () => {
  const m = mundo({ rede: false }), f = m.ligar();
  f.dar(v1(m), "A_CAMINHO", DIA);
  m.t += 40_000;
  f.dar({ ...v1(m), statusMotorista: "A_CAMINHO" }, "NO_LOCAL", DIA);
  await m.passar(20_000);
  assert.equal(m.pedidos.length, 0);
  assert.equal(f.sinal(), "sem_rede");
  f.parar(); m.timers.clear();            // o telemóvel reiniciou
  m.t += 600_000;
  const f2 = m.ligar();
  await assenta();
  assert.equal(f2.porGuardar(), 2);
  m.rede = true;
  f2.acordar();
  await m.passar(5000);
  assert.deepEqual(m.gravacoes, ["901:A_CAMINHO", "901:NO_LOCAL"]);
  assert.ok(m.leituras >= 1, "atrasado: vê primeiro o estado da viagem");
  assert.ok(m.pedidos[0].feitoEm < m.pedidos[1].feitoEm);
});

test("a app fechou a meio do envio: ao abrir confirma primeiro, não repete às cegas", async () => {
  const m = mundo({ proximos: ["perde"] }), f = m.ligar();
  f.dar(v1(m), "A_CAMINHO", DIA);
  await assenta();
  f.parar(); m.timers.clear();
  m.ligar();
  await m.passar(5000);
  assert.deepEqual(m.gravacoes, ["901:A_CAMINHO"]);
  assert.equal(m.pedidos.length, 1);
});

test("atrasado e a folha já vai à frente (o gestor adiantou): não a faz andar para trás", async () => {
  const m = mundo({ rede: false }), f = m.ligar();
  f.dar(v1(m), "A_CAMINHO", DIA);
  await m.passar(300_000);
  m.folha["901"].statusMotorista = "EM_VIAGEM";
  m.rede = true; f.acordar();
  await m.passar(5000);
  assert.deepEqual(m.gravacoes, []);
  assert.equal(m.folha["901"].statusMotorista, "EM_VIAGEM");
  assert.equal(f.porGuardar(), 0);
});

test("recusa: diz porquê, cai este passo e os seguintes da mesma viagem, os das outras ficam", async () => {
  const m = mundo({ proximos: [{ ok: false, success: false, motivo: "viagem_de_outro", message: "Esta viagem não está atribuída a si." }] }), f = m.ligar();
  f.dar(v1(m), "A_CAMINHO", DIA);
  f.dar({ ...v1(m), statusMotorista: "A_CAMINHO" }, "NO_LOCAL", DIA);
  f.dar(m.folha["902"], "A_CAMINHO", DIA);
  await m.passar(1000);
  assert.deepEqual(m.gravacoes, ["902:A_CAMINHO"]);
  assert.equal(f.recusas()[0].motivo, "Esta viagem não está atribuída a si.");
  assert.equal(f.recusas()[0].tipo, "A_CAMINHO");
  assert.equal(m.recusadas, 1, "vai buscar a lista certa");
  assert.equal(aplicarPassos([v1(m)], f.passos(), DIA, m.t)[0].statusMotorista, "AGUARDANDO", "o ecrã volta ao estado certo");
  f.fecharRecusa(f.recusas()[0].idPedido);
  assert.equal(f.recusas().length, 0);
});

test("viagem cancelada entretanto, ou que saiu da lista: o passo guardado não é gravado e o motorista sabe porquê", async () => {
  for (const [mexer, texto] of [[(m) => { m.folha["901"].status = "CANCELADO"; }, /cancelada/], [(m) => { delete m.folha["901"]; }, /já não está na sua lista/]]) {
    const m = mundo({ rede: false }), f = m.ligar();
    f.dar(v1(m), "A_CAMINHO", DIA);
    await m.passar(300_000);
    mexer(m); m.rede = true; f.acordar();
    await m.passar(60_000);
    assert.deepEqual(m.gravacoes, []);
    assert.match(f.recusas()[0].motivo, texto);
  }
});

test("erro solto do servidor (pode ter ficado a meio): confirma em vez de repetir; se insistir em falhar, avisa", async () => {
  const erro = { success: false, message: "Tempo esgotado na folha" };
  const m = mundo({ proximos: [erro, erro, erro, erro, erro, erro, erro] }), f = m.ligar();
  f.dar(v1(m), "A_CAMINHO", DIA);
  await m.passar(5000);
  assert.equal(m.pedidos.length, 1);
  await m.passar(1_200_000);
  assert.ok(m.pedidos.length <= 6);
  assert.equal(f.recusas()[0].motivo, "Tempo esgotado na folha");
});

test("sessão acabada: o passo fica guardado, não segue com outro motorista e segue quando ELE volta a entrar", async () => {
  const m = mundo({ proximos: [{ ok: false, motivo: "sessao" }] }), f = m.ligar();
  f.dar(v1(m), "A_CAMINHO", DIA);
  await m.passar(1000);
  assert.equal(m.sessoes, 1);
  limparPassosAoSair({ getItem: (k) => m.disco.get(k) ?? null, setItem: (k, x) => m.disco.set(k, x), removeItem: (k) => m.disco.delete(k) });
  f.parar();
  const outro = m.ligar("Xavier Fictício");
  await m.passar(10_000);
  assert.equal(outro.passos().length, 0, "o outro nem o vê");
  assert.deepEqual(m.gravacoes, []);
  outro.parar();
  const eu = m.ligar();
  await m.passar(5000);
  assert.deepEqual(m.gravacoes, ["901:A_CAMINHO"]);
  assert.equal(eu.porGuardar(), 0);
});

test("a app vai para trás antes de o GPS responder: o passo segue já, sem ficar à espera", async () => {
  const m = mundo({ gps: "nunca" }), f = m.ligar();
  f.dar(v1(m), "A_CAMINHO", DIA);
  await assenta();
  assert.equal(m.pedidos.length, 0);
  f.adormecer();
  await assenta();
  assert.deepEqual(m.gravacoes, ["901:A_CAMINHO"]);
  assert.equal(m.pedidos[0].lat, "");
});

test("telemóvel sem espaço: o passo segue na mesma", async () => {
  const m = mundo({ cheio: true }), f = m.ligar();
  assert.equal(f.dar(v1(m), "A_CAMINHO", DIA), true);
  assert.equal(f.passos().length, 1);
  await m.passar(1000);
  assert.deepEqual(m.gravacoes, ["901:A_CAMINHO"]);
});

test("finalizado a meio no servidor (estado sim, viagem por concluir): conclui com o pedido próprio, sem repetir o FINALIZADO", async () => {
  const m = mundo({ proximos: ["falha"] }), f = m.ligar();
  m.folha["901"].statusMotorista = "EM_VIAGEM";
  f.dar(v1(m), "FINALIZADO", DIA);
  await assenta();
  m.folha["901"].statusMotorista = "FINALIZADO";
  await m.passar(10_000);
  assert.deepEqual(m.gravacoes, ["901:completar"]);
  assert.equal(f.porGuardar(), 0);
});

test("o ecrã: o passo por cima da lista, a hora do toque, «concluída» só depois dos parabéns; sai quando a lista nova chega", async () => {
  const m = mundo(), f = m.ligar(), lista = [{ ...v1(m), statusMotorista: "EM_VIAGEM" }];
  assert.equal(aplicarPassos(lista, [], DIA, m.t), lista, "sem passos, a mesma lista");
  f.dar(lista[0], "FINALIZADO", DIA);
  const [a] = aplicarPassos(lista, f.passos(), DIA, m.t), [b] = aplicarPassos(lista, f.passos(), DIA, m.t + 5000);
  assert.deepEqual([a.statusMotorista, a.horaFim, a.concluida], ["FINALIZADO", "10:00", false]);
  assert.equal(b.concluida, true);
  assert.equal(aplicarPassos(lista, f.passos(), "24/12/2026", m.t)[0], lista[0], "outro dia: nada");
  assert.equal(aplicarPassos([{ ...lista[0], status: "Cancelado" }], f.passos(), DIA, m.t)[0].statusMotorista, "EM_VIAGEM");
  const pedidaAntes = m.t - 1;
  await m.passar(1000);
  f.listaLida(DIA, pedidaAntes, [v1(m)]);
  assert.equal(f.passos().length, 1, "uma lista pedida antes da gravação não o apaga");
  assert.equal(f.listaLida(DIA, m.t, [v1(m)]), null, "já traz o passo: não é preciso pedir outra");
  assert.equal(f.passos().length, 1, "mas ainda pode chegar uma resposta mais antiga");
  m.t += MARGEM_LISTA_MS;
  f.listaLida(DIA, m.t, [v1(m)]);
  assert.equal(f.passos().length, 0);
});

test("24/12: uma lista antiga depois de gravar não faz recuar; ao fim da margem vale o que o servidor disser", async () => {
  const m = mundo(), f = m.ligar(), antiga = [{ ...v1(m), statusMotorista: "EM_VIAGEM" }];
  f.dar(antiga[0], "FINALIZADO", DIA, 3);
  await m.passar(500);
  const espera = f.listaLida(DIA, m.t, antiga);
  assert.ok(espera > MARGEM_LISTA_MS - 1000 && espera <= MARGEM_LISTA_MS, `pede outra daí a ${espera} ms`);
  assert.equal(aplicarPassos(antiga, f.passos(), DIA, m.t + 10_000)[0].concluida, true);
  m.t += espera;
  assert.equal(f.listaLida(DIA, m.t, antiga), null);
  assert.equal(aplicarPassos(antiga, f.passos(), DIA, m.t)[0], antiga[0], "o gestor voltou-a a pôr em viagem");
});
test("24/12: o gestor reabre: a viagem fica mais atrás do que já estava antes do passo e vale logo", async () => {
  const m = mundo(), f = m.ligar();
  f.dar({ ...v1(m), statusMotorista: "NO_LOCAL" }, "EM_VIAGEM", DIA, 2);
  f.dar({ ...v1(m), statusMotorista: "EM_VIAGEM" }, "FINALIZADO", DIA, 2);
  f.dar(m.folha["902"], "A_CAMINHO", DIA, 0);
  await m.passar(500);
  f.listaLida(DIA, m.t, [{ ...v1(m), statusMotorista: "", status: "", concluida: false }, m.folha["902"]]);
  assert.deepEqual(f.passos().map((p) => p.viagemId), ["902"], "saem os da reaberta, ficam os das outras");
});
test("24/12: ao reabrir a app não há parabéns: a viagem finalizada já está nas concluídas, mesmo por guardar", () => {
  const m = mundo({ rede: false }), f = m.ligar(), lista = [{ ...v1(m), statusMotorista: "EM_VIAGEM" }];
  f.dar(lista[0], "FINALIZADO", DIA, 3);
  assert.equal(aplicarPassos(lista, f.passos(), DIA, m.t + 1000)[0].concluida, false);
  assert.equal(aplicarPassos(lista, f.passos(), DIA, m.t + 1000, m.t + 1)[0].concluida, true);
  assert.equal(f.porGuardar(), 1);
});
test("24/12: a cópia guardada: uma resposta atrasada não passa por cima da mais nova; sem espaço não fica a antiga", () => {
  const d = new Map(); let limite = Infinity;
  globalThis.localStorage = { getItem: (k) => d.get(k) ?? null, removeItem: (k) => void d.delete(k), setItem: (k, v) => { if (v.length > limite) throw new Error("quota"); d.set(k, v); } };
  try {
    const t = Date.now() - 10_000;
    setCachedTrips(["nova"], "x", t + 5000);
    setCachedTrips(["atrasada"], "x", t);
    assert.deepEqual(getCachedTrips("x").data, ["nova"]);
    setCachedTrips(["y".repeat(200)], "outro", t);
    limite = 150;
    setCachedTrips(["mais nova"], "x", t + 6000);
    assert.deepEqual(getCachedTrips("x").data, ["mais nova"], "largou os outros dias para caber");
    limite = 10;
    setCachedTrips(["já não cabe"], "x", t + 7000);
    assert.equal(getCachedTrips("x"), null, "antes nada do que um estado antigo");
  } finally { delete globalThis.localStorage; }
});

test("respostas: o que é recusa, dúvida, sessão; e a operadora nunca aparece ao motorista", () => {
  assert.equal(lerResposta({ success: true }, "x").conhece, false);
  assert.equal(lerResposta({ success: true, idPedido: "x" }, "x").conhece, true);
  assert.equal(lerResposta({ success: true, idPedido: "y" }, "x").conhece, false);
  assert.equal(lerResposta({ ok: false, motivo: "sessao" }, "x").r, "sessao");
  assert.equal(lerResposta({ ok: false, success: false, motivo: "sem_cracha", message: "Entre outra vez com a sua senha." }, "x").r, "sessao");
  assert.equal(lerResposta({ success: false, message: "A lista mudou.", atualizar: true }, "x").r, "recusado");
  assert.equal(lerResposta({ status: "error", message: "x" }, "x").r, "duvida");
  assert.equal(lerResposta(null, "x").r, "duvida");
  assert.ok(!/talixo|TLX/i.test(motivoLimpo("A reserva TLX-123 da Talixo já não existe")));
  assert.equal(jaGravado({ id: "1", statusMotorista: "NO_SHOW" }, "NO_LOCAL"), false);
  assert.equal(jaGravado({ id: "1", status: "CONCLUIDA", concluida: true }, "EM_VIAGEM"), true);
});

test("abrir depressa: a confirmação do nome só serve ao mesmo crachá e ao mesmo motorista, e apaga-se ao sair", () => {
  const d = new Map(), ls = { getItem: (k) => d.get(k) ?? null, setItem: (k, x) => d.set(k, x) };
  const s = { name: "Tome Inventado", role: "driver", cracha: "corpo.assinatura-inventada-1" };
  guardarConfirmacao(ls, s, EU);
  assert.equal(confirmacaoGuardada(ls, s), EU);
  assert.equal(confirmacaoGuardada(ls, { ...s, cracha: "corpo.assinatura-inventada-2" }), null);
  assert.equal(confirmacaoGuardada(ls, { ...s, name: "Xavier Fictício" }), null);
  assert.ok(![...d.values()].join().includes(s.cracha), "não guarda outra cópia do crachá");
  assert.ok(CHAVES_DADOS_MOTORISTA.includes("hub_driver_confirmado"));
  assert.equal(chaveNome(EU), "tome inventado");
});

test("os sinais do backend novo (PASSOS_MOTORISTA.js): «repetir» segue outra vez com o mesmo; «repetido» e «atrasado» são gravados; voltar ao antigo volta à regra segura", async () => {
  assert.deepEqual(lerResposta({ success: false, repetir: true, motivo: "em_curso", message: "Ainda não ficou gravado." }, "x"), { r: "repetir" });
  assert.deepEqual(lerResposta({ success: true, repetido: true }, "x"), { r: "gravado", conhece: true });
  assert.deepEqual(lerResposta({ success: true, atrasado: true, estadoActual: "EM_VIAGEM" }, "x"), { r: "gravado", conhece: true, atrasado: true });
  const m = mundo({ proximos: [{ success: false, repetir: true, motivo: "ocupado" }] }), f = m.ligar();
  f.dar(v1(m), "A_CAMINHO", DIA);
  await m.passar(10_000);
  assert.deepEqual(m.gravacoes, ["901:A_CAMINHO"]);
  assert.equal(m.pedidos[0].idPedido, m.pedidos[1].idPedido);
  assert.equal(m.leituras, 0);
  // a resposta normal não trouxe sinal nenhum: na próxima dúvida confirma primeiro
  m.proximos = ["perde"];
  f.dar(v1(m), "NO_LOCAL", DIA);
  await m.passar(10_000);
  assert.deepEqual(m.gravacoes, ["901:A_CAMINHO", "901:NO_LOCAL"]);
  assert.equal(m.leituras, 1);
});
