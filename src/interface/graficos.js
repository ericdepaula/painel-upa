/* Gráficos padronizados (Chart.js) e blocos de cartão/tabela do painel.
 * Depende de: assets/vendor/chart.umd.min.js, carregado por <script> antes do módulo da página. */
import { $, esc, nf, pct } from './dom.js';

var ativos = [];

export function css(v) { return getComputedStyle(document.documentElement).getPropertyValue(v).trim(); }

/* rosca: total no centro e % em todas as fatias.
 * Fatia larga: % dentro, em branco. Fatia estreita: % fora, com linha-guia, na cor do texto da página
 * (preto no tema claro, branco no escuro). Rótulos de fora do mesmo lado são afastados para não se sobreporem. */
function rotulosRosca(chart, ctx, meta, ds, fonte) {
  var total = ds.data.reduce(function (a, b) { return a + b; }, 0); if (!total) return;
  var fmtPct = function (v) { return (v / total * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + '%'; };
  var cor = css('--text'), cor2 = css('--text2'), fora = [];
  meta.data.forEach(function (el, i) {
    var v = ds.data[i]; if (!v) return;
    var meio = (el.startAngle + el.endAngle) / 2, arco = el.endAngle - el.startAngle;
    var cos = Math.cos(meio), sin = Math.sin(meio), t = fmtPct(v);
    ctx.font = 'bold 12px ' + fonte;
    var rMeio = (el.innerRadius + el.outerRadius) / 2, espessura = el.outerRadius - el.innerRadius;
    var w = ctx.measureText(t).width;
    // cabe dentro se o texto cabe ao longo do arco e na espessura do anel (projeção do texto no raio)
    if (arco * rMeio >= w + 8 && espessura >= w * Math.abs(cos) + 12 * Math.abs(sin) + 6) {
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = 3;          // branco legível também no amarelo
      ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(t, el.x + cos * rMeio, el.y + sin * rMeio);
      ctx.restore();
    } else {
      fora.push({ t: t, cos: cos, sin: sin, el: el, dir: cos >= 0 ? 1 : -1,
        y: el.y + sin * (el.outerRadius + 16) });
    }
  });
  // afasta verticalmente os rótulos de fora (mínimo 15 px) de cada lado
  [1, -1].forEach(function (lado) {
    var l = fora.filter(function (f) { return f.dir === lado; }).sort(function (a, b) { return a.y - b.y; });
    for (var k = 1; k < l.length; k++) if (l[k].y - l[k - 1].y < 15) l[k].y = l[k - 1].y + 15;
  });
  fora.forEach(function (f) {
    var el = f.el, x0 = el.x + f.cos * (el.outerRadius + 2), y0 = el.y + f.sin * (el.outerRadius + 2);
    var x1 = el.x + f.cos * (el.outerRadius + 14), x2 = x1 + f.dir * 10;
    ctx.strokeStyle = cor2; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, f.y); ctx.lineTo(x2, f.y); ctx.stroke();
    ctx.fillStyle = cor; ctx.font = 'bold 12px ' + fonte;
    ctx.textAlign = f.dir > 0 ? 'left' : 'right'; ctx.textBaseline = 'middle';
    ctx.fillText(f.t, x2 + f.dir * 4, f.y);
  });
  // centro: total
  var a = meta.data[0]; if (!a) return;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = cor; ctx.font = 'bold ' + Math.max(14, Math.round(a.innerRadius * 0.32)) + 'px ' + fonte;
  ctx.fillText(total.toLocaleString('pt-BR'), a.x, a.y - 6);
  ctx.fillStyle = cor2; ctx.font = '11px ' + fonte;
  ctx.fillText('atendimentos', a.x, a.y + Math.max(10, a.innerRadius * 0.22));
}

