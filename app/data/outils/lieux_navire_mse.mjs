// Convertit les lieux du Mega Serena (services relevés sur l'app officielle, en unités des SVG
// du check-in) en mètres dans le repère du modèle 3D, et écrit front/src/three/maquette/navire-mse.ts.
//
// Lancer depuis la racine du dépôt :
//   node app/data/outils/lieux_navire_mse.mjs
//
// Méthode : transformation affine (moindres carrés) ajustée sur les cabines présentes dans les
// deux sources, avec les mêmes numéros :
//   - design/plan-navire/navire-mse.json : cabines des SVG du check-in (≈ px, coin haut-gauche + l, h) ;
//   - design/modele-3d/donnees/cabines-ga.json : cabines lues sur le plan général (mètres).
// Repère du modèle : X le long du navire depuis la perpendiculaire arrière vers l'avant,
// Y vers bâbord. Le résidu est calculé, affiché et écrit dans le fichier produit : les SVG du
// check-in sont schématiques, la position obtenue reste approximative.
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ici = dirname(fileURLToPath(import.meta.url))
const app = resolve(ici, '../..')
const NAVIRE = resolve(app, 'design/plan-navire/navire-mse.json')
const CABINES_GA = resolve(app, 'design/modele-3d/donnees/cabines-ga.json')
const SORTIE = resolve(app, 'front/src/three/maquette/navire-mse.ts')

const navire = JSON.parse(readFileSync(NAVIRE, 'utf8'))
const ga = JSON.parse(readFileSync(CABINES_GA, 'utf8'))
const gaParNumero = new Map(ga.map((c) => [c.numero, c]))

// ---------------------------------------------------------------- appariement des cabines
const paires = []
for (const c of navire.cabines) {
  const g = gaParNumero.get(c.numero)
  if (!g || g.pont !== c.pont) continue
  paires.push({
    numero: c.numero,
    pont: c.pont,
    px: [c.x + c.l / 2, c.y + c.h / 2], // centre de la cabine dans le SVG
    m: [g.x, (g.y_haut + g.y_bas) / 2], // centre de la cabine sur le GA (x = centre, y = milieu de la boîte)
  })
}

// ---------------------------------------------------------------- moindres carrés
/** Résout le système 3×3 M·s = b (élimination de Gauss avec pivot partiel). */
function resoudre3(M, b) {
  const a = M.map((l, i) => [...l, b[i]])
  for (let c = 0; c < 3; c++) {
    let p = c
    for (let l = c + 1; l < 3; l++) if (Math.abs(a[l][c]) > Math.abs(a[p][c])) p = l
    ;[a[c], a[p]] = [a[p], a[c]]
    for (let l = 0; l < 3; l++) {
      if (l === c) continue
      const f = a[l][c] / a[c][c]
      for (let k = c; k < 4; k++) a[l][k] -= f * a[c][k]
    }
  }
  return a.map((l, i) => l[3] / l[i])
}

/** Ajuste x_m = a·u + b·v + c et y_m = d·u + e·v + f sur les paires données. */
function ajuster(ps) {
  const N = [[0, 0, 0], [0, 0, 0], [0, 0, 0]]
  const bx = [0, 0, 0]
  const by = [0, 0, 0]
  for (const { px, m } of ps) {
    const v = [px[0], px[1], 1]
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 3; j++) N[i][j] += v[i] * v[j]
      bx[i] += v[i] * m[0]
      by[i] += v[i] * m[1]
    }
  }
  return { x: resoudre3(N, bx), y: resoudre3(N, by) }
}

const appliquer = (T, [u, v]) => [T.x[0] * u + T.x[1] * v + T.x[2], T.y[0] * u + T.y[1] * v + T.y[2]]

function residus(T, ps) {
  const d = ps.map((p) => {
    const [x, y] = appliquer(T, p.px)
    return { ...p, dx: x - p.m[0], dy: y - p.m[1], d: Math.hypot(x - p.m[0], y - p.m[1]) }
  })
  const tri = d.map((r) => r.d).sort((a, b) => a - b)
  const q = (f) => tri[Math.min(tri.length - 1, Math.floor(f * tri.length))]
  return {
    n: d.length,
    rms: Math.sqrt(d.reduce((s, r) => s + r.d * r.d, 0) / d.length),
    rmsX: Math.sqrt(d.reduce((s, r) => s + r.dx * r.dx, 0) / d.length),
    rmsY: Math.sqrt(d.reduce((s, r) => s + r.dy * r.dy, 0) / d.length),
    mediane: q(0.5),
    p90: q(0.9),
    max: tri[tri.length - 1],
    pires: d.sort((a, b) => b.d - a.d).slice(0, 5),
  }
}

