# Módulos ES e README: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Trocar os scripts globais (`UPA.*`) e o CommonJS da API por módulos ES em `src/{dominio,dados,interface,paginas}`, remover o modo local com `dados.js`, manter o backup manual em `.json` e publicar um README.md apresentável, sem mudar nada que o usuário vê.

**Architecture:** `src/dominio` é regra pura e é importado tanto pelas páginas quanto pelas funções em `api/`. `src/dados` fala com a API, a planilha e os arquivos de backup; `src/interface` desenha; `src/paginas` monta tudo. Cada HTML carrega um único `<script type="module">`. Sem build.

**Tech Stack:** JavaScript ESM nativo (navegador + Node 24), `node:test`, Chart.js e SheetJS em UMD (`assets/vendor`), Vercel Functions, Vercel Blob.

**Spec:** `docs/superpowers/specs/2026-12-11-modulos-es-design.md`

## Global Constraints

- Node `24.x` (já em `package.json`); `package.json` com `"type": "module"`.
- Nenhuma mudança visível: mesmas telas, números, textos e cores no painel e no importador.
- Contratos HTTP de `/api/historico`, `/api/importacoes` e `/api/copias` e o formato do histórico no Blob ficam iguais.
- Especificadores de import sempre relativos, com extensão `.js` e com maiúsculas/minúsculas exatas (a Vercel roda em Linux).
- Nenhum dado real no repositório, nos testes ou nas imagens do README.
- Textos para o usuário em português, no tom já usado no código.
- Arquivo do BI e dados de paciente nunca saem do navegador; só agregados e impressões digitais vão ao servidor.

## Review Focus

1. **Tema piscando ou botão de tema quebrado.** O tema salvo precisa ser aplicado antes de a página desenhar (script comum no `<head>`), e o botão precisa funcionar nas duas páginas.
2. **Funções da API sem os arquivos de `src/dominio` no pacote da Vercel.** Só aparece no deploy: conferir `GET /api/historico` num deploy de preview antes da produção (Task 4).
3. **Backups antigos em formato `dados.js`.** O usuário pode ter arquivos `window.DADOS_UPA = {...};` guardados. "Abrir arquivo" deve aceitar esse formato e o `.json` novo (teste na Task 2).
4. **API fora do ar.** Sem o modo local, a página deve mostrar uma mensagem de erro clara, e não um painel vazio que pareça "sem atendimentos" (teste na Task 2).
5. **Import com caminho de maiúsculas erradas ou sem `.js`.** Funciona no Windows e quebra na Vercel. Há um teste que confere todos os imports contra os nomes reais dos arquivos (Task 1).

---

### Task 1: Domínio e API em ESM

**Files:**
- Create: `src/dominio/{config,util,validador,notas,parser,historico,consulta}.js` (movidos de `js/core/`; `armazenamento.js` vira `historico.js`)
- Modify: `package.json` (`"type": "module"`, scripts `test` e `dev`); todos os arquivos de `api/` e `api/_lib/`
- Delete: `js/core/`, `api/_lib/nucleo.js`, `scripts/semear.js`, `tests/executar.js`
- Test: `tests/dominio/*.test.js` (as asserções de `tests/executar.js`, divididas por módulo), `tests/api/*.test.js` convertidos para ESM, `tests/imports.test.js`

**Interfaces:**
- Produces (named exports, mesmos nomes e assinaturas de hoje):
  - `config.js`: `export const config` (o objeto atual, **sem** `ARQUIVO_DADOS` e `VARIAVEL_DADOS`).
  - `util.js`: `cidNaLista, pad, txt, semAcento, chave, lerDataHora, diaDe, isoParaBr, mediaSeg, fmtHMS, clonar`.
  - `validador.js`: `normalizarCodigo, hash, codigosDe, indice, semCodigos`.
  - `notas.js`: `gerar`.
  - `parser.js`: `processarLinhas, normalizar, _interno`.
  - `historico.js`: `dadosVazios, sobrepoe, mesclar, removerImportacao, validar` (**sem** `serializar` e `interpretar`).
  - `consulta.js`: `resumoPeriodo, mediaMensal, vigilanciaMensal, faixas, totalTempo, ordenar`.
  - `api/_lib/*`: os mesmos nomes de hoje, em `export`. `api/{historico,importacoes,copias}.js`: `export default criar(servicoPadrao)` e `export { criar }`.
