/* A Vercel roda em Linux: lá "Parser.js" e "parser.js" são arquivos diferentes, e um import sem ".js"
 * não resolve. No Windows os dois erros passam despercebidos; este teste pega antes do deploy. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const PASTAS = ['src', 'api', 'tests'];

function arquivosJs(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? arquivosJs(p) : e.name.endsWith('.js') ? [p] : [];
  });
}

/* confere cada pedaço do caminho contra os nomes reais da pasta (grafia exata) */
function existeComGrafiaExata(abs) {
  const rel = path.relative(RAIZ, abs);
  if (rel.startsWith('..')) return fs.existsSync(abs);
  let atual = RAIZ;
  for (const parte of rel.split(path.sep)) {
    if (!fs.existsSync(atual) || !fs.readdirSync(atual).includes(parte)) return false;
    atual = path.join(atual, parte);
  }
  return true;
}

const RE_IMPORT = /(?:import|export)\s[^'"]*?from\s*['"](\.[^'"]+)['"]|import\s*\(\s*['"](\.[^'"]+)['"]\s*\)|import\s*['"](\.[^'"]+)['"]/g;

test('todo import relativo termina em .js e existe com a mesma grafia', () => {
  const problemas = [];
  for (const pasta of PASTAS) {
    for (const arq of arquivosJs(path.join(RAIZ, pasta))) {
      const texto = fs.readFileSync(arq, 'utf8');
      for (const m of texto.matchAll(RE_IMPORT)) {
        const esp = m[1] || m[2] || m[3];
        const alvo = path.resolve(path.dirname(arq), esp);
        if (!esp.endsWith('.js')) problemas.push(path.relative(RAIZ, arq) + ': "' + esp + '" sem .js');
        else if (!existeComGrafiaExata(alvo)) problemas.push(path.relative(RAIZ, arq) + ': "' + esp + '" não existe com essa grafia');
      }
    }
  }
  assert.deepEqual(problemas, []);
});
