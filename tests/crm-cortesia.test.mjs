// 22/12: a mesa de cortesia num transfer ou passeio — as contas puras.
// Correr: node --import ./tests/apoio/resolver-ts.mjs --test tests/crm-cortesia.test.mjs
import "./apoio/rede-fechada.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { MESA_VAZIA, chavePreco, corpoVenda, faltaNaVenda, mudarServico, textoCampo, textoMesa } from "../src/lib/crm/venda.ts";

const T = { codigo: "TRANSFER", nome: "Transfer", viagens: 1, transfer: true, cortesia: true }, P = { codigo: "PASSEIO_SINTRA", nome: "Passeio a Sintra", viagens: 1, transfer: false, cortesia: true };
const J = { codigo: "MESA_IDA", nome: "Mesa com ida", viagens: 1, transfer: false, cortesia: false }, ANTIGO = { ...T, cortesia: undefined }, L = [T, P, J], HOJE = "2026-12-22";
const REST = { texto: "Restaurante Exemplo, Lisboa" };
const base = { servico: "TRANSFER", data: "2026-12-30", hora: "14:20", horaMesa: "", recolhaManual: false, origem: { texto: "Aeroporto de Lisboa" }, origemAero: true, destino: { texto: "Hotel Exemplo" }, destinoAero: false, pessoas: 2, malasGrandes: 0, malasCabine: 0, criancas: [], voo: "", nome: "Cliente Exemplo", preco: "", nota: "", cortesia: null };
const mesa = (o) => ({ ...MESA_VAZIA, restaurante: REST, horaMesa: "20:30", ...o });

test("só vai quando foi escolhida; o dia e as pessoas seguem a viagem até lhes mexerem", () => {
  assert.equal("cortesia" in corpoVenda(base, L), false);
  const c = corpoVenda({ ...base, cortesia: mesa() }, L);
  assert.deepEqual(c.cortesia, { restaurante: REST, data: "2026-12-30", horaMesa: "20:30", pessoas: 2 });
  assert.equal("horaMesa" in c, false, "horaMesa fora da cortesia é só dos jantares");
  assert.deepEqual(corpoVenda({ ...base, pessoas: 3, cortesia: mesa({ data: "2026-12-31", pessoas: 5 }) }, L).cortesia, { restaurante: REST, data: "2026-12-31", horaMesa: "20:30", pessoas: 5 });
});
test("nunca muda o preço", () => assert.equal(chavePreco(base), chavePreco({ ...base, cortesia: mesa() })));
test("escolhida, os quatro dados são obrigatórios", () => {
  assert.deepEqual(faltaNaVenda({ ...base, cortesia: mesa() }, L, HOJE), []);
  assert.deepEqual(faltaNaVenda({ ...base, cortesia: { ...MESA_VAZIA, data: "", pessoas: 0 } }, L, HOJE), ["o restaurante da mesa", "o dia da mesa", "a hora da mesa", "as pessoas da mesa"]);
  assert.deepEqual(faltaNaVenda({ ...base, cortesia: mesa({ data: "2026-12-21" }) }, L, HOJE), ["o dia da mesa"]);
});
test("um serviço sem «cortesia: true» não a leva, nem com o HUB-Central antigo", () => {
  const com = { ...base, cortesia: mesa() };
  assert.equal(mudarServico(com, J).cortesia, null);
  assert.equal(mudarServico(com, ANTIGO).cortesia, null, "o mesmo código, sem o campo");
  assert.deepEqual(mudarServico(com, P).cortesia, mesa(), "do transfer para o passeio fica");
  assert.equal("cortesia" in corpoVenda(com, [ANTIGO]), false);
  assert.deepEqual(faltaNaVenda({ ...base, cortesia: MESA_VAZIA }, [ANTIGO], HOJE), []);
});
test("os textos dos erros e do resumo", () => {
  const e = (campo, motivo) => textoCampo({ campo, motivo });
  assert.deepEqual([e("cortesia.restaurante", "invalido"), e("cortesia.data", "formato"), e("cortesia.data", "passado"), e("cortesia.data", "longe"), e("cortesia.horaMesa", "formato"), e("cortesia.pessoas", "invalido"), e("cortesia", "servico"), e("cortesia", "invalida")],
    ["Escolha o restaurante da mesa de cortesia.", "Escolha o dia da mesa.", "O dia e a hora da mesa já passaram.", "A mesa está a mais de um ano.", "Escolha a hora da mesa.", "Quantas pessoas na mesa? (1 a 16)", "Este serviço não leva mesa de cortesia.", "Confirme os dados da mesa."]);
  assert.equal(textoMesa({ restaurante: "Restaurante Exemplo", data: "2026-12-29", horaMesa: "20:30", pessoas: 1 }), "Restaurante Exemplo · 29/12/2026 às 20:30 · 1 pessoa");
});