/* rótulo de valor: ao lado/acima de cada barra; rosca: ver rotulosRosca */
var pluginValores = {
  id: 'valueLabels',
  afterDatasetsDraw: function (chart, args, opts) {
    if (!opts || !opts.show) return;
    var ctx = chart.ctx, meta = chart.getDatasetMeta(0), ds = chart.data.datasets[0];
    var fonte = 'system-ui, sans-serif';
    ctx.save();

    if (chart.config.type === 'doughnut') { rotulosRosca(chart, ctx, meta, ds, fonte); ctx.restore(); return; }

    ctx.fillStyle = css('--text');
    if (chart.config.type === 'line') {                       // linha: valor acima de cada ponto
      var fmt = opts.fmt || function (v) { return Number(v).toLocaleString('pt-BR'); };
      ctx.font = 'bold 12px ' + fonte; ctx.textBaseline = 'bottom';
      meta.data.forEach(function (el, i) {
        var v = ds.data[i]; if (v === null || v === undefined) return;
        var t = fmt(v), w = ctx.measureText(t).width, ca = chart.chartArea;
        // centrado no ponto, sem sair do gráfico nas pontas
        ctx.textAlign = 'center';
        var x = Math.min(Math.max(el.x, ca.left + w / 2), ca.right - w / 2);
        ctx.fillText(t, x, el.y - 10);
      });
      ctx.restore(); return;
    }
    var horiz = chart.options.indexAxis === 'y';
    var espaco = meta.data.length ? chart.chartArea.width / meta.data.length : 0;   // largura de cada coluna
    meta.data.forEach(function (el, i) {
      var v = ds.data[i]; if (v === null || v === undefined) return;
      var t = opts.rotulo ? opts.rotulo(v, i) : Number(v).toLocaleString('pt-BR');
      if (horiz) { ctx.font = '12px ' + fonte; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(t, el.x + 6, el.y); return; }
      ctx.font = (espaco < 30 ? '10.5px ' : '12px ') + fonte;
      if (ctx.measureText(t).width + 2 <= espaco) { ctx.textAlign = 'center'; ctx.textBaseline = 'bottom'; ctx.fillText(t, el.x, el.y - 4); return; }
      if (espaco < 9) return;                                     // colunas finas demais: valor fica no tooltip e na tabela
      ctx.save(); ctx.translate(el.x, el.y - 4); ctx.rotate(-Math.PI / 2);   // coluna estreita: número em pé
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(t, 0, 0); ctx.restore();
    });
    ctx.restore();
  }
};
var registrado = false;
function registrar() { if (!registrado && globalThis.Chart) { globalThis.Chart.register(pluginValores); registrado = true; } }

/* ---------- rótulos que se adaptam à largura do gráfico ---------- */
var ESTREITO = 420;                                   // px de largura do gráfico abaixo da qual é "celular"
function estreito(chart) { return chart && chart.width < ESTREITO; }
function fonteEixo(ctx) { return { size: estreito(ctx.chart) ? 10.5 : 12 }; }

