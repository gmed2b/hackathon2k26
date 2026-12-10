// Copie le module web (un seul fichier HTML autonome) dans l'app mobile, pour qu'elle
// fonctionne sans réseau à bord. Lancer : npm run embarquer
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ici = dirname(fileURLToPath(import.meta.url))
const html = readFileSync(resolve(ici, '../dist-embarque/index.html'), 'utf8')
const cible = resolve(ici, '../../mobile/src/web/module-web.ts')
mkdirSync(dirname(cible), { recursive: true })
writeFileSync(
  cible,
  `// Fichier généré par app/front (npm run embarquer). Ne pas modifier à la main.\n` +
    `// Module web « navire interactif » ${new Date().toISOString().slice(0, 10)}, ${(html.length / 1024).toFixed(0)} Kio.\n` +
    `export const MODULE_WEB_HTML: string = ${JSON.stringify(html)};\n`,
)
console.log(`Module web embarqué : ${cible} (${(html.length / 1024).toFixed(0)} Kio)`)
