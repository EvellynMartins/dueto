// Testes offline de 09_Resumo.gs: roda os .gs reais com planilha e serviços Google simulados.
// Uso: node backend/test-resumo.mjs   (não precisa de rede nem de Apps Script)
import fs from 'node:fs'
import vm from 'node:vm'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const B = path.dirname(fileURLToPath(import.meta.url)) + '/'
let tabs = {}
const sheet = () => {
  const d = []
  const range = (r, c, nr = 1, nc = 1) => ({
    setValues(v) { v.forEach((row, i) => { d[r - 1 + i] = d[r - 1 + i] || []; row.forEach((x, j) => (d[r - 1 + i][c - 1 + j] = x)) }); return this },
    getValues: () => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => (d[r - 1 + i] || [])[c - 1 + j] ?? '')),
    setFontWeight() { return this }, setNumberFormat() { return this },
  })
  return {
    getRange: range, getDataRange: () => range(1, 1, d.length, d[0].length),
    getLastRow: () => d.length, getLastColumn: () => (d[0] ? d[0].length : 0), getMaxRows: () => 1000, setFrozenRows() {},
    appendRow: (a) => d.push([...a]), deleteRow: (i) => d.splice(i - 1, 1),
  }
}
let n = 0
// Serviços Google simulados (configuráveis pelos testes via ctx.mock).
const mock = { props: {}, fetchCalls: [], fetchResp: [], mails: [], triggers: [], newTriggerCalls: [] }
const ctx = {
  console: { log() {}, error() {}, warn() {} },
  SpreadsheetApp: { getActiveSpreadsheet: () => ({ getSheetByName: (k) => tabs[k], insertSheet: (k) => (tabs[k] = sheet()) }) },
  Utilities: {
    getUuid: () => 'id' + ++n,
    formatDate: (dt) => dt.toISOString().slice(0, 10),
    sleep() {},
  },
  Session: { getScriptTimeZone: () => 'America/Sao_Paulo', getActiveUser: () => ({ getEmail: () => 'eu@teste.com' }) },
  PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => (k in mock.props ? mock.props[k] : null) }) },
  UrlFetchApp: {
    fetch(url, opts) {
      mock.fetchCalls.push({ url, opts })
      const r = mock.fetchResp.length > 1 ? mock.fetchResp.shift() : mock.fetchResp[0]
      if (r instanceof Error) throw r
      return { getResponseCode: () => r.code, getContentText: () => r.body }
    },
  },
  MailApp: { sendEmail: (m) => mock.mails.push(m) },
  ScriptApp: {
    getProjectTriggers: () => mock.triggers,
    deleteTrigger: (t) => { mock.triggers = mock.triggers.filter((x) => x !== t) },
    newTrigger(fn) {
      const t = { fn, hora: null, getHandlerFunction: () => fn }
      const b = {
        timeBased: () => b, everyDays: () => b,
        atHour: (h) => { t.hora = h; return b },
        create: () => { mock.triggers.push(t); mock.newTriggerCalls.push(t); return t },
      }
      return b
    },
  },
  mock,
}
ctx.reset = () => {
  tabs = {}
  mock.props = {}; mock.fetchCalls = []; mock.fetchResp = []; mock.mails = []; mock.triggers = []; mock.newTriggerCalls = []
}
vm.createContext(ctx)
for (const f of ['00_Config', '01_Schema', '02_Sheets', '09_Resumo'])
  vm.runInContext(fs.readFileSync(B + f + '.gs', 'utf8'), ctx)
const run = (code) => vm.runInContext(code, ctx)
const json = (code) => JSON.parse(run(`JSON.stringify(${code})`))
// Grava linhas (objetos) na aba simulada, na ordem do header do SCHEMA.
const semear = (tabela, linhas) => run(`(function(){var sh=getOrCreateSheet_('${tabela}');var h=readHeader_(sh);
  ${JSON.stringify(linhas)}.forEach(function(o){sh.appendRow(h.map(function(c){return o[c]===undefined?'':o[c]}))})})()`)

const casos = []
const caso = (nome, fn) => casos.push([nome, fn])