// Ajustement robuste : quelques cabines sont très mal placées dans l'une des deux sources
// (SVG schématique, numéro mal lu ou bloc recalé). On les écarte itérativement quand leur
// écart dépasse 3 écarts-types robustes (1,4826 × médiane), avec un plancher de 5 m, puis on
// réajuste sur les autres. Les cabines écartées sont listées dans le fichier produit.
const T0 = ajuster(paires)
const R0 = residus(T0, paires)
let retenues = paires
let T = T0
let seuil = Infinity
for (let i = 0; i < 10; i++) {
  const r = residus(T, retenues)
  seuil = Math.max(5, 3 * 1.4826 * r.mediane)
  const suivantes = paires.filter((p) => Math.hypot(...appliquer(T, p.px).map((v, k) => v - p.m[k])) <= seuil)
  if (suivantes.length === retenues.length) break
  retenues = suivantes
  T = ajuster(retenues)
}
const ecartees = paires.filter((p) => !retenues.includes(p))
const R = residus(T, retenues)
const Rtout = residus(T, paires)
const parPont = {}
for (const pont of [...new Set(paires.map((p) => p.pont))].sort((a, b) => a - b)) {
  parPont[pont] = residus(T, retenues.filter((p) => p.pont === pont))
}

const f2 = (v) => v.toFixed(2)
const fr = (v) => f2(v).replace('.', ',') // virgule décimale pour les textes en français
console.log(`Cabines appariées : ${paires.length} (${Object.entries(parPont).map(([p, r]) => `pont ${p} : ${r.n}`).join(', ')} retenues)`)
console.log(`Moindres carrés simples (toutes les cabines) : RMS ${f2(R0.rms)} m, max ${f2(R0.max)} m`)
console.log(`Ajustement robuste : ${retenues.length} retenues, ${ecartees.length} écartées (écart > ${f2(seuil)} m) : ${ecartees.map((p) => p.numero).join(', ')}`)
console.log(`x_m = ${T.x[0].toFixed(5)}·u + ${T.x[1].toFixed(5)}·v + ${T.x[2].toFixed(3)}`)
console.log(`y_m = ${T.y[0].toFixed(5)}·u + ${T.y[1].toFixed(5)}·v + ${T.y[2].toFixed(3)}`)
console.log(`Résidu (cabines retenues) : RMS ${f2(R.rms)} m (x ${f2(R.rmsX)}, y ${f2(R.rmsY)}), médiane ${f2(R.mediane)} m, 90 % sous ${f2(R.p90)} m, max ${f2(R.max)} m`)
console.log(`Résidu (toutes les cabines) : RMS ${f2(Rtout.rms)} m, médiane ${f2(Rtout.mediane)} m, max ${f2(Rtout.max)} m`)
for (const [p, r] of Object.entries(parPont)) console.log(`  pont ${p} : RMS ${f2(r.rms)} m, médiane ${f2(r.mediane)} m, max ${f2(r.max)} m`)
console.log(`Pires écarts : ${Rtout.pires.map((r) => `${r.numero} (${f2(r.d)} m)`).join(', ')}`)

// ---------------------------------------------------------------- lieux
// Noms affichés en français quand le nom relevé est générique ; les noms propres des lieux
// (Yellow's, Dolce Vita…) sont gardés tels quels. Le nom relevé reste dans `nom_source`.
const NOMS = {
  'Pet toilet (zone chiens)': 'Espace chiens',
  'Pet toilet': 'Espace chiens',
  'Kids room / Play room': 'Espace enfants',
  'Game room': 'Salle de jeux',
  'Wellness spa': 'Spa',
  'Boutique shop / Promenade': 'Boutique',
  'Palace (dancing bar)': 'Palace (bar dansant)',
  'Fauteuils Pullman 901-930': 'Fauteuils Pullman',
}
const CATEGORIES = { transat: 'pont-exterieur', self: 'self-service', chien: 'chiens' }
const SYMBOLES = { poisson: 'Poisson', etoile: 'Étoile', hippocampe: 'Hippocampe' }

const arrondi = (v) => Math.round(v * 10) / 10
const lieux = []
const compte = new Map()
const identifiant = (base) => {
  const n = (compte.get(base) ?? 0) + 1
  compte.set(base, n)
  return n === 1 ? base : `${base}-${n}`
}

