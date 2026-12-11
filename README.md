# Painel de atendimentos da UPA

Painel web com os atendimentos de uma Unidade de Pronto Atendimento (UPA), montado a partir do BI exportado do sistema de gestão. Antes dele, os números do mês chegavam aos setores em planilhas montadas à mão. Agora quem é responsável importa o BI uma vez e todos os setores veem os mesmos indicadores no navegador, na hora, no computador ou no celular.

![Painel no tema claro](docs/imagens/painel-claro.png)

> Todas as imagens deste README usam **dados fictícios**, gerados por [`tests/visual/gerar-dados-ficticios.js`](tests/visual/gerar-dados-ficticios.js).

## O que o painel mostra

- **Indicadores do período:** total de atendimentos, média por dia e tempos médios de senha → classificação e de classificação → médico.
- **Gráficos:** média de atendimentos por mês, atendimentos por dia, classificação de risco, faixa etária, sexo, especialidade, cidade de residência e os 10 CIDs mais usados. Cada gráfico também pode ser visto como tabela.
- **Violência e saúde mental por mês:** abuso sexual, abandono e agressão contra a mulher, contra o homem e contra a criança, além dos atendimentos psiquiátricos.
- **Cidade de residência por mês:** cada cidade pelo nome, sem o grupo "Outros", com a quantidade e o % de cada mês e do total dos meses escolhidos. Meses importados antes desse recurso aparecem como "sem dado" até o BI ser importado de novo.
- **Filtros:** por mês, por todo o histórico ou por um período qualquer. Há também opção de impressão (ou PDF, em A4).
- **Exportar .xlsx:** baixa uma planilha do Excel com os números do período escolhido, uma aba por quadro (resumo, por dia, média mensal, classificação, faixa etária, sexo, especialidade, cidade, cidades por mês, todos os CIDs, tempos e violência/psiquiatria).
- **Tema claro e escuro**, com layout pensado primeiro para o celular.
- **Identidade visual da InSaúde** (OS gestora da UPA), seguindo o Manual da Marca: faixa com o título, o logo e os números principais (branca com o logo colorido no tema claro; Pantone 445 C com o logo branco no escuro; a trama da marca aparece de leve ao fundo), filtros numa barra logo acima dos gráficos e só a paleta da marca principal nos gráficos (sem as cores das sub-marcas). A classificação de risco mantém as cores do protocolo.

| Violência e saúde mental | No celular, tema escuro |
|---|---|
| ![Gráficos de vigilância](docs/imagens/vigilancia.png) | ![Painel no celular](docs/imagens/painel-celular-escuro.png) |

![Cidade de residência por mês](docs/imagens/cidades-por-mes.png)

## Como os dados chegam ao painel

```mermaid
flowchart LR
  BI[BI exportado do sistema<br/>.xlsx · .xls · .csv] -->|lido no navegador| I[Importador]
  I -->|só totais por dia| API[Funções /api]
  API --> B[(Vercel Blob<br/>privado)]
  B --> P[Painel]
```

1. A pessoa responsável abre o **importador** e arrasta o BI do mês.
2. O arquivo é lido **no próprio computador**. O importador calcula os totais por dia e mostra uma prévia, com notas que explicam cada número.
3. Ao gravar, só os totais vão para o servidor. O painel passa a mostrar os dados novos para todos.

![Importador no tema escuro](docs/imagens/importador-escuro.png)

### Privacidade

- O arquivo do BI **nunca sai do navegador**. Nome, endereço e data de nascimento não são gravados.
- O servidor recebe só contagens por dia (prioridade, cidade, sexo, idade, especialidade, CID) e somas de tempo.
- Do código de cada atendimento fica só uma impressão digital (hash), usada para barrar duplicados. Não é possível recuperar o código a partir dela.
- O histórico fica num Vercel Blob **privado**. Antes de cada gravação, a versão anterior é guardada por 7 dias como cópia de segurança.

### Proteções na importação

- **Duplicados:** cada atendimento entra uma vez só. O código é conferido contra o próprio arquivo e contra tudo o que já foi gravado.
- **Período sobreposto:** importar de novo um mês já gravado substitui a importação anterior.
- **Datas suspeitas:** se mais de 5% dos atendimentos (e pelo menos 30) caírem fora do período do relatório, o importador pede confirmação.
- **Gravação simultânea:** se duas pessoas gravarem ao mesmo tempo, a segunda recebe um aviso e o importador refaz a conferência.
- **Backup manual:** "Baixar histórico" salva um `.json` no computador, e "Abrir arquivo…" restaura esse backup.

## Regras de cálculo

| Regra | Como funciona |
|---|---|
| Dia do atendimento | Data do **Início Médico**. Sem ela, vale a data da senha; sem nenhuma das duas, o atendimento vai para o grupo "Sem data". |
| Fora do período | Atendimento com data fora do período do relatório conta no último (ou no primeiro) dia do período, para bater com o faturamento. |
| Média por dia | Atendimentos com dia ÷ dias que tiveram atendimento. O grupo "Sem data" fica de fora. |
| Tempos | Calculados pelos horários do BI: senha → início da classificação; fim da classificação → início médico. |
| Prioridade vermelha | A espera classificação → médico é fixada em 00:00:00, porque o paciente vai direto para a sala vermelha. |
| Tempos negativos | Entram como 0 e são contados à parte, na coluna "Negativos". |
| Faixas etárias | 0–12, 13–17, 18–59 e 60+ (ou 0–12, 13–59 e 60+). |

