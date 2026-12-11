# Importação online pelo site — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Importar, remover e restaurar o histórico do painel direto pelo site no Vercel, com o histórico guardado num Vercel Blob privado, mantendo o modo local (`file://` + `dados.js`).

**Architecture:** Vercel Functions em `api/` (Node, CommonJS) expõem leitura/escrita do histórico. A regra de negócio do servidor fica em `api/_lib/` e reutiliza os módulos de `js/core/` (mesmo código do navegador). No cliente, `js/io/fonte-dados.js` substitui `js/io/arquivo-dados.js` e escolhe entre modo online (API) e local (arquivo). Leituras grandes são servidas por URL assinada do Blob (sem passar pelo limite de 4,5 MB de resposta das funções).

**Tech Stack:** Node 22+ (local: v25), `@vercel/blob`, Vercel Functions (Node runtime), `node:test` para os testes novos, scripts clássicos no navegador (namespace `UPA`).

**Spec:** `docs/superpowers/specs/2026-12-08-importacao-online-design.md`

## Global Constraints

- O arquivo do BI e dados de paciente **nunca** saem do navegador; o servidor recebe só a saída de `UPA.parser.processarLinhas` (totais + `codigos` em hash base36).
- Sem senha/autenticação (decisão do usuário).
- Cópias de segurança: só dos **últimos 7 dias**; limpeza a cada gravação.
- Blob store **privado**; nada de token no código (credenciais OIDC do projeto conectado).
- Corpo de requisição aceito: no máximo **3 MB** (`413` acima disso).
- Código do navegador continua em scripts clássicos, sem bundler, abrindo via `file://`.
- Toda resposta de `/api/*` com `Cache-Control: no-store`.
- O projeto **não é um repositório git**: os passos "Commit" deste plano viram "conferir a lista de arquivos alterados".
- Textos de interface em português, no tom das mensagens atuais.

## Correção ao spec (restrição encontrada ao planejar)

O spec previa `GET /api/historico` devolvendo `{ versao, dados }`. As Vercel Functions limitam a **resposta a 4,5 MB**; o histórico com impressões digitais cresce cerca de 280 KB/mês e passaria disso em cerca de 15 meses. Portanto:
- O servidor grava **dois** blobs a cada escrita: `historico/atual.json` (completo, usado pelo importador) e `historico/painel.json` (sem `codigos`, usado pelo painel).
- `GET /api/historico?para=importador|painel` devolve `{ revisao, url }`, em que `url` é uma URL assinada temporária do blob correspondente; o navegador baixa o JSON direto do Blob.
- A versão do histórico é o campo `dados.revisao` (string, gerada pelo servidor a cada escrita), não o ETag.
- A semeadura usa `PUT /api/historico` (substituir o histórico inteiro, guardando cópia antes), que também atende "Carregar dados.js…" no modo online.

## Review Focus

1. **Histórico mudou entre a prévia e a gravação** (outra aba/pessoa gravou): servidor responde 409, cliente recarrega, reprocessa o BI e mostra a prévia de novo, sem gravar em dobro. Teste: Task 2 (`importar com base antiga → 409, histórico intacto`) e Task 5 (fluxo do 409 com fetch falso).
2. **Corpo inválido ou adulterado** (sem `dias`, período fora do formato, `codigos` com valor não base36, corpo > 3 MB): 400/413 e nada é gravado, nem cópia. Teste: Task 2 (`validarResultado`) e Task 3 (`413`).
3. **Primeiro acesso, Blob vazio**: `GET` devolve `{ revisao: null, url: null }`; painel e importador tratam como histórico vazio e o painel usa `dados.js` se ele existir (janela de migração). Teste: Task 3 e Task 6.
4. **Restaurar cópia que já foi apagada** pela limpeza de 7 dias entre listar e clicar: 404 com mensagem "Esta cópia não existe mais (cópias têm 7 dias)". Teste: Task 2.
5. **Histórico grande**: `GET /api/historico` nunca traz os dados inline, só `url`. Teste: Task 3 (resposta não contém a chave `dias`).

