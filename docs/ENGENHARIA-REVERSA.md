# Dueto: engenharia reversa

Data: 30/12/2026. Base: commit `4654a97` (último push em produção: 15/06/2026).

**Como foi feito:** leitura do código e da documentação do repositório, build e typecheck da cópia, e simulação do backend em memória para três comportamentos da seção 8.
**O que não foi visto:** o app de produção logado, a planilha real e o Apps Script publicado. O código publicado no Google pode ser diferente do que está no repositório.

---

## 1. Produto

PWA de finanças para um casal (Bam e Evellyn), em pt-BR, com custo zero.

| Pergunta do casal | Onde o app responde |
|---|---|
| Quanto gastamos e em quê? | Home, Despesas |
| Ficamos dentro do planejado? | Orçamento |
| Quem deve quanto a quem? | Acerto |
| Como vamos estar nos próximos meses? | Home, Previsão de caixa |
| Quanto temos investido e quanto rendeu? | Investimentos |

**Conceitos centrais**

- **Competência:** o mês de referência (`AAAA-MM`). O seletor no topo vale para todas as telas.
- **Individual e conjunta:** despesa individual tem um `dono`. Conjunta é rateada.
- **Pagador:** quem pagou. Pode ser diferente do dono.
- **Share:** proporção de cada um nas conjuntas, pela renda acumulada no ano.
- **Série:** lançamento parcelado (N meses) ou recorrente (sem fim).

**Fora de escopo por decisão registrada** (`docs/BACKLOG.md`): integração bancária, saldo de conta corrente, controle de dívidas separado, parser Santander, e-mail semanal, relatório de IRPF, cotação automática, multi-moeda, carteira ideal.

---

## 2. Processos do usuário

### 2.1 Entrar
Botão do Google → token válido por 1h, guardado em `sessionStorage` → o backend confere o e-mail na aba `pessoas`. Ao abrir, o app também manda estender as séries recorrentes.

### 2.2 Ciclo mensal
1. Registrar **receitas** (quem, tipo, valor, "conta para o share").
2. Definir **orçamento** por categoria (pode copiar o mês anterior).
3. Lançar **despesas** à mão ou importar a fatura.
4. Conferir a **Home**.
5. No **Acerto**, ver quem deve, "Marcar como pago" e "Fechar mês" para congelar o share.
6. Atualizar **saldos e aportes** em Investimentos.

### 2.3 Importar fatura
1. Escolher o banco ou deixar detectar (Itaú, Nubank, Mercado Pago).
2. O PDF é lido no próprio aparelho.
3. Pagador e dono vêm do **titular da fatura**; tipo vem "individual".
4. A **data de cada linha vira o vencimento da fatura**, não a data da compra (regime de caixa).
5. A categoria é sugerida pelo histórico.
6. Linhas com mesma data e valor de um lançamento existente vêm desmarcadas.
7. Parcela "3/12" vira série com as 10 restantes.
8. O usuário revisa e salva.

### 2.4 Editar ou excluir série
O app pergunta "só esta" ou "esta + futuras". Também converte entre única, parcelada e recorrente, apagando dali para a frente e recriando.

---

## 3. Arquitetura

```
Celular / navegador
  React 18 + Vite + TypeScript (PWA no GitHub Pages)
  PDF lido com pdfjs, gráficos com Recharts
        │  HTTPS, corpo text/plain (evita preflight CORS)
        │  id_token do Google em cada chamada
        ▼
Google Apps Script (Web App: executa como o dono, acesso anônimo)
  autenticação → roteador → LockService nas escritas
        ▼
Google Sheets (10 abas = 10 tabelas)
```

Deploy: push em `main` → GitHub Actions → Pages. O backend é **publicado à mão** (copiar e colar os `.gs` e criar nova versão), então repositório e produção podem divergir.

### Frontend (`frontend/src`)

| Camada | Arquivos principais |
|---|---|
| Casca | `App.tsx` (login, competência, filtros, abas, rotas por hash) |
| Telas | `pages/`: Dashboard, Despesas, Receitas, Orcamento, Acerto, Investimentos, Importar |
| Regras | `lib/rateio.ts`, `hooks/useCashflowProjection.ts`, `hooks/useInvestimentoInsights.ts`, `hooks/useAutoCategorias.ts` |
| Importação | `lib/parsers/` (extração, registro e um parser por banco) |
| Padrões reutilizáveis | `useCrudForm`, `useDialog`, `EntityList`, `InvestRowList` |
| API | `api/client.ts` (1 nova tentativa em falha transitória, sem cache HTTP) |

