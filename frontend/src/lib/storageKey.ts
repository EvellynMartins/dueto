/**
 * Namespace das chaves de storage por ambiente.
 *
 * Produção e homologação são servidas na mesma origem (github.io), então
 * compartilhariam localStorage/sessionStorage. Sem isso, a HML reaproveitaria
 * a sessão (id_token) da produção e mandaria esse token ao backend de teste.
 * Produção mantém as chaves originais (sem migração); HML ganha prefixo.
 */
export function envKey(key: string): string {
  return import.meta.env.VITE_APP_ENV === 'hml' ? `hml.${key}` : key
}
