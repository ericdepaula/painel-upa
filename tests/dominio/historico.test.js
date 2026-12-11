import test from 'node:test';
import assert from 'node:assert/strict';
import { processarLinhas } from '../../src/dominio/parser.js';
import { dadosVazios, mesclar, removerImportacao } from '../../src/dominio/historico.js';
import { config } from '../../src/dominio/config.js';
import { matriz } from './bi-sintetico.js';

const res = processarLinhas(matriz(), 'teste.xlsx');
const m1 = mesclar(dadosVazios(), res, '2025-12-01T00:00:00Z');

test('mesclar não altera o resultado original', () => assert.equal(res.dias['2025-11-03'].imp, undefined));
test('a importação guarda a versão da lista de CIDs de violência usada', () => {
  assert.ok(Number.isInteger(config.VERSAO_VIOLENCIA) && config.VERSAO_VIOLENCIA >= 2, 'versão da lista definida em config');
  assert.equal(res.versaoViol, config.VERSAO_VIOLENCIA);
  assert.equal(m1.dados.importacoes[0].versaoViol, config.VERSAO_VIOLENCIA);
});
test('mesclar grava dias e importação', () => {
  assert.equal(m1.dados.importacoes.length, 1);
  assert.equal(m1.dados.dias.length, Object.keys(res.dias).length);
});
test('período sobreposto substitui', () => {
  const m2 = mesclar(m1.dados, res, '2025-12-02T00:00:00Z');
  assert.deepEqual([m2.removidas.length, m2.dados.importacoes.length, m2.dados.dias.length], [1, 1, m1.dados.dias.length]);
});
test('remover importação', () => {
  const d = removerImportacao(m1.dados, 1);
  assert.deepEqual([d.importacoes.length, d.dias.length], [0, 0]);
});