Não há gerenciador de estado global nem cache de dados: cada tela busca o que precisa ao abrir.

### Backend (`backend/`)

| Arquivo | Papel |
|---|---|
| `00_Config` | ações permitidas, horizonte de 24 meses |
| `01_Schema` | tabelas, colunas e validações |
| `02_Sheets` | leitura, escrita e criação automática de colunas novas |
| `03_Main` | roteador e lock |
| `04_Crud` | list, get, create, update, delete, batch_create (máx. 500) |
| `05_Series` | parceladas e recorrentes |
| `06_Share` | cálculo, fechamento e reabertura |
| `07_InitSchema` | cria abas, pessoas e categorias |
| `08_Auth` | valida o token (cache de 5 min) ou o `service_token` dos scripts |

---

## 4. Dados

| Aba | Colunas | Observações |
|---|---|---|
| `pessoas` | id, nome, cor, email | o e-mail é a lista de acesso |
| `categorias` | id, nome, grupo | seed: 16 de despesa, 3 de receita; editadas direto na planilha |
| `receitas` | id, competencia, pessoa, tipo, origem, valor, conta_para_share, serie_id, serie_tipo, parcela_num, parcela_total | tipo: salario, bonus, promocao, outro |
| `lancamentos` | id, data, competencia, descricao, categoria, valor, pagador, tipo, dono, + 4 de série | individual exige dono; conjunta proíbe |
| `investimentos_saldos` | id, data, titular, instituicao, ativo, valor_saldo | titular pode ser `conjunto` |
| `investimentos_movimentos` | id, data, titular, instituicao, ativo, tipo, valor | aporte ou resgate |
| `share_mensal` | id, competencia, pessoa, share, fechado_em | existir linha = mês fechado |
| `orcamento` | id, competencia, categoria, limite | |
| `auto_categorias` | id, substring, categoria, hits | aprendizado do import e do form |
| `acertos_pagos` | id, data, competencia, de, para, valor, descricao | |

**Relações por texto, não por id:** `categoria` guarda o nome; ativos são ligados por `titular|instituicao|ativo`. Renomear na planilha quebra o histórico.
**Nomes fixos no código:** "Bam" e "Evellyn" aparecem no schema, nos tipos, no share, no acerto, nos gráficos e na detecção de titular. Trocar ou incluir pessoa exige mexer em vários arquivos.

---

## 5. API

Uma única URL, com `action`. `ping` é aberta; o resto exige autenticação.

`whoami`, `list`, `get`, `create`, `update`, `delete`, `batch_create`, `create_serie`, `extend_recorrentes`, `update_serie_forward`, `delete_serie_forward`, `share`, `close_share`, `reopen_share`.

`list` filtra por igualdade exata de coluna. Cada chamada lê a aba inteira.

---

## 6. Regras de cálculo

**Share:** `renda da pessoa de janeiro até o mês ÷ renda do casal no mesmo período`, só com `conta_para_share`. Sem renda: 50/50. Reinicia em janeiro. Mês fechado usa o valor congelado.

**Peso da despesa com filtro de pessoa:** individual conta 100% para o dono e 0% para o outro. Conjunta conta pelo share (ou 100% com o rateio desligado; 50% se o share não carregou).

**Acerto:** só conjuntas do mês. `saldo = pago − devido ± pagamentos registrados`. O centavo que sobra fica com o pagador. O saldo não passa para o mês seguinte.

**Orçamento:** gasto pelo valor cheio; ignora os filtros de pessoa. Amarelo a partir de 80%, vermelho acima do limite.

**Previsão de caixa:** 6 meses a partir do mês seguinte ao selecionado, só com o que está cadastrado. Saldo inicial digitado e guardado no aparelho (`localStorage`). Share atual aplicado a todos os meses.

**Investimentos (12 meses):** `rendimento = saldo final − saldo inicial − aportes + resgates`; `rentabilidade = rendimento ÷ (saldo inicial + aportes)`.

**Auto-categoria:** aprende uma palavra de 4+ letras da descrição; vence a de mais usos; conflito não sobrescreve.

---

## 7. Segurança e privacidade

- Acesso por login Google + lista de e-mails; recusa tudo se o `OAUTH_CLIENT_ID` não estiver configurado.
- Quem entra pode ler e alterar tudo, inclusive dados individuais do outro. O filtro de pessoa é só visual.
- Leituras (GET) levam o `id_token` na URL, o que pode deixá-lo em históricos e logs.
- O `service_token`, se configurado, dá acesso total e não expira.
- O PDF não sai do aparelho; as linhas salvas (descrição e valor) vão para a planilha.
- O repositório original é **público** e traz os nomes do casal. A busca no histórico por e-mail, URL de API e Client ID só achou um e-mail de exemplo na documentação.

