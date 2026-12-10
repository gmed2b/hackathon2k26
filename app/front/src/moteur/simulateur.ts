import type { MessageHote } from '../pont/messages'
import { Aleatoire } from './aleatoire'
import type { IndexPlan } from './geometrie'
import type { Itineraire } from './itineraire'

/**
 * SIMULATION — génère les messages que l'app hôte enverrait si quelqu'un parcourait
 * l'itinéraire avec le téléphone en main : pas bruités, cap avec dérive du gyroscope,
 * baromètre bruité qui dérive, escaliers en demi-tour, ascenseur.
 * Sert aux tests automatiques du moteur et au mode « Démo » de l'interface.
 */
export interface OptionsSimulation {
  graine?: number
  /** Orientation inconnue du repère capteurs par rapport au plan (rad). */
  rotationCapteurs?: number
  foulee?: number
  /** Foulée annoncée par l'hôte, volontairement fausse pour tester le calage (m). */
  fouleeAnnoncee?: number
  cadence?: number
  /** Dérive du gyroscope (degrés par minute). */
  deriveCap?: number
  /** Dérive météo du baromètre (m par minute). */
  deriveBarometre?: number
  /** Envoyer le QR code du point de départ. */
  qrAuDepart?: boolean
}

export interface Simulation {
  evenements: { t: number; msg: MessageHote }[]
  verite: { t: number; x: number; y: number; niveau: string }[]
  duree: number
}

export function simulerParcours(index: IndexPlan, it: Itineraire, opt: OptionsSimulation = {}): Simulation {
  const alea = new Aleatoire(opt.graine ?? 7)
  const rot = opt.rotationCapteurs ?? 1.234
  const foulee = opt.foulee ?? 0.72
  const annoncee = opt.fouleeAnnoncee ?? 0.7
  const periode = 1000 / (opt.cadence ?? 1.8)
  const derive = (((opt.deriveCap ?? 1.5) * Math.PI) / 180) / 60000
  const deriveBaro = (opt.deriveBarometre ?? 0.05) / 60000
  const ev: Simulation['evenements'] = []
  const verite: Simulation['verite'] = []
  let t = 0
  const depart = it.troncons[0].de
  let x = depart.x
  let y = depart.y
  let niveau = depart.niveau
  let altitude = index.altitude(niveau)
  const altCapteurOrigine = 12.3 // le baromètre a son propre zéro

  // cap plan h → cap capteurs α (cf. filtre.ts : h = −(φ + α))
  const versCapteurs = (h: number) => -h - rot + derive * t

  const baro = () => {
    ev.push({ t, msg: { t: 'altitude', ts: t, relative: altitude - altCapteurOrigine + deriveBaro * t + alea.gauss(0, 0.08), source: 'barometre' } })
  }
  const cap = (h: number) => ev.push({ t, msg: { t: 'cap', ts: t, cap: versCapteurs(h) + alea.gauss(0, 0.03) } })
  const attendre = (ms: number, h: number) => {
    const fin = t + ms
    while (t < fin) {
      t += 250
      baro()
      cap(h)
    }
  }

  const h0 = Math.atan2(it.troncons[0].a.y - depart.y, it.troncons[0].a.x - depart.x)
  attendre(1500, h0)
  if (opt.qrAuDepart !== false) {
    const qr = index.plan.reperes.find((r) => r.noeud === depart.id)
    if (qr) ev.push({ t, msg: { t: 'qr', ts: t, contenu: qr.contenu } })
  }
  attendre(1000, h0)

  for (const tr of it.troncons) {
    const h = Math.atan2(tr.a.y - tr.de.y, tr.a.x - tr.de.x)
    if (tr.liaison.mode === 'marche') {
      const dist = Math.hypot(tr.a.x - x, tr.a.y - y)
      const hReel = Math.atan2(tr.a.y - y, tr.a.x - x)
      const nb = Math.max(1, Math.round(dist / foulee))
      const l = dist / nb
      for (let i = 0; i < nb; i++) {
        t += periode * (1 + alea.gauss(0, 0.05))
        x += l * Math.cos(hReel)
        y += l * Math.sin(hReel)
        ev.push({ t, msg: { t: 'pas', ts: t, cap: versCapteurs(hReel) + alea.gauss(0, 0.06), longueur: annoncee * (1 + alea.gauss(0, 0.05)) } })
        cap(hReel)
        if (i % 2 === 0) baro()
        verite.push({ t, x, y, niveau })
      }
    } else if (tr.liaison.mode === 'escalier') {
      // Escalier à deux volées : demi-tour au palier intermédiaire
      const montee = index.altitude(tr.a.niveau) - index.altitude(tr.de.niveau)
      const nb = Math.round(Math.abs(montee) / 0.17)
      for (let i = 0; i < nb; i++) {
        t += periode * 1.25
        altitude += montee / nb
        const hv = i < nb / 2 ? h : h + Math.PI
        ev.push({ t, msg: { t: 'pas', ts: t, cap: versCapteurs(hv) + alea.gauss(0, 0.08), longueur: annoncee } })
        cap(hv)
        baro()
      }
      x = tr.a.x
      y = tr.a.y
      niveau = tr.a.niveau
      verite.push({ t, x, y, niveau })
    } else {
      attendre(4000, h)
      const montee = index.altitude(tr.a.niveau) - index.altitude(tr.de.niveau)
      const duree = Math.abs(montee) * 1000
      const debut = altitude
      const fin = t + duree
      while (t < fin) {
        t += 250
        altitude = debut + (montee * (t - (fin - duree))) / duree
        baro()
        cap(h + Math.PI)
      }
      altitude = debut + montee
      attendre(2500, h)
      x = tr.a.x
      y = tr.a.y
      niveau = tr.a.niveau
      verite.push({ t, x, y, niveau })
    }
  }
  attendre(2000, 0)
  return { evenements: ev, verite, duree: t }
}
