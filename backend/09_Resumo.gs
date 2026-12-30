/**
 * Resumo financeiro quinzenal por e-mail (dias 1 e 16, 8h).
 * Números calculados aqui; o Gemini só escreve o comentário em cima deles.
 * Nenhuma action nova na web: tudo roda por gatilho de tempo.
 */

function pad2_(n) { return ('0' + n).slice(-2); }

/** Último dia (número) do mês y/m (m 1–12), sem depender de fuso. */
function ultimoDiaDoMes_(y, m) { return new Date(Date.UTC(y, m, 0)).getUTCDate(); }

/**
 * Período resumido quando `hoje` é dia 1 ou 16; null nos outros dias.
 * Dia 16 → 1–15 do mês; dia 1 → 16–fim do mês anterior.
 * iniAnt/fimAnt = a quinzena imediatamente anterior (para a variação).
 * competencia = mês de `fim`.
 */
function periodoQuinzena_(hoje) {
  var p = String(hoje).split('-');
  var y = Number(p[0]), m = Number(p[1]), d = Number(p[2]);
  function ymd(yy, mm, dd) { return yy + '-' + pad2_(mm) + '-' + pad2_(dd); }
  function mesAnterior(yy, mm) { return mm === 1 ? [yy - 1, 12] : [yy, mm - 1]; }
  if (d === 16) {
    var a = mesAnterior(y, m);
    return {
      ini: ymd(y, m, 1), fim: ymd(y, m, 15),
      iniAnt: ymd(a[0], a[1], 16), fimAnt: ymd(a[0], a[1], ultimoDiaDoMes_(a[0], a[1])),
      competencia: y + '-' + pad2_(m),
    };
  }
  if (d === 1) {
    var b = mesAnterior(y, m);
    return {
      ini: ymd(b[0], b[1], 16), fim: ymd(b[0], b[1], ultimoDiaDoMes_(b[0], b[1])),
      iniAnt: ymd(b[0], b[1], 1), fimAnt: ymd(b[0], b[1], 15),
      competencia: b[0] + '-' + pad2_(b[1]),
    };
  }
  return null;
}

function round2_(n) { return Math.round(n * 100) / 100; }

/**
 * Totais do período. Despesas por `data` (quinzena); receitas só existem por mês
 * (`competencia`), então receitasMes/despesasMes/saldoMes são do mês de `fim`
 * (despesasMes: do dia 1 do mês até `fim`).
 */
function calcularResumoQuinzena_(periodo) {
  var lancs = readAll_('lancamentos');
  var receitas = readAll_('receitas');
  var inicioMes = periodo.competencia + '-01';
  var porCategoria = {};
  var atual = 0, anterior = 0, mes = 0;
  lancs.forEach(function (l) {
    var data = String(l.data);
    var valor = Number(l.valor) || 0;
    if (data >= periodo.ini && data <= periodo.fim) {
      atual += valor;
      porCategoria[l.categoria] = (porCategoria[l.categoria] || 0) + valor;
    }
    if (data >= periodo.iniAnt && data <= periodo.fimAnt) anterior += valor;
    if (data >= inicioMes && data <= periodo.fim) mes += valor;
  });
  var receitasMes = 0;
  receitas.forEach(function (r) {
    if (String(r.competencia) === periodo.competencia) receitasMes += Number(r.valor) || 0;
  });
  var top = Object.keys(porCategoria).map(function (c) {
    return { categoria: c, valor: round2_(porCategoria[c]) };
  }).sort(function (a, b) { return b.valor - a.valor; }).slice(0, 5);
  return {
    ini: periodo.ini, fim: periodo.fim, competencia: periodo.competencia,
    despesasQuinzena: round2_(atual),
    despesasQuinzenaAnterior: round2_(anterior),
    variacaoPct: anterior > 0 ? Math.round(((atual - anterior) / anterior) * 100) : null,
    topCategorias: top,
    receitasMes: round2_(receitasMes),
    despesasMes: round2_(mes),
    saldoMes: round2_(receitasMes - mes),
  };
}

// ---------- Gemini ----------

var GEMINI_MODELO_PADRAO = 'gemini-3.5-flash-lite';

/**
 * Comentário de 3 a 5 frases sobre o resumo, ou null se algo falhar.
 * Recebe SÓ o resumo numérico (nada de e-mails ou descrições). Chave em
 * propriedade de script, enviada no header (nunca na URL nem no log).
 */
