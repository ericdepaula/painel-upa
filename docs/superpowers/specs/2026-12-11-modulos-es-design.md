# Reorganização em módulos ES e README

Data: 2026-12-11 · Estado: aguardando aprovação

## Por quê

O projeto vai ser divulgado (GitHub público) para mostrar como o painel encurta o tempo entre o BI e os setores que usam os dados, e outra pessoa precisa conseguir mantê-lo. Hoje o código funciona, mas a organização depende de convenções invisíveis: ~10 `<script>` em ordem fixa por página, tudo pendurado num objeto global `UPA`, a API carregando o núcleo do navegador por `require` com efeito colateral, e os testes do núcleo rodando os arquivos dentro de um `vm` que imita o navegador.

## Objetivos

- Cada arquivo declara o que usa (`import`) e o que oferece (`export`); a ordem dos `<script>` deixa de importar.
- Pastas por responsabilidade: regra de negócio, entrada/saída de dados, interface, páginas.
- Navegador e API usam **os mesmos** arquivos de regra (CIDs, faixas etárias, histórico, validação), sem cópia e sem global.
- Testes importam os módulos diretamente, todos com `node --test`.
- README.md apresentável no GitHub.

## Não objetivos

- Nenhuma mudança visível para quem usa o painel ou o importador (mesmas telas, números e textos).
- Sem build, sem bundler, sem TypeScript (caminho A escolhido; ver Abordagens).
- Sem mudança na API pública (`/api/historico`, `/api/importacoes`, `/api/copias`) nem no formato guardado no Blob.

## Anti-objetivos

- Uma estrutura com mais pastas do que código ("arquitetura de cerimônia"): nada de portas/adaptadores para tudo.
- Qualquer dado real no repositório ou nas imagens do README.

## Abordagens consideradas

- **A. Módulos ES nativos, sem build — escolhida.** O navegador e o Node 24 carregam `import`/`export` direto; o que está no GitHub é o que roda no site. Custo: sem otimização de arquivos (não faz falta hoje).
- B. ESM + Vite: padrão de mercado e recarga instantânea, mas acrescenta build e ferramentas; o código no repositório deixa de ser o que roda.
- C. B + TypeScript: pega erros de tipo, mas exige reescrever tudo e saber TS para manter.

Decisão do usuário: **A**. O uso é só pela web, então a limitação dos módulos com `file://` não importa.

## Decisões

### Estrutura de pastas

```
painel.html, importador.html      páginas (continuam na raiz por causa do cleanUrls)
src/
  dominio/      regra pura: sem DOM, sem rede, roda igual no navegador e no Node
    config.js       CIDs, faixas etárias, colunas do BI
    util.js
    validador.js    impressões digitais dos códigos de atendimento
    notas.js
    parser.js       linhas do BI -> agregados por dia
    historico.js    (ex-armazenamento.js) mesclar, remover, validar o histórico
    consulta.js     filtros e séries para os gráficos
  dados/        conversa com o mundo de fora
    planilha.js     leitura do .xlsx (usa o SheetJS)
    api.js          (ex-fonte-dados.js) chamadas a /api, só modo online
    backup.js       exportar/importar o histórico como arquivo .json
  interface/    peças de tela reutilizáveis
    dom.js, graficos.js, tema.js
  paginas/      montam as peças: painel.js, importador.js
api/            funções da Vercel, em ESM
  _lib/         http, erros, servico, repositorio, blob-vercel, validar-resultado
                (importam ../../src/dominio/* em vez do antigo nucleo.js)
assets/css, assets/vendor
tests/
  dominio/, dados/, api/   *.test.js com node:test
```

### Módulos

- `package.json` ganha `"type": "module"`; tudo em `src/`, `api/` e `tests/` vira `import`/`export`.
- Cada página tem **um** `<script type="module" src="src/paginas/<pagina>.js">`; o resto vem por `import`.
- O global `UPA` deixa de existir.
- As funções da API passam a `export default`; a Vercel inclui os arquivos de `src/dominio` que elas importam.

### Bibliotecas de terceiros (Chart.js, SheetJS)