- Regra: nenhum arquivo de `src/dominio` usa `window`, `document`, `fetch` ou `globalThis`.

- [ ] **Step 1: Criar a branch e mover os arquivos**

Run: `git switch -c modulos-es`, depois `git mv js/core/<f>.js src/dominio/<f>.js` para cada arquivo (`armazenamento.js` → `historico.js`).
Expected: `git status` mostra só renomeações.

- [ ] **Step 2: Escrever os testes do domínio em `node:test` e o teste de imports**

Passar cada `teste(...)` de `tests/executar.js` para `test(...)` em `tests/dominio/<modulo>.test.js`, importando o módulo (`import { processarLinhas } from '../../src/dominio/parser.js'`). O SheetJS é carregado com `createRequire(import.meta.url)('../../assets/vendor/xlsx.full.min.js')`. As asserções não mudam; testes de `serializar`/`interpretar` saem daqui e voltam como testes de backup na Task 2.

`tests/imports.test.js`: para cada `.js` em `src/` e `api/`, extrai os especificadores relativos de `import ... from '...'` e confere, com `fs.readdirSync` em cada pasta do caminho, que o arquivo existe **com a mesma grafia** e termina em `.js`.

- [ ] **Step 3: Rodar e ver falhar**

Run: `node --test`
Expected: FAIL. Os módulos ainda não exportam (`does not provide an export named ...`).

- [ ] **Step 4: Converter o domínio**

Em cada arquivo: remover o IIFE e o `UPA`, trocar `UPA.x.f(...)`, `C()` e `U()` por imports nomeados e exportar a lista da Interfaces. Remover `ARQUIVO_DADOS`, `VARIAVEL_DADOS`, `serializar` e `interpretar`.

- [ ] **Step 5: Converter a API**

`require`/`module.exports` viram `import`/`export`. `servico.js` importa de `../../src/dominio/historico.js` em vez de `nucleo.js`. Os `tests/api/*` também passam a ESM; o `fonte-dados.test.js` fica para a Task 2, então mova-o para `tests/dados/api.test.js` marcado com `test.skip` até lá.

Em `package.json`: `"type": "module"`, `"test": "node --test"`, `"dev": "vercel dev"`.

- [ ] **Step 6: Rodar e ver passar**

Run: `npm test`
Expected: PASS. Todos os testes do domínio (as 42 asserções de antes, menos as de `serializar`/`interpretar`), os testes da API e o de imports.

- [ ] **Step 7: Commit**

```bash
git add -A
git commit -m "refactor: domínio e API em módulos ES"
```

---

### Task 2: Navegador em ESM, sem modo local, backup em .json

**Files:**
- Create: `src/dados/api.js` (de `js/io/fonte-dados.js`, só online), `src/dados/planilha.js` (de `js/io/planilha.js`), `src/dados/backup.js`, `src/interface/{dom,graficos,tema}.js`, `src/paginas/{painel,importador}.js`, `assets/js/tema-inicial.js`
- Modify: `painel.html`, `importador.html`, `.vercelignore`, `vercel.json` (remover o header de `/dados.js`)
- Delete: `js/` inteiro
- Test: `tests/dados/api.test.js`, `tests/dados/backup.test.js`

