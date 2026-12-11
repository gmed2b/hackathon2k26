import '@fontsource/montserrat/latin-500.css'
import '@fontsource/montserrat/latin-700.css'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { LIBELLES_CATEGORIES, pictoLieu, PRIORITE_CATEGORIES } from './pictos-lieux'
import { Environnement, type Qualite } from './environnement'
import { appliquerPose, clonerPose, entreeSortie, interpolerPose, plusCourt, poseDepuis, ressort, type PoseCamera } from './ressort'
import { choregraphie, poseSurPlan, recul, type Matrice2D, type PoseTranche, type ReperePlan } from './tiroir'

/**
 * Écran d'accueil : le navire en 3D, vue éclatée pont par pont, avec les lieux épinglés et
 * la position (vague) du passager. Composant autonome : il ne dépend que de three et du GLB
 * produit par app/data/outils/alleger_navire.mjs (un nœud « Pont_N » par pont, avec les extras
 * { pont, altitude_m }, un nœud « Coque », géométrie compressée meshopt).
 *
 * Repères :
 *   - modèle (données, lieux) : x le long du navire depuis la perpendiculaire arrière vers
 *     l'avant, y vers bâbord, en mètres ; l'altitude est celle du pont ;
 *   - three.js (GLB, Y en haut) : X = x, Y = altitude, Z = −y.
 *
 * Utilisation :
 *   const accueil = new Accueil3D(element, urlOuArrayBufferDuGlb)
 *   await accueil.pret
 *   accueil.definirLieux(lieux)           // LieuAccueil[] : en front, placePins() et cabinPins() (shipModelPins.ts)
 *   accueil.definirVous({ pont: 9, x: 80, y: 0, rayon: 15 })
 *   accueil.surSelection((s) => …)        // { type: 'pont', pont } ou { type: 'lieu', id }
 *   accueil.vue('profil')                  // préréglages de caméra : trois quarts, profil, dessus
 *   await accueil.versPlan(7, source)      // la tranche du pont 7 sort et se pose comme le plan 2D (tiroir.ts)
 *   accueil.liberer()                      // à la fermeture de l'écran
 *
 * Rendu (front, 11/12) : mer et ciel procéduraux avec l'éclairage qui en découle (`environnement.ts`), tone mapping
 * neutre (les couleurs de la charte restent justes), rendu à la demande (rien n'est dessiné quand rien ne bouge),
 * caméra sur ressort critique (interrompable), limites (jamais sous l'eau), double-clic pour centrer.
 */

export interface LieuAccueil {
  id: string
  nom: string
  categorie: string
  pont: number
  /** Mètres, le long du navire depuis la perpendiculaire arrière, vers l'avant. */
  x: number
  /** Mètres, vers bâbord (négatif vers tribord). */
  y: number
  /** Position relevée à l'œil ou convertie : l'épingle le dit. */
  approximatif?: boolean
  /** Couleur de fond de l'épingle (CSS), marine par défaut. */
  couleur?: string
}

export interface VousAccueil {
  pont: number
  /** Position probable en mètres (repère du modèle). Sans x et y, seul le pont est mis en avant. */
  x?: number
  y?: number
  /** Rayon de la zone probable, en mètres (15 m par défaut). */
  rayon?: number
}

export type SelectionAccueil = { type: 'pont'; pont: number } | { type: 'lieu'; id: string }

export interface MargesAccueil {
  /** Pixels CSS masqués par l'interface autour de la vue (en-tête, feuille du bas…). */
  haut?: number
  bas?: number
  gauche?: number
  droite?: number
}

export interface OptionsAccueil {
  /** Vue éclatée au départ (vrai par défaut). */
  eclate?: boolean
  /** Le navire arrive assemblé puis s'éclate (vrai par défaut, sauf mouvements réduits). */
  intro?: boolean
  /** Transitions animées (vrai par défaut, sauf si l'appareil demande des mouvements réduits). */
  animations?: boolean
  /** Légère rotation automatique tant que personne ne touche (vrai par défaut). */
  rotationAuto?: boolean
  /** Écart vertical entre deux ponts dans la vue éclatée, en mètres (par défaut : 30 en portrait, 15 en paysage). */
  pas?: number
  /** Zone de l'écran couverte par l'interface, pour cadrer le navire dans le reste. */
  marges?: MargesAccueil
  /** Petite mention en bas de la vue ; false pour la masquer (l'app doit alors l'afficher ailleurs). */
  mention?: string | false
  /** Altitude de la flottaison (mètres, repère three.js) : la mer y est posée, avec le ciel. Sans valeur, ni mer ni ciel. */
  flottaison?: number
  /** Qualité du rendu : 'auto' (par défaut) passe en 'basse' sur téléphone et petits appareils (pas de reflets, moins de pixels). */
  qualite?: 'auto' | Qualite
}

/** Préréglages de caméra proposés dans l'interface. */
export type VueMaquette = 'trois-quarts' | 'profil' | 'dessus'

/**
 * Le plan 2D vers lequel (ou depuis lequel) la tranche d'un pont se déplace : sa position à l'écran et son image.
 * Fourni par l'application (DeckPlan2D) ; voir `tiroir.ts` pour les repères.
 */
export interface SourcePlan {
  repere: ReperePlan
  /** Plan (unités du plan) → pixels du conteneur de la maquette ; null tant que le plan n'est pas prêt. */
  projection(): Matrice2D | null
  /** Image du plan tel qu'il est affiché et ses quatre coins (unités du plan : haut-gauche, haut-droit, bas-droit, bas-gauche). */
  image(): Promise<{ toile: HTMLCanvasElement; coins: [number, number][] } | null>
}

const MENTION_PAR_DEFAUT = 'Maquette non officielle, reconstituée d’après le plan du navire. Emplacements approximatifs.'

const CHARTE = { marine: '#252B6A', jaune: '#FFED00', fond: '#F5F6FB' }

/** Couleurs de rendu par nom de matériau du GLB (charte Corsica Ferries, rendu « maquette »). */
const COULEURS: Record<string, string> = {
  'Coque jaune': '#FFE600',
  'Carène antifouling': '#2B3170',
  Cheminée: '#FFE600',
  'Peinture blanche': '#FFFFFF',
  'Dalle de pont': '#E3E7F3',
  'Pont extérieur': '#CDD5E8',
  'Cloison cabine': '#8E98D8',
  Moquette: '#3A4189',
  Literie: '#FFFFFF',
  Couverture: '#3A4189',
  'Bloc sanitaire': '#F1F3F8',
  'Hall et escalier': '#FFE94A',
  'Espace public': '#CFE9DA',
  'Acier gris': '#9EA4C0',
  'Noir mat': '#1C2050',
  Hublot: '#2B3160',
  Vitrage: '#33407A',
  Rambarde: '#C4C9DF',
  'Canot orange': '#FF7F1F',
  'Garage poisson': '#2E9E5B',
  'Garage étoile': '#E0452B',
  'Garage hippocampe': '#1C7CC4',
  // modèle v2 (noms de app/design/modele-3d/objets/materiaux.py) : mêmes codes couleur que la v1
  peinture_jaune: '#FFE600',
  antifouling: '#2B3170',
  peinture_blanche: '#FFFFFF',
  cloison_creme: '#8E98D8',
  moquette_bleue: '#3A4189',
  moquette_grise: '#E3E7F3',
  lino_gris: '#E3E7F3',
  lino_bleu: '#DCE3F5',
  marbre_blanc: '#FFE94A',
  parquet: '#CFE9DA',
  moquette_rouge: '#CFE9DA',
  moquette_beige: '#CFE9DA',
  carrelage_blanc: '#E6F2EA',
  carrelage_gris: '#E3E7F3',
  sol_teck: '#CDD5E8',
  sol_resine_vert: '#CDD5E8',
  sol_garage: '#D5D9E6',
  peinture_verte: '#2E9E5B',
  peinture_rouge: '#E0452B',
  peinture_bleue: '#1C7CC4',
  stratifie_blanc: '#FFFFFF',
  vitrage_exterieur: '#33407A',
}

type Role = 'sol' | 'cabines' | 'cloisons' | 'mobilier' | 'facade' | 'equipements' | 'reperes' | 'plan'
/** Rôles reflétés dans la mer : ce qu'on voit du navire de l'extérieur. */
const ROLES_REFLETS = new Set<Role>(['sol', 'facade'])

/** Couleurs propres à un rôle : la tranche blanche des dalles devient un liseré bleuté qui détache chaque pont. */
const COULEURS_ROLE: Partial<Record<Role, Record<string, string>>> = {
  sol: { 'Peinture blanche': '#9FA8CF', peinture_grise: '#9FA8CF' },
}

interface PontInterne {
  numero: number
  index: number
  noeud: THREE.Object3D
  altitude: number
  /** Boîte englobante du pont assemblé (repère three.js). */
  boite: THREE.Box3
  roles: Map<Role, { noeud: THREE.Object3D; materiaux: THREE.MeshStandardMaterial[] }>
  aCabines: boolean
  // Décalage vertical animé (vue éclatée)
  y: number
  yDepart: number
  yCible: number
  tDebut: number
  // Opacités animées : atténuation (focalisation) et façade (vue éclatée)
  opacite: number
  opaciteCible: number
  facade: number
  facadeCible: number
  etiquette: HTMLButtonElement
  largeurEtiquette: number
  lisere: THREE.Object3D
}

interface EpingleInterne {
  lieu: LieuAccueil
  element: HTMLButtonElement
  ancre: THREE.Vector3
  largeurNom: number
}

interface TiroirInterne {
  pont: PontInterne
  /** Groupe qui porte le nœud du pont (et l'image du plan) pendant le passage. */
  groupe: THREE.Group
  /** Progression : 0 dans le navire, 1 posé comme le plan 2D. */
  u: number
  vers: 0 | 1
  vitesse: number
  /** Vue 3D de départ (et de retour). */
  depart: PoseCamera
  /** Vue de dessus calée sur le plan 2D, dès que sa position est connue. */
  arrivee: PoseCamera | null
  pose: PoseTranche
  glisse: number
  levee: number
  hauteurPlan: number
  source: SourcePlan
  derniereProjection: Matrice2D | null
  image: { mesh: THREE.Mesh; texture: THREE.CanvasTexture } | null
  imageDemandee: boolean
  /** Instant depuis lequel le passage attend le plan (position ou image). */
  attente: number | null
  fin: { vers: 0 | 1; resoudre: (arrive: boolean) => void }[]
}

const DUREE_ECLATEMENT = 1100 // ms
const DECALAGE_PONT = 70 // ms entre deux ponts (effet d'escalier)
const LISSAGE_CAMERA = 0.42 // s : temps de réponse du ressort de la caméra
const DUREE_TIROIR = 1.9 // s : passage complet 3D ↔ 2D
const ATTENTE_PLAN = 1500 // ms au plus à attendre le plan 2D (position, image) avant de continuer sans lui
const MER_AU_REPOS = 30_000 // ms : au-delà sans rien toucher, la mer se fige et plus rien n'est dessiné
const IPS_MER_AU_REPOS = 30 // images par seconde de la houle quand rien d'autre ne bouge
const HAUTEUR_PLAN = 1.6 // m : l'image du plan flotte juste au-dessus des cloisons de la tranche
// Préréglages : profil (côté tribord, à hauteur d'homme au-dessus de l'eau) et dessus (proue à droite, ou en haut en portrait).
const VUE_PROFIL = { azimut: 0, polaire: 1.46 }
const VUE_DESSUS_PAYSAGE = { azimut: 0, polaire: 0.0001 }
const VUE_DESSUS_PORTRAIT = { azimut: -Math.PI / 2, polaire: 0.0001 }
// Orientation de la caméra (angles d'OrbitControls : polaire depuis la verticale, azimut autour
// de l'axe vertical, 0 = côté tribord). Vue d'ensemble : de trois quarts, proue à droite.
// En portrait la hauteur ne manque pas : vue plus plongeante, ponts bien écartés. En paysage,
// vue plus rasante : chaque pont paraît moins profond et la pile tient en hauteur.
const VUE_ENSEMBLE_PORTRAIT = { azimut: 0.3, polaire: 1.02 }
const VUE_ENSEMBLE_PAYSAGE = { azimut: 0.22, polaire: 1.15 }
// Navire assemblé : trois quarts avant, assez bas pour voir l'horizon et le ciel au-dessus de la mer.
const VUE_TROIS_QUARTS_PORTRAIT = { azimut: 0.42, polaire: 1.2 }
const VUE_TROIS_QUARTS_PAYSAGE = { azimut: 0.4, polaire: 1.3 }
// Pont focalisé : en portrait, on regarde depuis l'arrière, proue en haut de l'écran (le pont
// occupe la hauteur) ; en paysage, de trois quarts, plus en plongée.
const VUE_FOCUS_PORTRAIT = { azimut: -Math.PI / 2, polaire: 0.62 }
const VUE_FOCUS_PAYSAGE = { azimut: 0.22, polaire: 0.82 }
const AMPLITUDE_ROTATION = 0.14 // rad
const FACADE_ECLATEE = 0.22 // opacité des cloisons extérieures dans la vue éclatée
const ECHELLE_CLOISONS = 0.5 // hauteur des cloisons de cabines (rendu « maquette »)
const PERIODE_ROTATION = 26 // s
const REPRISE_ROTATION = 7000 // ms sans contact avant de reprendre la rotation
const HAUTEUR_EPINGLE = 0.4 // m au-dessus du sol du pont

