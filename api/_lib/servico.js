/* Operações sobre o histórico, independentes de HTTP.
 * Toda escrita: confere a revisão (409 se mudou), guarda cópia do atual, aplica, grava e limpa cópias antigas. */
'use strict';
const UPA = require('./nucleo');
const { ErroHttp } = require('./erros');
const { validarResultado } = require('./validar-resultado');

function validarDados(d) {
  if (!d || !Array.isArray(d.importacoes) || !Array.isArray(d.dias)) throw new ErroHttp(400, 'O arquivo enviado não parece um histórico do painel (dados.js).');
  try { return UPA.armazenamento.validar(d); } catch (e) { throw new ErroHttp(400, 'Histórico inválido: ' + e.message + '.'); }
}

function criarServico(repo) {
  async function escrever(base, aplicar) {
    const atual = await repo.ler();
    if (((atual && atual.revisao) || null) !== (base || null)) throw new ErroHttp(409, 'O histórico mudou desde que você abriu a página.');
    const { dados, extra } = await aplicar(atual || UPA.armazenamento.dadosVazios());
    if (atual) await repo.guardarCopia(atual);
    const gravado = await repo.gravar(dados);
    // a gravação já valeu: falhar na faxina das cópias não pode virar "erro ao gravar" para o usuário
    try { await repo.limparCopias(); } catch (e) { console.error('Falha ao limpar cópias antigas:', e); }
    return Object.assign({ dados: gravado }, extra);
  }

  return {
    async importar({ base, resultado }) {
      validarResultado(resultado);
      return escrever(base, (atual) => {
        const m = UPA.armazenamento.mesclar(atual, resultado);
        return { dados: m.dados, extra: { removidas: m.removidas.map((x) => ({ id: x.id, periodo: x.periodo, arquivo: x.arquivo })) } };
      });
    },

    async remover({ base, id }) {
      const n = Number(id);
      return escrever(base, (atual) => {
        if (!atual.importacoes.some((im) => im.id === n)) throw new ErroHttp(404, 'Essa importação não existe mais no histórico.');
        return { dados: UPA.armazenamento.removerImportacao(atual, n) };
      });
    },

    async substituir({ base, dados }) {
      const d = validarDados(dados);
      return escrever(base, () => ({ dados: d }));
    },

    async restaurar({ base, copia }) {
      const d = await repo.lerCopia(copia);
      if (!d) throw new ErroHttp(404, 'Esta cópia não existe mais (cópias têm 7 dias).');
      return escrever(base, () => ({ dados: validarDados(d) }));
    },

    copias: () => repo.listarCopias(),

    /* onde o navegador deve buscar o histórico: { revisao, url } (ambos null se ainda não há histórico) */
    async ondeLer(para) {
      const revisao = await repo.revisao();
      if (!revisao) return { revisao: null, url: null };
      return { revisao, url: await repo.urlPara(para) };
    }
  };
}

module.exports = { criarServico, validarDados };
