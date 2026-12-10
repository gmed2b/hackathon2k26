import './style.css'
import planFac from '../../data/fac/batiment.json'
import glbNavire from '../../data/navire/mega-serena-accueil.glb?url'
import { Accueil3D, type LieuAccueil, type SelectionAccueil } from './carte/accueil3d'
import { LIBELLES_CATEGORIES } from './carte/pictos-lieux'
import { SceneCarte } from './carte/scene'
import { donneesGuidage } from './moteur/guidage-ar'
import { calculerItineraire, capItineraire, progression, type Itineraire, type Manoeuvre } from './moteur/itineraire'
import { Reperage, type EvenementReperage } from './moteur/reperage'
import { simulerParcours } from './moteur/simulateur'
import { CABINE_DEMO, DOUBLURES, PONT_DU_NIVEAU } from './plan/demo-navire'
import { LIEUX_MSE } from './plan/navire-mse'
import type { Lieu, Plan } from './plan/types'
import type { Capacite, MessageHote, PositionAr } from './pont/messages'
import { CapteursNavigateur } from './pont/navigateur'
import { Pont } from './pont/pont'
import { icone, PICTO_CATEGORIE } from './ui/icones'

const VERSION = '0.1.0'
const plan = planFac as unknown as Plan
const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector(s) as T
const nomNiveau = (id: string) => plan.niveaux.find((n) => n.id === id)?.nom ?? id
const courtNiveau = (id: string) => ({ RDC: 'RDC', R1: 'R+1', R2: 'R+2' })[id] ?? id

// ---------------------------------------------------------------- état
const scene = new SceneCarte($('#carte'), plan)
const pont = new Pont(recevoirHote)
let hote: { nom: string; capacites: Capacite[] } | null = null
let destination: Lieu | null = null
let itineraire: Itineraire | null = null
let abscisse = 0
let horsRouteDepuis: number | null = null
let annoncees = new Set<string>()
let arrive = false
let niveauAffiche = plan.niveaux[0].id
let niveauManuel = false
let derniereZone: string | null = null
let modePointage = false
let simulation: { annuler: () => void } | null = null
const foule = new Map<string, { rssi: number; zone?: string; vu: number }>()
let derniereMajFoule = 0
let reperage = nouveauReperage()
// Guidage en réalité augmentée (écran natif de l'hôte) : sa position précise, quand elle est fraîche
let modeAr = false
let positionAr: (PositionAr & { recue: number }) | null = null
let minuterieAr = 0
let derniereConsigne = ''

function nouveauReperage() {
  const r = new Reperage(plan, { particules: 800, graine: (Date.now() & 0xffff) + 1 })
  r.ecouter(surEvenement)
  if (itineraire) {
    const it = itineraire
    r.capDepart = (x, y, n) => capItineraire(it, n, x, y)
  }
  return r
}

// ---------------------------------------------------------------- messages de l'hôte
function recevoirHote(m: MessageHote) {
  if (m.t === 'bonjour') {
    hote = { nom: `${m.hote} ${m.version}`, capacites: m.capacites }
    $('#sous-titre').textContent = m.capacites.includes('altimetre') ? 'Étage détecté automatiquement' : $('#sous-titre').textContent
    $('#ligne-ar').hidden = !m.capacites.includes('ar')
    demarrerCapteurs()
    majBoutonAr()
    return
  }
  if (m.t === 'foule') {
    const t = performance.now()
    for (const a of m.appareils) foule.set(a.id, { rssi: a.rssi, zone: a.zone, vu: t })
    majFoule()
    return
  }
  if (m.t === 'erreur') {
    toast(m.message)
    return
  }
  if (m.t === 'position-ar') {
    if (!modeAr) return
    const { t: _t, ...p } = m
    positionAr = { ...p, recue: performance.now() }
    planifierMaj()
    return
  }
  if (m.t === 'ar-ferme') {
    quitterAr()
    return
  }
  // Pendant une simulation, les vrais capteurs sont ignorés pour ne pas mélanger les deux
  if (simulation && m.t !== 'qr') return
  if (simulation && m.t === 'qr') arreterSimulation()
  reperage.recevoir(m)
}

