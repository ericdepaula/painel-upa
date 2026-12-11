/* Histórico de atendimentos: formato e operações (o mesmo arquivo roda no navegador e na API).
 * Formato: { versao, importacoes: [{id, arquivo, periodo, importadoEm, linhas, notas, semData, codigos, versaoViol}],
 *            dias: [{dia, imp, n, prio, cidade, cidadeDet (cidade por extenso; só em importações novas), sexo, idade, esp, cid, viol, sc, cm}], cidDesc: {CID: descrição} } */
import { config } from './config.js';
import { clonar } from './util.js';

export function dadosVazios() { return { versao: config.VERSAO_DADOS, importacoes: [], dias: [], cidDesc: {} }; }

export function sobrepoe(a, b) { return !!(a && b && a.ini && b.ini) && a.ini <= b.fim && b.ini <= a.fim; }

/* Junta o resultado do parser ao histórico, sem alterar nenhum dos dois.
 * Importações com período sobreposto são substituídas. */
export function mesclar(dados, res, agoraIso) {
  var d = clonar(dados || dadosVazios());
  var novo = clonar(res);
  d.versao = config.VERSAO_DADOS;
  var removidas = d.importacoes.filter(function (x) { return sobrepoe(x.periodo, novo.periodo); });
  var ids = removidas.map(function (x) { return x.id; });
  d.importacoes = d.importacoes.filter(function (x) { return ids.indexOf(x.id) < 0; });
  d.dias = d.dias.filter(function (x) { return ids.indexOf(x.imp) < 0; });
  var id = d.importacoes.reduce(function (m, x) { return Math.max(m, x.id); }, 0) + 1;
  d.importacoes.push({
    id: id, arquivo: novo.arquivo, periodo: novo.periodo, importadoEm: agoraIso || new Date().toISOString(),
    linhas: novo.linhas, notas: novo.notas, semData: novo.semData,
    codigos: (novo.codigos || []).join(','),      // impressões digitais (validador.js), não os códigos
    versaoViol: novo.versaoViol || 1              // lista de CIDs de violência usada (config.VERSAO_VIOLENCIA)
  });
  Object.keys(novo.dias).sort().forEach(function (dia) {
    var a = novo.dias[dia]; a.dia = dia; a.imp = id; d.dias.push(a);
  });
  d.dias.sort(function (x, y) { return x.dia < y.dia ? -1 : x.dia > y.dia ? 1 : x.imp - y.imp; });
  Object.keys(novo.cidDesc).forEach(function (k) { d.cidDesc[k] = novo.cidDesc[k]; });
  d.importacoes.sort(function (x, y) { return x.periodo.ini < y.periodo.ini ? -1 : x.periodo.ini > y.periodo.ini ? 1 : x.id - y.id; });
  return { dados: d, removidas: removidas };
}

export function removerImportacao(dados, id) {
  var d = clonar(dados);
  d.importacoes = d.importacoes.filter(function (x) { return x.id !== id; });
  d.dias = d.dias.filter(function (x) { return x.imp !== id; });
  return d;
}

export function validar(d) {
  if (!d || !Array.isArray(d.importacoes) || !Array.isArray(d.dias)) throw new Error('o arquivo não parece um histórico do painel');
  d.cidDesc = d.cidDesc || {};
  d.versao = d.versao || 1;
  return d;
}
