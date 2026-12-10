// Produit le GLB allégé du Mega Serena pour l'écran d'accueil du module web (vue éclatée).
//
// Lancer depuis la racine du dépôt (les dépendances viennent de app/data/outils/node_modules) :
//   npm --prefix app/data/outils install    # une fois, pour @gltf-transform et meshoptimizer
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
//        Pont_N_cabines     un nœud par cabine, « Cabine_<numéro> », jamais fusionné : origine au centre du sol,
//                           extras numero, pont, exterieure, proposee_checkin, vitrine, largeur_m, profondeur_m… ;
//                           plus l'aménagement des quelques cabines « vitrines » (fusionné) ;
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
const requiert = createRequire(resolve(app, 'data/outils/package.json'))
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

// L'export Blender pose parfois un lot d'instances GPU sur le nœud du pont lui-même (canots du pont 11) :
// le lot passe dans un nœud à part, rangé avec les équipements du pont.
for (const pont of ponts) {
  const lot = pont.getExtension('EXT_mesh_gpu_instancing')
  if (!pont.getMesh() || !lot) continue
  const n = doc.createNode(`${pont.getName()}_lot`).setMesh(pont.getMesh()).setExtension('EXT_mesh_gpu_instancing', lot)
  pont.setMesh(null).setExtension('EXT_mesh_gpu_instancing', null)
  pont.addChild(n)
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

// Équipements et mobilier allégés : plus de petits détails dans les équipements (boutons, écrans, miroirs,
// mains courantes des ascenseurs et escaliers…). Cheminée, mât, canots et véhicules gardent les leurs.
const exclu = (n) => /^(Cheminee|Mat_|Canot|Vehicules_)/.test(n.getName())
const meublesEtEquipements = new Map()   // maillage → rôle du groupe
for (const p of ponts) {
  for (const g of p.listChildren()) {
    const r = g.getExtras()?.role
    if (r !== 'equipements' && r !== 'mobilier') continue
    const visiter = (n) => {
      if (exclu(n)) return
      if (n.getMesh()) meublesEtEquipements.set(n.getMesh(), r)
      n.listChildren().forEach(visiter)
    }
    g.listChildren().forEach(visiter)
  }
}
let detailsRetires = 0
for (const [m, r] of meublesEtEquipements) {
  if (r !== 'equipements') continue
  const prims = m.listPrimitives()
  const gardes = prims.filter((q) => !DETAILS.test(q.getMaterial()?.getName() ?? ''))
  if (!gardes.length) continue
  for (const q of prims) if (!gardes.includes(q)) { m.removePrimitive(q); detailsRetires++ }
}
const trianglesDe = (m) => m.listPrimitives().reduce((s, q) => s + (q.getIndices()?.getCount() ?? 0) / 3, 0)
function sloppy(prim, ratio, erreur) {
  const idx = prim.getIndices()
  if (!idx) return
  const src = new Uint32Array(idx.getArray())
  const cible = Math.max(12, Math.floor((src.length * ratio) / 3) * 3)
  if (cible >= src.length) return
  const [dst] = MeshoptSimplifier.simplifySloppy(src, prim.getAttribute('POSITION').getArray(), 3, null, cible, erreur)
  if (dst.length < 3) return
  idx.setArray(idx.getArray() instanceof Uint16Array ? new Uint16Array(dst) : dst)
  compactPrimitive(prim)
}

const usages = new Map()
for (const n of racine.listNodes()) {
  const m = n.getMesh()
  if (m) usages.set(m, (usages.get(m) ?? 0) + (n.getExtension('EXT_mesh_gpu_instancing') ? 50 : 1))
}
let simplifies = 0
if (!PLEIN) {
  for (const [m, nb] of usages) {
    // Objets très répétés (chaises, lits, voitures) : ~150 triangles chacun suffisent à l'échelle du navire ;
    // objets uniques du mobilier et des équipements (banquettes, comptoirs, cages) : 1200 au plus.
    if (nb < 2 && !meublesEtEquipements.has(m)) continue
    const tris = trianglesDe(m)
    const cible = nb >= 20 ? 150 : nb >= 2 ? 500 : 1200
    if (tris <= cible) continue
    for (const prim of m.listPrimitives()) {
      simplifyPrimitive(prim, { simplifier: MeshoptSimplifier, ratio: cible / tris, error: nb >= 20 ? 0.06 : 0.03, lockBorder: false })
    }
    // pièces détachées (pieds, coussins, marches) : la simplification classique bute dessus, on finit en « sloppy »
    const reste = trianglesDe(m)
    if (reste > cible * 2) for (const prim of m.listPrimitives()) sloppy(prim, cible / reste, 0.05)
    simplifies++
  }
}
for (const prim of racine.listMeshes().flatMap((m) => m.listPrimitives())) {
  if (!prim.getMaterial()?.getBaseColorTexture()) prim.setAttribute('TEXCOORD_0', null)
}

// ---------------------------------------------------------------- 3. instances, fusion
await doc.transform(prune({ keepLeaves: true, keepExtras: true }), dedup(), weld())
// Sols de cabine : deux cabines de même taille ont le même maillage après dedup(). On redonne à chacune son
// propre objet Mesh (les données restent partagées) pour qu'instance() ne les regroupe pas : chaque cabine
// doit rester un nœud cliquable.
const estCabine = (n) => /^Cabine_\d+$/.test(n.getName())
const dejaVus = new Set()
for (const n of racine.listNodes()) {
  if (!estCabine(n) || !n.getMesh()) continue
  if (dejaVus.has(n.getMesh())) n.setMesh(n.getMesh().clone())
  dejaVus.add(n.getMesh())
}
// instance() range ses lots à la racine de la scène : un maillage par parent d'abord (données partagées),
// puis chaque lot revient sous son parent, sinon il ne suivrait pas son pont dans la vue éclatée.
const parentDe = new Map()
const parMaillage = new Map()
for (const n of racine.listNodes()) {
  const m = n.getMesh()
  const par = n.listParents().find((q) => q.propertyType === 'Node')
  if (!m || !par || n.getExtension('EXT_mesh_gpu_instancing')) continue
  if (!parMaillage.has(m)) parMaillage.set(m, new Map())
  const parents = parMaillage.get(m)
  if (!parents.has(par)) parents.set(par, parents.size === 0 ? m : m.clone())
  n.setMesh(parents.get(par))
  parentDe.set(parents.get(par), par)
}
await doc.transform(instance({ min: 2 }))
const identite = (mat) => mat.every((v, i) => Math.abs(v - (i % 5 === 0 ? 1 : 0)) < 1e-6)
for (const n of scene.listChildren()) {
  const par = n.getExtension('EXT_mesh_gpu_instancing') && parentDe.get(n.getMesh())
  if (!par) continue
  if (!identite(par.getWorldMatrix())) { console.warn(`lot laissé à la racine (parent déplacé) : ${par.getName()}`); continue }
  scene.removeChild(n)
  par.addChild(n)
}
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
await doc.transform(join({ keepNamed: false, keepMeshes: false, filter: (n) => !estCabine(n) }), weld(),
  prune({ keepLeaves: true, keepExtras: true }))

const slug = (t) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
for (const pont of ponts) {
  for (const g of pont.listChildren()) {
    if (g.getName().endsWith('_reperes')) continue
    for (const n of g.listChildren()) {
      if (!n.getMesh() || n.getExtension('EXT_mesh_gpu_instancing') || estCabine(n)) continue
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
console.log(`  équipements : ${detailsRetires} primitives de détail retirées`)
console.log(`  aménagement des cabines : ${maillagesCabines.size} variantes, ${Math.round(triCabAvant)} → ${Math.round(triCabApres)} triangles uniques`)
console.log(`  ${(statSync(SORTIE).size / 1024 / 1024).toFixed(2)} Mo, ${racine.listNodes().length} nœuds, ${primitives} primitives (≈ appels de dessin), ` +
  `${Math.round(triangles)} triangles affichés dont ${Math.round(triInstances)} en instances, ${simplifies} maillages répétés simplifiés`)
for (const p of scene.listChildren()) {
  const b = getBounds(p)
  const enfants = p.listChildren().map((c) => `${c.getName().replace(`${p.getName()}_`, '')}(${c.listChildren().length})`).join(', ')
  console.log(`  ${p.getName().padEnd(8)} y ${b.min[1].toFixed(2)} → ${b.max[1].toFixed(2)} m  [${enfants}]`)
}