---

### Task 1: Núcleo no servidor e repositório no Blob

**Files:**
- Create: `package.json` (`"private": true`, `"engines": {"node": ">=22"}`, dependência `@vercel/blob` na versão atual; script `"test": "node tests/executar.js && node --test tests/api/"`)
- Create: `api/_lib/nucleo.js` — carrega `js/core/config.js`, `util.js`, `validador.js`, `notas.js`, `armazenamento.js`, `consulta.js` com `require('../../js/core/<arquivo>')` estáticos (para o bundler do Vercel incluí-los) e exporta `globalThis.UPA`.
- Create: `api/_lib/repositorio.js`
- Create: `tests/api/blob-falso.js` (Blob em memória com a mesma interface do adaptador)
- Test: `tests/api/repositorio.test.js`

**Interfaces:**
- Produces:
  - `nucleo.js`: `module.exports = UPA` (objeto com `config`, `util`, `validador`, `armazenamento`, `consulta`).
  - Interface do adaptador de Blob (implementada pelo falso aqui e pelo real na Task 3):
    `{ lerTexto(caminho) → Promise<string|null>, gravarTexto(caminho, texto) → Promise<void>, listar(prefixo) → Promise<Array<{caminho, gravadoEm: Date, tamanho}>>, apagar(caminho) → Promise<void>, urlAssinada(caminho) → Promise<string> }`
  - `criarRepositorio(blob, relogio = () => new Date())` devolvendo:
    - `ler() → Promise<dados|null>` (lê `historico/atual.json`)
    - `gravar(dados) → Promise<dados>`: define `dados.revisao` nova (`relogio().toISOString() + '-' + 6 caracteres aleatórios base36`), grava `historico/atual.json` e `historico/painel.json` (cópia sem o campo `codigos` de cada importação) e devolve os dados gravados.
    - `guardarCopia(dados) → Promise<string>`: grava `historico/copias/<ISO com ':' e '.' trocados por '-'>.json` e devolve o nome (só a parte depois de `copias/`).
    - `listarCopias() → Promise<Array<{nome, gravadoEm, importacoes, atendimentos}>>`, mais recentes primeiro (lê cada cópia para contar `importacoes.length` e somar `linhas`).
    - `lerCopia(nome) → Promise<dados|null>` (rejeita nomes com `/` ou `..`, retornando null).
    - `limparCopias() → Promise<number>`: apaga as cópias com `gravadoEm` anterior a `relogio() − 7 dias`; devolve quantas apagou.
    - `urlPara(qual: 'importador'|'painel') → Promise<string|null>`: URL assinada de `atual.json` ou `painel.json`; null se não existir.
  - Constante exportada `DIAS_COPIAS = 7`.

- [ ] **Step 1: Write the failing tests** em `tests/api/repositorio.test.js` (node:test + assert/strict), usando o blob falso e um relógio controlável:
  - `ler() devolve null com blob vazio`
  - `gravar define revisao nova a cada chamada e grava painel.json sem codigos` → `painel.json` parseado não tem `codigos` em nenhuma importação; `atual.json` tem.
  - `guardarCopia + listarCopias ordena da mais recente` → 2 cópias com relógio em t e t+1h; primeira listada é a de t+1h; `importacoes`/`atendimentos` corretos.
  - `limparCopias apaga só as com mais de 7 dias` → cópias em t−8d, t−6d, t; após `limparCopias()` sobram 2; retorno `1`.
  - `lerCopia rejeita nome com barra ou ..` → `null` para `'../atual.json'`.
