# Importação online pelo site (Vercel Blob + função no servidor)

Data: 08/12/2026 · Projeto: painel de atendimentos UPA ZNO · Site: https://dados-de-atendimento-upa-zno.vercel.app

## 1. Intenção e porquê

Hoje, para atualizar o painel publicado, o responsável importa o BI no `importador.html`, salva o `dados.js` na pasta do projeto e republica o site (`vercel deploy --prod`). São passos manuais em que é fácil errar (salvar no lugar errado, esquecer de publicar, partir de um `dados.js` antigo).

O objetivo é **importar direto pelo site** e o painel publicado já mostrar os dados novos, sem salvar arquivo nem republicar.

## 2. Objetivos, não-objetivos e anti-objetivos

**Objetivos**
- Importar, remover e conferir importações pelo site, com o histórico guardado no Vercel.
- Painel online lê sempre o histórico atual.
- Toda gravação guarda uma cópia de segurança do histórico anterior, e dá para restaurar uma versão pelo próprio importador.
- O modo local (abrir os HTML do disco, `file://`) continua funcionando como hoje, com `dados.js`.

**Não-objetivos**
- Login, senha ou controle de acesso: decisão do usuário. Qualquer pessoa com o link pode importar, remover e restaurar.
- Banco de dados relacional ou relatórios novos.
- Mudar regras de cálculo, o validador ou o visual.

**Anti-objetivos** (seria falha mesmo funcionando)
- O arquivo do BI, ou qualquer dado de paciente (nome, endereço, nascimento, código em claro), sair do navegador. Só os totais por dia e as impressões digitais dos códigos vão para o servidor, que é o mesmo conteúdo do `dados.js` atual.
- Perder histórico sem volta: por remoção, importação errada ou duas pessoas gravando ao mesmo tempo.
- Quebrar o painel publicado durante a migração.

## 3. Restrições

- Hospedagem: Vercel, time `ericdepaulas-projects`, projeto `dados-de-atendimento-upa-zno` (plano Hobby).
- Código cliente continua em scripts clássicos com o namespace global `UPA`, sem bundler (precisa abrir via `file://`).
- Limite de corpo de requisição das Vercel Functions: 4,5 MB. Uma importação mensal (totais + impressões digitais) tem por volta de 300 KB.
- Histórico atual: cerca de 830 KB para 3 meses, crescendo cerca de 280 KB por mês.

## 4. Abordagens consideradas

| Abordagem | Prós | Contras | Decisão |
|---|---|---|---|
| **Vercel Blob + função no servidor** | Mudança mínima (o histórico continua sendo um único JSON); reaproveita `armazenamento.js` e `validador.js` no servidor; cabe no plano gratuito | Gravações simultâneas precisam de conferência de versão | **Escolhida pelo usuário** |
| Banco Postgres (Marketplace) | Consultas flexíveis no futuro | Reescrever a camada de dados; estrutura demais para cerca de 3 MB por ano | Descartada |
| Gravar `dados.js` num repositório Git e republicar | Histórico no Git | Exige GitHub; cerca de 1 min por atualização | Descartada |
| Global Config (Edge Config) | Leitura rápida | Limite de tamanho bem abaixo do histórico | Descartada |

## 5. Desenho

### 5.1 Armazenamento (Vercel Blob, store privado)
- Store **privado** conectado ao projeto (credenciais OIDC automáticas; nada de token no código).
- `historico/atual.json`: o histórico completo, no mesmo formato do `dados.js` (versão 2), em JSON puro.
- `historico/copias/AAAA-MM-DDTHH-mm-ss-sssZ.json`: cópia do histórico **antes** de cada gravação. Manter só as cópias dos **últimos 7 dias**: a cada gravação, apagar as mais antigas que isso (decisão do usuário, para não acumular arquivos no Vercel). A limpeza acontece nas gravações; sem gravações, nada é criado nem apagado.
- A "versão" do histórico é o ETag do `atual.json`.

### 5.2 API (Vercel Functions, Node, pasta `api/`)

> **Ajuste feito no planejamento:** as funções limitam a resposta a 4,5 MB e o histórico com impressões digitais passaria disso em cerca de 15 meses. Por isso `GET /api/historico` devolve `{ revisao, url }` com uma URL assinada temporária do Blob (o navegador baixa direto). O servidor grava `atual.json` (completo) e `painel.json` (sem códigos). A versão passa a ser o campo `dados.revisao`, e há `PUT /api/historico` para substituir o histórico inteiro (semeadura e "Carregar dados.js…"). Detalhes no plano `docs/superpowers/plans/2026-12-08-importacao-online.md`. A tabela abaixo é a versão original.

| Rota | Método | Faz |
|---|---|---|
| `/api/historico` | GET | Devolve `{ versao, dados }`. Com `?sem=codigos`, remove o campo `codigos` das importações (o painel não precisa e economiza cerca de 30% do tamanho). `Cache-Control: no-store`. |
| `/api/importacoes` | POST | Corpo `{ base, resultado }` (`resultado` = saída de `UPA.parser.processarLinhas`). Se `base` ≠ versão atual → **409** "o histórico mudou". Senão: grava a cópia, aplica `UPA.armazenamento.mesclar`, grava `atual.json` e devolve `{ versao, dados, removidas }`. |
| `/api/importacoes?id=N` | DELETE | Corpo/parâmetro `base`. Mesma conferência 409; grava a cópia, aplica `removerImportacao`, grava e devolve `{ versao, dados }`. |
| `/api/copias` | GET | Lista as cópias: data/hora, nº de importações e de atendimentos. |
| `/api/copias` | POST | Corpo `{ base, copia }`: restaura a cópia indicada (antes, guarda a atual como cópia; também conferido por `base`). |

