// Uso: node scripts/test-nubank-pdf.mjs <caminho.pdf>
// Replica o agrupamento de linhas do pdf-extract.ts (que depende do Vite) em Node.
import fs from 'node:fs'
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs'
import { parseNubankFatura } from '../src/lib/parsers/nubank-fatura.ts'
const file = process.argv[2]
const data = new Uint8Array(fs.readFileSync(file))
const pdf = await pdfjs.getDocument({ data }).promise
const lines = []
for (let p = 1; p <= pdf.numPages; p++) {
  const content = await (await pdf.getPage(p)).getTextContent()
  const groups = []
  for (const it of content.items) {
    if (!it.str) continue
    const y = Math.round(it.transform[5]), x = it.transform[4], w = it.width ?? 0
    const g = groups.find((g) => Math.abs(g.y - y) <= 2)
    if (g) { g.items.push({ x, w, str: it.str }); g.y = (g.y + y) / 2 } else groups.push({ y, items: [{ x, w, str: it.str }] })
  }
  groups.sort((a, b) => b.y - a.y)
  for (const g of groups) {
    g.items.sort((a, b) => a.x - b.x)
    let buf = [], prevEnd = -Infinity
    const flush = () => { const t = buf.map((b) => b.str).join(' ').replace(/\s+/g, ' ').trim(); if (t) lines.push({ text: t, x: buf[0].x, y: g.y, page: p }); buf = [] }
    for (const it of g.items) { if (it.x - prevEnd > 15 && buf.length) flush(); buf.push(it); prevEnd = it.x + it.w }
    if (buf.length) flush()
  }
}
if (process.env.DUMP) lines.forEach((l) => console.log("L|", l.text))
const r = parseNubankFatura(lines)
console.log('meta', r.meta)
let soma = 0
for (const t of r.transactions) { soma += t.valor; console.log(t.data_compra, t.valor.toFixed(2).padStart(8), t.descricao, t.parcela_num ? `[${t.parcela_num}/${t.parcela_total}]` : "") }
console.log('n =', r.transactions.length, ' soma =', soma.toFixed(2))
