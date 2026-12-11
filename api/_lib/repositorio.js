/* Repositório do histórico no Blob.
 *  historico/atual.json    histórico completo (importador)
 *  historico/painel.json   mesmo histórico sem as impressões digitais dos códigos (painel)
 *  historico/copias/*.json cópias de segurança, mantidas por DIAS_COPIAS dias
 * O adaptador `blob` segue a interface de api/_lib/blob-vercel.js (e do falso dos testes). */
'use strict';

const DIAS_COPIAS = 7;
const ATUAL = 'historico/atual.json';
const PAINEL = 'historico/painel.json';
const REVISAO = 'historico/revisao.txt';      // revisão atual, para responder sem ler o histórico inteiro
const PREFIXO_COPIAS = 'historico/copias/';
const NOME_COPIA = /^[0-9TZ-]+(-[0-9a-z]+)?\.json$/;

function semCodigos(dados) {
  return Object.assign({}, dados, {
    importacoes: dados.importacoes.map((im) => { const c = Object.assign({}, im); delete c.codigos; return c; })
  });
}

function criarRepositorio(blob, relogio = () => new Date()) {
  function novaRevisao() { return relogio().toISOString() + '-' + Math.random().toString(36).slice(2, 8).padEnd(6, '0'); }

  async function lerJson(caminho) {
    const t = await blob.lerTexto(caminho);
    return t === null ? null : JSON.parse(t);
  }

  return {
    ler: () => lerJson(ATUAL),

    async gravar(dados) {
      const d = Object.assign({}, dados, { revisao: novaRevisao() });
      await blob.gravarTexto(ATUAL, JSON.stringify(d));
      await blob.gravarTexto(PAINEL, JSON.stringify(semCodigos(d)));
      await blob.gravarTexto(REVISAO, d.revisao);      // por último: só aponta a nova versão depois dos dados gravados
      return d;
    },

    async revisao() {
      const t = await blob.lerTexto(REVISAO);
      return t ? t.trim() : null;
    },

    async guardarCopia(dados) {
      const nome = relogio().toISOString().replace(/[:.]/g, '-') + '-' + Math.random().toString(36).slice(2, 6) + '.json';
      await blob.gravarTexto(PREFIXO_COPIAS + nome, JSON.stringify(dados));
      return nome;
    },

    async listarCopias() {
      const itens = await blob.listar(PREFIXO_COPIAS);
      const lista = await Promise.all(itens.map(async (it) => {
        const d = await lerJson(it.caminho);
        return {
          nome: it.caminho.slice(PREFIXO_COPIAS.length),
          gravadoEm: new Date(it.gravadoEm).toISOString(),
          importacoes: d ? d.importacoes.length : 0,
          atendimentos: d ? d.importacoes.reduce((s, im) => s + (im.linhas || 0), 0) : 0
        };
      }));
      return lista.sort((a, b) => (a.gravadoEm < b.gravadoEm ? 1 : a.gravadoEm > b.gravadoEm ? -1 : 0));
    },

    async lerCopia(nome) {
      if (typeof nome !== 'string' || !NOME_COPIA.test(nome)) return null;
      return lerJson(PREFIXO_COPIAS + nome);
    },

    async limparCopias() {
      const limite = relogio().getTime() - DIAS_COPIAS * 24 * 3600 * 1000;
      const velhas = (await blob.listar(PREFIXO_COPIAS)).filter((it) => new Date(it.gravadoEm).getTime() < limite);
      for (const it of velhas) await blob.apagar(it.caminho);
      return velhas.length;
    },

    async urlPara(qual) {
      const caminho = qual === 'painel' ? PAINEL : ATUAL;
      const existe = (await blob.listar(caminho)).some((it) => it.caminho === caminho);
      return existe ? blob.urlAssinada(caminho) : null;
    }
  };
}

module.exports = { criarRepositorio, DIAS_COPIAS };
