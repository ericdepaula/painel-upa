/* UPA.util - funções puras de texto, data e tempo (sem DOM). */
(function (root) {
  'use strict';
  var UPA = root.UPA = root.UPA || {};

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function txt(v) { return v === null || v === undefined ? '' : String(v).trim(); }
  function semAcento(s) { return String(s).normalize('NFD').replace(/[̀-ͯ]/g, ''); }

  /* chave de comparação de cabeçalhos: sem acento, minúsculas, espaços colapsados */
  function chave(v) { return semAcento(txt(v)).toLowerCase().replace(/\s+/g, ' '); }

  /* monta segundos (epoch UTC, sem fuso) validando os componentes; NaN se a data não existe */
  function montar(a, me, d, h, mi, se) {
    if (me < 1 || me > 12 || d < 1 || d > 31 || h > 23 || mi > 59 || se > 59) return NaN;
    var ms = Date.UTC(a, me - 1, d, h, mi, se);
    if (new Date(ms).getUTCDate() !== d) return NaN;          // ex.: 31/02
    return ms / 1000;
  }

  var RE_BR = /^(\d{1,2})\/(\d{1,2})\/(\d{4}|\d{2})(?:[ T]+(\d{1,2}):(\d{2})(?::(\d{2})(?:[.,]\d+)?)?)?$/;
  var RE_ISO = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?)?Z?$/;

  /* Lê data/hora do BI. Devolve segundos (epoch UTC, horário "de parede"),
   * null se vazio, NaN se não reconhecido. Aceita:
   *  - número serial do Excel
   *  - texto dd/mm/aaaa [hh:mm[:ss]] (também aa com 2 dígitos)
   *  - texto aaaa-mm-dd[ hh:mm[:ss]]
   *  - objeto Date */
  function lerDataHora(v) {
    if (v === null || v === undefined || v === '') return null;
    if (v instanceof Date) {
      if (isNaN(v.getTime())) return NaN;
      return Date.UTC(v.getFullYear(), v.getMonth(), v.getDate(), v.getHours(), v.getMinutes(), v.getSeconds()) / 1000;
    }
    if (typeof v === 'number') return isFinite(v) && v > 0 ? Math.round((v - 25569) * 86400) : NaN;
    var s = String(v).trim();
    if (s === '') return null;
    var m = RE_BR.exec(s);
    if (m) {
      var ano = +m[3]; if (m[3].length === 2) ano += 2000;
      return montar(ano, +m[2], +m[1], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0));
    }
    m = RE_ISO.exec(s);
    if (m) return montar(+m[1], +m[2], +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0));
    return NaN;
  }

  /* segundos -> 'aaaa-mm-dd' */
  function diaDe(sec) {
    var d = new Date(sec * 1000);
    return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate());
  }
  /* 'aaaa-mm-dd' -> 'dd/mm/aaaa' */
  function isoParaBr(iso) { return iso ? iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4) : ''; }

  function mediaSeg(t) { return t && t.q ? t.s / t.q : null; }
  function fmtHMS(seg) {
    if (seg === null || seg === undefined || !isFinite(seg)) return '–';
    var s = Math.round(seg), hh = Math.floor(s / 3600), mm = Math.floor((s % 3600) / 60), ss = s % 60;
    return pad(hh) + ':' + pad(mm) + ':' + pad(ss);
  }

  function clonar(o) { return JSON.parse(JSON.stringify(o)); }

  /* true se o CID começa com algum código da lista ("Y07.1" e "y071" valem como "Y071") */
  function cidNaLista(cid, lista) {
    var c = txt(cid).toUpperCase().replace(/[.\s-]/g, '');
    if (!c) return false;
    for (var i = 0; i < lista.length; i++) if (c.indexOf(lista[i]) === 0) return true;
    return false;
  }

  UPA.util = {
    cidNaLista: cidNaLista,
    pad: pad, txt: txt, semAcento: semAcento, chave: chave,
    lerDataHora: lerDataHora, diaDe: diaDe, isoParaBr: isoParaBr,
    mediaSeg: mediaSeg, fmtHMS: fmtHMS, clonar: clonar
  };
})(typeof window !== 'undefined' ? window : globalThis);
