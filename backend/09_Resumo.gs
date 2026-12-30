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
