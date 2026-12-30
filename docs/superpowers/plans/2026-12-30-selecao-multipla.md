# Seleção múltipla (editar e excluir em massa) — Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Marcar várias linhas em Despesas e Receitas e editar campos ou excluir de uma vez.

**Architecture:** Regras puras em `lib/emMassa.ts` (testadas em `scripts/test-lib.mjs`). UI compartilhada: `EntityList` com seleção opcional, `BulkBar` e hook `useSelecao`. Páginas Despesas e Receitas ligam tudo, executando as chamadas existentes (`lancamentos.update/remove`, `receitas.update/remove`, `updateSerieForward`, `deleteSerieForward`) em sequência com progresso. Sem backend novo.

**Tech Stack:** React 18 + TypeScript estrito; testes por `node frontend/scripts/test-lib.mjs`.

**Spec:** `docs/superpowers/specs/2026-12-30-selecao-multipla-design.md`

## Global Constraints

- Sem endpoint novo nem mudança de schema; usar só o cliente de `api/client.ts`.
- Edição em massa afeta só as linhas marcadas (série: escopo `'this'`, sem propagar).
- Exclusão: padrão "Só as marcadas"; opção "Marcadas + futuras das séries" só aparece se houver linhas de série marcadas.
- Só agir em linhas marcadas **e** visíveis na lista atual.
- Modais via `useDialog` (não recriar o wrapper); `EntityList` continua igual para quem não passar as props novas.
- TS estrito, sem `any`; textos em português; todo estado de UI com loading/erro.
- Commits por caminho (`git commit -m ... -- <paths>`), em branch `selecao-multipla` criado a partir da `main`; `AGENTS.md` já tem alteração não commitada do usuário e `docs/PLANO-WEB-ANDROID.md` não é nosso: ficam fora dos commits (a linha nova do `AGENTS.md` é editada mas não commitada).

## Review Focus

1. Duas linhas marcadas da mesma série com "+ futuras" → uma única exclusão `forward` (a da data mais antiga), nunca duas.
2. Tipo → individual sem dono escolhido é bloqueado antes de enviar qualquer chamada.
3. Tipo → conjunto limpa o dono; dono escolhido é ignorado em linha conjunta.
4. Falha parcial: as demais continuam, as que falharam seguem marcadas e a contagem aparece.
5. Marcações fora da lista visível (filtro/mês mudou) nunca são editadas nem apagadas.
6. Nada marcado: Editar/Excluir desabilitados.

---

### Task 1: Regras puras de lote

**Files:**
- Create: `frontend/src/lib/emMassa.ts`
- Modify: `frontend/scripts/test-lib.mjs`

**Interfaces — Produces:**
- `export type Escopo = 'this' | 'forward'`
- `export interface LinhaSelecionada { id: string; serie_id: string; ancora: string }` (`ancora` = `data` em lançamentos, `competencia` em receitas)
- `export interface AlvoExclusao { id: string; scope: Escopo }`
- `export function planejarExclusao(linhas: LinhaSelecionada[], incluirFuturas: boolean): AlvoExclusao[]`
- `export function contarSerie(linhas: LinhaSelecionada[]): number` (linhas com `serie_id` não vazio)
- `export interface PatchDespesa { categoria?: string; pagador?: Pessoa; tipo?: 'individual' | 'conjunto'; dono?: Pessoa; data?: string }`
- `export function validarPatchDespesa(p: PatchDespesa): string | null` (erro quando `tipo === 'individual'` e `dono` ausente; erro quando `data` presente e não for `YYYY-MM-DD`)
- `export function camposDespesa(row: Pick<LancamentoRow,'tipo'|'dono'>, p: PatchDespesa): Partial<LancamentoRow>` (só os campos a enviar; também inclui `competencia = data.slice(0,7)` quando `data` muda)
- `export interface ResultadoLote<T> { ok: number; falhas: { item: T; erro: string }[] }`
- `export function executarEmLote<T>(itens: T[], fn: (item: T) => Promise<void>, onProgresso?: (feitos: number, total: number) => void): Promise<ResultadoLote<T>>` (sequencial; erro de um item vira falha e segue)

