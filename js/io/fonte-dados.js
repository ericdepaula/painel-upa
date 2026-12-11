/* UPA.fonteDados - de onde vem e para onde vai o histórico.
 *  - online: página aberta pelo site (http/https) e a API responde -> lê e grava no Vercel (api/).
 *  - local : página aberta do disco (file://) ou sem API -> lê o dados.js da pasta e grava baixando um novo dados.js.
 * Substitui o antigo js/io/arquivo-dados.js. */
(function (root) {
  'use strict';
  var UPA = root.UPA = root.UPA || {};

  var estado = { modo: 'local', revisao: null, para: 'importador' };

  function erroDaApi(status, corpo) {
    var e = new Error((corpo && corpo.erro) || 'O site não respondeu como esperado (erro ' + status + ').');
    e.status = status; e.conflito = status === 409;
    return e;
  }
  function api(metodo, url, corpo) {
    var op = { method: metodo, headers: { 'Content-Type': 'application/json' }, cache: 'no-store' };
    if (corpo !== undefined) op.body = JSON.stringify(corpo);
    return root.fetch(url, op).then(function (r) {
      return r.json().catch(function () { return null; }).then(function (j) {
        if (!r.ok) throw erroDaApi(r.status, j);
        return j;
      });
    });
  }

  /* ---------- modo local (arquivo dados.js) ---------- */
  function dadosDoArquivo() {
    var d = root[UPA.config.VARIAVEL_DADOS];
    if (d && d.importacoes && d.dias) { try { return UPA.armazenamento.validar(d); } catch (e) { /* segue vazio */ } }
    return null;
  }

  /* Promise<'gravado' | 'download' | 'cancelado'> */
  function baixarArquivo(dados) {
    var nome = UPA.config.ARQUIVO_DADOS;
    var copia = UPA.util.clonar(dados); delete copia.revisao;
    var blob = new Blob([UPA.armazenamento.serializar(copia)], { type: 'text/javascript' });
    function baixar() {
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = nome;
      document.body.appendChild(a); a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
      return Promise.resolve('download');
    }
    if (!root.showSaveFilePicker) return baixar();
    return root.showSaveFilePicker({ suggestedName: nome, types: [{ description: 'Dados do painel (dados.js)', accept: { 'text/javascript': ['.js'] } }] })
      .then(function (h) { return h.createWritable(); })
      .then(function (w) { return w.write(blob).then(function () { return w.close(); }); })
      .then(function () { return 'gravado'; })
      .catch(function (e) { return e && e.name === 'AbortError' ? 'cancelado' : baixar(); });
  }

  /* File escolhido pelo usuário -> Promise<dados> */
  function abrirArquivo(file) {
    return new Promise(function (resolve, reject) {
      var r = new FileReader();
      r.onerror = function () { reject(new Error('não consegui abrir o arquivo')); };
      r.onload = function () { try { resolve(UPA.armazenamento.interpretar(String(r.result))); } catch (e) { reject(e); } };
      r.readAsText(file, 'utf-8');
    });
  }

  /* ---------- modo online (API) ---------- */
  function carregarOnline() {
    return api('GET', '/api/historico?para=' + estado.para).then(function (info) {
      if (!info || !('revisao' in info)) throw erroDaApi(0, null);
      estado.revisao = info.revisao;
      if (!info.url) return dadosDoArquivo() || UPA.armazenamento.dadosVazios();   // site ainda sem histórico (migração)
      return root.fetch(info.url, { cache: 'no-store' }).then(function (r) {
        if (!r.ok) throw erroDaApi(r.status, null);
        return r.json();
      }).then(function (d) { return UPA.armazenamento.validar(d); });
    });
  }

  /* { modo, dados } */
  function iniciar(opcoes) {
    estado.para = (opcoes && opcoes.para) === 'painel' ? 'painel' : 'importador';
    var http = /^https?:$/.test((root.location && root.location.protocol) || '');
    function local() { estado.modo = 'local'; estado.revisao = null; return { modo: 'local', dados: dadosDoArquivo() || UPA.armazenamento.dadosVazios() }; }
    if (!http) return Promise.resolve(local());
    return carregarOnline().then(function (dados) {
      estado.modo = 'online';
      return { modo: 'online', dados: dados };
    }, function (e) {
      if (e && e.status === 404) return local();          // servidor sem API (ex.: pasta servida localmente)
      if (e && e.status === 0) return local();
      throw e;
    });
  }

  function recarregar(extra) {
    return carregarOnline().then(function (dados) { return Object.assign({ dados: dados }, extra || {}); });
  }
  function exigirOnline() { if (estado.modo !== 'online') throw new Error('Disponível só no site.'); }

  /* { status, dados, removidas } */
  function gravarImportacao(resultado, historicoAtual) {
    if (estado.modo === 'online') {
      return api('POST', '/api/importacoes', { base: estado.revisao, resultado: resultado })
        .then(function (r) { return recarregar({ status: 'gravado', removidas: r.removidas || [] }); });
    }
    var m = UPA.armazenamento.mesclar(historicoAtual, resultado);
    return baixarArquivo(m.dados).then(function (st) {
      return { status: st, dados: st === 'cancelado' ? historicoAtual : m.dados, removidas: m.removidas };
    });
  }

  function remover(id) {
    exigirOnline();
    return api('DELETE', '/api/importacoes?id=' + encodeURIComponent(id) + '&base=' + encodeURIComponent(estado.revisao || ''))
      .then(function () { return recarregar(); });
  }
  function substituir(dados) {
    exigirOnline();
    return api('PUT', '/api/historico', { base: estado.revisao, dados: dados }).then(function () { return recarregar(); });
  }
  function listarCopias() {
    exigirOnline();
    return api('GET', '/api/copias').then(function (r) { return r.copias; });
  }
  function restaurarCopia(nome) {
    exigirOnline();
    return api('POST', '/api/copias', { base: estado.revisao, copia: nome }).then(function () { return recarregar(); });
  }

  UPA.fonteDados = {
    iniciar: iniciar,
    modo: function () { return estado.modo; },
    revisao: function () { return estado.revisao; },
    gravarImportacao: gravarImportacao, remover: remover, substituir: substituir,
    listarCopias: listarCopias, restaurarCopia: restaurarCopia,
    baixarArquivo: baixarArquivo, abrirArquivo: abrirArquivo
  };
})(typeof window !== 'undefined' ? window : globalThis);
