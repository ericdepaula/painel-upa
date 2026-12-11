/* Blob em memória com a mesma interface de api/_lib/blob-vercel.js, para os testes. */
'use strict';

function criarRelogio(iso) {
  let t = new Date(iso).getTime();
  const relogio = () => new Date(t);
  relogio.avancar = (ms) => { t += ms; };
  return relogio;
}

function criarBlobFalso(relogio = () => new Date()) {
  const arquivos = new Map();
  return {
    arquivos,
    async lerTexto(caminho) { return arquivos.has(caminho) ? arquivos.get(caminho).texto : null; },
    async gravarTexto(caminho, texto) { arquivos.set(caminho, { texto, gravadoEm: relogio() }); },
    async listar(prefixo) {
      return [...arquivos.entries()].filter(([c]) => c.startsWith(prefixo))
        .map(([c, v]) => ({ caminho: c, gravadoEm: v.gravadoEm, tamanho: v.texto.length }));
    },
    async apagar(caminho) { arquivos.delete(caminho); },
    async urlAssinada(caminho) { return 'memoria://' + caminho; }
  };
}

module.exports = { criarBlobFalso, criarRelogio };
