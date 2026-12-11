import test from 'node:test';
import assert from 'node:assert/strict';
import { processarLinhas } from '../../src/dominio/parser.js';
import { dadosVazios, mesclar } from '../../src/dominio/historico.js';
import { resumoPeriodo, vigilanciaMensal, cidadesMensal } from '../../src/dominio/consulta.js';
import { abasDoPainel, nomeArquivo } from '../../src/dominio/exportacao.js';
import { matriz, carregarXlsx } from './bi-sintetico.js';
import { gerarXlsx } from '../../src/dados/planilha.js';

const dados = mesclar(dadosVazios(), processarLinhas(matriz(), 'teste.xlsx'), '2025-12-01T00:00:00Z').dados;
const R = resumoPeriodo(dados, '2025-11-01', '2025-11-30');
const abas = abasDoPainel({ dados, resumo: R, grupoIdade: 'geral', vigilancia: vigilanciaMensal(dados), cidades: cidadesMensal(dados) });
const aba = (nome) => abas.find((a) => a.nome === nome);

test('exportação: uma aba por quadro do painel, com nomes válidos no Excel', () => {
  assert.deepEqual(abas.map((a) => a.nome), ['Resumo', 'Por dia', 'Média mensal', 'Classificação', 'Faixa etária',
    'Sexo', 'Especialidade', 'Cidade', 'Cidades por mês', 'CIDs', 'Tempos', 'Violência e psiquiatria']);
  abas.forEach((a) => {
    assert.ok(a.nome.length <= 31 && !/[\\/?*[\]:]/.test(a.nome), a.nome);
    assert.ok(a.linhas.length >= 2, a.nome + ' sem linhas');
  });
});

test('exportação: números saem como número (somáveis no Excel) e batem com o resumo', () => {
  const resumo = Object.fromEntries(aba('Resumo').linhas);
  assert.equal(resumo['Período'], '01/11/2025 a 30/11/2025');
  assert.equal(resumo['Atendimentos'], R.total);
  assert.equal(typeof resumo['Média por dia'], 'number');
  const porDia = aba('Por dia').linhas.slice(1);
  assert.equal(porDia.reduce((s, l) => s + l[1], 0), R.n);
  assert.match(porDia[0][0], /^\d\d\/\d\d\/\d{4}$/);
  const prio = aba('Classificação').linhas.slice(1);
  assert.equal(prio.reduce((s, l) => s + l[1], 0), R.total);
  prio.forEach((l) => assert.equal(typeof l[2], 'number'));
});

test('exportação: todos os CIDs do período, não só os 10 primeiros, com a descrição', () => {
  const cids = aba('CIDs').linhas;
  assert.deepEqual(cids[0], ['CID', 'Descrição', 'Atendimentos', '%']);
  assert.equal(cids.length - 1, Object.keys(R.cid).length);
});

test('exportação: mês de violência sem dado sai como "sem dado", não como zero', () => {
  const vig = [{ mes: '2025-10', mulher: 0, homem: 0, crianca: 0, psiq: 4, completo: false },
    { mes: '2025-11', mulher: 2, homem: 1, crianca: 0, psiq: 5, completo: true }];
  const a = abasDoPainel({ dados, resumo: R, grupoIdade: 'geral', vigilancia: vig }).find((x) => x.nome === 'Violência e psiquiatria');
  assert.deepEqual(a.linhas, [['Mês', 'Mulher', 'Homem', 'Criança', 'Psiquiatria'],
    ['outubro de 2025', 'sem dado', 'sem dado', 'sem dado', 4],
    ['novembro de 2025', 2, 1, 0, 5]]);
});

test('exportação: cidades por mês com quantidade e %, mês sem dado e linha de total', () => {
  const cid = [{ mes: '2025-10', n: 3, cidades: {}, completo: false },
    { mes: '2025-11', n: 4, cidades: { SANTOS: 3, CAMPINAS: 1 }, completo: true }];
  const a = abasDoPainel({ dados, resumo: R, grupoIdade: 'geral', vigilancia: [], cidades: cid }).find((x) => x.nome === 'Cidades por mês');
  assert.deepEqual(a.linhas, [
    ['Cidade', 'outubro de 2025', '%', 'novembro de 2025', '%', 'Total', '%'],
    ['SANTOS', 'sem dado', '', 3, 75, 3, 75],
    ['CAMPINAS', 'sem dado', '', 1, 25, 1, 25],
    ['Total', 'sem dado', '', 4, 100, 4, 100]
  ]);
});

test('exportação: cidades por mês com a coluna "Sem data" quando houver', () => {
  const cid = [{ mes: '2025-11', n: 4, cidades: { SANTOS: 3, CAMPINAS: 1 }, completo: true }];
  const a = abasDoPainel({ dados, resumo: R, grupoIdade: 'geral', vigilancia: [], cidades: cid,
    cidadesSemData: { n: 1, cidades: { CAMPINAS: 1 } } }).find((x) => x.nome === 'Cidades por mês');
  assert.deepEqual(a.linhas, [
    ['Cidade', 'novembro de 2025', '%', 'Sem data', '%', 'Total', '%'],
    ['SANTOS', 3, 75, 0, 0, 3, 60],
    ['CAMPINAS', 1, 25, 1, 100, 2, 40],
    ['Total', 4, 100, 1, 100, 5, 100]
  ]);
});

test('exportação: nome do arquivo com o período', () => {
  assert.equal(nomeArquivo('2025-11-01', '2025-11-30'), 'painel-upa-2025-11-01-a-2025-11-30.xlsx');
});

test('exportação: o .xlsx gerado abre com as mesmas abas e valores', () => {
  const XLSX = carregarXlsx();
  const wb = XLSX.read(gerarXlsx(abas), { type: 'array' });
  assert.deepEqual(wb.SheetNames, abas.map((a) => a.nome));
  const lido = XLSX.utils.sheet_to_json(wb.Sheets['Por dia'], { header: 1 });
  assert.deepEqual(lido, aba('Por dia').linhas);
});
