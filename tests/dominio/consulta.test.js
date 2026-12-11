import test from 'node:test';
import assert from 'node:assert/strict';
import { processarLinhas } from '../../src/dominio/parser.js';
import { dadosVazios, mesclar } from '../../src/dominio/historico.js';
import { resumoPeriodo, vigilanciaMensal, faixas, mediaMensal, mesesNoIntervalo } from '../../src/dominio/consulta.js';
import { config } from '../../src/dominio/config.js';
import { matriz } from './bi-sintetico.js';

const m1 = mesclar(dadosVazios(), processarLinhas(matriz(), 'teste.xlsx'), '2025-12-01T00:00:00Z');

test('mês inteiro inclui o grupo sem data', () => {
  const R = resumoPeriodo(m1.dados, '2025-11-01', '2025-11-30');
  assert.deepEqual([R.total, R.n, R.nSemData], [7, 6, 1]);
});
test('recorte de dias não inclui sem data', () => {
  const R = resumoPeriodo(m1.dados, '2025-11-14', '2025-11-14');
  assert.deepEqual([R.total, R.nSemData, R.diasComDados], [2, 0, 1]);
});

const V = config.VERSAO_VIOLENCIA;
test('vigilância por mês: soma violência e psiquiatria; mês sem o dado novo fica incompleto', () => {
  const d = { importacoes: [{ id: 1 }, { id: 2, versaoViol: V }], dias: [
    { dia: '2025-10-02', imp: 1, n: 3, cid: { F410: 1, R51: 2 } },                                   // importado antes: sem viol
    { dia: '2025-11-01', imp: 2, n: 5, cid: { F20: 1, F432: 2, X600: 1, R51: 1 }, viol: { mulher: 2, crianca: 1 } },
    { dia: '2025-11-02', imp: 2, n: 2, cid: { F329: 1, T741: 1 }, viol: { homem: 1 } }
  ] };
  assert.deepEqual(vigilanciaMensal(d), [
    { mes: '2025-10', mulher: 0, homem: 0, crianca: 0, psiq: 1, completo: false },
    { mes: '2025-11', mulher: 2, homem: 1, crianca: 1, psiq: 5, completo: true }
  ]);
});

test('vigilância: mês importado com a lista antiga de CIDs de violência fica incompleto', () => {
  const d = { importacoes: [{ id: 1, versaoViol: V - 1 }, { id: 2 }], dias: [
    { dia: '2025-10-02', imp: 1, n: 1, cid: {}, viol: { mulher: 1 } },
    { dia: '2025-11-02', imp: 2, n: 1, cid: {}, viol: { homem: 1 } }        // viol sem versão = lista antiga
  ] };
  assert.deepEqual(vigilanciaMensal(d).map((m) => m.completo), [false, false]);
});

test('mesesNoIntervalo: recorta a lista mensal de "AAAA-MM" a "AAAA-MM", inclusive', () => {
  const L = ['2026-07', '2026-08', '2026-09', '2026-10'].map((mes) => ({ mes }));
  const meses = (ini, fim) => mesesNoIntervalo(L, ini, fim).map((m) => m.mes);
  assert.deepEqual(meses('2026-08', '2026-09'), ['2026-08', '2026-09']);
  assert.deepEqual(meses('2026-09', '2026-09'), ['2026-09']);
  assert.deepEqual(meses(null, null), ['2026-07', '2026-08', '2026-09', '2026-10'], 'sem limites = tudo');
  assert.deepEqual(meses('2026-09', '2026-08'), ['2026-08', '2026-09'], 'limites invertidos são trocados');
});

test('faixa geral: 18 e 19 anos contam como adulto', () => {
  assert.deepEqual(faixas({ 17: 1, 18: 2, 19: 3, 59: 1 }, 'geral').map((x) => x.n), [0, 1, 6, 0]);
});

test('média por dia de cada mês, em ordem, sem o grupo sem data', () => {
  const d = { importacoes: [], dias: [
    { dia: '2025-12-02', n: 10 }, { dia: '2025-11-01', n: 4 }, { dia: '2025-11-01', n: 2 },
    { dia: '2025-11-03', n: 6 }, { dia: '2025-12-05', n: 20 }, { dia: '2025-12-31', n: 0 }
  ] };
  assert.deepEqual(mediaMensal(d), [
    { mes: '2025-11', n: 12, dias: 2, media: 6 },
    { mes: '2025-12', n: 30, dias: 3, media: 10 }
  ]);
});
test('histórico vazio dá lista vazia', () => assert.deepEqual(mediaMensal({ dias: [], importacoes: [] }), []));
