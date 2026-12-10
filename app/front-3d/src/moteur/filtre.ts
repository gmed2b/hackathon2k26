import { Aleatoire } from './aleatoire'
import { angleNormalise, type IndexPlan } from './geometrie'

/**
 * Filtre particulaire de repérage à bord.
 *
 * Chaque particule est une hypothèse complète : position (x, y), niveau, décalage de cap φ
 * entre le repère des capteurs du téléphone et le plan, et facteur d'échelle de la foulée k.
 * Les déplacements (pas détectés ou odométrie ARKit) arrivent dans le repère des capteurs :
 * horizontal, sens trigonométrique, orientation arbitraire. Le plan (murs, portes, couloirs)
 * élimine les hypothèses impossibles : c'est le recalage sur carte (« map matching »).
 *
 * Changement de repère : un vecteur (du, dv) des capteurs devient sur le plan
 *   x =  cos φ·du − sin φ·dv
 *   y = −(sin φ·du + cos φ·dv)     (y du plan vers le sud)
 * et un cap α des capteurs devient le cap −(φ + α) sur le plan.
 */

const DEG = Math.PI / 180

export interface Estimation {
  x: number
  y: number
  niveau: string
  /** Rayon contenant ~95 % des hypothèses (m). */
  rayon: number
  /** Décalage de cap moyen (rad) et sa dispersion. */
  phi: number
  dispersionPhi: number
  facteurFoulee: number
  confiance: 'bonne' | 'moyenne' | 'faible'
  /** Part du poids sur le niveau retenu (0 à 1). */
  certitudeNiveau: number
}

export interface OptionsFiltre {
  particules?: number
  graine?: number
}

const SIGMA_CHEMIN: Record<string, number> = { couloir: 1.5, escalier: 1.2, ascenseur: 1.0, hall: 2.6 }
const SIGMA_PIECE = 4.0

export class FiltreParticules {
  readonly n: number
  readonly x: Float64Array
  readonly y: Float64Array
  readonly phi: Float64Array
  readonly k: Float64Array
  readonly w: Float64Array
  readonly niv: Int8Array
  private esp: Int32Array
  private alea: Aleatoire
  private niveaux: string[]
  private espacesIds: string[]
  private espaceIndex = new Map<string, number>()
  private tmp: { x: Float64Array; y: Float64Array; phi: Float64Array; k: Float64Array; niv: Int8Array; esp: Int32Array }
  initialise = false
  /** Indice de direction attendue (cap du plan) pour les premiers pas, si le cap initial est inconnu. */
  private attente: { cap: (x: number, y: number, niveau: string) => number | null; pas: number } | null = null
  /** Nombre de fois où toutes les hypothèses ont été éliminées (perte de repère). */
  pertes = 0

  constructor(private index: IndexPlan, opt: OptionsFiltre = {}) {
    this.n = opt.particules ?? 800
    this.alea = new Aleatoire(opt.graine ?? 1)
    const f = () => new Float64Array(this.n)
    this.x = f()
    this.y = f()
    this.phi = f()
    this.k = f()
    this.w = f()
    this.niv = new Int8Array(this.n)
    this.esp = new Int32Array(this.n)
    this.tmp = { x: f(), y: f(), phi: f(), k: f(), niv: new Int8Array(this.n), esp: new Int32Array(this.n) }
    this.niveaux = index.plan.niveaux.map((n) => n.id)
    this.espacesIds = index.plan.espaces.map((e) => e.id)
    this.espacesIds.forEach((id, i) => this.espaceIndex.set(id, i))
  }

  private indexEspace(niveau: number, x: number, y: number): number {
    const e = this.index.espaceEn(this.niveaux[niveau], x, y)
    return e ? this.espaceIndex.get(e.id)! : -1
  }

  /**
   * Point de départ connu (QR code scanné) : nuage autour du point.
   * @param capConnu cap du plan vers lequel l'utilisateur regarde, et son incertitude ; null si inconnu.
   * @param alpha cap actuel dans le repère des capteurs.
   */
  initialiser(x: number, y: number, niveau: string, alpha: number, capConnu: { cap: number; sigma: number } | null, sigmaPos = 0.8) {
    const nv = Math.max(0, this.niveaux.indexOf(niveau))
    for (let i = 0; i < this.n; i++) {
      this.x[i] = this.alea.gauss(x, sigmaPos)
      this.y[i] = this.alea.gauss(y, sigmaPos)
      this.niv[i] = nv
      // 75 % autour du cap annoncé, 25 % au hasard pour se rattraper si l'annonce est fausse
      if (capConnu && i < this.n * 0.75) this.phi[i] = -this.alea.gauss(capConnu.cap, capConnu.sigma) - alpha
      else this.phi[i] = this.alea.uniforme() * 2 * Math.PI
      this.k[i] = Math.min(1.35, Math.max(0.7, this.alea.gauss(1, 0.1)))
      this.w[i] = 1 / this.n
      this.esp[i] = this.indexEspace(nv, this.x[i], this.y[i])
    }
    this.initialise = true
    this.attente = null
  }

