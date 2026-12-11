/* BI sintético para os testes (nenhum dado de paciente) e carga do SheetJS no Node. */
import fs from 'node:fs';
import vm from 'node:vm';

/* O SheetJS é UMD (script clássico): rodá-lo como script define o global XLSX,
 * do mesmo jeito que o <script> faz no navegador. */
export function carregarXlsx() {
  if (!globalThis.XLSX) vm.runInThisContext(fs.readFileSync(new URL('../../assets/vendor/xlsx.full.min.js', import.meta.url), 'utf8'));
  return globalThis.XLSX;
}

export const CAB = ['Cód. Atendimento', 'Prioridade', 'Especialidade', 'CID', 'Desc. CID', 'Idade', 'Sexo', 'Cidade',
  'Data/Hora Senha', 'Início Classificação', 'Fim Classificação', 'Início Médico'];
export const TITULO = 'Título: Atendimentos Consolidados Por Período\r\r\nData Inicial: 01/11/2025\r\r\nData Final: 30/11/2025';

export function linha(cod, prio, senha, ic, fc, med, extra = {}) {
  return [cod, prio, extra.esp || 'CLINICA GERAL', extra.cid || 'R51', 'CEFALEIA', extra.idade !== undefined ? extra.idade : '30',
    extra.sexo || 'F', extra.cidade || 'SANTOS', senha, ic, fc, med];
}

export const LINHAS = [
  linha('A1', 'AZUL',     '03/11/2025 10:00:00', '03/11/2025 10:05:00', '03/11/2025 10:10:00', '03/11/2025 10:40:00'),
  linha('A2', 'VERDE',    '13/11/2025 23:50:00', '13/11/2025 23:55:00', '14/11/2025 00:00:00', '14/11/2025 00:20:00', { cidade: 'São Vicente' }),
  linha('A3', 'VERMELHO', '14/11/2025 08:00:00', '14/11/2025 08:01:00', '14/11/2025 08:05:00', '14/11/2025 08:02:00'),
  linha('A4', '',         null,                  null,                  null,                  '30/11/2025 23:00:00'),
  linha('A5', 'AMARELO',  '30/11/2025 23:50:00', '30/11/2025 23:52:00', '30/11/2025 23:58:00', '01/12/2025 00:10:00', { idade: '67 anos' }),
  linha('A6', 'VERDE',    null,                  null,                  null,                  null, { cidade: 'Campinas' }),
  linha('A7', 'AZUL',     '05/11/2025 09:00:00', '05/11/2025 08:59:00', '05/11/2025 09:10:00', '05/11/2025 09:05:00')
];

export function matriz() { return [[TITULO], CAB, ...LINHAS.map((l) => l.slice())]; }

export function comTitulo(ini, fim, linhas) {
  return [['Título: X\r\nData Inicial: ' + ini + '\r\nData Final: ' + fim], CAB, ...linhas.map((l) => l.slice())];
}

export function csv(rows) {
  return '﻿' + rows.map((r) => r.map((c) => (c === null ? '' : '"' + String(c).replace(/"/g, '""') + '"')).join(',')).join('\r\n');
}
