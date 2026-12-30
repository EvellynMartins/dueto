import type { CapacitorConfig } from '@capacitor/cli'

/**
 * Capacitor: o APK abre o site publicado (server.url). Deploy do site = app
 * atualizado na hora; o APK só muda quando algo nativo muda.
 *
 * Variante por ambiente (env DUETO_ENV): 'hml' (padrão) ou 'prod'.
 * HML e produção têm appId diferentes, então convivem no mesmo celular.
 */
const env = process.env.DUETO_ENV === 'prod' ? 'prod' : 'hml'
const ORIGIN = 'https://evellynmartins.github.io'

const variants = {
  hml: { appId: 'br.com.dueto.app.hml', appName: 'Dueto HML', url: `${ORIGIN}/dueto/hml/` },
  prod: { appId: 'br.com.dueto.app', appName: 'Dueto', url: `${ORIGIN}/dueto/` },
} as const
const v = variants[env]

const config: CapacitorConfig = {
  appId: v.appId,
  appName: v.appName,
  // Fallback mínimo empacotado (tela "sem conexão"); o app real vem de server.url.
  webDir: 'native-fallback',
  server: {
    url: v.url,
    cleartext: false,
    // WebView só navega no domínio do app e no login Google.
    allowNavigation: ['evellynmartins.github.io', 'accounts.google.com', '*.google.com'],
  },
  android: {
    allowMixedContent: false,
  },
}

export default config