// ---------------------------------------------------------------- réalité augmentée
/** Position à utiliser : celle de l'écran AR si elle est fraîche et sûre, sinon celle du filtre. */
function positionCourante() {
  const ar = positionAr
  if (modeAr && ar && performance.now() - ar.recue < 1500 && ar.fleches) {
    return {
      x: ar.x,
      y: ar.y,
      niveau: ar.niveau,
      cap: ar.cap ?? null,
      rayon: 2 * ar.precision,
      confiance: (ar.precision < 1.25 ? 'bonne' : 'moyenne') as 'bonne' | 'moyenne' | 'faible',
    }
  }
  const est = reperage.estimation
  if (!est) return null
  return { x: est.x, y: est.y, niveau: est.niveau, cap: reperage.capPlan(), rayon: est.rayon, confiance: est.confiance }
}

/** Vrai quand la personne a demandé l'AR depuis le navire avant d'être située : on l'ouvre dès le premier QR code. */
let arEnAttente = false

function majBoutonAr() {
  const possible = !!(hote?.capacites.includes('ar-guidage') && destination && itineraire && !arrive)
  $('#btn-ar').hidden = !possible
  if (possible && arEnAttente && !modeAr) {
    arEnAttente = false
    ouvrirAr()
  }
}

function ouvrirAr() {
  if (!destination || !itineraire) return
  const nom = destination.role_demo ?? destination.nom
  pont.envoyer({ t: 'ouvrir-ar', donnees: donneesGuidage(plan, itineraire, destination, nom) })
  modeAr = true
  positionAr = null
  derniereConsigne = ''
  clearInterval(minuterieAr)
  // Le filtre continue de tourner : l'écran AR s'en sert tant qu'aucun QR code ne l'a calé
  minuterieAr = window.setInterval(() => {
    const e = reperage.estimation
    if (!e) return
    const phiConnu = e.dispersionPhi <= 0.9
    pont.envoyer({
      t: 'estimation',
      x: e.x,
      y: e.y,
      niveau: e.niveau,
      rayon: e.rayon,
      phi: phiConnu ? e.phi : null,
      dispersionPhi: phiConnu ? e.dispersionPhi : null,
      certitudeNiveau: e.certitudeNiveau,
    })
  }, 250)
  guider()
}

/** Fin du guidage AR : le filtre reprend la main, calé sur la dernière position précise. */
function quitterAr() {
  if (!modeAr) return
  modeAr = false
  clearInterval(minuterieAr)
  const p = positionAr
  positionAr = null
  if (p && p.fleches && p.source === 'qr' && performance.now() - p.recue < 3000) {
    const cap = p.cap != null ? { cap: p.cap, sigma: Math.max((3 * Math.PI) / 180, (p.precisionCap * Math.PI) / 180) } : undefined
    reperage.caler({ x: p.x, y: p.y, niveau: p.niveau, orientation: null }, Math.max(0.3, p.precision), cap)
  }
  planifierMaj()
}

// ---------------------------------------------------------------- accueil : le navire en 3D
let accueil: Accueil3D | null = null
let selection: SelectionAccueil | null = null
const COULEURS_GARAGE: Record<string, string> = { poisson: '#2E9E5B', etoile: '#E0452B', hippocampe: '#1C7CC4' }
const lieuxNavire: LieuAccueil[] = [
  ...LIEUX_MSE.map((l) => ({ ...l, couleur: l.categorie === 'garage' ? COULEURS_GARAGE[l.id.split('-').pop()!] : undefined })),
  { ...CABINE_DEMO, approximatif: false, couleur: '#252B6A' },
]

