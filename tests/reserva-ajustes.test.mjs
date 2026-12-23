// Testes dos três ajustes de 03/12: cabine e crianças no corpo do pedido, o telefone no «Revelar» e a etiqueta «SITE».
// Dados inventados. Correr: node --test tests/reserva-ajustes.test.mjs
import "./apoio/rede-fechada.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { corpoPedido, corpoCredencial, validarPedido, respostaLimpa } from "../src/lib/reserva/contrato.ts";
import { TEXTOS } from "../src/lib/reserva/textos.ts";
import { ehReservaSite } from "../src/lib/canalSite.ts";

const lugar = (texto, placeId, lat, lng) => ({ texto, placeId, lat, lng });
const BASE = {
  sentido: "chegada",
  voo: "tp 1234",
  data: "2027-01-15",
  hora: "10:30",
  origem: lugar("Aeroporto Humberto Delgado", "ChIJaeroportoFalso01", 38.77, -9.13),
  destino: lugar("Rua Inventada 10, Lisboa", "ChIJruaInventada0002", 38.72, -9.14),
  pessoas: 4,
  malasGrandes: 2,
  nome: "Ana Exemplo",
  lingua: "PT",
  entrada: "",
  telefone: "+351 900 000 000",
};
const TOKEN = "a".repeat(43);

test("1 · malasCabine e criancas passam para o Apps Script", () => {
  const c = corpoPedido({ ...BASE, malasCabine: 3, criancas: [4, 7] });
  assert.equal(c.malasCabine, 3);
  assert.deepEqual(c.criancas, [4, 7]);
  assert.equal(c.malasGrandes, 2);
});

test("1 · sem cabine nem crianças, o corpo não os inventa", () => {
  const c = corpoPedido(BASE);
  assert.equal("malasCabine" in c, false);
  assert.equal("criancas" in c, false);
  const vazio = corpoPedido({ ...BASE, criancas: [] });
  assert.equal("criancas" in vazio, false);
  const zero = corpoPedido({ ...BASE, malasCabine: 0 });
  assert.equal(zero.malasCabine, 0);
});

test("1 · valores estranhos seguem como inválidos (quem decide é o servidor), campos a mais ficam de fora", () => {
  const c = corpoPedido({ ...BASE, malasCabine: "2", criancas: [4, "x"], preco: 1, admin: true });
  assert.ok(Number.isNaN(c.malasCabine));
  assert.equal(c.criancas[0], 4);
  assert.ok(Number.isNaN(c.criancas[1]));
  assert.equal("preco" in c, false);
  assert.equal("admin" in c, false);
});

test("1 · validarPedido avisa antes de enviar", () => {
  assert.deepEqual(validarPedido({ ...BASE, voo: "TP1234", malasCabine: 1, criancas: [3] }), []);
  const campos = (p) => validarPedido({ ...BASE, voo: "TP1234", ...p }).map((e) => `${e.campo}:${e.motivo}`);
  assert.deepEqual(campos({ malasCabine: -1 }), ["malasCabine:invalido"]);
  assert.deepEqual(campos({ criancas: [18] }), ["criancas:invalido"]);
  assert.deepEqual(campos({ pessoas: 2, criancas: [4, 7] }), ["criancas:mais_que_pessoas"]);
});

test("1 · o resumo do servidor traz cabine e idades", () => {
  const r = respostaLimpa({ ok: true, estado: "a_pagar", resumo: { id: "W-0001", malasCabine: 2, criancas: [4, 7] } });
  assert.equal(r.resumo.malasCabine, 2);
  assert.deepEqual(r.resumo.criancas, [4, 7]);
});

test("2 · o Revelar leva o telefone só se tiver formato", () => {
  assert.deepEqual(corpoCredencial({ token: TOKEN }), { token: TOKEN });
  assert.deepEqual(corpoCredencial({ token: TOKEN, telefone: "+44 7000 000000" }), { token: TOKEN, telefone: "+44 7000 000000" });
  assert.deepEqual(corpoCredencial({ token: TOKEN, telefone: "912" }), { token: TOKEN });
  assert.deepEqual(corpoCredencial({ codigo: "AbCdE12345", telefone: "0033 600 000 000" }), { codigo: "AbCdE12345", telefone: "0033 600 000 000" });
  assert.equal(corpoCredencial({ token: "curto", telefone: "+351900000000" }), null);
  assert.equal(corpoCredencial(null), null);
});

test("2 · a resposta «falta_telefone» chega à página com o erro do campo", () => {
  const r = respostaLimpa({ ok: false, estado: "falta_telefone", erros: [{ campo: "telefone", motivo: "falta" }] });
  assert.equal(r.estado, "falta_telefone");
  assert.deepEqual(r.erros, [{ campo: "telefone", motivo: "falta" }]);
});

test("2 · os textos do telefone existem nas 5 línguas (ES com usted, IT com lei)", () => {
  for (const l of ["PT", "EN", "ES", "FR", "IT"]) {
    for (const k of ["telPedido", "telRotulo", "telBotao", "telFormato"]) assert.ok(TEXTOS[l][k]?.length > 3, `${l}.${k}`);
  }
  assert.equal(TEXTOS.PT.telPedido, "Para lhe enviarmos a confirmação e o motorista o poder contactar, indique o seu telefone.");
  assert.match(TEXTOS.ES.telPedido, /indique su teléfono/);
  assert.match(TEXTOS.IT.telPedido, /indichi il suo telefono/);
});

test("3 · «SITE» só nas referências «Site · W-…»", () => {
  assert.equal(ehReservaSite("Site · W-0007 · P-0003"), true);
  assert.equal(ehReservaSite("Site·W-0012"), true);
  assert.equal(ehReservaSite("HEY - 7731"), false);
  assert.equal(ehReservaSite("W-0007"), false);
  assert.equal(ehReservaSite("Site · M-0001"), false);
  assert.equal(ehReservaSite("Sítio · W-0001"), false);
  assert.equal(ehReservaSite(""), false);
  assert.equal(ehReservaSite(undefined), false);
});
