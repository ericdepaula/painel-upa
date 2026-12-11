/* parâmetros e listas fixas usados por todos os módulos.
 * Para adaptar a outra unidade ou a um novo layout do BI, normalmente basta mexer aqui. */
export const config = {
  VERSAO_DADOS: 2,          // 2: importações guardam a impressão digital dos códigos (validador)

  PRIOS: ['AZUL', 'VERDE', 'AMARELO', 'VERMELHO', 'N/A'],
  PRIO_COR: { AZUL: '#0070c0', VERDE: '#00b050', AMARELO: '#ffc000', VERMELHO: '#ff0000', 'N/A': '#a6a6a6' },

  CIDADES: ['SANTOS', 'SAO VICENTE', 'PRAIA GRANDE', 'CUBATAO', 'GUARUJA', 'OUTROS'],
  SEXO_NOME: { F: 'Feminino', M: 'Masculino', NI: 'Não informado' },

  /* Cabeçalhos esperados no BI ("Atendimentos Consolidados por Período").
   * A comparação ignora acentos, maiúsculas e espaços extras. */
  COLUNAS: {
    cod: 'Cód. Atendimento', prio: 'Prioridade', esp: 'Especialidade', cid: 'CID', descCid: 'Desc. CID',
    idade: 'Idade', sexo: 'Sexo', cidade: 'Cidade', senha: 'Data/Hora Senha',
    iniClass: 'Início Classificação', fimClass: 'Fim Classificação', iniMed: 'Início Médico'
  },

  /* Quantas linhas do topo procurar pelo cabeçalho */
  LINHAS_BUSCA_CABECALHO: 30,

  /* Acima desta fração de atendimentos fora do período, o importador pede confirmação:
   * normalmente indica datas lidas no formato errado ou período do relatório incorreto. */
  LIMITE_FORA_PERIODO: 0.05,
  LIMITE_FORA_PERIODO_MIN: 30,     // e pelo menos esta quantidade (evita alarme em arquivos pequenos)

  FAIXAS_IDADE: {
    geral: [['Criança (0 a 12)', 0, 12], ['Adolescente (13 a 17)', 13, 17], ['Adulto (18 a 59)', 18, 59], ['Idoso (60+)', 60, 200]],
    cid: [['0 a 12 anos', 0, 12], ['13 a 59 anos', 13, 59], ['60 anos ou mais', 60, 200]]
  },

  /* Vigilância: o CID do atendimento entra se COMEÇA com um destes códigos (pontos são ignorados).
   * Violência (abuso sexual, abandono e agressão):
   *   Y00–Y09 agressões (inclui Y07 maus-tratos) · R45.6 violência física · T74.x maus-tratos, abandono e abuso sexual
   *   Z61.4 e Z61.6 abuso de criança · e, por semelhança: X85–X99 demais agressões, Z04.4 e Z04.5 exame após
   *   estupro/alegada agressão. */
  CIDS_VIOLENCIA: ['Y0', 'R456', 'T74', 'Z614', 'Z616',
    'X85', 'X86', 'X87', 'X88', 'X89', 'X90', 'X91', 'X92', 'X93', 'X94', 'X95', 'X96', 'X97', 'X98', 'X99',
    'Z044', 'Z045'],
  /* Suba este número sempre que mudar CIDS_VIOLENCIA: a contagem é feita na importação, e os meses
   * importados com uma versão anterior aparecem no painel como "importe de novo". */
  VERSAO_VIOLENCIA: 2,
  CIDS_PSIQUIATRIA: ['F41', 'F20', 'F43', 'F32', 'X6'],
  IDADE_CRIANCA_MAX: 12,    // violência: até 12 anos = criança; a partir de 13 = mulher/homem pelo sexo
};
