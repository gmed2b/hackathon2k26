import type { MessageHote } from './messages'

/**
 * Capteurs du navigateur, quand le module est ouvert hors de l'app mobile (Safari, Chrome).
 * Pas de baromètre ni d'ARKit ici : détection de pas et cap seulement. L'étage se règle
 * alors par QR code ou à la main. iOS demande une autorisation sur un geste de l'utilisateur.
 */
export class CapteursNavigateur {
  private filtre = 0
  private dernierPic = 0
  private montee = false
  private min = Infinity
  private max = -Infinity
  private cap = 0
  actifs = false

  constructor(private emettre: (m: MessageHote) => void) {}

  static disponibles(): boolean {
    return typeof window !== 'undefined' && 'DeviceMotionEvent' in window
  }

  async demarrer(): Promise<boolean> {
    const dm = DeviceMotionEvent as unknown as { requestPermission?: () => Promise<string> }
    const doe = DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> }
    try {
      if (dm.requestPermission && (await dm.requestPermission()) !== 'granted') return false
      if (doe.requestPermission && (await doe.requestPermission()) !== 'granted') return false
    } catch {
      return false
    }
    window.addEventListener('deviceorientation', (e) => {
      if (e.alpha === null) return
      // alpha : rotation autour de la verticale, sens trigonométrique ; l'avant de l'écran est à +90°
      this.cap = ((e.alpha + 90) * Math.PI) / 180
      this.emettre({ t: 'cap', ts: performance.now(), cap: this.cap })
    })
    window.addEventListener('devicemotion', (e) => this.mouvement(e))
    this.emettre({ t: 'bonjour', hote: 'navigateur', version: '0', capacites: ['pas', 'cap'] })
    this.actifs = true
    return true
  }

  /** Détection de pas : pic de l'accélération verticale filtrée, au moins 0,3 s entre deux pas. */
  private mouvement(e: DeviceMotionEvent) {
    const a = e.accelerationIncludingGravity
    if (!a || a.x === null || a.y === null || a.z === null) return
    const norme = Math.hypot(a.x, a.y, a.z) - 9.81
    this.filtre += 0.25 * (norme - this.filtre)
    const t = performance.now()
    this.min = Math.min(this.min, this.filtre)
    this.max = Math.max(this.max, this.filtre)
    if (!this.montee && this.filtre > 1.1) this.montee = true
    if (this.montee && this.filtre < 0.2) {
      this.montee = false
      if (t - this.dernierPic > 300) {
        // Longueur de pas de Weinberg : K · (amax − amin)^¼
        const amplitude = Math.max(0.5, this.max - this.min)
        const longueur = Math.min(0.95, Math.max(0.45, 0.42 * Math.pow(amplitude, 0.25)))
        this.emettre({ t: 'pas', ts: t, cap: this.cap, longueur })
        this.dernierPic = t
      }
      this.min = Infinity
      this.max = -Infinity
    }
  }
}
