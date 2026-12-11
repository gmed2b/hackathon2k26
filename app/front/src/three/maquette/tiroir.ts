import * as THREE from 'three'
import { doux, entreeSortie, phase, plusCourt, type PoseCamera } from './ressort'

/**
 * Passage 3D ↔ 2D : la tranche d'un pont sort du navire comme un tiroir, monte et pivote pendant que la caméra
 * passe en vue de dessus, jusqu'à se poser exactement là où le plan 2D (DeckPlan2D) l'affiche, à la même échelle.
 * Ce fichier ne contient que la géométrie et la chorégraphie (fonctions pures, testées unitairement) ;
 * l'animation elle-même vit dans `accueil3d.ts`.
 *
 * Repères :
 *   - plan (DeckPlan2D, compile.ts) : x sur la largeur (bâbord à gauche), y sur la longueur (proue en haut), 10 unités par mètre ;
 *   - modèle (mètres) : x vers l'avant, y vers bâbord ; plan = ((maxY − y)·S, (maxX − x)·S) ;
 *   - three.js : X = x, Y = altitude, Z = −y.
 */

/** Transformation affine 2D du plan (unités du plan) vers les pixels du conteneur : x' = a·x + c·y + e, y' = b·x + d·y + f. */
export interface Matrice2D { a: number; b: number; c: number; d: number; e: number; f: number }

/** Cadre du modèle compilé : `maxX`, `maxY` en mètres, `S` unités du plan par mètre. */
export interface ReperePlan { maxX: number; maxY: number; S: number }

/** Point du plan → point three.js à l'altitude donnée. */
export function planVersMonde(r: ReperePlan, px: number, py: number, altitude: number, sortie = new THREE.Vector3()): THREE.Vector3 {
  return sortie.set(r.maxX - py / r.S, altitude, px / r.S - r.maxY)
}

export function inverser(m: Matrice2D, X: number, Y: number): [number, number] {
  const det = m.a * m.d - m.b * m.c
  const x = X - m.e
  const y = Y - m.f
  return [(m.d * x - m.c * y) / det, (-m.b * x + m.a * y) / det]
}

/** Position de la tranche : décalage (glissement, levée) et rotation autour de la verticale passant par `pivot`. */
export interface PoseTranche { pivot: THREE.Vector3; lacet: number; decalage: THREE.Vector3 }

/** Applique la pose de la tranche à un point du navire au repos. */
export function deplacer(p: PoseTranche, point: THREE.Vector3, sortie = new THREE.Vector3()): THREE.Vector3 {
  const dx = point.x - p.pivot.x
  const dz = point.z - p.pivot.z
  const c = Math.cos(p.lacet)
  const s = Math.sin(p.lacet)
  return sortie.set(p.pivot.x + c * dx + s * dz + p.decalage.x, point.y + p.decalage.y, p.pivot.z - s * dx + c * dz + p.decalage.z)
}

/**
 * Lacet de la tranche en vue de dessus pour que le plan apparaisse comme dans le 2D, la caméra gardant son azimut :
 * la direction du plan « x + » (vers tribord, +Z au repos) doit tomber sur la direction écran de M·(1, 0).
 */
export function lacetFinal(m: Matrice2D, azimut: number): number {
  return plusCourt(0, azimut + Math.atan2(m.a, m.b))
}

export interface Ecran {
  largeur: number
  hauteur: number
  /** Champ vertical de la caméra, en degrés. */
  fov: number
  /** Décalage de vue (PerspectiveCamera.setViewOffset), en pixels : le centre optique est en (L/2 − x, H/2 − y). */
  decalageX: number
  decalageY: number
}

/**
 * Pose de caméra (vue de dessus) qui montre la tranche, déplacée selon `tranche`, exactement comme le plan 2D :
 * le point du plan qui tombe au centre optique est sous la caméra, et un mètre y mesure autant de pixels qu'en 2D.
 */
export function poseSurPlan(m: Matrice2D, r: ReperePlan, ecran: Ecran, hauteurPlan: number, tranche: PoseTranche, azimut: number): PoseCamera {
  const pixelsParMetre = r.S * Math.hypot(m.a, m.b)
  const distance = ecran.hauteur / (2 * Math.tan(THREE.MathUtils.degToRad(ecran.fov / 2)) * pixelsParMetre)
  const [px, py] = inverser(m, ecran.largeur / 2 - ecran.decalageX, ecran.hauteur / 2 - ecran.decalageY)
  const cible = deplacer(tranche, planVersMonde(r, px, py, hauteurPlan))
  return { cible, rayon: distance, polaire: 0, azimut }
}

/**
 * Chorégraphie en fonction de la progression u (0 : tranche dans le navire, vue 3D ; 1 : tranche en vue de dessus, cadrée
 * comme le plan 2D). Le chemin inverse rejoue la même courbe à l'envers : on peut l'interrompre et repartir à tout instant.
 */
export function choregraphie(u: number) {
  return {
    /** Le tiroir glisse hors du navire, sur le côté tourné vers la caméra. */
    glisse: entreeSortie(phase(u, 0, 0.4)),
    /** Il monte au-dessus du navire… */
    levee: entreeSortie(phase(u, 0.16, 0.66)),
    /** …et pivote pour se présenter comme le plan 2D. */
    pivot: entreeSortie(phase(u, 0.3, 0.82)),
    /** La caméra le suit jusqu'à la vue de dessus (elle attend, au tout début, que le plan 2D soit en place). */
    camera: entreeSortie(phase(u, 0.12, 1)),
    /** La tranche de la maquette laisse place à l'image du plan. */
    plan: doux(phase(u, 0.5, 0.76)),
    /** Le décor (mer, ciel, reste du navire) s'efface : il reste le fond de la page, comme en 2D. */
    voile: doux(phase(u, 0.66, 0.94)),
  }
}

/** Léger recul de la caméra à mi-chemin, pour voir le tiroir sortir puis monter. */
export const recul = (k: number) => 1 + 0.14 * Math.sin(Math.PI * k)
