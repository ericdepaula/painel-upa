/* UPA.parser - transforma as linhas do BI (matriz de células) em agregados por dia, sem dado pessoal.
 * Regras (definidas com a unidade):
 *  - Dia do atendimento = data do Início Médico; sem ela, data da senha; sem nenhuma, grupo "Sem data".
 *  - Fora do período do relatório: conta no último (ou primeiro) dia do período, para bater com o faturamento.
 *  - Tempos: senha -> início da classificação; fim da classificação -> início médico.
 *  - Tempos negativos entram como 0 e são contados à parte.
 *  - Prioridade VERMELHO: espera classificação -> médico fixada em 00:00:00.
 *  - Cód. Atendimento repetido (no arquivo ou já gravado em outra importação) entra uma vez só.
 * Depende de: UPA.config, UPA.util, UPA.validador, UPA.notas */
(function (root) {
  'use strict';
  var UPA = root.UPA = root.UPA || {};
  var U = function () { return UPA.util; };
  var C = function () { return UPA.config; };

  /* ---------- normalização de categorias ---------- */
  function prioridade(v) {
    var p = U().semAcento(U().txt(v)).toUpperCase();
    return (p === 'AZUL' || p === 'VERDE' || p === 'AMARELO' || p === 'VERMELHO') ? p : 'N/A';
  }
  function cidade(v) {
    var c = U().semAcento(U().txt(v)).toUpperCase().replace(/\s+/g, ' ');
    return C().CIDADES.indexOf(c) >= 0 ? c : 'OUTROS';
  }
  function sexo(v) {
    var c = U().txt(v).charAt(0).toUpperCase();
    return c === 'F' || c === 'M' ? c : 'NI';
  }
  function idade(v) {
    var s = U().txt(v);
    if (s === '') return 'NI';
    var m = /^(\d+(?:[.,]\d+)?)/.exec(s);                    // aceita "35", "35,5", "35 anos"
    if (!m) return 'NI';
    var n = Number(m[1].replace(',', '.'));
    if (!isFinite(n) || n < 0 || n > 130) return 'NI';
    return String(Math.floor(n));
  }

  /* ---------- estrutura do arquivo ---------- */
  function localizarCabecalho(rows) {
    var alvo = U().chave(C().COLUNAS.cod), lim = Math.min(rows.length, C().LINHAS_BUSCA_CABECALHO);
    for (var i = 0; i < lim; i++) {
      var r = rows[i] || [];
      for (var j = 0; j < r.length; j++) if (U().chave(r[j]) === alvo) return i;
    }
    return -1;
  }

  function mapearColunas(linhaCab) {
    var cab = {}, pos = {}, faltando = [];
    linhaCab.forEach(function (c, j) { var k = U().chave(c); if (k && cab[k] === undefined) cab[k] = j; });
    Object.keys(C().COLUNAS).forEach(function (k) {
      var j = cab[U().chave(C().COLUNAS[k])];
      if (j === undefined) faltando.push(C().COLUNAS[k]); else pos[k] = j;
    });
    if (faltando.length) throw new Error('Colunas não encontradas no arquivo: ' + faltando.join(', '));
    return pos;
  }

  /* período escrito no título do relatório ("Data Inicial: dd/mm/aaaa ... Data Final: dd/mm/aaaa") */
  function lerPeriodo(rows, h) {
    var texto = '';
    for (var i = 0; i < h; i++) (rows[i] || []).forEach(function (c) {
      if (c === null || c === undefined || c === '') return;
      if (typeof c === 'number' && c > 20000 && c < 80000) c = U().isoParaBr(U().diaDe(U().lerDataHora(c)));   // data em célula numérica
      texto += ' ' + c;
    });
    texto = U().semAcento(texto);
    function achar(rotulo) {
      var m = new RegExp(rotulo + '\\s*:?\\s*(\\d{1,2})\\/(\\d{1,2})\\/(\\d{4})', 'i').exec(texto);
      if (!m) return null;
      var s = U().lerDataHora(m[1] + '/' + m[2] + '/' + m[3]);
      return s === s && s !== null ? U().diaDe(s) : null;
    }
    return { ini: achar('Data\\s+Inicial'), fim: achar('Data\\s+Final') };
  }

  /* ---------- agregados ---------- */
  function novoAgregado() { return { n: 0, prio: {}, cidade: {}, sexo: {}, idade: {}, esp: {}, cid: {}, viol: {}, sc: {}, cm: {} }; }
  /* grupo do gráfico de violência: criança (0 a 12, qualquer sexo); a partir de 13, mulher ou homem */
  function grupoViolencia(sx, id) {
    if (id === 'NI') return 'semIdade';
    if (+id <= C().IDADE_CRIANCA_MAX) return 'crianca';
    return sx === 'F' ? 'mulher' : sx === 'M' ? 'homem' : 'semSexo';
  }
  function inc(o, k) { o[k] = (o[k] || 0) + 1; }
  function incTempo(o, prio, seg, neg) {
    var t = o[prio] || (o[prio] = { s: 0, q: 0, n: 0 });
    t.s += seg; t.q += 1; if (neg) t.n += 1;
  }
  function data(v, c) {
    var s = U().lerDataHora(v);
    if (s !== null && s !== s) { c.invalidos++; return null; }
    return s;
  }

  function ehLinhaDeDados(r, pos) {
    if (!r) return false;
    var cod = U().txt(r[pos.cod]);
    return cod !== '' && U().chave(cod) !== U().chave(C().COLUNAS.cod);     // não vazia nem cabeçalho repetido
  }

  /* período deduzido das próprias datas (quando o título não informa) */
  function periodoDasLinhas(rows, h, pos) {
    var ini = null, fim = null;
    for (var i = h + 1; i < rows.length; i++) {
      var r = rows[i]; if (!ehLinhaDeDados(r, pos)) continue;
      var s = U().lerDataHora(r[pos.iniMed]);
      if (s === null || s !== s) s = U().lerDataHora(r[pos.senha]);
      if (s === null || s !== s) continue;
      var d = U().diaDe(s);
      if (!ini || d < ini) ini = d;
      if (!fim || d > fim) fim = d;
    }
    return ini ? { ini: ini, fim: fim } : null;
  }

  /* rows: matriz (array de arrays) como lida da planilha.
   * opcoes.historico: dados já gravados; com ele, atendimentos cujo código já está
   * gravado em outra importação são ignorados (ver UPA.validador). */
  function processarLinhas(rows, nomeArquivo, opcoes) {
    opcoes = opcoes || {};
    var h = localizarCabecalho(rows);
    if (h < 0) throw new Error('Não encontrei a linha de cabeçalho (coluna "' + C().COLUNAS.cod + '"). Este arquivo é o BI exportado do sistema?');
    var pos = mapearColunas(rows[h]);
    var per = lerPeriodo(rows, h), perIni = per.ini, perFim = per.fim;
    if (perIni && perFim && perIni > perFim) { var t = perIni; perIni = perFim; perFim = t; }
    var periodoDoCabecalho = !!(perIni && perFim);

    // conferência de duplicados contra o histórico (exceto importações que este arquivo vai substituir)
    var V = UPA.validador;
    var indice = opcoes.historico ? V.indice(opcoes.historico, periodoDoCabecalho ? { ini: perIni, fim: perFim } : periodoDasLinhas(rows, h, pos)) : null;

    var dias = {}, sem = novoAgregado(), cidDesc = {}, vistos = {}, codigos = [], jaPorImp = {};
    var c = {
      lidas: 0, linhas: 0, duplicados: 0, jaImportados: 0,
      diaMedico: 0, semSenhaComMedico: 0, diaSenha: 0, semData: 0,
      diaDiferente: 0, invalidos: 0, prioVazia: 0, semSenhaSemPrio: 0, foraDepois: 0, foraAntes: 0,
      cmNegNaoVerm: 0, cmNegVerm: 0, cmVermFixos: 0, scNeg: 0
    };

    for (var i = h + 1; i < rows.length; i++) {
      var r = rows[i];
      if (!ehLinhaDeDados(r, pos)) continue;
      c.lidas++;
      var hc = V.hash(r[pos.cod]);
      if (vistos[hc]) { c.duplicados++; continue; }                 // repetido no próprio arquivo: conta uma vez
      vistos[hc] = 1;
      var impAnterior = indice && indice.get(hc);
      if (impAnterior) { c.jaImportados++; jaPorImp[impAnterior] = (jaPorImp[impAnterior] || 0) + 1; continue; }
      c.linhas++;
      codigos.push(hc);

      var senha = data(r[pos.senha], c), ic = data(r[pos.iniClass], c),
          fc = data(r[pos.fimClass], c), med = data(r[pos.iniMed], c);
      var prio = prioridade(r[pos.prio]);

      var dia = null;
      if (med !== null) {
        dia = U().diaDe(med); c.diaMedico++;
        if (senha === null) { c.semSenhaComMedico++; if (prio === 'N/A') c.semSenhaSemPrio++; }
      } else if (senha !== null) { dia = U().diaDe(senha); c.diaSenha++; }
      else c.semData++;
      if (med !== null && senha !== null && U().diaDe(med) !== U().diaDe(senha)) c.diaDiferente++;

      if (dia !== null && perIni && perFim) {
        if (dia > perFim) { dia = perFim; c.foraDepois++; }
        else if (dia < perIni) { dia = perIni; c.foraAntes++; }
      }

      var ag = dia === null ? sem : (dias[dia] || (dias[dia] = novoAgregado()));
      if (prio === 'N/A') c.prioVazia++;
      ag.n++;
      inc(ag.prio, prio);
      inc(ag.cidade, cidade(r[pos.cidade]));
      var sx = sexo(r[pos.sexo]), id = idade(r[pos.idade]);
      inc(ag.sexo, sx);
      inc(ag.idade, id);
      inc(ag.esp, U().txt(r[pos.esp]) || 'NÃO INFORMADA');
      var cid = U().txt(r[pos.cid]).toUpperCase() || 'NI';
      inc(ag.cid, cid);
      if (U().cidNaLista(cid, C().CIDS_VIOLENCIA)) inc(ag.viol, grupoViolencia(sx, id));
      var dc = U().txt(r[pos.descCid]);
      if (dc && !cidDesc[cid]) cidDesc[cid] = dc;

      // senha -> início da classificação
      if (senha !== null && ic !== null) {
        var d1 = ic - senha, neg1 = d1 < 0;
        if (neg1) c.scNeg++;
        incTempo(ag.sc, prio, neg1 ? 0 : d1, neg1);
      }
      // fim da classificação -> início médico
      if (fc !== null && med !== null) {
        var d2 = med - fc, neg2 = d2 < 0;
        if (prio === 'VERMELHO') {
          c.cmVermFixos++; if (neg2) c.cmNegVerm++;
          incTempo(ag.cm, prio, 0, neg2);
        } else {
          if (neg2) c.cmNegNaoVerm++;
          incTempo(ag.cm, prio, neg2 ? 0 : d2, neg2);
        }
      }
    }

    if (!periodoDoCabecalho) {
      var p = periodoDasLinhas(rows, h, pos);
      if (!perIni && p) perIni = p.ini;
      if (!perFim && p) perFim = p.fim;
    }
    var periodo = { ini: perIni, fim: perFim };

    var fora = c.foraAntes + c.foraDepois;
    return {
      arquivo: nomeArquivo || '', periodo: periodo, periodoDoCabecalho: periodoDoCabecalho,
      lidas: c.lidas,                 // linhas de atendimento no arquivo
      linhas: c.linhas,               // atendimentos que serão gravados (sem repetidos nem já importados)
      dias: dias, semData: sem, cidDesc: cidDesc, contadores: c,
      codigos: codigos.sort(),        // impressões digitais dos códigos gravados
      jaImportados: jaPorImp,         // { idImportação: quantidade }
      conferido: !!indice,
      suspeito: fora >= C().LIMITE_FORA_PERIODO_MIN && fora / Math.max(c.linhas, 1) > C().LIMITE_FORA_PERIODO,
      notas: UPA.notas.gerar(c, periodo, periodoDoCabecalho)
    };
  }

  UPA.parser = {
    processarLinhas: processarLinhas,
    normalizar: { prioridade: prioridade, cidade: cidade, sexo: sexo, idade: idade },
    _interno: { localizarCabecalho: localizarCabecalho, mapearColunas: mapearColunas, lerPeriodo: lerPeriodo, periodoDasLinhas: periodoDasLinhas }
  };
})(typeof window !== 'undefined' ? window : globalThis);
