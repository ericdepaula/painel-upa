/* GET  /api/copias                    -> { copias: [{ nome, gravadoEm, importacoes, atendimentos }] }
 * POST /api/copias  { base, copia }   -> { revisao }   (restaura a cópia; o atual vira cópia) */
import { definirRota } from './_lib/http.js';
import servicoPadrao from './_lib/padrao.js';

const metodos = {
  async GET({ servico }) { return { copias: await servico.copias() }; },
  async POST({ servico, corpo }) {
    const { base, copia } = await corpo();
    const r = await servico.restaurar({ base, copia });
    return { revisao: r.dados.revisao };
  }
};

const criar = (fabrica) => definirRota(metodos, fabrica);
export default criar(servicoPadrao);
export { criar };