**Interfaces:**
- Consumes: os exports de `src/dominio/*` da Task 1.
- Produces:
  - `src/dados/api.js`:
    - `iniciar({ para }) -> Promise<{ dados }>`, que rejeita com `Error` de `status` numérico se a API falhar. Sem `modo`.
    - `revisao()`.
    - `gravarImportacao(resultado) -> Promise<{ status: 'gravado', dados, removidas }>`.
    - `remover(id)`, `substituir(dados)`, `listarCopias()`, `restaurarCopia(nome)`.
  - `src/dados/backup.js`:
    - `nomeArquivo(agora: Date) -> 'historico-upa-AAAA-MM-DD.json'`.
    - `paraTexto(dados) -> string`: JSON sem o campo `revisao`.
    - `deTexto(texto) -> dados`: aceita JSON puro ou o formato antigo `window.X = {...};`, com ou sem BOM. Passa por `validar` de `historico.js`.
    - `baixar(dados) -> Promise<'gravado'|'download'|'cancelado'>`: a lógica atual de `baixarArquivo`, com tipo `application/json`.
    - `abrir(file) -> Promise<dados>`.
  - `src/dados/planilha.js`: `lerBytes, lerArquivo, EXTENSOES` (lê `globalThis.XLSX`).
  - `src/interface/graficos.js`: `barra, linha, pizza, destruirTodos, cartao, tabela, altura, css` (lê `globalThis.Chart`).
  - `src/interface/dom.js`: `$, esc, nf, pct, br, dataHora, kpi, nota, corPrio, tabela`.
  - `src/interface/tema.js`: `atual, alternar`.
  - `assets/js/tema-inicial.js`: script comum, sem módulo; só aplica o tema salvo no `<html>`.

- [ ] **Step 1: Escrever os testes**

`tests/dados/api.test.js`: reaproveitar os testes online atuais, trocando o `vm` por `globalThis.fetch` falso e `import('../../src/dados/api.js')`. Remover os três testes de modo local e acrescentar:
```js
test('API fora do ar → iniciar rejeita com status', async () => {
  // fetch responde 500 em /api/historico
  await assert.rejects(api.iniciar({ para: 'painel' }), (e) => e.status === 500);
});
test('histórico ainda vazio no site → dados vazios', async () => {
  // GET /api/historico → { revisao: null, url: null }
  const r = await api.iniciar({ para: 'painel' });
  assert.deepEqual(r.dados.importacoes, []);
});
```
`tests/dados/backup.test.js`:
```js
test('nomeArquivo usa a data local', () => assert.equal(nomeArquivo(new Date(2026, 11, 11)), 'historico-upa-2026-12-11.json'));
test('paraTexto/deTexto ida e volta, sem revisao', () => {
  const t = paraTexto({ ...HIST, revisao: 'r9' });
  assert.ok(!('revisao' in JSON.parse(t)));
  assert.deepEqual(deTexto(t).dias, HIST.dias);
});
test('deTexto aceita o formato antigo dados.js com BOM', () =>
  assert.equal(deTexto('﻿window.DADOS_UPA = ' + JSON.stringify(HIST) + ';\n').importacoes.length, 1));
test('deTexto recusa arquivo que não é histórico', () => assert.throws(() => deTexto('{"a":1}'), /não parece/));
```
Tirar o `test.skip` deixado na Task 1.

- [ ] **Step 2: Rodar e ver falhar**

Run: `npm test`
Expected: FAIL. `src/dados/api.js` e `src/dados/backup.js` ainda não existem.

- [ ] **Step 3: Implementar `src/dados/api.js` e `src/dados/backup.js`**

O `api.js` é o atual `fonte-dados.js` sem `dadosDoArquivo`, `local()`, `modo`, `exigirOnline` e o detector de protocolo. Quando `info.url` é nulo, devolve `dadosVazios()`.

- [ ] **Step 4: Rodar e ver passar**

Run: `npm test`
Expected: PASS.

- [ ] **Step 5: Converter `dados/planilha`, `interface/*` e `paginas/*`; trocar os HTML**

- Páginas:
  - Importam de `../dominio`, `../dados` e `../interface`.
  - `painel.js` e `importador.js` perdem os ramos `modo === 'local'`, `__semDados`, `semArquivo` e `estado.online`.
  - Se `iniciar` rejeitar, mostram em `#conteudo` (painel) ou na mensagem do histórico (importador) o texto: "Não foi possível carregar o histórico do site. Verifique a conexão e recarregue a página." seguido de `(erro <status>)`.
