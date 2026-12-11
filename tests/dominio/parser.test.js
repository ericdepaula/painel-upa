import test from 'node:test';
import assert from 'node:assert/strict';
import { processarLinhas } from '../../src/dominio/parser.js';
import { semAcento } from '../../src/dominio/util.js';
import { CAB, TITULO, linha, matriz, comTitulo } from './bi-sintetico.js';

const res = processarLinhas(matriz(), 'teste.xlsx');
const c = res.contadores;

test('período do título', () => { assert.deepEqual(res.periodo, { ini: '2025-11-01', fim: '2025-11-30' }); assert.equal(res.periodoDoCabecalho, true); });
test('linhas e sem data', () => { assert.equal(res.linhas, 7); assert.equal(res.semData.n, 1); assert.equal(c.semData, 1); });
test('dia = início médico (cruzou meia-noite)', () => { assert.equal(res.dias['2025-11-14'].n, 2); assert.ok(c.diaDiferente >= 1); });
test('fora do período vai para o último dia', () => { assert.equal(c.foraDepois, 1); assert.equal(res.dias['2025-11-30'].n, 2); });
test('vermelho fixado em zero', () => assert.deepEqual(res.dias['2025-11-14'].cm.VERMELHO, { s: 0, q: 1, n: 1 }));
test('negativo não vermelho conta 0', () => { assert.deepEqual(res.dias['2025-11-05'].cm.AZUL, { s: 0, q: 1, n: 1 }); assert.equal(c.scNeg, 1); });
test('cidade sem acento / outros', () => { assert.equal(res.dias['2025-11-14'].cidade['SAO VICENTE'], 1); assert.equal(res.semData.cidade.OUTROS, 1); });
test('cidade por extenso: cada cidade com o próprio nome, sem o grupo OUTROS', () => {
  assert.equal(res.dias['2025-11-14'].cidadeDet['SAO VICENTE'], 1);
  assert.equal(res.semData.cidadeDet.CAMPINAS, 1);
  assert.equal(res.semData.cidadeDet.OUTROS, undefined);
  const m = comTitulo('01/11/2025', '30/11/2025', [
    linha('B1', 'AZUL', null, null, null, '03/11/2025 10:40:00', { cidade: '  praia   grande ' }),
    linha('B2', 'AZUL', null, null, null, '03/11/2025 11:40:00', { cidade: ' ' })
  ]);
  assert.deepEqual(processarLinhas(m, 'x').dias['2025-11-03'].cidadeDet, { 'PRAIA GRANDE': 1, 'NÃO INFORMADA': 1 });
});
test('idade "67 anos"', () => assert.equal(res.dias['2025-11-30'].idade['67'], 1));
test('prioridade vazia = N/A', () => assert.equal(res.dias['2025-11-30'].prio['N/A'], 1));
test('cabeçalho com acento/espaço diferente', () => {
  const m = matriz(); m[1] = m[1].map((h) => ' ' + semAcento(h).toUpperCase() + ' ');
  assert.equal(processarLinhas(m, 'x').linhas, 7);
});
test('coluna faltando gera erro claro', () => {
  const m = matriz(); m[1] = m[1].slice(0, -1);
  assert.throws(() => processarLinhas(m, 'x'), /Início Médico/);
});
test('arquivo correto não é suspeito', () => assert.equal(res.suspeito, false));

test('violência por grupo: mulher, homem (13+), criança (0 a 12), sem idade/sexo à parte', () => {
  const d = '03/11/2025 10:00:00';
  const m = [[TITULO], CAB,
    linha('V1', 'AZUL', d, d, d, d, { cid: 'T741', sexo: 'F', idade: '30' }),
    linha('V2', 'AZUL', d, d, d, d, { cid: 'Y07.1', sexo: 'M', idade: '13' }),
    linha('V3', 'AZUL', d, d, d, d, { cid: 'X85', sexo: 'M', idade: '12' }),
    linha('V4', 'AZUL', d, d, d, d, { cid: 'Z044', sexo: 'M', idade: '' }),
    linha('V5', 'AZUL', d, d, d, d, { cid: 'Z614', sexo: 'X', idade: '40' }),
    linha('V6', 'AZUL', d, d, d, d, { cid: 'X600', sexo: 'F', idade: '30' }),
    linha('V7', 'AZUL', '05/11/2025 10:00:00', null, null, '05/11/2025 10:00:00', { cid: 'R51' })];
  const r = processarLinhas(m, 'v.xlsx');
  assert.deepEqual(r.dias['2025-11-03'].viol, { mulher: 1, homem: 1, crianca: 1, semIdade: 1, semSexo: 1 });
  assert.deepEqual(r.dias['2025-11-05'].viol, {});
});
