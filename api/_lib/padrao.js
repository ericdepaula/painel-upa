/* Serviço de produção: repositório sobre o Vercel Blob. Criado sob demanda (os testes injetam outro). */
'use strict';
const { criarServico } = require('./servico');
const { criarRepositorio } = require('./repositorio');
const { criarBlobVercel } = require('./blob-vercel');

let servico = null;
module.exports = function servicoPadrao() {
  return servico || (servico = criarServico(criarRepositorio(criarBlobVercel())));
};
