# Resumo quinzenal por e-mail Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Nos dias 1 e 16 às 8h, o backend manda por e-mail à Evellyn e ao Bam o resumo financeiro da quinzena, com comentário escrito pelo Gemini.

**Architecture:** Um módulo novo `backend/09_Resumo.gs` no Apps Script (mesmo namespace global dos outros). Números calculados em JS puro a partir de `readAll_('lancamentos'|'receitas'|'pessoas')`. O Gemini só recebe o JSON pronto e devolve texto; qualquer falha dele vira `null` e o e-mail sai só com números. Gatilho diário às 8h; a função decide se hoje é dia 1 ou 16.

**Tech Stack:** Google Apps Script (V8), `MailApp`, `UrlFetchApp`, `PropertiesService`; testes offline em Node (`vm`) no estilo de `backend/test-series.mjs`.

**Spec:** `docs/superpowers/specs/2026-12-30-resumo-quinzenal-email-design.md`

## Global Constraints

- Envio nos dias 1 e 16, às 8h, fuso `America/Sao_Paulo` (já no `appsscript.json`). Dia 1 cobre 16–fim do mês anterior; dia 16 cobre 1–15.
- Destinatários: `email` não vazio da tabela `pessoas`; se só um existir, vai só para ele; se nenhum, não envia e registra no log.
- O Gemini nunca calcula nem inventa valores; recebe só o resumo já calculado. Falha do Gemini não impede o e-mail.
- Chave da API em propriedade de script `GEMINI_API_KEY`; nunca no código, repositório ou log. Modelo em `GEMINI_MODEL` (padrão `gemini-3.5-flash-lite`).
- Não alterar `PUBLIC_ACTIONS` (nenhuma action nova exposta na web).
- Receitas só existem por mês (`competencia`); o e-mail mostra receitas, despesas e saldo **do mês**, e despesas e categorias **da quinzena**.
- Sem commit de dados reais nem de chaves (repositório é público).

## Review Focus

- Quinzena sem nenhum lançamento: total 0, `topCategorias` vazio, e-mail sai normalmente.
- Quinzena anterior com total 0: `variacaoPct` é `null` (sem divisão por zero) e o e-mail não mostra percentual.
- Dia 1 de janeiro: período é 16–31/dez do ano anterior e `competencia` é `AAAA-12` do ano anterior. Dia 1 de março cobre 16–28 (ou 29) de fevereiro.
- Gemini devolve erro HTTP, JSON sem `candidates`, texto vazio ou bloqueio de segurança: comentário `null`, e-mail enviado.
- `descricao`/categoria com `<`, `&` ou aspas: o HTML do e-mail escapa.
- `GEMINI_API_KEY` ausente: não chama a rede, comentário `null`.

---

### Task 1: Período e cálculo do resumo

**Files:**
- Create: `backend/09_Resumo.gs`
- Create: `backend/test-resumo.mjs`

**Interfaces:**
- Produces:
  - `periodoQuinzena_(hoje: string 'YYYY-MM-DD') -> null | {ini, fim, iniAnt, fimAnt: string 'YYYY-MM-DD', competencia: 'YYYY-MM'}` — `null` se o dia não for 1 nem 16. `competencia` é o mês de `fim`.
  - `calcularResumoQuinzena_(periodo) -> {ini, fim, competencia, despesasQuinzena: number, despesasQuinzenaAnterior: number, variacaoPct: number|null, topCategorias: Array<{categoria: string, valor: number}>, receitasMes: number, despesasMes: number, saldoMes: number}` — lê via `readAll_`. `topCategorias` tem até 5 itens, ordem decrescente de valor. `variacaoPct` é arredondado a inteiro. `despesasMes` soma lançamentos com `data` de `AAAA-MM-01` até `fim`.

- [ ] **Step 1: Criar `backend/test-resumo.mjs`** com o mesmo harness de `backend/test-series.mjs` (planilha simulada em memória, `vm`), carregando `00_Config`, `01_Schema`, `02_Sheets`, `09_Resumo`. Adicionar um helper `semear(tabela, linhas)` que grava linhas (objetos) na aba simulada usando o header de `SCHEMA[tabela].columns`.

- [ ] **Step 2: Escrever os testes que falham** (saída: lista de casos e `OK`/`FALHOU`, exit code 1 se algum falhar):
  - `periodoQuinzena_('2026-12-16')` → `{ini:'2026-12-01', fim:'2026-12-15', iniAnt:'2026-11-16', fimAnt:'2026-11-30', competencia:'2026-12'}`
  - `periodoQuinzena_('2026-12-01')` → `{ini:'2026-11-16', fim:'2026-11-30', iniAnt:'2026-11-01', fimAnt:'2026-11-15', competencia:'2026-11'}`
  - `periodoQuinzena_('2027-01-01')` → `ini:'2026-12-16'`, `fim:'2026-12-31'`, `competencia:'2026-12'`
  - `periodoQuinzena_('2027-03-01')` → `ini:'2027-02-16'`, `fim:'2027-02-28'`; `periodoQuinzena_('2028-03-01').fim === '2028-02-29'`
  - `periodoQuinzena_('2026-12-10') === null`
  - `calcularResumoQuinzena_` com lançamentos semeados (Mercado 100 e 50 na quinzena, Lazer 30, Mercado 90 na anterior, um lançamento fora de ambas) e receitas do mês: `despesasQuinzena === 180`, `despesasQuinzenaAnterior === 90`, `variacaoPct === 100`, `topCategorias[0]` é `{categoria:'Mercado', valor:150}`, `saldoMes === receitasMes - despesasMes`.
  - Quinzena sem lançamentos: `despesasQuinzena === 0`, `topCategorias` vazio.
  - Anterior com total 0 e atual > 0: `variacaoPct === null`.
  - Mais de 5 categorias: `topCategorias.length === 5`.

