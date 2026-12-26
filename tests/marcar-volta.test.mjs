// «Marcar volta» (src/lib/marcarVolta.ts): o que vem preenchido, o que se confere, o pedido e como se lê a resposta. Dados inventados.
// Correr: node --import ./tests/apoio/resolver-ts.mjs --test tests/marcar-volta.test.mjs
import "./apoio/rede-fechada.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { formDaViagem, validarVolta, corpoVolta, lerPreco, lerRespostaVolta, agoraLisboa, quandoVolta, guardarPendente, lerPendente, CHAVE_VOLTA } from "../src/lib/marcarVolta.ts";

const AGORA = new Date("2026-12-26T10:00:00Z"); // 10:00 em Lisboa
const viagem = (x = {}) => ({ id: "99900501", client: "Ana Inventada", phone: "+351 900 000 001", origin: "Aeroporto Humberto Delgado, T1", destination: "Rua Inventada 10, Lisboa", pax: "3", bags: "2", pickupTime: "09:00", flight: "XX123", language: "PT", driver: "", platform: "", concluida: true, ...x });
const cheio = (x = {}) => ({ ...formDaViagem(viagem()), data: "2026-12-30", horaPickup: "09:30", valorTotal: "35,50", modoPagamento: "Cartão", ...x });

test("preenchido: recolha onde ficou, destino no aeroporto, pessoas, nome e contacto; dia, hora, voo e preço em branco", () => {
  const f = formDaViagem(viagem());
  assert.deepEqual([f.origem, f.destino, f.numeroPessoas, f.numeroBagagens, f.nomeCliente, f.contacto], ["Rua Inventada 10, Lisboa", "Aeroporto Humberto Delgado, T1", "3", "2", "Ana Inventada", "+351 900 000 001"]);
  assert.deepEqual([f.data, f.horaPickup, f.numeroVoo, f.valorTotal, f.modoPagamento], ["", "", "", "", ""]);
  assert.equal(formDaViagem(viagem({ origin: "Hotel Inventado" })).destino, "Aeroporto de Lisboa");
});
test("quem ficou no aeroporto: a volta é do aeroporto para donde partiu, nunca aeroporto → aeroporto", () => {
  const f = formDaViagem(viagem({ origin: "Hotel Inventado", destination: "Aeroporto de Lisboa" }));
  assert.deepEqual([f.origem, f.destino], ["Aeroporto de Lisboa", "Hotel Inventado"]);
});
test("campos em falta na viagem não rebentam e ficam por preencher", () => {
  const e = validarVolta(formDaViagem({ id: "1" }), AGORA);
  assert.deepEqual(Object.keys(e).sort(), ["contacto", "data", "horaPickup", "modoPagamento", "nomeCliente", "numeroPessoas", "origem", "valorTotal"]);
});
test("o preço é obrigatório e só aceita um valor", () => {
  assert.ok(validarVolta(cheio({ valorTotal: "" }), AGORA).valorTotal);
  for (const m of ["0", "abc", "-5", "10000", "3.500,00", "35,555"]) assert.ok(validarVolta(cheio({ valorTotal: m }), AGORA).valorTotal, m);
  for (const [t, n] of [["35", 35], ["35,5", 35.5], ["35.50 €", 35.5]]) assert.equal(lerPreco(t), n);
  assert.deepEqual(validarVolta(cheio(), AGORA), {});
});
test("o pagamento tem de ser escolhido: vazio ou fora da lista não passa", () => {
  for (const m of ["", "Outro"]) assert.ok(validarVolta(cheio({ modoPagamento: m }), AGORA).modoPagamento, m);
});
test("o dia e a hora que já passaram em Lisboa não passam", () => {
  assert.ok(validarVolta(cheio({ data: "2026-12-25" }), AGORA).data);
  assert.ok(validarVolta(cheio({ data: "2026-12-26", horaPickup: "10:00" }), AGORA).horaPickup);
  assert.deepEqual(validarVolta(cheio({ data: "2026-12-26", horaPickup: "10:01" }), AGORA), {});
  assert.equal(agoraLisboa(new Date("2026-07-01T23:30:00Z")), "2026-07-02 00:30");
  assert.equal(quandoVolta(cheio()), "quarta-feira, 30/12/2026, às 09:30");
});
test("pessoas, malas, contacto e moradas iguais", () => {
  for (const n of ["", "0", "21", "2,5"]) assert.ok(validarVolta(cheio({ numeroPessoas: n }), AGORA).numeroPessoas, n);
  assert.ok(validarVolta(cheio({ numeroBagagens: "51" }), AGORA).numeroBagagens);
  assert.ok(validarVolta(cheio({ contacto: "não tem" }), AGORA).contacto);
  assert.ok(!validarVolta(cheio({ contacto: "ana@exemplo.pt" }), AGORA).contacto);
  assert.ok(validarVolta(cheio({ destino: "rua inventada 10, lisboa " }), AGORA).destino);
});
test("o pedido leva os campos que a HUB-Central espera, e não inventa referência nem estado", () => {
  assert.deepEqual(corpoVolta(cheio({ numeroVoo: "tp123 ", numeroBagagens: "" }), "pedido-0001", "99900501"), {
    action: "marcarVolta", idPedido: "pedido-0001", idViagemOrigem: "99900501", nomeCliente: "Ana Inventada", contacto: "+351 900 000 001", numeroPessoas: 3, numeroBagagens: 0,
    data: "2026-12-30", horaPickup: "09:30", origem: "Rua Inventada 10, Lisboa", destino: "Aeroporto Humberto Delgado, T1", numeroVoo: "TP123", valorTotal: 35.5, modoPagamento: "Cartão", observacoes: "",
  });
});
test("só está marcada com ok, id e o mesmo idPedido; tudo o que não se percebe repete o mesmo pedido", () => {
  const ler = (j) => lerRespostaVolta(j, "p1").tipo;
  assert.deepEqual(lerRespostaVolta({ ok: true, id: "77", referencia: "HUB-0900", idPedido: "p1", repetido: true }, "p1"), { tipo: "gravada", id: "77", referencia: "HUB-0900" });
  for (const j of [{ ok: true, idPedido: "p1" }, { ok: true, id: "77", idPedido: "outro" }, { ok: false, repetir: true, motivo: "em_curso" }, { ok: false, repetir: true, motivo: "ocupado" }, { status: "error" }, { success: true }, null, [], "x"]) assert.equal(ler(j), "repetir", JSON.stringify(j));
  assert.equal(ler({ ok: false, motivo: "sessao" }), "sessao");
  assert.deepEqual(lerRespostaVolta({ ok: false, motivo: "dados", erros: ["A data e a hora já passaram"] }, "p1"), { tipo: "recusada", motivo: "dados", erros: ["A data e a hora já passaram"] });
  assert.deepEqual(lerRespostaVolta({ ok: false, motivo: "so_gestao", message: "Só o administrador pode marcar a volta." }, "p1").erros, ["Só o administrador pode marcar a volta."]);
});
test("o pedido por confirmar só volta à mesma pessoa e apaga-se ao fim de um dia", () => {
  const d = new Map(); globalThis.localStorage = { getItem: (k) => d.get(k) ?? null, setItem: (k, v) => d.set(k, v), removeItem: (k) => d.delete(k) };
  try {
    const p = { quem: "Gestor Teste", idPedido: "p1", idViagem: "1", form: cheio(), desde: 1000 };
    guardarPendente(p);
    assert.equal(lerPendente("Outra Pessoa", 2000), null); assert.ok(d.has(CHAVE_VOLTA));
    assert.deepEqual(lerPendente("Gestor Teste", 2000), p);
    assert.equal(lerPendente("Gestor Teste", 1000 + 25 * 3_600_000), null); assert.ok(!d.has(CHAVE_VOLTA));
  } finally { delete globalThis.localStorage; }
});
