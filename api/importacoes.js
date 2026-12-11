/* POST   /api/importacoes  { base, resultado }  -> { revisao, removidas }
 * DELETE /api/importacoes?id=N&base=...        -> { revisao } */
'use strict';
const { definirRota } = require('./_lib/http');
const servicoPadrao = require('./_lib/padrao');

const metodos = {
  async POST({ servico, corpo }) {
    const { base, resultado } = await corpo();
    const r = await servico.importar({ base, resultado });
    return { revisao: r.dados.revisao, removidas: r.removidas };
  },
  async DELETE({ servico, query }) {
    const r = await servico.remover({ base: query.get('base') || null, id: query.get('id') });
    return { revisao: r.dados.revisao };
  }
};

const criar = (fabrica) => definirRota(metodos, fabrica);
module.exports = criar(servicoPadrao);
module.exports.criar = criar;