- [ ] **Step 3: Rodar `node backend/test-resumo.mjs`** e confirmar que falha (funções não definidas).

- [ ] **Step 4: Implementar `periodoQuinzena_` e `calcularResumoQuinzena_` em `backend/09_Resumo.gs`.** Trabalhar só com strings `YYYY-MM-DD` e `Date.UTC` para achar o último dia do mês (sem depender do fuso). Filtrar por comparação de strings em `data`. Arredondar valores monetários a 2 casas.

- [ ] **Step 5: Rodar `node backend/test-resumo.mjs`** e confirmar todos os casos `OK`.

- [ ] **Step 6: Commit** (`git add backend/09_Resumo.gs backend/test-resumo.mjs`; mensagem "resumo quinzenal: período e cálculo").

### Task 2: Gemini, e-mail e envio

**Files:**
- Modify: `backend/09_Resumo.gs`
- Modify: `backend/test-resumo.mjs`

**Interfaces:**
- Consumes: `periodoQuinzena_`, `calcularResumoQuinzena_` (Task 1).
- Produces:
  - `comentarGemini_(resumo) -> string|null` — lê `GEMINI_API_KEY` e `GEMINI_MODEL` de `PropertiesService.getScriptProperties()`; `UrlFetchApp.fetch` em `https://generativelanguage.googleapis.com/v1beta/models/<modelo>:generateContent` com a chave no header `x-goog-api-key` (nunca na URL); `muteHttpExceptions: true`; 1 retry em erro 5xx ou exceção; qualquer outra falha devolve `null`.
  - `montarEmailResumo_(resumo, comentario: string|null) -> {assunto: string, html: string}` — assunto `Dueto · resumo <ini> a <fim>` com datas `DD/MM`; HTML com números formatados em R$ pt-BR, variação só se `variacaoPct !== null`, e bloco do comentário só se houver. Escapa `& < > "` em todo texto vindo da planilha ou do Gemini.
  - `enviarResumoQuinzenal_(hoje: string, opts?: {apenasPara?: string}) -> {enviado: boolean, motivo?: string, destinatarios?: string[]}` — `motivo` `'fora_do_dia'` quando `periodoQuinzena_` é `null`, `'sem_destinatarios'` quando não há e-mail. Envia com `MailApp.sendEmail({to, subject, htmlBody})`, um único envio com os destinatários separados por vírgula.
  - `enviarResumoQuinzenal()` — entrada do gatilho: calcula a data de hoje com `Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd')` e chama `enviarResumoQuinzenal_(hoje)`.
  - `enviarResumoTeste()` — chama `enviarResumoQuinzenal_` com o dia 16 do mês atual e `apenasPara: Session.getActiveUser().getEmail()`, para ensaio manual no editor.

- [ ] **Step 1: Estender o harness de `test-resumo.mjs`** com mocks: `PropertiesService.getScriptProperties().getProperty(k)` (objeto editável pelo teste), `UrlFetchApp.fetch` (grava chamadas, devolve resposta configurável com `getResponseCode()` e `getContentText()`), `MailApp.sendEmail` (grava chamadas), `Utilities.formatDate` real o bastante para `yyyy-MM-dd`.

- [ ] **Step 2: Escrever os testes que falham:**
  - `comentarGemini_` com resposta 200 `{"candidates":[{"content":{"parts":[{"text":"Gastaram mais em Mercado."}]}}]}` devolve `'Gastaram mais em Mercado.'`; o header `x-goog-api-key` tem a chave e a URL **não** contém a chave.
  - Sem `GEMINI_API_KEY`: devolve `null` e `UrlFetchApp.fetch` não é chamado.
  - Resposta 500 duas vezes: `null` e exatamente 2 chamadas. Resposta 200 sem `candidates`, ou com `text` vazio: `null` e 1 chamada.
  - O corpo enviado ao Gemini contém os valores do resumo e não contém e-mails nem descrições de lançamentos.
  - `montarEmailResumo_` com categoria `A<b>&"x` não contém `<b>` cru; com `variacaoPct: null` não contém `%`; com `comentario: null` não contém o marcador do bloco de comentário.
  - `enviarResumoQuinzenal_('2026-12-10')` → `{enviado:false, motivo:'fora_do_dia'}` e nenhum `sendEmail`.
  - Pessoas com os dois e-mails: um `sendEmail` com `to` contendo os dois. Só um e-mail: `to` com um. Nenhum: `{enviado:false, motivo:'sem_destinatarios'}`.
  - Gemini falhando (retorno `null`): `sendEmail` ainda chamado.
  - `apenasPara: 'x@y.com'`: `to === 'x@y.com'` mesmo com pessoas cadastradas.

