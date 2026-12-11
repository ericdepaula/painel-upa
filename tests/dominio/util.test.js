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
