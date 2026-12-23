// Um hotel só vê as suas reservas (caso do Lioz, 18/12/2026).
// Correr: node --test tests/portal-hotel-url.test.mjs
import "./apoio/rede-fechada.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { urlDoPortal, ehUrlCentral, apagarDadosPortal, CHAVES_DADOS_PORTAL } from "../src/lib/portalHotelUrl.ts";

const CENTRAL = "https://script.google.com/macros/s/CENTRAL123/exec";
const HOTEL = "https://script.google.com/macros/s/HOTEL456/exec";

test("hotel sem URL própria não recebe a Central", () => {
  assert.equal(urlDoPortal("hotel", null, CENTRAL), "");
  assert.equal(urlDoPortal("hotel", "", CENTRAL), "");
  assert.equal(urlDoPortal("hotel", "   ", CENTRAL), "");
});

test("hotel com a Central guardada como URL também fica sem nada", () => {
  assert.equal(urlDoPortal("hotel", CENTRAL, CENTRAL), "");
  assert.equal(urlDoPortal("hotel", CENTRAL + "/", CENTRAL), "");
  assert.equal(urlDoPortal("hotel", " " + CENTRAL.toUpperCase(), CENTRAL), "");
});

test("só a conta TEST, com crachá, usa a Central guardada", () => {
  const TEST = { code: "TEST", cracha: "falso" };
  assert.equal(urlDoPortal("hotel", CENTRAL, CENTRAL, TEST), CENTRAL);
  assert.equal(urlDoPortal("hotel", CENTRAL, CENTRAL, { ...TEST, code: " test " }), CENTRAL);
  // uma variante da URL sai certa: o crachá só segue para a URL exata
  assert.equal(urlDoPortal("hotel", CENTRAL + "/", CENTRAL, TEST), CENTRAL);
  // sem crachá (a Central mandava tudo) ou sem URL guardada: nada
  assert.equal(urlDoPortal("hotel", CENTRAL, CENTRAL, { code: "TEST" }), "");
  assert.equal(urlDoPortal("hotel", null, CENTRAL, TEST), "");
  assert.equal(urlDoPortal("hotel", HOTEL, CENTRAL, TEST), HOTEL);
});

test("os hotéis verdadeiros continuam sem a Central", () => {
  for (const code of ["LIOZ", "ELH", "EMH", "GDA", "TESTE", "TEST2", "HTEST", "", undefined]) {
    assert.equal(urlDoPortal("hotel", CENTRAL, CENTRAL, { code, cracha: "falso" }), "", String(code));
  }
  assert.equal(urlDoPortal("hotel", CENTRAL, CENTRAL, null), "");
});

test("hotel com URL própria usa a dele", () => {
  assert.equal(urlDoPortal("hotel", HOTEL, CENTRAL), HOTEL);
});

test("admin e outros papéis usam a Central", () => {
  assert.equal(urlDoPortal("admin", HOTEL, CENTRAL), CENTRAL);
  assert.equal(urlDoPortal(undefined, null, CENTRAL), CENTRAL);
});

test("ehUrlCentral", () => {
  assert.equal(ehUrlCentral("", CENTRAL), false);
  assert.equal(ehUrlCentral(HOTEL, CENTRAL), false);
  assert.equal(ehUrlCentral(CENTRAL, CENTRAL), true);
});

test("entrar/sair apaga a lista guardada do portal", () => {
  const apagadas = [];
  apagarDadosPortal({ removeItem: (k) => apagadas.push(k) });
  assert.deepEqual(apagadas, [...CHAVES_DADOS_PORTAL]);
  assert.ok(apagadas.includes("partnershipTransferData_v2"));
  assert.ok(apagadas.includes("webappUrl"));
});
