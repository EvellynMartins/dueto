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

let falhas = 0
for (const [nome, fn] of casos) {
  try { fn(); console.log('ok   ', nome) } catch (e) { falhas++; console.log('FALHA', nome, '\n     ', e.message.split('\n')[0]) }
}
console.log(falhas ? `\n${falhas} falha(s)` : `\n${casos.length}/${casos.length} passaram`)
process.exit(falhas ? 1 : 0)
