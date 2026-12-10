/** Générateur pseudo-aléatoire reproductible (mulberry32), pour des tests stables. */
export class Aleatoire {
  private etat: number
  private reserve: number | null = null

  constructor(graine = 0x5eed) {
    this.etat = graine >>> 0
  }

  uniforme(): number {
    this.etat = (this.etat + 0x6d2b79f5) >>> 0
    let t = this.etat
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }

  /** Loi normale centrée réduite (Box-Muller). */
  normale(): number {
    if (this.reserve !== null) {
      const r = this.reserve
      this.reserve = null
      return r
    }
    let u = 0
    while (u === 0) u = this.uniforme()
    const v = this.uniforme()
    const m = Math.sqrt(-2 * Math.log(u))
    this.reserve = m * Math.sin(2 * Math.PI * v)
    return m * Math.cos(2 * Math.PI * v)
  }

  gauss(moyenne: number, ecart: number): number {
    return moyenne + ecart * this.normale()
  }
}