Continuam como estão em `assets/vendor` e carregadas por `<script>` comum antes do módulo da página. Só `src/interface/graficos.js` lê `globalThis.Chart` e só `src/dados/planilha.js` lê `globalThis.XLSX`. Nos testes, o SheetJS é carregado com `createRequire`. Motivo: as versões ESM dessas bibliotecas dependem de outros pacotes do npm, o que pediria build ou import map.

### Tema sem piscar

Módulos rodam depois de a página desenhar, o que faria o tema escuro "piscar" claro. A parte que aplica o tema salvo fica num script comum mínimo no `<head>` (como hoje); o botão de trocar tema fica em `src/interface/tema.js`.

### Fim do dados.js

- O modo local sai por completo: `dadosDoArquivo`, a detecção de `file://`, o `<script src="dados.js">`, `__semDados`, `ARQUIVO_DADOS`, `VARIAVEL_DADOS`, `serializar`/`interpretar` no formato `window.DADOS_UPA = …`.
- Se a API não responder, a página mostra o erro (hoje cairia num modo local vazio).
- **Backup manual continua (decisão minha):** "Baixar histórico" e "Abrir arquivo" no importador passam a usar um `.json` puro (`historico-upa-AAAA-MM-DD.json`) em vez de `dados.js`. São a única cópia fora do Vercel além das cópias de 7 dias. "Abrir arquivo" continua substituindo o histórico do site depois de confirmação.
- `scripts/semear.js` (usado uma vez na migração para o Blob) é removido.
- O `dados.js` local do usuário não é apagado pelo trabalho; só deixa de ser usado. O usuário decide se guarda.

### Testes

- `tests/executar.js` (o `vm`) vira `tests/dominio/*.test.js` com `node:test`, importando os módulos.
- `npm test` = `node --test` (o Node acha os `*.test.js` sozinho, o que também resolve o problema do glob no Windows).
- Os 77 testes atuais (42 do núcleo + 35 da API) continuam, com as mesmas asserções; os que testam o modo local são removidos e entram testes do backup .json.

### Rodar localmente

`npm run dev` → `vercel dev` (sobe páginas e API juntos). Documentado no README.

### README.md (em português)

Substitui o LEIA-ME.txt. Conteúdo:
1. Nome e uma frase do que é; o problema que resolve (tempo entre o BI e os setores).
2. Capturas de tela do painel (claro e escuro) e do importador, **geradas com dados fictícios**.
3. Funcionalidades: indicadores, gráficos, vigilância (violência por grupo, psiquiatria), importação com detecção de duplicados.
4. Privacidade: o arquivo do BI é lido no navegador; só agregados e impressões digitais dos códigos vão ao servidor.
5. Arquitetura: diagrama das camadas (dominio ← dados/interface ← paginas; api → dominio) e a árvore de pastas.
6. Regras de negócio: lista de CIDs de violência e de psiquiatria, faixas etárias, grupos (criança até 12 anos, exclusivo).
7. Como rodar, testar e publicar.
8. Tecnologias (JavaScript ESM, Chart.js, SheetJS, Vercel Functions, Vercel Blob).

## Ordem de execução

Cada etapa termina com todos os testes passando; o site só é publicado no fim, depois de conferir as telas.

1. Domínio em ESM + testes do domínio em `node:test`.
2. API em ESM importando o domínio (some o `nucleo.js`).
3. `dados/`, `interface/`, `paginas/` em ESM; páginas com um único módulo; remoção do modo local; backup em .json.
4. Conferência visual: capturas antes/depois com os mesmos dados fictícios devem ser iguais.
5. README.md com capturas; remoção do LEIA-ME.txt; `.vercelignore` atualizado.
6. Deploy de produção e conferência no site real; commit e push no GitHub.

## Fica a critério de quem implementa

- Nomes internos de funções e a divisão exata dentro de cada arquivo.
- Se `graficos.js` (263 linhas) e `importador.js` (220 linhas) devem ser divididos em arquivos menores, desde que cada pasta mantenha sua responsabilidade.
