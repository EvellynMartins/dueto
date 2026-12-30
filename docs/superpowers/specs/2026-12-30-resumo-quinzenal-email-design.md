# Resumo financeiro quinzenal por e-mail (design curto)

Status: aprovado pela Evellyn em 2026-12-30 ("pode seguir").

## Intenção
Evellyn e o Bam acompanharem juntos para onde o dinheiro foi, sem abrir o app. O Dueto manda um e-mail a cada quinzena com o resumo, e o Gemini escreve o comentário.

## Objetivos
- E-mail nos dias 1 e 16, às 8h, cobrindo os 15 dias anteriores (dia 1 cobre 16–fim do mês anterior; dia 16 cobre 1–15).
- Destinatários: e-mails da tabela `pessoas`. Se o do Bam estiver vazio, vai só para a Evellyn.
- Roda no Apps Script do backend, sem infraestrutura nova.

## Não-objetivos
- Dashboard, gráficos ou anexos. Envio por WhatsApp. Configurar a frequência pela UI.

## Anti-objetivos
- O Gemini nunca calcula nem inventa valores.
- Uma falha do Gemini não pode impedir o e-mail.
- A chave da API nunca vai para o código nem para o repositório.

## Abordagens consideradas
1. **Apps Script + MailApp + Gemini via UrlFetchApp (escolhida):** já está no backend, usa a conta Google, tem gatilho por tempo nativo e custo zero de infraestrutura.
2. GitHub Actions agendado chamando o backend: mais uma peça e mais segredos, sem ganho.
3. Serviço externo (n8n, Zapier): infra nova e dados financeiros saindo do ecossistema Google.

## Design
- Novo arquivo `backend/09_Resumo.gs`:
  - `calcularResumoQuinzena_(periodo)`: despesas da quinzena (por `data`), top 5 categorias e variação percentual em relação à quinzena anterior. Receitas só existem por mês (`competencia`), então o e-mail mostra "receitas do mês", "despesas do mês até aqui" e saldo do mês (call do plano, 2026-12-30, por limitação do schema). Os números saem direto da planilha.
  - `comentarGemini_(resumo)`: envia só o JSON já calculado ao Gemini e pede 3 a 5 frases em português. O timeout é curto, com 1 retry. Se falhar, devolve `null`.
  - `enviarResumoQuinzenal()`: monta o e-mail em HTML simples (números e depois o comentário, quando existir) e envia via `MailApp`.
  - `instalarGatilhoResumo()`: cria o gatilho diário às 8h. A função só envia nos dias 1 e 16, porque o Apps Script não tem gatilho "quinzenal".
- Chave: propriedade de script `GEMINI_API_KEY` (Propriedades do script). Modelo configurável, com padrão Flash.
- Rollout: primeiro no Apps Script de teste (HML, dados fictícios, com envio de teste manual) e depois no de V2.

## Restrições e riscos
- Nas versões gratuitas, o Google pode usar o que for enviado ao Gemini para melhorar modelos. Valores e categorias seriam enviados, e a Evellyn foi avisada. O plano pago não faz isso.
- O e-mail do Bam (`pessoas.email`) ainda está vazio, pendente adiado. O recurso funciona só para a Evellyn até isso ser preenchido.
- Cota do `MailApp` é suficiente (2 e-mails a cada 15 dias).

## Deixado para o construtor
- Layout exato do HTML do e-mail.
- Texto do prompt do Gemini (tom, tamanho).
- Nome do modelo padrão do Gemini.
