/* Adaptador do Vercel Blob (store privado; credencial do projeto conectado - BLOB_READ_WRITE_TOKEN
 * na variável de ambiente do Vercel, ou OIDC - lida pelo próprio @vercel/blob; nada no código).
 * Mesma interface do blob falso dos testes (tests/api/blob-falso.js). */
'use strict';
const { get, put, list, del, issueSignedToken, presignUrl, BlobNotFoundError } = require('@vercel/blob');

const VALIDADE_URL_MS = 10 * 60 * 1000;   // link de leitura vale 10 minutos

function criarBlobVercel() {
  return {
    async lerTexto(caminho) {
      let r;
      try { r = await get(caminho, { access: 'private', useCache: false }); }
      catch (e) { if (e instanceof BlobNotFoundError) return null; throw e; }
      if (!r || r.statusCode !== 200) return null;
      return new Response(r.stream).text();
    },

    async gravarTexto(caminho, texto) {
      await put(caminho, texto, { access: 'private', allowOverwrite: true, addRandomSuffix: false, contentType: 'application/json' });
    },

    async listar(prefixo) {
      const itens = [];
      let cursor;
      do {
        const r = await list({ prefix: prefixo, cursor });
        r.blobs.forEach((b) => itens.push({ caminho: b.pathname, gravadoEm: b.uploadedAt, tamanho: b.size }));
        cursor = r.hasMore ? r.cursor : undefined;
      } while (cursor);
      return itens;
    },

    async apagar(caminho) { await del(caminho); },

    async urlAssinada(caminho) {
      const validUntil = Date.now() + VALIDADE_URL_MS;
      const token = await issueSignedToken({ pathname: caminho, operations: ['get'], validUntil });
      const { presignedUrl } = await presignUrl(token, { operation: 'get', pathname: caminho, access: 'private', useCache: false, validUntil });
      return presignedUrl;
    }
  };
}

module.exports = { criarBlobVercel };
