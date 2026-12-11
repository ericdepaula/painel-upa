/* UPA.notas - textos que explicam, para cada importação, como os números foram calculados.
 * Ficam separados do parser para poder mudar a redação sem mexer no cálculo. */
(function (root) {
  'use strict';
  var UPA = root.UPA = root.UPA || {};

  function gerar(c, periodo, periodoDoCabecalho) {
    var br = UPA.util.isoParaBr;
    var notas = [];
    function nota(cod, tipo, qtd, texto) { notas.push({ cod: cod, tipo: tipo, qtd: qtd, texto: texto }); }
    var fora = c.foraDepois + c.foraAntes;

    nota('regra_dia', 'regra', c.diaMedico,
      'O dia de cada atendimento é a data do Início Médico (00:00:00 a 23:59:59). ' + c.diaMedico + ' atendimentos usaram essa data.');
    if (!periodoDoCabecalho) nota('sem_periodo', 'atencao', c.linhas,
      'O título do relatório não informa "Data Inicial" e "Data Final"; o período foi deduzido das datas dos atendimentos (' + br(periodo.ini) + ' a ' + br(periodo.fim) + ').');
    if (c.semSenhaComMedico) nota('sem_senha', 'info', c.semSenhaComMedico,
      c.semSenhaComMedico + ' atendimentos não têm data/hora da senha; o dia foi definido pelo Início Médico. ' + c.semSenhaSemPrio + ' deles também não têm prioridade e entram como "N/A".');
    if (c.diaSenha) nota('dia_senha', 'info', c.diaSenha,
      c.diaSenha + ' atendimentos não têm Início Médico; o dia foi definido pela data da senha.');
    if (c.semData) nota('sem_data', 'atencao', c.semData,
      c.semData + ' atendimentos não têm data da senha nem Início Médico. Ficam no grupo "Sem data": entram nos totais, mas não em nenhum dia nem na média por dia.');
    if (fora) nota('fora_periodo', 'atencao', fora,
      fora + ' atendimentos têm Início Médico fora do período do relatório (' + br(periodo.ini) + ' a ' + br(periodo.fim) + '), por exemplo senha no fim do último dia atendida depois da meia-noite. Para bater com o faturamento, foram contados ' +
      (c.foraDepois && c.foraAntes ? 'no último e no primeiro dia do período' : c.foraDepois ? 'no último dia do período (' + br(periodo.fim) + ')' : 'no primeiro dia do período (' + br(periodo.ini) + ')') + '.');
    if (c.diaDiferente) nota('dia_diferente', 'info', c.diaDiferente,
      c.diaDiferente + ' atendimentos cruzaram a meia-noite entre a senha e o início médico; contam no dia do início médico.');
    if (c.cmVermFixos) nota('vermelho_fixo', 'regra', c.cmVermFixos,
      'Prioridade vermelha vai direto para a sala vermelha: a espera classificação → médico foi fixada em 00:00:00 para os ' + c.cmVermFixos + ' atendimentos vermelhos (' + c.cmNegVerm + ' deles apareciam com horário negativo no sistema).');
    if (c.cmNegNaoVerm) nota('negativos_cm', 'atencao', c.cmNegNaoVerm,
      c.cmNegNaoVerm + ' atendimentos (exceto vermelhos) têm Início Médico antes do Fim da Classificação. Foram contados com espera 0 e aparecem na coluna "Negativos".');
    if (c.scNeg) nota('negativos_sc', 'atencao', c.scNeg,
      c.scNeg + ' atendimentos têm Início da Classificação antes da senha. Foram contados com espera 0.');
    if (c.prioVazia) nota('prio_vazia', 'info', c.prioVazia,
      c.prioVazia + ' atendimentos sem prioridade válida foram agrupados como "N/A".');
    if (c.invalidos) nota('datas_invalidas', 'atencao', c.invalidos,
      c.invalidos + ' valores de data/hora não foram reconhecidos e foram ignorados.');
    if (c.duplicados) nota('duplicados', 'atencao', c.duplicados,
      c.duplicados + ' linhas repetem um código de atendimento que já aparece neste arquivo; cada atendimento foi contado uma vez só.');
    if (c.jaImportados) nota('ja_importados', 'atencao', c.jaImportados,
      c.jaImportados + ' atendimentos já estavam gravados em outra importação (mesmo código de atendimento) e foram ignorados para não contar em dobro.');
    return notas;
  }

  UPA.notas = { gerar: gerar };
})(typeof window !== 'undefined' ? window : globalThis);