const ease = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
const amortir = (v: number, cible: number, dt: number, k = 8) => v + (cible - v) * (1 - Math.exp(-dt * k))

export class Accueil3D {
  /** Résolue quand le modèle est chargé et affiché ; rejetée si WebGL ou le GLB manquent. */
  readonly pret: Promise<void>

  private racine: HTMLDivElement
  private calque: HTMLDivElement
  private renderer: THREE.WebGLRenderer | null = null
  private scene = new THREE.Scene()
  private camera = new THREE.PerspectiveCamera(30, 1, 1, 5000)
  private controles: OrbitControls | null = null
  private navire = new THREE.Group()
  private ponts: PontInterne[] = []
  private coque: { noeud: THREE.Object3D; materiaux: THREE.MeshStandardMaterial[]; opacite: number } | null = null
  private ombre: THREE.Mesh | null = null
  private epingles: EpingleInterne[] = []
  private ecouteurs = new Set<(s: SelectionAccueil) => void>()
  private options: Required<Omit<OptionsAccueil, 'marges' | 'pas' | 'flottaison' | 'qualite'>> & { marges: Required<MargesAccueil>; pas?: number; flottaison?: number }
  private mouvementsReduits: boolean

  // État demandé (appliqué dès que le modèle est prêt)
  private eclate: boolean
  private focus: number | null = null
  private vous: VousAccueil | null = null
  private lieux: LieuAccueil[] = []

  // Position « vous »
  private halo = new THREE.Group()
  private haloDisque: THREE.Mesh
  private haloOnde: THREE.Mesh
  private etiquetteVous: HTMLDivElement

  // Caméra et interaction
  /** Pose visée par le ressort de la caméra (null : la caméra est libre). */
  private but: PoseCamera | null = null
  private vitesses = { x: 0, y: 0, z: 0, rayon: 0, polaire: 0, azimut: 0 }
  private vueCourante: VueMaquette = 'trois-quarts'
  private interaction = false
  private derniereInteraction = -Infinity
  private phaseRotation = 0
  private pointeur: { x: number; y: number; t: number } | null = null
  private survol: number | null = null
  private survolEnAttente: { x: number; y: number } | null = null
  private raycaster = new THREE.Raycaster()
  private derniereImage = 0
  private observateur: ResizeObserver | null = null
  private libere = false
  private suspendu = false
  private choisi: string | null = null
  private largeur = 1
  private hauteur = 1

  // Décor, rendu à la demande
  private env: Environnement | null = null
  private qualite: Qualite
  private invalide = true
  private dernierRendu = 0
  private derniereActivite = 0
  private t0 = performance.now()
  private visibleEcran = true
  private visibilite: IntersectionObserver | null = null
  private rendus = 0
  private perte = new Set<(raison: string) => void>()
  private tape: { x: number; y: number; t: number; minuterie: ReturnType<typeof setTimeout> } | null = null

  // Passage 3D ↔ 2D (tiroir)
  private tiroir: TiroirInterne | null = null
  private voile: THREE.Mesh

