// Produit le GLB allégé du Mega Serena pour l'écran d'accueil du module web (vue éclatée).
//
// Lancer depuis la racine du dépôt (les dépendances viennent de app/front-3d/node_modules) :
//   npm --prefix app/front-3d install       # une fois, pour @gltf-transform et meshoptimizer
//   node app/data/outils/alleger_navire.mjs [--plein]
//
// Entrée  : app/design/modele-3d/mega-serena.glb (modèle v2 : tous les ponts, cloisons, mobilier, garages)
// Sortie  : app/data/navire/mega-serena-accueil.glb
//
// Ce que fait le script :
//   1. range les nœuds par rôle sous chaque pont (Pont_3 … Pont_12), pour écarter les ponts et régler
//      chaque couche à part dans Accueil3D :
//        Pont_N_sol         dalle, sols des salles, zones et marquage des garages ;
//        Pont_N_cloisons    cloisons et portes relevées sur le plan, encaissements des garages ;
//        Pont_N_cabines     sol de chaque cabine numérotée ;
//        Pont_N_mobilier    meubles (instances GPU), îlots dessinés, véhicules ;
//        Pont_N_equipements escaliers, ascenseurs, comptoirs, canots, cheminée, mât… ;
//        Pont_N_facade      façades, vitrages, garde-corps, tranche de coque du pont ;
//        Pont_N_reperes     nœuds vides des salles, repères et zones (extras gardés : nom, type, emprise…).
//      Les œuvres vives deviennent le nœud « Coque » ;
//   2. simplifie les maillages partagés (meubles, véhicules) : invisibles en détail à cette échelle
//      (option --plein pour les garder entiers) ;
//   3. instances GPU (EXT_mesh_gpu_instancing) pour tout maillage répété, puis fusion des maillages statiques
//      par matériau dans chaque groupe (peu d'appels de dessin) ;
//   Les normales sont retirées (Accueil3D ombre en facettes avec flatShading).
//   4. quantifie et compresse (EXT_meshopt_compression : GLTFLoader.setMeshoptDecoder(MeshoptDecoder)).
//
// Repère glTF : x = X du modèle (vers l'avant), y = Z (altitude), z = −Y (Y vers bâbord).
import { createRequire } from 'node:module'
import { mkdirSync, statSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ici = dirname(fileURLToPath(import.meta.url))
const app = resolve(ici, '../..')
const requiert = createRequire(resolve(app, 'front-3d/package.json'))
const { NodeIO } = requiert('@gltf-transform/core')
const { ALL_EXTENSIONS } = requiert('@gltf-transform/extensions')
const { join, weld, prune, dedup, instance, simplifyPrimitive, compactPrimitive, createInstanceNodes, meshopt, getBounds } =
  requiert('@gltf-transform/functions')
const { MeshoptEncoder, MeshoptSimplifier } = requiert('meshoptimizer')

const ENTREE = resolve(app, 'design/modele-3d/mega-serena.glb')
const SORTIE = resolve(app, 'data/navire/mega-serena-accueil.glb')
const PLEIN = process.argv.includes('--plein')

await MeshoptEncoder.ready
await MeshoptSimplifier.ready
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder })
const doc = await io.read(ENTREE)
const racine = doc.getRoot()
const scene = racine.listScenes()[0]

// ---------------------------------------------------------------- 1. regroupement par rôle
const ponts = scene.listChildren().filter((n) => /^Pont_\d+$/.test(n.getName()))
function groupe(pont, role) {
  const nom = `${pont.getName()}_${role}`
  let g = pont.listChildren().find((c) => c.getName() === nom)
  if (!g) {
    g = doc.createNode(nom).setExtras({ role })
    pont.addChild(g)
  }
  return g
}
const deplacer = (noeud, parent) => {
  for (const p of noeud.listParents()) if (p.propertyType === 'Node' || p.propertyType === 'Scene') p.removeChild(noeud)
  parent.addChild(noeud)
}
const coque = doc.createNode('Coque').setExtras({ role: 'coque' })
scene.addChild(coque)