function ouvrirAccueil() {
  arEnAttente = false
  $('#accueil').hidden = false
  if (!accueil) {
    accueil = new Accueil3D($('#accueil-vue'), glbNavire, { mention: false })
    accueil.definirLieux(lieuxNavire)
    accueil.surSelection(selectionnerSurNavire)
    accueil.pret.then(majVousAccueil, () => {})
  } else accueil.suspendre(false)
  requestAnimationFrame(() =>
    accueil?.definirMarges({ haut: $('#accueil-entete').getBoundingClientRect().bottom, bas: innerHeight - $('#accueil-feuille').getBoundingClientRect().top }),
  )
  majVousAccueil()
}

function fermerAccueil() {
  $('#accueil').hidden = true
  accueil?.suspendre(true)
}

/** Position vague sur le navire : l'étage de la fac où l'on est, joué par un pont (démonstration). */
function majVousAccueil() {
  if (!accueil) return
  const est = reperage.estimation
  const pontVous = est ? PONT_DU_NIVEAU[est.niveau] : undefined
  accueil.definirVous(pontVous ? { pont: pontVous } : null)
  $('#accueil-vous').textContent = pontVous
    ? `Vous êtes au pont ${pontVous} (démonstration : ${minusculeInitiale(nomNiveau(est!.niveau))} de la fac)`
    : 'Scannez un QR code pour vous situer'
}

/** « Grande salle R+2 » → « grande salle R+2 » (sans toucher aux sigles). */
const minusculeInitiale = (t: string) => t.charAt(0).toLowerCase() + t.slice(1)

function lieuDeFac(idNavire: string): Lieu | null {
  const id = DOUBLURES[idNavire]
  return id ? (plan.lieux.find((l) => l.id === id) ?? null) : null
}

/** Ce qu'il y a sur un pont, d'après les lieux relevés (« Restaurant, 2 bars, café… »). */
function resumePont(n: number): string {
  const parCategorie = new Map<string, number>()
  for (const l of lieuxNavire) if (l.pont === n) parCategorie.set(l.categorie, (parCategorie.get(l.categorie) ?? 0) + 1)
  if (!parCategorie.size) return 'Aucun lieu relevé sur ce pont.'
  const morceaux = [...parCategorie].map(([c, k]) => {
    const [un, plusieurs] = LIBELLES_CATEGORIES[c] ?? [c, c]
    return k > 1 ? `${k} ${plusieurs}` : un
  })
  const texte = morceaux.join(', ')
  return texte.charAt(0).toUpperCase() + texte.slice(1)
}

function selectionnerSurNavire(s: SelectionAccueil) {
  const meme = selection && selection.type === s.type && (s.type === 'pont' ? (selection as typeof s).pont === s.pont : (selection as typeof s).id === s.id)
  selection = meme ? null : s
  const ar = $('#fiche-ar')
  accueil?.choisirLieu(selection?.type === 'lieu' ? selection.id : null)
  if (!selection) {
    accueil?.focaliserPont(null)
    $('#fiche-titre').textContent = 'Où voulez-vous aller ?'
    $('#fiche-detail').textContent = 'Touchez un pont pour voir ce qu’il y a, ou un lieu pour y aller.'
    ar.hidden = true
    $('#fiche-plan').textContent = 'Voir le plan'
    return
  }
  if (selection.type === 'pont') {
    accueil?.focaliserPont(selection.pont)
    $('#fiche-titre').textContent = `Pont ${selection.pont}`
    $('#fiche-detail').textContent = resumePont(selection.pont)
    ar.hidden = true
    $('#fiche-plan').textContent = 'Voir le plan'
    return
  }
  const id = selection.id
  const l = lieuxNavire.find((x) => x.id === id)
  if (!l) return
  accueil?.focaliserPont(l.pont)
  const doublure = lieuDeFac(l.id)
  $('#fiche-titre').textContent = l.nom
  $('#fiche-detail').textContent =
    `Pont ${l.pont}${l.approximatif ? ' · emplacement approximatif' : ''}` +
    (doublure ? ` · démonstration : ${minusculeInitiale(doublure.nom)} de la fac` : ' · pas de doublure à la fac pour la démonstration')
  ar.hidden = !(doublure && hote?.capacites.includes('ar-guidage'))
  $('#fiche-plan').textContent = doublure ? 'Voir l’itinéraire' : 'Voir le plan'
}

