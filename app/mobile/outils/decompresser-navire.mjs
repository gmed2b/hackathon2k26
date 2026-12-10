// Décompresse le GLB allégé du Mega Serena (EXT_meshopt_compression) pour l'app mobile :
// Hermes n'a pas WebAssembly, le décodeur meshopt de three.js ne peut donc pas tourner dans l'app.
// Les dépendances viennent de app/data/outils/node_modules (npm --prefix app/data/outils install).
//
// Lancer depuis app/ :  node mobile/outils/decompresser-navire.mjs
import { createRequire } from 'node:module'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const ici = dirname(fileURLToPath(import.meta.url))
const app = resolve(ici, '../..')
const require = createRequire(resolve(app, 'data/outils/package.json'))
const { NodeIO } = require('@gltf-transform/core')
const { ALL_EXTENSIONS, EXTMeshoptCompression } = require('@gltf-transform/extensions')
const { MeshoptDecoder } = require('meshoptimizer')

await MeshoptDecoder.ready
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
const doc = await io.read(resolve(app, 'data/navire/mega-serena-accueil.glb'))
for (const ext of doc.getRoot().listExtensionsUsed()) if (ext instanceof EXTMeshoptCompression) ext.dispose()
await io.write(resolve(ici, '../assets/modeles/navire-mse.glb'), doc)
console.log('écrit : mobile/assets/modeles/navire-mse.glb')
