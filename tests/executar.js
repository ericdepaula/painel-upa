/* Testes do núcleo. Rodar na pasta do projeto:  node tests/executar.js
 * Usa só dados sintéticos (nenhum dado de paciente). */
'use strict';
var fs = require('fs'), path = require('path'), vm = require('vm');
var RAIZ = path.join(__dirname, '..');

function carregar(arquivos) {
  var ctx = { console: console }; ctx.globalThis = ctx; vm.createContext(ctx);
  arquivos.forEach(function (f) { vm.runInContext(fs.readFileSync(path.join(RAIZ, f), 'utf8'), ctx, { filename: f }); });
  return ctx;
}
var ctx = carregar([
  'assets/vendor/xlsx.full.min.js',
  'js/core/config.js', 'js/core/util.js', 'js/core/validador.js', 'js/core/notas.js', 'js/core/parser.js',
  'js/core/armazenamento.js', 'js/core/consulta.js', 'js/io/planilha.js'
]);
var UPA = ctx.UPA, XLSX = ctx.XLSX;

var falhas = 0, total = 0;
function teste(nome, fn) {
  total++;
  try { fn(); console.log('  ok   ' + nome); }
  catch (e) { falhas++; console.log('  FALHA ' + nome + '\n        ' + e.message); }
}
function igual(a, b, msg) {
  var ja = JSON.stringify(a), jb = JSON.stringify(b);
  if (ja !== jb) throw new Error((msg || '') + ' esperado ' + jb + ', veio ' + ja);
}

/* ---------- BI sintético ---------- */
var CAB = ['Cód. Atendimento', 'Prioridade', 'Especialidade', 'CID', 'Desc. CID', 'Idade', 'Sexo', 'Cidade',
  'Data/Hora Senha', 'Início Classificação', 'Fim Classificação', 'Início Médico'];
var TITULO = 'Título: Atendimentos Consolidados Por Período\r\r\nData Inicial: 01/11/2025\r\r\nData Final: 30/11/2025';
function linha(cod, prio, senha, ic, fc, med, extra) {
  extra = extra || {};
  return [cod, prio, extra.esp || 'CLINICA GERAL', extra.cid || 'R51', 'CEFALEIA', extra.idade !== undefined ? extra.idade : '30', extra.sexo || 'F', extra.cidade || 'SANTOS', senha, ic, fc, med];
}
var LINHAS = [
  linha('A1', 'AZUL',     '03/11/2025 10:00:00', '03/11/2025 10:05:00', '03/11/2025 10:10:00', '03/11/2025 10:40:00'),
  linha('A2', 'VERDE',    '13/11/2025 23:50:00', '13/11/2025 23:55:00', '14/11/2025 00:00:00', '14/11/2025 00:20:00', { cidade: 'São Vicente' }),
  linha('A3', 'VERMELHO', '14/11/2025 08:00:00', '14/11/2025 08:01:00', '14/11/2025 08:05:00', '14/11/2025 08:02:00'),
  linha('A4', '',         null,                  null,                  null,                  '30/11/2025 23:00:00'),
  linha('A5', 'AMARELO',  '30/11/2025 23:50:00', '30/11/2025 23:52:00', '30/11/2025 23:58:00', '01/12/2025 00:10:00', { idade: '67 anos' }),
  linha('A6', 'VERDE',    null,                  null,                  null,                  null, { cidade: 'Campinas' }),
  linha('A7', 'AZUL',     '05/11/2025 09:00:00', '05/11/2025 08:59:00', '05/11/2025 09:10:00', '05/11/2025 09:05:00')
];
function matriz() { return [[TITULO]].concat([CAB]).concat(LINHAS.map(function (l) { return l.slice(); })); }

