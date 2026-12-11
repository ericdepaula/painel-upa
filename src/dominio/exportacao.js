/* Monta as abas da planilha exportada pelo painel (botão "Exportar .xlsx"): os mesmos números
 * dos gráficos e tabelas do período escolhido, uma aba por quadro.
 * Números saem como número (dá para somar e filtrar no Excel); percentuais com uma casa (22,5 = 22,5%).
 * Só monta as linhas: quem gera o arquivo é src/dados/planilha.js. */
import { config } from './config.js';
import { isoParaBr, mediaSeg, fmtHMS } from './util.js';
import { mediaMensal, faixas, ordenar, tabelaCidades } from './consulta.js';

var MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
function nomeMes(ym) { return MESES[+ym.slice(5, 7) - 1] + ' de ' + ym.slice(0, 4); }
function umaCasa(v) { return Math.round(v * 10) / 10; }
function pct(v, total) { return total ? umaCasa(v / total * 100) : 0; }
function hms(t) { var s = mediaSeg(t); return s === null ? '' : fmtHMS(s); }

/* tabela simples "nome, atendimentos, %" */
function contagem(titulo, pares, total) {
  return [[titulo, 'Atendimentos', '%']].concat(pares.map(function (p) { return [p[0], p[1], pct(p[1], total)]; }));
}

/* o: { dados, resumo (consulta.resumoPeriodo), grupoIdade ('geral' | 'cid'), vigilancia e cidades (meses já recortados), cidadesSemData (consulta.cidadesSemData) }
 * -> [{ nome, linhas: [[célula, ...], ...] }] */
export function abasDoPainel(o) {
  var D = o.dados, R = o.resumo, cidDesc = D.cidDesc || {};
  var abas = [];
  function aba(nome, linhas) { abas.push({ nome: nome, linhas: linhas }); }

  aba('Resumo', [
    ['Período', isoParaBr(R.ini) + ' a ' + isoParaBr(R.fim)],
    ['Atendimentos', R.total],
    ['Atendimentos sem data', R.nSemData],
    ['Dias com atendimento', R.diasComDados],
    ['Média por dia', umaCasa(R.mediaPorDia)],
    ['Senha → classificação (tempo médio)', hms(R.scGeral)],
    ['Classificação → médico (tempo médio, exceto vermelho)', hms(R.cmSemVermelho)]
  ]);
  aba('Por dia', [['Dia', 'Atendimentos']].concat(R.porDia.map(function (x) { return [isoParaBr(x.dia), x.n]; })));
  aba('Média mensal', [['Mês', 'Atendimentos', 'Dias com atendimento', 'Média por dia']].concat(
    mediaMensal(D).map(function (m) { return [nomeMes(m.mes), m.n, m.dias, umaCasa(m.media)]; })));
  aba('Classificação', contagem('Prioridade', config.PRIOS.filter(function (p) { return R.prio[p]; }).map(function (p) { return [p, R.prio[p]]; }), R.total));
  aba('Faixa etária', contagem('Faixa', faixas(R.idade, o.grupoIdade).map(function (f) { return [f.nome, f.n]; }), R.total));
  aba('Sexo', contagem('Sexo', ['F', 'M', 'NI'].filter(function (s) { return R.sexo[s]; }).map(function (s) { return [config.SEXO_NOME[s], R.sexo[s]]; }), R.total));
  aba('Especialidade', contagem('Especialidade', ordenar(R.esp), R.total));
  aba('Cidade', contagem('Cidade', config.CIDADES.filter(function (c) { return R.cidade[c]; }).map(function (c) { return [c, R.cidade[c]]; }), R.total));
  // cidades por extenso, mês a mês (meses importados antes do campo saem como "sem dado")
  // e, se houver, a coluna dos atendimentos sem data (mesma regra do gráfico agrupado)
  var lc = o.cidades || [], T = tabelaCidades(lc, o.cidadesSemData);
  var cabC = ['Cidade'];
  lc.forEach(function (m) { cabC.push(nomeMes(m.mes), '%'); });
  if (T.total.semData !== null) cabC.push('Sem data', '%');
  var linhasC = T.linhas.map(function (l) {
    var r = [l.cidade];
    l.porMes.forEach(function (c) { if (c) r.push(c.n, c.pct); else r.push('sem dado', ''); });
    if (l.semData) r.push(l.semData.n, l.semData.pct);
    return r.concat([l.n, l.pct]);
  });
  var totC = ['Total'];
  T.total.porMes.forEach(function (n) { if (n === null) totC.push('sem dado', ''); else totC.push(n, 100); });
  if (T.total.semData !== null) totC.push(T.total.semData, 100);
  aba('Cidades por mês', [cabC.concat(['Total', '%'])].concat(linhasC, [totC.concat([T.total.n, T.total.n ? 100 : 0])]));
  aba('CIDs', [['CID', 'Descrição', 'Atendimentos', '%']].concat(
    ordenar(R.cid).map(function (c) { return [c[0], cidDesc[c[0]] || '', c[1], pct(c[1], R.total)]; })));

  var tempos = [['Prioridade', 'Senha → classificação', 'Classificação → médico', 'Atendimentos com tempo (clas. → méd.)', 'Negativos (clas. → méd.)']];
  config.PRIOS.forEach(function (p) {
    var a = R.sc[p], b = R.cm[p]; if (!a && !b) return;
    tempos.push([p, hms(a), hms(b) + (p === 'VERMELHO' ? ' (fixo)' : ''), b ? b.q : '', b ? b.n : '']);
  });
  tempos.push(['Geral', hms(R.scGeral), hms(R.cmSemVermelho) + ' (sem vermelho)', R.cmGeral.q, R.cmGeral.n]);
  aba('Tempos', tempos);

  // violência só nos meses contados com a lista atual de CIDs; nos outros, "sem dado" (zero seria mentira)
  aba('Violência e psiquiatria', [['Mês', 'Mulher', 'Homem', 'Criança', 'Psiquiatria']].concat(
    (o.vigilancia || []).map(function (m) {
      var v = function (k) { return m.completo ? m[k] : 'sem dado'; };
      return [nomeMes(m.mes), v('mulher'), v('homem'), v('crianca'), m.psiq];
    })));
  return abas;
}

export function nomeArquivo(ini, fim) { return 'painel-upa-' + ini + '-a-' + fim + '.xlsx'; }
