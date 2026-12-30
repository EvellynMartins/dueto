# Ambientes do Dueto

Três ambientes, cada um com **backend, planilha, Client ID e dados próprios**.

| | Dev | Homologação (HML) | Produção |
|---|---|---|---|
| Onde | `http://localhost:5173` | https://evellynmartins.github.io/dueto/hml/ | https://evellynmartins.github.io/dueto/ |
| Branch | `feature/*`, `chore/*` | `develop` | `main` |
| Backend / planilha | **Teste** (Apps Script + planilha de teste) | **Teste** (os mesmos do Dev) | **V2** (Apps Script + planilha V2) |
| Client ID OAuth | projeto Google "Dueto Teste" | projeto "Dueto Teste" | projeto "Dueto V2" |
| Dados | fictícios | fictícios | reais |
| Segredos | `frontend/.env.local` (fora do git) | Environment `homologacao` | Environment `producao` |
| Identificação visual | — | selo roxo "HOMOLOGAÇÃO · dados fictícios", título `[HML]` | nenhuma |

## Fluxo de trabalho

1. Crie uma branch a partir de `develop` (`feature/...`) e rode local (Dev).
2. Abra PR para `develop`. O CI (`ci.yml`) roda typecheck, testes e build.
3. Ao entrar em `develop`, a HML é republicada sozinha. Teste lá.
4. Para produção, abra PR `develop` → `main`. Só entra com o CI verde. Ao entrar, a produção é republicada.
5. Correção urgente: branch a partir de `main`, PR para `main`, e depois traga a correção para `develop`.

`main` é protegida: não aceita push direto, só PR com CI aprovado.

## Como o deploy funciona

`.github/workflows/deploy.yml` roda a cada push em `main` ou `develop` e publica **um único site** no GitHub Pages:

- `main` → build com os segredos do Environment `producao`, `BASE_PATH=/dueto/`.
- `develop` → build com os segredos do Environment `homologacao`, `BASE_PATH=/dueto/hml/`, `VITE_APP_ENV=hml`.

Os dois builds são juntados e publicados de uma vez. Por isso um push em qualquer uma das branches republica as duas (cada uma com o estado atual).

## Isolamento (o que impede misturar)

- **Segredos por Environment.** O job da HML só lê `homologacao`; nunca vê API nem Client ID de produção.
- **Storage por ambiente.** HML e produção ficam na mesma origem (`github.io`), então a sessão e o saldo inicial da HML usam chaves com prefixo `hml.` (`src/lib/storageKey.ts`). Sem isso a HML reaproveitaria o token de produção.
- **Service worker.** O SW de produção ignora `/hml/` (`navigateFallbackDenylist`), e a HML tem manifest, `id` e cor próprios, então instala como app separado.
- **Client IDs diferentes.** Um token emitido para a HML é recusado pelo backend de produção e vice-versa.

## Backend

- O Apps Script de **teste** e o de **V2** são projetos separados. Código novo do backend (`backend/*.gs`) é publicado primeiro no de teste (clasp, dir `.ambiente-teste/deploy`), validado na HML, e só depois no de V2 (`.ambiente-prod/deploy`).
- Dados de produção nunca vão para o ambiente de teste. Ensaie migrações com dados fictícios (`docs/AMBIENTE-TESTE.md`).

## Android (quando o app existir, ver `PLANO-WEB-ANDROID.md`)

Dois APKs que convivem no mesmo celular:

| | HML | Produção |
|---|---|---|
| `appId` | `br.com.dueto.app.hml` | `br.com.dueto.app` |
| `server.url` | `.../dueto/hml/` | `.../dueto/` |
| Nome / ícone | "Dueto HML", ícone roxo | "Dueto" |
| Obtainium | release com tag `hml-*` (pré-release) | release com tag `v*` |

## Secrets e configuração (referência)

- Environments `homologacao` e `producao`: `VITE_API_URL`, `VITE_GOOGLE_CLIENT_ID`.
- Environment `github-pages`: aceita deploy das branches `main` e `develop`.
- Para HML funcionar, o Client ID de teste precisa ter `https://evellynmartins.github.io` como origem JavaScript autorizada (e `http://localhost:5173` para Dev).
- Os `repository secrets` `VITE_API_URL` e `VITE_GOOGLE_CLIENT_ID` antigos não são mais usados pelo workflow e podem ser removidos.
