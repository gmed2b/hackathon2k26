// Produit le GLB allégé du Mega Serena pour l'écran d'accueil du module web (vue éclatée).
//
// Lancer depuis la racine du dépôt (les dépendances viennent de app/front-3d/node_modules) :
//   npm --prefix app/front install          # une fois, pour @gltf-transform et meshoptimizer
//   node app/data/outils/alleger_navire.mjs [--plans] [--beaux-meubles]
//
// Entrée  : app/design/modele-3d/mega-serena.glb (9,9 Mo, 566 nœuds, échelle 1:1 en mètres)
// Sortie  : app/data/navire/mega-serena-accueil.glb
//
// Ce que fait le script :
//   1. range les nœuds par rôle sous un nœud par pont (Pont_3 … Pont_12), pour pouvoir écarter
//      les ponts : Pont_N_sol (dalle, halls, garages), Pont_N_cabines, Pont_N_facade (cloisons
//      extérieures et vitrages du pont), Pont_N_equipements (rambardes, canots, cheminée…).
//      La coque (carène, hublots) devient un nœud « Coque » ;
//   2. vide les cabines de leur mobilier (couchettes, sanitaires), invisible à cette échelle :
//      il reste les cloisons et la moquette (option --beaux-meubles pour garder les couchettes) ;
//      les cabines placées hors de la dalle de leur pont (position erronée dans la source) sont retirées ;
//   3. retire les calques du plan général (images JPEG des ponts) : illisibles à cette échelle,
//      lourds, et c'est un document de Corsica Ferries (option --plans pour les garder, réduits) ;
//   4. découpe le maillage « Vitrages » (ponts 7 à 10 d'un seul tenant) pont par pont ;
//   5. fusionne les maillages statiques par matériau dans chaque groupe (peu d'appels de dessin),
//      soude, simplifie légèrement la carène, puis quantifie et compresse (EXT_meshopt_compression :
//      côté three.js, GLTFLoader.setMeshoptDecoder(MeshoptDecoder)).
//
// Les nœuds Pont_N gardent leurs extras glTF { pont, altitude_m } (lus par Accueil3D).
// Repère glTF : x = X du modèle (vers l'avant), y = Z (altitude), z = −Y (Y vers bâbord).
import { createRequire } from 'node:module'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join as joindre, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ici = dirname(fileURLToPath(import.meta.url))
const app = resolve(ici, '../..')
const requiert = createRequire(resolve(app, 'front-3d/package.json'))
const { NodeIO } = requiert('@gltf-transform/core')
const { ALL_EXTENSIONS } = requiert('@gltf-transform/extensions')
const { join, weld, prune, dedup, simplifyPrimitive, meshopt, getBounds } = requiert('@gltf-transform/functions')
const { MeshoptEncoder, MeshoptSimplifier } = requiert('meshoptimizer')

const ENTREE = resolve(app, 'design/modele-3d/mega-serena.glb')
const SORTIE = resolve(app, 'data/navire/mega-serena-accueil.glb')
const AVEC_PLANS = process.argv.includes('--plans')
const AVEC_MEUBLES = process.argv.includes('--beaux-meubles')
const LARGEUR_PLAN_PX = 1024 // largeur des calques de plan gardés avec --plans

await MeshoptEncoder.ready
await MeshoptSimplifier.ready
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder })
const doc = await io.read(ENTREE)
const racine = doc.getRoot()
const scene = racine.listScenes()[0]

// ---------------------------------------------------------------- 1. regroupement par rôle
const parNom = new Map()
for (const n of racine.listNodes()) parNom.set(n.getName(), n)
const ponts = scene.listChildren().filter((n) => /^Pont_\d+$/.test(n.getName()))

/** Crée (ou retrouve) le nœud de rôle « Pont_N_role » sous le pont. */
function groupe(pont, role) {
  const nom = `${pont.getName()}_${role}`
  let g = pont.listChildren().find((c) => c.getName() === nom)
  if (!g) {
    g = doc.createNode(nom)
    pont.addChild(g)
  }
  return g
}
const deplacer = (noeud, parent) => {
  if (!noeud) return
  for (const p of noeud.listParents()) if (p.propertyType === 'Node' || p.propertyType === 'Scene') p.removeChild(noeud)
  parent.addChild(noeud)
}

const coque = doc.createNode('Coque').setExtras({ role: 'coque' })
scene.addChild(coque)
for (const nom of ['Carene', 'Hublots_et_portes']) deplacer(parNom.get(nom), coque)

