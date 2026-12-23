// 20/12: a língua sugerida no «Novo cliente» do /assistente vem da MESMA tabela de indicativos do backend
// (HUB_DDI_IDIOMA + hubIdiomaPorTelefone_, CONFIG_E_CONSTANTES.js). Só números inventados.
// Correr: node --import ./tests/apoio/resolver-ts.mjs --test tests/indicativos.test.mjs
import "./apoio/rede-fechada.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const I = await import("../src/lib/crm/indicativos.ts");

test("as cinco línguas e os casos do Junior (+44 inglês, +34 espanhol, +55 português, América Latina espanhol)", () => {
  const casos = {
    "+351 912 345 678": "PT", "+55 11 91234 5678": "PT", "+244 923 456 789": "PT", "+258 84 123 4567": "PT",
    "+44 7700 900123": "EN", "+1 212 555 0100": "EN", "+49 151 2345 6789": "EN", "+32 470 12 34 56": "EN", "+41 79 123 45 67": "EN",
    "+34 612 345 678": "ES", "+52 55 1234 5678": "ES", "+54 9 11 1234 5678": "ES", "+57 300 123 4567": "ES", "+1 787 555 0100": "ES",
    "+33 6 12 34 56 78": "FR", "+212 612 345 678": "FR", "+221 77 123 45 67": "FR", "+1 514 555 0100": "FR",
    "+39 312 345 6789": "IT", "+378 0549 123456": "IT",
  };
  for (const [tel, L] of Object.entries(casos)) assert.equal(I.linguaPorIndicativo(tel), L, tel);
});

test("00 em vez de +, número português sem indicativo, vazio e lixo", () => {
  assert.equal(I.linguaPorIndicativo("0055 11 91234 5678"), "PT");
  assert.equal(I.linguaPorIndicativo("0034612345678"), "ES");
  assert.equal(I.linguaPorIndicativo("912345678"), "PT");
  assert.equal(I.linguaPorIndicativo("212345678"), "PT");
  assert.equal(I.linguaPorIndicativo(""), "EN");
  assert.equal(I.linguaPorIndicativo("+"), "EN");
  assert.equal(I.linguaPorIndicativo(undefined), "EN");
});

// a cópia é fiel: se o backend estiver na pasta ao lado, a tabela tem de ser a mesma, entrada por entrada
const BACK = fileURLToPath(new URL("../../hub-central-gas/CONFIG_E_CONSTANTES.js", import.meta.url));
test("a tabela é igual à do backend (HUB_DDI_IDIOMA)", { skip: !existsSync(BACK) && "sem a pasta hub-central-gas" }, () => {
  const s = readFileSync(BACK, "utf8");
  const i = s.indexOf("var HUB_DDI_IDIOMA = {");
  assert.ok(i >= 0, "HUB_DDI_IDIOMA no backend");
  const bloco = s.slice(i, s.indexOf("\n};", i));
  const back = Object.fromEntries([...bloco.matchAll(/'(\d+)':\s*'([A-Z]{2})'/g)].map((m) => [m[1], m[2]]));
  assert.deepEqual({ ...I.DDI_IDIOMA }, back);
});
