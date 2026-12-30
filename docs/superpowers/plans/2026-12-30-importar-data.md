# Importar fatura: escolher a data dos lançamentos — Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Na revisão da fatura, o usuário escolhe uma vez entre "mês selecionado (dia 1º)" e "data da compra", e todas as linhas são datadas de acordo.

**Architecture:** Regra de data numa função pura (`lib/dataImportacao.ts`), testada em `scripts/test-lib.mjs`. O modo vive no `importarReducer` (nova action `SET_DATE_MODE` que recalcula as datas das linhas). `Importar.tsx` ganha o controle e refaz a checagem de duplicadas nos meses cobertos. Só frontend, sem mudança de schema ou backend.

**Tech Stack:** React 18 + TypeScript estrito, Vite. Testes: `node frontend/scripts/test-lib.mjs` (Node ≥ 22.18, importa `.ts` direto).

**Spec:** `docs/superpowers/specs/2026-12-30-importar-data-design.md`

## Global Constraints

- Datas sempre `YYYY-MM-DD`; competência `YYYY-MM` (AGENTS.md).
- Padrão do modo é `'mes'` (`${competencia}-01`), igual ao comportamento de hoje.
- Modo `'compra'`: à vista = `data_compra`; parcela N/M = `data_compra` + (N − 1) meses, mesmo dia, com clamp para o último dia de meses curtos; sem `data_compra` = `${competencia}-01`.
- A `competencia` do lançamento continua `data.slice(0,7)` (não mexer em `salvar`).
- Parsers, schema e backend não mudam. Sem `any`; comentários só para o "porquê".
- Import de runtime dentro de `importarReducer.ts` usa extensão `.ts` (`tsconfig` tem `allowImportingTsExtensions`) para o teste em Node conseguir carregá-lo.
- Commits por caminho (`git commit -- <paths>`): o `AGENTS.md` já tem alteração não commitada do usuário e não entra nos commits.

## Review Focus

1. Linha sem `data_compra` (`''`) no modo `compra` → cai em `${competencia}-01`, nunca data inválida.
2. Dia 31 deslocado para mês curto (31/10 + 4 meses) → 28/02 (29/02 em bissexto).
3. Virada de ano: `2026-11-24` parcela 4 → `2027-02-24`.
4. Parcela 1/N não desloca; linha sem `parcela_num` é tratada como à vista.
5. Alternar o modo depois de desmarcar uma linha à mão: a desmarcação é mantida; linhas que estavam marcadas como duplicadas voltam marcadas até a nova checagem.

---

### Task 1: Regra de data como função pura

**Files:**
- Create: `frontend/src/lib/dataImportacao.ts`
- Modify: `frontend/scripts/test-lib.mjs` (novos `caso(...)` antes do bloco `let f = 0`; adicionar o import no topo)

**Interfaces:**
- Produces:
  - `export type ModoData = 'mes' | 'compra'`
  - `export interface TxData { data_compra: string; parcela_num?: number }`
  - `export function somarMesesMantendoDia(iso: string, meses: number): string`
  - `export function calcularDataLinha(modo: ModoData, competencia: string, tx: TxData): string`
  - `export function mesesCobertos(datas: string[]): string[]` (únicos, ordenados, ignora `''`)

- [ ] **Step 1: Escrever os testes que falham** em `scripts/test-lib.mjs`, importando `calcularDataLinha, somarMesesMantendoDia, mesesCobertos` de `../src/lib/dataImportacao.ts`. Casos (nome começa com `data import:`):
  - `calcularDataLinha('mes','2026-12',{data_compra:'2026-11-24'}) === '2026-12-01'`
  - `calcularDataLinha('compra','2026-12',{data_compra:'2026-11-24'}) === '2026-11-24'`
  - `calcularDataLinha('compra','2026-12',{data_compra:'2026-11-24', parcela_num:4}) === '2027-02-24'`
  - parcela 1: `{data_compra:'2026-11-24', parcela_num:1}` → `'2026-11-24'`
  - `calcularDataLinha('compra','2026-12',{data_compra:''}) === '2026-12-01'`
  - `somarMesesMantendoDia('2026-10-31', 4) === '2027-02-28'` e `somarMesesMantendoDia('2027-10-31', 4) === '2028-02-29'`
  - `mesesCobertos(['2026-11-24','2027-02-24','2026-11-03','']) ` deep-equals `['2026-11','2027-02']`