/** Destination choisie sur le navire : on la cherche à la fac et on prépare l'itinéraire. */
function allerVersSelection(): boolean {
  if (selection?.type !== 'lieu') return false
  const doublure = lieuDeFac(selection.id)
  if (!doublure) return false
  choisirDestination(doublure)
  return true
}

$('#fiche-plan').addEventListener('click', () => {
  allerVersSelection()
  fermerAccueil()
})
$('#fiche-ar').addEventListener('click', () => {
  if (!allerVersSelection()) return
  fermerAccueil()
  if (itineraire) return ouvrirAr()
  // Pas encore situé : on scanne d'abord un QR code, l'AR s'ouvrira ensuite
  arEnAttente = true
  pont.envoyer({ t: 'scanner-qr' })
})
$('#accueil-qr').addEventListener('click', () => {
  if (pont.hote && hote?.capacites.includes('qr')) pont.envoyer({ t: 'scanner-qr' })
  else {
    fermerAccueil()
    $('#btn-qr').click()
  }
})
$('#btn-navire').addEventListener('click', ouvrirAccueil)

function demarrerCapteurs() {
  if (!hote) return
  const ar = hote.capacites.includes('ar') && $<HTMLInputElement>('#opt-ar').checked
  pont.envoyer({ t: 'demarrer', ar, foule: hote.capacites.includes('foule'), balises: false })
}

function surEvenement(e: EvenementReperage) {
  switch (e.type) {
    case 'qr': {
      majVousAccueil()
      const espace = reperage.index.espaces.get(reperage.index.noeuds.get(e.repere.noeud)!.espace)
      toast(`Vous êtes ici : ${espace?.nom ?? e.repere.id}`)
      vibrer('qr')
      afficherNiveau(e.repere.niveau)
      if (destination) recalculer(true)
      break
    }
    case 'qr-inconnu':
      toast("Ce QR code n'appartient pas à ce plan")
      break
    case 'etage':
      majVousAccueil()
      afficherNiveau(e.niveau, true)
      toast(`Vous êtes au ${nomNiveau(e.niveau).toLowerCase()}`)
      vibrer('etage')
      parler(`Vous êtes au ${nomNiveau(e.niveau).toLowerCase()}`)
      break
    case 'position':
      planifierMaj()
      break
  }
}

// ---------------------------------------------------------------- position et guidage
let majPrevue = false
function planifierMaj() {
  if (majPrevue) return
  majPrevue = true
  requestAnimationFrame(() => {
    majPrevue = false
    majPosition()
  })
}

function majPosition() {
  const est = positionCourante()
  if (!est) return
  scene.definirPosition({ x: est.x, y: est.y, niveau: est.niveau, cap: est.cap, rayon: est.rayon })
  scene.definirParticules(reperage.filtre.x, reperage.filtre.y, (i) => reperage.filtre.niveauDeParticule(i))
  if (est.niveau !== niveauAffiche && !niveauManuel) afficherNiveau(est.niveau)

  const zone = reperage.index.espaceEn(est.niveau, est.x, est.y)?.id ?? null
  if (zone && zone !== derniereZone) {
    derniereZone = zone
    pont.envoyer({ t: 'zone', zone })
  }
  guider()
}

