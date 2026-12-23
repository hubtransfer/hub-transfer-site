// Bandeira do país de origem (src/lib/countryFlags.ts): «❓» do backend não se mostra. Dados inventados.
// Correr: node --test tests/bandeira.test.mjs
import "./apoio/rede-fechada.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { bandeiraDaViagem } from "../src/lib/countryFlags.ts";

test("bandeira verdadeira fica; «❓» e vazio não mostram nada", () => {
  assert.equal(bandeiraDaViagem("🇪🇸 Espanha"), "🇪🇸");
  assert.equal(bandeiraDaViagem("🇬🇧"), "🇬🇧");
  assert.equal(bandeiraDaViagem("❓"), "");
  assert.equal(bandeiraDaViagem("❓ Desconhecido"), "");
  assert.equal(bandeiraDaViagem(""), "");
  assert.equal(bandeiraDaViagem(undefined), "");
});
