import fs from 'node:fs'
import crypto from 'node:crypto'
const D = (process.argv[2] || 'extracao') + '/'
const br = (s) => Number(String(s).replace(/[^\d,.-]/g, '').replace(/\./g, '').replace(',', '.'))
const iso = (s) => s.split('/').reverse().join('-')
const mm = (a, m) => `${a}-${String(m).padStart(2, '0')}`
const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim()
const uuid = (k) => { const h = crypto.createHash('md5').update(k).digest('hex'); return `${h.slice(0,8)}-${h.slice(8,12)}-${h.slice(12,16)}-${h.slice(16,20)}-${h.slice(20,32)}` }

const lanc = [], rec = [], avisos = []
for (const ano of [2026, 2027]) for (let m = 1; m <= 12; m++) {
  const comp = mm(ano, m)
  const fd = `${D}despesas-${comp}.json`, fr = `${D}receitas-${comp}.json`
  if (fs.existsSync(fd)) for (const r of JSON.parse(fs.readFileSync(fd)).rows) {
    const [data, cat, tit, pag] = r.meta
    const tipo = tit.replace('· ', '') === 'conjunta' ? 'conjunto' : 'individual'
    const dono = tipo === 'conjunto' ? '' : tit.replace('· ', '')
    const o = { data: iso(data), competencia: comp, descricao: r.titulo, categoria: cat.replace('· ', ''), valor: br(r.valor), pagador: pag.replace('· pagou ', ''), tipo, dono, serie_id: '', serie_tipo: '', parcela_num: 0, parcela_total: 0 }
    const p = r.badge.match(/^(\d+)\/(\d+)$/)
    if (p) { o.serie_tipo = 'parcelado'; o.parcela_num = +p[1]; o.parcela_total = +p[2]; o.serie_id = uuid(`P|${norm(o.descricao)}|${o.categoria}|${o.pagador}|${o.tipo}|${o.dono}|${o.parcela_total}|${o.valor}`) }
    else if (r.badge === '↻') { o.serie_tipo = 'recorrente'; o.serie_id = uuid(`R|${norm(o.descricao)}|${o.categoria}|${o.pagador}|${o.tipo}|${o.dono}`) }
    lanc.push(o)
  }
  if (fs.existsSync(fr)) for (const r of JSON.parse(fs.readFileSync(fr)).rows) {
    const [pessoa, tipo] = r.titulo.split(' · ')
    const o = { competencia: comp, pessoa, tipo, origem: (r.meta[0] || '').replace(/\s*·\s*$/, ''), valor: br(r.valor), conta_para_share: /share/.test(r.meta.join(' ')), serie_id: '', serie_tipo: '', parcela_num: 0, parcela_total: 0 }
    if (r.badge === '↻') { o.serie_tipo = 'recorrente'; o.serie_id = uuid(`RR|${pessoa}|${tipo}`) }
    rec.push(o)
  }
}
// share fechado (06..10) e acerto pago
const share = [], pagos = []
for (let m = 6; m <= 12; m++) {
  const a = JSON.parse(fs.readFileSync(`${D}acerto-2026-${String(m).padStart(2, '0')}.json`)).texto
  const s = a.match(/Bam ([\d.]+)% · Evellyn ([\d.]+)%, (fechado|preview)/)
  if (s && s[3] === 'fechado') { share.push({ competencia: mm(2026, m), pessoa: 'Bam', share: +s[1] / 100, fechado_em: '' }, { competencia: mm(2026, m), pessoa: 'Evellyn', share: +s[2] / 100, fechado_em: '' }) }
  const i = a.indexOf('Pagamentos registrados')
  if (i >= 0) { const L = a.slice(i).split('\n'); const [de, para] = L[1].split(' → '); pagos.push({ data: iso(L[3]), competencia: mm(2026, m), de, para, valor: br(L[2]), descricao: L[4].replace('· ', '') }) }
}
// Investimentos: lidos do texto extraído da tela (investimentos.json), sem valores fixos no código.
const inv = { investimentos_saldos: [], investimentos_movimentos: [] }
{ const L = JSON.parse(fs.readFileSync(D + 'investimentos.json')).texto.replace(/\u00a0/g, ' ').split('\n')
  const sec = (ini, fim) => L.slice(L.findIndex((l) => l.startsWith(ini)) + 1, fim ? L.findIndex((l) => l.startsWith(fim)) : undefined)
  const bl = (arr) => { const o = []; for (let i = 0; i < arr.length; i++) if (arr[i] === '×') o.push(arr.slice(i - 4, i)); return o }
  for (const [nome, v, d, t] of bl(sec('Saldos (', 'Aportes &'))) { const [ativo, inst] = nome.split(' · '); inv.investimentos_saldos.push({ data: iso(d), titular: t.replace('· ', ''), instituicao: inst || '', ativo, valor_saldo: br(v) }) }
  for (const [nome, v, d, t] of bl(sec('Aportes &'))) { const m = nome.match(/^[↑↓] (Aporte|Resgate) — (.+)$/); const [ativo, inst] = m[2].split(' · '); inv.investimentos_movimentos.push({ data: iso(d), titular: t.replace('· ', ''), instituicao: inst || '', ativo, tipo: m[1].toLowerCase(), valor: Math.abs(br(v)) }) } }
// orçamento (só jul/2026 tem limites)
const orc = []
{ const t = JSON.parse(fs.readFileSync(`${D}orcamento-2026-07.json`)).texto.replace(/\u00a0/g,' ').split('\n')
  for (let i = 0; i < t.length; i++) { const mt = (t[i + 1] || '').match(/^R\$\s*[\d.,]+\s*\/\s*R\$\s*([\d.,]+)\s*$/); if (mt) orc.push({ competencia: '2026-07', categoria: t[i], limite: br(mt[1]) }) } }
// auto_categorias: descrição normalizada -> categoria (só quando consistente), hits = ocorrências 2026
const cnt = {}
for (const l of lanc.filter(l => l.competencia.startsWith('2026'))) { const k = norm(l.descricao); (cnt[k] ||= {})[l.categoria] = ((cnt[k] ||= {})[l.categoria] || 0) + 1 }
const auto = Object.entries(cnt).filter(([, c]) => Object.keys(c).length === 1).map(([k, c]) => ({ substring: k, categoria: Object.keys(c)[0], hits: Object.values(c)[0] }))
const amb = Object.entries(cnt).filter(([, c]) => Object.keys(c).length > 1).map(([k, c]) => `${k}: ${JSON.stringify(c)}`)
const out = { lancamentos: lanc, receitas: rec, ...inv, orcamento: orc, acertos_pagos: pagos, share_mensal: share, auto_categorias: auto }
fs.writeFileSync(process.argv[3] || 'origem-producao.json', JSON.stringify(out, null, 1))
const s26 = lanc.filter(l => l.competencia.startsWith('2026')).reduce((s, l) => s + l.valor, 0)
console.log('lancamentos', lanc.length, '(2026:', lanc.filter(l => l.competencia.startsWith('2026')).length, 'soma 2026', s26.toFixed(2), ') receitas', rec.length, 'saldos 2 mov 1 orc', orc.length, 'pagos', pagos.length, 'share', share.length, 'auto', auto.length)
console.log('categorias ambíguas (descrições com >1 categoria):', amb.length, amb.slice(0, 8))
console.log('pagadores:', [...new Set(lanc.map(l => l.pagador))], 'tipos/donos:', [...new Set(lanc.map(l => l.tipo + '/' + l.dono))])
console.log('orc', orc, 'pagos', pagos)