function guider() {
  const est = positionCourante()
  if (!itineraire || !destination) {
    if (est) consigne('depart', '', 'Choisissez votre destination', est.confiance === 'faible' ? 'Position approximative : marchez quelques pas' : '')
    return
  }
  if (!est) {
    consigne('qr', '', 'Scannez le QR code le plus proche pour démarrer', 'Les QR codes sont près des escaliers et de l’ascenseur')
    return
  }
  const p = progression(itineraire, est.niveau, est.x, est.y, abscisse)
  abscisse = p.abscisse
  const maintenant = performance.now()
  const destNiveau = reperage.index.noeuds.get(destination.noeud)!.niveau
  if (!arrive && p.restant < 2.5 && est.niveau === destNiveau) {
    arrive = true
    consigne('arrivee', '', `Vous êtes arrivé : ${destination.role_demo ?? destination.nom}`, '')
    vibrer('arrivee')
    parler('Vous êtes arrivé')
    majBoutonAr()
    return
  }
  if (arrive) return
  if (p.ecart > 5 && est.confiance !== 'faible') {
    horsRouteDepuis ??= maintenant
    if (maintenant - horsRouteDepuis > 4000) {
      horsRouteDepuis = null
      recalculer(true)
      toast('Nouvel itinéraire')
      return
    }
  } else horsRouteDepuis = null

  const m = p.prochaine
  const temps = Math.max(1, Math.round(p.restant / 1.1 / 60))
  const meta = `Reste ${Math.round(p.restant)} m · environ ${temps} min${est.confiance !== 'bonne' ? ' · position approximative' : ''}`
  if (!m) return consigne('depart', '', 'Suivez la ligne jaune', meta)
  const dist = p.distanceProchaine
  consigne(m.type, dist > 3 ? `Dans ${Math.round(dist)} m` : 'Maintenant', m.texte, meta)
  annoncer(m, dist)
}

function annoncer(m: Manoeuvre, dist: number) {
  const cle = `${m.noeud}:${m.type}`
  if (dist < 6 && !annoncees.has(cle)) {
    annoncees.add(cle)
    vibrer('virage')
    parler(m.texte)
  }
}

function consigne(type: Parameters<typeof icone>[0], distance: string, texte: string, meta: string) {
  $('#icone-consigne').innerHTML = icone(type)
  $('#distance').textContent = distance
  $('#distance').hidden = !distance
  $('#instruction').textContent = texte
  $('#meta').textContent = meta
  if (modeAr) {
    const cle = `${type}|${distance}|${texte}|${meta}`
    if (cle !== derniereConsigne) {
      derniereConsigne = cle
      pont.envoyer({ t: 'consigne', type, distance, texte, meta })
    }
  }
}

function recalculer(depuisPosition: boolean) {
  if (!destination) return
  const est = positionCourante()
  let depart = 'rdc-entree'
  if (depuisPosition && est) {
    depart = reperage.index.noeudLePlusProche(est.niveau, est.x, est.y, (n) => n.type !== 'lieu' || n.id === destination!.noeud)?.id ?? depart
  }
  const it = calculerItineraire(reperage.index, depart, destination.noeud, { sansEscalier: $<HTMLInputElement>('#opt-pmr').checked, penalites: penalitesFoule() })
  itineraire = it
  abscisse = 0
  arrive = false
  annoncees = new Set()
  if (it) reperage.capDepart = (x, y, n) => capItineraire(it, n, x, y)
  scene.definirItineraire(it)
  // Écran AR ouvert : il reçoit le nouveau tracé (départ recalé sur la position)
  if (modeAr && it) pont.envoyer({ t: 'ouvrir-ar', donnees: donneesGuidage(plan, it, destination, destination.role_demo ?? destination.nom) })
  majBoutonAr()
  guider()
}

function choisirDestination(l: Lieu) {
  destination = l
  const n = reperage.index.noeuds.get(l.noeud)!
  $('#titre-destination').textContent = l.role_demo ?? l.nom
  $('#sous-titre').textContent = `${l.role_demo ? l.nom + ' · ' : ''}${nomNiveau(n.niveau)}`
  fermerPanneaux()
  recalculer(true)
  if (!reperage.estimation) toast('Scannez un QR code pour démarrer le guidage')
}

