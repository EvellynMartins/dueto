# BACKLOG V2: melhorias e features do Dueto

Complementa o [BACKLOG.md](BACKLOG.md) (que continua valendo, com as decisões de "fora de escopo"). Cada item segue o ciclo de [ROTINA-MELHORIA.md](ROTINA-MELHORIA.md).

- **Prioridade:** valor para o casal ÷ esforço. P0 = fazer primeiro, P1 = depois, P2 = quando houver fôlego.
- **Esforço:** dias-tarde, estimativa grossa.
- **Skills:** as de apoio específicas do item (o ciclo padrão já vale para todos).
- Status: ⬜ pendente · 🟡 em andamento · ✅ entregue · ❓ precisa de decisão do casal.

**Respeita as decisões antigas:** sem saldo de conta corrente (A7), sem controle de dívidas separado (A8), sem e-mail semanal, sem multi-moeda, sem cotação automática.

---

## Fundação (antes das features)

### F1. ⬜ Testes e CI de verdade, P0, 1d
**Por quê:** o app não tem testes de interface nem CI de testes. Os bugs de série e de rateio só apareceram em leitura de código.
**Aceite:**
- Workflow `ci.yml` (sem deploy) roda `npm run lint`, `npm run build`, `node backend/test-series.mjs` e os testes de lib em todo push e PR.
- Os testes puros de `frontend/src/lib/*` rodam com `node` (arquivos sem import de valor relativo, só `import type`).
- Testes de rateio, acerto, análise de investimento e dedupe cobrem os casos dos bugs já corrigidos.
**Skills:** `hub-124`, `hub-126`, `engineering:testing-strategy`, `superpowers:test-driven-development`.

### F2. ⬜ Ambiente de teste operando, P0, 0,5d (ação sua)
**Aceite:** Apps Script de teste publicado, Client ID de teste, `.env.local` apontando para ele, `qa-e2e.mjs` passando contra o teste. Passo a passo em [AMBIENTE-TESTE.md](AMBIENTE-TESTE.md).

### F3. ⬜ Revisão de segurança e LGPD, P1, 1d
**Aceite:** checklist LGPD preenchido para dados financeiros do casal; revisão do fluxo `id_token` + lista de e-mails; relatório com riscos e o que corrigir. Sem mudar comportamento sem confirmar.
**Skills:** `hub-130`, `hub-092`, `security-review`.

### F4. ⬜ Acessibilidade e mobile, P1, 1–2d
**Aceite:** passada WCAG nas telas principais (contraste, foco, rótulos de formulário, alvos de toque); lista de correções aplicadas.
**Skills:** `hub-128`, `design:accessibility-review`, `design:design-critique`.

---

## Produto: novas features

### N1. ⬜ Fechamento mensal guiado, P0, 2d
**Ideia:** um roteiro de fim de mês que junta o que hoje está espalhado: revisar lançamentos sem categoria, fechar o share, ver o acerto e marcar como pago, comparar com o orçamento e anotar uma observação.
**Por quê:** vira o ritual do casal e usa só dados já existentes.
**Aceite:**
- Tela `/fechamento` com passos e estado de cada um (pendente/ok).
- Botões levam para Acerto, Orçamento e fechar mês; nada novo de cálculo.
- Observação do mês guardada em coluna nova (ver schema).
**Dados:** aba nova `fechamentos(competencia, observacao, concluido_em)` ou campo em `share_mensal`. Decidir na etapa de modelagem.
**Skills:** `product-management:write-spec`, `hub-127`, `design:ux-copy`.

### N2. ⬜ Metas financeiras do casal, P0, 2–3d
**Ideia:** metas com valor, prazo e acompanhamento (ex.: reserva de emergência, viagem). Progresso vem dos saldos de investimento já cadastrados ou de aportes marcados.
**Aceite:**
- Aba `metas(id, nome, valor_alvo, prazo, titular, ativo_vinculado)`.
- Card na Home com barra de progresso e "falta R$ X, R$ Y por mês para chegar no prazo".
- Meta sem prazo mostra só o progresso.
**Skills:** `hub-412` (metas SMART), `hub-434`, `hub-127`, `design:design-critique`.

