// Testes das regras puras em src/lib (sem rede). Uso: node scripts/test-lib.mjs  (Node >= 22.18)
import assert from 'node:assert/strict'
import { calcularRateios, entraNoAcerto } from '../src/lib/acerto.ts'
import { acharDuplicadas } from '../src/lib/dedupe.ts'
import { calcularAnalise } from '../src/lib/analiseInvest.ts'
import { parseBRL } from '../src/lib/format.ts'
import { camposDespesa, contarSerie, executarEmLote, planejarExclusao, validarPatchDespesa } from '../src/lib/emMassa.ts'
import { importarReducer, initialImportarState } from '../src/pages/importarReducer.ts'
import { calcularDataLinha, mesesCobertos, somarMesesMantendoDia } from '../src/lib/dataImportacao.ts'
import { crc16, gerarPixCopiaECola, normalizarChavePix } from '../src/lib/pix.ts'
import { parseNubankFatura } from '../src/lib/parsers/nubank-fatura.ts'

const casos = []
const caso = (n, f) => casos.push([n, f])
const L = (o) => ({ id: 'x', competencia: '2026-12', data: '2026-12-10', valor: 100, pagador: 'Bam', tipo: 'conjunto', dono: '', serie_tipo: '', ...o })
const share = { Bam: 0.6, Evellyn: 0.4 }

caso('acerto: individual paga pelo outro entra e o dono deve o valor cheio', () => {
  const r = L({ tipo: 'individual', dono: 'Evellyn', pagador: 'Bam', valor: 80 })
  assert.equal(entraNoAcerto(r), true)
  assert.deepEqual(calcularRateios([r], share)[0].devido, { Bam: 0, Evellyn: 80 })
})
caso('acerto: individual paga pelo próprio dono não entra', () => {
  assert.equal(entraNoAcerto(L({ tipo: 'individual', dono: 'Bam', pagador: 'Bam' })), false)
})
caso('acerto: conjunta continua rateada pelo share', () => {
  assert.deepEqual(calcularRateios([L({ pagador: 'Bam' })], share)[0].devido, { Bam: 60, Evellyn: 40 })
})
caso('parseBRL aceita 1.234,56 (usado em "marcar como pago")', () => {
  assert.equal(parseBRL('1.234,56'), 1234.56)
  assert.equal(parseBRL('50,5'), 50.5)
})
caso('dedupe: parcela já criada pela série é achada mesmo com vencimento em outro dia', () => {
  const ex = [L({ data: '2026-12-08', competencia: '2026-12', valor: 250, serie_tipo: 'parcelado' })]
  assert.deepEqual(acharDuplicadas([{ data: '2026-12-15', valor: 250, temParcela: true }], ex), [0])
})
caso('dedupe: mesmo valor sem parcela em dia diferente não é duplicada', () => {
  const ex = [L({ data: '2026-12-08', valor: 250, serie_tipo: 'parcelado' })]
  assert.deepEqual(acharDuplicadas([{ data: '2026-12-15', valor: 250, temParcela: false }], ex), [])
})
caso('dedupe: data + valor iguais continua duplicada', () => {
  assert.deepEqual(acharDuplicadas([{ data: '2026-12-10', valor: 100, temParcela: false }], [L()]), [0])
})
const S = (data, v, ativo = 'CDB') => ({ id: data + ativo, data, titular: 'Bam', instituicao: 'Banco', ativo, valor_saldo: v })
const M = (data, tipo, v, ativo = 'CDB') => ({ id: data + tipo, data, titular: 'Bam', instituicao: 'Banco', ativo, tipo, valor: v })
caso('invest: ativo sem saldo anterior e sem aporte não vira rendimento', () => {
  const a = calcularAnalise([S('2026-03-10', 10000)], [], '2026-01-01', '2026-12-31')
  assert.equal(a.rendimento, 0)
  assert.equal(a.ativosSemBase, 1)
})
caso('invest: ativo sem base com aporte depois do 1º saldo mede só o que passou', () => {
  const a = calcularAnalise([S('2026-03-10', 10000), S('2026-12-01', 11500)], [M('2026-06-01', 'aporte', 1000)], '2026-01-01', '2026-12-31')
  assert.equal(a.rendimento, 500)
})
caso('invest: ativo com saldo anterior mantém a fórmula original', () => {
  const a = calcularAnalise([S('2025-12-31', 1000), S('2026-12-31', 1700)], [M('2026-06-01', 'aporte', 500)], '2026-01-01', '2026-12-31')
  assert.equal(a.rendimento, 200)
  assert.equal(a.saldoInicial, 1000)
  assert.equal(a.ativosSemBase, 0)
})
caso('invest: saldo zero (resgate total) conta como saldo final 0', () => {
  const a = calcularAnalise([S('2025-12-31', 1000), S('2026-12-31', 0)], [M('2026-10-01', 'resgate', 1100)], '2026-01-01', '2026-12-31')
  assert.equal(a.saldoFinal, 0)
  assert.equal(a.rendimento, 100)
})