  constructor(conteneur: HTMLElement, glb: string | ArrayBuffer, options: OptionsAccueil = {}) {
    injecterStyle()
    this.mouvementsReduits = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
    this.options = {
      eclate: options.eclate ?? true,
      animations: options.animations ?? !this.mouvementsReduits,
      intro: (options.intro ?? true) && (options.animations ?? !this.mouvementsReduits),
      rotationAuto: options.rotationAuto ?? !this.mouvementsReduits,
      pas: options.pas,
      mention: options.mention ?? MENTION_PAR_DEFAUT,
      marges: { haut: 0, bas: 0, gauche: 0, droite: 0, ...options.marges },
      flottaison: options.flottaison,
    }
    this.qualite = !options.qualite || options.qualite === 'auto' ? qualiteAuto() : options.qualite
    this.eclate = this.options.eclate
    this.voile = creerVoile()

    this.racine = document.createElement('div')
    this.racine.className = 'a3d'
    this.calque = document.createElement('div')
    this.calque.className = 'a3d-calque'
    const chargement = document.createElement('div')
    chargement.className = 'a3d-chargement'
    chargement.setAttribute('role', 'status')
    chargement.innerHTML = '<span class="a3d-roue" aria-hidden="true"></span>Chargement du navire…'
    this.racine.append(this.calque, chargement)
    if (this.options.mention) {
      const mention = document.createElement('div')
      mention.className = 'a3d-mention'
      mention.textContent = this.options.mention
      this.racine.append(mention)
    }
    conteneur.append(this.racine)

    this.etiquetteVous = document.createElement('div')
    this.etiquetteVous.className = 'a3d-vous cache'
    this.etiquetteVous.innerHTML = '<b>Vous êtes à peu près ici</b>'
    this.calque.append(this.etiquetteVous)

    // Halo de position : disque dégradé + onde qui s'élargit (zone probable, pas un point)
    this.haloDisque = new THREE.Mesh(
      new THREE.CircleGeometry(1, 64).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: texturePosition(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }),
    )
    this.haloOnde = new THREE.Mesh(
      new THREE.RingGeometry(0.92, 1, 64).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: CHARTE.marine, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }),
    )
    this.haloDisque.renderOrder = 10
    this.haloOnde.renderOrder = 11
    this.halo.add(this.haloDisque, this.haloOnde)
    this.halo.visible = false

    this.pret = this.demarrer(glb).then(
      () => {
        chargement.remove()
      },
      (e) => {
        chargement.textContent = 'La vue 3D du navire n’est pas disponible sur cet appareil.'
        chargement.classList.add('erreur')
        throw e
      },
    )
  }

  // ================================================================== API publique

  /** Écarte les ponts (vrai) ou rassemble le navire (faux), avec animation. */
  eclater(actif: boolean) {
    this.annulerIntro()
    this.eclate = actif
    if (this.ponts.length) this.appliquerDisposition(this.options.animations)
  }

  /** Met un lieu en avant (épingle jaune, nom toujours affiché), ou aucun. */
  choisirLieu(id: string | null) {
    this.choisi = id
    this.invalider()
  }

  /** Préréglage de caméra : trois quarts (vue d'ensemble), profil (côté tribord) ou dessus. */
  vue(v: VueMaquette) {
    this.vueCourante = v
    this.focus = null
    if (this.ponts.length && !this.tiroir) this.appliquerDisposition(this.options.animations)
  }

  get vueActive(): VueMaquette {
    return this.vueCourante
  }

  /**
   * Fait sortir la tranche du pont comme un tiroir, la monte et la pivote jusqu'à la poser exactement comme le
   * plan 2D (position et échelle données par `source`). Résolue avec true à l'arrivée, false si un autre passage
   * l'interrompt. Instantané si l'appareil demande des mouvements réduits.
   */
  versPlan(pont: number, source: SourcePlan): Promise<boolean> {
    return this.lancerTiroir(pont, 1, source)
  }

  /** Chemin inverse : la tranche quitte la position du plan 2D et rentre dans le navire. */
  versNavire(pont: number, source: SourcePlan): Promise<boolean> {
    return this.lancerTiroir(pont, 0, source)
  }

  /**
   * Pose la tranche du pont en vue de dessus, exactement comme le plan 2D affiché (sans animation), et dessine
   * cette image : la vue 3D peut alors apparaître par-dessus le plan sans que rien ne bouge. Ensuite : versNavire().
   */
  async poserSurPlan(numero: number, source: SourcePlan): Promise<boolean> {
    const p = this.ponts.find((q) => q.numero === numero)
    const m = source.projection()
    if (!p || !m || !this.controles) return false
    let depart: PoseCamera | null = null
    if (this.tiroir && this.tiroir.pont !== p) {
      depart = this.tiroir.depart
      this.fermerTiroir(false)
    }
    const t = this.tiroir ?? this.ouvrirTiroir(p, source, depart ?? this.poseVue())
    t.source = source
    t.derniereProjection = m
    t.arrivee = this.calculerArrivee(t, m)
    const image = await source.image().catch(() => null)
    if (this.tiroir !== t || this.libere) return false
    this.poserImage(t, image)
    t.u = 1
    t.vers = 1
    t.vitesse = 0
    this.appliquerTiroir(t)
    this.rendre(performance.now())
    return true
  }

  /** Appelé si le contexte WebGL est perdu (la vue doit alors passer en 2D). */
  surPerte(cb: (raison: string) => void): () => void {
    this.perte.add(cb)
    return () => this.perte.delete(cb)
  }

  /** Demande une nouvelle image (le rendu se fait à la demande). */
  invalider() {
    this.invalide = true
  }

  /** Remplace les lieux épinglés. Les coordonnées sont en mètres, repère du modèle. */
  definirLieux(lieux: LieuAccueil[]) {
    this.lieux = lieux.slice()
    if (this.ponts.length) this.construireEpingles()
    this.invalider()
  }

  /** Met en avant le pont du passager et, si x et y sont connus, une zone probable pulsée. */
  definirVous(v: VousAccueil | null) {
    this.vous = v ? { ...v } : null
    if (this.ponts.length) this.appliquerVous()
  }

  /** Amène la caméra sur un pont et atténue les autres ; null revient à la vue d'ensemble. */
  focaliserPont(pont: number | null) {
    if (this.minuterieIntro) {
      // Focalisation demandée pendant l'intro : on part directement de la vue éclatée
      this.annulerIntro()
      this.eclate = this.options.eclate
    }
    this.focus = pont !== null && this.ponts.some((p) => p.numero === pont) ? pont : null
    if (this.ponts.length) this.appliquerDisposition(this.options.animations)
  }

  /** Appelé quand le passager touche un pont ou un lieu. Renvoie une fonction de désabonnement. */
  surSelection(cb: (s: SelectionAccueil) => void): () => void {
    this.ecouteurs.add(cb)
    return () => this.ecouteurs.delete(cb)
  }

  /** Change la zone couverte par l'interface et recadre. */
  definirMarges(marges: MargesAccueil) {
    this.options.marges = { haut: 0, bas: 0, gauche: 0, droite: 0, ...marges }
    this.redimensionner()
  }

  /** Appels de dessin et triangles de la dernière image, images dessinées depuis le début (mesure des performances). */
  get infoRendu(): { appels: number; triangles: number; images: number; qualite: Qualite; pixels: number } {
    const r = this.renderer?.info.render
    return { appels: r?.calls ?? 0, triangles: r?.triangles ?? 0, images: this.rendus, qualite: this.qualite, pixels: this.renderer?.getPixelRatio() ?? 1 }
  }

  /** Numéros des ponts présents dans le modèle, du bas vers le haut. */
  get numerosPonts(): number[] {
    return this.ponts.map((p) => p.numero)
  }

  /** À appeler si la taille du conteneur change sans que le ResizeObserver le voie. */
  redimensionner() {
    if (!this.renderer || this.libere) return
    const r = this.racine.getBoundingClientRect()
    this.largeur = Math.max(1, Math.round(r.width))
    this.hauteur = Math.max(1, Math.round(r.height))
    this.renderer.setSize(this.largeur, this.hauteur, false)
    const ratio = this.renderer.getPixelRatio()
    this.env?.redimensionner(this.largeur * ratio, this.hauteur * ratio)
    this.racine.classList.toggle('etroit', this.largeur < 560)
    this.camera.aspect = this.largeur / this.hauteur
    const m = this.options.marges
    this.camera.setViewOffset(this.largeur, this.hauteur, (m.droite - m.gauche) / 2, (m.bas - m.haut) / 2, this.largeur, this.hauteur)
    this.camera.updateProjectionMatrix()
    this.invalider()
    if (!this.ponts.length || this.tiroir) return
    const pas = this.calculerPas()
    if (pas !== this.pasEffectif) {
      this.pasEffectif = pas
      this.appliquerDisposition(false)
    } else this.cadrer(false)
  }

  /**
   * Met le rendu en pause pendant que l'écran d'accueil est caché (batterie), ou le reprend.
   * Contrairement à liberer(), le modèle reste chargé : le retour est immédiat.
   */
  suspendre(oui: boolean) {
    this.suspendu = oui
    if (!this.renderer || this.libere) return
    this.majBoucle()
    if (!oui) {
      this.derniereActivite = performance.now()
      this.redimensionner()
    }
  }

  /** La boucle ne tourne que si la vue est affichée et à l'écran (IntersectionObserver). */
  private majBoucle() {
    if (!this.renderer || this.libere) return
    const active = !this.suspendu && this.visibleEcran && this.ponts.length > 0
    this.derniereImage = 0
    this.renderer.setAnimationLoop(active ? this.boucle : null)
  }

  /** Arrête le rendu et libère la mémoire (GPU et DOM). */
  liberer() {
    if (this.libere) return
    this.libere = true
    this.annulerIntro()
    if (this.tape) clearTimeout(this.tape.minuterie)
    for (const f of this.tiroir?.fin ?? []) f.resoudre(false)
    this.observateur?.disconnect()
    this.visibilite?.disconnect()
    this.renderer?.setAnimationLoop(null)
    this.controles?.dispose()
    this.env?.liberer()
    this.env = null
    this.scene.environment = null
    if (this.tiroir?.image) this.tiroir.image.texture.dispose()
    this.scene.add(this.voile)
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh
      if (m.isMesh) {
        m.geometry.dispose()
        for (const mat of Array.isArray(m.material) ? m.material : [m.material]) {
          ;(mat as THREE.MeshBasicMaterial).map?.dispose()
          mat.dispose()
        }
      }
    })
    if (this.renderer) {
      this.renderer.domElement.removeEventListener('pointerdown', this.surPointeurBas)
      this.renderer.domElement.removeEventListener('pointerup', this.surPointeurHaut)
      this.renderer.domElement.removeEventListener('pointermove', this.surPointeurMouvement)
      this.renderer.domElement.removeEventListener('pointerleave', this.surPointeurSortie)
      this.renderer.domElement.removeEventListener('webglcontextlost', this.surContextePerdu)
      this.renderer.dispose()
      this.renderer.forceContextLoss()
    }
    this.ecouteurs.clear()
    this.perte.clear()
    this.racine.remove()
  }

  private annulerIntro() {
    if (this.minuterieIntro) clearTimeout(this.minuterieIntro)
    this.minuterieIntro = null
  }

  // ================================================================== chargement

  private async demarrer(glb: string | ArrayBuffer) {
    const haute = this.qualite === 'haute'
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: haute ? 'high-performance' : 'default' })
    this.renderer = renderer
    // Pixels : 2 au plus sur ordinateur, 1,5 sur téléphone (au-delà, l'œil ne voit pas la différence, la batterie si).
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, haute ? 2 : 1.5))
    renderer.setClearColor(0x000000, 0)
    // Tone mapping neutre (Khronos PBR Neutral) : le ciel et les reflets restent doux sans ternir le jaune de la coque.
    renderer.toneMapping = THREE.NeutralToneMapping
    renderer.toneMappingExposure = 1.0
    // Rendu logiciel (machine virtuelle, pilote graphique absent) : qualité basse d'emblée.
    if (rendulogiciel(renderer)) {
      this.qualite = 'basse'
      renderer.setPixelRatio(1)
    }
    renderer.domElement.className = 'a3d-canevas'
    renderer.domElement.setAttribute('aria-label', 'Le navire en 3D : touchez un pont pour voir son plan, double-cliquez pour centrer')
    renderer.domElement.setAttribute('role', 'img')
    renderer.domElement.dataset.qualite = this.qualite
    renderer.domElement.dataset.pixels = String(renderer.getPixelRatio())
    renderer.domElement.addEventListener('webglcontextlost', this.surContextePerdu)
    this.racine.prepend(renderer.domElement)
    this.camera.layers.enable(1) // calque 1 : voile et image du plan, ni reflétés ni touchables
    this.camera.layers.enable(2) // calque 2 : intérieur des ponts, pas reflété dans la mer
    this.raycaster.layers.enable(2)

    // Lumière : le ciel (PMREM) donne l'ambiance ; un soleil chaud et une contre-lumière froide dessinent les volumes.
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x8c96c4, this.options.flottaison === undefined ? 1.9 : 0.55))
    const soleil = new THREE.DirectionalLight(0xfff3e0, 1.9)
    soleil.position.set(-60, 120, 90)
    this.scene.add(soleil)
    const contre = new THREE.DirectionalLight(0xdfe4ff, 0.45)
    contre.position.set(80, 40, -100)
    this.scene.add(contre)
    this.scene.add(this.voile)

    const controles = new OrbitControls(this.camera, renderer.domElement)
    this.controles = controles
    controles.enableDamping = true
    controles.dampingFactor = 0.085
    controles.enablePan = false
    controles.zoomToCursor = true
    controles.rotateSpeed = 0.6
    controles.zoomSpeed = 0.9
    controles.minPolarAngle = 0
    controles.maxPolarAngle = 1.5
    controles.addEventListener('start', () => {
      this.interaction = true
      this.but = null
      this.derniereActivite = performance.now()
    })
    controles.addEventListener('end', () => {
      this.interaction = false
      this.derniereInteraction = performance.now()
      this.phaseRotation = 0
    })
    renderer.domElement.addEventListener('pointerdown', this.surPointeurBas)
    renderer.domElement.addEventListener('pointerup', this.surPointeurHaut)
    renderer.domElement.addEventListener('pointermove', this.surPointeurMouvement)
    renderer.domElement.addEventListener('pointerleave', this.surPointeurSortie)

    const loader = new GLTFLoader()
    loader.setMeshoptDecoder(MeshoptDecoder)
    const gltf = typeof glb === 'string' ? await loader.loadAsync(glb) : await loader.parseAsync(glb, '')
    if (this.libere) return
    this.preparerModele(gltf.scene)
    this.scene.add(this.navire, this.halo)

    if (this.options.flottaison !== undefined) {
      const b = new THREE.Box3().setFromObject(this.navire)
      this.env = new Environnement(renderer, this.scene, { qualite: this.qualite, flottaison: this.options.flottaison, centre: b.getCenter(new THREE.Vector3()) })
      this.env.preparerReflet(this.camera)
      soleil.position.copy(this.env.soleil).multiplyScalar(200)
    } else {
      this.ombre = creerOmbre(this.navire)
      this.scene.add(this.ombre)
    }

    this.observateur = new ResizeObserver(() => this.redimensionner())
    this.observateur.observe(this.racine)
    if (typeof IntersectionObserver === 'function') {
      this.visibilite = new IntersectionObserver(([e]) => {
        this.visibleEcran = e.isIntersecting
        this.majBoucle()
      })
      this.visibilite.observe(this.racine)
    }
    this.redimensionner()

    // Intro : le navire arrive assemblé, puis s'éclate
    const intro = this.eclate && this.options.intro
    if (intro) this.eclate = false
    this.appliquerDisposition(false)
    this.construireEpingles()
    this.appliquerVous()
    this.derniereActivite = performance.now()
    this.majBoucle()
    if (intro) {
      this.minuterieIntro = setTimeout(() => {
        this.minuterieIntro = null
        if (!this.libere) this.eclater(true)
      }, 450)
    }
  }

  private surContextePerdu = (e: Event) => {
    e.preventDefault()
    for (const cb of this.perte) cb('contexte WebGL perdu')
  }

  private minuterieIntro: ReturnType<typeof setTimeout> | null = null

  private preparerModele(gltfScene: THREE.Object3D) {
    const remplacer = (noeud: THREE.Object3D, role?: Role) => {
      const materiaux: THREE.MeshStandardMaterial[] = []
      noeud.traverse((o) => {
        const m = o as THREE.Mesh
        if (!m.isMesh) return
        const source = Array.isArray(m.material) ? m.material : [m.material]
        const nouveaux = source.map((s) => {
          const std = s as THREE.MeshStandardMaterial
          // Matériau physique mat (rendu « maquette ») : il reçoit la lumière du ciel ; les vitrages la reflètent.
          const vitre = /vitrage|hublot/i.test(std.name)
          const mat = new THREE.MeshStandardMaterial({
            name: std.name,
            color: (role && COULEURS_ROLE[role]?.[std.name]) ?? COULEURS[std.name] ?? std.color ?? 0xffffff,
            map: std.map ?? null,
            side: std.side,
            roughness: vitre ? 0.18 : 0.78,
            metalness: vitre ? 0.25 : 0,
            envMapIntensity: vitre ? 1.2 : 0.85,
            // Le GLB allégé n'a pas de normales (facettes calculées au pixel) : rendu « maquette », fichier plus léger.
            flatShading: true,
          })
          if (std.map) mat.color.set(0xffffff)
          materiaux.push(mat)
          s.dispose()
          return mat
        })
        m.material = Array.isArray(m.material) ? nouveaux : nouveaux[0]
      })
      return materiaux
    }

    const enfants = [...gltfScene.children]
    const brut: PontInterne[] = []
    for (const noeud of enfants) {
      const numero = Number(noeud.userData?.pont)
      if (noeud.name === 'Coque') {
        this.coque = { noeud, materiaux: remplacer(noeud), opacite: 1 }
      } else if (Number.isFinite(numero) && /^Pont_\d+$/.test(noeud.name)) {
        const roles = new Map<Role, { noeud: THREE.Object3D; materiaux: THREE.MeshStandardMaterial[] }>()
        for (const g of noeud.children) {
          const role = g.name.slice(noeud.name.length + 1) as Role
          roles.set(role, { noeud: g, materiaux: remplacer(g, role) })
          // Intérieur du pont (caché par les façades sur le navire assemblé) : calque 2, absent du reflet dans la mer.
          if (!ROLES_REFLETS.has(role)) g.traverse((o) => o.layers.set(2))
        }
        noeud.updateMatrixWorld(true)
        brut.push({
          numero,
          index: 0,
          noeud,
          altitude: Number(noeud.userData.altitude_m) || new THREE.Box3().setFromObject(noeud).min.y,
          boite: new THREE.Box3().setFromObject(roles.get('sol')?.noeud ?? noeud),
          roles,
          aCabines: roles.has('cabines'),
          y: 0,
          yDepart: 0,
          yCible: 0,
          tDebut: 0,
          opacite: 1,
          opaciteCible: 1,
          facade: 1,
          facadeCible: 1,
          etiquette: document.createElement('button'),
          largeurEtiquette: 64,
          lisere: new THREE.Group(),
        })
      }
      this.navire.add(noeud)
    }
    // Cloisons abaissées (style maquette) : on voit le sol de chaque cabine et de chaque salle d'en haut.
    for (const p of brut) {
      for (const role of ['cabines', 'cloisons'] as const) {
        const g = p.roles.get(role)?.noeud
        if (g) {
          g.scale.y = ECHELLE_CLOISONS
          g.position.y = p.altitude * (1 - ECHELLE_CLOISONS)
        }
      }
    }
    brut.sort((a, b) => a.altitude - b.altitude)
    brut.forEach((p, i) => (p.index = i))
    this.ponts = brut
    if (!brut.length) throw new Error('Aucun nœud « Pont_N » dans le GLB')

    for (const p of brut) {
      p.lisere = creerLisere(p)
      p.noeud.add(p.lisere)
      const e = p.etiquette
      e.type = 'button'
      e.className = 'a3d-pont'
      e.innerHTML = `<span class="a3d-pont-num">Pont ${p.numero}</span><span class="a3d-pont-desc"></span><span class="a3d-pont-vous">Vous</span>`
      e.addEventListener('click', (ev) => {
        ev.stopPropagation()
        this.emettre({ type: 'pont', pont: p.numero })
      })
      e.addEventListener('pointerenter', () => this.definirSurvol(p.numero))
      e.addEventListener('pointerleave', () => this.definirSurvol(null))
      this.calque.append(e)
    }
    this.mettreAJourDescriptions()
  }

  // ================================================================== disposition

  private appliquerDisposition(anime: boolean) {
    const maintenant = performance.now()
    const base = this.ponts[0].altitude
    const focus = this.focus !== null ? this.ponts.find((p) => p.numero === this.focus)! : null
    const n = this.ponts.length
    for (const p of this.ponts) {
      const cible = this.eclate ? base + p.index * this.pasEffectif - p.altitude : 0
      if (cible !== p.yCible || !anime) {
        p.yDepart = anime ? p.y : cible
        p.yCible = cible
        // En s'éclatant, le haut part d'abord ; en se rassemblant, le bas d'abord.
        const rang = this.eclate ? n - 1 - p.index : p.index
        p.tDebut = maintenant + (anime ? rang * DECALAGE_PONT : -DUREE_ECLATEMENT)
        if (!anime) p.y = p.noeud.position.y = cible
      }
      if (!focus) p.opaciteCible = 1
      else if (p === focus) p.opaciteCible = 1
      // On retire les ponts du dessus : avec toutes leurs cloisons, même en fantôme, ils voileraient le pont choisi.
      else if (p.index > focus.index) p.opaciteCible = 0
      else p.opaciteCible = 0.14
      // Vue éclatée : cloisons extérieures en fantôme, pour garder la silhouette du navire
      p.facadeCible = focus ? 0 : this.eclate ? FACADE_ECLATEE : 1
      if (!anime) {
        p.opacite = p.opaciteCible
        p.facade = p.facadeCible
      }
    }
    this.coqueCible = this.eclate || focus ? 0 : 1
    if (this.coque && !anime) this.coque.opacite = this.coqueCible
    this.appliquerOpacites()
    this.cadrer(anime)
    this.calque.classList.toggle('eclate', this.eclate)
    this.calque.classList.toggle('focus', !!focus)
  }

  private coqueCible = 1
  private pasEffectif = 15

  /** Rapport largeur / hauteur de la partie de la vue non couverte par l'interface. */
  private aspectUtile(): number {
    const m = this.options.marges
    return Math.max(1, this.largeur - m.gauche - m.droite) / Math.max(1, this.hauteur - m.haut - m.bas)
  }

  /**
   * Écart entre ponts éclatés : calculé pour que la pile remplisse la hauteur disponible quand
   * la largeur limite le navire (portrait), sans descendre sous 12 m (paysage : pile serrée).
   */
  private calculerPas(): number {
    if (this.options.pas) return this.options.pas
    const m = this.options.marges
    const largeurPx = Math.max(100, this.largeur - m.gauche - m.droite - this.largeurEtiquettes())
    const hauteurPx = Math.max(100, this.hauteur - m.haut - m.bas)
    const b = new THREE.Box3()
    for (const p of this.ponts) b.union(p.boite)
    const L = b.max.x - b.min.x
    const W = b.max.z - b.min.z
    const { azimut: a, polaire } = this.vueEnsemble()
    const e = Math.PI / 2 - polaire // hauteur de vue au-dessus de l'horizon
    const pxParM = largeurPx / (L * Math.cos(a) + W * Math.sin(a))
    const profondeur = (L * Math.sin(a) + W * Math.cos(a)) * Math.sin(e) + 14 * Math.cos(e) // un pont vu en biais + la cheminée
    const remplir = ((0.8 * hauteurPx) / pxParM - profondeur) / (Math.max(1, this.ponts.length - 1) * Math.cos(e))
    // Au minimum, chaque pont reste visible aux trois quarts (sinon la pile devient illisible)
    const minimum = (0.75 * (L * Math.sin(a) + W * Math.cos(a)) * Math.tan(e))
    return Math.round(THREE.MathUtils.clamp(Math.max(remplir, minimum), 12, 60))
  }

  private vueEnsemble() {
    return this.aspectUtile() < 0.9 ? VUE_ENSEMBLE_PORTRAIT : VUE_ENSEMBLE_PAYSAGE
  }

  /** Largeur réservée aux étiquettes des ponts, à gauche de la vue éclatée. */
  private largeurEtiquettes(): number {
    return Math.max(0, ...this.ponts.map((p) => p.largeurEtiquette)) + 14
  }

  /** Boîte englobante de la disposition visée (ponts écartés ou non), en repère three.js. */
  private boiteCible(seulement?: PontInterne): THREE.Box3 {
    const b = new THREE.Box3()
    for (const p of seulement ? [seulement] : this.ponts) {
      if (!seulement && p.opaciteCible === 0) continue
      const bp = p.boite.clone()
      bp.min.y = Math.min(bp.min.y, p.altitude)
      bp.max.y = Math.max(bp.max.y, p.altitude + 3)
      bp.translate(new THREE.Vector3(0, p.yCible, 0))
      b.union(bp)
    }
    if (!seulement && !this.eclate && this.coque) b.union(new THREE.Box3().setFromObject(this.coque.noeud))
    return b
  }

  /** Calcule cible et distance de caméra pour que la boîte tienne dans la vue. */
  private cadrage(boite: THREE.Box3, polaire: number, azimut: number, marge: number, gaucheSupp = 0) {
    const centre = boite.getCenter(new THREE.Vector3())
    const dir = new THREE.Vector3(Math.sin(polaire) * Math.sin(azimut), Math.cos(polaire), Math.sin(polaire) * Math.cos(azimut))
    const avant = dir.clone().negate()
    const droite = new THREE.Vector3().crossVectors(avant, new THREE.Vector3(0, 1, 0)).normalize()
    const haut = new THREE.Vector3().crossVectors(droite, avant)
    const m = this.options.marges
    const utileV = Math.max(0.2, (this.hauteur - m.haut - m.bas) / this.hauteur)
    const utileH = Math.max(0.2, (this.largeur - m.gauche - m.droite - gaucheSupp) / this.largeur)
    const tanV = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) * utileV
    const tanH = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) * this.camera.aspect * utileH
    let d = 0
    const v = new THREE.Vector3()
    for (let i = 0; i < 8; i++) {
      v.set(i & 1 ? boite.max.x : boite.min.x, i & 2 ? boite.max.y : boite.min.y, i & 4 ? boite.max.z : boite.min.z).sub(centre)
      const z = v.dot(dir)
      d = Math.max(d, z + Math.abs(v.dot(droite)) / tanH, z + Math.abs(v.dot(haut)) / tanV)
    }
    d *= marge
    // Place réservée à gauche (étiquettes des ponts) : on décale la cible pour pousser le navire à droite
    const metresParPixel = (2 * d * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2))) / this.hauteur
    centre.addScaledVector(droite, -(gaucheSupp / 2) * metresParPixel)
    return { cible: centre, distance: d }
  }


  /** Pose de caméra du préréglage courant (ou du pont focalisé), cadrée sur la disposition visée. */
  private poseVue(): PoseCamera {
    const focus = this.focus !== null ? this.ponts.find((p) => p.numero === this.focus)! : null
    const portrait = this.aspectUtile() < 0.9
    const ens = this.eclate ? this.vueEnsemble() : portrait ? VUE_TROIS_QUARTS_PORTRAIT : VUE_TROIS_QUARTS_PAYSAGE
    const o = focus
      ? portrait ? VUE_FOCUS_PORTRAIT : VUE_FOCUS_PAYSAGE
      : this.vueCourante === 'profil' ? VUE_PROFIL
      : this.vueCourante === 'dessus' ? (portrait ? VUE_DESSUS_PORTRAIT : VUE_DESSUS_PAYSAGE)
      : ens
    const boite = this.boiteCible()
    const etiquettes = this.eclate ? this.largeurEtiquettes() : 0
    if (focus) {
      const f = this.cadrage(this.boiteCible(focus), o.polaire, o.azimut, 1.1)
      return { cible: f.cible, rayon: f.distance, polaire: o.polaire, azimut: o.azimut }
    }
    const vue = this.cadrage(boite, o.polaire, o.azimut, 1.04, etiquettes)
    // L'oscillation automatique fait varier l'azimut : on cadre alors au pire des cas.
    const rayon = this.options.rotationAuto && o === ens
      ? Math.max(
        vue.distance,
        this.cadrage(boite, o.polaire, o.azimut + AMPLITUDE_ROTATION, 1.04, etiquettes).distance,
        this.cadrage(boite, o.polaire, o.azimut - AMPLITUDE_ROTATION, 1.04, etiquettes).distance,
      )
      : vue.distance
    return { cible: vue.cible, rayon, polaire: o.polaire, azimut: o.azimut }
  }

  /** Distance de la vue d'ensemble : sert d'échelle aux limites de zoom. */
  private distanceEnsemble(): number {
    const ens = this.vueEnsemble()
    return this.cadrage(this.boiteCible(), ens.polaire, ens.azimut, 1.04, this.eclate ? this.largeurEtiquettes() : 0).distance
  }

  private cadrer(anime: boolean) {
    if (!this.controles || this.tiroir) return
    const pose = this.poseVue()
    const ensemble = this.distanceEnsemble()
    this.controles.minDistance = Math.min(pose.rayon, ensemble) * 0.15
    this.controles.maxDistance = ensemble * 2.2
    this.allerA(pose, anime)
  }

  /** Amène la caméra sur une pose : ressort critique (interrompable par le moindre geste) ou saut immédiat. */
  private allerA(pose: PoseCamera, anime: boolean) {
    const c = this.controles
    if (!c) return
    const actuelle = poseDepuis(this.camera, c.target)
    if (!anime || !this.options.animations || actuelle.rayon === 0) {
      this.but = null
      this.vitesses = { x: 0, y: 0, z: 0, rayon: 0, polaire: 0, azimut: 0 }
      c.target.copy(pose.cible)
      appliquerPose(this.camera, pose)
      c.update()
      this.invalider()
      return
    }
    this.but = clonerPose(pose)
    this.but.azimut = plusCourt(actuelle.azimut, pose.azimut)
    this.phaseRotation = 0
    this.invalider()
  }

  /** Centre la vue sur un point du navire (double-clic) et s'en approche. */
  private centrerSur(point: THREE.Vector3) {
    const c = this.controles
    if (!c) return
    const actuelle = poseDepuis(this.camera, c.target)
    this.allerA({ ...actuelle, cible: this.borner(point.clone()), rayon: Math.max(c.minDistance * 1.3, actuelle.rayon * 0.6) }, true)
  }

  /** Garde le point regardé dans la boîte du navire (un peu élargie) : on ne peut pas se perdre. */
  private borner(v: THREE.Vector3): THREE.Vector3 {
    const b = this.boiteCible().expandByScalar(12)
    if (this.options.flottaison !== undefined) b.min.y = Math.max(b.min.y, this.options.flottaison)
    return b.clampPoint(v, v)
  }

  // ================================================================== lieux

  private construireEpingles() {
    for (const e of this.epingles) e.element.remove()
    this.epingles = []
    const numeros = new Set(this.ponts.map((p) => p.numero))
    for (const lieu of this.lieux) {
      if (!numeros.has(lieu.pont)) continue
      const el = document.createElement('button')
      el.type = 'button'
      el.className = 'a3d-epingle cache'
      if (lieu.couleur) el.style.setProperty('--a3d-couleur', lieu.couleur)
      const precision = lieu.approximatif ? 'position approximative' : ''
      el.setAttribute('aria-label', `${lieu.nom}, pont ${lieu.pont}${precision ? `, ${precision}` : ''}`)
      el.innerHTML =
        `<span class="a3d-epingle-rond">${pictoLieu(lieu.categorie)}</span>` +
        `<span class="a3d-epingle-nom"><b></b><small></small></span>`
      el.querySelector('b')!.textContent = lieu.nom
      el.querySelector('small')!.textContent = `Pont ${lieu.pont}${precision ? ` · ${precision}` : ''}`
      el.addEventListener('click', (ev) => {
        ev.stopPropagation()
        this.emettre({ type: 'lieu', id: lieu.id })
      })
      el.addEventListener('pointerdown', () => el.classList.add('appui'))
      const relacher = () => setTimeout(() => el.classList.remove('appui'), 1200)
      el.addEventListener('pointerup', relacher)
      el.addEventListener('pointercancel', relacher)
      el.addEventListener('pointerleave', () => el.classList.remove('appui'))
      this.calque.append(el)
      this.epingles.push({ lieu, element: el, ancre: new THREE.Vector3(), largeurNom: 0 })
    }
    this.mettreAJourDescriptions()
    // Largeur des noms mesurée une fois, pour éviter qu'ils se chevauchent
    requestAnimationFrame(() => {
      for (const e of this.epingles) e.largeurNom = (e.element.querySelector('.a3d-epingle-nom') as HTMLElement).offsetWidth
    })
  }

  /** Sous-titre de chaque pont (« Cabines, information »), tiré des données seulement. */
  private mettreAJourDescriptions() {
    for (const p of this.ponts) {
      const compte = new Map<string, number>()
      for (const l of this.lieux) if (l.pont === p.numero) compte.set(l.categorie, (compte.get(l.categorie) ?? 0) + 1)
      if (p.aCabines) compte.set('cabine', 2)
      const mots = PRIORITE_CATEGORIES.filter((c) => compte.has(c))
        .slice(0, 2)
        .map((c) => LIBELLES_CATEGORIES[c][compte.get(c)! > 1 ? 1 : 0])
      const texte = mots.join(', ')
      const desc = p.etiquette.querySelector('.a3d-pont-desc')!
      desc.textContent = texte ? texte.charAt(0).toUpperCase() + texte.slice(1) : ''
      p.etiquette.setAttribute('aria-label', `Pont ${p.numero}${texte ? ` : ${texte}` : ''}`)
    }
    requestAnimationFrame(() => {
      if (this.libere) return
      let change = false
      for (const p of this.ponts) {
        const l = p.etiquette.offsetWidth
        if (l && l !== p.largeurEtiquette) {
          p.largeurEtiquette = l
          change = true
        }
      }
      if (!change) return
      const pas = this.calculerPas()
      if (pas !== this.pasEffectif) {
        this.pasEffectif = pas
        this.appliquerDisposition(this.options.animations)
      } else if (this.focus === null) this.cadrer(this.options.animations)
    })
  }

  // ================================================================== vous

  private appliquerVous() {
    const v = this.vous
    for (const p of this.ponts) {
      const estVous = !!v && v.pont === p.numero
      p.lisere.visible = estVous
      p.etiquette.classList.toggle('vous', estVous)
    }
    const pont = v ? this.ponts.find((p) => p.numero === v.pont) : undefined
    const avecZone = !!pont && v!.x !== undefined && v!.y !== undefined
    this.halo.visible = avecZone
    this.etiquetteVous.classList.toggle('cache', !avecZone)
    if (avecZone) {
      this.halo.userData.pont = pont
      this.halo.userData.rayon = v!.rayon ?? 15
      this.halo.position.set(v!.x!, pont!.altitude + 0.12, -v!.y!)
    }
  }

  // ================================================================== boucle

  /**
   * Boucle d'animation. Rien n'est dessiné tant que rien ne bouge : ni caméra, ni ponts, ni passage 3D ↔ 2D.
   * Seule la houle demande des images au repos (30 par seconde au plus), et plus du tout après 30 s sans contact.
   */
  private boucle = () => {
    if (this.libere || !this.renderer || !this.controles) return
    const maintenant = performance.now()
    // Temps écoulé réel (borné après une pause) : les mouvements gardent leur durée même si l'appareil dessine peu
    // d'images (ressorts et amortis sont stables quel que soit le pas).
    const dt = this.derniereImage ? Math.min(0.25, (maintenant - this.derniereImage) / 1000) : 1 / 60
    this.derniereImage = maintenant
    let bouge = this.animerTiroir(maintenant, dt)
    bouge = this.animerPonts(maintenant, dt) || bouge
    if (!this.tiroir) {
      bouge = this.animerCamera(maintenant, dt) || bouge
      if (this.controles.enabled) bouge = this.controles.update() || bouge
      if (bouge) this.limiterCamera()
    }
    bouge = this.animerVous(maintenant) || bouge
    if (this.survolEnAttente) {
      const { x, y } = this.survolEnAttente
      this.survolEnAttente = null
      this.definirSurvol(this.pontSous(x, y))
    }
    if (bouge || this.interaction) this.derniereActivite = maintenant
    const houle = !!this.env && this.options.animations && maintenant - this.derniereActivite < MER_AU_REPOS
      && maintenant - this.dernierRendu >= 1000 / IPS_MER_AU_REPOS - 4
    if (bouge) this.surveillerCadence(dt)
    if (bouge || this.invalide || houle) this.rendre(maintenant, bouge || this.invalide)
  }

  /**
   * Dégradation propre : si les images en mouvement prennent durablement plus de 24 ms (moins de 40 par seconde),
   * on dessine moins de pixels (par quarts, jusqu'à 1 pixel par point), puis on renonce aux reflets.
   * Jamais l'inverse en cours de route.
   */
  private cadence = { moyenne: 1 / 60, lentes: 0 }
  private surveillerCadence(dt: number) {
    if (!this.renderer || dt >= 0.2) return // une pause (onglet caché, chargement) n'est pas une lenteur
    const c = this.cadence
    c.moyenne += (dt - c.moyenne) * 0.1
    c.lentes = c.moyenne > 0.024 ? c.lentes + 1 : 0
    if (c.lentes < 45) return
    c.lentes = 0
    c.moyenne = 1 / 60
    const ratio = this.renderer.getPixelRatio()
    if (ratio > 1) {
      this.renderer.setPixelRatio(Math.max(1, ratio - 0.25))
      this.renderer.domElement.dataset.pixels = String(this.renderer.getPixelRatio())
      this.redimensionner()
    } else if (this.env?.avecReflets) {
      this.env.couperReflets()
      this.renderer.domElement.dataset.qualite = this.qualite = 'basse'
    }
  }

  private rendre(maintenant: number, change = true) {
    if (!this.renderer) return
    // Plans de coupe ajustés à la distance : précision de profondeur suffisante pour les zones
    // posées à 1 cm au-dessus des dalles (garages, halls), sans scintillement.
    const rayon = this.tiroir ? this.rayonTiroir : this.camera.position.distanceTo(this.controles?.target ?? this.camera.position) || 100
    const pres = THREE.MathUtils.clamp(rayon * 0.06, 0.3, 120)
    const loin = rayon * 3 + 900
    if (Math.abs(this.camera.near - pres) > pres * 0.1 || Math.abs(this.camera.far - loin) > loin * 0.1) {
      this.camera.near = pres
      this.camera.far = loin
      this.camera.updateProjectionMatrix()
    }
    this.env?.maj((maintenant - this.t0) / 1000, this.camera, change)
    this.renderer.render(this.scene, this.camera)
    this.placerCalque()
    this.invalide = false
    this.dernierRendu = maintenant
    this.rendus++
    if (this.rendus % 15 === 0) this.renderer.domElement.dataset.images = String(this.rendus)
  }

  private animerPonts(maintenant: number, dt: number): boolean {
    let change = false
    let bouge = false
    for (const p of this.ponts) {
      const t = (maintenant - p.tDebut) / DUREE_ECLATEMENT
      const y = p.yDepart + (p.yCible - p.yDepart) * ease(t)
      if (y !== p.y) {
        p.y = y
        p.noeud.position.y = y
        bouge = true
      }
      const o = amortir(p.opacite, p.opaciteCible, dt, 7)
      const f = amortir(p.facade, p.facadeCible, dt, 6)
      if (Math.abs(o - p.opacite) > 1e-4 || Math.abs(f - p.facade) > 1e-4) change = true
      p.opacite = Math.abs(o - p.opaciteCible) < 0.002 ? p.opaciteCible : o
      p.facade = Math.abs(f - p.facadeCible) < 0.002 ? p.facadeCible : f
    }
    if (this.coque) {
      const c = amortir(this.coque.opacite, this.coqueCible, dt, 6)
      if (Math.abs(c - this.coque.opacite) > 1e-4) change = true
      this.coque.opacite = Math.abs(c - this.coqueCible) < 0.002 ? this.coqueCible : c
    }
    if (change) this.appliquerOpacites()
    return change || bouge
  }

  private appliquerOpacites() {
    const t = this.tiroir
    const tranche = t ? 1 - choregraphie(t.u).plan * (t.image ? 1 : 0) : 1
    for (const p of this.ponts) {
      const k = t?.pont === p ? tranche : 1
      for (const [role, r] of p.roles) reglerOpacite(r.noeud, r.materiaux, p.opacite * k * (role === 'facade' ? p.facade : 1))
      p.etiquette.style.opacity = String(Math.max(p.opacite, this.focus === null ? 0 : 0.35))
    }
    if (this.coque) reglerOpacite(this.coque.noeud, this.coque.materiaux, this.coque.opacite)
  }

  /** Ressort de la caméra vers sa pose visée ; renvoie vrai tant qu'elle bouge. */
  private animerCamera(maintenant: number, dt: number): boolean {
    const c = this.controles!
    if (this.but) {
      const a = poseDepuis(this.camera, c.target)
      const b = this.but
      const v = this.vitesses
      const l = LISSAGE_CAMERA
      ;[a.cible.x, v.x] = ressort(a.cible.x, v.x, b.cible.x, l, dt)
      ;[a.cible.y, v.y] = ressort(a.cible.y, v.y, b.cible.y, l, dt)
      ;[a.cible.z, v.z] = ressort(a.cible.z, v.z, b.cible.z, l, dt)
      let lr: number
      ;[lr, v.rayon] = ressort(Math.log(a.rayon), v.rayon, Math.log(b.rayon), l, dt)
      a.rayon = Math.exp(lr)
      ;[a.polaire, v.polaire] = ressort(a.polaire, v.polaire, b.polaire, l, dt)
      ;[a.azimut, v.azimut] = ressort(a.azimut, v.azimut, plusCourt(a.azimut, b.azimut), l, dt)
      const arrive = a.cible.distanceTo(b.cible) < 0.02 && Math.abs(a.rayon - b.rayon) < 0.02 && Math.abs(a.polaire - b.polaire) < 1e-4
        && Math.abs(plusCourt(a.azimut, b.azimut) - a.azimut) < 1e-4
      c.target.copy(arrive ? b.cible : a.cible)
      appliquerPose(this.camera, arrive ? b : a)
      if (arrive) {
        this.but = null
        this.vitesses = { x: 0, y: 0, z: 0, rayon: 0, polaire: 0, azimut: 0 }
      }
      return true
    }
    // Rotation automatique : légère oscillation autour du navire tant que personne ne touche
    if (this.options.rotationAuto && !this.interaction && maintenant - this.derniereInteraction > REPRISE_ROTATION) {
      const offset = this.camera.position.clone().sub(c.target)
      const sph = new THREE.Spherical().setFromVector3(offset)
      this.phaseRotation += dt
      const omega = (2 * Math.PI) / PERIODE_ROTATION
      const montee = Math.min(1, this.phaseRotation / 3) // reprise en douceur
      sph.theta += AMPLITUDE_ROTATION * omega * Math.cos(omega * this.phaseRotation) * dt * montee
      this.camera.position.copy(c.target).add(new THREE.Vector3().setFromSpherical(sph))
      return true
    }
    return false
  }

  /** Jamais sous l'eau, jamais perdu : bornes de l'angle (selon la hauteur de la caméra) et du point regardé. */
  private limiterCamera() {
    const c = this.controles!
    const cible = c.target.clone()
    this.borner(c.target)
    if (!cible.equals(c.target)) this.camera.position.add(c.target.clone().sub(cible))
    if (this.options.flottaison === undefined) return
    const rayon = this.camera.position.distanceTo(c.target)
    const garde = this.options.flottaison + 2.5
    const max = Math.min(1.5, Math.acos(THREE.MathUtils.clamp((garde - c.target.y) / Math.max(1, rayon), -1, 1)))
    c.maxPolarAngle = max
    if (this.camera.position.y < garde) {
      const sph = new THREE.Spherical().setFromVector3(this.camera.position.clone().sub(c.target))
      sph.phi = Math.min(sph.phi, max)
      this.camera.position.copy(c.target).add(new THREE.Vector3().setFromSpherical(sph))
      this.camera.lookAt(c.target)
    }
  }

  private animerVous(maintenant: number): boolean {
    if (!this.halo.visible) return false
    const pont = this.halo.userData.pont as PontInterne
    const rayon = this.halo.userData.rayon as number
    this.halo.position.y = pont.altitude + pont.y + 0.12
    const visible = pont.opacite
    const cycle = (maintenant % 2400) / 2400
    const respiration = 0.5 + 0.5 * Math.sin((maintenant / 2400) * Math.PI * 2)
    this.haloDisque.scale.setScalar(rayon * (0.94 + 0.06 * respiration))
    ;(this.haloDisque.material as THREE.MeshBasicMaterial).opacity = (0.75 + 0.25 * respiration) * visible
    this.haloOnde.scale.setScalar(rayon * (0.25 + 0.9 * cycle))
    ;(this.haloOnde.material as THREE.MeshBasicMaterial).opacity = 0.55 * (1 - cycle) * visible
    return true
  }

  /** Place les étiquettes HTML (ponts, épingles, « vous ») sur leurs points 3D. */
  private placerCalque() {
    // Pendant le passage 3D ↔ 2D, aucune étiquette : seule la tranche bouge.
    this.calque.classList.toggle('tiroir', !!this.tiroir)
    if (this.tiroir) return
    const w = this.largeur
    const h = this.hauteur
    const v = new THREE.Vector3()
    const versEcran = (p: THREE.Vector3) => {
      v.copy(p).project(this.camera)
      return { x: (v.x * 0.5 + 0.5) * w, y: (-v.y * 0.5 + 0.5) * h, z: v.z, devant: v.z < 1 }
    }
    const eclateVisuel = this.ponts.length > 1 && this.ponts[this.ponts.length - 1].y > this.pasEffectif * 1.5

    // Étiquettes des ponts : à l'arrière de chaque pont (à gauche à l'écran)
    for (const p of this.ponts) {
      const s = versEcran(new THREE.Vector3(p.boite.min.x, p.altitude + p.y + 0.5, 0))
      const gauche = Math.max(8 + this.options.marges.gauche, s.x - 8 - p.largeurEtiquette)
      // Navire assemblé : l'étiquette du pont survolé apparaît (« touchez un pont pour voir son plan »).
      const montre = (eclateVisuel || p.etiquette.classList.contains('vous') || this.focus === p.numero || this.survol === p.numero) && p.opacite > 0.05 && s.devant
      p.etiquette.classList.toggle('cache', !montre)
      p.etiquette.style.transform = `translate3d(${gauche.toFixed(1)}px, ${s.y.toFixed(1)}px, 0) translateY(-50%)`
    }

    // Épingles : visibles quand le navire est éclaté ou le pont focalisé
    const places: { x0: number; x1: number; y0: number; y1: number }[] = []
    const ordre = this.epingles
      .map((e) => {
        const p = this.ponts.find((q) => q.numero === e.lieu.pont)!
        e.ancre.set(e.lieu.x, p.altitude + p.y + HAUTEUR_EPINGLE, -e.lieu.y)
        return { e, p, s: versEcran(e.ancre) }
      })
      .sort((a, b) => a.s.z - b.s.z)
    let z = 1000
    // Le lieu choisi passe en premier pour la place de son nom, et devant les autres
    const parPriorite = [...ordre.filter((o) => o.e.lieu.id === this.choisi), ...ordre.filter((o) => o.e.lieu.id !== this.choisi)]
    for (const { e } of ordre) e.element.style.zIndex = String(e.lieu.id === this.choisi ? 4000 : z--)
    for (const { e, p, s } of parPriorite) {
      const pontFocus = this.focus === p.numero
      const montre = s.devant && p.opacite > 0.5 && (eclateVisuel || pontFocus)
      e.element.classList.toggle('cache', !montre)
      e.element.classList.toggle('grand', pontFocus)
      e.element.classList.toggle('choisi', e.lieu.id === this.choisi)
      e.element.style.transform = `translate3d(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px, 0)`
      // Nom affiché en permanence sur le pont focalisé, si la place est libre (sinon à l'appui)
      let nom = false
      if (montre && pontFocus && e.largeurNom > 0) {
        const r = { x0: s.x + 14, x1: s.x + 22 + e.largeurNom, y0: s.y - 46, y1: s.y - 10 }
        if (!places.some((q) => r.x0 < q.x1 && r.x1 > q.x0 && r.y0 < q.y1 && r.y1 > q.y0)) {
          places.push(r, { x0: s.x - 18, x1: s.x + 18, y0: s.y - 46, y1: s.y })
          nom = true
        }
      }
      e.element.classList.toggle('nom', nom)
    }

    // « Vous êtes à peu près ici »
    if (this.halo.visible) {
      const pont = this.halo.userData.pont as PontInterne
      const s = versEcran(this.halo.position)
      this.etiquetteVous.classList.toggle('cache', !s.devant || pont.opacite < 0.5)
      this.etiquetteVous.style.transform = `translate3d(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px, 0)`
    }
  }

  // ================================================================== interaction

  private surPointeurBas = (e: PointerEvent) => {
    this.pointeur = { x: e.clientX, y: e.clientY, t: performance.now() }
    this.derniereInteraction = performance.now()
    this.derniereActivite = performance.now()
  }

  /** Toucher : choisit le pont (après un court délai) ; double toucher ou double-clic : centre la vue sur ce point. */
  private surPointeurHaut = (e: PointerEvent) => {
    const p = this.pointeur
    this.pointeur = null
    if (!p || this.tiroir) return
    if (Math.hypot(e.clientX - p.x, e.clientY - p.y) > 8 || performance.now() - p.t > 600) return
    const maintenant = performance.now()
    const avant = this.tape
    if (avant && maintenant - avant.t < 320 && Math.hypot(e.clientX - avant.x, e.clientY - avant.y) < 24) {
      clearTimeout(avant.minuterie)
      this.tape = null
      const point = this.pointSous(e.clientX, e.clientY)
      if (point) this.centrerSur(point)
      return
    }
    if (avant) clearTimeout(avant.minuterie)
    const pont = this.pontSous(e.clientX, e.clientY)
    this.tape = {
      x: e.clientX,
      y: e.clientY,
      t: maintenant,
      minuterie: setTimeout(() => {
        this.tape = null
        if (pont !== null && !this.libere) this.emettre({ type: 'pont', pont })
      }, 260),
    }
  }

  private surPointeurMouvement = (e: PointerEvent) => {
    this.derniereActivite = performance.now()
    if (e.pointerType !== 'mouse' || e.buttons || this.tiroir) return
    this.survolEnAttente = { x: e.clientX, y: e.clientY }
  }

  private surPointeurSortie = () => this.definirSurvol(null)

  private definirSurvol(pont: number | null) {
    if (pont === this.survol) return
    this.survol = pont
    for (const p of this.ponts) {
      p.etiquette.classList.toggle('survol', p.numero === pont)
      // Le pont survolé s'éclaire légèrement.
      for (const r of p.roles.values()) for (const m of r.materiaux) m.emissive.setHex(p.numero === pont ? 0x2a2408 : 0x000000)
    }
    if (this.renderer) this.renderer.domElement.style.cursor = pont === null ? '' : 'pointer'
    this.invalider()
  }

  /** Point du navire visible sous un point de l'écran (coordonnées client), ou null. */
  private pointSous(clientX: number, clientY: number): THREE.Vector3 | null {
    if (!this.renderer) return null
    const r = this.renderer.domElement.getBoundingClientRect()
    const ndc = new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1)
    this.raycaster.setFromCamera(ndc, this.camera)
    for (const hit of this.raycaster.intersectObject(this.navire, true)) {
      let o: THREE.Object3D | null = hit.object
      let visible = true
      while (o) {
        if (!o.visible) visible = false
        o = o.parent
      }
      const mat = (hit.object as THREE.Mesh).material as THREE.Material
      if (visible && (!mat || mat.opacity > 0.3)) return hit.point
    }
    return null
  }

  /** Numéro du pont visible sous un point de l'écran (coordonnées client), ou null. */
  private pontSous(clientX: number, clientY: number): number | null {
    if (!this.renderer) return null
    const r = this.renderer.domElement.getBoundingClientRect()
    const ndc = new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1)
    this.raycaster.setFromCamera(ndc, this.camera)
    const cibles = this.ponts.filter((p) => p.opacite > 0.5).map((p) => p.noeud)
    for (const hit of this.raycaster.intersectObjects(cibles, true)) {
      let o: THREE.Object3D | null = hit.object
      let visible = true
      let pont: number | null = null
      while (o) {
        if (!o.visible) visible = false
        if (o.userData?.pont !== undefined && /^Pont_\d+$/.test(o.name)) pont = Number(o.userData.pont)
        o = o.parent
      }
      const mat = (hit.object as THREE.Mesh).material as THREE.Material
      if (visible && pont !== null && (!mat || mat.opacity > 0.3)) return pont
    }
    return null
  }

  private emettre(s: SelectionAccueil) {
    for (const cb of this.ecouteurs) cb(s)
  }

  // ================================================================== passage 3D ↔ 2D (tiroir)

  private rayonTiroir = 100

  private lancerTiroir(numero: number, vers: 0 | 1, source: SourcePlan): Promise<boolean> {
    let p = this.ponts.find((q) => q.numero === numero)
    if (!p || !this.controles) return Promise.resolve(false)
    let t = this.tiroir
    let depart: PoseCamera | null = null
    // Rentrer : c'est la tranche sortie, quel que soit le pont demandé, qui rentre dans le navire.
    if (t && vers === 0) p = t.pont
    if (t && t.pont !== p) {
      // Un autre pont : l'ancien tiroir est rangé d'un coup, le nouveau part de la même vue.
      depart = t.depart
      this.fermerTiroir(false)
      t = null
    }
    if (!t) {
      if (vers === 0) return Promise.resolve(true)
      t = this.ouvrirTiroir(p, source, depart ?? (this.but ? clonerPose(this.but) : poseDepuis(this.camera, this.controles.target)))
    }
    t.source = source
    if (t.vers !== vers) {
      // Demi-tour : la promesse du sens précédent est tenue pour interrompue.
      for (const f of t.fin.filter((f) => f.vers !== vers)) f.resoudre(false)
      t.fin = t.fin.filter((f) => f.vers === vers)
      t.attente = null
    }
    t.vers = vers
    this.derniereActivite = performance.now()
    this.invalider()
    const tiroir = t
    return new Promise((resoudre) => {
      tiroir.fin.push({ vers, resoudre })
      if (tiroir.u === vers && tiroir.vitesse === 0) {
        // Déjà arrivé (par exemple posé sur le plan) : rien à animer.
        this.terminerTiroir(tiroir)
        return
      }
      if (!this.options.animations) {
        // Mouvements réduits : la tranche saute à destination.
        if (vers === 1 && !tiroir.arrivee) {
          const m = source.projection()
          if (m) tiroir.arrivee = this.calculerArrivee(tiroir, m)
        }
        // (Pas d'image du plan : la vue 3D disparaît aussitôt, le plan 2D prend la place.)
        tiroir.u = vers
        this.terminerTiroir(tiroir)
      }
    })
  }

  private ouvrirTiroir(p: PontInterne, source: SourcePlan, depart: PoseCamera): TiroirInterne {
    if (this.focus !== null) {
      // Un pont mis en avant (les autres atténués) : tout le navire réapparaît, la caméra ne bouge pas pour autant.
      this.focus = null
      this.appliquerDisposition(this.options.animations)
    }
    this.but = null
    this.controles!.enabled = false
    this.definirSurvol(null)
    const groupe = new THREE.Group()
    groupe.name = `Tiroir_pont_${p.numero}`
    this.navire.add(groupe)
    groupe.add(p.noeud)
    const b = p.boite.clone().translate(new THREE.Vector3(0, p.y, 0))
    const centre = b.getCenter(new THREE.Vector3())
    const navire = this.boiteCible()
    // Le tiroir sort du côté tourné vers la caméra, d'un peu plus que la largeur du navire, puis monte au-dessus de tout.
    const cote = Math.cos(depart.azimut) >= 0 ? 1 : -1
    const largeur = b.max.z - b.min.z
    const t: TiroirInterne = {
      pont: p,
      groupe,
      u: 0,
      vers: 1,
      vitesse: 0,
      depart: clonerPose(depart),
      arrivee: null,
      pose: { pivot: new THREE.Vector3(centre.x, 0, centre.z), lacet: 0, decalage: new THREE.Vector3() },
      glisse: cote * (largeur * 1.08 + 4),
      levee: Math.max(8, navire.max.y - (p.altitude + p.y) + 10),
      hauteurPlan: p.altitude + p.y + HAUTEUR_PLAN,
      source,
      derniereProjection: null,
      image: null,
      imageDemandee: false,
      attente: null,
      fin: [],
    }
    t.pose.decalage.set(0, t.levee, t.glisse)
    this.tiroir = t
    return t
  }

  /** Vue de dessus calée sur le plan 2D (voir tiroir.ts) ; fixe aussi le lacet final de la tranche. */
  private calculerArrivee(t: TiroirInterne, m: Matrice2D): PoseCamera {
    const o = this.options.marges
    const ecran = { largeur: this.largeur, hauteur: this.hauteur, fov: this.camera.fov, decalageX: (o.droite - o.gauche) / 2, decalageY: (o.bas - o.haut) / 2 }
    t.pose.lacet = plusCourt(0, t.depart.azimut + Math.atan2(m.a, m.b))
    return poseSurPlan(m, t.source.repere, ecran, t.hauteurPlan, t.pose, t.depart.azimut)
  }

  private demanderImage(t: TiroirInterne) {
    t.imageDemandee = true
    t.source.image().then(
      (image) => {
        if (this.tiroir === t && !this.libere) {
          this.poserImage(t, image)
          this.invalider()
        }
      },
      () => {},
    )
  }

  /** Image du plan 2D posée sur la tranche, à la hauteur du plan, dans le repère du navire au repos. */
  private poserImage(t: TiroirInterne, image: { toile: HTMLCanvasElement; coins: [number, number][] } | null) {
    if (t.image) {
      t.groupe.remove(t.image.mesh)
      t.image.mesh.geometry.dispose()
      ;(t.image.mesh.material as THREE.Material).dispose()
      t.image.texture.dispose()
      t.image = null
    }
    if (!image || image.coins.length !== 4) return
    const r = t.source.repere
    const coins = image.coins.map(([x, y]) => new THREE.Vector3(r.maxX - y / r.S, t.hauteurPlan, x / r.S - r.maxY))
    const geometrie = new THREE.BufferGeometry()
    geometrie.setAttribute('position', new THREE.Float32BufferAttribute(coins.flatMap((v) => [v.x, v.y, v.z]), 3))
    geometrie.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 1, 1, 1, 0, 0, 0], 2))
    geometrie.setIndex([0, 3, 1, 1, 3, 2])
    const texture = new THREE.CanvasTexture(image.toile)
    texture.colorSpace = THREE.SRGBColorSpace
    texture.anisotropy = this.renderer?.capabilities.getMaxAnisotropy() ?? 1
    // Couleurs exactes du plan 2D : ni éclairage ni tone mapping.
    const materiau = new THREE.MeshBasicMaterial({ map: texture, transparent: true, opacity: 0, depthWrite: false, depthTest: false, toneMapped: false, side: THREE.DoubleSide })
    const mesh = new THREE.Mesh(geometrie, materiau)
    mesh.name = 'Image_du_plan'
    mesh.renderOrder = 1000
    mesh.layers.set(1)
    mesh.frustumCulled = false
    t.groupe.add(mesh)
    t.image = { mesh, texture }
  }

  /** Avance le passage ; renvoie vrai tant qu'il bouge. */
  private animerTiroir(maintenant: number, dt: number): boolean {
    const t = this.tiroir
    if (!t) return false
    const cible = t.vers
    if (t.u === cible && t.vitesse === 0) return false
    // Position et image du plan : suivies dès le départ (le plan 2D, caché, finit de se cadrer pendant que le tiroir
    // sort), attendues au plus ATTENTE_PLAN aux étapes qui en ont besoin.
    if (cible === 1) {
      const m = t.source.projection()
      const avant = t.derniereProjection
      const stable = !!m && !!avant && Math.abs(m.e - avant.e) < 0.5 && Math.abs(m.f - avant.f) < 0.5 && Math.abs(m.a - avant.a) < 1e-4 && Math.abs(m.b - avant.b) < 1e-4
      t.derniereProjection = m
      if (m && (t.u < 0.6 || !t.arrivee)) t.arrivee = this.calculerArrivee(t, m)
      if (m && !t.imageDemandee && (stable || t.u >= 0.45)) this.demanderImage(t)
    }
    const bloque = cible === 1 && ((!t.arrivee && t.u >= 0.12) || (!t.image && t.u >= 0.5))
    if (bloque) {
      t.attente ??= maintenant
      if (maintenant - t.attente < ATTENTE_PLAN) {
        t.vitesse = 0
        return false
      }
      // Le plan ne répond pas : on finit quand même, cadré sur la tranche.
      if (!t.arrivee) t.arrivee = this.arriveeParDefaut(t)
      t.imageDemandee = true
    } else t.attente = null
    const vise = (cible === 1 ? 1 : -1) / DUREE_TIROIR
    t.vitesse += (vise - t.vitesse) * (1 - Math.exp(-dt / 0.12))
    t.u = THREE.MathUtils.clamp(t.u + t.vitesse * dt, 0, 1)
    if ((cible === 1 && t.u >= 1) || (cible === 0 && t.u <= 0)) {
      t.u = cible
      this.terminerTiroir(t)
      return true
    }
    this.appliquerTiroir(t)
    return true
  }

  /** Cadrage de secours (plan 2D indisponible) : la tranche vue de dessus, entière. */
  private arriveeParDefaut(t: TiroirInterne): PoseCamera {
    const portrait = this.aspectUtile() < 0.9
    t.pose.lacet = plusCourt(0, t.depart.azimut + (portrait ? Math.PI / 2 : 0))
    const b = t.pont.boite.clone()
    const c = b.getCenter(new THREE.Vector3())
    const centre = new THREE.Vector3(c.x, t.hauteurPlan, c.z).add(t.pose.decalage)
    const taille = portrait ? b.max.x - b.min.x : b.max.z - b.min.z
    const autre = portrait ? b.max.z - b.min.z : b.max.x - b.min.x
    const tan = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2))
    const rayon = Math.max(taille / (2 * tan) , autre / (2 * tan * this.camera.aspect)) * 1.1
    return { cible: centre, rayon, polaire: 0, azimut: t.depart.azimut }
  }

  private appliquerTiroir(t: TiroirInterne) {
    const c = choregraphie(t.u)
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), t.pose.lacet * c.pivot)
    const decalage = new THREE.Vector3(0, t.levee * c.levee, t.glisse * c.glisse)
    t.groupe.quaternion.copy(q)
    t.groupe.position.copy(t.pose.pivot).add(decalage).sub(t.pose.pivot.clone().applyQuaternion(q))
    t.groupe.updateMatrixWorld(true)
    // Caméra : de la vue 3D de départ à la vue de dessus du plan (provisoire tant que le plan n'a pas répondu).
    const arrivee = t.arrivee ?? {
      cible: new THREE.Vector3(t.pose.pivot.x, t.hauteurPlan + t.levee, t.pose.pivot.z + t.glisse),
      rayon: t.depart.rayon * 0.8,
      polaire: t.depart.polaire * 0.5,
      azimut: t.depart.azimut,
    }
    const pose = interpolerPose(t.depart, arrivee, c.camera, clonerPose(t.depart))
    pose.rayon *= recul(c.camera)
    appliquerPose(this.camera, pose)
    this.rayonTiroir = pose.rayon
    // La tranche de la maquette laisse place à l'image du plan, puis le décor s'efface.
    if (t.image) (t.image.mesh.material as THREE.MeshBasicMaterial).opacity = c.plan
    const voile = this.voile.material as THREE.ShaderMaterial
    voile.uniforms.uVoile.value = c.voile
    this.voile.visible = c.voile > 0.001
    if (this.env) this.env.reflets = c.voile < 0.98
    this.appliquerOpacites()
  }

  private terminerTiroir(t: TiroirInterne) {
    t.vitesse = 0
    const fin = t.fin.filter((f) => f.vers === t.u)
    t.fin = t.fin.filter((f) => f.vers !== t.u)
    if (t.u <= 0) this.fermerTiroir(true)
    else this.appliquerTiroir(t)
    this.invalider()
    for (const f of fin) f.resoudre(true)
  }

  /** Range la tranche dans le navire et rend la main à la caméra (sur la vue de départ). */
  private fermerTiroir(retourCamera: boolean) {
    const t = this.tiroir
    if (!t) return
    this.tiroir = null
    this.navire.add(t.pont.noeud)
    this.navire.remove(t.groupe)
    if (t.image) {
      t.image.mesh.geometry.dispose()
      ;(t.image.mesh.material as THREE.Material).dispose()
      t.image.texture.dispose()
    }
    for (const f of t.fin) f.resoudre(false)
    t.fin = []
    this.voile.visible = false
    if (this.env) this.env.reflets = true
    this.appliquerOpacites()
    const c = this.controles!
    c.enabled = true
    this.camera.up.set(0, 1, 0)
    if (retourCamera) {
      c.target.copy(t.depart.cible)
      appliquerPose(this.camera, t.depart)
      c.update()
    }
    this.invalider()
  }
}

