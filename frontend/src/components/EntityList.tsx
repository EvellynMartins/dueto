import { Fragment, type ReactNode } from 'react'

/**
 * Lista padrão de entidades: estados de loading/erro/vazio + linha clicável
 * (abre edição) com botão de excluir. O conteúdo de cada row é desenhado
 * pelo caller via `renderRow` — tipicamente um `.row-top` e um `.row-meta`.
 *
 * `renderAfterRow` é opcional: se retornar JSX, é renderizado logo depois
 * da linha. Útil pra exibir o form de edição inline (no contexto do registro
 * clicado) em vez de longe no topo da página.
 */
interface Props<T> {
  loading: boolean
  error: string | null
  emptyMsg: string
  items: T[]
  itemKey: (item: T) => string
  renderRow: (item: T) => ReactNode
  renderAfterRow?: (item: T) => ReactNode
  onEdit: (item: T) => void
  onDelete: (item: T) => void
  deleteAriaLabel?: string
  /** chave do item com ação em andamento (ex.: excluindo) — fica esmaecido e desabilitado */
  busyKey?: string | null
  /** Seleção múltipla opcional. Com `ativo`, a linha vira marcável (sem abrir edição) e o × some. */
  selecao?: { ativo: boolean; isMarcado: (item: T) => boolean; alternar: (item: T) => void }
}

export function EntityList<T>({
  loading,
  error,
  emptyMsg,
  items,
  itemKey,
  renderRow,
  renderAfterRow,
  onEdit,
  onDelete,
  deleteAriaLabel = 'Excluir',
  busyKey = null,
  selecao,
}: Props<T>) {
  const sel = selecao?.ativo ? selecao : null
  return (
    <>
      {loading && <p className="muted" role="status"><span className="spinner" aria-hidden="true" />Carregando…</p>}
      {error && <p className="error-msg">Erro: {error}</p>}
      {!loading && !error && items.length === 0 && <p className="empty">{emptyMsg}</p>}

      <ul className="rows">
        {items.map((item) => (
          <Fragment key={itemKey(item)}>
            <li className={'row' + (busyKey != null && busyKey === itemKey(item) ? ' row-busy' : '')} aria-busy={busyKey != null && busyKey === itemKey(item)}>
              {sel && (
                <label className="row-check">
                  <input
                    type="checkbox"
                    checked={sel.isMarcado(item)}
                    onChange={() => sel.alternar(item)}
                    aria-label="Selecionar"
                  />
                </label>
              )}
              <button type="button" className="row-main" onClick={() => (sel ? sel.alternar(item) : onEdit(item))}>
                {renderRow(item)}
              </button>
              {!sel && (
                <button
                  type="button"
                  className="row-del"
                  onClick={() => onDelete(item)}
                  aria-label={deleteAriaLabel}
                >
                  ×
                </button>
              )}
            </li>
            {renderAfterRow?.(item)}
          </Fragment>
        ))}
      </ul>
    </>
  )
}
