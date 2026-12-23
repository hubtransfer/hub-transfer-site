// A prova de que nenhum teste chega ao mundo real, com um endereço que não existe (.invalid). Correr ANTES dos outros:
// node --test tests/rede-fechada.e2e.mjs
import "./apoio/rede-fechada-browser.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";

const correr = (caso, motor = "chromium") => new Promise((r) => {
  const env = { ...process.env, FUGA_CASO: caso, FUGA_MOTOR: motor }; delete env.NODE_TEST_CONTEXT; delete env.NODE_OPTIONS;
  const p = spawn(process.execPath, ["--test", "tests/apoio/fuga-de-ensaio.mjs"], { env });
  let t = ""; p.stdout.on("data", (d) => (t += d)); p.stderr.on("data", (d) => (t += d));
  p.on("close", (codigo) => r({ codigo, t }));
});
const apanhado = ({ codigo, t }, onde) => { assert.notEqual(codigo, 0, t); assert.match(t, new RegExp(`REDE FECHADA: \\d+ pedido\\(s\\)[^\\n]*servidor-verdadeiro\\.invalid[^\\n]*\\(${onde}\\)`), t); };

for (const motor of ["chromium", "webkit"]) {
  test(`${motor}: um pedido directo é cortado e o teste falha`, async () => apanhado(await correr("directo", motor), "browser"));
  test(`${motor}: um teste que não sai para fora passa`, async () => { const r = await correr("limpo", motor); assert.equal(r.codigo, 0, r.t); });
}
test("fechar a página com um pedido «keepalive» interceptado: o que sair é cortado e o teste falha", async () => {
  const [c, w] = await Promise.all([correr("fechar", "chromium"), correr("fechar", "webkit")]);
  console.log(`   escapou ao interceptor: chromium ${c.codigo !== 0 ? "SIM" : "não"} · webkit ${w.codigo !== 0 ? "SIM" : "não"}`);
  for (const r of [c, w]) if (r.codigo !== 0) apanhado(r, "browser");
  assert.ok(c.codigo !== 0 || w.codigo !== 0, "a fuga de hoje reproduz-se em pelo menos um");
});
test("o próprio teste e os servidores que ele arranca também não saem", async () => {
  apanhado(await correr("node"), "teste");
  apanhado(await correr("filho"), "servidor local");
});