- [ ] **Step 2: Run** `node --test tests/api/` → FAIL (módulos não existem).
- [ ] **Step 3: Implement** `nucleo.js`, `repositorio.js` e `blob-falso.js` (o falso guarda `{texto, gravadoEm: relogio()}` por caminho e aceita o mesmo relógio).
- [ ] **Step 4: Run** `npm install` e depois `node --test tests/api/` → PASS; `node tests/executar.js` → `36/36`.
- [ ] **Step 5: Conferir arquivos** criados/alterados.

### Task 2: Serviço (regras das operações) e validação do resultado

**Files:**
- Create: `api/_lib/erros.js` — `class ErroHttp extends Error { constructor(status, mensagem) }`
- Create: `api/_lib/validar-resultado.js`
- Create: `api/_lib/servico.js`
- Test: `tests/api/servico.test.js`

**Interfaces:**
- Consumes: `criarRepositorio`, `UPA` (Task 1).
- Produces:
  - `validarResultado(r) → r` ou lança `ErroHttp(400, msg)`. Regras: `r.periodo.ini/fim` casam `/^\d{4}-\d{2}-\d{2}$/` e `ini <= fim`; `r.linhas` inteiro > 0; `r.dias` objeto cujas chaves casam a data ISO e cujos valores têm `n` inteiro ≥ 0; `r.semData` objeto com `n`; `r.codigos` array de strings `/^[0-9a-z]{1,12}$/` com tamanho = `r.linhas`; `r.notas` array; `r.cidDesc` objeto; `r.arquivo` string ≤ 200 caracteres.
  - `validarDados(d)` → usa `UPA.armazenamento.validar` e exige `importacoes`/`dias` arrays; senão `ErroHttp(400)`.
  - `criarServico(repo)` com:
    - `importar({ base, resultado }) → Promise<{ dados, removidas }>`
    - `remover({ base, id }) → Promise<{ dados }>` (404 se `id` não existe)
    - `substituir({ base, dados }) → Promise<{ dados }>`
    - `restaurar({ base, copia }) → Promise<{ dados }>` (404 "Esta cópia não existe mais (cópias têm 7 dias)." se `lerCopia` der null)
    - `copias() → Promise<lista>` (= `repo.listarCopias()`)
  - Regra comum de escrita (todas as quatro): ler atual → se `(atual?.revisao ?? null) !== (base ?? null)` lança `ErroHttp(409, 'O histórico mudou desde que você abriu a página.')` → se havia histórico, `guardarCopia(atual)` → aplicar a operação (`mesclar`, `removerImportacao`, ou trocar pelos dados recebidos/da cópia) → `repo.gravar` → `repo.limparCopias()`.

- [ ] **Step 1: Write the failing tests** em `tests/api/servico.test.js` (resultado de exemplo: gerar com `UPA.parser` sobre a matriz sintética de `tests/executar.js`, extraída para `tests/api/fixtures.js` com `function resultadoExemplo(periodoIni, periodoFim)`):
  - `importar no histórico vazio com base null grava e cria revisao` → `dados.importacoes.length === 1`, nenhuma cópia criada.
  - `importar com base antiga → 409, histórico intacto` → `assert.rejects(..., { status: 409 })`; `repo.ler()` igual ao anterior; nenhuma cópia nova.
  - `importar guarda cópia do histórico anterior` → após 2 importações, `copias().length === 1`.
  - `remover id inexistente → 404`.
  - `restaurar cópia apagada → 404 com a mensagem dos 7 dias`.
  - `restaurar cópia volta o histórico e guarda o atual como cópia` → importações iguais às da cópia; cópias = anteriores + 1.
  - `validarResultado rejeita` (um `assert.throws` com `status: 400` para cada): sem `dias`; `periodo.ini` = `'01/11/2025'`; `codigos` com `'ABC!'`; `codigos.length !== linhas`.
  - `substituir com dados inválidos → 400`.
- [ ] **Step 2: Run** `node --test tests/api/` → FAIL.
- [ ] **Step 3: Implement** `erros.js`, `validar-resultado.js`, `servico.js`.
- [ ] **Step 4: Run** `node --test tests/api/` → PASS.
- [ ] **Step 5: Conferir arquivos.**