  /**
   * Indique la direction (cap du plan) que l'utilisateur va probablement prendre là où il est,
   * pour les premiers pas : en pratique, celle de l'itinéraire qu'il suit.
   */
  attendreDirection(cap: (x: number, y: number, niveau: string) => number | null, pas = 8) {
    this.attente = { cap, pas }
  }

  /** Un pas détecté : cap de marche α (repère capteurs) et longueur estimée. */
  pas(alpha: number, longueur: number) {
    if (!this.initialise) return
    for (let i = 0; i < this.n; i++) {
      const a = alpha + this.alea.gauss(0, 4 * DEG)
      const l = longueur * this.k[i] * (1 + this.alea.gauss(0, 0.07))
      this.phi[i] += this.alea.gauss(0, 0.5 * DEG)
      this.deplacerParticule(i, l * Math.cos(a), l * Math.sin(a))
    }
    this.apresDeplacement()
  }

  /** Odométrie visuelle-inertielle (ARKit) : petit déplacement mesuré dans le repère capteurs. */
  deplacement(du: number, dv: number) {
    if (!this.initialise) return
    const l = Math.hypot(du, dv)
    if (l < 0.02) return
    for (let i = 0; i < this.n; i++) {
      const e = 1 + this.alea.gauss(0, 0.03)
      const r = this.alea.gauss(0, 0.6 * DEG)
      const c = Math.cos(r)
      const s = Math.sin(r)
      this.phi[i] += this.alea.gauss(0, 0.05 * DEG)
      this.deplacerParticule(i, e * (c * du - s * dv) + this.alea.gauss(0, 0.02), e * (s * du + c * dv) + this.alea.gauss(0, 0.02))
    }
    this.apresDeplacement()
  }

  private deplacerParticule(i: number, du: number, dv: number) {
    const p = this.phi[i]
    const c = Math.cos(p)
    const s = Math.sin(p)
    const dx = c * du - s * dv
    const dy = -(s * du + c * dv)
    const x0 = this.x[i]
    const y0 = this.y[i]
    const x1 = x0 + dx
    const y1 = y0 + dy
    this.x[i] = x1
    this.y[i] = y1
    const niveau = this.niveaux[this.niv[i]]
    const avant = this.esp[i]
    const apres = this.indexEspace(this.niv[i], x1, y1)
    this.esp[i] = apres
    let w = this.w[i]
    if (apres < 0) {
      w *= 0.01 // hors du plan
    } else {
      if (avant >= 0 && avant !== apres && !this.index.passagePossible(this.espacesIds[avant], this.espacesIds[apres], (x0 + x1) / 2, (y0 + y1) / 2)) {
        w *= 0.03 // traverse un mur
      }
      const type = this.index.espaces.get(this.espacesIds[apres])!.type
      const sigma = SIGMA_CHEMIN[type] ?? SIGMA_PIECE
      const d = this.index.distanceCheminement(niveau, x1, y1).d
      w *= Math.exp((-d * d) / (2 * sigma * sigma))
    }
    if (this.attente) {
      const attendu = this.attente.cap(x0, y0, niveau)
      if (attendu !== null) w *= Math.exp(1.2 * (Math.cos(angleNormalise(Math.atan2(dy, dx) - attendu)) - 1))
    }
    this.w[i] = w
  }

  private apresDeplacement() {
    if (this.attente && --this.attente.pas <= 0) this.attente = null
    this.normaliser()
  }

  private normaliser() {
    let somme = 0
    for (let i = 0; i < this.n; i++) somme += this.w[i]
    if (!(somme > 1e-250)) {
      // Toutes les hypothèses sont éliminées : on rouvre le nuage autour de la dernière estimation.
      this.pertes++
      const e = this.estimationBrute()
      for (let i = 0; i < this.n; i++) {
        this.x[i] = this.alea.gauss(e.x, 3)
        this.y[i] = this.alea.gauss(e.y, 3)
        this.w[i] = 1 / this.n
        this.esp[i] = this.indexEspace(this.niv[i], this.x[i], this.y[i])
      }
      return
    }
    let carres = 0
    for (let i = 0; i < this.n; i++) {
      this.w[i] /= somme
      carres += this.w[i] * this.w[i]
    }
    if (1 / carres < this.n * 0.5) this.reechantillonner()
  }

