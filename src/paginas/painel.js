/* Página: painel.html - somente leitura do histórico do site, com filtros de período e gráficos. */
import { config as cfg } from '../dominio/config.js';
import * as util from '../dominio/util.js';
import * as Q from '../dominio/consulta.js';
import * as ui from '../interface/dom.js';
import * as G from '../interface/graficos.js';
import { iniciar } from '../dados/api.js';
import { gerarXlsx } from '../dados/planilha.js';
import * as exportacao from '../dominio/exportacao.js';

const { $, esc, nf, pct, br } = ui;

var D = null, primeiro = null, ultimo = null;   // preenchidos quando o histórico chega
// vigIni/vigFim e cidIni/cidFim: 'AAAA-MM' (null = desde o início / até o fim)
var estado = { sel: null, ini: null, fim: null, grupoIdade: 'geral', vigIni: null, vigFim: null, cidIni: null, cidFim: null };

var REGRAS = [
  'O dia de cada atendimento é a data do <b>Início Médico</b>, das 00:00:00 às 23:59:59. Sem Início Médico, vale a data da senha; sem nenhuma das duas, o atendimento vai para o grupo "Sem data". Atendimentos com data fora do período do relatório contam no último (ou primeiro) dia do período, para bater com o faturamento.',
  'A <b>média por dia</b> é o total de atendimentos que têm dia dividido pelos dias que tiveram atendimento no período. O grupo "Sem data" fica de fora dessa média.',
  'Os tempos médios usam os horários do BI (senha → início da classificação e fim da classificação → início médico), não as colunas de espera do sistema.',
  '<b>Prioridade vermelha</b> vai direto para a sala vermelha: a espera classificação → médico é fixada em <b>00:00:00</b>.',
  'Tempos <b>negativos</b> (um horário anterior ao outro) entram como 0 e são contados na coluna "Negativos".',
  '<b>Violência</b> (abuso sexual, abandono e agressão): entram os atendimentos com CID de agressão <b>Y00 a Y09</b> (inclui Y07, maus-tratos), <b>R45.6</b> (violência física), <b>T74.x</b> (maus-tratos, abandono e abuso sexual), <b>Z61.4 e Z61.6</b> (abuso de criança) e, por semelhança, <b>X85 a X99</b> (demais agressões) e <b>Z04.4 e Z04.5</b> (exame após estupro ou alegada agressão). Até 12 anos conta como criança; a partir de 13, como mulher ou homem pelo sexo. Cada atendimento entra em um só grupo.',
  '<b>Psiquiatria</b>: atendimentos com CID ' + cfg.CIDS_PSIQUIATRIA.join(', ') + '.',
  '<b>Cidade de residência</b>: o gráfico de grupos junta em "Outros" as cidades fora de ' + cfg.CIDADES.filter(function (c) { return c !== 'OUTROS'; }).join(', ') +
    '. A seção "Cidade de residência por mês" mostra cada cidade pelo nome, como veio no BI (sem acento e em maiúsculas; em branco vira "NÃO INFORMADA"); o % de cada mês é sobre o total de atendimentos do mês. Os atendimentos sem data ficam na coluna "Sem data" e entram no total quando os meses escolhidos cobrem todo o período da importação (a mesma regra do gráfico "Cidade de residência").'
];

/* gráficos de vigilância (contagem por mês; listas de CID em src/dominio/config.js) */
var VIG = [
  { id: 'v-mulher', campo: 'mulher', cor: '--series-2', titulo: 'Abuso sexual, abandono e agressão contra a mulher', sub: 'Sexo feminino, 13 anos ou mais · não inclui crianças' },
  { id: 'v-homem', campo: 'homem', cor: '--series-1', titulo: 'Abuso sexual, abandono e agressão contra o homem', sub: 'Sexo masculino, 13 anos ou mais · não inclui crianças' },
  { id: 'v-crianca', campo: 'crianca', cor: '--series-3', titulo: 'Abuso sexual, abandono e agressão contra a criança', sub: 'Até 12 anos, qualquer sexo · não entram nos gráficos de mulher e homem' },
  { id: 'v-psiq', campo: 'psiq', cor: '--series-4', titulo: 'Psiquiatria', sub: 'CIDs ' + cfg.CIDS_PSIQUIATRIA.join(', ') }
];

