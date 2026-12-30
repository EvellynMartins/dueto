import type { LancamentoRow } from '../api/types'

export interface LinhaImport {
  data: string
  valor: number
  /** true quando o parser leu "(N/M)" na fatura */
  temParcela: boolean
}

export function dupeKey(data: string, valor: number): string {
  return `${data}|${valor.toFixed(2)}`
}

/**
 * Índices das linhas da fatura que provavelmente já existem:
 *  - mesma data + mesmo valor; ou
 *  - linha parcelada cujo valor bate com uma parcela de série já criada na
 *    mesma competência (o vencimento da fatura seguinte quase nunca cai no
 *    mesmo dia que o da fatura em que a série foi criada).
 */
export function acharDuplicadas(linhas: LinhaImport[], existentes: LancamentoRow[]): number[] {
  const exatas = new Set(existentes.map((r) => dupeKey(r.data, Number(r.valor) || 0)))
  const parcelas = new Set(
    existentes
      .filter((r) => r.serie_tipo === 'parcelado')
      .map((r) => `${r.competencia}|${(Number(r.valor) || 0).toFixed(2)}`),
  )
  const out: number[] = []
  linhas.forEach((l, i) => {
    if (exatas.has(dupeKey(l.data, l.valor))) { out.push(i); return }
    if (l.temParcela && parcelas.has(`${l.data.slice(0, 7)}|${l.valor.toFixed(2)}`)) out.push(i)
  })
  return out
}
