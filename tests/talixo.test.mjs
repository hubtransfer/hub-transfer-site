// Testes das viagens da Talixo (src/lib/talixo.ts) e dos totais por categoria (src/lib/rotuloViagem.ts). Dados inventados.
// Correr: node --test tests/talixo.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { ehViagemTalixo, enderecoAppTalixo, sistemaDo } from "../src/lib/talixo.ts";
import { contarCategorias } from "../src/lib/rotuloViagem.ts";

test("a marca própria do backend manda sempre", () => {
  assert.equal(ehViagemTalixo({ appTalixo: true }), true);
  assert.equal(ehViagemTalixo({ appTalixo: false, sourceLabel: "TLX", horaFixa: true }), false);
  assert.equal(ehViagemTalixo({ appTalixo: true, sourceLabel: "HEY" }), true);
});

test("gestor: pelo código, sigla ou nome da operadora", () => {
  assert.equal(ehViagemTalixo({ platformCode: "TALIXO" }), true);
  assert.equal(ehViagemTalixo({ sourceLabel: "TLX" }), true);
  assert.equal(ehViagemTalixo({ platform: "Talixo" }), true);
  assert.equal(ehViagemTalixo({ sourceLabel: "HEY", platform: "Heycars" }), false);
  assert.equal(ehViagemTalixo({ sourceLabel: "WT" }), false);
  // com operadora conhecida, o horaFixa não conta
  assert.equal(ehViagemTalixo({ sourceLabel: "HEY", horaFixa: true }), false);
});

test("motorista com o backend antigo: horaFixa", () => {
  assert.equal(ehViagemTalixo({ horaFixa: true }), true);
  assert.equal(ehViagemTalixo({ horaFixa: false }), false);
  assert.equal(ehViagemTalixo({}), false);
});

test("sistema do telemóvel", () => {
  assert.equal(sistemaDo("Mozilla/5.0 (Linux; Android 14; Pixel 8)"), "android");
  assert.equal(sistemaDo("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)"), "ios");
  assert.equal(sistemaDo("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", 5), "ios");
  assert.equal(sistemaDo("Mozilla/5.0 (Windows NT 10.0; Win64; x64)"), "outro");
});

test("sem links confirmados: a pesquisa «Talixo» na loja, nunca um endereço inventado", () => {
  const vazio = { androidPacote: "", playStore: "", appStore: "" };
  assert.match(enderecoAppTalixo("android", vazio), /^https:\/\/play\.google\.com\/store\/search\?q=Talixo/);
  assert.match(enderecoAppTalixo("ios", vazio), /^itms-apps:\/\/.*term=Talixo/);
  assert.match(enderecoAppTalixo("outro", vazio), /^https:\/\/play\.google\.com\//);
});

test("com os links confirmados: Android abre a app (e cai na loja), iPhone a página da App Store", () => {
  const app = { androidPacote: "pt.exemplo.motorista", playStore: "https://play.google.com/store/apps/details?id=pt.exemplo.motorista", appStore: "https://apps.apple.com/pt/app/exemplo/id1" };
  const a = enderecoAppTalixo("android", app);
  assert.ok(a.startsWith("intent:#Intent;"));
  assert.ok(a.includes("package=pt.exemplo.motorista;"));
  assert.ok(a.includes("S.browser_fallback_url=" + encodeURIComponent(app.playStore) + ";"));
  assert.ok(a.endsWith(";end"));
  assert.equal(enderecoAppTalixo("ios", app), app.appStore);
});

test("totais por categoria: Sedan, MPV e o resto à parte", () => {
  const t = contarCategorias([
    { categoriaNome: "Sedan" }, { categoriaNome: "sedan" }, { categoriaNome: "MPV" },
    { categoriaNome: "Business" }, { categoriaNome: "" }, {}, { categoriaNome: "Talixo" },
  ]);
  assert.deepEqual(t, { Sedan: 2, MPV: 1, Business: 1, Luxo: 0, semCategoria: 3 });
  assert.deepEqual(contarCategorias([]), { Sedan: 0, MPV: 0, Business: 0, Luxo: 0, semCategoria: 0 });
});
