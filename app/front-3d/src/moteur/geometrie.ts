import type { Espace, Liaison, Noeud, Plan, Point } from '../plan/types'

export function dansPolygone(x: number, y: number, poly: Point[]): boolean {
  let dedans = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i]
    const [xj, yj] = poly[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) dedans = !dedans
  }
  return dedans
}

export function aire(poly: Point[]): number {
  let s = 0
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) s += (poly[j][0] + poly[i][0]) * (poly[j][1] - poly[i][1])
  return Math.abs(s / 2)
}

/** Distance d'un point à un segment, et position du projeté (t entre 0 et 1). */
export function distanceSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number) {
  const dx = bx - ax
  const dy = by - ay
  const l2 = dx * dx + dy * dy
  const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2))
  const qx = ax + t * dx
  const qy = ay + t * dy
  return { d: Math.hypot(px - qx, py - qy), t, x: qx, y: qy }
}

export function angleNormalise(a: number): number {
  return Math.atan2(Math.sin(a), Math.cos(a))
}

interface Segment {
  ax: number
  ay: number
  bx: number
  by: number
  liaison: Liaison
}

/**
 * Index géométrique d'un plan : espaces par niveau (du plus petit au plus grand, pour
 * gérer les espaces imbriqués), segments du graphe de circulation, passages entre espaces.
 */
export class IndexPlan {
  readonly noeuds = new Map<string, Noeud>()
  readonly espaces = new Map<string, Espace>()
  private espacesParNiveau = new Map<string, Espace[]>()
  private segmentsParNiveau = new Map<string, Segment[]>()
  /** Points de passage autorisés entre deux espaces : clé « a|b » triée. */
  private passages = new Map<string, Point[]>()
  readonly verticales: Liaison[]

  constructor(readonly plan: Plan) {
    for (const n of plan.noeuds) this.noeuds.set(n.id, n)
    for (const e of plan.espaces) this.espaces.set(e.id, e)
    for (const niv of plan.niveaux) {
      const liste = plan.espaces.filter((e) => e.niveau === niv.id).sort((a, b) => aire(a.polygone) - aire(b.polygone))
      this.espacesParNiveau.set(niv.id, liste)
      this.segmentsParNiveau.set(niv.id, [])
    }
    for (const l of plan.liaisons) {
      const a = this.noeuds.get(l.de)!
      const b = this.noeuds.get(l.a)!
      if (a.niveau !== b.niveau) continue
      this.segmentsParNiveau.get(a.niveau)!.push({ ax: a.x, ay: a.y, bx: b.x, by: b.y, liaison: l })
      if (a.espace !== b.espace) {
        const cle = [a.espace, b.espace].sort().join('|')
        const liste = this.passages.get(cle) ?? []
        liste.push([a.x, a.y], [b.x, b.y], [(a.x + b.x) / 2, (a.y + b.y) / 2])
        this.passages.set(cle, liste)
      }
    }
    this.verticales = plan.liaisons.filter((l) => this.noeuds.get(l.de)!.niveau !== this.noeuds.get(l.a)!.niveau)
  }

  /** Espace le plus petit qui contient le point, ou null hors du plan. */
  espaceEn(niveau: string, x: number, y: number): Espace | null {
    for (const e of this.espacesParNiveau.get(niveau) ?? []) if (dansPolygone(x, y, e.polygone)) return e
    return null
  }

  espacesDuNiveau(niveau: string): Espace[] {
    return this.espacesParNiveau.get(niveau) ?? []
  }

  /** Distance au cheminement le plus proche (le graphe de circulation) sur le niveau. */
  distanceCheminement(niveau: string, x: number, y: number) {
    let meilleur = { d: Infinity, x, y, liaison: null as Liaison | null, t: 0 }
    for (const s of this.segmentsParNiveau.get(niveau) ?? []) {
      const r = distanceSegment(x, y, s.ax, s.ay, s.bx, s.by)
      if (r.d < meilleur.d) meilleur = { d: r.d, x: r.x, y: r.y, liaison: s.liaison, t: r.t }
    }
    return meilleur
  }

  /** Le passage d'un espace à l'autre près de (x, y) est-il plausible (porte, palier, ouverture) ? */
  passagePossible(a: string, b: string, x: number, y: number, tolerance = 2.5): boolean {
    const points = this.passages.get([a, b].sort().join('|'))
    if (!points) return false
    return points.some(([px, py]) => Math.hypot(px - x, py - y) <= tolerance)
  }

  noeudLePlusProche(niveau: string, x: number, y: number, filtre?: (n: Noeud) => boolean): Noeud | null {
    let meilleur: Noeud | null = null
    let dmin = Infinity
    for (const n of this.noeuds.values()) {
      if (n.niveau !== niveau || (filtre && !filtre(n))) continue
      const d = Math.hypot(n.x - x, n.y - y)
      if (d < dmin) {
        dmin = d
        meilleur = n
      }
    }
    return meilleur
  }

  altitude(niveau: string): number {
    return this.plan.niveaux.find((n) => n.id === niveau)?.altitude ?? 0
  }
}
