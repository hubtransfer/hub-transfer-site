// Nenhum teste pode esquecer o bloqueio da rede (tests/apoio/rede-fechada.mjs). A prova de que ele corta: tests/rede-fechada.e2e.mjs.
import "./apoio/rede-fechada.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { inofensivo } from "./apoio/rede-fechada.mjs";

const aqui = new URL("./", import.meta.url), ler = (f) => readFileSync(new URL(f, aqui), "utf8");
const testes = readdirSync(aqui).filter((f) => f.endsWith(".mjs") && f !== "rede-fechada.test.mjs"), apoio = readdirSync(new URL("apoio/", aqui)).filter((f) => f.endsWith(".mjs")).map((f) => `apoio/${f}`);

test("todos os testes fecham a rede no primeiro import; quem usa browsers fecha-os também", () => {
  for (const f of [...testes, ...apoio.filter((f) => /apoio\/(medir|fuga)/.test(f))]) {
    const s = ler(f), primeiro = /^import .*$/m.exec(s)?.[0] ?? "";
    assert.match(primeiro, /^import "\.\/(apoio\/)?rede-fechada(-browser)?\.mjs";/, `${f}: o primeiro import tem de ser o rede-fechada`);
    if (/from "playwright|import\("playwright/.test(s)) assert.match(primeiro, /-browser\.mjs/, `${f}: usa browsers, falta o rede-fechada-browser`);
  }
});

test("a app do motorista fecha-se com srv.fecharApp, nunca com page.close()", () => {
  for (const f of testes.filter((f) => ler(f).includes("backend-motorista"))) assert.ok(!/page\.close\(\)/.test(ler(f)), f);
});

test("a HUB-Central, o site publicado e a Stripe fazem falhar; os números de viagem são impossíveis", () => {
  for (const h of ["script.google.com", "script.googleusercontent.com", "hubtransfer.pt", "hub-transfer-site.vercel.app", "api.stripe.com", "api.z-api.io", "xscript.google.com"]) assert.equal(inofensivo(h), false, h);
  assert.equal(inofensivo("maps.googleapis.com:443"), true);
  for (const f of testes.filter((f) => f.endsWith(".e2e.mjs"))) for (const m of ler(f).matchAll(/rowIndex: *"?(\d+)|"(\d+) - test"/g)) assert.ok(Number(m[1] ?? m[2]) > 10_000_000, `${f}: ${m[0]}`);
});

test("um servidor arrancado por um teste nunca fica com o endereço verdadeiro da HUB-Central", () => {
  const ver = (env) => spawnSync(process.execPath, ["-p", "process.env.GAS_WEBAPP_URL"], { env, encoding: "utf8" }).stdout.trim();
  assert.equal(ver(undefined), "http://127.0.0.1:9/fechado");
  assert.equal(ver({ ...process.env, GAS_WEBAPP_URL: "https://script.google.com/macros/s/x/exec" }), "http://127.0.0.1:9/fechado");
  assert.equal(ver({ ...process.env, GAS_WEBAPP_URL: "http://127.0.0.1:4000/exec" }), "http://127.0.0.1:4000/exec");
});
