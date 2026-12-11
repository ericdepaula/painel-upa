/* Backup manual do histórico num arquivo .json no computador de quem usa o importador.
 * "Abrir" também aceita os backups antigos, salvos no formato dados.js (window.DADOS_UPA = {...};). */
import { validar } from '../dominio/historico.js';
import { pad } from '../dominio/util.js';

export function nomeArquivo(agora = new Date()) {
  return 'historico-upa-' + agora.getFullYear() + '-' + pad(agora.getMonth() + 1) + '-' + pad(agora.getDate()) + '.json';
}

/* histórico -> texto do arquivo (sem a revisão, que só vale para o site) */
export function paraTexto(dados) {
  const { revisao, ...copia } = dados;
  return JSON.stringify(copia);
}

/* texto do arquivo (.json ou dados.js antigo) -> histórico validado */
export function deTexto(texto) {
  let t = String(texto).replace(/^﻿/, '').trim();
  if (!t.startsWith('{')) t = t.replace(/^[^=]*=\s*/, '').replace(/;\s*$/, '');   // formato antigo
  return validar(JSON.parse(t));
}

/* Promise<'gravado' | 'download' | 'cancelado'> */
export async function baixar(dados) {
  const nome = nomeArquivo();
  const blob = new Blob([paraTexto(dados)], { type: 'application/json' });
  const baixarPeloNavegador = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = nome;
    document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    return 'download';
  };
  if (!window.showSaveFilePicker) return baixarPeloNavegador();
  try {
    const h = await window.showSaveFilePicker({ suggestedName: nome, types: [{ description: 'Histórico do painel (.json)', accept: { 'application/json': ['.json'] } }] });
    const w = await h.createWritable();
    await w.write(blob); await w.close();
    return 'gravado';
  } catch (e) {
    return e && e.name === 'AbortError' ? 'cancelado' : baixarPeloNavegador();
  }
}

/* File escolhido pelo usuário -> Promise<histórico> */
export async function abrir(file) {
  return deTexto(await file.text());
}
