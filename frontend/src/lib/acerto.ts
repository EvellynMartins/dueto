import type { LancamentoRow, Pessoa, ShareData } from '../api/types'

export interface RowRateio {
  row: LancamentoRow
  devido: { Bam: number; Evellyn: number }
}

function r2(n: number): number {
  return Math.round(n * 100) / 100
}

/**
 * Entram no acerto: despesas conjuntas e despesas individuais pagas por quem
 * não é o dono (o dono deve o valor cheio a quem pagou).
 */
export function entraNoAcerto(row: LancamentoRow): boolean {
  if (row.tipo === 'conjunto') return true
  return row.tipo === 'individual' && !!row.dono && row.dono !== row.pagador
}

/**
 * Conjunta V paga por P: devido[outro] = round(V*share_outro, 2) e P absorve o
 * resíduo de centavo. Individual do dono D paga por P≠D: devido[D] = V.
 */
export function calcularRateios(rows: LancamentoRow[], share: ShareData): RowRateio[] {
  return rows.map((row) => {
    const v = Number(row.valor) || 0
    const pagador = row.pagador as Pessoa
    if (row.tipo === 'individual') {
      const dono = row.dono as Pessoa
      return { row, devido: { Bam: dono === 'Bam' ? v : 0, Evellyn: dono === 'Evellyn' ? v : 0 } }
    }
    const outro: Pessoa = pagador === 'Bam' ? 'Evellyn' : 'Bam'
    const devidoOutro = r2(v * share[outro])
    const devidoPagador = r2(v - devidoOutro)
    return {
      row,
      devido: {
        Bam: pagador === 'Bam' ? devidoPagador : devidoOutro,
        Evellyn: pagador === 'Evellyn' ? devidoPagador : devidoOutro,
      },
    }
  })
}
