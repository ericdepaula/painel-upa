/* BI sintético (sem dados reais) para os testes da API: gera a saída do parser como o navegador enviaria. */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const RAIZ = path.join(__dirname, '..', '..');

let UPA_CLIENTE = null;
function upaCliente() {
  if (UPA_CLIENTE) return UPA_CLIENTE;
  const ctx = {}; ctx.globalThis = ctx; vm.createContext(ctx);
  ['config', 'util', 'validador', 'notas', 'parser', 'armazenamento', 'consulta']
    .forEach((m) => vm.runInContext(fs.readFileSync(path.join(RAIZ, 'js/core', m + '.js'), 'utf8'), ctx));
  return (UPA_CLIENTE = ctx.UPA);
}

const CAB = ['Cód. Atendimento', 'Prioridade', 'Especialidade', 'CID', 'Desc. CID', 'Idade', 'Sexo', 'Cidade',
  'Data/Hora Senha', 'Início Classificação', 'Fim Classificação', 'Início Médico'];

function br(iso) { return iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4); }

/* resultadoExemplo('2025-11-01', '2025-11-30', 'A') -> 3 atendimentos nos dias 03, 05 e 10 do mês */
function resultadoExemplo(ini, fim, prefixoCodigo = 'A', historico = null) {
  const ym = ini.slice(0, 7);
  const linha = (cod, dia) => {
    const d = br(ym + '-' + dia);
    return [prefixoCodigo + cod, 'VERDE', 'CLINICA GERAL', 'R51', 'CEFALEIA', '30', 'F', 'SANTOS', d + ' 10:00:00', d + ' 10:05:00', d + ' 10:10:00', d + ' 10:40:00'];
  };
  const rows = [['Título: X\r\nData Inicial: ' + br(ini) + '\r\nData Final: ' + br(fim)], CAB, linha(1, '03'), linha(2, '05'), linha(3, '10')];
  return JSON.parse(JSON.stringify(upaCliente().parser.processarLinhas(rows, 'bi-' + ym + '.xlsx', historico ? { historico } : undefined)));
}

module.exports = { resultadoExemplo, upaCliente };
