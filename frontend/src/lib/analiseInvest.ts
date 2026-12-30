import type { InvestimentoMovimentoRow, InvestimentoSaldoRow } from '../api/types'

export interface AnaliseInvest {
  saldoInicial: number
  saldoFinal: number
  aportes: number
  resgates: number
  rendimento: number
  rentPct: number | null
  /** ativos sem saldo até o início da janela: rendimento medido a partir do 1º saldo dentro dela */
  ativosSemBase: number
}

const chave = (s: { titular: string; instituicao: string; ativo: string }) =>
  `${s.titular}|${s.instituicao}|${s.ativo}`

/**
 * rendimento = saldo_final − saldo_inicial − aportes + resgates, por ativo.
 * Ativo sem saldo até o início da janela usa o 1º saldo dentro dela como base e
 * só desconta movimentos posteriores a essa data; assim o patrimônio que já
 * existia (e nunca teve aporte registrado) não conta como rendimento.
 */
export function calcularAnalise(
  saldos: InvestimentoSaldoRow[],
  movs: InvestimentoMovimentoRow[],
  inicio: string,
  fim: string,
): AnaliseInvest {
  const porAtivo = new Map<string, InvestimentoSaldoRow[]>()
  for (const s of saldos) {
    const k = chave(s)
    const arr = porAtivo.get(k)
    if (arr) arr.push(s)
    else porAtivo.set(k, [s])
  }
  const movsPorAtivo = new Map<string, InvestimentoMovimentoRow[]>()
  for (const m of movs) {
    const k = chave(m)
    const arr = movsPorAtivo.get(k)
    if (arr) arr.push(m)
    else movsPorAtivo.set(k, [m])
  }

  let saldoInicial = 0, saldoFinal = 0, aportes = 0, resgates = 0, rendimento = 0, base = 0
  let ativosSemBase = 0

  for (const [k, snaps] of porAtivo) {
    snaps.sort((a, b) => (a.data || '').localeCompare(b.data || ''))
    let ini: InvestimentoSaldoRow | undefined
    let fin: InvestimentoSaldoRow | undefined
    for (const s of snaps) {
      if ((s.data || '') <= inicio) ini = s
      if ((s.data || '') <= fim) fin = s
    }
    if (!fin) continue
    let baseSaldo = Number(ini?.valor_saldo) || 0
    let baseData = inicio
    if (!ini) {
      ativosSemBase++
      baseSaldo = Number(fin.valor_saldo) || 0
      baseData = fin.data
      for (const s of snaps) { if ((s.data || '') > inicio) { baseSaldo = Number(s.valor_saldo) || 0; baseData = s.data; break } }
    }
    let ap = 0, rg = 0
    for (const m of movsPorAtivo.get(k) || []) {
      const d = String(m.data || '')
      if (d < inicio || d > fim) continue
      const v = Number(m.valor) || 0
      if (m.tipo === 'aporte') aportes += v
      else resgates += v
      if (!ini && d <= baseData) continue // já refletido no 1º saldo
      if (m.tipo === 'aporte') ap += v
      else rg += v
    }
    const sf = Number(fin.valor_saldo) || 0
    saldoInicial += ini ? baseSaldo : 0
    saldoFinal += sf
    rendimento += sf - baseSaldo - ap + rg
    base += baseSaldo + ap
  }
  return {
    saldoInicial, saldoFinal, aportes, resgates, rendimento,
    rentPct: base > 0 ? (rendimento / base) * 100 : null,
    ativosSemBase,
  }
}