const EQUIPEMENTS = {
  7: ['Rambarde_gaillard', 'Apparaux_mouillage'],
  11: ['Rambarde_pont_11', 'Bossoirs', 'Canot_1_babord', 'Canot_1_tribord', 'Canot_2_babord', 'Canot_2_tribord', 'Canot_3_babord', 'Canot_3_tribord', 'Canot_secours_tribord'],
  12: ['Rambarde_pont_12', 'Cheminee', 'Cheminee_coiffe', 'Cheminee_treillis', 'Mat_et_radars'],
}
const MOBILIER = AVEC_MEUBLES ? ['Bloc sanitaire'] : ['Literie', 'Couverture', 'Bloc sanitaire']

const ecartees = []
for (const pont of ponts) {
  const n = pont.getExtras().pont
  // Une cabine dont le centre tombe hors de la dalle de son pont a une position erronée dans la
  // source (cas de 8126 et 8127, « interpolées » au-delà de l'étrave) : on ne l'affiche pas.
  const dalle = pont.listChildren().find((c) => c.getName().startsWith('Dalle_'))
  const bornes = dalle ? getBounds(dalle) : null
  for (const enfant of [...pont.listChildren()]) {
    const nom = enfant.getName()
    const x = enfant.getExtras().x_m
    if (nom.startsWith('Cabine_') && bornes && typeof x === 'number' && (x < bornes.min[0] || x > bornes.max[0])) {
      ecartees.push(`${nom} (x = ${x} m, ${enfant.getExtras().source_position})`)
      enfant.dispose()
      continue
    }
    if (nom.startsWith('Cabine_')) {
      for (const prim of enfant.getMesh()?.listPrimitives() ?? []) {
        if (MOBILIER.includes(prim.getMaterial()?.getName())) prim.dispose()
      }
      deplacer(enfant, groupe(pont, 'cabines'))
    } else if (nom.startsWith('Calque_plan_')) {
      if (AVEC_PLANS) deplacer(enfant, groupe(pont, 'plan'))
      else enfant.dispose()
    } else if (nom.startsWith('Facade_') || nom.startsWith('Roufs_') || nom.startsWith('Vitrages_')) {
      deplacer(enfant, groupe(pont, 'facade'))
    } else {
      deplacer(enfant, groupe(pont, 'sol')) // dalle, halls et escaliers, espaces publics, garages
    }
  }
  for (const nom of EQUIPEMENTS[n] ?? []) deplacer(parNom.get(nom), groupe(pont, 'equipements'))
}

// ---------------------------------------------------------------- 4. vitrages découpés par pont
// Le maillage « Vitrages » couvre les ponts 7 à 10 : on répartit ses triangles selon l'altitude
// de leur centre, pour que chaque pont emporte ses fenêtres quand on l'écarte.
{
  const vitrages = parNom.get('Vitrages')
  const prim = vitrages.getMesh().listPrimitives()[0]
  const pos = prim.getAttribute('POSITION')
  const nor = prim.getAttribute('NORMAL')
  const idx = prim.getIndices().getArray()
  const altitudes = ponts.map((p) => ({ pont: p, alt: p.getExtras().altitude_m })).sort((a, b) => a.alt - b.alt)
  const parPont = new Map()
  const a = [0, 0, 0]
  for (let t = 0; t < idx.length; t += 3) {
    let y = 0
    for (let k = 0; k < 3; k++) y += pos.getElement(idx[t + k], a)[1] / 3
    let cible = altitudes[0]
    for (const e of altitudes) if (y >= e.alt) cible = e
    if (!parPont.has(cible.pont)) parPont.set(cible.pont, [])
    parPont.get(cible.pont).push(idx[t], idx[t + 1], idx[t + 2])
  }
  for (const [pont, indices] of parPont) {
    const p = doc.createPrimitive().setMaterial(prim.getMaterial())
    p.setAttribute('POSITION', pos).setAttribute('NORMAL', nor)
    p.setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(indices)).setBuffer(prim.getIndices().getBuffer()))
    const noeud = doc.createNode(`Vitrages_${pont.getName()}`).setMesh(doc.createMesh(`Vitrages_${pont.getName()}`).addPrimitive(p))
    groupe(pont, 'facade').addChild(noeud)
  }
  vitrages.getMesh().dispose()
  vitrages.dispose()
}

