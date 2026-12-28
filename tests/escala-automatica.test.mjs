// A escala automática: as contas têm de dar exatamente isto (28/12). Se der diferente, algo mudou em src/lib/escalaAutomatica.ts.
import "./apoio/rede-fechada.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { distribuir } from "../src/lib/escalaAutomatica.ts";
import { dadasPeloAutomatico, horaCertaDe, linhasDoDia, guardarLinhas, marcarDada, lerDadas, porDar, prepararViagens, quemFez, quemTrabalha, razaoCurta, diasAntes, juntarDia, lerSemana, telemovelDaLista, tipoEscala } from "../src/lib/escalaPreparar.ts";

const V = [
  ["v1", "09:00", "🇪🇸 MAD → 🇵🇹 LIS", "38.7318,-9.1516", "Sedan"], ["v2", "15:20", "🇫🇷 ORY → 🇵🇹 LIS", "38.7105,-9.1421", "Sedan"],
  ["v3", "15:40", "🇩🇪 MUC → 🇵🇹 LIS", "38.7249,-9.1511", "Sedan"], ["v4", "16:40", "🇪🇸 BCN → 🇵🇹 LIS", "38.7405,-9.1484", "MPV"],
  ["v5", "16:55", "🇬🇧 LHR → 🇵🇹 LIS", "38.7276,-9.1428", "MPV"], ["v6", "21:55", "🇺🇸 EWR → 🇵🇹 LIS", "38.7304,-9.1476", "Sedan"],
].map(([id, hora, bandeira, coordsDestino, categoria]) => ({ id, hora, bandeira, coordsDestino, categoria, coordsOrigem: "38.7742,-9.1342", tipo: "CHEGADA", motorista: "" }));
const q = (nome, mpv = false, x = {}) => ({ nome, mpv, prioridade: false, ...x });
const dadas = (r) => Object.fromEntries(r.dar.map((d) => [d.id, d.motorista]).sort());
const sobras = (r) => Object.fromEntries(r.sobram.map((d) => [d.id, d.porque]).sort());

test("contas: Ana (MPV), Rui, Carlos (MPV)", () => {
  const r = distribuir(V, [q("Ana", true), q("Rui"), q("Carlos", true)]);
  assert.deepEqual(dadas(r), { v1: "Rui", v2: "Carlos", v3: "Rui", v4: "Ana", v5: "Carlos", v6: "Ana" }); assert.deepEqual(r.sobram, []);
});
test("contas: com estrela na Ana", () => assert.deepEqual(dadas(distribuir(V, [q("Ana", true, { prioridade: true }), q("Rui"), q("Carlos", true)])), { v1: "Rui", v2: "Ana", v3: "Rui", v4: "Carlos", v5: "Ana", v6: "Ana" }));
test("contas: o Rui só das 18:00 às 23:00", () => assert.deepEqual(dadas(distribuir(V, [q("Ana", true), q("Rui", false, { das: "18:00", as: "23:00" }), q("Carlos", true)])), { v1: "Carlos", v2: "Carlos", v3: "Ana", v4: "Carlos", v5: "Ana", v6: "Rui" }));
test("contas: só a Ana (MPV)", () => {
  const r = distribuir(V, [q("Ana", true)]);
  assert.deepEqual(dadas(r), { v1: "Ana", v2: "Ana", v5: "Ana", v6: "Ana" }); assert.deepEqual(Object.keys(sobras(r)), ["v3", "v4"]);
  for (const p of Object.values(sobras(r))) assert.match(p, /não cabe/);
});
test("contas: só o Rui", () => {
  const r = distribuir(V, [q("Rui")]), s = sobras(r);
  assert.deepEqual(dadas(r), { v1: "Rui", v2: "Rui", v6: "Rui" }); assert.deepEqual(Object.keys(s), ["v3", "v4", "v5"]);
  assert.match(s.v3, /não cabe/); assert.match(s.v4, /MPV/); assert.match(s.v5, /MPV/);
});

