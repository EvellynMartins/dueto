import { useEffect } from 'react'

/**
 * Selo fixo que só aparece no ambiente de homologação (VITE_APP_ENV=hml).
 * Evita confundir HML (dados fictícios) com produção. Em produção/dev
 * não renderiza nada.
 */
export function EnvBadge() {
  const isHml = import.meta.env.VITE_APP_ENV === 'hml'

  useEffect(() => {
    if (isHml && !document.title.startsWith('[HML]')) {
      document.title = `[HML] ${document.title}`
    }
  }, [isHml])

  if (!isHml) return null
  return (
    <div
      role="status"
      aria-label="Ambiente de homologação"
      style={{
        position: 'fixed',
        left: 8,
        bottom: 'max(8px, env(safe-area-inset-bottom))',
        zIndex: 2147483000,
        padding: '4px 10px',
        borderRadius: 999,
        background: '#7c3aed',
        color: '#fff',
        font: '600 11px/1.2 system-ui, sans-serif',
        letterSpacing: '.04em',
        pointerEvents: 'none',
        boxShadow: '0 2px 8px rgba(0,0,0,.35)',
      }}
    >
      HOMOLOGAÇÃO · dados fictícios
    </div>
  )
}