- [ ] **Step 2: Rodar** `node scripts/test-lib.mjs` em `frontend/`. Esperado: falha ao importar o módulo inexistente.
- [ ] **Step 3: Implementar** as quatro exportações em `frontend/src/lib/dataImportacao.ts`. `somarMesesMantendoDia` calcula ano/mês destino por aritmética de inteiros e faz `min(dia, últimoDiaDoMês)` (sem depender de fuso do `Date`). `calcularDataLinha` em modo `'compra'` usa `parcela_num` só quando for ≥ 1.
- [ ] **Step 4: Rodar** `node scripts/test-lib.mjs`. Esperado: todos os casos antigos e os novos com `ok`, última linha `N/N passaram`.
- [ ] **Step 5: Commit**

```bash
git add -- frontend/src/lib/dataImportacao.ts frontend/scripts/test-lib.mjs docs/superpowers/specs/2026-12-30-importar-data-design.md docs/superpowers/plans/2026-12-30-importar-data.md
git commit -m "importar: regra pura de data (mês selecionado x data da compra)" -- frontend/src/lib/dataImportacao.ts frontend/scripts/test-lib.mjs docs/superpowers/specs/2026-12-30-importar-data-design.md docs/superpowers/plans/2026-12-30-importar-data.md
```

---

### Task 2: Modo de data no reducer

**Files:**
- Modify: `frontend/src/pages/importarReducer.ts`
- Modify: `frontend/scripts/test-lib.mjs`

**Interfaces:**
- Consumes: `ModoData`, `calcularDataLinha` de `../lib/dataImportacao.ts` (Task 1).
- Produces:
  - `LineState` ganha `data_compra: string` (valor cru do parser, `''` se ausente).
  - `ImportarState` ganha `dateMode: ModoData`; `initialImportarState.dateMode = 'mes'`.
  - Nova action `{ type: 'SET_DATE_MODE'; modo: ModoData; competencia: string }`.
  - `RESET` preserva `dateMode` (a escolha vale para as próximas faturas da sessão).

- [ ] **Step 1: Escrever os testes que falham** em `test-lib.mjs`, importando `importarReducer, initialImportarState` de `../src/pages/importarReducer.ts`. Montar um estado com `phase:'review'` e 3 linhas mínimas (`data:'2026-12-01'`, `data_compra:'2026-11-24'`, a 2ª com `parser_parcela_num: 4`, a 3ª com `data_compra:''`):
  - `SET_DATE_MODE` com `modo:'compra', competencia:'2026-12'` → datas `['2026-11-24','2027-02-24','2026-12-01']` e `state.dateMode === 'compra'`.
  - Voltar com `modo:'mes'` → as três em `'2026-12-01'`.
  - Linha 1 com `dupe:true, selected:false` e linha 2 com `dupe:false, selected:false` (desmarcada à mão): após `SET_DATE_MODE`, linha 1 `{dupe:false, selected:true}` e linha 2 continua `selected:false`.
  - `RESET` depois de `SET_DATE_MODE('compra')` mantém `dateMode === 'compra'`.
- [ ] **Step 2: Rodar** `node scripts/test-lib.mjs`. Esperado: falha (action desconhecida / `dateMode` indefinido).
- [ ] **Step 3: Implementar** no reducer: campo, action e o `case 'SET_DATE_MODE'` (recalcula `data` com `calcularDataLinha(modo, competencia, { data_compra: l.data_compra, parcela_num: l.parser_parcela_num })`; `dupe: false`; `selected: l.dupe ? true : l.selected`), e ajustar `RESET` para `{ ...initialImportarState, dateMode: state.dateMode }`. Os dados de dupe ficam obsoletos porque as datas mudaram — a nova checagem é disparada pela página (Task 3).
- [ ] **Step 4: Rodar** `node scripts/test-lib.mjs`. Esperado: tudo `ok`. Rodar também `npm run lint` — vai acusar `data_compra` faltando em `Importar.tsx` (corrigido na Task 3); anotar e seguir.
- [ ] **Step 5: Commit** apenas `importarReducer.ts` e `test-lib.mjs`, mensagem `importar: modo de data no reducer`, via `git commit -m ... -- <paths>`. (Se preferir manter o `lint` verde em todo commit, fazer o commit junto com a Task 3.)

