'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { criarRepositorio, DIAS_COPIAS } = require('../../api/_lib/repositorio');
const { criarBlobFalso, criarRelogio } = require('./blob-falso');

function dadosExemplo(nImp) {
  const importacoes = [], dias = [];
  for (let i = 1; i <= nImp; i++) {
    importacoes.push({ id: i, arquivo: 'bi' + i + '.xlsx', periodo: { ini: '2025-0' + i + '-01', fim: '2025-0' + i + '-28' }, linhas: 10 * i, notas: [], semData: { n: 0 }, codigos: 'a1,b2' });
    dias.push({ dia: '2025-0' + i + '-01', imp: i, n: 10 * i });
  }
  return { versao: 2, importacoes, dias, cidDesc: {} };
}

test('ler() devolve null com blob vazio', async () => {
  const repo = criarRepositorio(criarBlobFalso());
  assert.equal(await repo.ler(), null);
});

test('gravar define revisao nova a cada chamada e grava painel.json sem codigos', async () => {
  const relogio = criarRelogio('2026-12-08T10:00:00Z');
  const blob = criarBlobFalso(relogio);
  const repo = criarRepositorio(blob, relogio);
  const g1 = await repo.gravar(dadosExemplo(1));
  relogio.avancar(1000);
  const g2 = await repo.gravar(dadosExemplo(2));
  assert.ok(g1.revisao && g2.revisao);
  assert.notEqual(g1.revisao, g2.revisao);
  const painel = JSON.parse(await blob.lerTexto('historico/painel.json'));
  assert.ok(painel.importacoes.every((im) => !('codigos' in im)));
  assert.equal(painel.revisao, g2.revisao);
  const atual = await repo.ler();
  assert.equal(atual.importacoes[0].codigos, 'a1,b2');
  assert.equal(atual.revisao, g2.revisao);
  assert.equal(await repo.revisao(), g2.revisao);
});

test('revisao() é null sem histórico', async () => {
  assert.equal(await criarRepositorio(criarBlobFalso()).revisao(), null);
});

test('guardarCopia + listarCopias ordena da mais recente', async () => {
  const relogio = criarRelogio('2026-12-08T10:00:00Z');
  const repo = criarRepositorio(criarBlobFalso(relogio), relogio);
  await repo.guardarCopia(dadosExemplo(1));
  relogio.avancar(3600 * 1000);
  const nome2 = await repo.guardarCopia(dadosExemplo(2));
  const lista = await repo.listarCopias();
  assert.equal(lista.length, 2);
  assert.equal(lista[0].nome, nome2);
  assert.equal(lista[0].importacoes, 2);
  assert.equal(lista[0].atendimentos, 30);
  assert.equal(lista[1].importacoes, 1);
  assert.ok(!nome2.includes('/') && !nome2.includes(':'));
});

test('limparCopias apaga só as com mais de 7 dias', async () => {
  assert.equal(DIAS_COPIAS, 7);
  const dia = 24 * 3600 * 1000;
  const relogio = criarRelogio('2026-12-01T10:00:00Z');
  const repo = criarRepositorio(criarBlobFalso(relogio), relogio);
  await repo.guardarCopia(dadosExemplo(1));          // t-8d
  relogio.avancar(2 * dia);
  await repo.guardarCopia(dadosExemplo(1));          // t-6d
  relogio.avancar(6 * dia);
  await repo.guardarCopia(dadosExemplo(1));          // t
  assert.equal(await repo.limparCopias(), 1);
  assert.equal((await repo.listarCopias()).length, 2);
});

test('lerCopia rejeita nome com barra ou ..', async () => {
  const repo = criarRepositorio(criarBlobFalso());
  await repo.gravar(dadosExemplo(1));
  assert.equal(await repo.lerCopia('../atual.json'), null);
  assert.equal(await repo.lerCopia('x/y.json'), null);
});

test('urlPara devolve null sem histórico e url depois de gravar', async () => {
  const repo = criarRepositorio(criarBlobFalso());
  assert.equal(await repo.urlPara('painel'), null);
  await repo.gravar(dadosExemplo(1));
  assert.equal(await repo.urlPara('painel'), 'memoria://historico/painel.json');
  assert.equal(await repo.urlPara('importador'), 'memoria://historico/atual.json');
});