// ---------------------------------------------------------------- étage affiché
function afficherNiveau(id: string, auto = true) {
  niveauAffiche = id
  niveauManuel = !auto
  scene.definirNiveau(id)
  $('#niveau-nom').textContent = courtNiveau(id)
  $('#niveau-auto').textContent = auto ? (hote?.capacites.includes('altimetre') ? 'auto' : '') : 'manuel'
  const b = $('#niveau')
  b.classList.remove('change')
  void b.offsetWidth
  if (auto) b.classList.add('change')
}

$('#niveau').addEventListener('click', () => {
  const ordre = [...plan.niveaux].sort((a, b) => a.ordre - b.ordre)
  const i = ordre.findIndex((n) => n.id === niveauAffiche)
  afficherNiveau(ordre[(i + 1) % ordre.length].id, false)
  setTimeout(() => {
    if (niveauManuel && reperage.estimation) afficherNiveau(reperage.estimation.niveau)
  }, 8000)
})

// ---------------------------------------------------------------- foule (Bluetooth)
function majFoule() {
  const t = performance.now()
  for (const [id, a] of foule) if (t - a.vu > 15000) foule.delete(id)
  const parZone = new Map<string, number>()
  for (const a of foule.values()) if (a.zone) parZone.set(a.zone, (parZone.get(a.zone) ?? 0) + 1)
  const densites = new Map<string, number>()
  for (const [z, n] of parZone) densites.set(z, Math.min(1, n / 4))
  scene.definirFoule(densites)
  if (itineraire && t - derniereMajFoule > 10000 && [...densites.values()].some((d) => d >= 0.5)) {
    derniereMajFoule = t
    const avant = itineraire.noeuds.join()
    recalculer(true)
    if (itineraire && itineraire.noeuds.join() !== avant) toast('Itinéraire ajusté pour éviter l’affluence')
  }
}

function penalitesFoule(): Map<string, number> {
  const p = new Map<string, number>()
  for (const a of foule.values()) if (a.zone) p.set(a.zone, (p.get(a.zone) ?? 0) + 0.5)
  return p
}

// ---------------------------------------------------------------- retours (vibration, voix)
function vibrer(style: 'virage' | 'arrivee' | 'etage' | 'qr') {
  if (pont.hote) pont.envoyer({ t: 'haptique', style })
  else navigator.vibrate?.(style === 'arrivee' ? [60, 60, 60] : 40)
}

function parler(texte: string) {
  if (!$<HTMLInputElement>('#opt-voix').checked) return
  if (pont.hote && hote?.capacites.includes('voix')) pont.envoyer({ t: 'parler', texte })
  else if ('speechSynthesis' in window) {
    const u = new SpeechSynthesisUtterance(texte)
    u.lang = 'fr-FR'
    speechSynthesis.cancel()
    speechSynthesis.speak(u)
  }
}

let minuterieToast = 0
function toast(texte: string) {
  const t = $('#toast')
  t.textContent = texte
  t.classList.add('visible')
  clearTimeout(minuterieToast)
  minuterieToast = window.setTimeout(() => t.classList.remove('visible'), 2600)
}