for (const s of navire.services) {
  const [x, y] = appliquer(T, [s.x, s.y])
  const categorie = CATEGORIES[s.type] ?? s.type
  lieux.push({
    id: identifiant(`p${s.pont}-${categorie}`),
    nom: NOMS[s.nom] ?? s.nom,
    nom_source: s.nom,
    categorie,
    pont: s.pont,
    x: arrondi(x),
    y: arrondi(y),
    approximatif: true,
    source: s.source,
  })
}
// Garages : une zone par symbole et par pont, relevée en x seulement (pas de y) : on place
// l'épingle sur l'axe du navire, au milieu de la zone.
for (const g of navire.garages) {
  const [x] = appliquer(T, [(g.x0 + g.x1) / 2, navire.repere.largeur / 2])
  lieux.push({
    id: identifiant(`p${g.pont}-garage-${g.symbole}`),
    nom: `Garage ${SYMBOLES[g.symbole] ?? g.symbole} (${g.zones.join(', ')})`,
    nom_source: `${g.symbole} ${g.zones.join(' ')}`,
    categorie: 'garage',
    pont: g.pont,
    x: arrondi(x),
    y: 0,
    approximatif: true,
    source: `${g.source} ; relevé en x seulement, épingle sur l'axe du navire`,
  })
}

// ---------------------------------------------------------------- écriture
const date = new Date().toISOString().slice(0, 10)
const ts = `// Fichier généré par app/data/outils/lieux_navire_mse.mjs le ${date}. Ne pas modifier à la main :
// relancer « node app/data/outils/lieux_navire_mse.mjs » depuis la racine du dépôt.

/**
 * Lieux du Mega Serena (services et garages) en mètres, dans le repère du modèle 3D
 * (app/design/modele-3d) : x le long du navire depuis la perpendiculaire arrière vers l'avant,
 * y vers bâbord. Altitude : celle du pont.
 *
 * Origine : services relevés à l'œil sur les captures de l'app officielle (navire-mse.json,
 * « ${navire.services[0].source} »), convertis par une transformation affine ajustée (moindres
 * carrés robustes) sur ${retenues.length} des ${paires.length} cabines communes aux SVG du check-in et au plan
 * général (${ecartees.length} cabines aberrantes écartées). Les SVG étant schématiques, l'écart
 * entre les deux sources est de ${fr(R.rms)} m en moyenne quadratique (médiane ${fr(R.mediane)} m, 90 % sous
 * ${fr(R.p90)} m) : toutes ces positions sont approximatives et doivent être présentées comme telles.
 */

export interface LieuNavire {
  id: string
  /** Nom affiché (français quand le nom relevé est générique). */
  nom: string
  /** Nom tel que relevé sur l'app officielle. */
  nom_source: string
  categorie: string
  pont: number
  /** Mètres, le long du navire depuis la perpendiculaire arrière, vers l'avant. */
  x: number
  /** Mètres, vers bâbord (négatif vers tribord). */
  y: number
  approximatif: boolean
  source: string
}

/** Transformation des unités des SVG du check-in (u, v) vers les mètres du modèle (x, y). */
export const CONVERSION_SVG_VERS_METRES = {
  x: [${T.x.map((v) => +v.toFixed(6)).join(', ')}] as const,
  y: [${T.y.map((v) => +v.toFixed(6)).join(', ')}] as const,
  /** Cabines communes aux deux sources. */
  cabines_communes: ${paires.length},
  /** Cabines retenues pour l'ajustement (les autres ont un écart supérieur à seuil_ecart_m). */
  cabines_ajustees: ${retenues.length},
  seuil_ecart_m: ${f2(seuil)},
  cabines_ecartees: ${JSON.stringify(ecartees.map((p) => p.numero))},
  /** Écart en mètres entre position convertie et position sur le plan général (cabines retenues). */
  residu_m: { rms: ${f2(R.rms)}, mediane: ${f2(R.mediane)}, p90: ${f2(R.p90)}, max: ${f2(R.max)} },
  /** Même écart, en comptant aussi les cabines écartées. */
  residu_toutes_cabines_m: { rms: ${f2(Rtout.rms)}, mediane: ${f2(Rtout.mediane)}, max: ${f2(Rtout.max)} },
  residu_par_pont_m: { ${Object.entries(parPont).map(([p, r]) => `${p}: { rms: ${f2(r.rms)}, max: ${f2(r.max)} }`).join(', ')} },
}

export const LIEUX_MSE: LieuNavire[] = ${JSON.stringify(lieux, null, 2)}
`
writeFileSync(SORTIE, ts)
console.log(`${lieux.length} lieux écrits dans ${SORTIE}`)
