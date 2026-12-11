/* UPA.ui - utilitários de interface compartilhados (formatação e trechos de HTML). */
(function (root) {
  'use strict';
  var UPA = root.UPA = root.UPA || {};

  var ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) { return ESC[c]; }); }
  function nf(n, casas) { return Number(n).toLocaleString('pt-BR', { maximumFractionDigits: casas === undefined ? 0 : casas }); }
  function pct(a, b) { return b ? (a / b * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + '%' : '–'; }
  function dataHora(iso) { var d = new Date(iso); return isNaN(d.getTime()) ? String(iso || '') : d.toLocaleString('pt-BR'); }
  function br(iso) { return UPA.util.isoParaBr(iso); }

  function kpi(rotulo, valor, dica) {
    return '<div class="kpi"><div class="lbl">' + rotulo + '</div><div class="val">' + valor + '</div><div class="hint">' + (dica || '&nbsp;') + '</div></div>';
  }

  var TAG_NOTA = { regra: 'Regra', atencao: 'Atenção', info: 'Info' };
  function nota(n) {
    return '<div class="note ' + esc(n.tipo) + '"><b class="q">' + nf(n.qtd) + '</b><span><span class="tag">' + (TAG_NOTA[n.tipo] || 'Info') + '</span>' + esc(n.texto) + '</span></div>';
  }
  function corPrio(p) { return '<span class="dot" style="background:' + (UPA.config.PRIO_COR[p] || '#999') + '"></span>'; }

  /* Tabela que, no celular (≤ 600 px), vira uma lista de cartões: cada célula mostra o
   * nome da coluna ao lado do valor (ver table.empilha em componentes.css).
   * colunas: [{ t: 'Título', num: true|false, cls: 'classe extra' }]; linhas: arrays de HTML já escapado. */
  function tabela(colunas, linhas, extra) {
    var h = '<table class="empilha"' + (extra ? ' ' + extra : '') + '><tr class="cab">' +
      colunas.map(function (c) { return '<th' + cls(c) + '>' + c.t + '</th>'; }).join('') + '</tr>';
    linhas.forEach(function (l) {
      h += '<tr>' + l.map(function (v, i) {
        var c = colunas[i] || {};
        return '<td' + cls(c) + ' data-label="' + esc(String(c.t || '').replace(/<[^>]+>/g, '')) + '"><span class="v">' + v + '</span></td>';
      }).join('') + '</tr>';
    });
    return h + '</table>';
    function cls(c) { var k = (c.num ? 'num ' : '') + (c.cls || ''); return k.trim() ? ' class="' + k.trim() + '"' : ''; }
  }

  UPA.ui = { $: $, esc: esc, nf: nf, pct: pct, br: br, dataHora: dataHora, kpi: kpi, nota: nota, corPrio: corPrio, tabela: tabela };
})(typeof window !== 'undefined' ? window : globalThis);