// ---------------------------------------------------------------- simulation (démo sans marcher)
function lancerSimulation() {
  if (!destination) choisirDestination(plan.lieux.find((l) => l.categorie === 'cabine') ?? plan.lieux[0])
  const depart = plan.reperes.find((r) => r.noeud === 'rdc-entree') ?? plan.reperes[0]
  const it = calculerItineraire(reperage.index, depart.noeud, destination!.noeud, { sansEscalier: $<HTMLInputElement>('#opt-pmr').checked })
  if (!it) return
  arreterSimulation()
  reperage = nouveauReperage()
  itineraire = it
  reperage.capDepart = (x, y, n) => capItineraire(it, n, x, y)
  scene.definirItineraire(it)
  abscisse = 0
  arrive = false
  annoncees = new Set()
  const sim = simulerParcours(reperage.index, it, { graine: Date.now() & 0xffff, rotationCapteurs: Math.random() * 6.28 })
  const vitesse = 1.6
  const debut = performance.now()
  let i = 0
  let minuterie = 0
  const pas = () => {
    const ecoule = (performance.now() - debut) * vitesse
    while (i < sim.evenements.length && sim.evenements[i].t <= ecoule) reperage.recevoir(sim.evenements[i++].msg)
    if (i < sim.evenements.length) minuterie = window.setTimeout(pas, 50)
    else arreterSimulation()
  }
  simulation = { annuler: () => clearTimeout(minuterie) }
  $('#badge-simulation').hidden = false
  fermerPanneaux()
  toast('Simulation : capteurs simulés le long du parcours')
  pas()
}

function arreterSimulation() {
  simulation?.annuler()
  simulation = null
  $('#badge-simulation').hidden = true
}

// ---------------------------------------------------------------- panneaux et boutons
function fermerPanneaux() {
  for (const p of document.querySelectorAll<HTMLElement>('.panneau')) p.hidden = true
  $('#feuille').hidden = false
}

function ouvrir(id: string) {
  fermerPanneaux()
  $('#feuille').hidden = true
  $(id).hidden = false
}

for (const b of document.querySelectorAll('[data-fermer]')) b.addEventListener('click', fermerPanneaux)

function remplirDestinations() {
  const liste = $('#liste-destinations')
  const groupes: [string, Lieu[]][] = [
    ['Votre voyage (démonstration)', plan.lieux.filter((l) => l.role_demo)],
    ['Autres lieux', plan.lieux.filter((l) => !l.role_demo)],
  ]
  liste.innerHTML = ''
  for (const [titre, lieux] of groupes) {
    if (!lieux.length) continue
    const g = document.createElement('div')
    g.className = 'groupe'
    g.textContent = titre
    liste.appendChild(g)
    for (const l of lieux) {
      const n = reperage.index.noeuds.get(l.noeud)!
      const b = document.createElement('button')
      b.className = 'destination'
      b.innerHTML = `<span class="pastille">${PICTO_CATEGORIE[l.categorie] ?? '📍'}</span><span><b></b><small></small></span>`
      b.querySelector('b')!.textContent = l.role_demo ?? l.nom
      b.querySelector('small')!.textContent = `${l.role_demo ? l.nom + ' · ' : ''}${nomNiveau(n.niveau)}`
      b.addEventListener('click', () => choisirDestination(l))
      liste.appendChild(b)
    }
  }
}

$('#btn-destination').addEventListener('click', () => ouvrir('#panneau-destination'))
$('#btn-ar').addEventListener('click', ouvrirAr)
$('#btn-plus').addEventListener('click', () => ouvrir('#panneau-options'))
$('#btn-qr').addEventListener('click', () => {
  if (pont.hote && hote?.capacites.includes('qr')) pont.envoyer({ t: 'scanner-qr' })
  else {
    toast('Touchez la carte là où vous êtes')
    modePointage = true
    document.body.classList.add('mode-pointage')
  }
})
$('#btn-demo').addEventListener('click', lancerSimulation)
$('#btn-ici').addEventListener('click', () => {
  fermerPanneaux()
  modePointage = true
  document.body.classList.add('mode-pointage')
  toast('Touchez la carte là où vous êtes')
})
$('#recentrer').addEventListener('click', () => scene.recentrer())
$('#opt-pmr').addEventListener('change', () => recalculer(true))
$('#opt-eclatee').addEventListener('change', (e) => {
  scene.opt.eclatee = (e.target as HTMLInputElement).checked
  scene.appliquerVisibilite()
  scene.definirNiveau(niveauAffiche)
  majPosition()
})
$('#opt-particules').addEventListener('change', (e) => {
  scene.opt.particules = (e.target as HTMLInputElement).checked
  majPosition()
})
$('#opt-foule').addEventListener('change', (e) => {
  scene.opt.foule = (e.target as HTMLInputElement).checked
  majFoule()
})
$('#opt-ar').addEventListener('change', demarrerCapteurs)
$('#opt-capteurs').addEventListener('change', (e) => ($('#capteurs').hidden = !(e.target as HTMLInputElement).checked))

