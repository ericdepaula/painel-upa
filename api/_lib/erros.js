'use strict';
/* Erro com status HTTP: a rota devolve { erro: message } com este status. */
class ErroHttp extends Error {
  constructor(status, mensagem) { super(mensagem); this.status = status; }
}
module.exports = { ErroHttp };
