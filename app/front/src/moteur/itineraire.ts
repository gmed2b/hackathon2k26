import type { Liaison, Noeud } from '../plan/types'
import { angleNormalise, distanceSegment, type IndexPlan } from './geometrie'

export interface OptionsItineraire {
  /** Mobilité réduite : pas d'escalier. */
  sansEscalier?: boolean
  sansAscenseur?: boolean
  /** Coût supplémentaire par espace (ex. foule détectée), en mètres équivalents par mètre parcouru. */
  penalites?: Map<string, number>
}

export type TypeManoeuvre = 'depart' | 'gauche' | 'droite' | 'demi-tour' | 'monter' | 'descendre' | 'ascenseur' | 'entrer' | 'arrivee'

export interface Manoeuvre {
  type: TypeManoeuvre
  noeud: string
  niveau: string
  /** Distance cumulée depuis le départ (m). */
  abscisse: number
  texte: string
}

export interface Troncon {
  de: Noeud
  a: Noeud
  liaison: Liaison
  abscisse: number
  longueur: number
}

export interface Itineraire {
  noeuds: string[]
  troncons: Troncon[]
  manoeuvres: Manoeuvre[]
  longueur: number
}

const NOM_NIVEAU: Record<string, string> = {}

function nomNiveau(index: IndexPlan, id: string): string {
  if (!NOM_NIVEAU[id]) NOM_NIVEAU[id] = index.plan.niveaux.find((n) => n.id === id)?.nom.toLowerCase() ?? id
  return NOM_NIVEAU[id]
}

function coutLiaison(index: IndexPlan, l: Liaison, opt: OptionsItineraire): number {
  if (opt.sansEscalier && l.mode === 'escalier') return Infinity
  if (opt.sansAscenseur && l.mode === 'ascenseur') return Infinity
  let cout = l.longueur
  if (opt.penalites?.size) {
    const a = index.noeuds.get(l.de)!
    const b = index.noeuds.get(l.a)!
    const p = Math.max(opt.penalites.get(a.espace) ?? 0, opt.penalites.get(b.espace) ?? 0)
    cout *= 1 + p
  }
  return cout
}

/** Plus court chemin (Dijkstra) entre deux nœuds du graphe de circulation. */
export function calculerItineraire(index: IndexPlan, depart: string, arrivee: string, opt: OptionsItineraire = {}): Itineraire | null {
  const voisins = new Map<string, { vers: string; l: Liaison }[]>()
  for (const l of index.plan.liaisons) {
    if (!voisins.has(l.de)) voisins.set(l.de, [])
    if (!voisins.has(l.a)) voisins.set(l.a, [])
    voisins.get(l.de)!.push({ vers: l.a, l })
    voisins.get(l.a)!.push({ vers: l.de, l })
  }
  const dist = new Map<string, number>([[depart, 0]])
  const prec = new Map<string, { n: string; l: Liaison }>()
  const ouverts = new Set<string>([depart])
  const fermes = new Set<string>()
  while (ouverts.size) {
    let n = ''
    let dn = Infinity
    for (const o of ouverts) if ((dist.get(o) ?? Infinity) < dn) [n, dn] = [o, dist.get(o)!]
    ouverts.delete(n)
    if (n === arrivee) break
    fermes.add(n)
    for (const { vers, l } of voisins.get(n) ?? []) {
      if (fermes.has(vers)) continue
      const d = dn + coutLiaison(index, l, opt)
      if (d < (dist.get(vers) ?? Infinity)) {
        dist.set(vers, d)
        prec.set(vers, { n, l })
        ouverts.add(vers)
      }
    }
  }
  if (!dist.has(arrivee) || !Number.isFinite(dist.get(arrivee)!)) return null
  const chemin = [arrivee]
  const liaisons: Liaison[] = []
  while (chemin[0] !== depart) {
    const p = prec.get(chemin[0])!
    liaisons.unshift(p.l)
    chemin.unshift(p.n)
  }
  const troncons: Troncon[] = []
  let s = 0
  for (let i = 0; i < liaisons.length; i++) {
    const de = index.noeuds.get(chemin[i])!
    const a = index.noeuds.get(chemin[i + 1])!
    const longueur = liaisons[i].mode === 'marche' ? Math.hypot(a.x - de.x, a.y - de.y) : liaisons[i].longueur
    troncons.push({ de, a, liaison: liaisons[i], abscisse: s, longueur })
    s += longueur
  }
  return { noeuds: chemin, troncons, manoeuvres: decrire(index, troncons, s), longueur: s }
}

