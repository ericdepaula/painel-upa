import test from 'node:test';
import assert from 'node:assert/strict';
import { lerDataHora, diaDe, cidNaLista } from '../../src/dominio/util.js';
import { config } from '../../src/dominio/config.js';

test('dd/mm/aaaa hh:mm:ss', () => assert.equal(diaDe(lerDataHora('13/11/2025 08:00:00')), '2025-11-13'));
test('dd/mm/aaaa sem hora', () => assert.equal(lerDataHora('01/02/2025'), Date.UTC(2025, 1, 1) / 1000));
test('ISO aaaa-mm-dd hh:mm', () => assert.equal(lerDataHora('2025-11-13 08:30'), Date.UTC(2025, 10, 13, 8, 30) / 1000));
test('serial do Excel', () => assert.equal(diaDe(lerDataHora(45974.5)), '2025-11-13'));
test('data inexistente vira NaN', () => assert.ok(Number.isNaN(lerDataHora('31/02/2025'))));
test('vazio vira null', () => assert.equal(lerDataHora('  '), null));

test('CID na lista pelo começo do código, com ou sem ponto', () => {
  const L = config.CIDS_VIOLENCIA;
  assert.deepEqual(['T741', 'y07.1', 'Y09', 'X600', 'R51', ''].map((c) => cidNaLista(c, L)), [true, true, true, false, false, false]);
  assert.equal(cidNaLista('X600', config.CIDS_PSIQUIATRIA), true);
});

test('violência: lista combinada (Y00–Y09, R45.6, T74.x, Y07, Z61.4, Z61.6 e semelhantes)', () => {
  const L = config.CIDS_VIOLENCIA;
  const entram = ['Y00', 'Y05.0', 'Y09', 'Y07.1', 'R45.6', 'T74.0', 'T74.2', 'T74.9', 'Z61.4', 'Z61.6', 'X85', 'X99.9', 'Z04.4', 'Z04.5'];
  const ficamFora = ['R45.5', 'R45', 'T73', 'Z61.5', 'Z61.3', 'Y10', 'X84', 'Z04.3', 'X60'];
  assert.deepEqual(entram.filter((c) => !cidNaLista(c, L)), [], 'deveriam entrar');
  assert.deepEqual(ficamFora.filter((c) => cidNaLista(c, L)), [], 'deveriam ficar fora');
});
