# Aprendizados: de onde vem o histórico e como migrá-lo

Registro do que descobrimos ao procurar a base histórica (30/12/2026). **Sem valores nem dados pessoais**:
este repositório é público. Os dados reais ficam em `dados-historicos/` (ignorada pelo git, só na máquina).

## Onde estão os dados
- **Produção do app original** (planilha do Bam, acessada pelo Apps Script dele): é a fonte de 2026.
  Não aparece no Drive da Evellyn. A única forma de ler é pelo app, logado como titular (ela está na allowlist `pessoas`).
- **"CONTROLE FINANCEIRO"** (planilha pré-app da Evellyn): só vai até dez/2025. **Não** é a base de 2026; não migrar.
- Planilhas "Dueto V2" e "Dueto TESTE": criadas vazias. Não têm histórico.
- Gmail e disco local: sem cópia da base. Não repetir a busca.
- O original não mudou desde a cópia que gerou a V2 (nada novo no repositório dele).

## Regra de ouro
O app original é **só leitura, pela tela**. Nenhum token, script ou escrita contra o backend dele.
Todo trabalho acontece neste repositório e nas planilhas da V2/teste.

## Como o app original apresenta os dados (base do extrator)
- Mês: `input[type=month]`. Trocar via setter nativo + eventos `input`/`change`.
- **A carga leva ~9 s.** Ler antes disso devolve o mês anterior (o cabeçalho já mostra o mês novo, o conteúdo não).
  O extrator espera "Carregando" sumir, o texto estabilizar e compara com o mês anterior.
- A página recarrega sozinha (atualização do PWA): gravar cada mês em disco ao terminar, não só em memória.
- Despesas (`li.row`): descrição + selo (`↻` recorrente, `n/m` parcela), valor, meta = data · categoria · conjunta|dono · pagou X.
- Receitas: `Pessoa · tipo`, valor, meta = origem · "conta pro share".
- Acerto: share do mês (`fechado` ou `preview`), pagamentos registrados.
- Investimentos não filtram por mês: lista de saldos + aportes/resgates.
- **Dados só existem a partir de jun/2026.** Jan–mai/2026 vêm vazios (não é falha da extração).
- Parcelas e recorrências já vêm geradas para 2027: extrair 2027 também, senão perde-se o que continua.

## Conferência que deu certo
Somar as linhas de cada mês e comparar com o total do cabeçalho da própria tela, e o ano com a Home.
Bateu ao centavo em todos os meses. Faça sempre antes de migrar.

## Limitações conhecidas
- **Orçamento:** a tela soma 5 categorias com limite em jul/2026 mas lista 4; uma não é visível. Completar à mão.
- **Auto-categorias:** não há tela. É inferida (descrição → categoria quando consistente). Descrições ambíguas ficam de fora.
- `scripts/historico/montar-origem.mjs` tem os meses de share fechado fixos (06 a 12/2026) e o orçamento só de julho

## Ferramentas (neste repo)
| Arquivo | Função |
|---|---|
| `scripts/historico/receptor-local.mjs` | recebe os JSON do console e grava em disco (127.0.0.1:8801) |
| `scripts/historico/extrair-no-navegador.js` | colar no console da aba logada do app original |
| `scripts/historico/montar-origem.mjs` | extração bruta → JSON da migração |
| `backend/migrar-historico.mjs` | migra 8 tabelas; dry-run por padrão; idempotente |
| `backend/subir-prod.mjs` | carga em produção V2 com travas e conferência |
| `docs/SUBIDA-PROD.md` | passo a passo |

## Estado em 30/12/2026
Histórico aplicado e conferido no ambiente de **teste** (2ª passada sem duplicar). Produção V2 ainda sem carga.
