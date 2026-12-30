# Importar fatura: escolher a data dos lançamentos (design curto)

Status: aprovado pelo usuário em 2026-12-30.

## Intenção
Hoje todo lançamento importado recebe `AAAA-MM-01` do mês selecionado, e o usuário edita linha a linha para chegar à data real. Quer escolher **uma vez**, na importação, entre "mês selecionado" e "data da compra na fatura", editando o mínimo depois.

## Objetivos / não objetivos
- Objetivo: uma escolha global na tela de revisão que reaplica a data de todas as linhas, sem reenviar o PDF.
- Não objetivo: mudar parsers, schema, backend ou a edição de data por linha (continua existindo).
- Anti-objetivo: parcelas geradas em meses já passados.

## Aproximações consideradas
1. **Só frontend, escolha global na revisão (escolhida).** Sem deploy no Apps Script.
2. Escolha antes do upload: obriga reenviar o PDF para trocar de ideia.
3. Data por linha manual: é o que o usuário quer evitar.

## Regras
- Modo `mes` (padrão): `data = ${competencia}-01`, como hoje.
- Modo `compra`:
  - À vista: `data = tx.data_compra`.
  - Parcela N/M: `data = data_compra + (N − 1) meses`, mesmo dia, com clamp para o último dia de meses curtos (31 → 28/29/30). Ex.: `24 NOV … Parcela 4/4` → 24/02. As parcelas futuras que o backend gera já mantêm o dia.
  - Sem `data_compra` (`''`): cai em `${competencia}-01`.
- A `competencia` do lançamento continua `data.slice(0,7)`, então no modo `compra` o mês segue a data.
- Dedupe: busca lançamentos de todos os meses cobertos pelas datas calculadas (união, sem repetir), não só o mês selecionado e o anterior.

## Implementação
- Função pura `calcularDataLinha(modo, competencia, tx)` em `lib/` (com testes: virada de ano, dia 31, parcela 1/N e N/N, sem data).
- `LineState` guarda `data_compra` e `parcela` do parser para permitir recalcular; nova action `SET_DATE_MODE` no `importarReducer` reaplica as datas e refaz o dedupe.
- Controle (dois botões de rádio) na tela de revisão de `Importar.tsx`.

## Fora do escopo desta entrega
Seleção múltipla de lançamentos (edição e exclusão em massa): especificada à parte.
