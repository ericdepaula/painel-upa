'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), path = require('path'), vm = require('vm');
const RAIZ = path.join(__dirname, '..', '..');

/* rotas: { 'GET /api/historico?para=importador': { status, corpo }, 'GET memoria://x': {...}, 'POST /api/importacoes': fn(corpo) } */
function carregar({ protocolo = 'https:', rotas = {}, dadosUpa } = {}) {
  const chamadas = [];
  const ctx = { console, URL, JSON, Promise, setTimeout };
  ctx.window = ctx; ctx.globalThis = ctx;
  ctx.location = { protocol: protocolo, origin: 'https://site' };
  if (dadosUpa) ctx.DADOS_UPA = dadosUpa;
  ctx.fetch = async (url, op = {}) => {
    const metodo = (op.method || 'GET').toUpperCase();
    const chave = metodo + ' ' + url;
    const corpo = op.body ? JSON.parse(op.body) : undefined;
    chamadas.push({ chave, corpo });
    let r = rotas[chave];
    if (typeof r === 'function') r = r(corpo);
    if (!r) r = { status: 404, corpo: { erro: 'não encontrado' } };
    return { ok: r.status >= 200 && r.status < 300, status: r.status, json: async () => r.corpo };
  };
  vm.createContext(ctx);
  ['js/core/config.js', 'js/core/util.js', 'js/core/validador.js', 'js/core/armazenamento.js', 'js/io/fonte-dados.js']
    .forEach((f) => vm.runInContext(fs.readFileSync(path.join(RAIZ, f), 'utf8'), ctx, { filename: f }));
  return { F: ctx.UPA.fonteDados, chamadas };
}

const HIST = { versao: 2, revisao: 'r1', importacoes: [{ id: 1, arquivo: 'a', periodo: { ini: '2025-11-01', fim: '2025-11-30' }, linhas: 3, notas: [], semData: { n: 0 } }], dias: [{ dia: '2025-11-03', imp: 1, n: 3 }], cidDesc: {} };

test('file:// → modo local com DADOS_UPA', async () => {
  const { F, chamadas } = carregar({ protocolo: 'file:', dadosUpa: HIST });
  const r = await F.iniciar({ para: 'painel' });
  assert.equal(r.modo, 'local');
  assert.equal(r.dados.importacoes.length, 1);
  assert.equal(chamadas.length, 0);
  assert.equal(F.modo(), 'local');
});

test('https com API 200 e url → modo online e dados baixados da url', async () => {
  const { F } = carregar({ rotas: {
    'GET /api/historico?para=painel': { status: 200, corpo: { revisao: 'r1', url: 'memoria://painel' } },
    'GET memoria://painel': { status: 200, corpo: HIST }
  } });
  const r = await F.iniciar({ para: 'painel' });
  assert.equal(r.modo, 'online');
  assert.equal(r.dados.importacoes.length, 1);
  assert.equal(F.revisao(), 'r1');
});

test('https com API 404 → cai para local', async () => {
  const { F } = carregar({ dadosUpa: HIST });
  const r = await F.iniciar({ para: 'importador' });
  assert.equal(r.modo, 'local');
  assert.equal(r.dados.importacoes.length, 1);
});

test('online com histórico vazio e DADOS_UPA presente → usa DADOS_UPA', async () => {
  const { F } = carregar({ dadosUpa: HIST, rotas: { 'GET /api/historico?para=painel': { status: 200, corpo: { revisao: null, url: null } } } });
  const r = await F.iniciar({ para: 'painel' });
  assert.equal(r.modo, 'online');
  assert.equal(r.dados.importacoes.length, 1);
  assert.equal(F.revisao(), null);
});

test('gravarImportacao online envia base = revisao atual', async () => {
  const { F, chamadas } = carregar({ rotas: {
    'GET /api/historico?para=importador': { status: 200, corpo: { revisao: 'r1', url: 'memoria://atual' } },
    'GET memoria://atual': { status: 200, corpo: HIST },
    'POST /api/importacoes': { status: 200, corpo: { revisao: 'r2', removidas: [] } }
  } });
  await F.iniciar({ para: 'importador' });
  const r = await F.gravarImportacao({ linhas: 1 }, HIST);
  assert.equal(r.status, 'gravado');
  const post = chamadas.find((c) => c.chave === 'POST /api/importacoes');
  assert.equal(post.corpo.base, 'r1');
  assert.deepEqual(post.corpo.resultado, { linhas: 1 });
});

test('409 vira erro com conflito true e a mensagem do servidor', async () => {
  const { F } = carregar({ rotas: {
    'GET /api/historico?para=importador': { status: 200, corpo: { revisao: 'r1', url: 'memoria://atual' } },
    'GET memoria://atual': { status: 200, corpo: HIST },
    'POST /api/importacoes': { status: 409, corpo: { erro: 'O histórico mudou desde que você abriu a página.' } }
  } });
  await F.iniciar({ para: 'importador' });
  await assert.rejects(F.gravarImportacao({ linhas: 1 }, HIST), (e) => e.conflito === true && e.status === 409 && /mudou/.test(e.message));
});

test('remover online usa DELETE com id e base', async () => {
  const { F, chamadas } = carregar({ rotas: {
    'GET /api/historico?para=importador': { status: 200, corpo: { revisao: 'r1', url: 'memoria://atual' } },
    'GET memoria://atual': { status: 200, corpo: HIST },
    'DELETE /api/importacoes?id=1&base=r1': { status: 200, corpo: { revisao: 'r2' } }
  } });
  await F.iniciar({ para: 'importador' });
  await F.remover(1);
  assert.ok(chamadas.some((c) => c.chave === 'DELETE /api/importacoes?id=1&base=r1'));
});