### Task 3: Rotas HTTP, adaptador real do Blob e configuração do Vercel

**Files:**
- Create: `api/_lib/blob-vercel.js` — adaptador real sobre `@vercel/blob` com `access: 'private'` (`put` com `allowOverwrite: true, addRandomSuffix: false, contentType: 'application/json'`; `get` com `useCache: false` lendo o stream para texto; `list({ prefix })` com paginação até o fim; `del`; URL assinada via `presignUrl`). **Antes de escrever, conferir as assinaturas em `node_modules/@vercel/blob` (tipos `.d.ts`)**; se `presignUrl` não existir ou não servir para leitura pelo navegador (CORS), parar e reportar.
- Create: `api/_lib/http.js` — `lerCorpoJson(req, limiteBytes = 3 * 1024 * 1024) → Promise<obj>` (`ErroHttp(413)` acima do limite, `400` se JSON inválido); `rota(metodos: { GET?, POST?, PUT?, DELETE? }, fabricaServico)` → handler `(req, res)` que responde `405` para método ausente, define `Cache-Control: no-store` e converte `ErroHttp` em `{ erro: mensagem }` com o status; outros erros → `500 { erro: 'Erro interno ao gravar o histórico.' }` + `console.error`.
- Create: `api/historico.js` — `GET ?para=importador|painel` → `{ revisao, url }` (ou `{ revisao: null, url: null }`); `PUT` corpo `{ base, dados }` → `servico.substituir` → `{ revisao }`.
- Create: `api/importacoes.js` — `POST { base, resultado }` → `{ revisao, removidas: [{id, periodo, arquivo}] }`; `DELETE ?id=N&base=...` → `{ revisao }`.
- Create: `api/copias.js` — `GET` → `{ copias }`; `POST { base, copia }` → `{ revisao }`.
- Modify: `vercel.json` — acrescentar header `Cache-Control: no-store` para `/api/(.*)`; nada mais muda.
- Modify: `.vercelignore` — nada (a pasta `api/` precisa subir; `tests/` e `docs/` já estão fora).
- Test: `tests/api/rotas.test.js`

**Interfaces:**
- Consumes: `criarServico`, `criarRepositorio`, `ErroHttp`.
- Produces: o contrato HTTP acima, consumido pela Task 4. As rotas recebem o serviço por injeção (`module.exports = rota({...}, () => criarServico(criarRepositorio(blobVercel())))`, e exportam também `module.exports.criar = (servico) => handler` para os testes).

- [ ] **Step 1: Write the failing tests** em `tests/api/rotas.test.js` com `req`/`res` falsos (req como `Readable` com `method`, `url`, `headers`; res juntando `statusCode`, headers e corpo):
  - `GET /api/historico com blob vazio → 200 { revisao: null, url: null }`
  - `GET /api/historico?para=painel após importar → url de painel.json e corpo sem a chave dias`
  - `POST /api/importacoes com corpo de 3,5 MB → 413`
  - `POST /api/importacoes com JSON inválido → 400`
  - `PATCH /api/importacoes → 405`
  - `toda resposta tem Cache-Control no-store`
- [ ] **Step 2: Run** `node --test tests/api/` → FAIL.
- [ ] **Step 3: Implement** `http.js`, as três rotas e `blob-vercel.js`; no blob falso, `urlAssinada` devolve `'memoria://' + caminho`.
- [ ] **Step 4: Run** `node --test tests/api/` → PASS.
- [ ] **Step 5: Conferir arquivos.**

### Task 4: Fonte de dados no navegador (online/local)

**Files:**
- Create: `js/io/fonte-dados.js` (substitui `js/io/arquivo-dados.js`, que é apagado; trocar as tags `<script>` em `importador.html` e `painel.html`)
- Test: `tests/api/fonte-dados.test.js` (carrega os scripts com `vm`, como `tests/executar.js`, com `fetch`, `location` e `document` falsos)

