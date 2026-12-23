// 08/12: o ecrã da venda diz QUAL campo o servidor recusou (motivo «dados»), não a mensagem genérica.
// Correr: node --test tests/crm-erros-campos.test.mjs
import "./apoio/rede-fechada.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { textoErro, textoErrosCampos } from "../src/lib/crm/crm.ts";

test("«+ Novo cliente» com «Teste Junior»: diz que o nome é inválido e porquê", () => {
  const t = textoErro({ ok: false, motivo: "dados", erros: [{ campo: "nome", motivo: "invalido" }] });
  assert.match(t, /^Nome inválido/);
  assert.match(t, /«Teste»/);
  assert.doesNotMatch(t, /Faltam dados/);
});

test("telefone e vários campos: uma frase por campo, sem repetir", () => {
  const t = textoErrosCampos([
    { campo: "telefone", motivo: "formato" },
    { campo: "criancas", motivo: "idade" },
    { campo: "criancas", motivo: "idade" },
    { campo: "data", motivo: "passado" },
  ]);
  assert.match(t, /Telefone inválido/);
  assert.equal(t.match(/0 a 17 anos/g).length, 1);
  assert.match(t, /já passaram/);
});

test("campo desconhecido: nomeia o campo; sem lista: a mensagem de sempre", () => {
  assert.equal(textoErrosCampos([{ campo: "voo", motivo: "x" }]), "Corrija o campo «voo».");
  assert.equal(textoErro({ ok: false, motivo: "dados" }), "Faltam dados ou há um campo por corrigir.");
  assert.equal(textoErro({ ok: false, motivo: "dados", erros: [] }), "Faltam dados ou há um campo por corrigir.");
  assert.equal(textoErro({ ok: false, motivo: "stop" }), "Este cliente pediu STOP: o WhatsApp não envia. Use «Copiar link».");
});