function role(noeud) {
  const nom = noeud.getName()
  const ex = noeud.getExtras() ?? {}
  if (/^(Dalle|Sols|Zones_garage|Marquage)_/.test(nom)) return 'sol'
  if (/^(Cloisons|Portes|Encaissements)_/.test(nom)) return 'cloisons'
  if (nom.startsWith('Cabine_') || nom.startsWith('Amenagement_')) return 'cabines'
  if (/^(Mobilier|Ilots_dessines|Vehicules)_/.test(nom)) return 'mobilier'
  if (/^(Facade|Vitrages|Garde_corps|Coque_pont|Hublots|Rampe_arriere)/.test(nom)) return 'facade'
  if (/^(Salle|Repere|Zone_garage|Acces)_/.test(nom) || !noeud.getMesh() && !noeud.listChildren().length) return 'reperes'
  if (ex.objet || ex.type || noeud.getExtension('EXT_mesh_gpu_instancing') || /^(Cheminee|Mat_|Canot)/.test(nom)) return 'equipements'
  return 'sol'
}

for (const pont of ponts) {
  for (const enfant of [...pont.listChildren()]) {
    if (enfant.getName() === 'Carene_oeuvres_vives') { deplacer(enfant, coque); continue }
    deplacer(enfant, groupe(pont, role(enfant)))
  }
}
for (const n of scene.listChildren()) {
  if (n !== coque && !ponts.includes(n)) console.warn(`Nœud racine non rangé : ${n.getName()}`)
}

// ---------------------------------------------------------------- 2. simplification des maillages répétés
// Pas de normales : Accueil3D ombre en facettes (flatShading). Sans elles, les sommets des arêtes vives se
// soudent et la simplification peut vraiment réduire les objets.
for (const prim of racine.listMeshes().flatMap((m) => m.listPrimitives())) prim.setAttribute('NORMAL', null)
await doc.transform(weld())
// Aménagement des cabines (objet cabine_type, une variante par taille de cabine) : petits détails retirés
// (robinetterie, poignées, vitrages…) et simplification « sloppy », qui fusionne aussi les petites pièces.
const DETAILS = /^(inox|chrome|aluminium|laiton|acier|metal|plastique|ceramique|verre|miroir|emissif|ecran|caoutchouc|granit|jante|pneu)/
const groupesCabines = ponts.map((p) => p.listChildren().find((c) => c.getName() === `${p.getName()}_cabines`)).filter(Boolean)
const maillagesCabines = new Set()
for (const g of groupesCabines) g.traverse((n) => { if (n.getMesh()?.getName().startsWith('cabine_type')) maillagesCabines.add(n.getMesh()) })
let triCabAvant = 0, triCabApres = 0
for (const m of maillagesCabines) {
  for (const prim of m.listPrimitives()) {
    triCabAvant += prim.getIndices().getCount() / 3
    if (DETAILS.test(prim.getMaterial()?.getName() ?? '')) { m.removePrimitive(prim); prim.dispose(); continue }
    if (PLEIN) continue
    const idx = prim.getIndices()
    const src = new Uint32Array(idx.getArray())
    const cible = Math.max(12, Math.floor((src.length * 0.12) / 3) * 3)
    if (cible < src.length) {
      const [dst] = MeshoptSimplifier.simplifySloppy(src, prim.getAttribute('POSITION').getArray(), 3, null, cible, 0.04)
      if (dst.length >= 3) {
        idx.setArray(idx.getArray() instanceof Uint16Array ? new Uint16Array(dst) : dst)
        compactPrimitive(prim)
      }
    }
    triCabApres += prim.getIndices().getCount() / 3
  }
}

const usages = new Map()
for (const n of racine.listNodes()) {
  const m = n.getMesh()
  if (m) usages.set(m, (usages.get(m) ?? 0) + (n.getExtension('EXT_mesh_gpu_instancing') ? 50 : 1))
}
let simplifies = 0
if (!PLEIN) {
  for (const [m, nb] of usages) {
    if (nb < 2) continue
    // Objets très répétés (lits, voitures) : ~200 triangles chacun suffisent à l'échelle du navire entier.
    const tris = m.listPrimitives().reduce((s, p) => s + (p.getIndices()?.getCount() ?? 0) / 3, 0)
    const cible = nb >= 20 ? 200 : 600
    if (tris <= cible) continue
    for (const prim of m.listPrimitives()) {
      simplifyPrimitive(prim, { simplifier: MeshoptSimplifier, ratio: cible / tris, error: nb >= 20 ? 0.06 : 0.03, lockBorder: false })
    }
    simplifies++
  }
}
for (const prim of racine.listMeshes().flatMap((m) => m.listPrimitives())) {
  if (!prim.getMaterial()?.getBaseColorTexture()) prim.setAttribute('TEXCOORD_0', null)
}

