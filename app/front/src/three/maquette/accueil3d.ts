import '@fontsource/montserrat/latin-500.css'
import '@fontsource/montserrat/latin-700.css'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { LIBELLES_CATEGORIES, pictoLieu, PRIORITE_CATEGORIES } from './pictos-lieux'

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
 *   accueil.liberer()                      // à la fermeture de l'écran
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
  roles: Map<Role, { noeud: THREE.Object3D; materiaux: THREE.MeshLambertMaterial[] }>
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

const DUREE_ECLATEMENT = 1100 // ms
const DECALAGE_PONT = 70 // ms entre deux ponts (effet d'escalier)
const DUREE_CAMERA = 1000 // ms
// Orientation de la caméra (angles d'OrbitControls : polaire depuis la verticale, azimut autour
// de l'axe vertical, 0 = côté tribord). Vue d'ensemble : de trois quarts, proue à droite.
// En portrait la hauteur ne manque pas : vue plus plongeante, ponts bien écartés. En paysage,
// vue plus rasante : chaque pont paraît moins profond et la pile tient en hauteur.
const VUE_ENSEMBLE_PORTRAIT = { azimut: 0.3, polaire: 1.02 }
const VUE_ENSEMBLE_PAYSAGE = { azimut: 0.22, polaire: 1.15 }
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
  private camera = new THREE.PerspectiveCamera(26, 1, 1, 5000)
  private controles: OrbitControls | null = null
  private navire = new THREE.Group()
  private ponts: PontInterne[] = []
  private coque: { noeud: THREE.Object3D; materiaux: THREE.MeshLambertMaterial[]; opacite: number } | null = null
  private ombre: THREE.Mesh | null = null
  private epingles: EpingleInterne[] = []
  private ecouteurs = new Set<(s: SelectionAccueil) => void>()
  private options: Required<Omit<OptionsAccueil, 'marges' | 'pas'>> & { marges: Required<MargesAccueil>; pas?: number }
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
  private anim: {
    t0: number
    cibleDe: THREE.Vector3
    cibleA: THREE.Vector3
    distDe: number
    distA: number
    polDe: number
    polA: number
    thetaDe: number
    thetaA: number
  } | null = null
  private interaction = false
  private derniereInteraction = -Infinity
  private phaseRotation = 0
  private pointeur: { x: number; y: number; t: number } | null = null
  private survol: number | null = null
  private survolEnAttente: { x: number; y: number } | null = null
  private raycaster = new THREE.Raycaster()
  private horloge = new THREE.Clock()
  private observateur: ResizeObserver | null = null
  private libere = false
  private suspendu = false
  private choisi: string | null = null
  private largeur = 1
  private hauteur = 1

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
    }
    this.eclate = this.options.eclate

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
  }

  /** Remplace les lieux épinglés. Les coordonnées sont en mètres, repère du modèle. */
  definirLieux(lieux: LieuAccueil[]) {
    this.lieux = lieux.slice()
    if (this.ponts.length) this.construireEpingles()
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

  /** Appels de dessin et triangles de la dernière image (pour mesurer les performances). */
  get infoRendu(): { appels: number; triangles: number } {
    const r = this.renderer?.info.render
    return { appels: r?.calls ?? 0, triangles: r?.triangles ?? 0 }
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
    this.racine.classList.toggle('etroit', this.largeur < 560)
    this.camera.aspect = this.largeur / this.hauteur
    const m = this.options.marges
    this.camera.setViewOffset(this.largeur, this.hauteur, (m.droite - m.gauche) / 2, (m.bas - m.haut) / 2, this.largeur, this.hauteur)
    this.camera.updateProjectionMatrix()
    if (!this.ponts.length) return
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
    this.renderer.setAnimationLoop(oui ? null : this.boucle)
    if (!oui) this.redimensionner()
  }

  /** Arrête le rendu et libère la mémoire (GPU et DOM). */
  liberer() {
    if (this.libere) return
    this.libere = true
    this.annulerIntro()
    this.observateur?.disconnect()
    this.renderer?.setAnimationLoop(null)
    this.controles?.dispose()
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
      this.renderer.dispose()
      this.renderer.forceContextLoss()
    }
    this.ecouteurs.clear()
    this.racine.remove()
  }

  private annulerIntro() {
    if (this.minuterieIntro) clearTimeout(this.minuterieIntro)
    this.minuterieIntro = null
  }

  // ================================================================== chargement

  private async demarrer(glb: string | ArrayBuffer) {
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' })
    this.renderer = renderer
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.setClearColor(0x000000, 0)
    renderer.domElement.className = 'a3d-canevas'
    renderer.domElement.setAttribute('aria-label', 'Le navire en 3D : touchez un pont ou un lieu')
    renderer.domElement.setAttribute('role', 'img')
    this.racine.prepend(renderer.domElement)

    // Lumière douce : ciel blanc, sol bleuté, un soleil sans ombre portée
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x8c96c4, 1.9))
    const soleil = new THREE.DirectionalLight(0xffffff, 2.0)
    soleil.position.set(-60, 120, 90)
    this.scene.add(soleil)
    const contre = new THREE.DirectionalLight(0xdfe4ff, 0.5)
    contre.position.set(80, 40, -100)
    this.scene.add(contre)

    const controles = new OrbitControls(this.camera, renderer.domElement)
    this.controles = controles
    controles.enableDamping = true
    controles.dampingFactor = 0.08
    controles.enablePan = false
    controles.rotateSpeed = 0.6
    controles.zoomSpeed = 0.9
    controles.minPolarAngle = 0.25
    controles.maxPolarAngle = 1.42
    controles.addEventListener('start', () => {
      this.interaction = true
      this.anim = null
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
    this.ombre = creerOmbre(this.navire)
    this.scene.add(this.ombre)

    this.observateur = new ResizeObserver(() => this.redimensionner())
    this.observateur.observe(this.racine)
    this.redimensionner()

    // Intro : le navire arrive assemblé, puis s'éclate
    const intro = this.eclate && this.options.intro
    if (intro) this.eclate = false
    this.appliquerDisposition(false)
    this.construireEpingles()
    this.appliquerVous()
    if (!this.suspendu) renderer.setAnimationLoop(this.boucle)
    if (intro) {
      this.minuterieIntro = setTimeout(() => {
        this.minuterieIntro = null
        if (!this.libere) this.eclater(true)
      }, 450)
    }
  }

  private minuterieIntro: ReturnType<typeof setTimeout> | null = null

  private preparerModele(gltfScene: THREE.Object3D) {
    const remplacer = (noeud: THREE.Object3D, role?: Role) => {
      const materiaux: THREE.MeshLambertMaterial[] = []
      noeud.traverse((o) => {
        const m = o as THREE.Mesh
        if (!m.isMesh) return
        const source = Array.isArray(m.material) ? m.material : [m.material]
        const nouveaux = source.map((s) => {
          const std = s as THREE.MeshStandardMaterial
          const mat = new THREE.MeshLambertMaterial({
            name: std.name,
            color: (role && COULEURS_ROLE[role]?.[std.name]) ?? COULEURS[std.name] ?? std.color ?? 0xffffff,
            map: std.map ?? null,
            side: std.side,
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
        const roles = new Map<Role, { noeud: THREE.Object3D; materiaux: THREE.MeshLambertMaterial[] }>()
        for (const g of noeud.children) {
          const role = g.name.slice(noeud.name.length + 1) as Role
          roles.set(role, { noeud: g, materiaux: remplacer(g, role) })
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


  private cadrer(anime: boolean) {
    if (!this.controles) return
    const focus = this.focus !== null ? this.ponts.find((p) => p.numero === this.focus)! : null
    const offset = this.camera.position.clone().sub(this.controles.target)
    const sph = new THREE.Spherical().setFromVector3(offset)
    const ens = this.vueEnsemble()
    const o = !focus ? ens : this.aspectUtile() < 0.9 ? VUE_FOCUS_PORTRAIT : VUE_FOCUS_PAYSAGE
    // L'oscillation automatique fait varier l'azimut : on cadre l'ensemble au pire des cas.
    const boite = this.boiteCible()
    const etiquettes = this.eclate ? this.largeurEtiquettes() : 0
    const vue = this.cadrage(boite, ens.polaire, ens.azimut, 1.04, etiquettes)
    const ensemble = Math.max(
      vue.distance,
      this.cadrage(boite, ens.polaire, ens.azimut + AMPLITUDE_ROTATION, 1.04, etiquettes).distance,
      this.cadrage(boite, ens.polaire, ens.azimut - AMPLITUDE_ROTATION, 1.04, etiquettes).distance,
    )
    const { cible, distance } = focus ? this.cadrage(this.boiteCible(focus), o.polaire, o.azimut, 1.1) : { cible: vue.cible, distance: ensemble }
    this.controles.minDistance = Math.min(distance, ensemble) * 0.2
    this.controles.maxDistance = ensemble * 1.8
    if (!anime || offset.lengthSq() === 0) {
      this.anim = null
      this.controles.target.copy(cible)
      sph.set(distance, o.polaire, o.azimut)
      this.camera.position.copy(cible).add(new THREE.Vector3().setFromSpherical(sph))
      this.controles.update()
      return
    }
    // Azimut : on tourne par le plus court chemin
    let dTheta = (o.azimut - sph.theta) % (2 * Math.PI)
    if (dTheta > Math.PI) dTheta -= 2 * Math.PI
    if (dTheta < -Math.PI) dTheta += 2 * Math.PI
    this.anim = {
      t0: performance.now(),
      cibleDe: this.controles.target.clone(),
      cibleA: cible,
      distDe: sph.radius,
      distA: distance,
      polDe: sph.phi,
      polA: o.polaire,
      thetaDe: sph.theta,
      thetaA: sph.theta + dTheta,
    }
    this.phaseRotation = 0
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

  private boucle = () => {
    if (this.libere || !this.renderer || !this.controles) return
    const dt = Math.min(0.05, this.horloge.getDelta())
    const maintenant = performance.now()
    this.animerPonts(maintenant, dt)
    this.animerCamera(maintenant, dt)
    this.controles.update()
    this.animerVous(maintenant)
    if (this.survolEnAttente) {
      const { x, y } = this.survolEnAttente
      this.survolEnAttente = null
      this.definirSurvol(this.pontSous(x, y))
    }
    this.renderer.render(this.scene, this.camera)
    this.placerCalque()
  }

  private animerPonts(maintenant: number, dt: number) {
    let change = false
    for (const p of this.ponts) {
      const t = (maintenant - p.tDebut) / DUREE_ECLATEMENT
      const y = p.yDepart + (p.yCible - p.yDepart) * ease(t)
      if (y !== p.y) {
        p.y = y
        p.noeud.position.y = y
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
  }

  private appliquerOpacites() {
    const regler = (noeud: THREE.Object3D, materiaux: THREE.Material[], opacite: number) => {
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
    for (const p of this.ponts) {
      for (const [role, r] of p.roles) regler(r.noeud, r.materiaux, p.opacite * (role === 'facade' ? p.facade : 1))
      p.etiquette.style.opacity = String(Math.max(p.opacite, this.focus === null ? 0 : 0.35))
    }
    if (this.coque) regler(this.coque.noeud, this.coque.materiaux, this.coque.opacite)
  }

  private animerCamera(maintenant: number, dt: number) {
    const c = this.controles!
    const offset = this.camera.position.clone().sub(c.target)
    const sph = new THREE.Spherical().setFromVector3(offset)
    if (this.anim) {
      const a = this.anim
      const k = ease((maintenant - a.t0) / DUREE_CAMERA)
      c.target.lerpVectors(a.cibleDe, a.cibleA, k)
      sph.radius = a.distDe + (a.distA - a.distDe) * k
      sph.phi = a.polDe + (a.polA - a.polDe) * k
      sph.theta = a.thetaDe + (a.thetaA - a.thetaDe) * k
      if (k >= 1) this.anim = null
    }
    // Rotation automatique : légère oscillation autour du navire tant que personne ne touche
    if (this.options.rotationAuto && !this.anim && !this.interaction && maintenant - this.derniereInteraction > REPRISE_ROTATION) {
      this.phaseRotation += dt
      const omega = (2 * Math.PI) / PERIODE_ROTATION
      const montee = Math.min(1, this.phaseRotation / 3) // reprise en douceur
      sph.theta += AMPLITUDE_ROTATION * omega * Math.cos(omega * this.phaseRotation) * dt * montee
    }
    this.camera.position.copy(c.target).add(new THREE.Vector3().setFromSpherical(sph))
    // Plans de coupe ajustés à la distance : précision de profondeur suffisante pour les zones
    // posées à 1 cm au-dessus des dalles (garages, halls), sans scintillement.
    const pres = THREE.MathUtils.clamp(sph.radius * 0.08, 0.5, 120)
    const loin = sph.radius * 3 + 400
    if (Math.abs(this.camera.near - pres) > pres * 0.1 || Math.abs(this.camera.far - loin) > loin * 0.1) {
      this.camera.near = pres
      this.camera.far = loin
      this.camera.updateProjectionMatrix()
    }
  }

  private animerVous(maintenant: number) {
    if (!this.halo.visible) return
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
  }

  /** Place les étiquettes HTML (ponts, épingles, « vous ») sur leurs points 3D. */
  private placerCalque() {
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
      const montre = (eclateVisuel || p.etiquette.classList.contains('vous') || this.focus === p.numero) && p.opacite > 0.05 && s.devant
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
  }

  private surPointeurHaut = (e: PointerEvent) => {
    const p = this.pointeur
    this.pointeur = null
    if (!p) return
    if (Math.hypot(e.clientX - p.x, e.clientY - p.y) > 8 || performance.now() - p.t > 600) return
    const pont = this.pontSous(e.clientX, e.clientY)
    if (pont !== null) this.emettre({ type: 'pont', pont })
  }

  private surPointeurMouvement = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse' || e.buttons) return
    this.survolEnAttente = { x: e.clientX, y: e.clientY }
  }

  private surPointeurSortie = () => this.definirSurvol(null)

  private definirSurvol(pont: number | null) {
    if (pont === this.survol) return
    this.survol = pont
    for (const p of this.ponts) p.etiquette.classList.toggle('survol', p.numero === pont)
    if (this.renderer) this.renderer.domElement.style.cursor = pont === null ? '' : 'pointer'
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
}

// ==================================================================== aides de rendu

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
  background: radial-gradient(120% 80% at 50% 35%, #ffffff 0%, ${CHARTE.fond} 55%, #e8ebf5 100%); color: ${CHARTE.marine};
  -webkit-user-select: none; user-select: none; -webkit-tap-highlight-color: transparent; touch-action: none; }
.a3d-canevas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; outline: none; touch-action: none; }
.a3d-calque { position: absolute; inset: 0; pointer-events: none; overflow: hidden; }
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