const NU = [
  'Data de vencimento: 04 JAN 2027',
  'Total a pagar R$ 1.031,70',
  'MARIA EXEMPLO DA SILVA',
  'TRANSAÇÕES DE 24 NOV A 25 DEZ',
  'Maria E Silva R$ 3.520,04',
  '24 NOV •••• 0000 Shopee *Loja - Parcela 4/4 R$ 64,20',
  '01 DEZ Estorno de "Amazon Digital"',
  '−R$ 28,49',
  'Estorno referente a compra em Amazon Digital, de valor R$ 28,49, realizada',
  'em 30 de Novembro de 2026',
  '02 DEZ •••• 0000 Promofarma - Parcela 1/5 R$ 41,66',
  '10 DEZ •••• 0000 Anthropic',
  'R$ 20,80',
  'BRL 20.00 = USD 3.52',
  'Pagamentos -R$ 100,00',
  '09 DEZ Pagamento em 09 DEZ −R$ 25,00',
  'Em cumprimento à regulação do Banco Central',
]
caso('nubank: parcela N/M vira campos e sai da descrição', () => {
  const t = parseNubankFatura(NU.map((text) => ({ text }))).transactions
  assert.deepEqual([t[0].descricao, t[0].parcela_num, t[0].parcela_total], ['Shopee *Loja', 4, 4])
  assert.deepEqual([t[1].descricao, t[1].parcela_num, t[1].parcela_total], ['Promofarma', 1, 5])
})
caso('nubank: estorno e pagamentos não viram lançamento; meta traz estornos e total de compras', () => {
  const r = parseNubankFatura(NU.map((text) => ({ text })))
  assert.equal(r.transactions.length, 3)
  assert.equal(r.meta.estornos, 28.49)
  assert.equal(r.meta.totalCompras, 3520.04)
  assert.equal(r.transactions[2].valor, 20.8)
  assert.equal(r.transactions[0].data_compra, '2026-11-24')
})

caso('data import: modo mes usa dia 1º do mês selecionado', () => {
  assert.equal(calcularDataLinha('mes', '2026-12', { data_compra: '2026-11-24' }), '2026-12-01')
})
caso('data import: modo compra à vista usa a data da compra', () => {
  assert.equal(calcularDataLinha('compra', '2026-12', { data_compra: '2026-11-24' }), '2026-11-24')
})
caso('data import: parcela 4/N desloca 3 meses mantendo o dia (vira o ano)', () => {
  assert.equal(calcularDataLinha('compra', '2026-12', { data_compra: '2026-11-24', parcela_num: 4 }), '2027-02-24')
})
caso('data import: parcela 1 não desloca', () => {
  assert.equal(calcularDataLinha('compra', '2026-12', { data_compra: '2026-11-24', parcela_num: 1 }), '2026-11-24')
})
caso('data import: sem data_compra cai no dia 1º do mês selecionado', () => {
  assert.equal(calcularDataLinha('compra', '2026-12', { data_compra: '' }), '2026-12-01')
})
caso('data import: dia 31 em mês curto faz clamp (bissexto inclusive)', () => {
  assert.equal(somarMesesMantendoDia('2026-10-31', 4), '2027-02-28')
  assert.equal(somarMesesMantendoDia('2027-10-31', 4), '2028-02-29')
})
caso('data import: meses cobertos são únicos, ordenados e ignoram vazio', () => {
  assert.deepEqual(mesesCobertos(['2026-11-24', '2027-02-24', '2026-11-03', '']), ['2026-11', '2027-02'])
})

const LN = (o) => ({ data: '2026-12-01', data_compra: '2026-11-24', selected: true, dupe: false, ...o })
const estadoRev = (lines) => ({ ...initialImportarState, phase: 'review', lines })
caso('reducer: SET_DATE_MODE recalcula as datas conforme o modo', () => {
  const st = estadoRev([LN({}), LN({ parser_parcela_num: 4 }), LN({ data_compra: '' })])
  const c = importarReducer(st, { type: 'SET_DATE_MODE', modo: 'compra', competencia: '2026-12' })
  assert.equal(c.dateMode, 'compra')
  assert.deepEqual(c.lines.map((l) => l.data), ['2026-11-24', '2027-02-24', '2026-12-01'])
  const m = importarReducer(c, { type: 'SET_DATE_MODE', modo: 'mes', competencia: '2026-12' })
  assert.deepEqual(m.lines.map((l) => l.data), ['2026-12-01', '2026-12-01', '2026-12-01'])
})
caso('reducer: SET_DATE_MODE limpa dupe, remarca ex-duplicadas e mantém desmarcação manual', () => {
  const st = estadoRev([LN({ dupe: true, selected: false }), LN({ selected: false })])
  const r = importarReducer(st, { type: 'SET_DATE_MODE', modo: 'compra', competencia: '2026-12' })
  assert.deepEqual([r.lines[0].dupe, r.lines[0].selected], [false, true])
  assert.deepEqual([r.lines[1].dupe, r.lines[1].selected], [false, false])
})
caso('reducer: RESET preserva o modo de data escolhido', () => {
  const c = importarReducer(estadoRev([LN({})]), { type: 'SET_DATE_MODE', modo: 'compra', competencia: '2026-12' })
  assert.equal(importarReducer(c, { type: 'RESET' }).dateMode, 'compra')
})