// ==================================================================== aides de rendu

/** Qualité selon l'appareil : téléphone ou appareil modeste → rendu allégé. */
function qualiteAuto(): Qualite {
  if (typeof matchMedia !== 'function' || typeof navigator === 'undefined') return 'haute'
  const tactile = matchMedia('(pointer: coarse)').matches
  const petit = typeof screen !== 'undefined' && Math.min(screen.width, screen.height) < 820
  const nav = navigator as Navigator & { deviceMemory?: number }
  const modeste = (nav.hardwareConcurrency ?? 8) <= 4 || (nav.deviceMemory ?? 8) <= 4
  return (tactile && petit) || modeste ? 'basse' : 'haute'
}

/** Le navigateur dessine-t-il sans processeur graphique (SwiftShader, llvmpipe) ? */
function rendulogiciel(renderer: THREE.WebGLRenderer): boolean {
  try {
    const gl = renderer.getContext()
    const info = gl.getExtension('WEBGL_debug_renderer_info')
    const nom = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER))
    return /swiftshader|llvmpipe|software|softpipe/i.test(nom)
  } catch {
    return false
  }
}

/** Opacité d'un groupe de maillages (transparence activée seulement quand il le faut). */
function reglerOpacite(noeud: THREE.Object3D, materiaux: THREE.Material[], opacite: number) {
  noeud.visible = opacite > 0.01
  for (const m of materiaux) {
    const transparent = opacite < 0.995
    if (m.transparent !== transparent) {
      m.transparent = transparent
      m.needsUpdate = true
    }
    m.opacity = opacite
    m.depthWrite = opacite > 0.5
  }
}

