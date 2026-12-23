// Os textos definitivos da página do orçamento (Junior, 15/12): as 5 línguas completas, sem palavras proibidas, e os 3 pontos.
import "./apoio/rede-fechada.mjs";
import "./apoio/resolver-ts.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
const T = await import("../src/lib/venda/textosOrcamento.ts");
const LINGUAS = ["PT", "EN", "ES", "FR", "IT"];

test("as 5 línguas têm todos os textos, e são os do Junior", () => {
  const chaves = Object.keys(T.TEXTOS_ORCAMENTO.PT).sort();
  for (const L of LINGUAS) {
    assert.deepEqual(Object.keys(T.TEXTOS_ORCAMENTO[L]).sort(), chaves, L);
    for (const [k, v] of Object.entries(T.TEXTOS_ORCAMENTO[L])) {
      const s = typeof v === "string" ? v : `${v.titulo} ${v.texto}`;
      assert.ok(s.trim().length > 0, `${L}.${k}`);
    }
    assert.match(T.TEXTOS_ORCAMENTO[L].pagar, /\{preco\}/);
    assert.match(T.TEXTOS_ORCAMENTO[L].rodape, /Stripe\. HUB Transfer · RNAVT 12529$/);
  }
  assert.equal(T.TEXTOS_ORCAMENTO.PT.titulo, "O seu transfer, com o preço já fechado");
  assert.equal(T.TEXTOS_ORCAMENTO.EN.subtitulo, "All that's left is to confirm. After that, transport is one thing less to think about.");
  assert.equal(T.TEXTOS_ORCAMENTO.FR.prazo, "Condition pour une réservation aujourd'hui, valable jusqu'à 23h59 (heure de Lisbonne). Ensuite, ce lien revient au prix du tarif.");
  assert.equal(T.TEXTOS_ORCAMENTO.IT.pagar, "Conferma e paga {preco}");
  assert.equal(T.TEXTOS_ORCAMENTO.ES.notaTitulo, "Una nota de su asesora");
});

test("nada de minutos de espera, «garantido», estrelas, placa, nem a viatura", () => {
  const tudo = JSON.stringify(T.TEXTOS_ORCAMENTO).toLowerCase();
  for (const p of ["minut", "garant", "guarant", "estrela", "star", "placa", "sign", "pancarte", "cartel", "espera", "wait", "carro", "coche", "voiture", "auto\""]) assert.ok(!tudo.includes(p), p);
});

test("tratamento formal (usted, vous, Lei)", () => {
  assert.ok(!/\btu\b|\btoi\b|\bton\b|\bta\b|\btes\b/i.test(JSON.stringify(T.TEXTOS_ORCAMENTO.FR)));
  assert.ok(!/\btu\b|\btuo\b|\btua\b|\bti\b/i.test(JSON.stringify(T.TEXTOS_ORCAMENTO.IT)));
  assert.ok(!/\btú\b|\btu\b|\btus\b|\bte\b/i.test(JSON.stringify(T.TEXTOS_ORCAMENTO.ES)));
  assert.match(T.TEXTOS_ORCAMENTO.IT.titulo, /\bsuo\b/);
  assert.match(T.TEXTOS_ORCAMENTO.FR.titulo, /\bVotre\b/);
  assert.match(T.TEXTOS_ORCAMENTO.ES.titulo, /\bSu\b/);
});

test("os 3 pontos: preço fechado · voo (só a começar no aeroporto) ou empresa licenciada · na sua língua", () => {
  assert.deepEqual(T.pontosDaPagina("PT", "Aeroporto de Lisboa").map((p) => p.titulo), ["Preço fechado", "Voo acompanhado", "Na sua língua"]);
  assert.deepEqual(T.pontosDaPagina("PT", "Hotel Inventado, Lisboa").map((p) => p.titulo), ["Preço fechado", "Empresa licenciada", "Na sua língua"]);
  assert.deepEqual(T.pontosDaPagina("EN", "Lisbon Airport (LIS)").map((p) => p.titulo), ["Fixed price", "Flight tracked", "In your language"]);
  assert.equal(T.pontosDaPagina("IT", "").at(1).titulo, "Azienda autorizzata", "sem a recolha: o ponto que vale sempre");
  assert.ok(!T.comecaNoAeroporto("Rua do Aeroporto Velho 3".replace("Aeroporto", "Aero")));
  assert.equal(T.pontosDaPagina("FR", "Hôtel").at(2).texto, "Tout changement se règle sur WhatsApp, en français.");
});

test("o aeroporto de Lisboa na língua do cliente; os outros lugares como vêm do Google", () => {
  const G = "Aeroporto Humberto Delgado (LIS), Alameda das Comunidades Portuguesas, Lisboa";
  assert.deepEqual(["PT", "EN", "ES", "FR", "IT"].map((L) => T.lugarNaLingua(L, G)), ["Aeroporto de Lisboa", "Lisbon Airport", "Aeropuerto de Lisboa", "Aéroport de Lisbonne", "Aeroporto di Lisbona"]);
  for (const s of ["Aeroporto de Lisboa", "Lisbon Airport (LIS)", "Humberto Delgado Airport", "Aeropuerto de Lisboa", "Aéroport de Lisbonne", "LIS"]) assert.equal(T.lugarNaLingua("EN", s), "Lisbon Airport", s);
  for (const s of ["Aeroporto do Porto", "Aeroporto de Faro", "Hotel Star Inn Lisbon Airport", "Rua do Aeroporto 3, Lisboa", "Hotel Inventado, Rossio, Lisboa", ""]) assert.equal(T.lugarNaLingua("FR", s), s, s);
});
