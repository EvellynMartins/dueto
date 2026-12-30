# Ambiente de TESTE do Dueto

Tudo aqui é separado da produção: planilha própria, Apps Script próprio, Client ID próprio.
**Nunca** use a URL da API nem o Client ID do app em produção.

Planilha de teste: crie a sua (o link da planilha de teste do mantenedor não é publicado aqui).

## Kit pronto

```powershell
node scripts/preparar-ambiente-teste.mjs
```

Gera `.ambiente-teste/` (ignorada pelo git) com:

- `Codigo.gs`: os 9 módulos do backend juntos, na ordem certa (colar num único arquivo).
- `appsscript.json`: manifesto.
- `Bootstrap.gs`: configura Client ID, service token e roda `initSchema()`.
- `service-token.txt`: token de teste (já embutido no Bootstrap).

## Passos manuais (só você pode fazer)

1. **Apps Script**: abra a planilha de teste, **Extensões → Apps Script**.
   - Substitua o conteúdo de `Code.gs` por `Codigo.gs` do kit.
   - Configurações do projeto → marque "Mostrar arquivo de manifesto" e cole `appsscript.json`.
2. **Client ID de teste** (https://console.cloud.google.com/apis/credentials): crie um projeto novo "Dueto Teste", tela de consentimento Externo, adicione seus e-mails em Test users. Crie "ID do cliente OAuth → Aplicativo da Web" com origem `http://localhost:5173`.
3. **Bootstrap**: crie arquivo `Bootstrap.gs` com o conteúdo do kit, troque o Client ID, execute `bootstrapTeste`, autorize e apague o arquivo.
4. **Implantar → Nova implantação → Aplicativo da Web**, executar como você, acesso "Qualquer pessoa". Copie a URL `/exec`.
5. Na aba `pessoas` da planilha, preencha a coluna `email` de Bam e Evellyn (ou só a sua conta, para testar).
6. `frontend/.env.local`:
   ```
   VITE_API_URL=<URL do passo 4>
   VITE_GOOGLE_CLIENT_ID=<Client ID de teste>
   ```
7. `cd frontend; npm run dev` e abra http://localhost:5173 (janela anônima evita o bug do Gmail).

## Conferência

- `{URL}?action=ping` responde `{"ok":true,...}`.
- Os testes `backend/qa-e2e.mjs` apagam dados: rode só com a URL de teste (`VITE_API_URL`, `API_TOKEN` = conteúdo de `service-token.txt`).

## Migração do histórico (original → V2)

`backend/migrar-historico.mjs` copia o histórico da planilha original para a V2: **lançamentos, receitas, investimentos_saldos, investimentos_movimentos, orcamento, acertos_pagos, share_mensal e auto_categorias**. Só migra as tabelas presentes no JSON. Não altera a origem.

1. Exporte a origem para um JSON `{ "lancamentos": [...], "receitas": [...], "investimentos_saldos": [...], ... }` (objetos por coluna ou o `values` do Google Sheets, cabeçalho na 1ª linha). Não commite esse arquivo (dados pessoais).
2. Ensaie no ambiente de **teste** primeiro. Dry-run é o padrão:
   ```powershell
   $env:VITE_API_URL = "<URL /exec do destino>"; $env:API_TOKEN = "<SERVICE_TOKEN do destino>"
   node backend/migrar-historico.mjs origem.json
   node backend/migrar-historico.mjs origem.json --aplicar
   ```
3. O relatório mostra, por tabela: linhas na origem, já existentes no destino, rejeitadas (com o motivo) e a migrar com a soma em R$. Confira a soma contra a planilha original antes de aplicar.
4. É idempotente: rodar de novo não duplica. Compras idênticas legítimas (mesmo dia, valor e descrição) são preservadas.
5. Normaliza datas `dd/mm/aaaa`, valores `R$ 1.234,56` e competências `mm/aaaa`. Séries (parcelado/recorrente) mantêm `serie_id`, `parcela_num` e `parcela_total`.
