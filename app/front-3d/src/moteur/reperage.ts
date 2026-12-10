import type { Plan, Repere } from '../plan/types'
import type { MessageHote } from '../pont/messages'
import { DetecteurEtage } from './etage'
import { poseCameraSurPlan } from './guidage-ar'
import { FiltreParticules, type Estimation } from './filtre'
import { IndexPlan } from './geometrie'

export type EtatReperage = 'attente-qr' | 'suivi' | 'incertain'

export type EvenementReperage =
  | { type: 'qr'; repere: Repere }
  | { type: 'qr-inconnu'; contenu: string }
  | { type: 'etage'; niveau: string; precedent: string | null }
  | { type: 'position'; estimation: Estimation }

/**
 * Orchestration du repérage : reçoit les messages des capteurs, alimente le filtre
 * particulaire et le détecteur d'étage, choisit la meilleure source de déplacement
 * (ARKit si son suivi est bon, sinon les pas), et publie la position estimée.
 */
export class Reperage {
  readonly index: IndexPlan
  readonly filtre: FiltreParticules
  readonly etage: DetecteurEtage
  /** Cap actuel de l'appareil dans le repère capteurs (rad). */
  alpha = 0
  derniereAltitude: number | null = null
  sourceAltitude: 'barometre' | 'ar' | null = null
  suiviAr: 'normal' | 'limite' | 'indisponible' = 'indisponible'
  private dernierDeplacementAr = -Infinity
  pasTotal = 0
  fouleeCalibree: number | null = null
  estimation: Estimation | null = null
  /** Cap attendu au départ (cap du plan), fourni par l'itinéraire en cours. */
  capDepart: ((x: number, y: number, niveau: string) => number | null) | null = null
  private ecouteurs = new Set<(e: EvenementReperage) => void>()

  constructor(readonly plan: Plan, opt: { particules?: number; graine?: number } = {}) {
    this.index = new IndexPlan(plan)
    this.filtre = new FiltreParticules(this.index, opt)
    this.etage = new DetecteurEtage(plan)
  }

  get etat(): EtatReperage {
    if (!this.estimation) return 'attente-qr'
    return this.estimation.confiance === 'faible' ? 'incertain' : 'suivi'
  }

  ecouter(f: (e: EvenementReperage) => void) {
    this.ecouteurs.add(f)
    return () => this.ecouteurs.delete(f)
  }

  private emettre(e: EvenementReperage) {
    for (const f of this.ecouteurs) f(e)
  }

  trouverRepere(contenu: string): Repere | null {
    const exact = this.plan.reperes.find((r) => r.contenu === contenu)
    if (exact) return exact
    // Tolère un QR qui ne contient que l'identifiant, ou une URL avec paramètres
    const id = contenu.split(/[/?#]/).filter(Boolean).find((p) => this.plan.reperes.some((r) => r.id === p))
    return id ? this.plan.reperes.find((r) => r.id === id) ?? null : null
  }

  /**
   * Recale la position sur un repère connu (QR code scanné ou point choisi sur la carte).
   * @param capMesure cap du plan mesuré (pose du QR, écran AR) ; à défaut, on suppose que la
   *   personne fait face au panneau (orientation + π), à 25° près.
   */
  caler(r: Pick<Repere, 'x' | 'y' | 'niveau' | 'orientation'>, sigma = 0.8, capMesure?: { cap: number; sigma: number }) {
    const cap = capMesure ?? (r.orientation != null ? { cap: r.orientation + Math.PI, sigma: (25 * Math.PI) / 180 } : null)
    this.filtre.initialiser(r.x, r.y, r.niveau, this.alpha, cap, sigma)
    this.etage.caler(r.niveau, this.derniereAltitude)
    if (cap === null && this.capDepart) this.filtre.attendreDirection(this.capDepart, 8)
    this.publier()
  }

  recevoir(m: MessageHote) {
    switch (m.t) {
      case 'cap':
        this.alpha = m.cap
        break
      case 'qr': {
        const r = this.trouverRepere(m.contenu)
        if (!r) {
          this.emettre({ type: 'qr-inconnu', contenu: m.contenu })
          break
        }
        // Avec la pose mesurée par la caméra, on sait où l'on est devant le panneau
        const p = poseCameraSurPlan(r, m.pose)
        this.caler({ x: p.x, y: p.y, niveau: r.niveau, orientation: r.orientation }, p.sigma, p.cap !== null && p.sigmaCap !== null ? { cap: p.cap, sigma: p.sigmaCap } : undefined)
        this.emettre({ type: 'qr', repere: r })
        break
      }
      case 'pas': {
        this.pasTotal++
        this.alpha = m.cap
        // ARKit mesure mieux le déplacement : on n'utilise les pas que s'il ne suit plus
        if (this.suiviAr === 'normal' && m.ts - this.dernierDeplacementAr < 1500) break
        // Dans un escalier, les pas avancent peu à l'horizontale
        const longueur = this.etage.enMouvementVertical ? m.longueur * 0.12 : m.longueur
        this.filtre.pas(m.cap, longueur)
        this.publier()
        break
      }
      case 'deplacement':
        if (this.suiviAr !== 'normal') break
        this.dernierDeplacementAr = m.ts
        this.filtre.deplacement(m.du, m.dv)
        this.publier()
        break
      case 'altitude': {
        // Le baromètre est prioritaire : il marche même quand la caméra est masquée
        if (m.source === 'ar' && this.sourceAltitude === 'barometre') break
        if (this.sourceAltitude !== m.source) {
          this.sourceAltitude = m.source
          if (this.estimation) this.etage.caler(this.estimation.niveau, m.relative)
        }
        this.derniereAltitude = m.relative
        const precedent = this.etage.niveau
        const nouveau = this.etage.mesure(m.ts, m.relative)
        if (nouveau && this.filtre.initialise) {
          this.filtre.changerNiveau(nouveau)
          this.emettre({ type: 'etage', niveau: nouveau, precedent })
          this.publier()
        }
        break
      }
      case 'suivi-ar':
        this.suiviAr = m.etat
        break
      case 'foulee':
        this.fouleeCalibree = m.longueur
        break
      default:
        break
    }
  }

  private publier() {
    this.estimation = this.filtre.estimation()
    if (this.estimation) this.emettre({ type: 'position', estimation: this.estimation })
  }

  /** Cap de l'utilisateur sur le plan (rad), ou null tant que le cap n'est pas déterminé. */
  capPlan(): number | null {
    if (!this.estimation || this.estimation.dispersionPhi > 0.9) return null
    return this.filtre.capSurPlan(this.alpha, this.estimation.phi)
  }
}