if (!pont.hote && CapteursNavigateur.disponibles()) {
  const b = $('#btn-capteurs-web')
  b.hidden = false
  b.addEventListener('click', async () => {
    const c = new CapteursNavigateur(recevoirHote)
    toast((await c.demarrer()) ? 'Capteurs du navigateur activés' : 'Capteurs refusés')
  })
}

// Pointage « je suis ici » : un appui court sur la carte
let appui: { x: number; y: number; t: number } | null = null
scene.elementCanvas.addEventListener('pointerdown', (e) => (appui = { x: e.clientX, y: e.clientY, t: performance.now() }))
scene.elementCanvas.addEventListener('pointerup', (e) => {
  if (!modePointage || !appui || Math.hypot(e.clientX - appui.x, e.clientY - appui.y) > 8) return
  const p = scene.pointer(e.clientX, e.clientY)
  if (!p) return
  modePointage = false
  document.body.classList.remove('mode-pointage')
  arreterSimulation()
  reperage.caler({ x: p.x, y: p.y, niveau: p.niveau, orientation: null }, 1.5)
  toast('Position placée à la main')
  if (destination) recalculer(true)
})

// Panneau capteurs (diagnostic pour la démo devant le jury)
setInterval(() => {
  if ($('#capteurs').hidden) return
  const e = reperage.estimation
  const deg = (r: number | null) => (r === null ? '—' : `${Math.round((r * 180) / Math.PI)}°`)
  const proches = [...foule.values()].filter((a) => a.rssi > -80).length
  $('#capteurs').textContent = [
    `hôte       ${hote?.nom ?? (pont.hote ? 'app mobile' : 'navigateur')}${simulation ? ' · SIMULATION' : ''}`,
    `capacités  ${hote?.capacites.join(', ') ?? '—'}`,
    `pas        ${reperage.pasTotal}   foulée ×${e ? e.facteurFoulee.toFixed(2) : '—'}${reperage.fouleeCalibree ? `  (système ${reperage.fouleeCalibree.toFixed(2)} m)` : ''}`,
    `cap        capteurs ${deg(reperage.alpha)}   plan ${deg(reperage.capPlan())}`,
    `altitude   ${reperage.etage.altitudeFiltree >= 0 ? '+' : ''}${reperage.etage.altitudeFiltree.toFixed(2)} m  ${reperage.sourceAltitude ?? '—'}  v ${reperage.etage.vitesseVerticale.toFixed(2)} m/s`,
    `étage      ${e ? `${courtNiveau(e.niveau)}  certitude ${Math.round(e.certitudeNiveau * 100)} %` : '—'}`,
    `position   ${e ? `x ${e.x.toFixed(1)}  y ${e.y.toFixed(1)}  ± ${e.rayon.toFixed(1)} m  (${e.confiance})` : 'inconnue'}`,
    `ARKit      ${reperage.suiviAr}`,
    `téléphones ${foule.size} détectés, ${proches} proches`,
  ].join('\n')
}, 250)

// ---------------------------------------------------------------- démarrage
remplirDestinations()
afficherNiveau(plan.niveaux[0].id)
consigne('qr', '', 'Scannez le QR code le plus proche pour vous situer', 'Les QR codes sont près des escaliers et de l’ascenseur')
// ?plan : ouvre directement sur le plan (tests)
if (!new URLSearchParams(location.search).has('plan')) ouvrirAccueil()
else $('#accueil').hidden = true
pont.envoyer({ t: 'pret', version: VERSION })
