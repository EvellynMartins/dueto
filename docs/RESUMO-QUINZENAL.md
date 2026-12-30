# Resumo quinzenal por e-mail

Nos dias **1 e 16, às 8h**, o Apps Script manda um e-mail com o resumo da quinzena para os e-mails da aba `pessoas`
(quem tiver `email` preenchido). Dia 1 cobre 16–fim do mês anterior; dia 16 cobre 1–15.

- Despesas e categorias são **da quinzena**; receitas, despesas e saldo são **do mês** (receita só existe por mês).
- O Gemini escreve só o comentário, em cima de números já calculados. Se falhar ou não houver chave, o e-mail sai sem comentário.
- Código: `backend/09_Resumo.gs`. Testes offline: `node backend/test-resumo.mjs`.

## Configurar (uma vez por Apps Script: teste e V2)

1. Publique os `.gs` no Apps Script (fluxo de `AMBIENTE-TESTE.md` / `SUBIDA-PROD.md`).
2. Chave do Gemini: gere em https://aistudio.google.com/apikey. No Apps Script: Configurações do projeto → Propriedades do script →
   adicione `GEMINI_API_KEY`. (Opcional: `GEMINI_MODEL`, padrão `gemini-3.5-flash-lite`.) Nunca coloque a chave no código ou no git.
3. No editor, rode `enviarResumoTeste`. Aceite as permissões (enviar e-mail e requisições externas). O e-mail chega só para quem está logado.
4. Rode `instalarGatilhoResumo` uma vez. Rodar de novo não duplica o gatilho.
5. Confirme que `pessoas.email` está preenchido (Evellyn e Bam). Sem e-mail, ninguém recebe.

## Privacidade

Ao Gemini vão só totais e nomes de categoria (sem descrições, sem e-mails). No plano **gratuito** da API o Google pode usar o
conteúdo enviado para melhorar modelos; o plano pago não. Para desligar o comentário, apague `GEMINI_API_KEY`.

## Ativação

Preencha ao ativar na V2: data ____ / primeiro envio esperado: dia 1 ou 16 seguinte.