/* "2026-10" -> "out" (ou "out/26" quando o histórico passa de um ano) */
function mesCurto(ym, comAno) {
  var p = ym.split('-'), t = new Date(+p[0], +p[1] - 1, 1).toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '');
  return comAno ? t + '/' + p[0].slice(2) : t;
}
function variosAnos(lista) { return lista.length > 0 && lista[0].mes.slice(0, 4) !== lista[lista.length - 1].mes.slice(0, 4); }

/* mensagem no lugar do conteúdo (carregando, erro, período vazio); sem números na faixa */
function cartao(html) { $('faixa-kpis').innerHTML = ''; $('conteudo').innerHTML = '<div class="card empty">' + html + '</div>'; }

/* ---------- períodos disponíveis ---------- */
function ultimoDia(ym) { var p = ym.split('-'); return ym + '-' + String(new Date(+p[0], +p[1], 0).getDate()).padStart(2, '0'); }
function nomeMes(ym) { var p = ym.split('-'); return new Date(+p[0], +p[1] - 1, 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }); }

var sel = $('sel-periodo');

/* monta os filtros a partir do histórico carregado; false se não há dados */
function montar(dados) {
  D = dados; D.cidDesc = D.cidDesc || {};
  if (!D.dias.length) {
    cartao('<h2>Ainda não há dados</h2><p>Abra o <a href="/importador">importador</a>, importe o BI do mês e grave no site.</p>');
    return false;
  }
  // meses cobertos pelo período das importações
  var meses = [];
  D.importacoes.forEach(function (im) {
    var a = im.periodo.ini.slice(0, 7), b = im.periodo.fim.slice(0, 7), y = +a.slice(0, 4), m = +a.slice(5, 7);
    for (;;) {
      var k = y + '-' + String(m).padStart(2, '0');
      if (meses.indexOf(k) < 0) meses.push(k);
      if (k >= b) break;
      m++; if (m > 12) { m = 1; y++; }
    }
  });
  meses.sort().reverse();
  primeiro = D.dias[0].dia; ultimo = D.dias[D.dias.length - 1].dia;

  sel.innerHTML = meses.map(function (m) { return '<option value="m:' + m + '">' + nomeMes(m) + '</option>'; }).join('') +
    '<option value="todo">Todo o histórico</option><option value="custom">Período personalizado…</option>';
  estado.sel = meses.length ? 'm:' + meses[0] : 'todo';
  sel.value = estado.sel;
  $('controles').hidden = false;
  var ult = D.importacoes.map(function (i) { return i.importadoEm; }).sort().pop();
  $('atualizado').textContent = 'Dados atualizados em ' + ui.dataHora(ult) + ' · ' + D.importacoes.length + (D.importacoes.length === 1 ? ' importação' : ' importações') + ' no histórico';
  return true;
}

function intervalo() {
  if (estado.sel === 'todo') return [primeiro, ultimo];
  if (estado.sel === 'custom') return [estado.ini || primeiro, estado.fim || ultimo];
  var ym = estado.sel.slice(2); return [ym + '-01', ultimoDia(ym)];
}
sel.onchange = function () {
  estado.sel = sel.value;
  var c = estado.sel === 'custom';
  $('lbl-ini').hidden = !c; $('lbl-fim').hidden = !c;
  if (c) { estado.ini = estado.ini || primeiro; estado.fim = estado.fim || ultimo; $('d-ini').value = estado.ini; $('d-fim').value = estado.fim; }
  render();
};
$('d-ini').onchange = function () { estado.ini = this.value || primeiro; render(); };
$('d-fim').onchange = function () { estado.fim = this.value || ultimo; render(); };
$('btn-print').onclick = function () { window.print(); };

