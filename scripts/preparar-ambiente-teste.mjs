// Gera o kit de colagem do Apps Script do AMBIENTE DE TESTE do Dueto.
// Uso (da raiz do repo): node scripts/preparar-ambiente-teste.mjs
// Saída em .ambiente-teste/ (ignorada pelo git, pois contém o service token de teste).
import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..')
const backend = join(raiz, 'backend')
const saida = join(raiz, '.ambiente-teste')
mkdirSync(saida, { recursive: true })

const modulos = readdirSync(backend).filter((f) => /^\d\d_.*\.gs$/.test(f)).sort()
if (modulos.length !== 9) throw new Error(`esperava 9 módulos .gs, achei ${modulos.length}`)

const corpo = modulos
  .map((f) => `// ===== ${f} =====\n${readFileSync(join(backend, f), 'utf8')}`)
  .join('\n\n')
writeFileSync(join(saida, 'Codigo.gs'), corpo)
writeFileSync(join(saida, 'appsscript.json'), readFileSync(join(backend, 'appsscript.json')))

const tokenFile = join(saida, 'service-token.txt')
const token = existsSync(tokenFile)
  ? readFileSync(tokenFile, 'utf8').trim()
  : randomBytes(32).toString('hex')
writeFileSync(tokenFile, token + '\n')

writeFileSync(
  join(saida, 'Bootstrap.gs'),
  `// Cole como arquivo NOVO no Apps Script de TESTE, rode bootstrapTeste() uma vez e apague.
function bootstrapTeste() {
  setOAuthClientId('COLE_AQUI_O_CLIENT_ID_DE_TESTE.apps.googleusercontent.com');
  setServiceToken('${token}');
  initSchema();
}
`,
)
console.log(`Kit gerado em ${saida}\n  Codigo.gs (${modulos.length} módulos), appsscript.json, Bootstrap.gs, service-token.txt`)