// Tout nœud racine restant (sauf la coque et les ponts) serait oublié : on le signale.
for (const n of scene.listChildren()) {
  if (n !== coque && !ponts.includes(n)) console.warn(`Nœud racine non rangé : ${n.getName()}`)
}

// ---------------------------------------------------------------- 3. textures
for (const prim of racine.listMeshes().flatMap((m) => m.listPrimitives())) {
  if (!prim.getMaterial()?.getBaseColorTexture()) prim.setAttribute('TEXCOORD_0', null) // UV inutiles
}
if (AVEC_PLANS) {
  // Réduction des calques avec sips (macOS) : pas de dépendance d'image en Node.
  const dossier = mkdtempSync(joindre(tmpdir(), 'plans-'))
  for (const tex of racine.listTextures()) {
    const f = joindre(dossier, `${tex.getName()}.jpg`)
    writeFileSync(f, tex.getImage())
    execFileSync('sips', ['-Z', String(LARGEUR_PLAN_PX), '-s', 'formatOptions', '70', f, '--out', f], { stdio: 'ignore' })
    tex.setImage(readFileSync(f))
  }
  rmSync(dossier, { recursive: true, force: true })
}

// ---------------------------------------------------------------- 5. fusion, simplification, compression
await doc.transform(prune(), dedup(), weld())

// Carène : surface lisse très dense (52 000 triangles) ; on la simplifie avec une erreur
// relative faible (de l'ordre de 5 cm sur 175 m), bords verrouillés.
for (const prim of parNom.get('Carene').getMesh().listPrimitives()) {
  simplifyPrimitive(prim, { simplifier: MeshoptSimplifier, ratio: 0.25, error: 0.0003, lockBorder: true })
}

// Fusion : les nœuds frères (même groupe de rôle) sont réunis, une primitive par matériau.
await doc.transform(join({ keepNamed: false, keepMeshes: false }), weld(), prune())

// La fusion garde le nom et les extras du premier nœud fusionné (« Cabine_7101 » pour toutes
// les cabines du pont) : on renomme d'après le groupe et les matériaux, et on vide les extras,
// qui ne décriraient plus qu'une partie du maillage.
const slug = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
for (const pont of ponts) {
  for (const g of pont.listChildren()) {
    for (const n of g.listChildren()) {
      const mats = [...new Set(n.getMesh()?.listPrimitives().map((p) => p.getMaterial()?.getName() ?? 'sans') ?? [])]
      n.setName(`${g.getName()}_${slug(mats.join(' '))}`).setExtras({})
    }
  }
}
for (const n of racine.listNodes()) if (n.getMesh()) n.getMesh().setName(n.getName())

racine.getAsset().extras = {
  source:
    "Reconstruction du Mega Serena d'après le plan général (GA Forship / Tekno Consulting, rév. 1 du 11/12/2025). " +
    "Ce n'est pas un document officiel de Corsica Ferries. Voir app/design/modele-3d/README.md (mesuré / reconstruit).",
  genere_par: 'app/data/outils/alleger_navire.mjs',
}

// Quantification (positions 14 bits ≈ 1 cm sur 175 m, normales 8 bits) et compression meshopt.
await doc.transform(prune(), meshopt({ encoder: MeshoptEncoder, level: 'high' }))

mkdirSync(dirname(SORTIE), { recursive: true })
await io.write(SORTIE, doc)

// ---------------------------------------------------------------- bilan
let triangles = 0
let primitives = 0
for (const m of racine.listMeshes()) {
  for (const p of m.listPrimitives()) {
    primitives++
    triangles += (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3
  }
}
console.log(`Écrit : ${SORTIE}`)
if (ecartees.length) console.log(`  Cabines hors de leur pont, non affichées : ${ecartees.join(', ')}`)
console.log(`  ${(statSync(SORTIE).size / 1024 / 1024).toFixed(2)} Mo, ${racine.listNodes().length} nœuds, ${racine.listMeshes().length} maillages, ${primitives} primitives (≈ appels de dessin), ${Math.round(triangles)} triangles, ${racine.listTextures().length} textures`)
for (const p of scene.listChildren()) {
  const b = getBounds(p)
  const enfants = p.listChildren().map((c) => c.getName().replace(`${p.getName()}_`, '')).join(', ')
  console.log(`  ${p.getName().padEnd(8)} y ${b.min[1].toFixed(2)} → ${b.max[1].toFixed(2)} m  [${enfants}]`)
}
