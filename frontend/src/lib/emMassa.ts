import type { LancamentoRow, Pessoa } from '../api/types'

/** Regras puras das ações em massa (seleção múltipla). Sem rede, testáveis em Node. */

export type Escopo = 'this' | 'forward'

/** `ancora` = `data` em lançamentos, `competencia` em receitas (ISO, compara como string). */
export interface LinhaSelecionada {
  id: string
  serie_id: string
  ancora: string
}

export interface AlvoExclusao {
  id: string
  scope: Escopo
}

/**
 * Sem `incluirFuturas`: cada marcada é excluída só ela. Com: uma única exclusão
 * `forward` por série, a partir da marcada mais antiga (as demais marcadas da
 * série já estão cobertas — excluir de novo falharia ou apagaria duas vezes).
 */
export function planejarExclusao(linhas: LinhaSelecionada[], incluirFuturas: boolean): AlvoExclusao[] {
  if (!incluirFuturas) return linhas.map((l) => ({ id: l.id, scope: 'this' }))
  const maisAntiga = new Map<string, LinhaSelecionada>()
  for (const l of linhas) {
    if (!l.serie_id) continue
    const atual = maisAntiga.get(l.serie_id)
    if (!atual || l.ancora < atual.ancora) maisAntiga.set(l.serie_id, l)
  }
  const out: AlvoExclusao[] = []
  const vistas = new Set<string>()
  for (const l of linhas) {
    if (!l.serie_id) { out.push({ id: l.id, scope: 'this' }); continue }
    if (vistas.has(l.serie_id)) continue
    vistas.add(l.serie_id)
    out.push({ id: maisAntiga.get(l.serie_id)!.id, scope: 'forward' })
  }
  return out
}

export function contarSerie(linhas: LinhaSelecionada[]): number {
  return linhas.filter((l) => l.serie_id).length
}

export interface PatchDespesa {
  categoria?: string
  pagador?: Pessoa
  tipo?: 'individual' | 'conjunto'
  dono?: Pessoa
  data?: string
}

export function validarPatchDespesa(p: PatchDespesa): string | null {
  if (p.tipo === 'individual' && !p.dono) return 'Ao mudar para individual, escolha o dono.'
  if (p.data !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(p.data)) return 'Data inválida.'
  return null
}

/** Campos a enviar para uma linha: respeita a coerência tipo/dono e mantém a competência da data. */
export function camposDespesa(
  row: Pick<LancamentoRow, 'tipo' | 'dono'>,
  p: PatchDespesa,
): Partial<LancamentoRow> {
  const out: Partial<LancamentoRow> = {}
  if (p.categoria) out.categoria = p.categoria
  if (p.pagador) out.pagador = p.pagador
  if (p.data) { out.data = p.data; out.competencia = p.data.slice(0, 7) }
  const tipoFinal = p.tipo ?? row.tipo
  if (p.tipo) out.tipo = p.tipo
  if (tipoFinal === 'conjunto') {
    if (p.tipo === 'conjunto') out.dono = ''
  } else if (p.dono) {
    out.dono = p.dono
  }
  return out
}

export interface ResultadoLote<T> {
  ok: number
  falhas: { item: T; erro: string }[]
}

/** Sequencial de propósito: o Apps Script serializa escritas com lock. */
export async function executarEmLote<T>(
  itens: T[],
  fn: (item: T) => Promise<void>,
  onProgresso?: (feitos: number, total: number) => void,
): Promise<ResultadoLote<T>> {
  const res: ResultadoLote<T> = { ok: 0, falhas: [] }
  let feitos = 0
  for (const item of itens) {
    try {
      await fn(item)
      res.ok += 1
    } catch (e) {
      res.falhas.push({ item, erro: e instanceof Error ? e.message : String(e) })
    }
    onProgresso?.(++feitos, itens.length)
  }
  return res
}
