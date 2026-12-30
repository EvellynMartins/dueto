// Subida do histórico para a PRODUÇÃO da V2, com travas e conferência.
//
//   node backend/subir-prod.mjs <origem.json>                         # pré-checagem + dry-run (não grava)
//   node backend/subir-prod.mjs <origem.json> --aplicar --confirmo-prod   # grava e confere
//
// Env: VITE_API_URL (URL /exec da V2) e API_TOKEN (service token da V2, .ambiente-prod/service-token.txt).
// Travas: recusa a URL do app original (Bam) e a URL de teste do frontend/.env.local;
// exige ping ok, aba `pessoas` com e-mails, e mostra o que já existe no destino.
// Depois de aplicar, relê o destino e compara contagem e soma por tabela com a origem.
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'

const aqui = path.dirname(fileURLToPath(import.meta.url))
const [, , origemArq, ...flags] = process.argv
const aplicar = flags.includes('--aplicar')
const API = process.env.VITE_API_URL
const TOKEN = process.env.API_TOKEN
// Só o hash do ID da implantação do app original (não publicamos o endpoint de terceiros).
const ORIGINAL_BAM_SHA256 = '6d3c514e7f74bec2b334d6916b434dc2251268376e8edf930518437f1a2a547c'
const die = (m) => { console.error('✗ ' + m); process.exit(1) }
if (!origemArq || !API || !TOKEN) die('Uso: VITE_API_URL=... API_TOKEN=... node backend/subir-prod.mjs <origem.json> [--aplicar --confirmo-prod]')
const idDaUrl = (API.match(/\/macros\/s\/([^/]+)/) || [])[1] || ''
if (createHash('sha256').update(idDaUrl).digest('hex') === ORIGINAL_BAM_SHA256) die('A URL é a da produção ORIGINAL do Bam. Nunca grave lá.')
try {
  const env = fs.readFileSync(path.join(aqui, '../frontend/.env.local'), 'utf8')
  const teste = (env.match(/^VITE_API_URL=(.+)$/m) || [])[1]?.trim().replace(/^"|"$/g, '')
  if (teste && API === teste) die('A URL é a do ambiente de TESTE (frontend/.env.local). Para ensaiar use migrar-historico.mjs; aqui só a V2 de produção.')
} catch {}
if (aplicar && !flags.includes('--confirmo-prod')) die('--aplicar exige também --confirmo-prod.')

const api = async (action, body = {}) => {
  const r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ action, service_token: TOKEN, ...body }) })
  const j = await r.json()
  if (!j.ok) throw new Error(`${action}: ${j.error || JSON.stringify(j)}`)
  return j.data
}
const f2 = (n) => Number(n).toFixed(2)
const num = (v) => (typeof v === 'number' ? v : Number(String(v ?? '').replace(/^R\$\s*/, '').replace(/\./g, '').replace(',', '.')))
const VAL = { investimentos_saldos: 'valor_saldo', orcamento: 'limite', share_mensal: 'share', auto_categorias: 'hits' }
const origem = JSON.parse(fs.readFileSync(origemArq, 'utf8'))
const tabelas = Object.keys(origem).filter((t) => Array.isArray(origem[t]) && origem[t].length)

console.log('== 1. Pré-checagem do destino ==')
const ping = await fetch(API + '?action=ping').then((r) => r.json()).catch(() => null)
if (!ping?.ok) die('ping falhou: a URL /exec está implantada com acesso "Qualquer pessoa"?')
console.log('✓ ping ok')
const pessoas = await api('list', { table: 'pessoas' })
const semEmail = pessoas.filter((p) => !String(p.email || '').trim())
console.log(`✓ pessoas: ${pessoas.map((p) => `${p.nome}${p.email ? '' : ' (SEM e-mail)'}`).join(', ') || 'nenhuma'}`)
if (semEmail.length) console.warn('! Pessoas sem e-mail não conseguem entrar. Preencha a coluna email na planilha antes do go-live.')
const antes = {}
for (const t of tabelas) { antes[t] = (await api('list', { table: t })).length; console.log(`  ${t}: ${antes[t]} linhas já no destino`) }

console.log('\n== 2. Migração ' + (aplicar ? '(APLICANDO)' : '(dry-run)') + ' ==')
const args = [path.join(aqui, 'migrar-historico.mjs'), origemArq, ...(aplicar ? ['--aplicar'] : [])]
const r = spawnSync(process.execPath, args, { stdio: 'inherit', env: process.env })
if (r.status !== 0) die('migrar-historico.mjs terminou com erro.')
if (!aplicar) { console.log('\nDry-run concluído. Confira os totais e rode de novo com --aplicar --confirmo-prod.'); process.exit(0) }

console.log('\n== 3. Conferência pós-subida (destino x origem) ==')
let falhas = 0
for (const t of tabelas) {
  const col = VAL[t] || 'valor'
  const dest = await api('list', { table: t })
  const so = origem[t].reduce((s, o) => s + num(o[col]), 0)
  const sd = dest.reduce((s, o) => s + num(o[col]), 0)
  // destino pode ter mais linhas que a origem (dados criados no app); nunca menos.
  const ok = dest.length >= origem[t].length && (dest.length === origem[t].length ? Math.abs(so - sd) < 0.02 : true)
  if (!ok) falhas++
  console.log(`${ok ? '✓' : '✗'} ${t}: origem ${origem[t].length} (R$ ${f2(so)}) · destino ${dest.length} (R$ ${f2(sd)})`)
}
if (falhas) die(`${falhas} tabela(s) não conferem. Veja o relatório acima.`)
console.log('\n✓ Histórico conferido. Siga o checklist de go-live em docs/SUBIDA-PROD.md (passo 6 em diante).')