// ---------- Task 1: período e cálculo ----------
caso('periodoQuinzena_: dia 16 cobre 1–15 do mês', () => {
  assert.deepEqual(json(`periodoQuinzena_('2026-12-16')`),
    { ini: '2026-12-01', fim: '2026-12-15', iniAnt: '2026-11-16', fimAnt: '2026-11-30', competencia: '2026-12' })
})
caso('periodoQuinzena_: dia 1 cobre 16–fim do mês anterior', () => {
  assert.deepEqual(json(`periodoQuinzena_('2026-12-01')`),
    { ini: '2026-11-16', fim: '2026-11-30', iniAnt: '2026-11-01', fimAnt: '2026-11-15', competencia: '2026-11' })
})
caso('periodoQuinzena_: 1º de janeiro cai em dezembro do ano anterior', () => {
  const p = json(`periodoQuinzena_('2027-01-01')`)
  assert.equal(p.ini, '2026-12-16'); assert.equal(p.fim, '2026-12-31'); assert.equal(p.competencia, '2026-12')
})
caso('periodoQuinzena_: 1º de março respeita fevereiro (28 e 29 dias)', () => {
  assert.equal(json(`periodoQuinzena_('2027-03-01')`).fim, '2027-02-28')
  assert.equal(json(`periodoQuinzena_('2028-03-01')`).fim, '2028-02-29')
})
caso('periodoQuinzena_: dia fora de 1/16 devolve null', () => {
  assert.equal(run(`periodoQuinzena_('2026-12-10')`), null)
})
const periodo = `{ini:'2026-12-01',fim:'2026-12-15',iniAnt:'2026-11-16',fimAnt:'2026-11-30',competencia:'2026-12'}`
const lanc = (data, categoria, valor) => ({ id: 'l' + ++n, data, competencia: data.slice(0, 7), descricao: 'x', categoria, valor, pagador: 'Bam', tipo: 'conjunto' })
caso('calcularResumoQuinzena_: totais, variação, top e saldo do mês', () => {
  run('reset()')
  semear('lancamentos', [
    lanc('2026-12-03', 'Mercado', 100), lanc('2026-12-10', 'Mercado', 50), lanc('2026-12-12', 'Lazer', 30),
    lanc('2026-11-20', 'Mercado', 90), lanc('2026-12-20', 'Lazer', 999), lanc('2026-10-01', 'Lazer', 777),
  ])
  semear('receitas', [{ id: 'r1', competencia: '2026-12', pessoa: 'Bam', tipo: 'salario', valor: 1000 }, { id: 'r2', competencia: '2026-11', pessoa: 'Bam', tipo: 'salario', valor: 5 }])
  const r = json(`calcularResumoQuinzena_(${periodo})`)
  assert.equal(r.despesasQuinzena, 180)
  assert.equal(r.despesasQuinzenaAnterior, 90)
  assert.equal(r.variacaoPct, 100)
  assert.deepEqual(r.topCategorias[0], { categoria: 'Mercado', valor: 150 })
  assert.equal(r.receitasMes, 1000)
  assert.equal(r.despesasMes, 180)
  assert.equal(r.saldoMes, r.receitasMes - r.despesasMes)
})
caso('calcularResumoQuinzena_: quinzena sem lançamentos', () => {
  run('reset()')
  const r = json(`calcularResumoQuinzena_(${periodo})`)
  assert.equal(r.despesasQuinzena, 0); assert.deepEqual(r.topCategorias, [])
})
caso('calcularResumoQuinzena_: anterior zerada → variacaoPct null', () => {
  run('reset()'); semear('lancamentos', [lanc('2026-12-03', 'Mercado', 100)])
  assert.equal(json(`calcularResumoQuinzena_(${periodo})`).variacaoPct, null)
})
caso('calcularResumoQuinzena_: no máximo 5 categorias no top', () => {
  run('reset()'); semear('lancamentos', ['A', 'B', 'C', 'D', 'E', 'F', 'G'].map((c, i) => lanc('2026-12-03', c, 10 + i)))
  const t = json(`calcularResumoQuinzena_(${periodo})`).topCategorias
  assert.equal(t.length, 5); assert.equal(t[0].categoria, 'G')
})

