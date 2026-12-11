/* UPA.planilha - lê o arquivo do BI (.xlsx, .xls, .csv) e devolve a matriz de células.
 * Depende de: assets/vendor/xlsx.full.min.js (SheetJS)
 *
 * IMPORTANTE: raw:true no XLSX.read. Sem ele, em CSV e .xls exportado como HTML, o SheetJS
 * "adivinha" datas em texto no padrão americano (mês/dia): 01/11/2025 vira 11 de janeiro e
 * 13/11/2025 fica como texto. Isso espalhava os atendimentos em dias errados e jogava
 * milhares deles para o primeiro/último dia do período. Com raw:true as datas chegam como
 * texto e são lidas por UPA.util.lerDataHora (sempre dia/mês/ano). */
(function (root) {
  'use strict';
  var UPA = root.UPA = root.UPA || {};

  var OPCOES_LEITURA = { type: 'array', dense: true, raw: true, cellDates: false };
  var OPCOES_MATRIZ = { header: 1, raw: true, defval: null, blankrows: false };

  /* bytes (Uint8Array) -> matriz de células da primeira aba */
  function lerBytes(bytes) {
    var XLSX = root.XLSX;
    if (!XLSX) throw new Error('biblioteca de planilhas (xlsx) não carregada');
    var wb = XLSX.read(bytes, OPCOES_LEITURA);
    if (!wb.SheetNames.length) throw new Error('o arquivo não tem nenhuma aba.');
    var ws = wb.Sheets[wb.SheetNames[0]];
    return XLSX.utils.sheet_to_json(ws, OPCOES_MATRIZ);
  }

  /* File (do input ou do arrastar) -> Promise<matriz> */
  function lerArquivo(file) {
    return new Promise(function (resolve, reject) {
      var r = new FileReader();
      r.onerror = function () { reject(new Error('Não consegui abrir o arquivo.')); };
      r.onload = function () {
        // deixa o navegador desenhar a mensagem "Lendo..." antes do processamento pesado
        setTimeout(function () {
          try { resolve(lerBytes(new Uint8Array(r.result))); } catch (e) { reject(e); }
        }, 30);
      };
      r.readAsArrayBuffer(file);
    });
  }

  UPA.planilha = { lerBytes: lerBytes, lerArquivo: lerArquivo, EXTENSOES: '.xlsx,.xlsm,.xls,.csv' };
})(typeof window !== 'undefined' ? window : globalThis);
