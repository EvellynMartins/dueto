import { useEffect, useMemo, useState } from 'react'
import { useDialog } from '../hooks/useDialog'
import { acertosPagos, closeShare, getShare, lancamentos, pessoas, reopenShare } from '../api/client'
import type { AcertoPagoRow, LancamentoRow, Pessoa, PessoaRow, ShareData } from '../api/types'
import { todayISO } from '../lib/competencia'
import { calcularRateios, entraNoAcerto } from '../lib/acerto'
import { gerarPixCopiaECola } from '../lib/pix'
import { formatBRL, formatCompetenciaBR, formatDateBR, parseBRL } from '../lib/format'

interface Props {
  competencia: string
}

function r2(n: number): number {
  return Math.round(n * 100) / 100
}

export function AcertoPage({ competencia }: Props) {
  const [share, setShare] = useState<ShareData | null>(null)
  const [rows, setRows] = useState<LancamentoRow[]>([])
  const [pagos, setPagos] = useState<AcertoPagoRow[]>([])
  const [pessoasRows, setPessoasRows] = useState<PessoaRow[]>([])
  const [pixCopiado, setPixCopiado] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  type Acao = 'fechar' | 'reabrir' | 'pagar' | { remover: string }
  const [acao, setAcao] = useState<Acao | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const { dialog, openDialog } = useDialog()
  const working = acao !== null
  const spin = <span className="spinner" aria-hidden="true" />

  function fetchAll() {
    setLoading(true)
    setError(null)
    setPixCopiado(null)
    return Promise.all([
      getShare(competencia),
      lancamentos.list({ competencia }),
      acertosPagos.list({ competencia }),
      pessoas.list(),
    ])
      .then(([s, ls, ps, pes]) => {
        setShare(s)
        setPessoasRows(pes)
        ls = ls.filter(entraNoAcerto)
        ls.sort((a, b) => (b.data || '').localeCompare(a.data || ''))
        setRows(ls)
        ps.sort((a, b) => (b.data || '').localeCompare(a.data || ''))
        setPagos(ps)
      })
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    fetchAll()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [competencia])

  const rateios = useMemo(() => {
    if (!share) return []
    return calcularRateios(rows, share)
  }, [rows, share])

  /** Total já quitado por sentido (de→para). Subtraído do saldo calculado. */
  const liquidados = useMemo(() => {
    let bamPagouParaEvellyn = 0
    let evellynPagouParaBam = 0
    for (const p of pagos) {
      const v = Number(p.valor) || 0
      if (p.de === 'Bam' && p.para === 'Evellyn') bamPagouParaEvellyn += v
      else if (p.de === 'Evellyn' && p.para === 'Bam') evellynPagouParaBam += v
    }
    return { bamPagouParaEvellyn: r2(bamPagouParaEvellyn), evellynPagouParaBam: r2(evellynPagouParaBam) }
  }, [pagos])

  const totais = useMemo(() => {
    const pago = { Bam: 0, Evellyn: 0 }
    const devido = { Bam: 0, Evellyn: 0 }
    for (const { row, devido: d } of rateios) {
      pago[row.pagador] += Number(row.valor) || 0
      devido.Bam += d.Bam
      devido.Evellyn += d.Evellyn
    }
    // saldo bruto = pago - devido. Acertos pagos zeram a parcela quitada:
    // Bam pagou pra Evellyn (sentido B→E) → reduz crédito de Bam, reduz dívida de Evellyn.
    const saldoBruto = {
      Bam: r2(pago.Bam - devido.Bam),
      Evellyn: r2(pago.Evellyn - devido.Evellyn),
    }
    const saldo = {
      Bam: r2(saldoBruto.Bam - liquidados.evellynPagouParaBam + liquidados.bamPagouParaEvellyn),
      Evellyn: r2(saldoBruto.Evellyn - liquidados.bamPagouParaEvellyn + liquidados.evellynPagouParaBam),
    }
    return {
      pago: { Bam: r2(pago.Bam), Evellyn: r2(pago.Evellyn) },
      devido: { Bam: r2(devido.Bam), Evellyn: r2(devido.Evellyn) },
      saldoBruto,
      saldo,
    }
  }, [rateios, liquidados])

  async function confirmar(title: string, message: string, label: string, danger = false): Promise<boolean> {
    const r = await openDialog<boolean>({
      title,
      message,
      choices: [{ label, value: true, primary: !danger, danger }, { label: 'Cancelar', value: false }],
    })
    return r === true
  }

  async function executar(a: Acao, fn: () => Promise<void>) {
    setActionError(null)
    setAcao(a)
    try {
      await fn()
    } catch (err) {
      setActionError((err as Error).message)
    } finally {
      setAcao(null)
    }
  }

  async function fechar() {
    const mes = formatCompetenciaBR(competencia, 'long')
    if (!(await confirmar('Fechar ' + mes + '?', 'O share fica congelado: não recalcula mais se você inserir ou editar receitas depois. Dá para reabrir.', 'Fechar mês'))) return
    await executar('fechar', async () => { setShare(await closeShare(competencia)) })
  }

  async function reabrir() {
    const mes = formatCompetenciaBR(competencia, 'long')
    if (!(await confirmar('Reabrir ' + mes + '?', 'O share volta a recalcular automaticamente com base nas receitas do ano até aqui.', 'Reabrir mês'))) return
    await executar('reabrir', async () => {
      await reopenShare(competencia)
      setShare(await getShare(competencia))
    })
  }

  // Frase do saldo líquido (após liquidações)
  const credor: Pessoa | null = totais.saldo.Bam > 0 ? 'Bam' : totais.saldo.Evellyn > 0 ? 'Evellyn' : null
  const valorAcerto = credor ? Math.abs(totais.saldo[credor]) : 0
  const devedor: Pessoa | null = credor === 'Bam' ? 'Evellyn' : credor === 'Evellyn' ? 'Bam' : null

  async function registrarPagamento(valor: number) {
    if (!credor || !devedor) return
    await executar('pagar', async () => {
      await acertosPagos.create({
        data: todayISO(),
        competencia,
        de: devedor,
        para: credor,
        valor,
        descricao: `Acerto de ${formatCompetenciaBR(competencia, 'long')}`,
      })
      await fetchAll()
    })
  }

  async function marcarPago() {
    if (!credor || !devedor || valorAcerto <= 0) return
    setActionError(null)
    const escolha = await openDialog<'total' | 'outro'>({
      title: `Registrar pagamento de ${devedor} → ${credor}`,
      message: <>Valor em aberto: <strong>{formatBRL(valorAcerto)}</strong>. Pagou o valor todo ou um valor diferente?</>,
      choices: [
        { label: `Pagou ${formatBRL(valorAcerto)}`, value: 'total', primary: true },
        { label: 'Outro valor…', value: 'outro' },
      ],
    })
    if (escolha === null) return
    let valor = valorAcerto
    if (escolha === 'outro') {
      const str = prompt(`Valor pago por ${devedor} (em aberto: ${formatBRL(valorAcerto)}):`, '')
      if (str === null) return
      valor = parseBRL(str)
      if (!isFinite(valor) || valor <= 0) {
        setActionError('Valor inválido. Use um número maior que zero, por exemplo 150,00.')
        return
      }
    }
    await registrarPagamento(valor)
  }

  const pixChave = (credor && pessoasRows.find((p) => p.nome === credor)?.pix_chave?.trim()) || ''

  async function copiarPix() {
    if (!credor || !pixChave || valorAcerto <= 0) return
    setActionError(null)
    try {
      const codigo = gerarPixCopiaECola({ chave: pixChave, valor: valorAcerto, nome: credor })
      await navigator.clipboard.writeText(codigo)
      setPixCopiado(codigo)
    } catch (err) {
      setActionError((err as Error).message)
    }
  }

  async function removerPago(p: AcertoPagoRow) {
    const ok = await confirmar(
      'Remover pagamento?',
      `${formatBRL(Number(p.valor) || 0)} (${p.de} → ${p.para}) em ${formatDateBR(p.data)}. O saldo do mês volta a considerar esse valor em aberto.`,
      'Remover',
      true,
    )
    if (!ok) return
    await executar({ remover: p.id }, async () => {
      await acertosPagos.remove(p.id)
      await fetchAll()
    })
  }

  return (
    <section>
      <header className="page-header">
        <div>
          <h2>Acerto — {formatCompetenciaBR(competencia, 'long')}</h2>
          <p className="muted">
            {rows.length} despesa{rows.length === 1 ? '' : 's'} conjunta{rows.length === 1 ? '' : 's'} · share usado nesta tela {share && (
              <span className="muted-light">
                (Bam {(share.Bam * 100).toFixed(1)}% · Evellyn {(share.Evellyn * 100).toFixed(1)}%
                {share.fechado ? ', fechado' : ', preview'})
              </span>
            )}
          </p>
        </div>
        {share && !share.fechado && (
          <button type="button" className={'btn btn-primary' + (acao === 'fechar' ? ' btn-busy' : '')} disabled={working} aria-busy={acao === 'fechar'} onClick={fechar}>
            {acao === 'fechar' ? <>{spin}Fechando…</> : 'Fechar mês'}
          </button>
        )}
        {share && share.fechado && (
          <button type="button" className={'btn' + (acao === 'reabrir' ? ' btn-busy' : '')} disabled={working} aria-busy={acao === 'reabrir'} onClick={reabrir}>
            {acao === 'reabrir' ? <>{spin}Reabrindo…</> : 'Reabrir'}
          </button>
        )}
      </header>

      {loading && <p className="muted" role="status">{spin}Carregando…</p>}
      {error && <p className="error-msg" role="alert">Erro: {error}</p>}
      {actionError && <p className="error-msg" role="alert">Não foi possível concluir: {actionError}</p>}

      {share && (
        <div className="card resumo">
          {credor && devedor && valorAcerto > 0 ? (
            <>
              <p className="acerto-final">
                <strong>{devedor}</strong> deve{' '}
                <strong className="row-valor">{formatBRL(valorAcerto)}</strong> para{' '}
                <strong>{credor}</strong>.
              </p>
              <div className="form-actions" style={{ justifyContent: 'flex-start' }}>
                <button type="button" className={'btn btn-primary' + (acao === 'pagar' ? ' btn-busy' : '')} disabled={working} aria-busy={acao === 'pagar'} onClick={marcarPago}>
                  {acao === 'pagar' ? <>{spin}Registrando…</> : 'Marcar como pago'}
                </button>
                {pixChave && (
                  <button type="button" className="btn" disabled={working} onClick={copiarPix}>
                    Copiar Pix de {formatBRL(valorAcerto)}
                  </button>
                )}
              </div>
              {!pixChave && (
                <p className="muted-light" style={{ fontSize: '0.78rem' }}>
                  Para gerar o Pix, preencha a coluna <code>pix_chave</code> de {credor} na aba <code>pessoas</code> da planilha.
                </p>
              )}
              {pixCopiado && (
                <p className="muted-light" style={{ fontSize: '0.78rem', wordBreak: 'break-all' }} role="status">
                  Pix copiado — cole no app do banco e confira o valor e o nome de {credor}. Depois volte e toque em “Marcar como pago”.
                </p>
              )}
            </>
          ) : (
            <p className="acerto-final muted">
              {rows.length === 0 && pagos.length === 0
                ? 'Nada a acertar — sem despesas conjuntas neste mês.'
                : 'Saldo zerado neste mês.'}
            </p>
          )}

          <div className="resumo-grid">
            <div>
              <span className="muted">Bam pagou</span>
              <strong>{formatBRL(totais.pago.Bam)}</strong>
              <span className="muted">deve ter pago</span>
              <strong>{formatBRL(totais.devido.Bam)}</strong>
              <span className="muted">saldo</span>
              <strong className={totais.saldo.Bam >= 0 ? 'pos' : 'neg'}>{formatBRL(totais.saldo.Bam)}</strong>
            </div>
            <div>
              <span className="muted">Evellyn pagou</span>
              <strong>{formatBRL(totais.pago.Evellyn)}</strong>
              <span className="muted">deve ter pago</span>
              <strong>{formatBRL(totais.devido.Evellyn)}</strong>
              <span className="muted">saldo</span>
              <strong className={totais.saldo.Evellyn >= 0 ? 'pos' : 'neg'}>{formatBRL(totais.saldo.Evellyn)}</strong>
            </div>
          </div>
          {(liquidados.bamPagouParaEvellyn > 0 || liquidados.evellynPagouParaBam > 0) && (
            <p className="muted-light" style={{ fontSize: '0.78rem', marginTop: '0.5rem' }}>
              {liquidados.bamPagouParaEvellyn > 0 && (
                <>Bam→Evellyn já pago: {formatBRL(liquidados.bamPagouParaEvellyn)}. </>
              )}
              {liquidados.evellynPagouParaBam > 0 && (
                <>Evellyn→Bam já pago: {formatBRL(liquidados.evellynPagouParaBam)}.</>
              )}
            </p>
          )}
        </div>
      )}

      {!loading && rateios.length === 0 && pagos.length === 0 && (
        <p className="empty">Sem despesas conjuntas em {formatCompetenciaBR(competencia, 'long')}.</p>
      )}

      {rateios.length > 0 && (
        <>
          <h3 style={{ marginBottom: '0.5rem' }}>Despesas conjuntas</h3>
          <ul className="rows">
            {rateios.map(({ row, devido }) => (
              <li key={row.id} className="row">
                <div className="row-main">
                  <div className="row-top">
                    <strong>{row.descricao}</strong>
                    <span className="row-valor">{formatBRL(Number(row.valor) || 0)}</span>
                  </div>
                  <div className="row-meta">
                    <span>pagou {row.pagador}</span>
                    <span>· Bam {formatBRL(devido.Bam)}</span>
                    <span>· Evellyn {formatBRL(devido.Evellyn)}</span>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}

      {pagos.length > 0 && (
        <>
          <h3 style={{ marginTop: '1.5rem', marginBottom: '0.5rem' }}>Pagamentos registrados</h3>
          <ul className="rows">
            {pagos.map((p) => (
              <li key={p.id} className={'row' + (typeof acao === 'object' && acao?.remover === p.id ? ' row-busy' : '')}>
                <div className="row-main">
                  <div className="row-top">
                    <strong>{p.de} → {p.para}</strong>
                    <span className="row-valor pos">{formatBRL(Number(p.valor) || 0)}</span>
                  </div>
                  <div className="row-meta">
                    <span>{formatDateBR(p.data)}</span>
                    {p.descricao && <span>· {p.descricao}</span>}
                  </div>
                </div>
                <button
                  type="button"
                  className="row-del"
                  onClick={() => removerPago(p)}
                  aria-label="Remover pagamento"
                  disabled={working}
                >×</button>
              </li>
            ))}
          </ul>
        </>
      )}
      {dialog}
    </section>
  )
}
