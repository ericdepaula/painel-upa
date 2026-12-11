import test from 'node:test';
import assert from 'node:assert/strict';

const HIST = { versao: 2, revisao: 'r1', importacoes: [{ id: 1, arquivo: 'a', periodo: { ini: '2025-11-01', fim: '2025-11-30' }, linhas: 3, notas: [], semData: { n: 0 } }], dias: [{ dia: '2025-11-03', imp: 1, n: 3 }], cidDesc: {} };

/* Cada teste carrega uma cópia nova do módulo (o estado da revisão fica dentro dele).
 * rotas: { 'GET /api/historico?para=painel': { status, corpo }, 'POST /api/importacoes': fn(corpo) } */
let n = 0;
async function carregar(rotas = {}) {
  const chamadas = [];
  globalThis.fetch = async (url, op = {}) => {
    const chave = (op.method || 'GET').toUpperCase() + ' ' + url;
    const corpo = op.body ? JSON.parse(op.body) : undefined;
    chamadas.push({ chave, corpo });
    let r = rotas[chave];
    if (typeof r === 'function') r = r(corpo);
    if (!r) r = { status: 404, corpo: { erro: 'não encontrado' } };
    return { ok: r.status >= 200 && r.status < 300, status: r.status, json: async () => r.corpo };
  };
  const api = await import('../../src/dados/api.js?copia=' + (++n));
  return { api, chamadas };
}
const ONLINE = (para) => ({
  ['GET /api/historico?para=' + para]: { status: 200, corpo: { revisao: 'r1', url: 'memoria://atual' } },
  'GET memoria://atual': { status: 200, corpo: HIST }
});

test('API responde com url → baixa o histórico da url e guarda a revisão', async () => {
  const { api } = await carregar(ONLINE('painel'));
  const r = await api.iniciar({ para: 'painel' });
  assert.equal(r.dados.importacoes.length, 1);
  assert.equal(api.revisao(), 'r1');
});

test('histórico ainda vazio no site → dados vazios', async () => {
  const { api } = await carregar({ 'GET /api/historico?para=painel': { status: 200, corpo: { revisao: null, url: null } } });
  const r = await api.iniciar({ para: 'painel' });
  assert.deepEqual(r.dados.importacoes, []);
  assert.equal(api.revisao(), null);
});

test('API fora do ar → iniciar rejeita com status', async () => {
  const { api } = await carregar({ 'GET /api/historico?para=painel': { status: 500, corpo: { erro: 'falhou' } } });
  await assert.rejects(api.iniciar({ para: 'painel' }), (e) => e.status === 500);
});

test('sem rede → iniciar rejeita (não vira painel vazio)', async () => {
  const { api } = await carregar();
  globalThis.fetch = async () => { throw new TypeError('Failed to fetch'); };
  await assert.rejects(api.iniciar({ para: 'painel' }));
});

test('gravarImportacao envia base = revisao atual', async () => {
  const { api, chamadas } = await carregar({ ...ONLINE('importador'), 'POST /api/importacoes': { status: 200, corpo: { revisao: 'r2', removidas: [] } } });
  await api.iniciar({ para: 'importador' });
  const r = await api.gravarImportacao({ linhas: 1 });
  assert.equal(r.status, 'gravado');
  const post = chamadas.find((c) => c.chave === 'POST /api/importacoes');
  assert.equal(post.corpo.base, 'r1');
  assert.deepEqual(post.corpo.resultado, { linhas: 1 });
});

test('409 vira erro com conflito true e a mensagem do servidor', async () => {
  const { api } = await carregar({ ...ONLINE('importador'), 'POST /api/importacoes': { status: 409, corpo: { erro: 'O histórico mudou desde que você abriu a página.' } } });
  await api.iniciar({ para: 'importador' });
  await assert.rejects(api.gravarImportacao({ linhas: 1 }), (e) => e.conflito === true && e.status === 409 && /mudou/.test(e.message));
});

test('remover usa DELETE com id e base', async () => {
  const { api, chamadas } = await carregar({ ...ONLINE('importador'), 'DELETE /api/importacoes?id=1&base=r1': { status: 200, corpo: { revisao: 'r2' } } });
  await api.iniciar({ para: 'importador' });
  await api.remover(1);
  assert.ok(chamadas.some((c) => c.chave === 'DELETE /api/importacoes?id=1&base=r1'));
});