- [ ] **Step 1: Escrever os testes que falham** em `test-lib.mjs` (importando de `../src/lib/emMassa.ts`; nomes começam com `em massa:`):
  - exclusão sem futuras: 3 linhas → 3 alvos `{scope:'this'}` na mesma ordem.
  - com futuras: `[{id:'a',serie_id:'S',ancora:'2026-12-10'},{id:'b',serie_id:'S',ancora:'2026-11-10'},{id:'c',serie_id:'',ancora:'2026-12-01'}]` → `[{id:'b',scope:'forward'},{id:'c',scope:'this'}]`.
  - `contarSerie` das mesmas = 2.
  - `validarPatchDespesa({tipo:'individual'})` retorna string; com `dono:'Bam'` retorna `null`; `{data:'24/11/2026'}` retorna string.
  - `camposDespesa({tipo:'individual',dono:'Bam'},{tipo:'conjunto'})` → `{tipo:'conjunto', dono:''}`; `camposDespesa({tipo:'conjunto',dono:''},{dono:'Evellyn'})` → `{}`; `camposDespesa({tipo:'individual',dono:'Bam'},{dono:'Evellyn', data:'2026-12-24'})` → `{dono:'Evellyn', data:'2026-12-24', competencia:'2026-12'}`.
  - `executarEmLote([1,2,3], fn que lança no 2, onProgresso)` → `ok === 2`, `falhas.length === 1`, `falhas[0].item === 2`, progresso chamado com `(3,3)` por último.
- [ ] **Step 2: Rodar** `node scripts/test-lib.mjs` em `frontend/`. Esperado: falha (módulo inexistente).
- [ ] **Step 3: Implementar** as exportações em `frontend/src/lib/emMassa.ts`. `planejarExclusao` com `incluirFuturas`: agrupa por `serie_id`, menor `ancora` (comparação de string ISO) vira `forward`, as demais da série são omitidas; standalone vira `this`; mantém a ordem de primeira aparição.
- [ ] **Step 4: Rodar** `node scripts/test-lib.mjs`. Esperado: tudo `ok`, `N/N passaram`.
- [ ] **Step 5: Commit** `frontend/src/lib/emMassa.ts frontend/scripts/test-lib.mjs` e os dois docs desta feature (spec e plano) — `git commit -m "em massa: regras puras de lote" -- <paths>`.

---

### Task 2: UI compartilhada de seleção

**Files:**
- Create: `frontend/src/hooks/useSelecao.ts`, `frontend/src/components/BulkBar.tsx`
- Modify: `frontend/src/components/EntityList.tsx`, `frontend/src/index.css`

**Interfaces — Produces:**
- `export function useSelecao<T>(items: T[], itemKey: (t: T) => string): { ativo: boolean; setAtivo(v: boolean): void; marcados: T[]; isMarcado(t: T): boolean; alternar(t: T): void; marcarTodas(): void; limpar(): void; remover(ids: string[]): void }` — `marcados` sempre é a interseção entre ids marcados e `items` atuais (item que saiu da lista sai da seleção); desligar `ativo` limpa.
- `EntityList` novas props opcionais: `selecao?: { ativo: boolean; isMarcado(item: T): boolean; alternar(item: T): void }`. Com `selecao.ativo`: renderiza `<input type="checkbox" aria-label="Selecionar">` antes do conteúdo; clicar na linha chama `alternar` em vez de `onEdit`; esconde o botão `×`. Sem a prop, markup e comportamento ficam idênticos aos de hoje.
- `export function BulkBar(props: { total: number; visiveis: number; ocupado: boolean; progresso: { feitos: number; total: number } | null; onMarcarTodas(): void; onLimpar(): void; onEditar(): void; onExcluir(): void; onSair(): void })` — texto "N selecionado(s)", progresso "x de N" quando houver; Editar/Excluir desabilitados se `total === 0` ou `ocupado`; `position: sticky; bottom`.

- [ ] **Step 1: Implementar** `useSelecao` (estado interno `Set<string>` de ids, derivado `marcados` por filtro de `items`).
- [ ] **Step 2: Implementar** a extensão do `EntityList` e o `BulkBar`, com estilos em `index.css` seguindo as variáveis existentes (checar tema claro e escuro).
- [ ] **Step 3: Verificar**: `npm run lint` e `npm run build` em `frontend/` passam (Expected: sem erros) e `node scripts/test-lib.mjs` continua `N/N passaram`.
- [ ] **Step 4: Commit** `useSelecao.ts BulkBar.tsx EntityList.tsx index.css` — `em massa: componentes de seleção`.

---

### Task 3: Despesas — editar e excluir em massa

**Files:**
- Modify: `frontend/src/pages/Despesas.tsx`
- Create: `frontend/src/components/BulkEditDespesas.tsx` (painel de edição: selects/inputs com opção "(manter)")

