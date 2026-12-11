/* UPA.armazenamento - formato do "banco" (dados.js) e operações sobre o histórico.
 * Formato: { versao, importacoes: [{id, arquivo, periodo, importadoEm, linhas, notas, semData, codigos}],
 *            dias: [{dia, imp, n, prio, cidade, sexo, idade, esp, cid, sc, cm}], cidDesc: {CID: descrição} }
 * Para migrar para a nuvem, troque apenas serializar/interpretar e o módulo io/arquivo-dados.js. */
(function (root) {
  'use strict';
  var UPA = root.UPA = root.UPA || {};

  function dadosVazios() { return { versao: UPA.config.VERSAO_DADOS, importacoes: [], dias: [], cidDesc: {} }; }

  function sobrepoe(a, b) { return !!(a && b && a.ini && b.ini) && a.ini <= b.fim && b.ini <= a.fim; }

  /* Junta o resultado do parser ao histórico, sem alterar nenhum dos dois.
   * Importações com período sobreposto são substituídas. */
  function mesclar(dados, res, agoraIso) {
    var d = UPA.util.clonar(dados || dadosVazios());
    var novo = UPA.util.clonar(res);
    d.versao = UPA.config.VERSAO_DADOS;
    var removidas = d.importacoes.filter(function (x) { return sobrepoe(x.periodo, novo.periodo); });
    var ids = removidas.map(function (x) { return x.id; });
    d.importacoes = d.importacoes.filter(function (x) { return ids.indexOf(x.id) < 0; });
    d.dias = d.dias.filter(function (x) { return ids.indexOf(x.imp) < 0; });
    var id = d.importacoes.reduce(function (m, x) { return Math.max(m, x.id); }, 0) + 1;
    d.importacoes.push({
      id: id, arquivo: novo.arquivo, periodo: novo.periodo, importadoEm: agoraIso || new Date().toISOString(),
      linhas: novo.linhas, notas: novo.notas, semData: novo.semData,
      codigos: (novo.codigos || []).join(',')       // impressões digitais (UPA.validador), não os códigos
    });
    Object.keys(novo.dias).sort().forEach(function (dia) {
      var a = novo.dias[dia]; a.dia = dia; a.imp = id; d.dias.push(a);
    });
    d.dias.sort(function (x, y) { return x.dia < y.dia ? -1 : x.dia > y.dia ? 1 : x.imp - y.imp; });
    Object.keys(novo.cidDesc).forEach(function (k) { d.cidDesc[k] = novo.cidDesc[k]; });
    d.importacoes.sort(function (x, y) { return x.periodo.ini < y.periodo.ini ? -1 : x.periodo.ini > y.periodo.ini ? 1 : x.id - y.id; });
    return { dados: d, removidas: removidas };
  }

  function removerImportacao(dados, id) {
    var d = UPA.util.clonar(dados);
    d.importacoes = d.importacoes.filter(function (x) { return x.id !== id; });
    d.dias = d.dias.filter(function (x) { return x.imp !== id; });
    return d;
  }

  function validar(d) {
    if (!d || !Array.isArray(d.importacoes) || !Array.isArray(d.dias)) throw new Error('o arquivo não parece um dados.js do painel');
    d.cidDesc = d.cidDesc || {};
    d.versao = d.versao || 1;
    return d;
  }

  /* texto do arquivo dados.js <-> objeto */
  function serializar(dados) { return 'window.' + UPA.config.VARIAVEL_DADOS + ' = ' + JSON.stringify(dados) + ';\n'; }
  function interpretar(texto) {
    var j = String(texto).replace(/^﻿/, '').replace(/^[^=]*=\s*/, '').replace(/;\s*$/, '');
    return validar(JSON.parse(j));
  }

  UPA.armazenamento = {
    dadosVazios: dadosVazios, sobrepoe: sobrepoe, mesclar: mesclar, removerImportacao: removerImportacao,
    validar: validar, serializar: serializar, interpretar: interpretar
  };
})(typeof window !== 'undefined' ? window : globalThis);
