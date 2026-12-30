/**
 * Regra de data dos lançamentos importados de fatura.
 *  - 'mes': dia 1º do mês selecionado no app (comportamento original).
 *  - 'compra': data da compra na fatura; parcela N/M é datada N−1 meses depois
 *    da compra original (a fatura repete a data da 1ª parcela em todas).
 */
export type ModoData = 'mes' | 'compra'

export interface TxData {
  data_compra: string
  parcela_num?: number
}

function ultimoDiaDoMes(ano: number, mes: number): number {
  return new Date(Date.UTC(ano, mes, 0)).getUTCDate()
}

/** Soma meses a uma data YYYY-MM-DD mantendo o dia; em mês curto usa o último dia. */
export function somarMesesMantendoDia(iso: string, meses: number): string {
  const [a, m, d] = iso.split('-').map(Number)
  const idx = a * 12 + (m - 1) + meses
  const ano = Math.floor(idx / 12)
  const mes = (idx % 12) + 1
  const dia = Math.min(d, ultimoDiaDoMes(ano, mes))
  return `${ano}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`
}

export function calcularDataLinha(modo: ModoData, competencia: string, tx: TxData): string {
  const primeiroDia = `${competencia}-01`
  if (modo === 'mes' || !tx.data_compra) return primeiroDia
  const n = tx.parcela_num && tx.parcela_num >= 1 ? tx.parcela_num : 1
  return n === 1 ? tx.data_compra : somarMesesMantendoDia(tx.data_compra, n - 1)
}

/** Meses (YYYY-MM) distintos e ordenados cobertos por uma lista de datas. */
export function mesesCobertos(datas: string[]): string[] {
  return [...new Set(datas.filter(Boolean).map((d) => d.slice(0, 7)))].sort()
}
