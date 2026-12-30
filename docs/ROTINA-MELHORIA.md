# Rotina de melhoria do Dueto

Ciclo fixo para cada item do [BACKLOG-V2](BACKLOG-V2.md). Cada etapa diz qual skill usar.
Skills **instaladas** (`superpowers:`, `engineering:`, `product-management:`, `design:`) trazem o passo a passo.
Skills do **skills-hub** (`hub-NNN`, em `C:\Users\marti\.local\skills-hub`) são só título e descrição: usar como lista de temas e checklist.

Regras que valem em todo o ciclo: as de [AGENTS.md](../AGENTS.md) (custo zero, sem integração bancária, extratos só no navegador, escrita com `LockService`, nada de segredo no repo) e as decisões de "fora de escopo" do [BACKLOG.md](BACKLOG.md) (A7 saldo em conta e A8 dívidas **não** voltam sem pedido).

## O ciclo (7 etapas)

| # | Etapa | Skill / referência | Saída |
|---|---|---|---|
| 1 | **Entender** o que o item muda para o casal | `superpowers:brainstorming`, `product-management:brainstorm` | Problema, quem usa, o que fica de fora |
| 2 | **Especificar** com critério de aceite testável | `product-management:write-spec` | Spec curta no próprio item do backlog |
| 3 | **Modelar dados** se mexer em aba/coluna | `hub-127` Database Modeling; regra 6 do AGENTS ("não inventar schema") | Colunas e validators propostos, migração automática checada |
| 4 | **Desenhar a tela** se houver UI nova | `design:design-critique`, `design:ux-copy` | Fluxo e textos em português |
| 5 | **Implementar com teste primeiro** | `superpowers:test-driven-development`, `hub-126` Unit Tests, `engineering:testing-strategy` | Teste que falha, depois código |
| 6 | **Revisar** | `superpowers:requesting-code-review`, `engineering:code-review`, `hub-123`; para UI `design:accessibility-review` e `hub-128` WCAG | Achados corrigidos |
| 7 | **Provar** antes de dizer "pronto" | `superpowers:verification-before-completion` | lint, build e testes rodados; resultado real no relato |

Se algo quebrar no meio: `superpowers:systematic-debugging` e `hub-121` (causa raiz antes de remendo).

## Quando acionar skills extras

- **Mudou login, e-mails permitidos ou algo que expõe dados:** `hub-130` (autenticação) e `hub-092` (LGPD). Confirmar o modelo de ameaça antes, como diz o AGENTS.
- **Endpoint novo no Apps Script:** `hub-122` (boas práticas de API) e o cookbook do AGENTS.
- **Cálculo financeiro novo ou alterado:** `hub-356`/`hub-109` (indicadores), `hub-767`/`hub-1008` (fluxo de caixa), `hub-432` (investimentos). Cálculo vai em função pura com teste.
- **Meta, orçamento ou hábito:** `hub-412`, `hub-434`, `hub-1019`, `hub-396`.
- **Pipeline de testes:** `hub-124` (GitHub Actions).

## Portões de qualidade (todo item passa por eles)

1. `npm run lint` e `npm run build` em `frontend/`.
2. `node backend/test-series.mjs` (e os testes de lib quando existirem).
3. Backend mudou: colar o kit gerado por `node scripts/preparar-ambiente-teste.mjs` no Apps Script **de teste** e rodar `backend/qa-e2e.mjs` só com a URL de teste.
4. Item de UI: conferir no navegador contra o backend de teste (carregando, erro, vazio).
5. Documentar em AGENTS.md só a armadilha nova, não o histórico.

## Produção

Nada daqui vai sozinho para produção. Para chegar ao app em uso, alguém com acesso cola os `.gs` no Apps Script de produção e cria uma nova versão, e o frontend sai pelo deploy do repositório original. Todo item que mexe no backend deve terminar listando essa ação manual.