/* rótulo do eixo das categorias (barras horizontais): corta com "…"; o texto inteiro fica no tooltip */
function encurtar(l, chart) {
  var max = estreito(chart) ? 15 : 28;
  return l.length > max ? l.slice(0, max - 1) + '…' : l;
}
/* "Criança (0 a 9)" -> duas linhas, para não sobrepor os vizinhos */
function quebrarRotulo(l) {
  var i = l.indexOf(' (');
  return i > 0 ? [l.slice(0, i), l.slice(i + 1)] : l;
}
/* eixo de valores: 12.000 -> "12 mil" no celular */
function nfCurto(v, chart) {
  if (estreito(chart) && Math.abs(v) >= 1000) return (v / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mil';
  return Number(v).toLocaleString('pt-BR');
}

/* o: { horizontal, valores, cores, titulos, pular, semPct (tooltip só com a quantidade),
 *      comPct (rótulo da barra "quantidade · %"; só nas horizontais) } */
export function barra(id, labels, values, o) {
  registrar();
  o = o || {};
  var horiz = !!o.horizontal, tx = css('--text2'), gr = css('--grid');
  var total = values.reduce(function (a, b) { return a + b; }, 0);
  var ch = new globalThis.Chart($(id), {
    type: 'bar',
    data: { labels: labels, datasets: [{ data: values, backgroundColor: o.cores || css('--series-1'), maxBarThickness: horiz ? 22 : 40,
      borderRadius: horiz ? { topRight: 4, bottomRight: 4 } : { topLeft: 4, topRight: 4 }, borderSkipped: false }] },
    options: {
      indexAxis: horiz ? 'y' : 'x', responsive: true, maintainAspectRatio: false, animation: false,
      // com muitas colunas o número pode ficar em pé: precisa de mais espaço em cima
      layout: { padding: horiz ? { right: o.comPct ? 96 : 48, left: 4 } : { top: o.valores && labels.length > 12 ? 40 : 18 } },
      plugins: {
        legend: { display: false },
        valueLabels: { show: !!o.valores, rotulo: o.comPct ? function (v) { return nf(v) + ' · ' + pct(v, total); } : null },
        tooltip: { callbacks: {
          title: function (it) { return o.titulos ? o.titulos[it[0].dataIndex] : it[0].label; },
          label: function (it) { var v = it.parsed[horiz ? 'x' : 'y']; return o.semPct ? nf(v) : nf(v) + ' (' + pct(v, total) + ')'; }
        } }
      },
      scales: {
        x: { grid: { color: horiz ? gr : 'transparent' }, border: { display: false }, beginAtZero: true,
          ticks: { color: tx, maxRotation: 0, autoSkip: !!o.pular, font: fonteEixo, precision: 0,
            callback: function (v) {
              if (horiz) return nfCurto(v, this.chart);
              var l = this.getLabelForValue(v);
              return o.pular ? l : quebrarRotulo(l);
            } } },
        y: { grid: { color: horiz ? 'transparent' : gr }, border: { display: false }, beginAtZero: true,
          ticks: { color: tx, font: fonteEixo, precision: 0,          // contagens: sem "0,5" no eixo
            callback: function (v) { return horiz ? encurtar(this.getLabelForValue(v), this.chart) : nfCurto(v, this.chart); } } }
      }
    }
  });
  ativos.push(ch);
  return ch;
}

/* rosca (gráfico de "pizza" moderno): % em todas as fatias, total no centro,
 * legenda "nome · quantidade (%)"; o: { cores } */
export function pizza(id, labels, values, o) {
  registrar();
  o = o || {};
  var total = values.reduce(function (a, b) { return a + b; }, 0);
  var ch = new globalThis.Chart($(id), {
    type: 'doughnut',
    data: { labels: labels, datasets: [{ data: values, backgroundColor: o.cores, borderColor: css('--surface'), borderWidth: 3,
      borderRadius: 6, hoverOffset: 8 }] },
    options: {
      responsive: true, maintainAspectRatio: false, animation: false,
      cutout: '58%',
      layout: { padding: { top: 26, bottom: 26, left: 52, right: 52 } },   // espaço para os rótulos de fora
      plugins: {
        valueLabels: { show: true },
        legend: {
          position: 'right',
          labels: {
            color: css('--text2'), usePointStyle: true, pointStyle: 'circle', boxWidth: 8, boxHeight: 8, padding: 12, font: fonteEixo,
            generateLabels: function (chart) {
              return globalThis.Chart.overrides.doughnut.plugins.legend.labels.generateLabels(chart).map(function (l) {
                l.text = labels[l.index] + ' · ' + nf(values[l.index]) + ' (' + pct(values[l.index], total) + ')';
                l.fontColor = css('--text2');
                return l;
              });
            }
          }
        },
        tooltip: { callbacks: { label: function (it) { return ' ' + nf(it.parsed) + ' (' + pct(it.parsed, total) + ')'; } } }
      }
    }
  });
  // celular: legenda embaixo e caixa mais alta, para o anel não ficar minúsculo
  var caixa = ch.canvas.parentNode, alturaOriginal = caixa.style.height;
  function ajustar() {
    var celular = ch.width < ESTREITO, pos = celular ? 'bottom' : 'right';
    var alt = celular ? (parseInt(alturaOriginal, 10) + 150) + 'px' : alturaOriginal;
    if (caixa.style.height !== alt) caixa.style.height = alt;
    if (ch.options.plugins.legend.position !== pos) { ch.options.plugins.legend.position = pos; ch.update('none'); }
  }
  ch.options.onResize = ajustar; ajustar();
  ativos.push(ch);
  return ch;
}

/* "#257de0" -> "rgba(37,125,224,a)" */
function rgba(hex, a) {
  var h = hex.replace('#', ''); if (h.length === 3) h = h.replace(/./g, '$&$&');
  var n = parseInt(h, 16);
  return 'rgba(' + (n >> 16 & 255) + ',' + (n >> 8 & 255) + ',' + (n & 255) + ',' + a + ')';
}

/* linha com área preenchida e valor em cada ponto;
 * o: { fmt(v) -> texto do rótulo, titulos, tooltip(i) -> linhas do tooltip, destaque: índice do ponto maior } */
export function linha(id, labels, values, o) {
  registrar();
  o = o || {};
  var cor = css('--series-1'), tx = css('--text2'), gr = css('--grid'), sup = css('--surface');
  var max = Math.max.apply(null, values.concat([0]));
  var raio = function (c) { return c.dataIndex === o.destaque ? 6.5 : 4.5; };
  var ch = new globalThis.Chart($(id), {
    type: 'line',
    data: { labels: labels, datasets: [{
      data: values, borderColor: cor, borderWidth: 3, tension: 0, fill: 'origin',
      backgroundColor: function (c) {                          // degradê da cor da série até quase transparente
        var ca = c.chart.chartArea; if (!ca) return rgba(cor, 0.2);
        var g = c.chart.ctx.createLinearGradient(0, ca.top, 0, ca.bottom);
        g.addColorStop(0, rgba(cor, 0.42)); g.addColorStop(1, rgba(cor, 0.04));
        return g;
      },
      pointRadius: raio, pointHoverRadius: 7, pointBackgroundColor: cor, pointBorderColor: sup, pointBorderWidth: 2
    }] },
    options: {
      responsive: true, maintainAspectRatio: false, animation: false,
      layout: { padding: { top: 26, left: 12, right: 12 } },
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { display: false }, valueLabels: { show: true, fmt: o.fmt },
        tooltip: { callbacks: {
          title: function (it) { return o.titulos ? o.titulos[it[0].dataIndex] : it[0].label; },
          label: function (it) { return o.tooltip ? o.tooltip(it.dataIndex) : (o.fmt ? o.fmt(it.parsed.y) : it.parsed.y); }
        } }
      },
      scales: {
        x: { grid: { display: false }, border: { color: gr }, offset: labels.length < 3,
          ticks: { color: tx, maxRotation: 0, autoSkip: true, font: fonteEixo } },
        y: { display: false, beginAtZero: true, suggestedMax: max * 1.12 }
      }
    }
  });
  ativos.push(ch);
  return ch;
}