---

## 8. Problemas encontrados

> **Status na cópia (Dueto):** todos os 10 itens abaixo foram corrigidos. #1–#3 em `faf743a` (testes `backend/test-series.mjs`); #4–#10 no commit seguinte (testes `frontend/scripts/test-lib.mjs`). #10 foi mitigado (cache de share + 3 chamadas por vez), sem endpoint novo: as listas completas ainda são baixadas. Produção não foi alterada.

### Confirmados em simulação do backend (código real, planilha em memória)

| # | Problema | Efeito | Onde |
|---|---|---|---|
| 1 | **Recorrente excluída com "esta + futuras" volta** no próximo acesso, porque as linhas passadas continuam marcadas como recorrentes e a extensão automática as clona | Assinatura cancelada reaparece. Pela mesma lógica, converter recorrente em única deve duplicar lançamentos | `05_Series.gs`, `deleteSerieForward_` e `extendRecorrentesForTable_` |
| 2 | **Mudar a data numa série com "esta + futuras" é ignorado**, inclusive na linha editada | A tela aceita e a data não muda, sem aviso | `updateSerieForward_` |
| 3 | **Parcelas importadas repetem o número** "(3/5)" em todos os meses | Histórico enganoso | `Importar.tsx` (descrição) e `createSerie_` |

### Deduzidos da leitura do código (ainda não reproduzidos)

| # | Problema | Efeito |
|---|---|---|
| 4 | Parcela já criada pela série pode entrar de novo na fatura seguinte, se o vencimento cair em outro dia | Despesa em dobro |
| 5 | Saldo de investimento igual a zero é recusado pelo formulário | Ativo resgatado segue no patrimônio |
| 6 | Ativo sem saldo anterior à janela e sem aporte registrado conta como rendimento | Rentabilidade inflada |
| 7 | "Marcar como pago" não aceita `1.234,56` | "Valor inválido" para quem digita com ponto de milhar |
| 8 | Despesa individual paga pelo outro não entra no Acerto | Dívida invisível |
| 9 | Aviso de duplicada diz "data + valor + descrição", mas compara só data e valor | Usuário confia numa checagem que não existe |
| 10 | Home pede o share mês a mês e listas inteiras | Lentidão crescente com o histórico |

**Testes:** não há testes automatizados de interface nem CI de testes. Os scripts em `backend/*.mjs` rodam contra um backend real e **apagam dados** (`cleanup.mjs`). Nunca apontar para produção.

---

## 9. Ambiente de desenvolvimento isolado

| Item | Situação |
|---|---|
| Código | copiado: `Dueto/app`, com histórico |
| GitHub | `EvellynMartins/dueto`, privado, Actions desligado |
| Produção | remoto `prod` só para leitura (push desativado) |
| Banco, API e login de teste | **ainda não existem** |

Para rodar de verdade é preciso criar, na sua conta Google:
1. Uma planilha nova (de teste).
2. Um Apps Script com os `.gs` e publicação como Web App.
3. Um OAuth Client ID com origem `http://localhost:5173`.
4. `frontend/.env.local` com essas duas informações.

Passo a passo em `docs/SETUP.md`. **Não usar a URL da API de produção no `.env.local`:** a cópia do código não protege os dados.

Para publicar uma versão de teste na web: o GitHub Pages em repositório privado exige plano pago; as opções são tornar o repositório público ou usar outra hospedagem.

---

## 10. Próximos passos sugeridos

1. Montar o ambiente de teste (seção 9).
2. Corrigir os problemas 1, 4 e 2, que afetam valores.
3. Criar testes das regras de série, share e acerto.
4. Retomar o backlog: A9 (comparação mês a mês), A11 (notificações), dedup com descrição, split manual.

## 11. Skills que podem ajudar

Consulta feita pelos índices das pastas locais e pela lista de skills da sessão. O catálogo local é voltado a marketing e e-commerce; ajuda pouco aqui.

| Uso | Skill |
|---|---|
| Corrigir os bugs | `superpowers:systematic-debugging`, `superpowers:test-driven-development` |
| Desenhar features | `superpowers:brainstorming`, `product-management:write-spec` |
| Testes | `engineering:testing-strategy` |
| Telas | `design:design-critique`, `design:accessibility-review` |
| Dados e LGPD (catálogo local) | `hub-127-database-modeling-schema`, `hub-092-lgpd-compliance-checklist` |