**Interfaces — Consumes:** `useSelecao`, `BulkBar`, `EntityList.selecao` (Task 2); `planejarExclusao`, `contarSerie`, `validarPatchDespesa`, `camposDespesa`, `executarEmLote` (Task 1); `lancamentos.update/remove`, `updateSerieForward`, `deleteSerieForward` do client; `useDialog`.
**Interfaces — Produces:** `BulkEditDespesas(props: { categorias: string[]; ocupado: boolean; onAplicar(p: PatchDespesa): void; onCancelar(): void })`.

- [ ] **Step 1:** Botão "Selecionar" no cabeçalho liga `useSelecao(filtered, r => r.id)`; passa `selecao` ao `EntityList`; renderiza `BulkBar` quando `ativo`.
- [ ] **Step 2: Excluir.** Ao clicar Excluir: monta `LinhaSelecionada` (`ancora = r.data`); se `contarSerie > 0`, `openDialog` com mensagem "N lançamentos (K de série: parcelas/recorrentes)" e escolhas "Só as marcadas" (padrão, `danger`) e "Marcadas + futuras das séries" (`danger`); senão confirmação simples com a contagem. Executa `planejarExclusao` via `executarEmLote`: alvo `this` em linha standalone usa `lancamentos.remove(id)`, demais usam `deleteSerieForward('lancamentos', id, scope)`. Ao fim: `fetchList()`, remove da seleção os que deram certo, mostra erro com "k de N falharam" em `actionError`.
- [ ] **Step 3: Editar.** Painel `BulkEditDespesas` abre pelo botão Editar; `onAplicar` roda `validarPatchDespesa` (erro vai para `actionError`, nada é enviado); se válido, `executarEmLote` sobre as marcadas chamando `camposDespesa(row, patch)`; patch vazio resultante para uma linha = pula sem chamada; linha standalone usa `lancamentos.update(id, campos)` e linha de série usa `updateSerieForward('lancamentos', id, 'this', campos)`. Fecha o painel e atualiza a lista no final; falhas seguem o mesmo tratamento do Step 2.
- [ ] **Step 4: Verificar**: `npm run lint`, `npm run build`, `node scripts/test-lib.mjs` passam. Conferir no navegador contra o backend de teste, se houver ambiente (Expected: marcar, editar categoria de 3 linhas, excluir 2 com e sem "+ futuras", filtro mudando descarta marcações). Sem ambiente, dizer no relato que a tela não foi exercitada.
- [ ] **Step 5: Commit** `Despesas.tsx BulkEditDespesas.tsx` — `em massa: despesas`.

---

### Task 4: Receitas — editar e excluir em massa

**Files:**
- Modify: `frontend/src/pages/Receitas.tsx`
- Create: `frontend/src/components/BulkEditReceitas.tsx`

**Interfaces — Consumes:** os mesmos de Task 2/Task 1; `receitas.update/remove`, `updateSerieForward('receitas', …)`, `deleteSerieForward('receitas', …)`.
**Interfaces — Produces:** `BulkEditReceitas(props: { ocupado: boolean; onAplicar(p: PatchReceita): void; onCancelar(): void })` com `PatchReceita = { pessoa?: Pessoa; tipo?: ReceitaRow['tipo']; conta_para_share?: boolean; competencia?: string }` (definido no próprio componente; `competencia` validada com `/^\d{4}-\d{2}$/` antes de enviar).

- [ ] **Step 1:** Mesmo esquema do Task 3 Steps 1–3, com `ancora = r.competencia`, campos do `PatchReceita` enviados como estão (só os preenchidos), exclusão idêntica (`receitas.remove` / `deleteSerieForward('receitas', …)`).
- [ ] **Step 2: Verificar**: `npm run lint`, `npm run build`, `node scripts/test-lib.mjs` passam; conferir no navegador se houver ambiente, senão dizer que não foi exercitado.
- [ ] **Step 3:** Adicionar em `AGENTS.md` uma linha em "Armadilhas → Domínio": seleção múltipla age só em linhas marcadas e visíveis, edição em massa não propaga para séries, exclusão "+ futuras" faz uma única chamada `forward` por série (da marcada mais antiga); sem endpoint de lote, as chamadas são sequenciais. Não commitar o `AGENTS.md`.
- [ ] **Step 4: Commit** `Receitas.tsx BulkEditReceitas.tsx` — `em massa: receitas`.
