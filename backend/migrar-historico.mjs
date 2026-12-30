// Migra lançamentos e receitas da planilha ORIGINAL para a V2.
//
// Uso (dry-run é o padrão — não grava nada):
//   node backend/migrar-historico.mjs <origem.json>
//   node backend/migrar-historico.mjs <origem.json> --aplicar
//
// Variáveis de ambiente (destino = V2; use o ambiente de TESTE para ensaiar):
//   VITE_API_URL   URL /exec do Web App de destino
//   API_TOKEN      SERVICE_TOKEN do destino (nunca commitar nem imprimir)
//
// <origem.json> aceita dois formatos por tabela:
//   { "lancamentos": [ {data, competencia, descricao, ...}, ... ], "receitas": [...] }
//   { "lancamentos": [ [cabeçalho...], [linha...], ... ], ... }   (values do Google Sheets)
//
// Garantias: idempotente (pula o que já existe no destino), não altera a origem,
// valida cada linha antes de enviar e reporta as rejeitadas sem abortar o resto.
import fs from 'node:fs'

const [, , arquivo, ...flags] = process.argv
const aplicar = flags.includes('--aplicar')
const API = process.env.VITE_API_URL
const TOKEN = process.env.API_TOKEN
if (!arquivo || !API || !TOKEN) {
  console.error('Uso: VITE_API_URL=... API_TOKEN=... node backend/migrar-historico.mjs <origem.json> [--aplicar]')
  process.exit(1)
}

const COLS = {
  lancamentos: ['data', 'competencia', 'descricao', 'categoria', 'valor', 'pagador', 'tipo', 'dono', 'serie_id', 'serie_tipo', 'parcela_num', 'parcela_total'],
  receitas: ['competencia', 'pessoa', 'tipo', 'origem', 'valor', 'conta_para_share', 'serie_id', 'serie_tipo', 'parcela_num', 'parcela_total'],
}
const OBRIG = {
  lancamentos: ['data', 'descricao', 'categoria', 'valor', 'pagador', 'tipo'],
  receitas: ['competencia', 'pessoa', 'tipo', 'valor'],
}
const PESSOAS = ['Bam', 'Evellyn']

async function api(action, body) {
  const r = await fetch(API, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain' },
    body: JSON.stringify({ action, service_token: TOKEN, ...body }),
  })
  const j = await r.json()
  if (!j.ok) throw new Error(`${action}: ${j.error || JSON.stringify(j)}`)
  return j.data
}

const num = (v) => {
  if (typeof v === 'number') return v
  const s = String(v ?? '').trim().replace(/^R\$\s*/, '')
  if (s === '') return NaN
  return Number(s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s)
}
const iso = (v) => {
  const s = String(v ?? '').trim()
  const m = s.match(/^(\d{4}-\d{2}-\d{2})/) || null
  if (m) return m[1]
  const br = s.match(/^(\d{2})\/(\d{2})\/(\d{4})$/)
  return br ? `${br[3]}-${br[2]}-${br[1]}` : s
}
const mes = (v) => {
  const s = String(v ?? '').trim()
  const m = s.match(/^(\d{4}-\d{2})/)
  if (m) return m[1]
  const br = s.match(/^(\d{2})\/(\d{4})$/)
  return br ? `${br[2]}-${br[1]}` : s
}
const bool = (v) => (typeof v === 'boolean' ? v : /^(true|1|sim|verdadeiro)$/i.test(String(v ?? '').trim()))

function paraObjetos(linhas) {
  if (!Array.isArray(linhas) || linhas.length === 0) return []
  if (!Array.isArray(linhas[0])) return linhas
  const [cab, ...resto] = linhas
  return resto.filter((r) => r.some((c) => String(c ?? '').trim() !== '')).map((r) => Object.fromEntries(cab.map((c, i) => [String(c).trim(), r[i] ?? ''])))
}