  /** Rééchantillonnage systématique, avec un léger bruit pour garder de la diversité. */
  private reechantillonner() {
    const t = this.tmp
    const pasR = 1 / this.n
    let u = this.alea.uniforme() * pasR
    let c = this.w[0]
    let j = 0
    for (let i = 0; i < this.n; i++) {
      while (u > c && j < this.n - 1) c += this.w[++j]
      t.x[i] = this.x[j] + this.alea.gauss(0, 0.08)
      t.y[i] = this.y[j] + this.alea.gauss(0, 0.08)
      t.phi[i] = this.phi[j] + this.alea.gauss(0, 0.8 * DEG)
      t.k[i] = Math.min(1.4, Math.max(0.65, this.k[j] + this.alea.gauss(0, 0.01)))
      t.niv[i] = this.niv[j]
      t.esp[i] = this.esp[j]
      u += pasR
    }
    this.x.set(t.x)
    this.y.set(t.y)
    this.phi.set(t.phi)
    this.k.set(t.k)
    this.niv.set(t.niv)
    this.esp.set(t.esp)
    this.w.fill(pasR)
  }

  /**
   * Changement d'étage détecté (baromètre ou ARKit). Chaque hypothèse emprunte l'escalier
   * ou l'ascenseur le plus proche d'elle : le filtre déduit lequel a été pris.
   */
  changerNiveau(cible: string) {
    const ic = this.niveaux.indexOf(cible)
    if (ic < 0 || !this.initialise) return
    const ordre = (id: string) => this.index.plan.niveaux.find((n) => n.id === id)!.ordre
    for (let i = 0; i < this.n; i++) {
      let garde = 0
      while (this.niv[i] !== ic && garde++ < 6) {
        const actuel = this.niveaux[this.niv[i]]
        const sens = Math.sign(ordre(cible) - ordre(actuel))
        let meilleur: { x: number; y: number; niveau: string; d: number } | null = null
        for (const l of this.index.verticales) {
          const a = this.index.noeuds.get(l.de)!
          const b = this.index.noeuds.get(l.a)!
          for (const [depart, arrivee] of [[a, b], [b, a]]) {
            if (depart.niveau !== actuel || Math.sign(ordre(arrivee.niveau) - ordre(actuel)) !== sens) continue
            const d = Math.hypot(depart.x - this.x[i], depart.y - this.y[i])
            if (!meilleur || d < meilleur.d) meilleur = { x: arrivee.x, y: arrivee.y, niveau: arrivee.niveau, d }
          }
        }
        if (!meilleur) break
        this.w[i] *= Math.exp((-meilleur.d * meilleur.d) / (2 * 6 * 6))
        this.x[i] = this.alea.gauss(meilleur.x, 0.7)
        this.y[i] = this.alea.gauss(meilleur.y, 0.7)
        this.niv[i] = this.niveaux.indexOf(meilleur.niveau)
        this.esp[i] = this.indexEspace(this.niv[i], this.x[i], this.y[i])
      }
    }
    this.normaliser()
  }

  private estimationBrute() {
    let x = 0
    let y = 0
    let s = 0
    for (let i = 0; i < this.n; i++) {
      x += this.w[i] * this.x[i]
      y += this.w[i] * this.y[i]
      s += this.w[i]
    }
    return { x: x / (s || 1), y: y / (s || 1) }
  }

  estimation(): Estimation | null {
    if (!this.initialise) return null
    const parNiveau = new Float64Array(this.niveaux.length)
    for (let i = 0; i < this.n; i++) parNiveau[this.niv[i]] += this.w[i]
    let nv = 0
    for (let i = 1; i < parNiveau.length; i++) if (parNiveau[i] > parNiveau[nv]) nv = i
    let s = 0
    let x = 0
    let y = 0
    let cs = 0
    let sn = 0
    let k = 0
    for (let i = 0; i < this.n; i++) {
      if (this.niv[i] !== nv) continue
      const w = this.w[i]
      s += w
      x += w * this.x[i]
      y += w * this.y[i]
      cs += w * Math.cos(this.phi[i])
      sn += w * Math.sin(this.phi[i])
      k += w * this.k[i]
    }
    x /= s
    y /= s
    let v = 0
    for (let i = 0; i < this.n; i++) {
      if (this.niv[i] !== nv) continue
      v += this.w[i] * ((this.x[i] - x) ** 2 + (this.y[i] - y) ** 2)
    }
    const rayon = 2 * Math.sqrt(v / s)
    const r = Math.hypot(cs, sn) / s
    return {
      x,
      y,
      niveau: this.niveaux[nv],
      rayon,
      phi: Math.atan2(sn, cs),
      dispersionPhi: Math.sqrt(Math.max(0, -2 * Math.log(Math.max(r, 1e-9)))),
      facteurFoulee: k / s,
      confiance: rayon < 2.5 ? 'bonne' : rayon < 6 ? 'moyenne' : 'faible',
      certitudeNiveau: parNiveau[nv],
    }
  }

  /** Cap de l'utilisateur sur le plan, à partir de son cap dans le repère des capteurs. */
  capSurPlan(alpha: number, phi: number): number {
    return angleNormalise(-(phi + alpha))
  }

  niveauDeParticule(i: number): string {
    return this.niveaux[this.niv[i]]
  }
}