**Interfaces:**
- Consumes: contrato HTTP da Task 3; `UPA.armazenamento`.
- Produces `UPA.fonteDados`:
  - `iniciar({ para: 'importador'|'painel' }) → Promise<{ modo: 'online'|'local', dados }>`. Online quando `location.protocol` é `http:`/`https:` **e** `GET /api/historico` responde 200 com JSON; então baixa `url` (se não-null) e devolve os dados (vazios com `revisao: null` se `url` null). Senão: local, com `window.DADOS_UPA` validado ou `dadosVazios()`. No modo online, se o histórico vier vazio e existir `window.DADOS_UPA`, devolve este (janela de migração).
  - `modo() → 'online'|'local'`
  - `revisao() → string|null` (última conhecida)
  - `gravarImportacao(resultado, historicoAtual) → Promise<{ status: 'gravado'|'download'|'cancelado', dados, removidas }>`: online → `POST` e depois recarrega via `iniciar` para devolver `dados`; local → `mesclar` + salvar arquivo (lógica atual de `arquivo-dados.js`).
  - `remover(id) → Promise<{ dados }>` (só online; no local a página mantém o fluxo atual de "alterações não salvas").
  - `substituir(dados) → Promise<{ dados }>` (online: `PUT`)
  - `listarCopias() → Promise<lista>`; `restaurarCopia(nome) → Promise<{ dados }>`
  - `baixarArquivo(dados) → Promise<'gravado'|'download'|'cancelado'>` (= antigo `salvar`)
  - `abrirArquivo(file) → Promise<dados>` (= antigo `abrir`)
  - Erros da API viram `Error` com `.status` e `.message` = `erro` da resposta; `.conflito === true` quando status 409.

- [ ] **Step 1: Write the failing tests:**
  - `file:// → modo local com DADOS_UPA`
  - `https com API 200 e url → modo online e dados baixados da url`
  - `https com API 404 → cai para local`
  - `online com histórico vazio e DADOS_UPA presente → usa DADOS_UPA`
  - `gravarImportacao online envia base = revisao atual` (fetch falso captura o corpo)
  - `409 vira erro com conflito true e a mensagem do servidor`
- [ ] **Step 2: Run** `node --test tests/api/` → FAIL.
- [ ] **Step 3: Implement** `fonte-dados.js`; apagar `arquivo-dados.js`; atualizar as tags `<script>` dos dois HTML.
- [ ] **Step 4: Run** `node --test tests/api/` e `node tests/executar.js` → PASS.
- [ ] **Step 5: Conferir arquivos.**

### Task 5: Importador online

**Files:**
- Modify: `js/paginas/importador.js`
- Modify: `importador.html` (indicador de modo no topo; textos do botão; seção recolhida "Cópias de segurança (últimos 7 dias)" com `id="sec-copias"` dentro de `<details>`; botão "Baixar dados.js")
- Test: verificação no navegador (Step 4) + teste de fumaça com Chrome headless

**Interfaces:**
- Consumes: `UPA.fonteDados` (Task 4).

Comportamento:
- Início: `fonteDados.iniciar({ para: 'importador' })` antes do primeiro `renderHist()`; indicador: "Online: as importações são gravadas direto no site." / "Local: as importações são gravadas no arquivo dados.js desta pasta."
- Online: botão "Gravar no site"; sucesso → "Gravado. O painel já mostra os dados novos." + link para `/`. "Remover" chama `fonteDados.remover` (confirmação atual), sem faixa de "alterações não salvas". "Carregar dados.js…" → confirmação "Isso substitui todo o histórico do site pelo conteúdo deste arquivo (o atual fica numa cópia de segurança por 7 dias). Continuar?" → `substituir`.
- Erro com `conflito`: mensagem "Alguém atualizou o histórico enquanto você conferia. Recarreguei o histórico e refiz a conferência; confira e grave de novo.", recarregar (`iniciar`) e reprocessar `estado.arquivo` (`lerBI`).
- Cópias: ao abrir o `<details>`, `listarCopias()` → tabela (`ui.tabela`) com data/hora, importações, atendimentos e botão "Restaurar" (confirmação com a data) → `restaurarCopia` → recarregar histórico.
- Local: comportamento atual inalterado; seção de cópias oculta.
- Qualquer outro erro da API: `msg-bad` com a mensagem do servidor.

