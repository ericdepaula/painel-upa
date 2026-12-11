#!/usr/bin/env node
/* Envia um dados.js para o histórico do site (usado uma vez, na migração).
 * Uso: node scripts/semear.js https://seu-site.vercel.app dados.js
 * O histórico que estiver no site é substituído (e fica numa cópia de segurança por 7 dias). */
'use strict';
const fs = require('fs');
const UPA = require('../api/_lib/nucleo.js');

async function principal() {
  const [site, arquivo] = process.argv.slice(2);
  if (!site || !arquivo) { console.error('Uso: node scripts/semear.js <url do site> <dados.js>'); process.exit(2); }
  const base = site.replace(/\/+$/, '');
  const dados = UPA.armazenamento.interpretar(fs.readFileSync(arquivo, 'utf8'));
  console.log(`Lido ${arquivo}: ${dados.importacoes.length} importações, ${dados.dias.length} dias.`);

  const info = await (await fetch(base + '/api/historico?para=importador', { cache: 'no-store' })).json();
  const r = await fetch(base + '/api/historico', {
    method: 'PUT', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ base: info.revisao, dados })
  });
  const corpo = await r.json().catch(() => null);
  if (!r.ok) { console.error(`Falhou (${r.status}): ${corpo && corpo.erro}`); process.exit(1); }
  console.log('Gravado. Revisão:', corpo.revisao);
}

principal().catch((e) => { console.error(e.message); process.exit(1); });
