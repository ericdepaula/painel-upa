import test from 'node:test';
import assert from 'node:assert/strict';
import { carregarXlsx, matriz, csv } from '../dominio/bi-sintetico.js';
import { processarLinhas } from '../../src/dominio/parser.js';
import { lerBytes } from '../../src/dados/planilha.js';

const XLSX = carregarXlsx();
const res = processarLinhas(matriz(), 'teste.xlsx');

test('CSV com datas dd/mm mantém os dias certos (regressão)', () => {
  const r = processarLinhas(lerBytes(new Uint8Array(Buffer.from(csv(matriz()), 'utf8'))), 'x.csv');
  assert.deepEqual(Object.keys(r.dias).sort(), Object.keys(res.dias).sort());
  assert.deepEqual(r.contadores, res.contadores);
});
test('XLSX gerado mantém os dias certos', () => {
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(matriz()), 'BI');
  const bytes = new Uint8Array(XLSX.write(wb, { type: 'array', bookType: 'xlsx' }));
  assert.deepEqual(processarLinhas(lerBytes(bytes), 'x.xlsx').contadores, res.contadores);
});