- [ ] **Step 1: Implement** as mudanças acima.
- [ ] **Step 2: Run** `node --check js/paginas/importador.js` e `node tests/executar.js` → sem erro, `36/36`.
- [ ] **Step 3: Teste de fumaça local** (`file://`) em Chrome headless (`--dump-dom`) → aparece "Local:" e as 3 importações.
- [ ] **Step 4: Teste online** fica para a Task 7 (depende do Blob real).
- [ ] **Step 5: Conferir arquivos.**

### Task 6: Painel online

**Files:**
- Modify: `js/paginas/painel.js` — início assíncrono: `fonteDados.iniciar({ para: 'painel' })` e só então montar filtros e `render()`; enquanto carrega, `#conteudo` mostra "Carregando dados…"; falha de rede → `card empty` "Não consegui carregar os dados agora. Tente recarregar a página."
- Test: Chrome headless em `file://` (local) → 7 `<canvas>` e "3 importações no histórico".

- [ ] **Step 1: Implement.**
- [ ] **Step 2: Run** `node --check` e o teste de fumaça local → 7 canvas.
- [ ] **Step 3: Conferir arquivos.**

### Task 7: Infraestrutura, migração e publicação

**Files:**
- Modify: `.vercelignore` (acrescentar `dados.js` **só no Step 7**)
- Modify: `LEIA-ME.txt` (seção "ATUALIZAR PELO SITE" + estrutura `api/`)
- Create: `scripts/semear.js` — `node scripts/semear.js <url-do-site> <caminho-dados.js>`: lê o `dados.js` com `UPA.armazenamento.interpretar`, faz `GET /api/historico` para obter `revisao` e `PUT /api/historico { base, dados }`; imprime nº de importações gravadas.

- [ ] **Step 1:** Conferir o comando com `npx vercel blob --help` e criar o store privado `dados-upa-zno` conectado ao projeto `dados-de-atendimento-upa-zno` (escopo `ericdepaulas-projects`), em produção e preview. Esperado: `npx vercel storage status` lista o store conectado.
- [ ] **Step 2:** `npx vercel deploy --prod --yes` (com `dados.js` ainda publicado). Esperado: READY.
- [ ] **Step 3:** `GET https://dados-de-atendimento-upa-zno.vercel.app/api/historico` → `{"revisao":null,"url":null}`; o painel no site continua mostrando os 3 meses (fallback para `dados.js`).
- [ ] **Step 4:** `node scripts/semear.js https://dados-de-atendimento-upa-zno.vercel.app dados.js` → "3 importações gravadas".
- [ ] **Step 5:** `GET /api/historico?para=painel` → `revisao` não-nula e `url`; baixar a `url` e conferir 3 importações sem `codigos`.
- [ ] **Step 6:** Teste online ponta a ponta com Chrome headless (`--dump-dom`) em `/` (7 canvas, setembro–novembro) e `/importador` (indicador "Online:", 3 importações, conferência "ativa"); `GET /api/copias` → lista vazia.
- [ ] **Step 7:** Acrescentar `dados.js` ao `.vercelignore`, republicar, e conferir `/dados.js` → 404 e o painel em `/` ainda com 7 canvas.
- [ ] **Step 8:** Atualizar o `LEIA-ME.txt` e rodar `node tests/executar.js` e `node --test tests/api/` → tudo passando.