### N3. ⬜ Comparação mês a mês (A9 do backlog antigo), P0, 1–2d
Já especificado em [BACKLOG.md](BACKLOG.md) (A9). Fazer como hook puro com teste.
**Skills:** `hub-356`, `hub-109`.

### N4. ⬜ Indicadores da Home, P1, 1–2d
**Ideia:** três números que contam a história do mês: taxa de poupança (sobra ÷ receita), % da renda comprometida com parceladas e recorrentes, e meses de folga da reserva (se N2 existir).
**Aceite:** cálculos em `lib/` com teste; cada indicador tem texto curto explicando a conta; respeita o filtro de pessoa.
**Skills:** `hub-356`, `hub-109`.

### N5. ⬜ Previsão de caixa com alerta, P1, 1–2d
**Ideia:** evolução do A6. Avisar quando a projeção cair abaixo de zero nos próximos meses e permitir um cenário "e se" (adiar uma parcela, aumentar uma despesa) sem gravar nada.
**Aceite:** banner na Home com o primeiro mês negativo; cenário só em memória; sem saldo de conta além do campo opcional que já existe.
**Skills:** `hub-767`, `hub-1008`, `hub-329`.

### N6. ⬜ Orçamento mais esperto, P1, 1–2d
**Ideia:** ao copiar o orçamento do mês anterior, sugerir o valor pela média dos últimos 3 meses; visão anual do orçamento versus realizado.
**Aceite:** botão "sugerir pela média" no Orçamento, editável antes de salvar; tabela anual por categoria.
**Skills:** `hub-1019`, `hub-922`.

### N7. ⬜ Alertas de gasto fora do padrão (B16), P1, 2d
Já especificado em [BACKLOG.md](BACKLOG.md) (B16). Hook puro `useAnomalias` com teste e banner dispensável.

### N8. ⬜ Rentabilidade mais fiel (C-tir), P2, 2–3d
**Ideia:** TIR por Newton-Raphson, depois que a base de cálculo de rendimento já corrigida estiver estável.
**Aceite:** função pura com testes (um aporte, vários aportes, resgate, ativo novo); tela mostra TIR e a aproximação atual lado a lado por um tempo.
**Skills:** `hub-432`, `hub-356`.

### N9. ⬜ Exportar CSV (C-export), P2, 0,5d
Já especificado no backlog antigo. Receitas, lançamentos e investimentos do período.

### N10. ⬜ Rateio personalizado (B15) e tags, P2, 1–2d cada
Especificados no backlog antigo. Atenção: o dedupe do import foi alterado nesta cópia (compara data e valor, mais parcelas de série); **B-dedup** (incluir descrição) conflita com essa decisão e deve ser revisto antes.

### N11. ⬜ Lembrete suave de lançar, P2, 1d
**Ideia:** aviso dentro do app, ao abrir, se faz mais de N dias sem lançamento; sem push, sem servidor. A11 (push) fica para depois porque exige chaves VAPID e iOS instalado.
**Skills:** `hub-396`.

### N12. ⬜ Tour de primeiro acesso (C-onboarding), P2, 1d
Especificado no backlog antigo.

### ❓ D1. Importar extrato de conta corrente
Decisão sua: a importação de extrato (CSV/OFX) como **despesas e receitas** seria útil e roda no navegador, mas está perto da decisão A7 (sem saldo de conta). Só entra se você disser que quer, e sem guardar saldo.
**Skills:** `hub-1004`.

---

## Ordem sugerida

1. F2 e F1 (ambiente e testes), em paralelo, porque tudo depende deles.
2. N3 (A9), N1 (fechamento mensal), N2 (metas): valor alto, dados já existentes.
3. N4, N5, N6, N7, F3, F4.
4. N8 a N12 conforme o interesse do casal.

## Pendências herdadas

- Bugs 4 a 10 do [ENGENHARIA-REVERSA.md](ENGENHARIA-REVERSA.md): em correção, com a lógica nova em `frontend/src/lib/` (acerto, dedupe, análise de investimento).
- Republicação manual do Apps Script de produção para qualquer correção de backend chegar ao app em uso.