---

### Task 3: Controle na tela e checagem de duplicadas nos meses cobertos

**Files:**
- Modify: `frontend/src/pages/Importar.tsx`
- Modify: `AGENTS.md` (uma linha em "Armadilhas → Domínio", sem commitar — ver Global Constraints)

**Interfaces:**
- Consumes: `calcularDataLinha`, `mesesCobertos`, `ModoData` (Task 1); `SET_DATE_MODE`, `state.dateMode`, `LineState.data_compra` (Task 2).
- Produces: dentro de `ImportarPage`, `async function verificarDuplicadas(ls: LineState[]): Promise<void>` que lista `lancamentosApi.list({ competencia })` para cada mês de `mesesCobertos(ls.map(l => l.data))`, junta os resultados, roda `acharDuplicadas` e despacha `SET_DUPE_FLAGS` se houver índices. Falha de rede é silenciosa (melhor-esforço, como hoje).

- [ ] **Step 1: Em `onFile`**, trocar `const dataLanc = \`${competencia}-01\`` por `data: calcularDataLinha(state.dateMode, competencia, { data_compra: tx.data_compra, parcela_num: tx.parcela_num })` em cada linha, e gravar `data_compra: tx.data_compra` no `LineState`. Substituir o bloco de dedupe inline (`comp`/`compAnterior`/`shiftCompetencia`) por `await verificarDuplicadas(initial)`; remover `shiftCompetencia` local se ficar sem uso (o `noUnusedLocals` acusa).
- [ ] **Step 2: Controle de rádio** no card de revisão (logo abaixo do parágrafo "Fatura …"), com `<fieldset>` e legenda "Data dos lançamentos": opção "Mês selecionado (dia 1º de {formatCompetenciaBR(competencia,'long')})" e opção "Data da compra na fatura". `onChange` só despacha `SET_DATE_MODE` (com `competencia`). A nova checagem roda num `useEffect` sobre `[dateMode]` que chama `verificarDuplicadas(lines)` quando `phase === 'review'` e o modo mudou depois do parse (ignorar a primeira execução após `PARSE_OK`, que já fez a checagem em `onFile`, usando um `useRef` com o último modo checado). Desabilitado quando `phase === 'saving'`. Texto de apoio curto: "Parcelas usam o dia da compra nos meses seguintes."
- [ ] **Step 3: Ajustar o texto** "lançando em <mês>" do card: no modo `'compra'` mostrar "datas da compra" no lugar do mês; atualizar o comentário do `Props.competencia`.
- [ ] **Step 4: Verificar**: em `frontend/`, `npm run lint` (esperado: sem erros), `npm run build` (esperado: build conclui) e `node scripts/test-lib.mjs` (esperado: tudo `ok`).
- [ ] **Step 5: Verificar no navegador** (`npm run dev`, tela Importar contra o backend de teste, com um PDF de fatura real; não há `samples/` no repositório): importar uma fatura com parcela e uma compra à vista; conferir que no modo "mês" tudo vem 01/mês, que ao trocar para "data da compra" a compra à vista mostra a data real e a parcela mostra a data deslocada, que as duplicadas são remarcadas, e que salvar cria os lançamentos nos meses esperados. Se não houver PDF disponível, dizer isso no relato em vez de afirmar que a tela foi verificada.
- [ ] **Step 6: Documentar** em `AGENTS.md` (Armadilhas → Domínio) uma linha: no Importar, o modo de data (`mes`/`compra`) define a data de cada linha; em `compra`, parcela N/M = data da compra + (N−1) meses; a competência do lançamento segue a data. Não commitar o `AGENTS.md`.
- [ ] **Step 7: Commit** de `Importar.tsx` (e do reducer/test se a Task 2 foi adiada) com `git commit -m "importar: escolher data da compra ou mês selecionado" -- <paths>`.
