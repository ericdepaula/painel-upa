/* Página: importador.html - lê o BI, confere duplicados, mostra a prévia e grava o histórico
 * (no site, quando aberto pelo Vercel; ou baixando um dados.js, quando aberto do disco). */
(function () {
  'use strict';
  var ui = UPA.ui, $ = ui.$, esc = ui.esc, nf = ui.nf, br = ui.br;
  var util = UPA.util, cfg = UPA.config, arm = UPA.armazenamento, fonte = UPA.fonteDados;

  var estado = {
    hist: arm.dadosVazios(),
    online: false,
    pronto: false,            // histórico já carregado
    semArquivo: !!window.__semDados,
    arquivo: null,            // último BI escolhido (para conferir de novo se o histórico mudar)
    pendente: null,           // resultado do parser aguardando gravação
    sujo: false               // (modo local) histórico alterado e ainda não salvo
  };

  function periodoTxt(im) { return br(im.periodo.ini) + ' a ' + br(im.periodo.fim); }
  function importacao(id) { return estado.hist.importacoes.filter(function (x) { return x.id === +id; })[0]; }
  function msg(id, html, cls) { $(id).innerHTML = html ? '<div class="' + (cls || 'muted') + '" style="margin-top:10px">' + html + '</div>' : ''; }

  /* ---------- modo (online / local) ---------- */
  function renderModo() {
    $('modo').innerHTML = estado.online
      ? '<b>Online:</b> as importações são gravadas direto no site.'
      : '<b>Local:</b> as importações são gravadas no arquivo dados.js desta pasta.';
    $('btn-gravar').textContent = estado.online ? 'Gravar no site' : 'Gravar e salvar dados.js';
    $('sec-copias').hidden = !estado.online;
    $('rodape').innerHTML = estado.online
      ? 'As gravações valem na hora para todos que abrem o painel. Antes de cada uma, o histórico anterior fica guardado por 7 dias em <b>Cópias de segurança</b>.'
      : 'Depois de salvar, coloque o <b>dados.js</b> na mesma pasta do <b>painel.html</b> (substituindo o anterior). O painel só lê esse arquivo.';
  }

  /* ---------- histórico ---------- */
  function renderHist() {
    var H = estado.hist, n = H.importacoes.length;
    $('hist-info').textContent = !estado.pronto ? 'Carregando o histórico…' :
      n ? n + (n === 1 ? ' importação gravada.' : ' importações gravadas.') :
      (estado.online ? 'Histórico vazio: ainda não há importações gravadas no site.' :
        estado.semArquivo ? 'Nenhum dados.js encontrado nesta pasta: o histórico começa vazio. Use "Carregar dados.js…" se já tiver um.' : 'Histórico vazio.');
    $('hist-lista').innerHTML = !n ? '' : ui.tabela(
      [{ t: 'Período' }, { t: 'Arquivo', cls: 'quebra' }, { t: 'Atendimentos', num: true }, { t: 'Conferência de duplicados' }, { t: 'Importado em' }, { t: '', cls: 'no-print acao' }],
      H.importacoes.map(function (im) {
        var conf = im.codigos ? 'ativa' : '<span class="muted" title="Gravada antes do validador. Importe este BI de novo para ativar.">sem códigos</span>';
        return ['<span class="nowrap">' + br(im.periodo.ini) + '</span> a <span class="nowrap">' + br(im.periodo.fim) + '</span>', esc(im.arquivo), nf(im.linhas), conf,
          ui.dataHora(im.importadoEm), '<button class="link" data-rm="' + im.id + '">Remover</button>'];
      }), 'style="margin-top:8px"');
    $('hist-sujo').hidden = estado.online || !estado.sujo;
    $('btn-baixar').disabled = !n;
  }

  /* o histórico mudou: o que estava na prévia precisa ser conferido de novo */
  function historicoMudou(dados) {
    if (dados) estado.hist = dados;
    renderHist();
    if ($('det-copias').open) carregarCopias();
    if (estado.pendente && estado.arquivo) lerBI(estado.arquivo);
  }

  /* erro de uma operação no site: conflito recarrega e refaz a conferência */
  function falhaOnline(onde, err) {
    if (err && err.conflito) {
      return fonte.iniciar({ para: 'importador' }).then(function (r) {
        historicoMudou(r.dados);
        msg(onde, 'Alguém atualizou o histórico enquanto você conferia. Recarreguei o histórico e refiz a conferência; confira e grave de novo.', 'msg-warn');
      }, function (e2) { msg(onde, 'Não consegui recarregar o histórico: ' + esc(e2.message), 'msg-bad'); });
    }
    msg(onde, 'Não foi possível gravar no site: ' + esc((err && err.message) || 'erro desconhecido') + ' Nada foi alterado.', 'msg-bad');
  }

  $('hist-lista').addEventListener('click', function (e) {
    var b = e.target.closest('[data-rm]'); if (!b) return;
    var im = importacao(b.getAttribute('data-rm')); if (!im) return;
    if (!estado.online) {
      if (!confirm('Remover a importação de ' + periodoTxt(im) + '? Depois será preciso salvar o dados.js.')) return;
      estado.sujo = true; historicoMudou(arm.removerImportacao(estado.hist, im.id));
      return;
    }
    if (!confirm('Remover do site a importação de ' + periodoTxt(im) + '? O histórico atual fica numa cópia de segurança por 7 dias.')) return;
    b.disabled = true; msg('hist-msg', 'Removendo…');
    fonte.remover(im.id).then(function (r) {
      historicoMudou(r.dados); msg('hist-msg', 'Importação removida. O painel já mostra o histórico atualizado.', 'msg-ok');
    }, function (err) { b.disabled = false; falhaOnline('hist-msg', err); });
  });

  $('f-hist').onchange = function (e) {
    var f = e.target.files[0]; e.target.value = ''; if (!f) return;
    fonte.abrirArquivo(f).then(function (d) {
      if (!estado.online) { estado.sujo = false; estado.semArquivo = false; historicoMudou(d); return; }
      if (!confirm('Isso substitui todo o histórico do site pelo conteúdo deste arquivo (o atual fica numa cópia de segurança por 7 dias). Continuar?')) return;
      msg('hist-msg', 'Enviando o histórico…');
      return fonte.substituir(d).then(function (r) {
        historicoMudou(r.dados); msg('hist-msg', 'Histórico do site substituído pelo arquivo ' + esc(f.name) + '.', 'msg-ok');
      }, function (err) { falhaOnline('hist-msg', err); });
    }, function (err) { alert('Não consegui ler esse dados.js: ' + err.message); });
  };

  $('btn-baixar').onclick = function () { fonte.baixarArquivo(estado.hist); };

  /* ---------- cópias de segurança (só online) ---------- */
  function carregarCopias() {
    $('copias-lista').innerHTML = '<span class="muted">Carregando…</span>';
    fonte.listarCopias().then(function (lista) {
      $('copias-lista').innerHTML = !lista.length ? '<span class="muted">Nenhuma cópia nos últimos 7 dias.</span>' : ui.tabela(
        [{ t: 'Guardada em' }, { t: 'Importações', num: true }, { t: 'Atendimentos', num: true }, { t: '', cls: 'acao' }],
        lista.map(function (c) {
          return [ui.dataHora(c.gravadoEm), nf(c.importacoes), nf(c.atendimentos), '<button class="link" data-restaurar="' + esc(c.nome) + '">Restaurar</button>'];
        }));
    }, function (err) { $('copias-lista').innerHTML = '<div class="msg-bad">Não consegui listar as cópias: ' + esc(err.message) + '</div>'; });
  }
  $('det-copias').addEventListener('toggle', function () { if (this.open) carregarCopias(); });
  $('copias-lista').addEventListener('click', function (e) {
    var b = e.target.closest('[data-restaurar]'); if (!b) return;
    var linha = b.closest('tr'), quando = linha ? linha.cells[0].textContent : '';
    if (!confirm('Voltar o histórico do site para a cópia de ' + quando + '? O histórico atual também fica guardado como cópia.')) return;
    b.disabled = true; msg('hist-msg', 'Restaurando…');
    fonte.restaurarCopia(b.getAttribute('data-restaurar')).then(function (r) {
      historicoMudou(r.dados); msg('hist-msg', 'Histórico restaurado para a cópia de ' + esc(quando) + '.', 'msg-ok');
    }, function (err) { b.disabled = false; falhaOnline('hist-msg', err); });
  });

  /* ---------- leitura do BI ---------- */
  function status(html, cls) { msg('status', html, cls); }

  function lerBI(file) {
    estado.arquivo = file; estado.pendente = null;
    $('sec-previa').hidden = true; $('resultado').innerHTML = '';
    if (!estado.pronto) { status('Aguarde o histórico terminar de carregar e escolha o arquivo de novo.', 'msg-warn'); return; }
    status('Lendo ' + esc(file.name) + '… isso pode levar alguns segundos.');
    UPA.planilha.lerArquivo(file).then(function (rows) {
      var res = UPA.parser.processarLinhas(rows, file.name, { historico: estado.hist });
      if (!res.lidas) throw new Error('o arquivo não tem atendimentos.');
      estado.pendente = res; status('');
      mostrarPrevia(res);
    }).catch(function (err) { status('Não foi possível processar o arquivo: ' + esc(err.message), 'msg-bad'); });
  }

  var inputBI = $('f-bi');
  inputBI.accept = UPA.planilha.EXTENSOES;
  inputBI.onchange = function (e) { if (e.target.files[0]) lerBI(e.target.files[0]); e.target.value = ''; };
  var drop = $('drop');
  ['dragenter', 'dragover'].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add('over'); }); });
  ['dragleave', 'drop'].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.remove('over'); }); });
  drop.addEventListener('drop', function (e) { if (e.dataTransfer.files[0]) lerBI(e.dataTransfer.files[0]); });

  /* ---------- conferência de duplicados ---------- */
  function htmlConferencia(res) {
    var c = res.contadores, h = '';
    if (!res.linhas) {
      return '<div class="msg-bad"><b>Nada a importar:</b> todos os ' + nf(res.lidas) + ' atendimentos deste arquivo já estão gravados no histórico' +
        (c.duplicados ? ' ou repetidos no próprio arquivo' : '') + '. Se quiser substituir a importação anterior, remova-a no histórico acima e importe de novo.</div>';
    }
    if (!c.jaImportados && !c.duplicados) {
      h += '<div class="msg-ok">Nenhum atendimento repetido: os ' + nf(res.linhas) + ' códigos de atendimento ainda não estavam gravados.</div>';
    } else {
      h += '<div class="msg-warn"><b>Atendimentos repetidos foram ignorados</b> (' + nf(res.linhas) + ' de ' + nf(res.lidas) + ' serão gravados):<ul style="margin:6px 0 0;padding-left:20px">';
      Object.keys(res.jaImportados).forEach(function (id) {
        var im = importacao(id);
        h += '<li>' + nf(res.jaImportados[id]) + ' já estavam na importação de ' + (im ? periodoTxt(im) + ' (' + esc(im.arquivo) + ')' : '#' + esc(id)) + '</li>';
      });
      if (c.duplicados) h += '<li>' + nf(c.duplicados) + ' linhas repetem um código que já aparece neste arquivo</li>';
      h += '</ul></div>';
    }
    var antigas = UPA.validador.semCodigos(estado.hist, res.periodo);
    if (antigas.length) h += '<div class="msg-warn">Não deu para conferir contra ' + (antigas.length === 1 ? 'a importação' : 'as importações') + ' de ' +
      antigas.map(periodoTxt).join('; ') + ': foram gravadas antes do validador e não têm os códigos. Para incluí-las na conferência, importe aqueles BIs de novo (o período igual substitui o anterior).</div>';
    return h;
  }

  /* ---------- prévia ---------- */
  function mostrarPrevia(res) {
    var m = arm.mesclar(estado.hist, res);
    var R = UPA.consulta.resumoPeriodo(m.dados, res.periodo.ini, res.periodo.fim);
    var c = res.contadores, fora = c.foraAntes + c.foraDepois;
    $('sec-previa').hidden = false;
    $('previa-info').textContent = 'Período do relatório: ' + br(res.periodo.ini) + ' a ' + br(res.periodo.fim) + ' · arquivo ' + res.arquivo + ' · ' + nf(res.lidas) + ' atendimentos no arquivo.';
    $('previa-conferencia').innerHTML = htmlConferencia(res);
    $('previa-kpis').innerHTML =
      ui.kpi('Atendimentos a gravar', nf(res.linhas), res.lidas !== res.linhas ? nf(res.lidas - res.linhas) + ' repetidos ignorados' : 'nenhum repetido') +
      ui.kpi('Dias com atendimento', nf(R.diasComDados), '') +
      ui.kpi('Média por dia', nf(R.mediaPorDia, 1), 'sem contar o grupo "sem data"') +
      ui.kpi('Senha → classificação', util.fmtHMS(util.mediaSeg(R.scGeral)), nf(R.scGeral.q) + ' registros');

    var t = '<tr><th>Prioridade</th><th class="num">Atendimentos</th></tr>';
    cfg.PRIOS.forEach(function (p) { if (R.prio[p]) t += '<tr><td>' + ui.corPrio(p) + p + '</td><td class="num">' + nf(R.prio[p]) + '</td></tr>'; });
    $('previa-prio').innerHTML = t;

    var tt = '<tr><th>Classificação → médico</th><th class="num">Tempo médio</th><th class="num">Negativos</th></tr>';
    cfg.PRIOS.forEach(function (p) {
      var x = R.cm[p]; if (!x) return;
      tt += '<tr><td>' + ui.corPrio(p) + p + (p === 'VERMELHO' ? ' (fixo)' : '') + '</td><td class="num">' + util.fmtHMS(util.mediaSeg(x)) + '</td><td class="num">' + nf(x.n) + '</td></tr>';
    });
    $('previa-tempos').innerHTML = tt;

    $('previa-notas').innerHTML = res.notas.map(ui.nota).join('');

    var aviso = '';
    if (res.suspeito) aviso += '<div class="msg-bad"><b>Confira antes de gravar:</b> ' + nf(fora) + ' de ' + nf(res.linhas) + ' atendimentos (' + ui.pct(fora, res.linhas) +
      ') ficaram fora do período ' + br(res.periodo.ini) + ' a ' + br(res.periodo.fim) + '. Isso costuma indicar datas lidas em formato errado ou um período no título do relatório que não corresponde às datas do arquivo.</div>';
    if (m.removidas.length) aviso += '<div class="msg-warn">Este período se sobrepõe a importações já gravadas e elas serão <b>substituídas</b>: ' +
      m.removidas.map(function (x) { return periodoTxt(x) + ' (' + esc(x.arquivo) + ')'; }).join('; ') + '.</div>';
    $('previa-aviso').innerHTML = aviso;
    $('btn-gravar').disabled = !res.linhas;
    $('sec-previa').scrollIntoView({ behavior: 'smooth' });
  }

  /* ---------- gravação ---------- */
  $('btn-cancelar').onclick = function () { estado.pendente = null; estado.arquivo = null; $('sec-previa').hidden = true; };

  $('btn-gravar').onclick = function () {
    var res = estado.pendente; if (!res || !res.linhas) return;
    if (res.suspeito && !confirm('Muitos atendimentos ficaram fora do período do relatório. Gravar mesmo assim?')) return;
    var botao = this; botao.disabled = true;
    if (estado.online) msg('resultado', 'Gravando no site…');
    fonte.gravarImportacao(res, estado.hist).then(function (r) {
      if (r.status === 'cancelado') { msg('resultado', 'Gravação cancelada. Nada foi alterado.', 'msg-warn'); botao.disabled = false; return; }
      estado.pendente = null; estado.arquivo = null; estado.sujo = false;
      historicoMudou(r.dados);
      msg('resultado', r.status === 'gravado' && estado.online
        ? 'Gravado. O painel já mostra os dados novos. <a href="/">Abrir o painel</a>'
        : (r.status === 'gravado' ? 'dados.js salvo.' : 'dados.js baixado para a pasta de downloads.') + ' Coloque-o na mesma pasta do painel.html, substituindo o anterior.', 'msg-ok');
    }, function (err) {
      botao.disabled = false;
      if (estado.online) falhaOnline('resultado', err);
      else msg('resultado', 'Não foi possível salvar: ' + esc(err.message), 'msg-bad');
    });
  };

  $('btn-salvar-hist').onclick = function () {
    fonte.baixarArquivo(estado.hist).then(function (r) { if (r !== 'cancelado') { estado.sujo = false; renderHist(); } });
  };

  /* ---------- início ---------- */
  renderHist();
  fonte.iniciar({ para: 'importador' }).then(function (r) {
    estado.online = r.modo === 'online'; estado.hist = r.dados; estado.pronto = true;
    renderModo(); renderHist();
  }, function (err) {
    estado.pronto = true; renderModo(); renderHist();
    $('modo').innerHTML = '<span class="msg-bad">Não consegui carregar o histórico do site: ' + esc(err.message) + ' Recarregue a página antes de importar.</span>';
    $('drop').hidden = true;
  });
})();
