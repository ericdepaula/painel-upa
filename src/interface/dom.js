/* Utilitários de interface compartilhados (formatação e trechos de HTML). */
import { config } from '../dominio/config.js';
import { isoParaBr } from '../dominio/util.js';

var ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export function $(id) { return document.getElementById(id); }
export function esc(s) { return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) { return ESC[c]; }); }
export function nf(n, casas) { return Number(n).toLocaleString('pt-BR', { maximumFractionDigits: casas === undefined ? 0 : casas }); }
export function pct(a, b) { return b ? (a / b * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + '%' : '–'; }
export function dataHora(iso) { var d = new Date(iso); return isNaN(d.getTime()) ? String(iso || '') : d.toLocaleString('pt-BR'); }
export function br(iso) { return isoParaBr(iso); }

export function kpi(rotulo, valor, dica) {
  return '<div class="kpi"><div class="lbl">' + rotulo + '</div><div class="val">' + valor + '</div><div class="hint">' + (dica || '&nbsp;') + '</div></div>';
}

var TAG_NOTA = { regra: 'Regra', atencao: 'Atenção', info: 'Info' };
export function nota(n) {
  return '<div class="note ' + esc(n.tipo) + '"><b class="q">' + nf(n.qtd) + '</b><span><span class="tag">' + (TAG_NOTA[n.tipo] || 'Info') + '</span>' + esc(n.texto) + '</span></div>';
}
export function corPrio(p) { return '<span class="dot" style="background:' + (config.PRIO_COR[p] || '#999') + '"></span>'; }

/* Tabela que, no celular (≤ 600 px), vira uma lista de cartões: cada célula mostra o
 * nome da coluna ao lado do valor (ver table.empilha em componentes.css).
 * colunas: [{ t: 'Título', num: true|false, cls: 'classe extra' }]; linhas: arrays de HTML já escapado. */
export function tabela(colunas, linhas, extra) {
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