function csv(rows) {
  return '﻿' + rows.map(function (r) {
    return r.map(function (c) { return c === null ? '' : '"' + String(c).replace(/"/g, '""') + '"'; }).join(',');
  }).join('\r\n');
}

console.log('util.lerDataHora');
teste('dd/mm/aaaa hh:mm:ss', function () { igual(UPA.util.diaDe(UPA.util.lerDataHora('13/11/2025 08:00:00')), '2025-11-13'); });
teste('dd/mm/aaaa sem hora', function () { igual(UPA.util.lerDataHora('01/02/2025'), Date.UTC(2025, 1, 1) / 1000); });
teste('ISO aaaa-mm-dd hh:mm', function () { igual(UPA.util.lerDataHora('2025-11-13 08:30'), Date.UTC(2025, 10, 13, 8, 30) / 1000); });
teste('serial do Excel', function () { igual(UPA.util.diaDe(UPA.util.lerDataHora(45974.5)), '2025-11-13'); });
teste('data inexistente vira NaN', function () { var v = UPA.util.lerDataHora('31/02/2025'); if (v === v) throw new Error('aceitou 31/02'); });
teste('vazio vira null', function () { igual(UPA.util.lerDataHora('  '), null); });

console.log('parser.processarLinhas');
var res = UPA.parser.processarLinhas(matriz(), 'teste.xlsx');
var c = res.contadores;
teste('período do título', function () { igual(res.periodo, { ini: '2025-11-01', fim: '2025-11-30' }); igual(res.periodoDoCabecalho, true); });
teste('linhas e sem data', function () { igual(res.linhas, 7); igual(res.semData.n, 1); igual(c.semData, 1); });
teste('dia = início médico (cruzou meia-noite)', function () { igual(res.dias['2025-11-14'].n, 2); igual(c.diaDiferente >= 1, true); });
teste('fora do período vai para o último dia', function () { igual(c.foraDepois, 1); igual(res.dias['2025-11-30'].n, 2); });
teste('vermelho fixado em zero', function () { igual(res.dias['2025-11-14'].cm.VERMELHO, { s: 0, q: 1, n: 1 }); });
teste('negativo não vermelho conta 0', function () { igual(res.dias['2025-11-05'].cm.AZUL, { s: 0, q: 1, n: 1 }); igual(c.scNeg, 1); });
teste('cidade sem acento / outros', function () { igual(res.dias['2025-11-14'].cidade['SAO VICENTE'], 1); igual(res.semData.cidade.OUTROS, 1); });
teste('idade "67 anos"', function () { igual(res.dias['2025-11-30'].idade['67'], 1); });
teste('prioridade vazia = N/A', function () { igual(res.dias['2025-11-30'].prio['N/A'], 1); });
teste('cabeçalho com acento/espaço diferente', function () {
  var m = matriz(); m[1] = m[1].map(function (h) { return ' ' + UPA.util.semAcento(h).toUpperCase() + ' '; });
  igual(UPA.parser.processarLinhas(m, 'x').linhas, 7);
});
teste('coluna faltando gera erro claro', function () {
  var m = matriz(); m[1] = m[1].slice(0, -1);
  try { UPA.parser.processarLinhas(m, 'x'); } catch (e) { if (/Início Médico/.test(e.message)) return; throw e; }
  throw new Error('não acusou a coluna faltando');
});
teste('arquivo correto não é suspeito', function () { igual(res.suspeito, false); });

console.log('planilha.lerBytes (regressão do CSV)');
teste('CSV com datas dd/mm mantém os dias certos', function () {
  var bytes = new Uint8Array(Buffer.from(csv(matriz()), 'utf8'));
  var r = UPA.parser.processarLinhas(UPA.planilha.lerBytes(bytes), 'x.csv');
  igual(Object.keys(r.dias).sort(), Object.keys(res.dias).sort());
  igual(r.contadores, res.contadores);
});
teste('XLSX gerado mantém os dias certos', function () {
  var wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(matriz()), 'BI');
  var bytes = new Uint8Array(XLSX.write(wb, { type: 'array', bookType: 'xlsx' }));
  igual(UPA.parser.processarLinhas(UPA.planilha.lerBytes(bytes), 'x.xlsx').contadores, res.contadores);
});

console.log('armazenamento');
var vazio = UPA.armazenamento.dadosVazios();
var m1 = UPA.armazenamento.mesclar(vazio, res, '2025-12-01T00:00:00Z');
teste('mesclar não altera o resultado original', function () { igual(res.dias['2025-11-03'].imp, undefined); });
teste('mesclar grava dias e importação', function () { igual(m1.dados.importacoes.length, 1); igual(m1.dados.dias.length, Object.keys(res.dias).length); });
teste('período sobreposto substitui', function () {
  var m2 = UPA.armazenamento.mesclar(m1.dados, res, '2025-12-02T00:00:00Z');
  igual(m2.removidas.length, 1); igual(m2.dados.importacoes.length, 1); igual(m2.dados.dias.length, m1.dados.dias.length);
});
teste('serializar/interpretar ida e volta', function () {
  igual(UPA.armazenamento.interpretar(UPA.armazenamento.serializar(m1.dados)), m1.dados);
});
teste('remover importação', function () { var d = UPA.armazenamento.removerImportacao(m1.dados, 1); igual([d.importacoes.length, d.dias.length], [0, 0]); });

console.log('validador (código de atendimento)');
function comTitulo(ini, fim, linhas) {
  return [['Título: X\r\nData Inicial: ' + ini + '\r\nData Final: ' + fim], CAB].concat(linhas.map(function (l) { return l.slice(); }));
}
teste('mesmo código escrito de jeitos diferentes = mesma impressão', function () {
  var V = UPA.validador; igual([V.hash('0012345'), V.hash(12345), V.hash(' 12345 ')], [V.hash('12345'), V.hash('12345'), V.hash('12345')]);
});
teste('impressões diferentes para códigos diferentes', function () { if (UPA.validador.hash('1234567') === UPA.validador.hash('1234568')) throw new Error('colidiu'); });
teste('código não é gravado em claro', function () {
  var txt = UPA.armazenamento.serializar(m1.dados);
  if (/"A1"|"A7"/.test(txt)) throw new Error('código aparece no dados.js');
  igual(m1.dados.importacoes[0].codigos.split(',').length, 7);
});
teste('repetido no próprio arquivo conta uma vez', function () {
  var m = matriz(); m.push(LINHAS[0].slice());
  var r = UPA.parser.processarLinhas(m, 'x');
  igual([r.lidas, r.linhas, r.contadores.duplicados], [8, 7, 1]);
  igual(r.dias, res.dias);
});
teste('mesmo arquivo com outro período: tudo ignorado', function () {
  var r = UPA.parser.processarLinhas(comTitulo('01/12/2025', '31/12/2025', LINHAS), 'x', { historico: m1.dados });
  igual([r.lidas, r.linhas, r.contadores.jaImportados], [7, 0, 7]);
  igual(r.jaImportados, { 1: 7 });
});
teste('arquivo parcialmente repetido: só os novos entram', function () {
  var novas = LINHAS.slice(0, 3).concat([linha('A8', 'AZUL', '02/12/2025 10:00:00', '02/12/2025 10:05:00', '02/12/2025 10:10:00', '02/12/2025 10:30:00')]);
  var r = UPA.parser.processarLinhas(comTitulo('01/12/2025', '31/12/2025', novas), 'x', { historico: m1.dados });
  igual([r.linhas, r.contadores.jaImportados], [1, 3]);
  igual(Object.keys(r.dias), ['2025-12-02']);
});
teste('mesmo período (substituição) não é tratado como duplicado', function () {
  var r = UPA.parser.processarLinhas(matriz(), 'x', { historico: m1.dados });
  igual([r.linhas, r.contadores.jaImportados], [7, 0]);
});
teste('sem período no título: confere contra o período deduzido', function () {
  var m = matriz(); m[0] = ['Relatório sem datas'];
  var r = UPA.parser.processarLinhas(m, 'x', { historico: m1.dados });
  igual([r.periodoDoCabecalho, r.linhas], [false, 7]);   // período deduzido sobrepõe novembro -> substitui
});
teste('importação antiga sem códigos é apontada', function () {
  var d = UPA.util.clonar(m1.dados); delete d.importacoes[0].codigos;
  igual(UPA.validador.semCodigos(d, { ini: '2025-12-01', fim: '2025-12-31' }).length, 1);
  igual(UPA.validador.semCodigos(d, { ini: '2025-11-01', fim: '2025-11-30' }).length, 0);
});

console.log('consulta.resumoPeriodo');
teste('mês inteiro inclui o grupo sem data', function () {
  var R = UPA.consulta.resumoPeriodo(m1.dados, '2025-11-01', '2025-11-30');
  igual([R.total, R.n, R.nSemData], [7, 6, 1]);
});
teste('recorte de dias não inclui sem data', function () {
  var R = UPA.consulta.resumoPeriodo(m1.dados, '2025-11-14', '2025-11-14');
  igual([R.total, R.nSemData, R.diasComDados], [2, 0, 1]);
});

console.log('vigilância (violência e psiquiatria)');
teste('CID na lista pelo começo do código, com ou sem ponto', function () {
  var L = UPA.config.CIDS_VIOLENCIA;
  igual([UPA.util.cidNaLista('T741', L), UPA.util.cidNaLista('y07.1', L), UPA.util.cidNaLista('Y09', L),
    UPA.util.cidNaLista('X600', L), UPA.util.cidNaLista('R51', L), UPA.util.cidNaLista('', L)], [true, true, true, false, false, false]);
  igual(UPA.util.cidNaLista('X600', UPA.config.CIDS_PSIQUIATRIA), true);
});
teste('violência por grupo: mulher, homem (13+), criança (0 a 12), sem idade/sexo à parte', function () {
  var d = '03/11/2025 10:00:00';
  var m = [[TITULO], CAB,
    linha('V1', 'AZUL', d, d, d, d, { cid: 'T741', sexo: 'F', idade: '30' }),
    linha('V2', 'AZUL', d, d, d, d, { cid: 'Y07.1', sexo: 'M', idade: '13' }),
    linha('V3', 'AZUL', d, d, d, d, { cid: 'X85', sexo: 'M', idade: '12' }),
    linha('V4', 'AZUL', d, d, d, d, { cid: 'Z044', sexo: 'M', idade: '' }),
    linha('V5', 'AZUL', d, d, d, d, { cid: 'Z614', sexo: 'X', idade: '40' }),
    linha('V6', 'AZUL', d, d, d, d, { cid: 'X600', sexo: 'F', idade: '30' }),
    linha('V7', 'AZUL', '05/11/2025 10:00:00', null, null, '05/11/2025 10:00:00', { cid: 'R51' })];
  var r = UPA.parser.processarLinhas(m, 'v.xlsx');
  igual(r.dias['2025-11-03'].viol, { mulher: 1, homem: 1, crianca: 1, semIdade: 1, semSexo: 1 });
  igual(r.dias['2025-11-05'].viol, {});
});
teste('vigilância por mês: soma violência e psiquiatria; mês sem o dado novo fica incompleto', function () {
  var d = { importacoes: [], dias: [
    { dia: '2025-10-02', n: 3, cid: { F410: 1, R51: 2 } },                                   // importado antes: sem viol
    { dia: '2025-11-01', n: 5, cid: { F20: 1, F432: 2, X600: 1, R51: 1 }, viol: { mulher: 2, crianca: 1 } },
    { dia: '2025-11-02', n: 2, cid: { F329: 1, T741: 1 }, viol: { homem: 1 } }
  ] };
  igual(UPA.consulta.vigilanciaMensal(d), [
    { mes: '2025-10', mulher: 0, homem: 0, crianca: 0, psiq: 1, completo: false },
    { mes: '2025-11', mulher: 2, homem: 1, crianca: 1, psiq: 5, completo: true }
  ]);
});

teste('faixa geral: 18 e 19 anos contam como adulto', function () {
  var f = UPA.consulta.faixas({ '17': 1, '18': 2, '19': 3, '59': 1 }, 'geral');
  igual(f.map(function (x) { return x.n; }), [0, 1, 6, 0]);
});

console.log('consulta.mediaMensal');
teste('média por dia de cada mês, em ordem, sem o grupo sem data', function () {
  var d = { dias: [
    { dia: '2025-12-02', n: 10 }, { dia: '2025-11-01', n: 4 }, { dia: '2025-11-01', n: 2 },
    { dia: '2025-11-03', n: 6 }, { dia: '2025-12-05', n: 20 }, { dia: '2025-12-31', n: 0 }
  ], importacoes: [] };
  igual(UPA.consulta.mediaMensal(d), [
    { mes: '2025-11', n: 12, dias: 2, media: 6 },
    { mes: '2025-12', n: 30, dias: 3, media: 10 }
  ]);
});
teste('histórico vazio dá lista vazia', function () { igual(UPA.consulta.mediaMensal({ dias: [], importacoes: [] }), []); });

console.log('\n' + (total - falhas) + '/' + total + ' testes passaram.');
process.exitCode = falhas ? 1 : 0;