- As funções carregam os módulos `js/core/config.js`, `util.js`, `validador.js`, `armazenamento.js` e `consulta.js` (eles se registram em `globalThis.UPA`), para que a mesclagem no servidor seja **o mesmo código** do navegador.
- Validação do corpo no servidor: estrutura mínima (`periodo.ini/fim` no formato `AAAA-MM-DD`, `dias` como objeto de agregados numéricos, `codigos` como lista de strings base36, `linhas` > 0) e tamanho máximo de 3 MB. Isso rejeita lixo, mas não substitui autenticação (que é um não-objetivo).
- Concorrência: conferência por `base` (ETag) na leitura feita imediatamente antes de gravar. A pequena janela entre ler e gravar é aceita (uso esperado: 1 pessoa, poucas vezes por mês) e é coberta pelas cópias de segurança.
- Se `atual.json` não existir, GET devolve histórico vazio com `versao: null`.

### 5.3 Cliente: uma "fonte de dados" com dois modos
`js/io/arquivo-dados.js` vira `js/io/fonte-dados.js` com a mesma interface usada pelas páginas, mais as operações novas:

- **Modo online** (página aberta por `http(s)` e `GET /api/historico` responde): carrega do servidor; gravar = `POST /api/importacoes`; remover = `DELETE`; cópias = `/api/copias`.
- **Modo local** (`file://` ou API indisponível): comportamento atual (carrega `dados.js`; gravar = salvar/baixar `dados.js`).
- O modo aparece no topo do importador ("Online: grava direto no site" ou "Local: grava o arquivo dados.js").

### 5.4 Importador online
- Ao abrir: carrega o histórico do servidor (com códigos, para o validador).
- Fluxo igual ao atual (escolher BI → prévia com conferência de duplicados → gravar), mas **"Gravar no site"** em vez de "Gravar e salvar dados.js". Depois de gravar, mostra o link do painel.
- **Remover** grava direto no servidor (com confirmação), sem a faixa "alterações não salvas".
- Erro 409: mensagem "Alguém atualizou o histórico enquanto você conferia. Recarreguei o histórico e refiz a conferência; confira e grave de novo." O importador recarrega e reprocessa o BI automaticamente, porque o arquivo ainda está na memória.
- Nova seção recolhida **"Cópias de segurança (últimos 7 dias)"**: lista as versões com botão "Restaurar" (com confirmação).
- Continua existindo "Baixar dados.js" (exportar o histórico atual), útil para uso local ou backup manual.

### 5.5 Painel online
- Carrega via `GET /api/historico?sem=codigos`. Se a API falhar, cai para `dados.js`, se existir.
- Nada mais muda no painel.

### 5.6 Migração
1. Criar o Blob store privado e conectá-lo ao projeto (`vercel blob create-store … --access private` + conectar).
2. Semear `historico/atual.json` com o conteúdo do `dados.js` atual (script único em `scripts/semear.js`, usando a mesma função de gravação).
3. Publicar. A partir daí, `dados.js` sai da publicação (`.vercelignore`) para não haver duas fontes no site; ele continua na pasta para o modo local.

### 5.7 Projeto
- `package.json` com dependência `@vercel/blob`; sem build (site estático + `api/`).
- `vercel.json` atual mantido (rota `/` → painel, `cleanUrls`), mais `no-store` para `/api/*`.
- Testes: `tests/executar.js` continua valendo para o núcleo; novos testes das funções da API com um Blob falso em memória (gravar, 409, cópias, limpeza das cópias com mais de 7 dias, restauração, validação do corpo).

## 6. Decisões do usuário
- Abordagem: Vercel Blob + função no servidor.
- Sem senha: qualquer pessoa com o link pode importar, remover e restaurar.
- Cópias de segurança só dos últimos 7 dias. Consequência aceita: um erro percebido depois de 7 dias não pode ser desfeito pelas cópias; o caminho é reimportar o BI do mês ou usar "Baixar dados.js" como backup manual.

## 7. Escolhas minhas (podem ser corrigidas)
- Store **privado** com leitura pela API, em vez de URL pública do Blob: controla cache e versão e evita uma segunda URL dos dados.
- Restaurar cópias pelo próprio importador (sem senha, como o resto).
- Painel não baixa as impressões digitais dos códigos (`?sem=codigos`).
- `dados.js` deixa de ser publicado no site após a migração; continua na pasta para o modo local.
- Conferência de versão por ETag com recarga e reprocessamento automáticos no 409.

## 8. Fica a cargo de quem constrói
- Nomes internos de funções e a organização exata dos arquivos em `api/`.
- Textos finais das mensagens, mantendo o tom dos atuais.
- Como reaproveitar os módulos de `js/core` dentro das funções (require com `globalThis` ou leitura via `vm`), desde que a mesclagem use o mesmo código do navegador.
