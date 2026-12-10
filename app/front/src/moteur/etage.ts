import type { Plan } from '../plan/types'

/**
 * Détection automatique de l'étage à partir de l'altitude relative (baromètre ou ARKit).
 *
 * Le baromètre mesure des variations d'altitude au décimètre près, mais il dérive avec la
 * météo (≈ 8 m pour 1 hPa) et, sur un navire, il voit la houle. D'où :
 *  - une référence posée à chaque QR code scanné (étage connu) ;
 *  - une médiane glissante contre les à-coups (portes, ventilation, roulis) ;
 *  - une hystérésis : le nouvel étage doit être stable un moment avant d'être adopté ;
 *  - un recalage lent de la référence tant que l'on reste au même étage.
 */
export interface OptionsEtage {
  /** Durée pendant laquelle un nouvel étage doit être cohérent avant d'être adopté (ms). */
  stabilite?: number
  /** Fenêtre de la médiane glissante (ms). */
  fenetre?: number
  /** Part de la hauteur d'étage tolérée comme écart (0 à 0,5). */
  tolerance?: number
}

export class DetecteurEtage {
  private echantillons: { t: number; a: number }[] = []
  private reference: { altitude: number; niveau: string } | null = null
  private candidat: { niveau: string; depuis: number } | null = null
  niveau: string | null = null
  /** Altitude filtrée relative à la référence (m), pour l'affichage. */
  altitudeFiltree = 0
  /** Vitesse verticale (m/s) sur les 2 dernières secondes : escalier ou ascenseur en cours. */
  vitesseVerticale = 0
  private readonly niveaux: { id: string; altitude: number }[]

  constructor(plan: Plan, private opt: OptionsEtage = {}) {
    this.niveaux = plan.niveaux.map((n) => ({ id: n.id, altitude: n.altitude })).sort((a, b) => a.altitude - b.altitude)
  }

  /** Étage connu avec certitude (QR code) : on y recale la référence. */
  caler(niveau: string, altitudeCapteur: number | null) {
    this.niveau = niveau
    this.candidat = null
    const a = altitudeCapteur ?? this.derniere()
    if (a !== null) this.reference = { altitude: a - this.altitudeNiveau(niveau), niveau }
  }

  private derniere(): number | null {
    return this.echantillons.length ? this.echantillons[this.echantillons.length - 1].a : null
  }

  private altitudeNiveau(id: string): number {
    return this.niveaux.find((n) => n.id === id)?.altitude ?? 0
  }

  /** Nouvelle mesure d'altitude relative (m). Renvoie le nouvel étage s'il vient de changer. */
  mesure(t: number, altitude: number): string | null {
    const fenetre = this.opt.fenetre ?? 2500
    this.echantillons.push({ t, a: altitude })
    while (this.echantillons.length && this.echantillons[0].t < t - fenetre) this.echantillons.shift()
    if (!this.reference) {
      this.reference = { altitude: altitude - (this.niveau ? this.altitudeNiveau(this.niveau) : 0), niveau: this.niveau ?? this.niveaux[0].id }
    }
    this.vitesseVerticale = this.pente(t - 2000)
    const tri = this.echantillons.map((e) => e.a).sort((a, b) => a - b)
    const mediane = tri[Math.floor(tri.length / 2)]
    const hauteur = mediane - this.reference.altitude
    this.altitudeFiltree = hauteur

    let plusProche = this.niveaux[0]
    for (const n of this.niveaux) if (Math.abs(n.altitude - hauteur) < Math.abs(plusProche.altitude - hauteur)) plusProche = n
    const ecart = Math.abs(plusProche.altitude - hauteur)
    const hauteurEtage = this.hauteurEtageAutour(plusProche.id)
    const tolerance = (this.opt.tolerance ?? 0.3) * hauteurEtage

    if (plusProche.id === this.niveau) {
      this.candidat = null
      // Recalage lent contre la dérive météo, seulement quand on est bien à l'étage
      if (ecart < tolerance) this.reference.altitude += (hauteur - plusProche.altitude) * 0.002
      return null
    }
    if (ecart > tolerance) {
      this.candidat = null // entre deux étages (dans l'escalier)
      return null
    }
    if (!this.candidat || this.candidat.niveau !== plusProche.id) {
      this.candidat = { niveau: plusProche.id, depuis: t }
      return null
    }
    if (t - this.candidat.depuis >= (this.opt.stabilite ?? 1200)) {
      this.niveau = plusProche.id
      this.candidat = null
      return this.niveau
    }
    return null
  }

  /** En train de changer d'étage (montée ou descente sensible). */
  get enMouvementVertical(): boolean {
    return Math.abs(this.vitesseVerticale) > 0.12
  }

  /** Pente (m/s) par moindres carrés sur les échantillons postérieurs à `depuis`. */
  private pente(depuis: number): number {
    const e = this.echantillons.filter((x) => x.t >= depuis)
    if (e.length < 4) return 0
    const mt = e.reduce((s, x) => s + x.t, 0) / e.length
    const ma = e.reduce((s, x) => s + x.a, 0) / e.length
    let num = 0
    let den = 0
    for (const x of e) {
      num += (x.t - mt) * (x.a - ma)
      den += (x.t - mt) ** 2
    }
    return den ? (num / den) * 1000 : 0
  }

  private hauteurEtageAutour(id: string): number {
    const i = this.niveaux.findIndex((n) => n.id === id)
    const voisins = [this.niveaux[i - 1], this.niveaux[i + 1]].filter(Boolean)
    if (!voisins.length) return 3
    return Math.min(...voisins.map((v) => Math.abs(v.altitude - this.niveaux[i].altitude)))
  }
}
