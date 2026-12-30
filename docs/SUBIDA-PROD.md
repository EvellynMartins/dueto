# Subida em produção da V2 + carga do histórico

Fluxo ponta a ponta. Produção da V2 = planilha, Apps Script e Client ID próprios (projeto Google "Dueto V2"),
site em https://evellynmartins.github.io/dueto/ (branch `main`). Ver `AMBIENTES.md`.

**Regras que não mudam**
- A produção ORIGINAL (app do Bam) só é **lida** pela tela, logado. Nunca recebe escrita, token ou script.
- Ensaie sempre no ambiente de **teste** antes. Dados reais nunca vão para HML/teste além do ensaio abaixo
  (apague-os depois: `.ambiente-teste/clean-mig.mjs`).
- O histórico tem dados pessoais e o repositório é público: fica em `dados-historicos/` (ignorada pelo git). Nunca commitar.
- Tokens (`service-token.txt`) nunca em chat, log ou commit.

## 0. Pré-requisitos (uma vez)

| Item | Onde |
|---|---|
| Planilha V2 com as 10 abas | Drive "Dueto V2" |
| Apps Script V2 implantado (Web App, "Qualquer pessoa") | `.ambiente-prod/deploy` (`Codigo.gs`, `appsscript.json`) |
| Bootstrap rodado (Client ID V2, service token, `initSchema`) | Apps Script |
| Secrets `VITE_API_URL`, `VITE_GOOGLE_CLIENT_ID` no Environment `producao` | GitHub |
| Aba `pessoas` com `email` de Bam **e** Evellyn | planilha V2 |
| Os dois e-mails em "Test users" do OAuth (ou app publicado) | Google Cloud "Dueto V2" |

## 1. Código no ar (sem dados ainda)

1. PR `develop` → `main`, CI `ci` verde, merge.
2. O workflow `deploy.yml` publica `/dueto/`. Confira `{URL V2}?action=ping` → `{"ok":true}`.
3. Se o backend (`backend/*.gs`) mudou: publicar primeiro no Apps Script de teste (`.ambiente-teste/deploy`), validar na HML e só então no da V2 (`.ambiente-prod/deploy`), como nova versão da implantação.

## 2. Extrair o histórico da produção original (somente leitura)

O Evellyn ou o Bam entra no app original (https://bam-araujo.github.io/app-financas-bam-evellyn/) e fica logado.

```powershell
mkdir dados-historicos\extracao-bruta
node scripts/historico/receptor-local.mjs dados-historicos\extracao-bruta      # deixa rodando (porta 8801)
```

Cole `scripts/historico/extrair-no-navegador.js` no console da aba logada. Leva ~15 min: lê despesas e receitas
de 2026 e 2027 (2027 só traz parcelas/recorrências que continuam), orçamento e acerto de 2026 e a tela de
investimentos. Cada mês é gravado em disco ao terminar. Encerre o receptor ao ver `FIM`.

## 3. Montar o JSON de migração e conferir contra a tela

```powershell
node scripts/historico/montar-origem.mjs dados-historicos\extracao-bruta dados-historicos\origem-producao.json
```

Confira no relatório: soma de despesas 2026 = total "Despesas" da Home e receitas = total "Receitas" da Home
(guarde os totais conferidos em `dados-historicos/`, fora do git).

> `montar-origem.mjs` foi escrito sobre o retrato de 30/12/2026 (meses de share fechado 06–12 e
> orçamento de julho estão fixos no código). Em uma re-extração futura, revise esses trechos.
> Limitações conhecidas: o orçamento de julho mostra 4 de 5 categorias com limite (falta R$ 1.200);
> `auto_categorias` é inferida (descrição→categoria), não há tela de origem.

## 4. Ensaio no TESTE

```powershell
cd backend
$env:VITE_API_URL = "<URL /exec de TESTE>"; $env:API_TOKEN = (Get-Content ..\.ambiente-teste\service-token.txt)
node migrar-historico.mjs dados-historicos\origem-producao.json            # dry-run
node migrar-historico.mjs dados-historicos\origem-producao.json --aplicar
node migrar-historico.mjs dados-historicos\origem-producao.json            # 2ª passada: "a migrar 0" em tudo
```

Abra a HML e confira a Home e dez/2026. Depois limpe os dados reais do teste.

## 5. Carga em PRODUÇÃO (V2)

`backend/subir-prod.mjs` faz: pré-checagem (recusa a URL do Bam e a de teste, ping, `pessoas`, o que já existe),
migração e conferência destino × origem.

```powershell
cd backend
$env:VITE_API_URL = "<URL /exec da V2>"; $env:API_TOKEN = (Get-Content ..\.ambiente-prod\service-token.txt)
node subir-prod.mjs dados-historicos\origem-producao.json                          # 1) dry-run
node subir-prod.mjs dados-historicos\origem-producao.json --aplicar --confirmo-prod # 2) grava e confere
```

Esperado (retrato 30/12/2026): 678 lançamentos, 38 receitas, 2 saldos, 1 resgate, 4 limites de orçamento,
1 acerto pago, 10 linhas de share, 141 auto-categorias. É idempotente: se cair no meio, rode de novo.
Se a conferência acusar divergência, **não** libere o app: investigue e reaplique.

## 6. Go-live

- [ ] Login de Evellyn **e** Bam em https://evellynmartins.github.io/dueto/ (janela anônima na 1ª vez).
- [ ] Home: despesas/receitas de 2026 iguais às do app original; dez/2026 com a mesma quantidade de lançamentos.
- [ ] Investimentos: patrimônio e o resgate iguais ao app original.
- [ ] Acerto jun–out/2026 com share fechado e o pagamento registrado.
- [ ] Um lançamento novo de teste cria, edita e apaga (apague-o depois).
- [ ] Orçamento de julho: completar a categoria que faltou (R$ 1.200) olhando o app original.
- [ ] Backup: copie a planilha V2 (`Arquivo → Fazer uma cópia`) com o nome `Dueto V2 - pré-uso AAAA-MM-DD`.
- [ ] Avisar o Bam; o app original passa a ser só consulta. Não migrar de novo depois que a V2 tiver lançamentos novos
      sem antes revisar duplicidades (a chave de idempotência é data+descrição+valor+pagador+parcela).

## 7. Rollback

- Dados: restaurar a cópia da planilha feita no passo 6 (ou apagar as linhas migradas com `.ambiente-prod`-equivalente
  de `clean-mig.mjs`, sempre apontado à V2, nunca ao original).
- Código: reverter o merge em `main` (o deploy republica sozinho).