function normalizar(tabela, r) {
  const o = {}
  for (const c of COLS[tabela]) o[c] = r[c] ?? ''
  o.valor = num(o.valor)
  if (tabela === 'lancamentos') {
    o.data = iso(o.data)
    o.competencia = o.competencia ? mes(o.competencia) : o.data.slice(0, 7)
    o.tipo = String(o.tipo).trim()
    if (o.tipo === 'conjunto') o.dono = ''
  } else {
    o.competencia = mes(o.competencia)
    o.conta_para_share = bool(o.conta_para_share)
  }
  o.parcela_num = Number(o.parcela_num) || 0
  o.parcela_total = Number(o.parcela_total) || 0
  return o
}

function validar(tabela, o) {
  for (const c of OBRIG[tabela]) if (o[c] === '' || o[c] == null || (typeof o[c] === 'number' && !isFinite(o[c]))) return `campo obrigatório vazio: ${c}`
  if (!isFinite(o.valor)) return 'valor inválido'
  const pessoa = tabela === 'lancamentos' ? o.pagador : o.pessoa
  if (!PESSOAS.includes(pessoa)) return `pessoa inválida: ${pessoa}`
  if (tabela === 'lancamentos') {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(o.data)) return `data inválida: ${o.data}`
    if (o.tipo === 'individual' && !PESSOAS.includes(o.dono)) return 'individual sem dono'
  } else if (!/^\d{4}-\d{2}$/.test(o.competencia)) return `competência inválida: ${o.competencia}`
  return null
}

const chave = (tabela, o) =>
  tabela === 'lancamentos'
    ? [o.data, o.descricao.trim().toLowerCase(), Number(o.valor).toFixed(2), o.pagador, o.parcela_num].join('|')
    : [o.competencia, o.pessoa, o.tipo, String(o.origem || '').trim().toLowerCase(), Number(o.valor).toFixed(2), o.parcela_num].join('|')

const origem = JSON.parse(fs.readFileSync(arquivo, 'utf8'))
console.log(aplicar ? '== APLICANDO ==' : '== DRY-RUN (nada será gravado; use --aplicar) ==')

for (const tabela of ['lancamentos', 'receitas']) {
  const brutos = paraObjetos(origem[tabela])
  // multiconjunto: compras idênticas legítimas (mesmo dia/valor/descrição) são preservadas;
  // cada linha já existente no destino "consome" uma linha equivalente da origem.
  const existentes = new Map()
  for (const r of await api('list', { table: tabela })) {
    const k = chave(tabela, normalizar(tabela, r))
    existentes.set(k, (existentes.get(k) || 0) + 1)
  }
  const novos = []
  const rejeitadas = []
  let jaExiste = 0
  for (const [i, b] of brutos.entries()) {
    const o = normalizar(tabela, b)
    const erro = validar(tabela, o)
    if (erro) { rejeitadas.push(`linha ${i + 2}: ${erro}`); continue }
    const k = chave(tabela, o)
    if ((existentes.get(k) || 0) > 0) { existentes.set(k, existentes.get(k) - 1); jaExiste++; continue }
    novos.push(o)
  }
  const soma = novos.reduce((s, o) => s + o.valor, 0)
  console.log(`\n[${tabela}] origem ${brutos.length} · já existem ${jaExiste} · rejeitadas ${rejeitadas.length} · a migrar ${novos.length} (soma R$ ${soma.toFixed(2)})`)
  rejeitadas.slice(0, 15).forEach((m) => console.log('  ✗', m))
  if (!aplicar) continue

  let gravadas = 0
  const falhas = []
  for (let i = 0; i < novos.length; i += 100) {
    const lote = novos.slice(i, i + 100)
    const res = await api('batch_create', { table: tabela, items: lote })
    for (const r of res.results) r.ok ? gravadas++ : falhas.push(r.error)
    console.log(`  lote ${Math.floor(i / 100) + 1}: ${gravadas}/${novos.length}`)
  }
  console.log(`[${tabela}] gravadas ${gravadas} · falhas ${falhas.length}`)
  falhas.slice(0, 10).forEach((m) => console.log('  ✗', m))
}
