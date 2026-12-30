import { useState } from 'react'
import type { Pessoa } from '../api/types'
import type { PatchDespesa } from '../lib/emMassa'

interface Props {
  categorias: string[]
  ocupado: boolean
  onAplicar: (p: PatchDespesa) => void
  onCancelar: () => void
}

const PESSOAS: Pessoa[] = ['Bam', 'Evellyn']

/** Painel de edição em massa: cada campo começa em "(manter)"; só o preenchido é aplicado. */
export function BulkEditDespesas({ categorias, ocupado, onAplicar, onCancelar }: Props) {
  const [categoria, setCategoria] = useState('')
  const [pagador, setPagador] = useState<'' | Pessoa>('')
  const [tipo, setTipo] = useState<'' | 'individual' | 'conjunto'>('')
  const [dono, setDono] = useState<'' | Pessoa>('')
  const [data, setData] = useState('')

  function aplicar() {
    const p: PatchDespesa = {}
    if (categoria) p.categoria = categoria
    if (pagador) p.pagador = pagador
    if (tipo) p.tipo = tipo
    if (dono) p.dono = dono
    if (data) p.data = data
    onAplicar(p)
  }
  const vazio = !categoria && !pagador && !tipo && !dono && !data

  return (
    <div className="card form bulk-edit">
      <h3>Editar selecionadas</h3>
      <p className="muted-light" style={{ fontSize: '0.8rem', margin: 0 }}>
        Só o que você preencher é alterado. Vale apenas para as linhas marcadas (não propaga para parcelas futuras).
      </p>
      <label>
        <span>Categoria</span>
        <select value={categoria} onChange={(e) => setCategoria(e.target.value)}>
          <option value="">(manter)</option>
          {categorias.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
      </label>
      <label>
        <span>Pagador</span>
        <select value={pagador} onChange={(e) => setPagador(e.target.value as '' | Pessoa)}>
          <option value="">(manter)</option>
          {PESSOAS.map((p) => <option key={p} value={p}>{p}</option>)}
        </select>
      </label>
      <label>
        <span>Tipo</span>
        <select value={tipo} onChange={(e) => setTipo(e.target.value as '' | 'individual' | 'conjunto')}>
          <option value="">(manter)</option>
          <option value="individual">Individual</option>
          <option value="conjunto">Conjunto</option>
        </select>
      </label>
      <label>
        <span>Dono {tipo === 'individual' ? '(obrigatório)' : '(só linhas individuais)'}</span>
        <select value={dono} onChange={(e) => setDono(e.target.value as '' | Pessoa)} disabled={tipo === 'conjunto'}>
          <option value="">(manter)</option>
          {PESSOAS.map((p) => <option key={p} value={p}>{p}</option>)}
        </select>
      </label>
      <label>
        <span>Data (mesma para todas)</span>
        <input type="date" value={data} onChange={(e) => setData(e.target.value)} />
      </label>
      <div className="form-actions">
        <button type="button" className="btn btn-primary" onClick={aplicar} disabled={ocupado || vazio}>Aplicar</button>
        <button type="button" className="btn" onClick={onCancelar} disabled={ocupado}>Cancelar</button>
      </div>
    </div>
  )
}