// ---------------------------------------------------------------- 3. instances, fusion
await doc.transform(prune({ keepLeaves: true, keepExtras: true }), dedup(), weld(), instance({ min: 2 }))
// Cabines : variantes presque toutes uniques, les instancier coûterait des centaines d'appels de dessin.
// On les met à plat sous leur parent pour que join() les fusionne par matériau.
const produit = (a, b) => {
  const r = new Array(16).fill(0)
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) r[j * 4 + i] += a[k * 4 + i] * b[j * 4 + k]
  return r
}
for (const g of groupesCabines) {
  const lots = []
  g.traverse((n) => { if (n.getExtension('EXT_mesh_gpu_instancing')) lots.push(n) })
  for (const lot of lots) {
    const parent = lot.listParents().find((p) => p.propertyType === 'Node') ?? g
    const base = lot.getMatrix()
    for (const n of createInstanceNodes(lot)) {
      n.setMatrix(produit(base, n.getMatrix()))
      parent.addChild(n)
    }
    lot.setMesh(null).setExtension('EXT_mesh_gpu_instancing', null)
    parent.removeChild(lot)
    lot.dispose()
  }
}
await doc.transform(join({ keepNamed: false, keepMeshes: false }), weld(), prune({ keepLeaves: true, keepExtras: true }))

const slug = (t) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
for (const pont of ponts) {
  for (const g of pont.listChildren()) {
    if (g.getName().endsWith('_reperes')) continue
    for (const n of g.listChildren()) {
      if (!n.getMesh() || n.getExtension('EXT_mesh_gpu_instancing')) continue
      const mats = [...new Set(n.getMesh().listPrimitives().map((p) => p.getMaterial()?.getName() ?? 'sans'))]
      n.setName(`${g.getName()}_${slug(mats.join(' '))}`).setExtras({})
    }
  }
}
for (const n of racine.listNodes()) if (n.getMesh()) n.getMesh().setName(n.getName())
racine.getAsset().extras = {
  source:
    "Reconstruction du Mega Serena d'après le plan général (GA Forship / Tekno Consulting, rév. 1 du 11/12/2025). " +
    "Ponts 3 et 5 reconstruits (absents du plan fourni), véhicules illustratifs. " +
    "Ce n'est pas un document officiel de Corsica Ferries. Voir app/design/modele-3d/README.md.",
  genere_par: 'app/data/outils/alleger_navire.mjs',
}

// ---------------------------------------------------------------- 4. compression
await doc.transform(prune({ keepLeaves: true, keepExtras: true }), meshopt({ encoder: MeshoptEncoder, level: 'high' }))
mkdirSync(dirname(SORTIE), { recursive: true })
await io.write(SORTIE, doc)

// ---------------------------------------------------------------- bilan
let triangles = 0, triInstances = 0, primitives = 0
for (const n of racine.listNodes()) {
  const m = n.getMesh()
  if (!m) continue
  const batch = n.getExtension('EXT_mesh_gpu_instancing')
  const k = batch ? batch.getAttribute('TRANSLATION')?.getCount() ?? 1 : 1
  for (const p of m.listPrimitives()) {
    primitives++
    const t = (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3
    triangles += t * k
    if (batch) triInstances += t * k
  }
}
console.log(`Écrit : ${SORTIE}`)
console.log(`  aménagement des cabines : ${maillagesCabines.size} variantes, ${Math.round(triCabAvant)} → ${Math.round(triCabApres)} triangles uniques`)
console.log(`  ${(statSync(SORTIE).size / 1024 / 1024).toFixed(2)} Mo, ${racine.listNodes().length} nœuds, ${primitives} primitives (≈ appels de dessin), ` +
  `${Math.round(triangles)} triangles affichés dont ${Math.round(triInstances)} en instances, ${simplifies} maillages répétés simplifiés`)
for (const p of scene.listChildren()) {
  const b = getBounds(p)
  const enfants = p.listChildren().map((c) => `${c.getName().replace(`${p.getName()}_`, '')}(${c.listChildren().length})`).join(', ')
  console.log(`  ${p.getName().padEnd(8)} y ${b.min[1].toFixed(2)} → ${b.max[1].toFixed(2)} m  [${enfants}]`)
}
