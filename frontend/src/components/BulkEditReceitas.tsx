import { useState } from 'react'
import type { Pessoa, ReceitaRow } from '../api/types'

export interface PatchReceita {
  pessoa?: Pessoa
  tipo?: ReceitaRow['tipo']
  conta_para_share?: boolean
  competencia?: string
}

interface Props {
  ocupado: boolean
  onAplicar: (p: PatchReceita) => void
  onCancelar: () => void
}

const PESSOAS: Pessoa[] = ['Bam', 'Evellyn']

/** Painel de edição em massa de receitas: cada campo começa em "(manter)". */
export function BulkEditReceitas({ ocupado, onAplicar, onCancelar }: Props) {
  const [pessoa, setPessoa] = useState<'' | Pessoa>('')
  const [tipo, setTipo] = useState<'' | ReceitaRow['tipo']>('')
  const [share, setShare] = useState<'' | 'sim' | 'nao'>('')
  const [competencia, setCompetencia] = useState('')

  function aplicar() {
    const p: PatchReceita = {}
    if (pessoa) p.pessoa = pessoa
    if (tipo) p.tipo = tipo
    if (share) p.conta_para_share = share === 'sim'
    if (competencia) p.competencia = competencia
    onAplicar(p)
  }
  const vazio = !pessoa && !tipo && !share && !competencia

  return (
    <div className="card form bulk-edit">
      <h3>Editar selecionadas</h3>
      <p className="muted-light" style={{ fontSize: '0.8rem', margin: 0 }}>
        Só o que você preencher é alterado. Vale apenas para as linhas marcadas (não propaga para receitas futuras).
      </p>
      <label>
        <span>Pessoa</span>
        <select value={pessoa} onChange={(e) => setPessoa(e.target.value as '' | Pessoa)}>
          <option value="">(manter)</option>
          {PESSOAS.map((p) => <option key={p} value={p}>{p}</option>)}
        </select>
      </label>
      <label>
        <span>Tipo</span>
        <select value={tipo} onChange={(e) => setTipo(e.target.value as '' | ReceitaRow['tipo'])}>
          <option value="">(manter)</option>
          <option value="salario">Salário</option>
          <option value="bonus">Bônus</option>
          <option value="promocao">Promoção</option>
          <option value="outro">Outro</option>
        </select>
      </label>
      <label>
        <span>Conta pro share</span>
        <select value={share} onChange={(e) => setShare(e.target.value as '' | 'sim' | 'nao')}>
          <option value="">(manter)</option>
          <option value="sim">Sim</option>
          <option value="nao">Não</option>
        </select>
      </label>
      <label>
        <span>Competência (mesma para todas)</span>
        <input type="month" value={competencia} onChange={(e) => setCompetencia(e.target.value)} />
      </label>
      <div className="form-actions">
        <button type="button" className="btn btn-primary" onClick={aplicar} disabled={ocupado || vazio}>Aplicar</button>
        <button type="button" className="btn" onClick={onCancelar} disabled={ocupado}>Cancelar</button>
      </div>
    </div>
  )
}
