// Testes offline de 05_Series.gs: roda os .gs reais com uma planilha simulada em memória.
// Uso: node backend/test-series.mjs   (não precisa de rede nem de Apps Script)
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
const ctx = {
  console,
  SpreadsheetApp: { getActiveSpreadsheet: () => ({ getSheetByName: (k) => tabs[k], insertSheet: (k) => (tabs[k] = sheet()) }) },
  Utilities: { getUuid: () => 'id' + ++n, formatDate: () => '' },
  Session: { getScriptTimeZone: () => 'America/Sao_Paulo' },
}
ctx.reset = () => { tabs = {} }
vm.createContext(ctx)
for (const f of ['00_Config', '01_Schema', '02_Sheets', '04_Crud', '05_Series'])
  vm.runInContext(fs.readFileSync(B + f + '.gs', 'utf8'), ctx)
const run = (code) => vm.runInContext(code, ctx)

const base = "{data:'2026-10-05',descricao:'Netflix',categoria:'Assinaturas',valor:50,pagador:'Bam',tipo:'individual',dono:'Bam'}"
const casos = []
const caso = (nome, fn) => casos.push([nome, fn])

caso('recorrente excluída (esta+futuras) não volta após extend_recorrentes', () => {
  run(`reset(); var base=${base}; createSerie_({table:'lancamentos',serie_tipo:'recorrente',data:base});
    var dez=readAll_('lancamentos').find(r=>r.competencia==='2026-12');
    deleteSerieForward_({table:'lancamentos',id:dez.id,scope:'forward'});`)
  const antes = run(`readAll_('lancamentos').length`)
  assert.equal(antes, 2)
  run(`extendRecorrentes_({through_competencia:'2026-12'})`)
  assert.equal(run(`readAll_('lancamentos').length`), 2)
  assert.equal(run(`readAll_('lancamentos').filter(r=>r.serie_tipo==='recorrente').length`), 0)
})

caso('excluir só esta linha da recorrente continua funcionando e não desanexa as demais', () => {
  run(`reset(); createSerie_({table:'lancamentos',serie_tipo:'recorrente',data:${base}});
    deleteSerieForward_({table:'lancamentos',id:readAll_('lancamentos')[3].id,scope:'this'});`)
  assert.equal(run(`readAll_('lancamentos').filter(r=>r.serie_tipo==='recorrente').length`), run('RECORRENTE_HORIZON_MESES') - 1)
})

caso('editar data e valor com esta+futuras move a data e desloca as futuras', () => {
  run(`reset(); var b=${base}; createSerie_({table:'lancamentos',serie_tipo:'recorrente',data:b});
    var nov=readAll_('lancamentos').find(r=>r.competencia==='2026-11');
    updateSerieForward_({table:'lancamentos',id:nov.id,scope:'forward',fields:Object.assign({},b,{data:'2026-11-20',valor:60})});`)
  const get = (m) => run(`readAll_('lancamentos').find(r=>r.competencia==='${m}' || r.data.slice(0,7)==='${m}')`)
  assert.equal(get('2026-11').data, '2026-11-20')
  assert.equal(get('2026-11').valor, 60)
  assert.equal(get('2026-12').data, '2026-12-20')
  assert.equal(get('2027-03').data, '2027-03-20')
  assert.equal(get('2026-10').data, '2026-10-05') // passada intacta
  assert.equal(get('2026-10').valor, 50)
})

caso('mudar só a data (sem campo propagável) também propaga nas futuras', () => {
  run(`reset(); var b=${base}; createSerie_({table:'lancamentos',serie_tipo:'recorrente',data:b});
    var nov=readAll_('lancamentos').find(r=>r.competencia==='2026-11');
    updateSerieForward_({table:'lancamentos',id:nov.id,scope:'forward',fields:{data:'2026-11-12'}});`)
  assert.equal(run(`readAll_('lancamentos').find(r=>r.competencia==='2027-01').data`), '2027-01-12')
})

caso('editar competencia de receita com esta+futuras desloca as futuras', () => {
  run(`reset(); createSerie_({table:'receitas',serie_tipo:'recorrente',data:{competencia:'2026-10',pessoa:'Bam',tipo:'salario',origem:'Empresa',valor:5000,conta_para_share:true}});
    var r=readAll_('receitas').find(x=>x.competencia==='2026-11');
    updateSerieForward_({table:'receitas',id:r.id,scope:'forward',fields:{competencia:'2026-12',valor:5100}});`)
  const rs = run(`readAll_('receitas').map(x=>x.competencia+':'+x.valor).sort()`)
  assert.ok(rs.includes('2026-10:5000'))
  assert.ok(rs.includes('2026-12:5100'))
  assert.ok(rs.includes('2027-01:5100'))
  assert.ok(!rs.includes('2026-11:5100'))
})

caso('parcelas importadas "(3/5)" ganham numeração própria por linha', () => {
  run(`reset(); createSerie_({table:'lancamentos',serie_tipo:'parcelado',parcela_total:3,data:Object.assign({},${base},{descricao:'TV (3/5)'})});`)
  const ds = run(`readAll_('lancamentos').map(r=>r.descricao)`)
  assert.deepEqual([...ds], ['TV (3/5)', 'TV (4/5)', 'TV (5/5)'])
})

caso('parcelado sem sufixo mantém a descrição igual', () => {
  run(`reset(); createSerie_({table:'lancamentos',serie_tipo:'parcelado',parcela_total:2,data:Object.assign({},${base},{descricao:'Sofá'})});`)
  assert.deepEqual([...run(`readAll_('lancamentos').map(r=>r.descricao)`)], ['Sofá', 'Sofá'])
})

caso('batch_create grava em bloco, preserva ordem e isola linha inválida', () => {
  run('reset()')
  const r = run(`JSON.stringify(batchCreate_({table:'lancamentos',items:[${base},{data:'2026-10-06'},${base.replace('Netflix','Spotify')}]}))`)
  const j = JSON.parse(r)
  assert.equal(j.count, 2)
  assert.deepEqual(j.results.map((x) => x.ok), [true, false, true])
  const lst = JSON.parse(run("JSON.stringify(readAll_('lancamentos'))"))
  assert.deepEqual(lst.map((x) => x.descricao), ['Netflix', 'Spotify'])
})

let falhas = 0
for (const [nome, fn] of casos) {
  try { fn(); console.log('ok   ', nome) } catch (e) { falhas++; console.log('FALHA', nome, '\n     ', e.message.split('\n')[0]) }
}
console.log(falhas ? `\n${falhas} falha(s)` : `\n${casos.length}/${casos.length} passaram`)
process.exit(falhas ? 1 : 0)
