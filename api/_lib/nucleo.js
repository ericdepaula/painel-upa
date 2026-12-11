/* Carrega no servidor os mesmos módulos de regra de negócio do navegador (js/core).
 * Eles se registram em globalThis.UPA. Os require são estáticos de propósito:
 * assim o Vercel inclui esses arquivos no pacote da função. */
'use strict';
require('../../js/core/config.js');
require('../../js/core/util.js');
require('../../js/core/validador.js');
require('../../js/core/notas.js');
require('../../js/core/armazenamento.js');
require('../../js/core/consulta.js');

module.exports = globalThis.UPA;
