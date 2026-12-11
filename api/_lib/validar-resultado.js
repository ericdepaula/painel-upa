/* Confere a estrutura do que o navegador envia (saída do parser) antes de gravar.
 * Não é autenticação: só impede gravar lixo ou algo que quebre o painel. */
import { ErroHttp } from './erros.js';
import { config } from '../../src/dominio/config.js';

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const HASH = /^[0-9a-z]{1,12}$/;

function exigir(cond, msg) { if (!cond) throw new ErroHttp(400, 'Importação inválida: ' + msg + '.'); }
function ehObjeto(v) { return v !== null && typeof v === 'object' && !Array.isArray(v); }
function inteiro(v, min) { return Number.isInteger(v) && v >= min; }

function validarAgregado(a, onde) {
  exigir(ehObjeto(a) && inteiro(a.n, 0), onde + ' sem total');
  ['prio', 'cidade', 'cidadeDet', 'sexo', 'idade', 'esp', 'cid', 'viol'].forEach((k) => {
    if (a[k] === undefined) return;
    exigir(ehObjeto(a[k]) && Object.values(a[k]).every((v) => inteiro(v, 0)), onde + '.' + k + ' com valor não numérico');
  });
  ['sc', 'cm'].forEach((k) => {
    if (a[k] === undefined) return;
    exigir(ehObjeto(a[k]) && Object.values(a[k]).every((t) => ehObjeto(t) && typeof t.s === 'number' && isFinite(t.s) && inteiro(t.q, 0) && inteiro(t.n, 0)), onde + '.' + k + ' com tempo inválido');
  });
}

function validarResultado(r) {
  exigir(ehObjeto(r), 'corpo vazio');
  exigir(ehObjeto(r.periodo) && ISO.test(r.periodo.ini) && ISO.test(r.periodo.fim) && r.periodo.ini <= r.periodo.fim, 'período inválido');
  exigir(inteiro(r.linhas, 1), 'nenhum atendimento a gravar');
  exigir(ehObjeto(r.dias), 'sem dias');
  Object.keys(r.dias).forEach((d) => { exigir(ISO.test(d), 'dia "' + d + '" fora do formato'); validarAgregado(r.dias[d], 'dia ' + d); });
  validarAgregado(r.semData, 'grupo sem data');
  exigir(Array.isArray(r.codigos) && r.codigos.every((c) => typeof c === 'string' && HASH.test(c)), 'códigos inválidos');
  exigir(r.codigos.length === r.linhas, 'quantidade de códigos diferente da de atendimentos');
  exigir(Array.isArray(r.notas), 'notas inválidas');
  exigir(ehObjeto(r.cidDesc), 'descrições de CID inválidas');
  exigir(typeof r.arquivo === 'string' && r.arquivo.length <= 200, 'nome de arquivo inválido');
  // versão da lista de CIDs de violência: ausente (navegador antigo) ou no máximo a atual
  exigir(r.versaoViol === undefined || (inteiro(r.versaoViol, 1) && r.versaoViol <= config.VERSAO_VIOLENCIA), 'versão da lista de violência inválida');
  return r;
}

export { validarResultado };
