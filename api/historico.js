/* GET  /api/historico?para=importador|painel  -> { revisao, url }  (url assinada; o navegador baixa o JSON direto do Blob)
 * PUT  /api/historico  { base, dados }        -> { revisao }        (substitui o histórico inteiro; o atual vira cópia) */
'use strict';
const { definirRota } = require('./_lib/http');
const servicoPadrao = require('./_lib/padrao');

const metodos = {
  async GET({ servico, query }) {
    return servico.ondeLer(query.get('para') === 'painel' ? 'painel' : 'importador');
  },
  async PUT({ servico, corpo }) {
    const { base, dados } = await corpo();
    const r = await servico.substituir({ base, dados });
    return { revisao: r.dados.revisao };
  }
};

const criar = (fabrica) => definirRota(metodos, fabrica);
module.exports = criar(servicoPadrao);
module.exports.criar = criar;
