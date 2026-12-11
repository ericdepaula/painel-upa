import test from 'node:test';
import assert from 'node:assert/strict';
import { criarRepositorio } from '../../api/_lib/repositorio.js';
import { criarServico } from '../../api/_lib/servico.js';
import { validarResultado } from '../../api/_lib/validar-resultado.js';
import { criarBlobFalso, criarRelogio } from './blob-falso.js';
import { resultadoExemplo } from './fixtures.js';
import { config } from '../../src/dominio/config.js';

function montar() {
  const relogio = criarRelogio('2026-12-08T10:00:00Z');
  const repo = criarRepositorio(criarBlobFalso(relogio), relogio);
  return { repo, relogio, servico: criarServico(repo) };
}

test('importar no histórico vazio com base null grava e cria revisao', async () => {
  const { repo, servico } = montar();
  const r = await servico.importar({ base: null, resultado: resultadoExemplo('2025-11-01', '2025-11-30') });
  assert.equal(r.dados.importacoes.length, 1);
  assert.ok(r.dados.revisao);
  assert.equal((await repo.ler()).revisao, r.dados.revisao);
  assert.equal((await servico.copias()).length, 0);
});

test('falha ao limpar cópias antigas não derruba uma gravação já feita', async () => {
  const { repo, servico } = montar();
  repo.limparCopias = async () => { throw new Error('Blob fora do ar'); };
  const erroOriginal = console.error; console.error = () => {};
  try {
    const r = await servico.importar({ base: null, resultado: resultadoExemplo('2025-11-01', '2025-11-30') });
    assert.equal(r.dados.importacoes.length, 1);
    assert.equal((await repo.ler()).revisao, r.dados.revisao);
  } finally { console.error = erroOriginal; }
});

test('importar com base antiga → 409, histórico intacto', async () => {
  const { repo, servico } = montar();
  await servico.importar({ base: null, resultado: resultadoExemplo('2025-11-01', '2025-11-30') });
  const antes = await repo.ler();
  await assert.rejects(servico.importar({ base: 'revisao-velha', resultado: resultadoExemplo('2025-12-01', '2025-12-31', 'B') }), { status: 409 });
  await assert.rejects(servico.importar({ base: null, resultado: resultadoExemplo('2025-12-01', '2025-12-31', 'B') }), { status: 409 });
  assert.deepEqual(await repo.ler(), antes);
  assert.equal((await servico.copias()).length, 0);
});

test('importar guarda cópia do histórico anterior', async () => {
  const { servico, relogio } = montar();
  const r1 = await servico.importar({ base: null, resultado: resultadoExemplo('2025-11-01', '2025-11-30') });
  relogio.avancar(1000);
  const r2 = await servico.importar({ base: r1.dados.revisao, resultado: resultadoExemplo('2025-12-01', '2025-12-31', 'B') });
  assert.equal(r2.dados.importacoes.length, 2);
  const copias = await servico.copias();
  assert.equal(copias.length, 1);
  assert.equal(copias[0].importacoes, 1);
});

test('importar período sobreposto devolve as removidas', async () => {
  const { servico } = montar();
  const r1 = await servico.importar({ base: null, resultado: resultadoExemplo('2025-11-01', '2025-11-30') });
  const r2 = await servico.importar({ base: r1.dados.revisao, resultado: resultadoExemplo('2025-11-01', '2025-11-30', 'C') });
  assert.equal(r2.removidas.length, 1);
  assert.equal(r2.dados.importacoes.length, 1);
});

test('remover id inexistente → 404', async () => {
  const { servico } = montar();
  const r1 = await servico.importar({ base: null, resultado: resultadoExemplo('2025-11-01', '2025-11-30') });
  await assert.rejects(servico.remover({ base: r1.dados.revisao, id: 99 }), { status: 404 });
});

test('remover id existente tira a importação e os dias', async () => {
  const { servico } = montar();
  const r1 = await servico.importar({ base: null, resultado: resultadoExemplo('2025-11-01', '2025-11-30') });
  const r2 = await servico.remover({ base: r1.dados.revisao, id: 1 });
  assert.deepEqual([r2.dados.importacoes.length, r2.dados.dias.length], [0, 0]);
});

test('restaurar cópia apagada → 404 com a mensagem dos 7 dias', async () => {
  const { servico } = montar();
  const r1 = await servico.importar({ base: null, resultado: resultadoExemplo('2025-11-01', '2025-11-30') });
  await assert.rejects(servico.restaurar({ base: r1.dados.revisao, copia: '2026-11-01T00-00-00-000Z-abcd.json' }),
    { status: 404, message: 'Esta cópia não existe mais (cópias têm 7 dias).' });
});

test('restaurar cópia volta o histórico e guarda o atual como cópia', async () => {
  const { servico, relogio } = montar();
  const r1 = await servico.importar({ base: null, resultado: resultadoExemplo('2025-11-01', '2025-11-30') });
  relogio.avancar(1000);
  const r2 = await servico.importar({ base: r1.dados.revisao, resultado: resultadoExemplo('2025-12-01', '2025-12-31', 'B') });
  const [copia] = await servico.copias();
  relogio.avancar(1000);
  const r3 = await servico.restaurar({ base: r2.dados.revisao, copia: copia.nome });
  assert.equal(r3.dados.importacoes.length, 1);
  assert.equal((await servico.copias()).length, 2);
});

test('validarResultado rejeita entradas inválidas', () => {
  const ok = resultadoExemplo('2025-11-01', '2025-11-30');
  assert.equal(validarResultado(ok), ok);
  const sem = (mut) => { const r = JSON.parse(JSON.stringify(ok)); mut(r); return r; };
  assert.throws(() => validarResultado(sem((r) => { delete r.dias; })), { status: 400 });
  assert.throws(() => validarResultado(sem((r) => { r.periodo.ini = '01/11/2025'; })), { status: 400 });
  assert.throws(() => validarResultado(sem((r) => { r.codigos[0] = 'ABC!'; })), { status: 400 });
  assert.throws(() => validarResultado(sem((r) => { r.codigos.pop(); })), { status: 400 });
  assert.throws(() => validarResultado(sem((r) => { r.linhas = 0; })), { status: 400 });
  assert.throws(() => validarResultado(null), { status: 400 });
  const dia = Object.keys(ok.dias)[0];
  assert.throws(() => validarResultado(sem((r) => { r.dias[dia].cidadeDet = { SANTOS: 'x' }; })), { status: 400 });
});

test('versão da lista de violência: aceita a atual, recusa uma inventada', () => {
  const ok = resultadoExemplo('2025-11-01', '2025-11-30');
  assert.equal(ok.versaoViol, config.VERSAO_VIOLENCIA);
  assert.equal(validarResultado(ok), ok);
  for (const v of ['2', 0, 1.5, config.VERSAO_VIOLENCIA + 1]) {
    assert.throws(() => validarResultado({ ...ok, versaoViol: v }), { status: 400 }, 'aceitou ' + v);
  }
});

test('substituir com dados inválidos → 400', async () => {
  const { servico } = montar();
  await assert.rejects(servico.substituir({ base: null, dados: { importacoes: 'x' } }), { status: 400 });
});

test('substituir grava o histórico inteiro', async () => {
  const { servico } = montar();
  const r1 = await servico.importar({ base: null, resultado: resultadoExemplo('2025-11-01', '2025-11-30') });
  const r2 = await servico.substituir({ base: r1.dados.revisao, dados: { versao: 1, importacoes: [], dias: [], cidDesc: {} } });
  assert.equal(r2.dados.importacoes.length, 0);
  assert.equal((await servico.copias()).length, 1);
});