### Vigilância (CIDs)

O CID do atendimento entra na contagem se **começar** com um destes códigos. Pontos e espaços são ignorados, então `Y07.1` conta como `Y071`.

- **Violência** (abuso sexual, abandono e agressão):
  - `Y00`–`Y09`: agressões (inclui `Y07`, maus-tratos)
  - `R45.6`: violência física
  - `T74.x`: maus-tratos, abandono e abuso sexual
  - `Z61.4` e `Z61.6`: abuso de criança
  - por semelhança: `X85`–`X99` (demais agressões) e `Z04.4`/`Z04.5` (exame após estupro ou alegada agressão)
- **Psiquiatria:** `F41`, `F20`, `F43`, `F32`, `X6`.

Na violência, cada atendimento entra em **um único** grupo:

- **criança:** até 12 anos, de qualquer sexo;
- **mulher** ou **homem:** a partir de 13 anos, conforme o sexo.

As listas ficam em [`src/dominio/config.js`](src/dominio/config.js). A violência é contada no momento da importação, porque precisa da idade e do sexo de cada atendimento. Por isso, ao mudar `CIDS_VIOLENCIA`, suba também `VERSAO_VIOLENCIA`: o painel passa a pedir que os meses importados com a lista antiga sejam importados de novo.

## Arquitetura

JavaScript com **módulos ES nativos**, sem etapa de build: o código deste repositório é exatamente o que roda no site. O projeto é organizado em camadas, e cada uma só depende das que estão abaixo dela:

```mermaid
flowchart TD
  paginas[src/paginas<br/>painel · importador] --> interface[src/interface<br/>gráficos · componentes]
  paginas --> dados[src/dados<br/>API · planilha · backup]
  paginas --> dominio
  interface --> dominio
  dados --> dominio[src/dominio<br/>regras de negócio puras]
  api[api/<br/>funções da Vercel] --> dominio
```

O **domínio** não toca em tela nem em rede. Por isso os mesmos arquivos rodam no navegador, nas funções do servidor e nos testes.

```
├── painel.html / importador.html   páginas (cada uma carrega um único módulo)
├── src/
│   ├── dominio/      config (CIDs, faixas, colunas do BI) · util · parser · validador
│   │                 · notas · historico · consulta · exportacao (abas do .xlsx)
│   ├── dados/        api (fala com /api) · planilha (lê o BI e gera o .xlsx) · backup (.json)
│   ├── interface/    dom (formatação e HTML) · graficos (Chart.js)
│   └── paginas/      painel.js · importador.js
├── api/              historico · importacoes · copias  (+ _lib: serviço, repositório, Blob)
├── assets/
│   ├── css/          base (paleta da marca, claro/escuro) · componentes · páginas
│   ├── img/          logo e trama da InSaúde
│   ├── js/tema.js    tema claro/escuro (script comum, roda antes de a página desenhar)
│   └── vendor/       Chart.js e SheetJS, sem alterações
├── tests/            dominio · dados · api · imports (node:test)
└── docs/             especificações, planos e imagens
```

### API

| Rota | Métodos | O que faz |
|---|---|---|
| `/api/historico` | `GET`, `PUT` | Link de leitura do histórico; substituir o histórico inteiro |
| `/api/importacoes` | `POST`, `DELETE` | Gravar uma importação; remover uma importação |
| `/api/copias` | `GET`, `POST` | Listar as cópias de segurança; restaurar uma cópia |

Toda escrita envia a revisão que foi lida. Se o histórico mudou nesse meio-tempo, o servidor responde `409` e nada é gravado.

## Como rodar

Requisitos: Node.js 24 e a [Vercel CLI](https://vercel.com/docs/cli).

```bash
npm install
npx vercel dev   # páginas e API em http://localhost:3000
npm test         # todos os testes (node --test)
```

Para publicar: `npx vercel deploy --prod`. O projeto precisa estar ligado a um Vercel Blob privado.

Para gerar de novo os dados fictícios das imagens: `node tests/visual/gerar-dados-ficticios.js`.

### Onde mexer

- **Novo indicador:** ler a coluna em `src/dominio/parser.js`, somar em `src/dominio/consulta.js` e mostrar em `src/paginas/painel.js`.
- **Nova lista de CIDs ou faixa etária:** `src/dominio/config.js`.
- **Nova operação no servidor:** regra em `api/_lib/servico.js`, rota em `api/` e chamada em `src/dados/api.js`.

## Tecnologias

JavaScript (ESM) · [Chart.js](https://www.chartjs.org/) · [SheetJS](https://sheetjs.com/) · Vercel Functions (Node.js) · Vercel Blob · `node:test`
