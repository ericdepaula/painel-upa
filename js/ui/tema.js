/* UPA.tema - tema claro/escuro.
 * Carregado no <head> (antes do CSS ser aplicado à página) para não "piscar" no tema errado.
 * Sem escolha salva, segue o tema do sistema; o botão #btn-tema grava a escolha neste navegador.
 * A cada troca dispara o evento 'upa:tema' na window (o painel redesenha os gráficos). */
(function (root) {
  'use strict';
  var UPA = root.UPA = root.UPA || {};
  var CHAVE = 'upa-tema', html = document.documentElement;
  var mq = root.matchMedia ? root.matchMedia('(prefers-color-scheme: dark)') : null;
  var imprimindo = false;

  function salvo() { try { return root.localStorage.getItem(CHAVE); } catch (e) { return null; } }
  function guardar(t) { try { root.localStorage.setItem(CHAVE, t); } catch (e) { /* sem armazenamento: vale só nesta visita */ } }
  function atual() { var s = salvo(); return s === 'claro' || s === 'escuro' ? s : (mq && mq.matches ? 'escuro' : 'claro'); }

  function botao(t) {
    var b = document.getElementById('btn-tema'); if (!b) return;
    var escuro = t === 'escuro';
    b.innerHTML = '<span aria-hidden="true">' + (escuro ? '☀' : '☾') + '</span><span class="rotulo">' + (escuro ? 'Tema claro' : 'Tema escuro') + '</span>';
    b.title = escuro ? 'Mudar para o tema claro' : 'Mudar para o tema escuro';
    b.setAttribute('aria-label', b.title);
  }

  function aplicar(t) {
    t = t || atual();
    if (html.getAttribute('data-tema') === t) { botao(t); return; }
    html.setAttribute('data-tema', t);
    botao(t);
    root.dispatchEvent(new root.CustomEvent('upa:tema', { detail: t }));
  }

  function alternar() { var t = atual() === 'escuro' ? 'claro' : 'escuro'; guardar(t); aplicar(t); }

  aplicar();
  if (mq) {
    var seguirSistema = function () { if (!salvo() && !imprimindo) aplicar(); };
    if (mq.addEventListener) mq.addEventListener('change', seguirSistema); else mq.addListener(seguirSistema);
  }
  // impressão sempre no claro (texto escuro no papel branco)
  root.addEventListener('beforeprint', function () { imprimindo = true; aplicar('claro'); });
  root.addEventListener('afterprint', function () { imprimindo = false; aplicar(); });

  document.addEventListener('DOMContentLoaded', function () {
    var b = document.getElementById('btn-tema'); if (!b) return;
    botao(atual());
    b.addEventListener('click', alternar);
  });

  UPA.tema = { atual: atual, alternar: alternar };
})(window);
