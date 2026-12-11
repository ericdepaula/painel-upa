/* Lê o arquivo do BI (.xlsx, .xls, .csv) e devolve a matriz de células.
 * Depende de: assets/vendor/xlsx.full.min.js (SheetJS), carregado por <script> antes do módulo da página.
 *
 * IMPORTANTE: raw:true no XLSX.read. Sem ele, em CSV e .xls exportado como HTML, o SheetJS
 * "adivinha" datas em texto no padrão americano (mês/dia): 01/11/2025 vira 11 de janeiro e
 * 13/11/2025 fica como texto. Isso espalhava os atendimentos em dias errados e jogava
 * milhares deles para o primeiro/último dia do período. Com raw:true as datas chegam como
 * texto e são lidas por lerDataHora (src/dominio/util.js), sempre dia/mês/ano. */

const OPCOES_LEITURA = { type: 'array', dense: true, raw: true, cellDates: false };
const OPCOES_MATRIZ = { header: 1, raw: true, defval: null, blankrows: false };

export const EXTENSOES = '.xlsx,.xlsm,.xls,.csv';

/* bytes (Uint8Array) -> matriz de células da primeira aba */
export function lerBytes(bytes) {
  const XLSX = globalThis.XLSX;
  if (!XLSX) throw new Error('biblioteca de planilhas (xlsx) não carregada');
  const wb = XLSX.read(bytes, OPCOES_LEITURA);
  if (!wb.SheetNames.length) throw new Error('o arquivo não tem nenhuma aba.');
  return XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], OPCOES_MATRIZ);
}

/* abas [{ nome, linhas }] (src/dominio/exportacao.js) -> bytes (Uint8Array) de um .xlsx */
export function gerarXlsx(abas) {
  const XLSX = globalThis.XLSX;
  if (!XLSX) throw new Error('biblioteca de planilhas (xlsx) não carregada');
  const wb = XLSX.utils.book_new();
  abas.forEach((a) => {
    const ws = XLSX.utils.aoa_to_sheet(a.linhas);
    // largura de cada coluna pelo maior texto dela (o Excel não ajusta sozinho ao abrir)
    const larg = [];
    a.linhas.forEach((l) => l.forEach((c, i) => { larg[i] = Math.max(larg[i] || 8, String(c ?? '').length + 2); }));
    ws['!cols'] = larg.map((w) => ({ wch: Math.min(w, 60) }));
    XLSX.utils.book_append_sheet(wb, ws, a.nome);
  });
  return new Uint8Array(XLSX.write(wb, { type: 'array', bookType: 'xlsx', compression: true }));
}

/* File (do input ou do arrastar) -> Promise<matriz> */
export function lerArquivo(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onerror = () => reject(new Error('Não consegui abrir o arquivo.'));
    r.onload = () => {
      // deixa o navegador desenhar a mensagem "Lendo..." antes do processamento pesado
      setTimeout(() => {
        try { resolve(lerBytes(new Uint8Array(r.result))); } catch (e) { reject(e); }
      }, 30);
    };
    r.readAsArrayBuffer(file);
  });
}