function comentarGemini_(resumo) {
  var props = PropertiesService.getScriptProperties();
  var chave = props.getProperty('GEMINI_API_KEY');
  if (!chave) return null;
  var modelo = props.getProperty('GEMINI_MODEL') || GEMINI_MODELO_PADRAO;
  var url = 'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(modelo) + ':generateContent';
  var prompt = 'Você escreve o comentário de um e-mail quinzenal de finanças de um casal. ' +
    'Escreva de 3 a 5 frases em português do Brasil, tom leve e direto, sem listas e sem markdown. ' +
    'Use SOMENTE os números do JSON abaixo; não invente valores nem categorias. ' +
    'Destaque a maior categoria, a variação em relação à quinzena anterior (se existir) e o saldo do mês.\n\n' +
    JSON.stringify(resumo);
  var opts = {
    method: 'post',
    contentType: 'application/json',
    headers: { 'x-goog-api-key': chave },
    payload: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }),
    muteHttpExceptions: true,
  };
  for (var tentativa = 0; tentativa < 2; tentativa++) {
    var codigo = 0;
    try {
      var resp = UrlFetchApp.fetch(url, opts);
      codigo = resp.getResponseCode();
      if (codigo === 200) {
        var j = JSON.parse(resp.getContentText());
        var partes = (j && j.candidates && j.candidates[0] && j.candidates[0].content &&
          j.candidates[0].content.parts) || [];
        // Junta só as partes de texto da resposta (ignora partes de raciocínio).
        var texto = partes.filter(function (p) { return p && p.text && !p.thought; })
          .map(function (p) { return p.text; }).join('').trim();
        return texto || null;
      }
    } catch (e) {
      codigo = 0; // exceção de rede ou JSON inválido: trata como falha
      if (e instanceof SyntaxError) { console.log('gemini: resposta inválida'); return null; }
    }
    if (codigo !== 0 && codigo < 500) { console.log('gemini: http ' + codigo); return null; }
    if (tentativa === 0) Utilities.sleep(1500);
  }
  console.log('gemini: falhou após retry');
  return null;
}

// ---------- E-mail ----------

function escapeHtml_(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** 1234.5 → "R$ 1.234,50" (sem Intl, que é limitado no Apps Script). */
function brl_(n) {
  var neg = n < 0;
  var s = Math.abs(n).toFixed(2).split('.');
  s[0] = s[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return (neg ? '-' : '') + 'R$ ' + s[0] + ',' + s[1];
}

function ddmm_(ymd) { var p = String(ymd).split('-'); return p[2] + '/' + p[1]; }

function montarEmailResumo_(resumo, comentario) {
  var assunto = 'Dueto · resumo ' + ddmm_(resumo.ini) + ' a ' + ddmm_(resumo.fim);
  var variacao = '';
  if (resumo.variacaoPct !== null && resumo.variacaoPct !== undefined) {
    var sinal = resumo.variacaoPct > 0 ? '+' : '';
    variacao = ' <span style="color:#666">(' + sinal + resumo.variacaoPct + '% vs. quinzena anterior)</span>';
  }
  var linhasCat = resumo.topCategorias.map(function (c) {
    return '<tr><td style="padding:2px 12px 2px 0">' + escapeHtml_(c.categoria) + '</td><td style="text-align:right">' + brl_(c.valor) + '</td></tr>';
  }).join('');
  var html = '<div style="font-family:Arial,sans-serif;max-width:480px;color:#222">' +
    '<h2 style="margin:0 0 8px">Resumo de ' + ddmm_(resumo.ini) + ' a ' + ddmm_(resumo.fim) + '</h2>' +
    '<p style="margin:4px 0"><b>Despesas da quinzena:</b> ' + brl_(resumo.despesasQuinzena) + variacao + '</p>' +
    (linhasCat ? '<table style="margin:8px 0;border-collapse:collapse">' + linhasCat + '</table>' : '') +
    '<p style="margin:12px 0 4px"><b>No mês (' + escapeHtml_(resumo.competencia) + '):</b></p>' +
    '<p style="margin:2px 0">Receitas: ' + brl_(resumo.receitasMes) + '</p>' +
    '<p style="margin:2px 0">Despesas até aqui: ' + brl_(resumo.despesasMes) + '</p>' +
    '<p style="margin:2px 0">Saldo: <b>' + brl_(resumo.saldoMes) + '</b></p>' +
    (comentario ? '<div data-comentario="1" style="margin-top:16px;padding:10px;background:#f4f4f8;border-radius:6px">' + escapeHtml_(comentario) + '</div>' : '') +
    '</div>';
  return { assunto: assunto, html: html };
}

// ---------- Envio ----------

function destinatariosResumo_() {
  return readAll_('pessoas').map(function (p) { return String(p.email || '').trim(); })
    .filter(function (e) { return e; });
}

/** Núcleo testável: `hoje` = 'YYYY-MM-DD'. opts.apenasPara substitui os destinatários. */
function enviarResumoQuinzenal_(hoje, opts) {
  var periodo = periodoQuinzena_(hoje);
  if (!periodo) return { enviado: false, motivo: 'fora_do_dia' };
  var para = opts && opts.apenasPara ? [opts.apenasPara] : destinatariosResumo_();
  if (!para.length) {
    console.log('resumo: nenhum e-mail em pessoas.email');
    return { enviado: false, motivo: 'sem_destinatarios' };
  }
  var resumo = calcularResumoQuinzena_(periodo);
  var email = montarEmailResumo_(resumo, comentarGemini_(resumo));
  MailApp.sendEmail({ to: para.join(','), subject: email.assunto, htmlBody: email.html });
  return { enviado: true, destinatarios: para };
}

/** Entrada do gatilho diário das 8h. */
function enviarResumoQuinzenal() {
  var hoje = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
  return enviarResumoQuinzenal_(hoje);
}

/** Ensaio manual no editor: simula o dia 16 do mês atual e manda só para quem está logado. */
function enviarResumoTeste() {
  var hoje = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM');
  return enviarResumoQuinzenal_(hoje + '-16', { apenasPara: Session.getActiveUser().getEmail() });
}

// ---------- Gatilho ----------

/** Rodar uma vez no editor. Idempotente: troca o gatilho existente por um diário às 8h. */
function instalarGatilhoResumo() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'enviarResumoQuinzenal') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('enviarResumoQuinzenal').timeBased().everyDays(1).atHour(8).create();
}
