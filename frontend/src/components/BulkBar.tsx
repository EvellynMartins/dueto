interface Props {
  total: number
  visiveis: number
  ocupado: boolean
  progresso: { feitos: number; total: number } | null
  onMarcarTodas: () => void
  onLimpar: () => void
  onEditar: () => void
  onExcluir: () => void
  onSair: () => void
}

/** Barra fixa das ações em massa; aparece só com o modo seleção ligado. */
export function BulkBar({ total, visiveis, ocupado, progresso, onMarcarTodas, onLimpar, onEditar, onExcluir, onSair }: Props) {
  const semNada = total === 0 || ocupado
  return (
    <div className="bulk-bar" role="region" aria-label="Ações em massa">
      <span className="bulk-count" role="status">
        {progresso ? `Processando ${progresso.feitos} de ${progresso.total}…` : `${total} selecionado${total === 1 ? '' : 's'}`}
      </span>
      <button type="button" className="btn" onClick={onMarcarTodas} disabled={ocupado || visiveis === 0}>Marcar todas ({visiveis})</button>
      <button type="button" className="btn" onClick={onLimpar} disabled={semNada}>Limpar</button>
      <button type="button" className="btn btn-primary" onClick={onEditar} disabled={semNada}>Editar</button>
      <button type="button" className="btn bulk-danger" onClick={onExcluir} disabled={semNada}>Excluir</button>
      <button type="button" className="btn" onClick={onSair} disabled={ocupado}>Sair</button>
    </div>
  )
}
