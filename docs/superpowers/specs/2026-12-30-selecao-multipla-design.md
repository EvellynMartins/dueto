# Seleção múltipla de lançamentos: edição e exclusão em massa (design curto)

Status: decisões do usuário em 2026-12-30 ("seguir sua sugestão"); itens marcados **[minha escolha]** não foram confirmados explicitamente.

## Intenção
Depois de uma importação (ou ao limpar o mês), recategorizar, trocar pagador/dono ou apagar dezenas de linhas de uma vez, em vez de uma por uma.

## Objetivos / não objetivos
- Objetivo: marcar várias linhas em **Despesas e Receitas**, e então editar campos em lote ou excluir.
- Não objetivo: novo endpoint no Apps Script (sem deploy manual); editar descrição ou valor em massa; mexer no schema.
- Anti-objetivo: apagar ou alterar linha que o usuário não marcou (inclusive linhas fora do filtro atual).

## Aproximações consideradas
1. **Só frontend, chamadas existentes em sequência com barra de progresso (escolhida).** Mais lento em lotes grandes, sem deploy.
2. Endpoint `update_batch`/`delete_batch` no Apps Script: rápido, mas exige colar código e publicar nova versão.
3. Seleção só por "apagar tudo do mês": não atende edição.

## Comportamento
- Botão "Selecionar" no cabeçalho liga o modo seleção: aparece uma caixa em cada linha (clicar na linha deixa de abrir a edição enquanto o modo estiver ligado) e uma barra fixa: "N selecionados · Marcar todas as visíveis · Limpar · Editar · Excluir · Sair".
- Só entram na ação as linhas marcadas **e** visíveis na lista atual; trocar mês/filtro descarta marcações fora da lista.
- **Editar em massa (Despesas)** [campos: sugestão aceita]: categoria, pagador, tipo, dono, data. Cada campo começa em "(manter)"; só o que for preenchido é aplicado. `data` define a mesma data em todas as marcadas. Tipo → conjunto limpa o dono; tipo → individual exige escolher o dono; dono escolhido é ignorado em linhas conjuntas.
- **Editar em massa (Receitas)** **[minha escolha]**: pessoa, tipo, entra no rateio (sim/não), competência. Mesmo esquema "(manter)".
- Edição em massa afeta **só as linhas marcadas**, mesmo em série (sem propagar para futuras).
- **Excluir em massa:** confirmação com a contagem. Se houver linhas de série, a confirmação diz quantas são parcelas/recorrentes e oferece "Só as marcadas" (padrão) ou "Marcadas + futuras das séries". Com "+ futuras", cada série recebe uma única exclusão `forward` a partir da marcada mais antiga dela.
- Execução sequencial com progresso "x de N". Falha parcial: as que deram certo saem da seleção, as que falharam continuam marcadas e a mensagem mostra "k de N falharam" com o motivo.

## Implementação
- `lib/emMassa.ts` (puro, com testes): `planejarExclusao`, `camposDespesa`, `validarPatchDespesa`, `executarEmLote`.
- `EntityList` ganha seleção opcional (props opcionais, sem mudar quem não usa); componente `BulkBar`; hook `useSelecao`.
- Integração em `Despesas.tsx` e `Receitas.tsx`, usando `useDialog` para confirmações.
- Sem mudança de backend; `AGENTS.md` ganha uma linha de armadilha.
