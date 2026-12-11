import test from 'node:test';
import assert from 'node:assert/strict';
import { processarLinhas } from '../../src/dominio/parser.js';
import { dadosVazios, mesclar } from '../../src/dominio/historico.js';
import { hash, semCodigos } from '../../src/dominio/validador.js';
import { clonar } from '../../src/dominio/util.js';
import { LINHAS, linha, matriz, comTitulo } from './bi-sintetico.js';

const res = processarLinhas(matriz(), 'teste.xlsx');
const m1 = mesclar(dadosVazios(), res, '2025-12-01T00:00:00Z');

test('mesmo código escrito de jeitos diferentes = mesma impressão', () => {
  assert.deepEqual([hash('0012345'), hash(12345), hash(' 12345 ')], [hash('12345'), hash('12345'), hash('12345')]);
});
test('impressões diferentes para códigos diferentes', () => assert.notEqual(hash('1234567'), hash('1234568')));
test('código não é gravado em claro', () => {
  assert.doesNotMatch(JSON.stringify(m1.dados), /"A1"|"A7"/);
  assert.equal(m1.dados.importacoes[0].codigos.split(',').length, 7);
});
test('repetido no próprio arquivo conta uma vez', () => {
  const m = matriz(); m.push(LINHAS[0].slice());
  const r = processarLinhas(m, 'x');
  assert.deepEqual([r.lidas, r.linhas, r.contadores.duplicados], [8, 7, 1]);
  assert.deepEqual(r.dias, res.dias);
});
test('mesmo arquivo com outro período: tudo ignorado', () => {
  const r = processarLinhas(comTitulo('01/12/2025', '31/12/2025', LINHAS), 'x', { historico: m1.dados });
  assert.deepEqual([r.lidas, r.linhas, r.contadores.jaImportados], [7, 0, 7]);
  assert.deepEqual(r.jaImportados, { 1: 7 });
});
test('arquivo parcialmente repetido: só os novos entram', () => {
  const novas = LINHAS.slice(0, 3).concat([linha('A8', 'AZUL', '02/12/2025 10:00:00', '02/12/2025 10:05:00', '02/12/2025 10:10:00', '02/12/2025 10:30:00')]);
  const r = processarLinhas(comTitulo('01/12/2025', '31/12/2025', novas), 'x', { historico: m1.dados });
  assert.deepEqual([r.linhas, r.contadores.jaImportados], [1, 3]);
  assert.deepEqual(Object.keys(r.dias), ['2025-12-02']);
});
test('mesmo período (substituição) não é tratado como duplicado', () => {
  const r = processarLinhas(matriz(), 'x', { historico: m1.dados });
  assert.deepEqual([r.linhas, r.contadores.jaImportados], [7, 0]);
});
test('sem período no título: confere contra o período deduzido', () => {
  const m = matriz(); m[0] = ['Relatório sem datas'];
  const r = processarLinhas(m, 'x', { historico: m1.dados });
  assert.deepEqual([r.periodoDoCabecalho, r.linhas], [false, 7]);   // período deduzido sobrepõe novembro -> substitui
});
test('importação antiga sem códigos é apontada', () => {
  const d = clonar(m1.dados); delete d.importacoes[0].codigos;
  assert.equal(semCodigos(d, { ini: '2025-12-01', fim: '2025-12-31' }).length, 1);
  assert.equal(semCodigos(d, { ini: '2025-11-01', fim: '2025-11-30' }).length, 0);
});