/* ---------- exportar .xlsx ---------- */
/* a biblioteca de planilhas é grande (~900 KB): só é baixada no primeiro clique */
var carregandoXlsx = null;
function carregarXlsx() {
  if (globalThis.XLSX) return Promise.resolve();
  return carregandoXlsx || (carregandoXlsx = new Promise(function (ok, falha) {
    var s = document.createElement('script');
    s.src = 'assets/vendor/xlsx.full.min.js';
    s.onload = ok;
    s.onerror = function () { carregandoXlsx = null; s.remove(); falha(new Error('sem conexão')); };
    document.head.appendChild(s);
  }));
}
$('btn-xlsx').onclick = function () {
  var b = this, iv = intervalo();
  if (iv[0] > iv[1]) return;
  b.disabled = true; b.textContent = 'Gerando…';
  carregarXlsx().then(function () {
    var abas = exportacao.abasDoPainel({ dados: D, resumo: Q.resumoPeriodo(D, iv[0], iv[1]), grupoIdade: estado.grupoIdade,
      vigilancia: mesesVigilancia().lista, cidades: mesesCidades().lista, cidadesSemData: Q.cidadesSemData(D, mesesCidades().lista) });
    var blob = new Blob([gerarXlsx(abas)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = exportacao.nomeArquivo(iv[0], iv[1]);
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }).catch(function (e) {
    console.error(e);
    alert('Não foi possível gerar a planilha. Verifique a conexão e tente de novo.');
  }).then(function () { b.disabled = false; b.textContent = 'Exportar .xlsx'; });
};

/* ---------- seções ---------- */
function htmlKpis(R, iv) {
  var cmSV = util.mediaSeg(R.cmSemVermelho);
  return ui.kpi('Atendimentos', nf(R.total), br(iv[0]) + ' a ' + br(iv[1]) + (R.nSemData ? ' · inclui ' + nf(R.nSemData) + ' sem data' : '')) +
    ui.kpi('Média por dia', nf(R.mediaPorDia, 1), nf(R.diasComDados) + ' dias com atendimento') +
    ui.kpi('Senha → classificação', util.fmtHMS(util.mediaSeg(R.scGeral)), 'tempo médio · ' + nf(R.scGeral.q) + ' registros') +
    ui.kpi('Classificação → médico', util.fmtHMS(cmSV), 'tempo médio, exceto vermelho · ' + nf(R.cmSemVermelho.q) + ' registros');
}

function htmlGraficos(R, cids) {
  var on = function (g) { return estado.grupoIdade === g ? 'on' : ''; };
  // grade mobile-first: 1 coluna no celular, 2 no tablet, 12 no computador; no papel, 2 (classes em painel.css)
  return '<div class="painel-grid">' +
    G.cartao('Média de atendimentos por mês', 'Média por dia de cada mês · todo o histórico', 'c-mes', 230, '', 'g-5') +
    G.cartao('Atendimentos por dia', 'Conta no dia do início médico', 'c-dia', 230, '', 'g-7 t-2') +
    G.cartao('Classificação de risco', 'Cor da classificação', 'c-prio', 270, '', 'g-6 p-2') +
    G.cartao('Faixa etária', '', 'c-idade', 240,
      '<span class="seg no-print" id="seg-idade"><button data-g="geral" class="' + on('geral') + '">0–12 · 13–17 · 18–59 · 60+</button><button data-g="cid" class="' + on('cid') + '">0–12 · 13–59 · 60+</button></span>', 'g-6') +
    G.cartao('Sexo', '', 'c-sexo', G.altura(3), '', 'g-5') +
    G.cartao('Atendimentos por especialidade', '', 'c-esp', G.altura(Object.keys(R.esp).length), '', 'g-7') +
    G.cartao('Cidade de residência', 'Grupos usados nos relatórios', 'c-cidade', G.altura(6), '', 'g-5 p-2') +
    G.cartao('10 CIDs mais utilizados', 'Pelo código do CID; passe o mouse para ver a descrição', 'c-cid', G.altura(cids.length), '', 'g-7 t-2') +
    htmlSecaoVigilancia() +
    VIG.map(function (v) { return G.cartao(v.titulo, v.sub, 'c-' + v.id, 200, '', 'g-3'); }).join('') +
    htmlSecaoCidades() +
    '</div>';
}

/* seções mês a mês (violência e saúde mental; cidades): a pessoa escolhe de qual mês até qual mês ver
 * (independente do filtro de período do topo); por padrão, todo o histórico */
function recorteMeses(todos, ini, fim) {
  ini = ini || (todos.length ? todos[0].mes : null);
  fim = fim || (todos.length ? todos[todos.length - 1].mes : null);
  return { todos: todos, ini: ini, fim: fim, lista: Q.mesesNoIntervalo(todos, ini, fim) };
}
function mesesVigilancia() { return recorteMeses(Q.vigilanciaMensal(D), estado.vigIni, estado.vigFim); }
function mesesCidades() { return recorteMeses(Q.cidadesMensal(D), estado.cidIni, estado.cidFim); }
/* tabela cidade x mês dos meses escolhidos, com os atendimentos sem data (mesma regra do gráfico agrupado) */
function tabelaCidades(lista) { return Q.tabelaCidades(lista, Q.cidadesSemData(D, lista)); }

/* título, subtítulo e seletores "De / Até" de uma seção mês a mês; prefixo dá os ids (vig-ini, cid-fim...) */
function htmlSecaoMeses(V, prefixo, titulo, sub) {
  var opcoes = function (marcado) {
    return V.todos.map(function (m) { return '<option value="' + m.mes + '"' + (m.mes === marcado ? ' selected' : '') + '>' + nomeMes(m.mes) + '</option>'; }).join('');
  };
  var faixa = V.ini === V.fim ? nomeMes(V.ini) : nomeMes(V.ini) + ' a ' + nomeMes(V.fim);
  return '<div class="secao"><h2>' + titulo + '</h2>' +
    '<p class="sub">' + (V.todos.length ? esc(faixa) + ' · ' : '') + sub + '</p>' +
    (V.todos.length > 1 ? '<div class="controls vig-meses"><label class="f">De <select id="' + prefixo + '-ini">' + opcoes(V.ini) + '</select></label>' +
      '<label class="f">Até <select id="' + prefixo + '-fim">' + opcoes(V.fim) + '</select></label></div>' : '') +
    '<div id="' + prefixo + '-aviso"></div></div>';
}
function htmlSecaoVigilancia() {
  return htmlSecaoMeses(mesesVigilancia(), 'vig', 'Violência e saúde mental por mês', 'atendimentos pelo CID');
}

/* cidade de residência por extenso (sem o grupo OUTROS), mês a mês */
function htmlSecaoCidades() {
  var T = tabelaCidades(mesesCidades().lista);
  return htmlSecaoMeses(mesesCidades(), 'cid', 'Cidade de residência por mês', 'cada cidade pelo nome, como veio no BI, sem o grupo "Outros"') +
    (T.linhas.length ? G.cartao('Atendimentos por cidade', 'Total dos meses escolhidos · % sobre todos os atendimentos', 'c-cidades', G.altura(T.linhas.length), '', 'g-5 p-2') +
      '<div class="card g-7 t-2 p-2"><h3>Cidades mês a mês</h3><p class="sub">Atendimentos e % sobre o total de cada mês</p><div id="t-cidades-mes"></div></div>' : '');
}

function htmlTempos(R) {
  var linhas = [];
  cfg.PRIOS.forEach(function (p) {
    var a = R.sc[p], b = R.cm[p]; if (!a && !b) return;
    linhas.push([ui.corPrio(p) + p, util.fmtHMS(util.mediaSeg(a)),
      util.fmtHMS(util.mediaSeg(b)) + (p === 'VERMELHO' ? ' <span class="muted">(fixo)</span>' : ''), b ? nf(b.q) : '–', b ? nf(b.n) : '–']);
  });
  linhas.push(['<b>Geral</b>', '<b>' + util.fmtHMS(util.mediaSeg(R.scGeral)) + '</b>',
    '<b>' + util.fmtHMS(util.mediaSeg(R.cmSemVermelho)) + '</b> <span class="muted">(sem vermelho)</span>', nf(R.cmGeral.q), nf(R.cmGeral.n)]);
  return '<div class="card" style="margin-top:14px"><h3>Tempos médios por prioridade</h3><p class="sub">Horários calculados a partir do BI. Negativos entram como 0.</p>' +
    ui.tabela([{ t: 'Prioridade' }, { t: 'Senha → classificação', num: true }, { t: 'Classificação → médico', num: true },
      { t: 'Atendimentos com tempo (clas. → méd.)', num: true }, { t: 'Negativos (clas. → méd.)', num: true }], linhas, 'style="margin-top:8px"') + '</div>';
}

function htmlNotas(R) {
  var h = '<div class="card" style="margin-top:14px"><h3>Como os números foram calculados</h3>' +
    REGRAS.map(function (t) { return '<div class="note regra"><span><span class="tag">Regra</span>' + t + '</span></div>'; }).join('');
  var porImp = {};
  R.notas.forEach(function (x) { (porImp[x.imp] = porImp[x.imp] || { p: x.periodo, l: [] }).l.push(x.nota); });
  Object.keys(porImp).forEach(function (k) {
    var g = porImp[k];
    h += '<h3 style="margin-top:14px">Importação de ' + br(g.p.ini) + ' a ' + br(g.p.fim) + '</h3>';
    g.l.forEach(function (n) { if (n.cod !== 'regra_dia') h += ui.nota(n); });
  });
  return h + '</div>';
}

function desenharGraficos(R, cids) {
  // média mensal (todo o histórico; o mês escolhido no filtro fica com o ponto maior)
  var MM = Q.mediaMensal(D), varios = variosAnos(MM);
  var fmtMedia = function (v) { return nf(v, 1); };
  G.linha('c-mes', MM.map(function (m) { return mesCurto(m.mes, varios); }), MM.map(function (m) { return m.media; }), {
    fmt: fmtMedia,
    titulos: MM.map(function (m) { return nomeMes(m.mes); }),
    tooltip: function (i) { var m = MM[i]; return [fmtMedia(m.media) + ' atendimentos por dia', nf(m.n) + ' no mês · ' + nf(m.dias) + ' dias com atendimento']; },
    destaque: estado.sel.indexOf('m:') === 0 ? MM.map(function (m) { return m.mes; }).indexOf(estado.sel.slice(2)) : -1
  });
  $('t-c-mes').innerHTML = G.tabela(['Mês', 'Atendimentos', 'Dias com atendimento', 'Média por dia'],
    MM.map(function (m) { return [nomeMes(m.mes), nf(m.n), nf(m.dias), fmtMedia(m.media)]; }));
  // por dia
  var diasTit = R.porDia.map(function (x) { return new Date(x.dia + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' }); });
  var diasLbl = R.porDia.length > 62 ? R.porDia.map(function (x) { return br(x.dia).slice(0, 5); }) : R.porDia.map(function (x) { return x.dia.slice(8, 10); });
  G.barra('c-dia', diasLbl, R.porDia.map(function (x) { return x.n; }), { titulos: diasTit, pular: true, valores: true });
  $('t-c-dia').innerHTML = G.tabela(['Dia', 'Atendimentos'], R.porDia.map(function (x) { return [br(x.dia), nf(x.n)]; }));
  // prioridade
  var pk = cfg.PRIOS.filter(function (p) { return R.prio[p]; });
  G.pizza('c-prio', pk, pk.map(function (p) { return R.prio[p]; }), { cores: pk.map(function (p) { return cfg.PRIO_COR[p]; }) });
  $('t-c-prio').innerHTML = G.tabela(['Prioridade', 'Atendimentos', '%'], pk.map(function (p) { return [p, nf(R.prio[p]), pct(R.prio[p], R.total)]; }));
  // cidade
  var ck = cfg.CIDADES.filter(function (c) { return R.cidade[c]; });
  G.barra('c-cidade', ck, ck.map(function (c) { return R.cidade[c]; }), { horizontal: true, valores: true });
  $('t-c-cidade').innerHTML = G.tabela(['Cidade', 'Atendimentos', '%'], ck.map(function (c) { return [c, nf(R.cidade[c]), pct(R.cidade[c], R.total)]; }));
  // sexo
  var sk = ['F', 'M', 'NI'].filter(function (s) { return R.sexo[s]; });
  G.barra('c-sexo', sk.map(function (s) { return cfg.SEXO_NOME[s]; }), sk.map(function (s) { return R.sexo[s]; }), { horizontal: true, valores: true });
  $('t-c-sexo').innerHTML = G.tabela(['Sexo', 'Atendimentos', '%'], sk.map(function (s) { return [cfg.SEXO_NOME[s], nf(R.sexo[s]), pct(R.sexo[s], R.total)]; }));
  // idade
  var fx = Q.faixas(R.idade, estado.grupoIdade);
  G.barra('c-idade', fx.map(function (f) { return f.nome; }), fx.map(function (f) { return f.n; }), { valores: true });
  $('t-c-idade').innerHTML = G.tabela(['Faixa', 'Atendimentos', '%'], fx.map(function (f) { return [f.nome, nf(f.n), pct(f.n, R.total)]; }));
  // especialidade
  var es = Q.ordenar(R.esp);
  G.barra('c-esp', es.map(function (e) { return e[0]; }), es.map(function (e) { return e[1]; }), { horizontal: true, valores: true });
  $('t-c-esp').innerHTML = G.tabela(['Especialidade', 'Atendimentos', '%'], es.map(function (e) { return [esc(e[0]), nf(e[1]), pct(e[1], R.total)]; }));
  // CID
  var nome = function (c) { var d = D.cidDesc[c]; return c + (d ? ' · ' + d : ''); };
  G.barra('c-cid', cids.map(function (c) { var t = nome(c[0]); return t.length > 26 ? t.slice(0, 25) + '…' : t; }),
    cids.map(function (c) { return c[1]; }), { horizontal: true, valores: true, titulos: cids.map(function (c) { return nome(c[0]); }) });
  $('t-c-cid').innerHTML = G.tabela(['CID', 'Atendimentos', '%'], cids.map(function (c) { return [esc(nome(c[0])), nf(c[1]), pct(c[1], R.total)]; }));
  // vigilância por mês, nos meses escolhidos na seção: violência só nos meses contados com a lista atual de CIDs
  var VM = mesesVigilancia().lista, vAnos = variosAnos(VM), rot = VM.map(function (m) { return mesCurto(m.mes, vAnos); });
  var faltam = VM.filter(function (m) { return !m.completo; }).map(function (m) { return nomeMes(m.mes); });
  $('vig-aviso').innerHTML = faltam.length ? '<div class="note atencao"><span><span class="tag">Atenção</span>Os gráficos de violência ainda não têm ' +
    (faltam.length === 1 ? 'o mês de ' : 'os meses de ') + esc(faltam.join(', ')) +
    ': esses meses foram importados antes da lista atual de CIDs de violência (ver "Como os números foram calculados"). Importe de novo o BI desses meses para atualizar.</span></div>' : '';
  VIG.forEach(function (v) {
    var val = VM.map(function (m) { return v.campo === 'psiq' || m.completo ? m[v.campo] : null; });
    G.barra('c-' + v.id, rot, val, { valores: true, semPct: true, cores: G.css(v.cor), titulos: VM.map(function (m) { return nomeMes(m.mes); }) });
    $('t-c-' + v.id).innerHTML = G.tabela(['Mês', 'Atendimentos'], VM.map(function (m, i) { return [nomeMes(m.mes), val[i] === null ? 'sem dado' : nf(val[i])]; }));
  });
  desenharCidades();
}

/* cidades por extenso: gráfico do total dos meses escolhidos e tabela cidade x mês */
function desenharCidades() {
  var CM = mesesCidades().lista, T = tabelaCidades(CM), comSem = T.total.semData !== null;
  var faltam = T.incompletos.map(nomeMes);
  $('cid-aviso').innerHTML = faltam.length ? '<div class="note atencao"><span><span class="tag">Atenção</span>' +
    (faltam.length === 1 ? 'O mês de ' : 'Os meses de ') + esc(faltam.join(', ')) + (faltam.length === 1 ? ' foi importado' : ' foram importados') +
    ' antes da separação das cidades por nome e ' + (faltam.length === 1 ? 'aparece' : 'aparecem') +
    ' como "sem dado" (fora dos totais). Importe de novo o BI ' + (faltam.length === 1 ? 'desse mês' : 'desses meses') + ' para ver as cidades.</span></div>' : '';
  if (!T.linhas.length) return;
  G.barra('c-cidades', T.linhas.map(function (l) { return l.cidade; }), T.linhas.map(function (l) { return l.n; }),
    { horizontal: true, valores: true, comPct: true, titulos: T.linhas.map(function (l) { return l.cidade; }) });
  var cel = function (n, p) { return nf(n) + '<span class="pct">' + p + '</span>'; };
  var semDado = '<span class="muted">sem dado</span>';
  var h = '<div class="tabela-rola"><table class="tab-cidades"><tr><th>Cidade</th>' +
    CM.map(function (m) { return '<th class="num">' + esc(mesCurto(m.mes, variosAnos(CM))) + '</th>'; }).join('') +
    (comSem ? '<th class="num" title="Atendimentos sem data da senha nem Início Médico">Sem data</th>' : '') + '<th class="num">Total</th></tr>';
  T.linhas.forEach(function (l) {
    h += '<tr><td>' + esc(l.cidade) + '</td>' +
      l.porMes.map(function (c) { return '<td class="num">' + (c ? cel(c.n, nf(c.pct, 1) + '%') : semDado) + '</td>'; }).join('') +
      (comSem ? '<td class="num">' + cel(l.semData.n, nf(l.semData.pct, 1) + '%') + '</td>' : '') +
      '<td class="num"><b>' + cel(l.n, nf(l.pct, 1) + '%') + '</b></td></tr>';
  });
  h += '<tr class="total"><td>Total</td>' + T.total.porMes.map(function (n) { return '<td class="num">' + (n === null ? semDado : nf(n)) + '</td>'; }).join('') +
    (comSem ? '<td class="num">' + nf(T.total.semData) + '</td>' : '') +
    '<td class="num">' + nf(T.total.n) + '</td></tr></table></div>';
  $('t-cidades-mes').innerHTML = h;
}

/* ---------- render ---------- */
function render() {
  if (!D || !D.dias.length) return;
  G.destruirTodos();
  var iv = intervalo();
  if (iv[0] > iv[1]) { cartao('A data inicial é depois da final.'); return; }
  var R = Q.resumoPeriodo(D, iv[0], iv[1]);
  if (!R.total) { cartao('Nenhum atendimento no período escolhido.'); return; }
  var cids = Q.ordenar(R.cid).slice(0, 10);
  $('faixa-kpis').innerHTML = htmlKpis(R, iv);              // números principais na faixa escura do topo
  $('conteudo').innerHTML = htmlGraficos(R, cids) + htmlTempos(R) + htmlNotas(R);
  desenharGraficos(R, cids);
}

$('conteudo').addEventListener('click', function (e) {
  var b = e.target.closest('#seg-idade button'); if (!b) return;
  estado.grupoIdade = b.getAttribute('data-g'); render();
});

// meses das seções mês a mês (vig-ini, vig-fim, cid-ini, cid-fim): "De" depois de "Até" puxa o outro limite junto
$('conteudo').addEventListener('change', function (e) {
  var m = /^(vig|cid)-(ini|fim)$/.exec(e.target.id); if (!m) return;
  var id = e.target.id, V = m[1] === 'vig' ? mesesVigilancia() : mesesCidades();
  var ini = m[2] === 'ini' ? e.target.value : V.ini, fim = m[2] === 'fim' ? e.target.value : V.fim;
  if (ini > fim) { if (m[2] === 'ini') fim = ini; else ini = fim; }
  estado[m[1] + 'Ini'] = ini; estado[m[1] + 'Fim'] = fim;
  render();
  var s = $(id); if (s) s.focus();
});

// troca de tema (botão, sistema ou impressão): os gráficos leem as cores na hora de desenhar
window.addEventListener('upa:tema', render);

// impressão: a classe "imprimindo" dá à página, já na tela, a largura e a grade do papel (painel.css);
// os gráficos são medidos de novo nesse tamanho, com resolução dobrada, e voltam ao normal depois
window.addEventListener('beforeprint', function () {
  document.documentElement.classList.add('imprimindo');
  G.redimensionarTodos(2);
});
window.addEventListener('afterprint', function () {
  document.documentElement.classList.remove('imprimindo');
  G.redimensionarTodos();
});

cartao('Carregando dados…');
iniciar({ para: 'painel' }).then(function (r) {
  if (montar(r.dados)) render();
}, function (err) {
  console.error(err);
  cartao('<h2>Não foi possível carregar o histórico do site</h2><p>Verifique a conexão e recarregue a página.' +
    (err && err.status ? ' (erro ' + err.status + ')' : '') + '</p>');
});