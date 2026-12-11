/* GET  /api/copias                    -> { copias: [{ nome, gravadoEm, importacoes, atendimentos }] }
 * POST /api/copias  { base, copia }   -> { revisao }   (restaura a cópia; o atual vira cópia) */
'use strict';
const { definirRota } = require('./_lib/http');
const servicoPadrao = require('./_lib/padrao');

const metodos = {
  async GET({ servico }) { return { copias: await servico.copias() }; },
  async POST({ servico, corpo }) {
    const { base, copia } = await corpo();
    const r = await servico.restaurar({ base, copia });
    return { revisao: r.dados.revisao };
  }
};

const criar = (fabrica) => definirRota(metodos, fabrica);
module.exports = criar(servicoPadrao);
module.exports.criar = criar;