// ---------- Task 2: Gemini, e-mail e envio ----------
const resumoOk = `{ini:'2026-12-01',fim:'2026-12-15',competencia:'2026-12',despesasQuinzena:180,despesasQuinzenaAnterior:90,variacaoPct:100,topCategorias:[{categoria:'Mercado',valor:150}],receitasMes:1000,despesasMes:180,saldoMes:820}`
const okGemini = (t) => ({ code: 200, body: JSON.stringify({ candidates: [{ content: { parts: [{ text: t }] } }] }) })
caso('comentarGemini_: devolve o texto; chave só no header, nunca na URL', () => {
  run('reset()'); ctx.mock.props.GEMINI_API_KEY = 'CHAVE-SECRETA'; ctx.mock.fetchResp = [okGemini('Gastaram mais em Mercado.')]
  assert.equal(run(`comentarGemini_(${resumoOk})`), 'Gastaram mais em Mercado.')
  const c = ctx.mock.fetchCalls[0]
  assert.equal(c.opts.headers['x-goog-api-key'], 'CHAVE-SECRETA')
  assert.ok(!c.url.includes('CHAVE-SECRETA'))
  assert.ok(c.url.includes('generativelanguage.googleapis.com'))
})
caso('comentarGemini_: junta partes de texto e ignora partes de raciocínio; modelo padrão atual', () => {
  run('reset()'); ctx.mock.props.GEMINI_API_KEY = 'k'
  ctx.mock.fetchResp = [{ code: 200, body: JSON.stringify({ candidates: [{ content: { parts: [{ text: 'pensando...', thought: true }, { text: 'Frase um. ' }, { text: 'Frase dois.' }] } }] }) }]
  assert.equal(run(`comentarGemini_(${resumoOk})`), 'Frase um. Frase dois.')
  assert.ok(ctx.mock.fetchCalls[0].url.includes('/models/gemini-3.5-flash-lite:'))
})
caso('comentarGemini_: sem GEMINI_API_KEY não chama a rede', () => {
  run('reset()'); ctx.mock.fetchResp = [okGemini('x')]
  assert.equal(run(`comentarGemini_(${resumoOk})`), null)
  assert.equal(ctx.mock.fetchCalls.length, 0)
})
caso('comentarGemini_: 500 duas vezes → null após exatamente 2 chamadas', () => {
  run('reset()'); ctx.mock.props.GEMINI_API_KEY = 'k'; ctx.mock.fetchResp = [{ code: 500, body: '' }]
  assert.equal(run(`comentarGemini_(${resumoOk})`), null)
  assert.equal(ctx.mock.fetchCalls.length, 2)
})
caso('comentarGemini_: exceção de rede → null', () => {
  run('reset()'); ctx.mock.props.GEMINI_API_KEY = 'k'; ctx.mock.fetchResp = [new Error('timeout')]
  assert.equal(run(`comentarGemini_(${resumoOk})`), null)
})
caso('comentarGemini_: 200 sem candidates ou com texto vazio → null, 1 chamada', () => {
  for (const body of [{ code: 200, body: '{}' }, okGemini('   '), { code: 200, body: 'não é json' }]) {
    run('reset()'); ctx.mock.props.GEMINI_API_KEY = 'k'; ctx.mock.fetchResp = [body]
    assert.equal(run(`comentarGemini_(${resumoOk})`), null)
    assert.equal(ctx.mock.fetchCalls.length, 1)
  }
})
caso('comentarGemini_: payload tem os números e nenhum e-mail ou descrição', () => {
  run('reset()'); semear('pessoas', [{ id: 'p1', nome: 'Bam', cor: '#fff', email: 'bam@x.com' }])
  ctx.mock.props.GEMINI_API_KEY = 'k'; ctx.mock.fetchResp = [okGemini('ok')]
  run(`comentarGemini_(${resumoOk})`)
  const corpo = ctx.mock.fetchCalls[0].opts.payload
  assert.ok(corpo.includes('180') && corpo.includes('Mercado'))
  assert.ok(!corpo.includes('bam@x.com'))
})
caso('montarEmailResumo_: escapa HTML, sem % se variação null, sem bloco se comentário null', () => {
  const r = `{ini:'2026-12-01',fim:'2026-12-15',competencia:'2026-12',despesasQuinzena:10,despesasQuinzenaAnterior:0,variacaoPct:null,topCategorias:[{categoria:'A<i>&"x',valor:10}],receitasMes:100,despesasMes:10,saldoMes:90}`
  const e = json(`montarEmailResumo_(${r}, null)`)
  assert.ok(!e.html.includes('<i>')); assert.ok(e.html.includes('A&lt;i&gt;&amp;&quot;x'))
  assert.ok(!e.html.includes('%')); assert.ok(!e.html.includes('data-comentario'))
  assert.equal(e.assunto, 'Dueto · resumo 01/12 a 15/12')
  const e2 = json(`montarEmailResumo_(${resumoOk}, 'Texto <script>')`)
  assert.ok(e2.html.includes('data-comentario')); assert.ok(e2.html.includes('Texto &lt;script&gt;')); assert.ok(e2.html.includes('100%'))
})
const pessoas = (...emails) => semear('pessoas', emails.map((e, i) => ({ id: 'p' + i, nome: ['Bam', 'Evellyn'][i], cor: '#fff', email: e })))
caso('enviarResumoQuinzenal_: fora do dia não envia', () => {
  run('reset()'); pessoas('a@x.com', 'b@x.com')
  assert.deepEqual(json(`enviarResumoQuinzenal_('2026-12-10')`), { enviado: false, motivo: 'fora_do_dia' })
  assert.equal(ctx.mock.mails.length, 0)
})
caso('enviarResumoQuinzenal_: dois e-mails → um envio para os dois', () => {
  run('reset()'); pessoas('a@x.com', 'b@x.com')
  const r = json(`enviarResumoQuinzenal_('2026-12-16')`)
  assert.equal(r.enviado, true); assert.equal(ctx.mock.mails.length, 1)
  assert.equal(ctx.mock.mails[0].to, 'a@x.com,b@x.com')
})
caso('enviarResumoQuinzenal_: só um e-mail preenchido → só ele', () => {
  run('reset()'); pessoas('', 'b@x.com'); run(`enviarResumoQuinzenal_('2026-12-16')`)
  assert.equal(ctx.mock.mails[0].to, 'b@x.com')
})
caso('enviarResumoQuinzenal_: nenhum e-mail → não envia', () => {
  run('reset()'); pessoas('', '')
  assert.deepEqual(json(`enviarResumoQuinzenal_('2026-12-16')`), { enviado: false, motivo: 'sem_destinatarios' })
  assert.equal(ctx.mock.mails.length, 0)
})
caso('enviarResumoQuinzenal_: Gemini falhando não impede o e-mail', () => {
  run('reset()'); pessoas('a@x.com', ''); ctx.mock.props.GEMINI_API_KEY = 'k'; ctx.mock.fetchResp = [{ code: 500, body: '' }]
  assert.equal(json(`enviarResumoQuinzenal_('2026-12-16')`).enviado, true)
  assert.equal(ctx.mock.mails.length, 1); assert.ok(!ctx.mock.mails[0].htmlBody.includes('data-comentario'))
})
caso('enviarResumoQuinzenal_: apenasPara substitui os destinatários', () => {
  run('reset()'); pessoas('a@x.com', 'b@x.com'); run(`enviarResumoQuinzenal_('2026-12-16', {apenasPara:'x@y.com'})`)
  assert.equal(ctx.mock.mails[0].to, 'x@y.com')
})
caso('enviarResumoQuinzenal (gatilho): usa a data de hoje e não quebra fora do dia', () => {
  run('reset()'); pessoas('a@x.com', 'b@x.com'); run('enviarResumoQuinzenal()')
  assert.ok(ctx.mock.mails.length <= 1)
})

// ---------- Task 3: gatilho ----------
caso('instalarGatilhoResumo: idempotente, um só gatilho diário às 8h', () => {
  run('reset()'); run('instalarGatilhoResumo()'); run('instalarGatilhoResumo()')
  const t = ctx.mock.triggers.filter((x) => x.fn === 'enviarResumoQuinzenal')
  assert.equal(t.length, 1); assert.equal(t[0].hora, 8)
})
caso('instalarGatilhoResumo: não remove gatilhos de outras funções', () => {
  run('reset()'); const outro = { fn: 'outraCoisa', getHandlerFunction: () => 'outraCoisa' }; ctx.mock.triggers.push(outro)
  run('instalarGatilhoResumo()')
  assert.ok(ctx.mock.triggers.includes(outro))
})

let falhas = 0
for (const [nome, fn] of casos) {
  try { fn(); console.log('ok   ', nome) } catch (e) { falhas++; console.log('FALHA', nome, '\n     ', e.message.split('\n')[0]) }
}
console.log(falhas ? `\n${falhas} falha(s)` : `\n${casos.length}/${casos.length} passaram`)
process.exit(falhas ? 1 : 0)
