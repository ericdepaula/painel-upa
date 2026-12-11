/* UPA.validador - evita gravar o mesmo atendimento duas vezes, pelo Cód. Atendimento.
 *
 * O código NÃO é gravado: guardamos só uma impressão digital (hash de 53 bits, em base 36)
 * por atendimento, em importacoes[i].codigos ("h1,h2,..."). Ela serve apenas para comparar
 * se um código já apareceu; não dá para ler o código de volta a partir dela.
 *
 * Importações que serão substituídas (período sobreposto) não entram na conferência,
 * porque os dados delas vão sair do histórico. */
(function (root) {
  'use strict';
  var UPA = root.UPA = root.UPA || {};

  /* mesmo código escrito de jeitos diferentes ("0012345", 12345, " 12345 ") vira a mesma chave */
  function normalizarCodigo(v) {
    var s = UPA.util.txt(v).toUpperCase().replace(/\s+/g, '');
    if (/^\d+(\.0+)?$/.test(s)) s = s.replace(/\.0+$/, '').replace(/^0+(?=\d)/, '');
    return s;
  }

  /* cyrb53: hash rápido e bem distribuído; colisão desprezível para milhões de códigos */
  function cyrb53(str, seed) {
    var h1 = 0xdeadbeef ^ (seed || 0), h2 = 0x41c6ce57 ^ (seed || 0);
    for (var i = 0, ch; i < str.length; i++) {
      ch = str.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507); h1 ^= Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507); h2 ^= Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return 4294967296 * (2097151 & h2) + (h1 >>> 0);
  }

  var SEMENTE = 0x55504121;   // fixa: mudar invalida a conferência com o histórico já gravado
  function hash(cod) { return cyrb53(normalizarCodigo(cod), SEMENTE).toString(36); }

  function codigosDe(im) { return im && im.codigos ? im.codigos.split(',') : []; }

  /* importações que continuam no histórico depois de gravar um arquivo com este período */
  function mantidas(dados, periodoNovo) {
    return (dados && dados.importacoes || []).filter(function (im) {
      return !(periodoNovo && UPA.armazenamento.sobrepoe(im.periodo, periodoNovo));
    });
  }

  /* Map hash -> id da importação onde o código já está gravado */
  function indice(dados, periodoNovo) {
    var m = new Map();
    mantidas(dados, periodoNovo).forEach(function (im) {
      codigosDe(im).forEach(function (h) { if (!m.has(h)) m.set(h, im.id); });
    });
    return m;
  }

  /* importações antigas, gravadas antes do validador, que não podem ser conferidas */
  function semCodigos(dados, periodoNovo) {
    return mantidas(dados, periodoNovo).filter(function (im) { return !im.codigos && im.linhas > 0; });
  }

  UPA.validador = {
    normalizarCodigo: normalizarCodigo, hash: hash, codigosDe: codigosDe,
    indice: indice, semCodigos: semCodigos
  };
})(typeof window !== 'undefined' ? window : globalThis);