/**
 * Voile : efface progressivement tout ce qui est déjà dessiné (couleur et alpha multipliés par 1 − voile), avant
 * que l'image du plan ne soit dessinée. À la fin du passage, il ne reste que le plan sur le fond de la page, comme en 2D.
 */
function creerVoile(): THREE.Mesh {
  const materiau = new THREE.ShaderMaterial({
    name: 'voile',
    uniforms: { uVoile: { value: 0 } },
    vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: 'uniform float uVoile; void main() { gl_FragColor = vec4(0.0, 0.0, 0.0, uVoile); }',
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.ZeroFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
  })
  const voile = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), materiau)
  voile.name = 'Voile'
  voile.frustumCulled = false
  voile.renderOrder = 900
  voile.layers.set(1)
  voile.visible = false
  voile.raycast = () => {}
  return voile
}

/** Liseré jaune sous le pont du passager : copie de la dalle, un peu plus grande. */
function creerLisere(p: PontInterne): THREE.Object3D {
  const groupe = new THREE.Group()
  groupe.name = `Lisere_pont_${p.numero}`
  const sol = p.roles.get('sol')?.noeud
  if (!sol) return groupe
  const mat = new THREE.MeshBasicMaterial({ color: CHARTE.jaune })
  // La dalle est le plus grand maillage du groupe « sol »
  let dalle: THREE.Mesh | null = null
  let aire = 0
  sol.traverse((o) => {
    const m = o as THREE.Mesh
    if (!m.isMesh) return
    const b = new THREE.Box3().setFromObject(m)
    const a = (b.max.x - b.min.x) * (b.max.z - b.min.z)
    if (a > aire) {
      aire = a
      dalle = m
    }
  })
  if (!dalle) return groupe
  const d = dalle as THREE.Mesh
  const b = new THREE.Box3().setFromObject(d)
  const c = b.getCenter(new THREE.Vector3())
  const marge = 1.6 // m de liseré tout autour
  const sx = 1 + (2 * marge) / (b.max.x - b.min.x)
  const sz = 1 + (2 * marge) / (b.max.z - b.min.z)
  const copie = new THREE.Mesh(d.geometry, mat)
  copie.matrixAutoUpdate = false
  copie.matrix.copy(d.matrixWorld)
  groupe.add(copie)
  groupe.scale.set(sx, 1, sz)
  groupe.position.set(c.x * (1 - sx), -0.12, c.z * (1 - sz))
  groupe.visible = false
  return groupe
}

