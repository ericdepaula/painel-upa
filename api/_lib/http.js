/* Utilitários HTTP comuns às rotas de api/. */
'use strict';
const { ErroHttp } = require('./erros');

const LIMITE_CORPO = 3 * 1024 * 1024;   // 3 MB

function lerCorpoJson(req, limiteBytes = LIMITE_CORPO) {
  return new Promise((resolve, reject) => {
    const partes = []; let total = 0; let estourou = false;
    req.on('data', (c) => {
      if (estourou) return;
      total += c.length;
      if (total > limiteBytes) { estourou = true; reject(new ErroHttp(413, 'Arquivo grande demais para enviar (limite de 3 MB).')); return; }
      partes.push(c);
    });
    req.on('end', () => {
      if (estourou) return;
      const texto = Buffer.concat(partes).toString('utf8');
      if (!texto) return resolve({});
      try { resolve(JSON.parse(texto)); } catch (e) { reject(new ErroHttp(400, 'Conteúdo enviado não é um JSON válido.')); }
    });
    req.on('error', reject);
  });
}

function responder(res, status, obj) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(obj));
}

/* metodos: { GET?: async (ctx) => obj, POST?, PUT?, DELETE? }
 * ctx = { servico, query: URLSearchParams, corpo: () => Promise<obj> } */
function definirRota(metodos, fabricaServico) {
  return async function handler(req, res) {
    const fn = metodos[req.method];
    if (!fn) {
      res.setHeader('Allow', Object.keys(metodos).join(', '));
      return responder(res, 405, { erro: 'Método não permitido.' });
    }
    try {
      const query = new URL(req.url, 'http://local').searchParams;
      const corpo = await fn({ servico: fabricaServico(), query, corpo: () => lerCorpoJson(req) });
      responder(res, 200, corpo);
    } catch (e) {
      if (e instanceof ErroHttp) return responder(res, e.status, { erro: e.message });
      console.error(e);
      responder(res, 500, { erro: 'Erro interno ao gravar o histórico.' });
    }
  };
}

module.exports = { lerCorpoJson, responder, definirRota, LIMITE_CORPO };
