/* soma os agregados gravados para um período (usado pelo painel e pela prévia do importador). */
import { config } from './config.js';
import { cidNaLista } from './util.js';

function somar(dest, orig) {
  Object.keys(orig || {}).forEach(function (k) { dest[k] = (dest[k] || 0) + orig[k]; });
}
function somarTempos(dest, orig) {
  Object.keys(orig || {}).forEach(function (k) {
    var t = dest[k] || (dest[k] = { s: 0, q: 0, n: 0 });
    t.s += orig[k].s; t.q += orig[k].q; t.n += orig[k].n;
  });
}
function somarAgregado(R, a) {
  somar(R.prio, a.prio); somar(R.cidade, a.cidade); somar(R.sexo, a.sexo); somar(R.idade, a.idade);
  somar(R.esp, a.esp); somar(R.cid, a.cid); somarTempos(R.sc, a.sc); somarTempos(R.cm, a.cm);
}
export function totalTempo(map, excluir) {
  var t = { s: 0, q: 0, n: 0 };
  Object.keys(map).forEach(function (k) {
    if (excluir && excluir.indexOf(k) >= 0) return;
    t.s += map[k].s; t.q += map[k].q; t.n += map[k].n;
  });
  return t;
}

export function resumoPeriodo(dados, ini, fim) {
  var R = { ini: ini, fim: fim, n: 0, nSemData: 0, diasComDados: 0, prio: {}, cidade: {}, sexo: {}, idade: {}, esp: {}, cid: {}, sc: {}, cm: {}, porDia: [], notas: [], importacoes: [] };
  var vistos = {}, ids = [];
  dados.dias.forEach(function (a) {
    if (a.dia < ini || a.dia > fim) return;
    R.n += a.n; vistos[a.dia] = (vistos[a.dia] || 0) + a.n;
    somarAgregado(R, a);
    if (ids.indexOf(a.imp) < 0) ids.push(a.imp);
  });
  // grupo "sem data": só quando o período consultado cobre todo o período da importação
  dados.importacoes.forEach(function (im) {
    if (ini <= im.periodo.ini && fim >= im.periodo.fim && im.semData && im.semData.n) {
      R.nSemData += im.semData.n;
      somarAgregado(R, im.semData);
      if (ids.indexOf(im.id) < 0) ids.push(im.id);
    }
  });
  Object.keys(vistos).sort().forEach(function (d) { R.porDia.push({ dia: d, n: vistos[d] }); });
  R.diasComDados = R.porDia.length;
  R.total = R.n + R.nSemData;
  R.mediaPorDia = R.diasComDados ? R.n / R.diasComDados : 0;
  R.scGeral = totalTempo(R.sc);
  R.cmGeral = totalTempo(R.cm);                       // inclui vermelhos (fixados em zero)
  R.cmSemVermelho = totalTempo(R.cm, ['VERMELHO']);
  R.importacoes = dados.importacoes.filter(function (im) { return ids.indexOf(im.id) >= 0; });
  R.importacoes.forEach(function (im) { (im.notas || []).forEach(function (n) { R.notas.push({ imp: im.id, periodo: im.periodo, nota: n }); }); });
  return R;
}

/* média por dia de cada mês do histórico (mesma regra do KPI "Média por dia": sem o grupo "sem data") */
export function mediaMensal(dados) {
  var meses = {}, diasVistos = {};
  dados.dias.forEach(function (a) {
    var k = a.dia.slice(0, 7), m = meses[k] || (meses[k] = { mes: k, n: 0, dias: 0, media: 0 });
    m.n += a.n;
    if (!diasVistos[a.dia]) { diasVistos[a.dia] = true; m.dias++; }
  });
  return Object.keys(meses).sort().map(function (k) { var m = meses[k]; m.media = m.dias ? m.n / m.dias : 0; return m; });
}

/* violência (mulher, homem, criança) e psiquiatria por mês.
 * psiq sai da contagem por CID, que existe em todo o histórico; a violência por grupo só existe
 * nos dias importados depois desta versão (campo viol): mês com algum dia sem ele fica completo=false. */
export function vigilanciaMensal(dados) {
  var meses = {}, PSI = config.CIDS_PSIQUIATRIA, versao = {};
  // versão da lista de CIDs de violência com que cada importação foi contada (sem o campo = lista antiga)
  (dados.importacoes || []).forEach(function (im) { versao[im.id] = im.versaoViol || 1; });
  dados.dias.forEach(function (a) {
    var k = a.dia.slice(0, 7);
    var m = meses[k] || (meses[k] = { mes: k, mulher: 0, homem: 0, crianca: 0, psiq: 0, completo: true });
    Object.keys(a.cid || {}).forEach(function (c) { if (cidNaLista(c, PSI)) m.psiq += a.cid[c]; });
    if (!a.viol || (versao[a.imp] || 1) < config.VERSAO_VIOLENCIA) { m.completo = false; return; }
    m.mulher += a.viol.mulher || 0; m.homem += a.viol.homem || 0; m.crianca += a.viol.crianca || 0;
  });
  return Object.keys(meses).sort().map(function (k) { return meses[k]; });
}

