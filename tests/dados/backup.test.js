import test from 'node:test';
import assert from 'node:assert/strict';
import { nomeArquivo, paraTexto, deTexto } from '../../src/dados/backup.js';

const HIST = { versao: 2, importacoes: [{ id: 1, arquivo: 'a', periodo: { ini: '2025-11-01', fim: '2025-11-30' }, linhas: 3, notas: [], semData: { n: 0 }, codigos: 'h1,h2,h3' }], dias: [{ dia: '2025-11-03', imp: 1, n: 3 }], cidDesc: {} };

test('nomeArquivo usa a data local', () => assert.equal(nomeArquivo(new Date(2026, 11, 11)), 'historico-upa-2026-12-11.json'));

test('paraTexto/deTexto ida e volta, sem revisao', () => {
  const t = paraTexto({ ...HIST, revisao: 'r9' });
  assert.ok(!('revisao' in JSON.parse(t)));
  assert.deepEqual(deTexto(t), HIST);
});

test('deTexto aceita o formato antigo dados.js com BOM', () => {
  const antigo = '﻿window.DADOS_UPA = ' + JSON.stringify(HIST) + ';\n';
  assert.deepEqual(deTexto(antigo), HIST);
});

test('deTexto recusa arquivo que não é histórico', () => {
  assert.throws(() => deTexto('{"a":1}'), /não parece/);
  assert.throws(() => deTexto('isso não é json'));
});