const LS = (id, serie_id, ancora) => ({ id, serie_id, ancora })
caso('em massa: exclusão sem futuras é "this" em todas, na ordem', () => {
  const r = planejarExclusao([LS('a', 'S', '2026-12-10'), LS('b', '', '2026-12-01'), LS('c', 'S', '2026-11-10')], false)
  assert.deepEqual(r, [{ id: 'a', scope: 'this' }, { id: 'b', scope: 'this' }, { id: 'c', scope: 'this' }])
})
caso('em massa: com futuras, 1 forward por série (a mais antiga) e standalone vira this', () => {
  const ls = [LS('a', 'S', '2026-12-10'), LS('b', 'S', '2026-11-10'), LS('c', '', '2026-12-01')]
  assert.deepEqual(planejarExclusao(ls, true), [{ id: 'b', scope: 'forward' }, { id: 'c', scope: 'this' }])
  assert.equal(contarSerie(ls), 2)
})
caso('em massa: tipo individual sem dono e data fora do formato são recusados', () => {
  assert.equal(typeof validarPatchDespesa({ tipo: 'individual' }), 'string')
  assert.equal(validarPatchDespesa({ tipo: 'individual', dono: 'Bam' }), null)
  assert.equal(typeof validarPatchDespesa({ data: '24/11/2026' }), 'string')
  assert.equal(validarPatchDespesa({ categoria: 'Mercado' }), null)
})
caso('em massa: tipo conjunto limpa o dono; dono é ignorado em linha conjunta', () => {
  assert.deepEqual(camposDespesa({ tipo: 'individual', dono: 'Bam' }, { tipo: 'conjunto' }), { tipo: 'conjunto', dono: '' })
  assert.deepEqual(camposDespesa({ tipo: 'conjunto', dono: '' }, { dono: 'Evellyn' }), {})
})
caso('em massa: mudar data atualiza a competência junto', () => {
  assert.deepEqual(
    camposDespesa({ tipo: 'individual', dono: 'Bam' }, { dono: 'Evellyn', data: '2026-12-24' }),
    { dono: 'Evellyn', data: '2026-12-24', competencia: '2026-12' },
  )
})
caso('em massa: lote segue após falha e reporta progresso e falhas', async () => {
  const prog = []
  const r = await executarEmLote([1, 2, 3], async (n) => { if (n === 2) throw new Error('boom') }, (a, b) => prog.push([a, b]))
  assert.equal(r.ok, 2)
  assert.deepEqual(r.falhas.map((x) => [x.item, x.erro]), [[2, 'boom']])
  assert.deepEqual(prog[prog.length - 1], [3, 3])
})

caso('pix: CRC16/CCITT-FALSE confere com o vetor padrão', () => {
  assert.equal(crc16('123456789'), '29B1')
})
caso('pix: payload tem estrutura, valor e CRC corretos', () => {
  const p = gerarPixCopiaECola({ chave: '123.456.789-09', valor: 1234.5, nome: 'Evellyn Araújo', cidade: 'São Paulo' })
  assert.ok(p.startsWith('00020101021126'))
  assert.ok(p.includes('0014br.gov.bcb.pix0111' + '12345678909'))
  assert.ok(p.includes('54071234.50'))
  assert.ok(p.includes('5914EVELLYN ARAUJO'))
  assert.ok(p.includes('6009SAO PAULO'))
  assert.equal(p.slice(-4), crc16(p.slice(0, -4)))
})
caso('pix: normaliza chave e rejeita valor inválido', () => {
  assert.equal(normalizarChavePix('+55 (11) 91234-5678'), '+5511912345678')
  assert.equal(normalizarChavePix(' a@b.com '), 'a@b.com')
  assert.throws(() => gerarPixCopiaECola({ chave: 'a@b.com', valor: 0, nome: 'X' }))
  assert.throws(() => gerarPixCopiaECola({ chave: '', valor: 5, nome: 'X' }))
})

let f = 0
for (const [n, fn] of casos) { try { await fn(); console.log('ok   ', n) } catch (e) { f++; console.log('FALHA', n, '\n     ', e.message.split('\n')[0]) } }
console.log(f ? `\n${f} falha(s)` : `\n${casos.length}/${casos.length} passaram`)
process.exit(f ? 1 : 0)