function decrire(index: IndexPlan, troncons: Troncon[], total: number): Manoeuvre[] {
  const m: Manoeuvre[] = []
  if (!troncons.length) return m
  const premier = troncons[0]
  m.push({ type: 'depart', noeud: premier.de.id, niveau: premier.de.niveau, abscisse: 0, texte: 'Suivez la ligne jaune' })
  for (let i = 0; i < troncons.length; i++) {
    const t = troncons[i]
    const mode = t.liaison.mode
    if (mode !== 'marche') {
      // Une seule consigne pour une suite d'escaliers ou d'ascenseur
      if (i > 0 && troncons[i - 1].liaison.mode === mode) continue
      let j = i
      while (j + 1 < troncons.length && troncons[j + 1].liaison.mode === mode) j++
      const cible = troncons[j].a.niveau
      const monte = index.altitude(cible) > index.altitude(t.de.niveau)
      const nom = nomNiveau(index, cible)
      if (mode === 'ascenseur') {
        m.push({ type: 'ascenseur', noeud: t.de.id, niveau: t.de.niveau, abscisse: t.abscisse, texte: `Prenez l'ascenseur jusqu'au ${nom}` })
      } else {
        const esc = index.espaces.get(t.de.espace)?.nom ?? "l'escalier"
        m.push({
          type: monte ? 'monter' : 'descendre',
          noeud: t.de.id,
          niveau: t.de.niveau,
          abscisse: t.abscisse,
          texte: `${monte ? 'Montez' : 'Descendez'} par ${esc.toLowerCase().startsWith('escalier') ? "l'" + esc.toLowerCase() : esc} jusqu'au ${nom}`,
        })
      }
      continue
    }
    if (i === 0) continue
    const p = troncons[i - 1]
    if (p.liaison.mode !== 'marche') continue
    const h1 = Math.atan2(p.a.y - p.de.y, p.a.x - p.de.x)
    const h2 = Math.atan2(t.a.y - t.de.y, t.a.x - t.de.x)
    const virage = angleNormalise(h2 - h1)
    const espaceSuivant = index.espaces.get(t.a.espace)
    const versNom = espaceSuivant && t.a.espace !== t.de.espace ? ` vers ${espaceSuivant.nom.toLowerCase()}` : ''
    // y vers le sud : un angle positif est un virage à droite vu de dessus
    if (Math.abs(virage) > (150 * Math.PI) / 180) {
      m.push({ type: 'demi-tour', noeud: t.de.id, niveau: t.de.niveau, abscisse: t.abscisse, texte: 'Faites demi-tour' })
    } else if (Math.abs(virage) > (35 * Math.PI) / 180) {
      const type = virage > 0 ? 'droite' : 'gauche'
      m.push({ type, noeud: t.de.id, niveau: t.de.niveau, abscisse: t.abscisse, texte: `Tournez à ${type}${versNom}` })
    } else if (t.de.type === 'porte' && t.a.type === 'lieu') {
      const piece = index.espaces.get(t.a.espace)?.nom.toLowerCase()
      m.push({ type: 'entrer', noeud: t.de.id, niveau: t.de.niveau, abscisse: t.abscisse, texte: piece ? `Entrez dans ${piece.replace(/^(salle|bureau|grande)/, 'la $1')}` : 'Entrez' })
    }
  }
  const fin = troncons[troncons.length - 1].a
  m.push({ type: 'arrivee', noeud: fin.id, niveau: fin.niveau, abscisse: total, texte: 'Vous êtes arrivé' })
  return m
}

export interface Progression {
  /** Distance parcourue le long de l'itinéraire (m). */
  abscisse: number
  /** Écart entre la position estimée et l'itinéraire (m). */
  ecart: number
  restant: number
  prochaine: Manoeuvre | null
  distanceProchaine: number
}

/** Situe une position sur l'itinéraire, sans revenir en arrière de plus de `recul` mètres. */
export function progression(it: Itineraire, niveau: string, x: number, y: number, precedente = 0, recul = 4): Progression {
  let meilleur = { s: precedente, d: Infinity }
  for (const t of it.troncons) {
    if (t.de.niveau !== niveau || t.a.niveau !== niveau || t.liaison.mode !== 'marche') continue
    const r = distanceSegment(x, y, t.de.x, t.de.y, t.a.x, t.a.y)
    const s = t.abscisse + r.t * t.longueur
    if (s < precedente - recul) continue
    // Légère préférence pour l'avant, pour ne pas sauter sur un tronçon parallèle déjà fait
    const score = r.d + Math.max(0, precedente - s) * 0.5
    if (score < meilleur.d) meilleur = { s, d: score }
  }
  if (!Number.isFinite(meilleur.d)) {
    // Niveau différent de l'itinéraire courant : on se cale sur la première manœuvre de ce niveau
    const t = it.troncons.find((t) => t.a.niveau === niveau)
    meilleur = { s: t ? t.abscisse + t.longueur : precedente, d: Infinity }
  }
  const prochaine = it.manoeuvres.find((m) => m.abscisse > meilleur.s + 1.5 && m.type !== 'depart') ?? null
  return {
    abscisse: meilleur.s,
    ecart: meilleur.d,
    restant: Math.max(0, it.longueur - meilleur.s),
    prochaine,
    distanceProchaine: prochaine ? Math.max(0, prochaine.abscisse - meilleur.s) : 0,
  }
}

/** Direction (cap du plan) du tronçon d'itinéraire le plus proche d'un point, sur son niveau. */
export function capItineraire(it: Itineraire, niveau: string, x: number, y: number): number | null {
  let meilleur: { d: number; cap: number } | null = null
  for (const t of it.troncons) {
    if (t.liaison.mode !== 'marche' || t.de.niveau !== niveau) continue
    const r = distanceSegment(x, y, t.de.x, t.de.y, t.a.x, t.a.y)
    if (!meilleur || r.d < meilleur.d) meilleur = { d: r.d, cap: Math.atan2(t.a.y - t.de.y, t.a.x - t.de.x) }
  }
  return meilleur && meilleur.d < 6 ? meilleur.cap : null
}
