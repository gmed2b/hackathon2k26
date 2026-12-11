import * as THREE from 'three'

/**
 * Mouvements de caméra de la maquette : ressort critique (aucun dépassement, interrompable, la vitesse est
 * conservée quand la cible change en route) et pose sphérique de la caméra autour de sa cible.
 * Fonctions pures, testées unitairement (tests/unit/maquette-camera.test.ts).
 */

/**
 * Un pas de ressort critique (« smooth damp », Game Programming Gems 4, 1.10) : `x` suit `cible` en `lissage`
 * secondes environ, sans osciller. Renvoie la nouvelle position et la nouvelle vitesse. Stable quel que soit `dt`.
 */
export function ressort(x: number, v: number, cible: number, lissage: number, dt: number): [number, number] {
  const omega = 2 / Math.max(1e-4, lissage)
  const k = omega * dt
  const amorti = 1 / (1 + k + 0.48 * k * k + 0.235 * k * k * k)
  const ecart = x - cible
  const t = (v + omega * ecart) * dt
  const v2 = (v - omega * t) * amorti
  return [cible + (ecart + t) * amorti, v2]
}

/** Angle `cible` ramené à moins d'un demi-tour de `depuis` (rotation par le plus court chemin). */
export function plusCourt(depuis: number, cible: number): number {
  let d = (cible - depuis) % (2 * Math.PI)
  if (d > Math.PI) d -= 2 * Math.PI
  if (d < -Math.PI) d += 2 * Math.PI
  return depuis + d
}

/** Pose de la caméra : point regardé, distance, angle depuis la verticale (0 = vue de dessus), azimut (0 = côté +Z). */
export interface PoseCamera {
  cible: THREE.Vector3
  rayon: number
  polaire: number
  azimut: number
}

export const clonerPose = (p: PoseCamera): PoseCamera => ({ ...p, cible: p.cible.clone() })

/** Pose de la caméra telle qu'OrbitControls la voit (position autour de la cible). */
export function poseDepuis(camera: THREE.Camera, cible: THREE.Vector3): PoseCamera {
  const s = new THREE.Spherical().setFromVector3(camera.position.clone().sub(cible))
  return { cible: cible.clone(), rayon: s.radius, polaire: s.phi, azimut: s.theta }
}

const AXE_Y = new THREE.Vector3(0, 1, 0)
const AXE_X = new THREE.Vector3(1, 0, 0)
const qa = new THREE.Quaternion()
const qb = new THREE.Quaternion()

/**
 * Place la caméra selon la pose. L'orientation est celle que donne OrbitControls (regard vers la cible, verticale
 * vers le haut) mais reste définie en vue de dessus : le haut de l'écran est alors la direction où l'on regardait.
 */
export function appliquerPose(camera: THREE.Camera, p: PoseCamera) {
  const sp = Math.sin(p.polaire)
  camera.position.set(
    p.cible.x + p.rayon * sp * Math.sin(p.azimut),
    p.cible.y + p.rayon * Math.cos(p.polaire),
    p.cible.z + p.rayon * sp * Math.cos(p.azimut),
  )
  camera.quaternion.copy(qa.setFromAxisAngle(AXE_Y, p.azimut)).multiply(qb.setFromAxisAngle(AXE_X, p.polaire - Math.PI / 2))
  camera.updateMatrixWorld()
}

/** Interpolation de deux poses : cible en ligne droite, distance en échelle logarithmique (zoom régulier), angles. */
export function interpolerPose(a: PoseCamera, b: PoseCamera, k: number, sortie: PoseCamera): PoseCamera {
  sortie.cible.lerpVectors(a.cible, b.cible, k)
  sortie.rayon = Math.exp(Math.log(a.rayon) + (Math.log(b.rayon) - Math.log(a.rayon)) * k)
  sortie.polaire = a.polaire + (b.polaire - a.polaire) * k
  sortie.azimut = a.azimut + (plusCourt(a.azimut, b.azimut) - a.azimut) * k
  return sortie
}

/** Courbes d'animation. */
export const doux = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t))
export const entreeSortie = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
/** Sortie « expo » : démarre vite, se pose longuement (le tiroir qui glisse puis s'arrête). */
export const sortieExpo = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : 1 - Math.pow(2, -10 * t))
/** Portion [a, b] de la progression, ramenée à [0, 1]. */
export const phase = (u: number, a: number, b: number) => Math.min(1, Math.max(0, (u - a) / (b - a)))