- Importador: "Baixar histórico" chama `backup.baixar`, e "Abrir arquivo" chama `backup.abrir` seguido de `api.substituir`, mantendo a confirmação atual. O `accept` do `<input>` passa a ser `.json,.js`.
- HTML:
  - No `<head>`: `<script src="assets/js/tema-inicial.js"></script>`.
  - No fim do `<body>`: as bibliotecas de `vendor` que a página usa, e depois `<script type="module" src="src/paginas/<pagina>.js"></script>`.
  - Remover a linha do `dados.js`.

- [ ] **Step 6: Conferir que nada mais referencia o código antigo**

Run: `git grep -nE "UPA\.|js/core|js/io|js/ui|dados\.js|__semDados|DADOS_UPA" -- src api tests *.html vercel.json`
Expected: só a menção ao formato antigo em `src/dados/backup.js` e em `tests/dados/backup.test.js`.

- [ ] **Step 7: Testes e commit**

Run: `npm test`
Expected: PASS.

```bash
git add -A
git commit -m "refactor: páginas em módulos ES; fim do modo local; backup em .json"
```

---

### Task 3: Conferência visual e README

**Files:**
- Create: `README.md`, `docs/imagens/{painel-claro,painel-escuro,importador}.png`, `tests/visual/dados-ficticios.json` (histórico sintético com `viol`)
- Delete: `LEIA-ME.txt`
- Modify: `.vercelignore` (incluir `README.md`)

**Interfaces:**
- Consumes: as páginas da Task 2.

- [ ] **Step 1: Capturas antes/depois**

- Gerar um histórico fictício: 6 meses, com `viol` e CIDs de psiquiatria, sem nenhum dado real.
- Servir a versão **anterior** (`git stash` ou `git worktree add ../antes main`) e a nova com `npx serve`, injetando esse histórico por um `fetch` falso em uma página de teste no scratchpad.
- Fotografar com o Chrome headless o painel claro, o painel escuro e o importador, em 390 px e em 1280 px.

Expected: as imagens de antes e depois coincidem pixel a pixel. A única diferença aceita é o texto do backup no importador. Toda diferença encontrada é corrigida antes de seguir.

- [ ] **Step 2: Escrever o README.md**

Seguir as seções 1–8 da spec ("README.md"). O diagrama é em Mermaid:

```mermaid
flowchart LR
  paginas --> interface & dados & dominio
  dados --> dominio
  api --> dominio
```

As capturas vêm de `docs/imagens/`, geradas no Step 1 com os dados fictícios. As listas de CIDs e as faixas etárias são copiadas de `src/dominio/config.js`, sem reescrever à mão.

- [ ] **Step 3: Remover o LEIA-ME.txt, rodar os testes e fazer o commit**

Run: `npm test`
Expected: PASS.

```bash
git rm LEIA-ME.txt
git add -A
git commit -m "docs: README com arquitetura, regras e capturas"
```

---

### Task 4: Preview, produção e GitHub

- [ ] **Step 1: Deploy de preview**

Run: `npx --yes vercel@latest deploy --yes --scope ericdepaulas-projects`

Abrir a URL de preview e conferir:
- `GET <url>/api/historico?para=painel` responde 200 com `revisao`;
- o painel carrega o histórico real, com os mesmos números da produção atual;
- o tema não pisca e o botão de tema funciona nas duas páginas.

Expected: tudo confere. Se alguma função da API der 500 por módulo não encontrado, corrigir antes de seguir.

- [ ] **Step 2: Produção**

Run: `npx --yes vercel@latest deploy --prod --yes --scope ericdepaulas-projects`

Repetir as conferências do Step 1 no domínio de produção, usando `?v=` aleatório e `Cache-Control: no-cache`.
Expected: READY, e tudo confere.

- [ ] **Step 3: Integrar e enviar ao GitHub**

```bash
git switch main
git merge --ff-only modulos-es
git push
```

Expected: o README aparece em https://github.com/ericdepaula/painel-upa.