/* atendimentos por cidade (nome por extenso, sem o grupo OUTROS) em cada mês.
 * A cidade por extenso só existe nos dias importados depois desta versão (campo cidadeDet):
 * mês com algum dia sem ele fica completo=false. */
export function cidadesMensal(dados) {
  var meses = {};
  dados.dias.forEach(function (a) {
    var k = a.dia.slice(0, 7), m = meses[k] || (meses[k] = { mes: k, n: 0, cidades: {}, completo: true });
    m.n += a.n;
    if (!a.cidadeDet) { m.completo = false; return; }
    somar(m.cidades, a.cidadeDet);
  });
  return Object.keys(meses).sort().map(function (k) { return meses[k]; });
}

/* atendimentos sem data (sem senha nem início médico) por cidade, nos meses escolhidos.
 * Mesma regra do gráfico agrupado (resumoPeriodo): o grupo de uma importação só entra quando os meses
 * escolhidos cobrem todo o período dela, e só se esses meses têm a cidade por nome (completo).
 * lista: saída de cidadesMensal já recortada. -> { n, cidades } | null */
export function cidadesSemData(dados, lista) {
  if (!lista.length) return null;
  var ini = lista[0].mes, fim = lista[lista.length - 1].mes, R = { n: 0, cidades: {} };
  (dados.importacoes || []).forEach(function (im) {
    var s = im.semData, p = im.periodo;
    if (!s || !s.n || !s.cidadeDet || !p || !p.ini) return;
    var pi = p.ini.slice(0, 7), pf = p.fim.slice(0, 7);
    if (pi < ini || pf > fim) return;
    if (lista.some(function (m) { return m.mes >= pi && m.mes <= pf && !m.completo; })) return;
    R.n += s.n; somar(R.cidades, s.cidadeDet);
  });
  return R.n ? R : null;
}

function umaCasa(v) { return Math.round(v * 10) / 10; }
function pctNum(v, total) { return total ? umaCasa(v / total * 100) : 0; }

/* cidade x mês para o painel e a planilha. lista: saída de cidadesMensal (já recortada);
 * semData: saída de cidadesSemData (ou null), que vira uma coluna à parte e entra nos totais.
 * Meses incompletos saem como null e ficam fora do total; % de cada mês sobre o total do mês.
 * -> { linhas: [{ cidade, porMes: [{n, pct} | null], semData: {n, pct} | null, n, pct }],
 *      total: { n, porMes: [n | null], semData: n | null }, incompletos: ['AAAA-MM'] } */
export function tabelaCidades(lista, semData) {
  var tot = {}, totalN = 0, sd = semData && semData.n ? semData : null;
  lista.forEach(function (m) { if (m.completo) { somar(tot, m.cidades); totalN += m.n; } });
  if (sd) { somar(tot, sd.cidades); totalN += sd.n; }
  var nomes = Object.keys(tot).sort(function (a, b) { return tot[b] - tot[a] || (a < b ? -1 : 1); });
  return {
    linhas: nomes.map(function (c) {
      return {
        cidade: c, n: tot[c], pct: pctNum(tot[c], totalN),
        porMes: lista.map(function (m) { return m.completo ? { n: m.cidades[c] || 0, pct: pctNum(m.cidades[c] || 0, m.n) } : null; }),
        semData: sd ? { n: sd.cidades[c] || 0, pct: pctNum(sd.cidades[c] || 0, sd.n) } : null
      };
    }),
    total: { n: totalN, porMes: lista.map(function (m) { return m.completo ? m.n : null; }), semData: sd ? sd.n : null },
    incompletos: lista.filter(function (m) { return !m.completo; }).map(function (m) { return m.mes; })
  };
}

/* recorta uma lista mensal ([{ mes: 'AAAA-MM', ... }]) entre dois meses, inclusive; null = sem limite */
export function mesesNoIntervalo(lista, ini, fim) {
  if (ini && fim && ini > fim) { var t = ini; ini = fim; fim = t; }
  return lista.filter(function (m) { return (!ini || m.mes >= ini) && (!fim || m.mes <= fim); });
}

export function faixas(idadeMap, grupo) {
  var defs = config.FAIXAS_IDADE[grupo] || config.FAIXAS_IDADE.geral;
  var out = defs.map(function (d) { return { nome: d[0], n: 0 }; });
  var ni = 0;
  Object.keys(idadeMap).forEach(function (k) {
    if (k === 'NI') { ni += idadeMap[k]; return; }
    var v = +k;
    for (var j = 0; j < defs.length; j++) if (v >= defs[j][1] && v <= defs[j][2]) { out[j].n += idadeMap[k]; return; }
  });
  if (ni) out.push({ nome: 'Sem idade', n: ni });
  return out;
}

/* lista [chave, valor] ordenada do maior para o menor */
export function ordenar(map) {
  return Object.keys(map).map(function (k) { return [k, map[k]]; })
    .sort(function (a, b) { return b[1] - a[1] || (a[0] < b[0] ? -1 : 1); });
}