export function destruirTodos() { ativos.forEach(function (c) { c.destroy(); }); ativos = []; }

/* mede de novo todos os gráficos pelo tamanho atual da caixa. O Chart.js só faz isso sozinho quando a
 * janela muda; na impressão a largura muda sem aviso. dpr: resolução do desenho (2 = nítido no papel);
 * sem dpr volta à da tela. Duas passadas: a rosca muda a altura da própria caixa ao ser medida,
 * o que pode mudar a altura do vizinho na mesma linha. */
export function redimensionarTodos(dpr) {
  for (var passada = 0; passada < 2; passada++) {
    ativos.forEach(function (c) {
      if (dpr) c.options.devicePixelRatio = dpr; else delete c.options.devicePixelRatio;
      c.resize();
    });
  }
}

/* HTML de um cartão com canvas + espaço para a tabela (id "t-" + id) */
/* classe: true = ocupa a linha toda (span2) ou texto com classes de tamanho na grade */
export function cartao(titulo, sub, id, altura, extra, classe) {
  return '<div class="card' + (classe === true ? ' span2' : classe ? ' ' + classe : '') + '"><div class="row"><div><h3>' + titulo + '</h3>' + (sub ? '<p class="sub">' + sub + '</p>' : '') + '</div>' + (extra || '') + '</div>' +
    '<div class="chart-box" style="height:' + altura + 'px"><canvas id="' + id + '" role="img" aria-label="' + esc(titulo) + '"></canvas></div><div id="t-' + id + '"></div></div>';
}
/* tabela recolhível ("Ver como tabela"); células já devem vir escapadas */
export function tabela(cab, linhas) {
  function cel(tag) { return function (c, i) { return '<' + tag + (i ? ' class="num"' : '') + '>' + c + '</' + tag + '>'; }; }
  return '<details><summary>Ver como tabela</summary><table><tr>' + cab.map(cel('th')).join('') + '</tr>' +
    linhas.map(function (l) { return '<tr>' + l.map(cel('td')).join('') + '</tr>'; }).join('') + '</table></details>';
}
export function altura(nBarras) { return Math.max(120, nBarras * 30 + 36); }
