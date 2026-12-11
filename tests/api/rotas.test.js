'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { Readable } = require('node:stream');
const { criarRepositorio } = require('../../api/_lib/repositorio');
const { criarServico } = require('../../api/_lib/servico');
const historico = require('../../api/historico');
const importacoes = require('../../api/importacoes');
const copias = require('../../api/copias');
const { criarBlobFalso } = require('./blob-falso');
const { resultadoExemplo } = require('./fixtures');

function req(method, url, corpo) {
  const texto = corpo === undefined ? '' : (typeof corpo === 'string' ? corpo : JSON.stringify(corpo));
  const r = Readable.from(texto ? [Buffer.from(texto)] : []);
  r.method = method; r.url = url; r.headers = { 'content-type': 'application/json', host: 'x' };
  return r;
}
function res() {
  const r = { statusCode: 200, headers: {}, corpo: '' };
  r.setHeader = (k, v) => { r.headers[k.toLowerCase()] = v; };
  r.end = (c) => { r.corpo = c || ''; r.terminou = true; };
  r.json = () => JSON.parse(r.corpo);
  return r;
}
async function chamar(rotaMod, servico, method, url, corpo) {
  const r = res();
  await rotaMod.criar(() => servico)(req(method, url, corpo), r);
  return r;
}
function montar() { const blob = criarBlobFalso(); return { blob, servico: criarServico(criarRepositorio(blob)) }; }

test('GET /api/historico com blob vazio → 200 { revisao: null, url: null }', async () => {
  const { servico } = montar();
  const r = await chamar(historico, servico, 'GET', '/api/historico?para=painel');
  assert.equal(r.statusCode, 200);
  assert.deepEqual(r.json(), { revisao: null, url: null });
});

test('GET /api/historico?para=painel após importar → url de painel.json e corpo sem a chave dias', async () => {
  const { servico } = montar();
  const p = await chamar(importacoes, servico, 'POST', '/api/importacoes', { base: null, resultado: resultadoExemplo('2025-11-01', '2025-11-30') });
  assert.equal(p.statusCode, 200);
  const r = await chamar(historico, servico, 'GET', '/api/historico?para=painel');
  const j = r.json();
  assert.equal(j.url, 'memoria://historico/painel.json');
  assert.equal(j.revisao, p.json().revisao);
  assert.ok(!('dias' in j) && !('dados' in j));
  const i = await chamar(historico, servico, 'GET', '/api/historico?para=importador');
  assert.equal(i.json().url, 'memoria://historico/atual.json');
});

test('POST /api/importacoes com corpo de 3,5 MB → 413', async () => {
  const { servico } = montar();
  const r = await chamar(importacoes, servico, 'POST', '/api/importacoes', '{"x":"' + 'a'.repeat(3.5 * 1024 * 1024) + '"}');
  assert.equal(r.statusCode, 413);
  assert.ok(r.json().erro);
});

test('POST /api/importacoes com JSON inválido → 400', async () => {
  const { servico } = montar();
  const r = await chamar(importacoes, servico, 'POST', '/api/importacoes', '{nao é json');
  assert.equal(r.statusCode, 400);
});

test('PATCH /api/importacoes → 405', async () => {
  const { servico } = montar();
  const r = await chamar(importacoes, servico, 'PATCH', '/api/importacoes', {});
  assert.equal(r.statusCode, 405);
});

test('409 chega ao cliente com a mensagem', async () => {
  const { servico } = montar();
  await chamar(importacoes, servico, 'POST', '/api/importacoes', { base: null, resultado: resultadoExemplo('2025-11-01', '2025-11-30') });
  const r = await chamar(importacoes, servico, 'POST', '/api/importacoes', { base: null, resultado: resultadoExemplo('2025-12-01', '2025-12-31', 'B') });
  assert.equal(r.statusCode, 409);
  assert.match(r.json().erro, /mudou/);
});

test('DELETE, PUT e cópias pela API', async () => {
  const { servico } = montar();
  const p = await chamar(importacoes, servico, 'POST', '/api/importacoes', { base: null, resultado: resultadoExemplo('2025-11-01', '2025-11-30') });
  const d = await chamar(importacoes, servico, 'DELETE', '/api/importacoes?id=1&base=' + encodeURIComponent(p.json().revisao));
  assert.equal(d.statusCode, 200);
  const put = await chamar(historico, servico, 'PUT', '/api/historico', { base: d.json().revisao, dados: { versao: 2, importacoes: [], dias: [], cidDesc: {} } });
  assert.equal(put.statusCode, 200);
  const c = await chamar(copias, servico, 'GET', '/api/copias');
  assert.equal(c.json().copias.length, 2);
  const nome = c.json().copias[0].nome;
  const rest = await chamar(copias, servico, 'POST', '/api/copias', { base: put.json().revisao, copia: nome });
  assert.equal(rest.statusCode, 200);
});

test('toda resposta tem Cache-Control no-store', async () => {
  const { servico } = montar();
  for (const [mod, m, u] of [[historico, 'GET', '/api/historico'], [importacoes, 'PATCH', '/api/importacoes'], [copias, 'GET', '/api/copias']]) {
    const r = await chamar(mod, servico, m, u);
    assert.equal(r.headers['cache-control'], 'no-store');
  }
});

test('erro inesperado vira 500 sem vazar detalhes', async () => {
  const quebrado = { copias: async () => { throw new Error('segredo interno'); } };
  const errOriginal = console.error; console.error = () => {};
  try {
    const r = await chamar(copias, quebrado, 'GET', '/api/copias');
    assert.equal(r.statusCode, 500);
    assert.doesNotMatch(r.corpo, /segredo/);
  } finally { console.error = errOriginal; }
});
