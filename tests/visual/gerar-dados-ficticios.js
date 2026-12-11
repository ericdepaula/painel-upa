/* Gera tests/visual/dados-ficticios.json: um histórico de 6 meses totalmente inventado
 * (gerador pseudoaleatório com semente fixa: sempre o mesmo arquivo), usado nas capturas de tela
 * do README e na conferência visual. Nenhum dado real.
 * Uso: node tests/visual/gerar-dados-ficticios.js */
import fs from 'node:fs';
import { processarLinhas } from '../../src/dominio/parser.js';
import { dadosVazios, mesclar } from '../../src/dominio/historico.js';

let semente = 20261211;
function aleatorio() { semente = (semente * 1103515245 + 12345) % 2147483648; return semente / 2147483648; }
function escolher(lista) { return lista[Math.floor(aleatorio() * lista.length)]; }
function pesado(pares) { let r = aleatorio() * pares.reduce((s, p) => s + p[1], 0); for (const [v, p] of pares) { if ((r -= p) <= 0) return v; } return pares[0][0]; }
const pad = (n) => String(n).padStart(2, '0');

const CAB = ['Cód. Atendimento', 'Prioridade', 'Especialidade', 'CID', 'Desc. CID', 'Idade', 'Sexo', 'Cidade',
  'Data/Hora Senha', 'Início Classificação', 'Fim Classificação', 'Início Médico'];
const CIDS = [['R51', 'CEFALEIA', 30], ['J06', 'INFECCAO AGUDA DAS VIAS AEREAS SUPERIORES', 26], ['A09', 'DIARREIA E GASTROENTERITE', 18],
  ['M54', 'DORSALGIA', 16], ['R10', 'DOR ABDOMINAL E PELVICA', 14], ['I10', 'HIPERTENSAO ESSENCIAL', 10], ['N39', 'INFECCAO DO TRATO URINARIO', 9],
  ['F41', 'TRANSTORNOS ANSIOSOS', 6], ['F32', 'EPISODIOS DEPRESSIVOS', 3], ['F43', 'REACAO A ESTRESSE GRAVE', 2], ['F20', 'ESQUIZOFRENIA', 1],
  ['T741', 'ABUSO FISICO', 0.6], ['Y07.1', 'MAUS TRATOS POR PAI OU MAE', 0.3], ['X85', 'AGRESSAO POR DROGAS', 0.2], ['Z044', 'EXAME APOS ESTUPRO', 0.3]];
const ESP = [['CLINICA GERAL', 62], ['PEDIATRIA', 24], ['ORTOPEDIA', 8], ['PSIQUIATRIA', 4], ['ODONTOLOGIA', 2]];
const PRIO = [['VERDE', 55], ['AZUL', 22], ['AMARELO', 18], ['VERMELHO', 3], ['', 2]];
const CIDADES = [['SANTOS', 70], ['SAO VICENTE', 14], ['PRAIA GRANDE', 5], ['CUBATAO', 4], ['GUARUJA', 4], ['São Paulo', 1.1],
  ['MONGAGUA', 0.5], ['ITANHAEM', 0.4], ['CAMPINAS', 0.3], ['BERTIOGA', 0.3], ['PERUIBE', 0.2], ['', 0.2]];

function hora(seg) { const h = Math.floor(seg / 3600) % 24, m = Math.floor(seg / 60) % 60, s = Math.floor(seg) % 60; return pad(h) + ':' + pad(m) + ':' + pad(s); }

let historico = dadosVazios(), cod = 100000;
const meses = [[2026, 7], [2026, 8], [2026, 9], [2026, 10], [2026, 11], [2026, 12]];
meses.forEach(([ano, mes], i) => {
  const dias = new Date(ano, mes, 0).getDate();
  const rows = [['Título: Atendimentos Consolidados Por Período\r\nData Inicial: 01/' + pad(mes) + '/' + ano + '\r\nData Final: ' + dias + '/' + pad(mes) + '/' + ano], CAB];
  for (let d = 1; d <= dias; d++) {
    const qtd = Math.round(150 + 25 * Math.sin(d / 3) + 30 * aleatorio() + i * 6);
    const data = pad(d) + '/' + pad(mes) + '/' + ano;
    for (let k = 0; k < qtd; k++) {
      const cid = pesado(CIDS.map((c) => [c, c[2]]));
      const crianca = aleatorio() < 0.22;
      const idade = crianca ? Math.floor(aleatorio() * 13) : 13 + Math.floor(aleatorio() * 75);
      const senha = 7 * 3600 + aleatorio() * 15 * 3600, ic = senha + 60 + aleatorio() * 900, fc = ic + 120 + aleatorio() * 300, med = fc + 300 + aleatorio() * 3600;
      rows.push(['F' + (cod++), pesado(PRIO), crianca ? 'PEDIATRIA' : pesado(ESP), cid[0], cid[1], String(idade), escolher(['F', 'M', 'F', 'M', 'F']),
        pesado(CIDADES), data + ' ' + hora(senha), data + ' ' + hora(ic), data + ' ' + hora(fc), data + ' ' + hora(med)]);
    }
  }
  const res = processarLinhas(rows, 'bi-ficticio-' + ano + '-' + pad(mes) + '.xlsx');
  historico = mesclar(historico, res, new Date(Date.UTC(ano, mes, 2, 12)).toISOString()).dados;
});

const destino = new URL('./dados-ficticios.json', import.meta.url);
fs.writeFileSync(destino, JSON.stringify(historico));
console.log('Gravado ' + destino.pathname + ': ' + historico.importacoes.length + ' importações, ' + historico.dias.length + ' dias.');