- [ ] **Step 3: Rodar `node backend/test-resumo.mjs`** e confirmar que falha.

- [ ] **Step 4: Implementar** as quatro funções acima em `backend/09_Resumo.gs`. O prompt do Gemini (decisão do construtor, em pt-BR): "3 a 5 frases, tom leve entre casal, usar somente os números fornecidos, não inventar valores, sem listas". Montar o HTML com tabela simples e estilos inline. Registrar falhas do Gemini com `console.log` (código HTTP apenas; nunca a chave nem o corpo do resumo).

- [ ] **Step 5: Rodar `node backend/test-resumo.mjs`** e confirmar todos `OK`.

- [ ] **Step 6: Commit** (mensagem "resumo quinzenal: gemini, e-mail e envio").

### Task 3: Gatilho, documentação e subida

**Files:**
- Modify: `backend/09_Resumo.gs`
- Modify: `backend/test-resumo.mjs`
- Modify: `backend/00_Config.gs` (só o comentário do mapa de módulos: acrescentar a linha `09_Resumo.gs`)
- Modify: `docs/AMBIENTES.md`

**Interfaces:**
- Consumes: `enviarResumoQuinzenal` (Task 2).
- Produces: `instalarGatilhoResumo() -> void` — remove gatilhos existentes da função `enviarResumoQuinzenal` e cria um gatilho de tempo diário às 8h (`ScriptApp.newTrigger('enviarResumoQuinzenal').timeBased().everyDays(1).atHour(8).create()`). Idempotente: rodar duas vezes deixa um só gatilho.

- [ ] **Step 1: Escrever o teste que falha:** com mock de `ScriptApp` (`getProjectTriggers`, `deleteTrigger`, `newTrigger` encadeável), rodar `instalarGatilhoResumo()` duas vezes e afirmar que ao final há exatamente 1 gatilho para `enviarResumoQuinzenal` e que ele foi configurado com `atHour(8)`.

- [ ] **Step 2: Rodar o teste** e confirmar que falha.

- [ ] **Step 3: Implementar `instalarGatilhoResumo()`** em `backend/09_Resumo.gs` e acrescentar o módulo ao mapa em `backend/00_Config.gs`.

- [ ] **Step 4: Rodar `node backend/test-resumo.mjs` e `node backend/test-series.mjs`** e confirmar tudo `OK` (o segundo prova que nada anterior quebrou).

- [ ] **Step 5: Documentar em `docs/AMBIENTES.md`** (seção Backend, curta): como configurar `GEMINI_API_KEY` (Propriedades do script, chave do Google AI Studio), rodar `instalarGatilhoResumo` uma vez, autorizar os escopos de e-mail e de requisições externas na primeira execução, e testar com `enviarResumoTeste`. Incluir o aviso de privacidade do plano gratuito do Gemini.

- [ ] **Step 6: Commit** (mensagem "resumo quinzenal: gatilho e documentação").

### Task 4: Subida no teste e na V2 (manual, com a Evellyn)

Passos de operação, sem código novo. Cada um precisa de ação da Evellyn no Apps Script (login dela); não executar sem ela.

- [ ] **Step 1:** Publicar `backend/*.gs` no Apps Script de teste (fluxo de `AMBIENTES.md`, seção Backend) e configurar `GEMINI_API_KEY` ali.
- [ ] **Step 2:** No editor do Apps Script de teste, rodar `enviarResumoTeste`, aceitar as autorizações e conferir o e-mail recebido (números batem com a planilha de teste; comentário aparece; sem chave o e-mail sai só com números).
- [ ] **Step 3:** Repetir 1 e 2 no Apps Script da V2 (`.ambiente-prod/deploy`) e rodar `instalarGatilhoResumo` ali. Antes, confirmar que `pessoas.email` da Evellyn está preenchido (o do Bam, quando estiver).
- [ ] **Step 4:** Anotar na documentação a data da ativação e a primeira execução esperada (dia 1 ou 16 seguinte).

## Self-review (feito)

- Cobertura do spec: período dias 1/16 (T1), destinatários e fallback (T2), Gemini sem inventar números e sem derrubar o e-mail (T2), chave em propriedade (T2), gatilho 8h (T3), rollout teste→V2 (T4), aviso de privacidade (T3 step 5). Receitas por mês: decisão registrada no spec e nas restrições.
- Nomes consistentes: `periodoQuinzena_`, `calcularResumoQuinzena_`, `comentarGemini_`, `montarEmailResumo_`, `enviarResumoQuinzenal_`, `enviarResumoQuinzenal`, `enviarResumoTeste`, `instalarGatilhoResumo`.
- Premissa a conferir na execução: `lancamentos.valor` é positivo para despesas (o schema só valida número).