/** Ombre douce posée sous le navire (texture dégradée, aucune ombre calculée). */
function creerOmbre(navire: THREE.Object3D): THREE.Mesh {
  const b = new THREE.Box3().setFromObject(navire)
  const toile = document.createElement('canvas')
  toile.width = 256
  toile.height = 64
  const ctx = toile.getContext('2d')!
  const g = ctx.createRadialGradient(128, 32, 4, 128, 32, 128)
  g.addColorStop(0, 'rgba(37,43,106,0.30)')
  g.addColorStop(0.45, 'rgba(37,43,106,0.14)')
  g.addColorStop(1, 'rgba(37,43,106,0)')
  ctx.setTransform(1, 0, 0, 0.25, 0, 24)
  ctx.fillStyle = g
  ctx.fillRect(0, -100, 256, 256)
  const tex = new THREE.CanvasTexture(toile)
  tex.colorSpace = THREE.SRGBColorSpace
  const l = (b.max.x - b.min.x) * 1.35
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(l, l / 4).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }),
  )
  mesh.position.set((b.min.x + b.max.x) / 2, b.min.y - 0.5, (b.min.z + b.max.z) / 2)
  mesh.renderOrder = -1
  return mesh
}

/** Disque de position probable : marine au centre, qui s'efface vers le bord, liseré net. */
function texturePosition(): THREE.CanvasTexture {
  const t = 256
  const toile = document.createElement('canvas')
  toile.width = toile.height = t
  const ctx = toile.getContext('2d')!
  const g = ctx.createRadialGradient(t / 2, t / 2, 0, t / 2, t / 2, t / 2)
  g.addColorStop(0, 'rgba(37,43,106,0.62)')
  g.addColorStop(0.55, 'rgba(37,43,106,0.34)')
  g.addColorStop(0.86, 'rgba(37,43,106,0.22)')
  g.addColorStop(0.88, 'rgba(255,237,0,0.95)')
  g.addColorStop(0.95, 'rgba(255,237,0,0.95)')
  g.addColorStop(0.97, 'rgba(37,43,106,0.8)')
  g.addColorStop(1, 'rgba(37,43,106,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, t, t)
  const tex = new THREE.CanvasTexture(toile)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

// ==================================================================== styles

function injecterStyle() {
  if (document.getElementById('a3d-style')) return
  const style = document.createElement('style')
  style.id = 'a3d-style'
  style.textContent = `
.a3d { position: relative; width: 100%; height: 100%; overflow: hidden; font-family: Montserrat, -apple-system, system-ui, sans-serif;
  background: transparent; color: ${CHARTE.marine};
  -webkit-user-select: none; user-select: none; -webkit-tap-highlight-color: transparent; touch-action: none; }
.a3d-canevas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; outline: none; touch-action: none; }
.a3d-calque { position: absolute; inset: 0; pointer-events: none; overflow: hidden; transition: opacity .25s; }
.a3d-calque.tiroir { opacity: 0; }
.a3d-calque.tiroir > * { pointer-events: none !important; }
.a3d-calque > * { position: absolute; left: 0; top: 0; will-change: transform; }
.a3d-chargement { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; gap: 10px;
  font-weight: 700; font-size: 15px; color: ${CHARTE.marine}; }
.a3d-chargement.erreur { padding: 24px; text-align: center; font-weight: 500; }
.a3d-roue { width: 18px; height: 18px; border-radius: 50%; border: 3px solid rgba(37,43,106,.18); border-top-color: ${CHARTE.marine};
  animation: a3d-tour 0.9s linear infinite; }
@keyframes a3d-tour { to { transform: rotate(360deg); } }
.a3d-mention { position: absolute; left: 12px; right: 12px; bottom: calc(8px + env(safe-area-inset-bottom, 0px)); text-align: center;
  font-size: 10.5px; line-height: 1.3; color: rgba(37,43,106,.55); pointer-events: none; }

.a3d-pont { pointer-events: auto; border: 0; margin: 0; padding: 6px 10px 6px 12px; border-radius: 999px; cursor: pointer;
  font: inherit; color: ${CHARTE.marine}; background: rgba(255,255,255,.92); box-shadow: 0 2px 10px rgba(37,43,106,.14);
  display: flex; flex-direction: column; align-items: flex-end; gap: 0; white-space: nowrap; text-align: right;
  transition: opacity .35s, background-color .2s, box-shadow .2s; -webkit-backdrop-filter: blur(6px); backdrop-filter: blur(6px); }
.a3d-pont-num { font-weight: 700; font-size: 13px; line-height: 1.15; letter-spacing: .01em; }
.a3d-pont-desc { font-size: 10.5px; line-height: 1.2; color: rgba(37,43,106,.7); }
.a3d-pont-desc:empty, .a3d.etroit .a3d-pont-desc { display: none; }
.a3d-pont-vous { display: none; font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: .06em;
  background: ${CHARTE.marine}; color: ${CHARTE.jaune}; border-radius: 6px; padding: 1px 6px; margin-top: 2px; }
.a3d-pont.vous { background: ${CHARTE.jaune}; box-shadow: 0 2px 14px rgba(37,43,106,.28); }
.a3d-pont.vous .a3d-pont-desc { color: ${CHARTE.marine}; }
.a3d-pont.vous .a3d-pont-vous { display: inline-block; }
.a3d-pont.survol, .a3d-pont:focus-visible { box-shadow: 0 0 0 2px ${CHARTE.marine}, 0 2px 12px rgba(37,43,106,.2); outline: none; }
.a3d-pont.cache, .a3d-epingle.cache, .a3d-vous.cache { opacity: 0 !important; pointer-events: none !important; }

.a3d-epingle { pointer-events: auto; border: 0; padding: 0; margin: 0; background: none; font: inherit; cursor: pointer;
  width: 0; height: 0; overflow: visible; transition: opacity .3s; --a3d-couleur: ${CHARTE.marine}; }
.a3d-epingle-rond { position: absolute; left: -13px; top: -33px; width: 26px; height: 26px; border-radius: 50%;
  background: var(--a3d-couleur); color: #fff; display: grid; place-items: center;
  box-shadow: 0 0 0 2px #fff, 0 2px 8px rgba(37,43,106,.35); transition: transform .15s, width .25s, height .25s, left .25s, top .25s; }
.a3d-epingle-rond::after { content: ''; position: absolute; left: 50%; bottom: -7px; width: 2px; height: 7px; margin-left: -1px;
  background: var(--a3d-couleur); box-shadow: 0 0 0 1px rgba(255,255,255,.9); border-radius: 1px; }
.a3d-epingle-rond svg { width: 15px; height: 15px; transition: width .25s, height .25s; }
.a3d-epingle.grand .a3d-epingle-rond { left: -17px; top: -44px; width: 34px; height: 34px; }
.a3d-epingle.grand .a3d-epingle-rond::after { bottom: -9px; height: 9px; }
.a3d-epingle.grand .a3d-epingle-rond svg { width: 20px; height: 20px; }
.a3d-epingle-nom { position: absolute; left: 18px; top: -38px; display: flex; flex-direction: column; justify-content: center;
  min-height: 36px; padding: 4px 10px; border-radius: 10px; background: #fff; color: ${CHARTE.marine}; white-space: nowrap;
  box-shadow: 0 3px 12px rgba(37,43,106,.2); opacity: 0; transform: translateX(-4px); transition: opacity .18s, transform .18s;
  pointer-events: none; text-align: left; }
.a3d-epingle-nom b { font-size: 13px; font-weight: 700; line-height: 1.2; }
.a3d-epingle-nom small { font-size: 10.5px; color: rgba(37,43,106,.7); line-height: 1.25; }
.a3d-epingle.nom .a3d-epingle-nom small { display: none; }
.a3d-epingle.grand .a3d-epingle-nom { left: 23px; top: -46px; }
.a3d-epingle.nom .a3d-epingle-nom { opacity: 1; transform: none; min-height: 28px; top: -42px; padding: 3px 9px; }
.a3d-epingle:hover .a3d-epingle-nom, .a3d-epingle:focus-visible .a3d-epingle-nom, .a3d-epingle.appui .a3d-epingle-nom {
  opacity: 1; transform: none; z-index: 2; }
.a3d-epingle:hover .a3d-epingle-nom small, .a3d-epingle:focus-visible .a3d-epingle-nom small, .a3d-epingle.appui .a3d-epingle-nom small { display: block; }
.a3d-epingle:hover, .a3d-epingle:focus-visible, .a3d-epingle.appui { z-index: 5000 !important; outline: none; }
.a3d-epingle:hover .a3d-epingle-rond, .a3d-epingle.appui .a3d-epingle-rond, .a3d-epingle:focus-visible .a3d-epingle-rond {
  transform: scale(1.12); box-shadow: 0 0 0 3px ${CHARTE.jaune}, 0 4px 14px rgba(37,43,106,.4); }

.a3d-epingle.choisi .a3d-epingle-rond { background: ${CHARTE.jaune}; color: ${CHARTE.marine};
  box-shadow: 0 0 0 3px ${CHARTE.marine}, 0 4px 14px rgba(37,43,106,.4); }

.a3d-vous { pointer-events: none; transition: opacity .3s; z-index: 6000; }
.a3d-vous b { position: absolute; left: 0; top: 9px; transform: translateX(-50%); white-space: nowrap; font-size: 12.5px;
  font-weight: 700; padding: 5px 10px; border-radius: 999px; background: ${CHARTE.marine}; color: #fff;
  box-shadow: 0 3px 12px rgba(37,43,106,.35); }
.a3d-vous b::after { content: ''; position: absolute; left: 50%; top: -5px; margin-left: -5px; border: 5px solid transparent;
  border-top: 0; border-bottom-color: ${CHARTE.marine}; }
`
  document.head.append(style)
}