// ── O que a página entrega às contas ──
const AMANHA = { dia: "30/12/2026", hoje: "29/12/2026", agora: "12:00" }, HOJE = { ...AMANHA, dia: "29/12/2026" };
const v = (id, x = {}) => ({ id, rowIndex: id, client: `Cliente ${id}`, origin: "Aeroporto de Lisboa", destination: "Hotel Inventado", flight: "XX1", tipoViagem: "CHEGADA", pickupTime: "15:00", driver: "", status: "SOLICITADO", statusMotorista: "AGUARDANDO", concluida: false, categoriaNome: "Sedan", bandeira: "🇪🇸 MAD → 🇵🇹 LIS", coordsOrigem: "1.1,2.2", coordsDestino: "3.3,4.4", ...x });

test("tipo: chegada, recolha, tour e passeio", () => {
  assert.equal(tipoEscala(v("1")), "CHEGADA"); assert.equal(tipoEscala(v("1", { tipoViagem: "TRANSFER" })), "RECOLHA");
  assert.equal(tipoEscala(v("1", { tipoViagem: "TOUR" })), "PASSEIO"); assert.equal(tipoEscala(v("1", { tipoViagem: "TRANSFER", pontoAPonto: "PASSEIO" })), "PASSEIO");
  assert.equal(tipoEscala(v("1", { tipoViagem: "RESTAURANTE" })), "RECOLHA"); assert.equal(tipoEscala(v("1", { tipoViagem: "TRANSFER", pontoAPonto: "MESA IDA" })), "RECOLHA");
});
test("hora certa: a aterragem, senão a calculada, senão a prevista; e só hoje", () => {
  assert.equal(horaCertaDe(v("1", { arrTime: "2026-12-29 15:07", etaCalc: "15:20", etaChegada: "15:30" })), "15:07");
  assert.equal(horaCertaDe(v("1", { etaCalc: "≈ 15:20", etaChegada: "15:30" })), "15:20"); assert.equal(horaCertaDe(v("1", { etaChegada: "15:30" })), "15:30");
  const l = [v("1", { etaChegada: "15:30" })], livres = new Set(["1"]);
  assert.equal(prepararViagens(l, livres, [], HOJE)[0].horaCerta, "15:30"); assert.equal("horaCerta" in prepararViagens(l, livres, [], AMANHA)[0], false);
});
test("entram as que têm motorista e as por dar; ficam fora canceladas, acabadas e no-shows", () => {
  const l = [v("1"), v("2", { driver: "ana  inventada" }), v("3", { status: "Cancelado" }), v("4", { status: "CONCLUIDA", concluida: true, driver: "Ana Inventada" }), v("5", { statusMotorista: "NO_SHOW" }), v("6", { statusMotorista: "EM_VIAGEM", driver: "Ana Inventada" })];
  assert.deepEqual(porDar(l, AMANHA).map((x) => x.id), ["1"]);
  const p = prepararViagens(l, new Set(["1"]), ["Ana Inventada"], AMANHA);
  assert.deepEqual(p.map((x) => [x.id, x.motorista]), [["1", ""], ["2", "Ana Inventada"], ["6", "Ana Inventada"]]);
  assert.deepEqual(p[0], { id: "1", hora: "15:00", tipo: "CHEGADA", coordsOrigem: "1.1,2.2", coordsDestino: "3.3,4.4", bandeira: "🇪🇸 MAD → 🇵🇹 LIS", categoria: "Sedan", motorista: "" });
});
test("hoje só as que ainda não começaram; num dia passado, nenhuma", () => {
  const l = [v("1", { pickupTime: "11:00" }), v("2"), v("3", { statusMotorista: "A_CAMINHO" }), v("4", { pickupTime: "11:30", etaChegada: "13:10" })];
  assert.deepEqual(porDar(l, HOJE).map((x) => x.id), ["2", "4"]); assert.equal(porDar(l, { ...AMANHA, dia: "28/12/2026" }).length, 0);
});
test("o que fica no aparelho: o MPV mudado à mão e as últimas horas para sempre; vistos e estrelas só nesse dia", () => {
  const m = new Map(); globalThis.localStorage = { getItem: (k) => m.get(k) ?? null, setItem: (k, x) => m.set(k, x) };
  const D = ["Rui", "Ana", "Élio", "Carlos"].map((name) => ({ name: `${name} Inventado`, phone: "+351 900 000 001", viatura: "" })), dia = "30/12/2026", hoje = "29/12/2026";
  const l = linhasDoDia(D, dia); assert.ok(l.every((x) => !x.visto && x.mpv === undefined && x.das === "08:00" && x.as === "20:00")); assert.deepEqual(l.map((x) => x.nome[0]), ["A", "C", "É", "R"]);
  Object.assign(l[1], { visto: true, mpv: false, prioridade: true, comHoras: true, das: "18:00" }); guardarLinhas(l, dia, hoje);
  assert.deepEqual(linhasDoDia(D, dia)[1], { nome: "Carlos Inventado", visto: true, mpv: false, prioridade: true, comHoras: true, das: "18:00", as: "20:00" });
  assert.deepEqual(linhasDoDia(D, "31/12/2026")[1], { nome: "Carlos Inventado", visto: false, mpv: false, prioridade: false, comHoras: false, das: "18:00", as: "20:00" });
  assert.deepEqual(quemTrabalha(linhasDoDia(D, dia), (x) => x.mpv ?? true), [{ nome: "Carlos Inventado", mpv: false, prioridade: true, das: "18:00", as: "20:00" }]);
  marcarDada(dia, "1", "Rui Inventado", hoje); marcarDada(dia, "2", "Rui Inventado", hoje);
  const lista = [v("1", { driver: "Rui Inventado" }), v("2", { driver: "Ana Inventado" }), v("3", { driver: "Rui Inventado" })];
  assert.deepEqual(dadasPeloAutomatico(lista, lerDadas(dia), AMANHA).map((x) => x.id), ["1"], "só as que o Automático deu e ninguém mudou");
  marcarDada(dia, "1", "", hoje); assert.deepEqual(Object.keys(lerDadas(dia)), ["2"]);
  assert.equal(telemovelDaLista(D, "ana inventado"), "351900000001"); assert.equal(telemovelDaLista(D, "Outro"), "");
});
test("os últimos 7 dias: só os nomes e quem fez MPV; outro dia, começa de novo", () => {
  const m = new Map(); globalThis.localStorage = { getItem: (k) => m.get(k) ?? null, setItem: (k, x) => m.set(k, x) };
  assert.deepEqual(diasAntes("02/01/2027", 3), ["01/01/2027", "31/12/2026", "30/12/2026"]);
  const lista = [v("1", { driver: "Ana Inventada", categoriaNome: "MPV" }), v("2", { driver: "Rui Exemplo", status: "Cancelado" }), v("3")];
  assert.deepEqual(quemFez(lista), { nomes: ["ana inventada"], mpv: ["ana inventada"] });
  juntarDia(lerSemana("29/12/2026"), "28/12/2026", lista); assert.deepEqual(lerSemana("29/12/2026"), { dia: "29/12/2026", lidos: ["28/12/2026"], nomes: ["ana inventada"], mpv: ["ana inventada"] });
  assert.deepEqual(lerSemana("30/12/2026").lidos, []);
});
test("as razões curtas, só no ecrã", () => {
  const curtas = [...distribuir(V, [q("Rui", false, { das: "15:30", as: "16:59" })]).sobram, { id: "x", porque: "é um passeio" }].map((s) => razaoCurta(s.porque));
  for (const c of curtas) assert.match(c, /^(É MPV e falta quem faça MPV|Não cabe: o cliente esperava 20 min|Ninguém trabalha a essa hora|É um passeio)$/);
  assert.ok(curtas.includes("Ninguém trabalha a essa hora") && curtas.includes("É MPV e falta quem faça MPV"));
});
test("só o painel do gestor importa a escala", async () => {
  const { readdirSync, readFileSync } = await import("node:fs");
  const quem = readdirSync(new URL("../src/", import.meta.url), { recursive: true }).map(String).filter((f) => /\.tsx?$/.test(f))
    .filter((f) => /components\/admin\/Escala"|hooks\/useEscala"/.test(readFileSync(new URL(`../src/${f.replaceAll("\\", "/")}`, import.meta.url), "utf8"))).map((f) => f.replaceAll("\\", "/")).sort();
  assert.deepEqual(quem, ["app/admin/trips/page.tsx", "components/admin/Escala.tsx"]);
});
