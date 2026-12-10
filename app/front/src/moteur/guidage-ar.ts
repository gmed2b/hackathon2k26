import type { Lieu, Plan, Repere } from '../plan/types'
import type { DonneesGuidageAr, PoseQr } from '../pont/messages'
import { angleNormalise } from './geometrie'
import type { Itineraire } from './itineraire'

/**
 * Guidage en réalité augmentée, côté module web.
 *
 * L'écran AR de l'hôte (ARKit) suit la caméra au centimètre, mais dans son propre repère.
 * Pour dessiner l'itinéraire au sol, il doit relier ce repère au plan : il lui faut donc le
 * plan lui-même (itinéraire, repères QR, niveaux, espaces) et une idée de l'orientation des
 * murs. Ce fichier prépare ces données, et convertit la pose d'un QR code en position sur le plan.
 */

/**
 * Orientation dominante des murs (rad, à 90° près) : moyenne circulaire des directions des
 * côtés des espaces, pondérées par leur longueur, sur 4 × l'angle (un mur à 0°, 90°, 180° ou
 * 270° compte pareil). Null si le plan n'est pas assez « à angles droits » pour s'en servir.
 */
export function orientationMurs(plan: Plan, seuil = 0.6): number | null {
  let c = 0
  let s = 0
  let total = 0
  for (const e of plan.espaces) {
    const p = e.polygone
    for (let i = 0; i < p.length; i++) {
      const [ax, ay] = p[i]
      const [bx, by] = p[(i + 1) % p.length]
      const l = Math.hypot(bx - ax, by - ay)
      if (l < 0.3) continue
      const a = Math.atan2(by - ay, bx - ax)
      c += l * Math.cos(4 * a)
      s += l * Math.sin(4 * a)
      total += l
    }
  }
  if (total === 0 || Math.hypot(c, s) / total < seuil) return null
  return Math.atan2(s, c) / 4
}

/** Itinéraire découpé en lignes, une par passage sur un niveau (les escaliers coupent la ligne). */
export function traceParNiveau(it: Itineraire): DonneesGuidageAr['trace'] {
  const trace: DonneesGuidageAr['trace'] = []
  let courant: DonneesGuidageAr['trace'][number] | null = null
  for (const t of it.troncons) {
    if (t.liaison.mode !== 'marche' || t.de.niveau !== t.a.niveau) {
      courant = null
      continue
    }
    if (!courant || courant.niveau !== t.de.niveau) {
      courant = { niveau: t.de.niveau, points: [[t.de.x, t.de.y]] }
      trace.push(courant)
    }
    courant.points.push([t.a.x, t.a.y])
  }
  return trace
}

/** Tout ce que l'écran AR doit savoir pour guider jusqu'à la destination. */
export function donneesGuidage(plan: Plan, it: Itineraire, destination: Lieu, nomAffiche: string): DonneesGuidageAr {
  const noeud = plan.noeuds.find((n) => n.id === destination.noeud)!
  const trace = traceParNiveau(it)
  const niveaux = new Set([...trace.map((t) => t.niveau), noeud.niveau])
  return {
    destination: { nom: nomAffiche, x: noeud.x, y: noeud.y, niveau: noeud.niveau },
    trace,
    reperes: plan.reperes
      .filter((r) => r.type === 'qr')
      .map((r) => ({ id: r.id, contenu: r.contenu, x: r.x, y: r.y, niveau: r.niveau, orientation: r.orientation ?? null, taille: r.taille ?? null })),
    niveaux: plan.niveaux.map((n) => ({ id: n.id, nom: n.nom, altitude: n.altitude })),
    espaces: plan.espaces.filter((e) => niveaux.has(e.niveau)).map((e) => ({ niveau: e.niveau, polygone: e.polygone })),
    manhattan: orientationMurs(plan),
  }
}

/**
 * Position et cap de la caméra sur le plan, d'après la pose d'un QR code mesurée par l'hôte.
 * - Taille du QR connue et orientation du panneau connue : position à quelques centimètres près
 *   et cap à quelques degrés près.
 * - Taille connue mais pas l'orientation : on sait seulement à quelle distance du panneau on est.
 * - Rien de connu : position du panneau, à un mètre près environ.
 * Le plan et ARKit tournent dans le même sens vu de dessus (x vers l'avant, y vers la droite).
 */
export function poseCameraSurPlan(r: Pick<Repere, 'x' | 'y' | 'orientation' | 'taille'>, pose: PoseQr | undefined) {
  const s = r.taille ?? 0
  if (!pose || !(s > 0)) return { x: r.x, y: r.y, cap: null, sigma: 0.8, sigmaCap: null }
  const devant = pose.devant * s
  const lateral = pose.lateral * s
  const distance = Math.hypot(devant, lateral)
  if (r.orientation == null) return { x: r.x, y: r.y, cap: null, sigma: Math.max(0.4, distance), sigmaCap: null }
  const o = r.orientation
  // Droite d'une personne qui fait face au panneau : cap (o + π) + π/2 = o − π/2
  return {
    x: r.x + devant * Math.cos(o) + lateral * Math.cos(o - Math.PI / 2),
    y: r.y + devant * Math.sin(o) + lateral * Math.sin(o - Math.PI / 2),
    cap: angleNormalise(o + Math.PI + pose.angle),
    sigma: Math.max(0.15, 0.05 + 0.04 * distance),
    sigmaCap: (4 * Math.PI) / 180,
  }
}
