import { useCallback, useMemo, useState } from 'react'

/**
 * Seleção múltipla sobre uma lista. `marcados` é sempre a interseção entre os
 * ids marcados e os `items` atuais: item que saiu da lista (filtro/mês mudou)
 * deixa de contar, então ações em massa nunca tocam linhas invisíveis.
 */
export function useSelecao<T>(items: T[], itemKey: (t: T) => string) {
  const [ativo, setAtivoRaw] = useState(false)
  const [ids, setIds] = useState<Set<string>>(new Set())

  const marcados = useMemo(() => items.filter((t) => ids.has(itemKey(t))), [items, ids, itemKey])

  const setAtivo = useCallback((v: boolean) => {
    setAtivoRaw(v)
    if (!v) setIds(new Set())
  }, [])
  const alternar = useCallback((t: T) => {
    const k = itemKey(t)
    setIds((prev) => {
      const next = new Set(prev)
      if (next.has(k)) next.delete(k); else next.add(k)
      return next
    })
  }, [itemKey])
  const isMarcado = useCallback((t: T) => ids.has(itemKey(t)), [ids, itemKey])
  const marcarTodas = useCallback(() => setIds(new Set(items.map(itemKey))), [items, itemKey])
  const limpar = useCallback(() => setIds(new Set()), [])
  const remover = useCallback((rem: string[]) => {
    setIds((prev) => {
      const next = new Set(prev)
      rem.forEach((id) => next.delete(id))
      return next
    })
  }, [])

  return { ativo, setAtivo, marcados, isMarcado, alternar, marcarTodas, limpar, remover }
}
