import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { CSS2DObject, CSS2DRenderer } from 'three/examples/jsm/renderers/CSS2DRenderer.js'
import type { Plan } from '../plan/types'
import type { Itineraire } from '../moteur/itineraire'

/**
 * Carte isométrique minimaliste générée à partir du plan (cf-plan/1) : la même pour un
 * navire ou un bâtiment. Repère Three.js : X = x du plan (est), Z = y du plan (sud), Y = haut.
 */

const COULEURS = {
  fond: 0xf5f6fb,
  salle: 0xffffff,
  amphi: 0xf1f2f9,
  hall: 0xfff8cc,
  couloir: 0xe6e9f4,
  sanitaires: 0xe0f0f7,
  escalier: 0xffed00,
  ascenseur: 0x252b6a,
  mur: 0xc4c9df,
  marine: 0x252b6a,
  jaune: 0xffed00,
}
const HAUTEUR_MUR = 1.0
const ECART_ECLATE = 9

export interface OptionsScene {
  particules: boolean
  foule: boolean
  eclatee: boolean
}

export class SceneCarte {
  private renderer: THREE.WebGLRenderer
  private etiquettes: CSS2DRenderer
  private scene = new THREE.Scene()
  private camera: THREE.OrthographicCamera
  private controles: OrbitControls
  private niveaux = new Map<string, THREE.Group>()
  private altitudes = new Map<string, number>()
  private itineraire = new THREE.Group()
  private textureChevrons: THREE.CanvasTexture
  private marqueur: THREE.Group
  private cone: THREE.Mesh
  private halo: THREE.Mesh
  private nuage: THREE.Points
  private foule = new THREE.Group()
  private zonesFoule = new Map<string, THREE.Mesh>()
  private niveauActif: string
  private cible = new THREE.Vector3()
  private suivre = true
  private zoomCible: number | null = null
  opt: OptionsScene = { particules: false, foule: true, eclatee: false }
  private horloge = new THREE.Clock()

  constructor(private conteneur: HTMLElement, private plan: Plan) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    this.renderer.setClearColor(COULEURS.fond)
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap
    conteneur.appendChild(this.renderer.domElement)
    this.etiquettes = new CSS2DRenderer()
    this.etiquettes.domElement.className = 'etiquettes'
    conteneur.appendChild(this.etiquettes.domElement)

    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -500, 500)
    this.camera.position.set(40, 40, 40)
    this.camera.zoom = 1
    this.controles = new OrbitControls(this.camera, this.renderer.domElement)
    this.controles.enableDamping = true
    this.controles.minPolarAngle = 0.35
    this.controles.maxPolarAngle = 1.15
    this.controles.minZoom = 0.4
    this.controles.maxZoom = 6
    this.controles.screenSpacePanning = false
    this.controles.addEventListener('start', () => (this.suivre = false))

    this.scene.add(new THREE.HemisphereLight(0xffffff, 0xdde2f0, 2.2))
    const soleil = new THREE.DirectionalLight(0xffffff, 1.6)
    soleil.position.set(-30, 60, 20)
    soleil.castShadow = true
    soleil.shadow.mapSize.set(2048, 2048)
    Object.assign(soleil.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, near: 1, far: 200 })
    this.scene.add(soleil)

    for (const n of plan.niveaux) this.altitudes.set(n.id, n.altitude)
    this.construireNiveaux()
    this.niveauActif = plan.niveaux[0].id

    this.textureChevrons = this.creerChevrons()
    this.scene.add(this.itineraire)

    // Marqueur « vous êtes ici » : disque marine, liseré blanc, cône de direction, halo d'incertitude
    this.marqueur = new THREE.Group()
    const disque = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.25, 32), new THREE.MeshStandardMaterial({ color: COULEURS.marine }))
    const lisere = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 0.2, 32), new THREE.MeshBasicMaterial({ color: 0xffffff }))
    lisere.position.y = -0.03
    this.cone = new THREE.Mesh(this.geometrieCone(), new THREE.MeshBasicMaterial({ color: COULEURS.marine, transparent: true, opacity: 0.35, depthWrite: false }))
    this.cone.position.y = 0.05
    this.halo = new THREE.Mesh(new THREE.CircleGeometry(1, 48), new THREE.MeshBasicMaterial({ color: COULEURS.marine, transparent: true, opacity: 0.12, depthWrite: false }))
    this.halo.rotation.x = -Math.PI / 2
    this.marqueur.add(this.halo, lisere, disque, this.cone)
    this.marqueur.visible = false
    this.scene.add(this.marqueur)

    this.nuage = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ color: 0xe5007d, size: 3, sizeAttenuation: false, transparent: true, opacity: 0.55 }))
    this.nuage.visible = false
    this.scene.add(this.nuage, this.foule)

    this.redimensionner()
    window.addEventListener('resize', () => this.redimensionner())
    this.recadrer(true)
    this.renderer.setAnimationLoop(() => this.animer())
  }

  private construireNiveaux() {
    const materiaux = new Map<number, THREE.MeshStandardMaterial>()
    const mat = (c: number) => {
      if (!materiaux.has(c)) materiaux.set(c, new THREE.MeshStandardMaterial({ color: c, roughness: 0.85 }))
      return materiaux.get(c)!
    }
    for (const niv of this.plan.niveaux) {
      const g = new THREE.Group()
      g.name = niv.id
      for (const e of this.plan.espaces.filter((e) => e.niveau === niv.id)) {
        const forme = new THREE.Shape(e.polygone.map(([x, y]) => new THREE.Vector2(x, -y)))
        const dessus = e.type === 'escalier' || e.type === 'ascenseur' ? 0.04 : 0
        const geo = new THREE.ExtrudeGeometry(forme, { depth: 0.25 + dessus, bevelEnabled: false })
        geo.rotateX(-Math.PI / 2)
        geo.translate(0, -0.25, 0)
        const couleur = (COULEURS as Record<string, number>)[e.type] ?? COULEURS.salle
        const sol = new THREE.Mesh(geo, mat(couleur))
        sol.receiveShadow = true
        sol.userData.espace = e.id
        g.add(sol)
        if (!['couloir', 'hall', 'escalier'].includes(e.type)) {
          const pts = e.polygone
          for (let i = 0; i < pts.length; i++) {
            const [ax, ay] = pts[i]
            const [bx, by] = pts[(i + 1) % pts.length]
            const l = Math.hypot(bx - ax, by - ay)
            const m = new THREE.Mesh(new THREE.BoxGeometry(l + 0.14, e.type === 'ascenseur' ? 2.6 : HAUTEUR_MUR, 0.14), mat(e.type === 'ascenseur' ? COULEURS.marine : COULEURS.mur))
            m.position.set((ax + bx) / 2, (e.type === 'ascenseur' ? 2.6 : HAUTEUR_MUR) / 2, (ay + by) / 2)
            m.rotation.y = -Math.atan2(by - ay, bx - ax)
            m.castShadow = true
            g.add(m)
          }
        }
        const lieuNomme = this.plan.lieux.some((l) => l.role_demo && this.plan.noeuds.find((n) => n.id === l.noeud)?.espace === e.id)
        if (['salle', 'amphi', 'sanitaires', 'cabine'].includes(e.type) && !lieuNomme) {
          const c = centre(e.polygone)
          g.add(etiquette(e.nom, 'etiquette-espace', c[0], 0.3, c[1]))
        }
      }
      for (const r of this.plan.reperes.filter((r) => r.niveau === niv.id)) {
        const qr = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.5), mat(0x111111))
        qr.position.set(r.x, 0.3, r.y)
        g.add(qr)
      }
      for (const l of this.plan.lieux) {
        const n = this.plan.noeuds.find((n) => n.id === l.noeud)!
        if (n.niveau !== niv.id || !l.role_demo) continue
        g.add(etiquette(l.role_demo, 'etiquette-lieu', n.x, 1.6, n.y))
      }
      g.position.y = niv.altitude
      this.niveaux.set(niv.id, g)
      this.scene.add(g)
    }
  }

  private creerChevrons(): THREE.CanvasTexture {
    const c = document.createElement('canvas')
    c.width = 64
    c.height = 64
    const ctx = c.getContext('2d')!
    ctx.fillStyle = '#FFED00'
    ctx.fillRect(0, 0, 64, 64)
    ctx.strokeStyle = '#252B6A'
    ctx.lineWidth = 9
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.beginPath()
    ctx.moveTo(18, 14)
    ctx.lineTo(40, 32)
    ctx.lineTo(18, 50)
    ctx.stroke()
    const t = new THREE.CanvasTexture(c)
    t.wrapS = THREE.RepeatWrapping
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 4
    return t
  }

  private geometrieCone(): THREE.BufferGeometry {
    const forme = new THREE.Shape()
    const r = 3
    const ouverture = 0.45
    forme.moveTo(0, 0)
    for (let i = 0; i <= 16; i++) {
      const a = -ouverture + (2 * ouverture * i) / 16
      forme.lineTo(Math.cos(a) * r, Math.sin(a) * r)
    }
    forme.lineTo(0, 0)
    const geo = new THREE.ShapeGeometry(forme)
    geo.rotateX(-Math.PI / 2)
    return geo
  }

  private hauteurNiveau(id: string): number {
    const alt = this.altitudes.get(id) ?? 0
    if (!this.opt.eclatee) return alt
    const ordre = this.plan.niveaux.find((n) => n.id === id)?.ordre ?? 0
    return ordre * ECART_ECLATE
  }

  /** Affiche l'itinéraire : ruban jaune à chevrons animés, liaisons verticales en pointillés. */
  afficherItineraire(it: Itineraire | null) {
    for (const c of [...this.itineraire.children]) {
      this.itineraire.remove(c)
      ;(c as THREE.Mesh).geometry?.dispose()
    }
    if (!it) return
    for (const t of it.troncons) {
      const ya = this.hauteurNiveau(t.de.niveau) + 0.06
      const yb = this.hauteurNiveau(t.a.niveau) + 0.06
      const a = new THREE.Vector3(t.de.x, ya, t.de.y)
      const b = new THREE.Vector3(t.a.x, yb, t.a.y)
      const l = a.distanceTo(b)
      if (l < 0.05) continue
      const vertical = t.liaison.mode !== 'marche'
      const texture = this.textureChevrons.clone()
      texture.repeat.set(l / 0.9, 1)
      texture.needsUpdate = true
      const mat = vertical
        ? new THREE.MeshBasicMaterial({ color: COULEURS.jaune, transparent: true, opacity: 0.85 })
        : new THREE.MeshBasicMaterial({ map: texture })
      const geo = vertical ? new THREE.CylinderGeometry(0.18, 0.18, l, 12) : new THREE.PlaneGeometry(l, 0.9)
      const m = new THREE.Mesh(geo, mat)
      m.position.copy(a).add(b).multiplyScalar(0.5)
      if (vertical) {
        m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize())
      } else {
        m.rotation.order = 'YXZ'
        m.rotation.y = -Math.atan2(b.z - a.z, b.x - a.x)
        m.rotation.x = -Math.PI / 2
        m.userData.chevrons = texture
      }
      m.userData.niveaux = [t.de.niveau, t.a.niveau]
      this.itineraire.add(m)
    }
    const fin = it.troncons[it.troncons.length - 1]?.a
    if (fin) {
      const drapeau = new THREE.Mesh(new THREE.ConeGeometry(0.7, 1.6, 24), new THREE.MeshStandardMaterial({ color: COULEURS.marine }))
      drapeau.rotation.x = Math.PI
      drapeau.position.set(fin.x, this.hauteurNiveau(fin.niveau) + 1.4, fin.y)
      drapeau.userData.niveaux = [fin.niveau]
      drapeau.userData.flotte = true
      this.itineraire.add(drapeau)
    }
    this.appliquerVisibilite()
  }

  definirNiveau(id: string) {
    this.niveauActif = id
    this.appliquerVisibilite()
  }

  /** Vue éclatée (tous les étages) ou étage courant seul (les autres en transparence). */
  appliquerVisibilite() {
    for (const [id, g] of this.niveaux) {
      g.position.y = this.hauteurNiveau(id)
      const actif = id === this.niveauActif
      g.visible = this.opt.eclatee || actif
      g.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          const m = o.material as THREE.MeshStandardMaterial
          if (!o.userData.matOrigine) o.userData.matOrigine = m
          if (actif || this.opt.eclatee) o.material = o.userData.matOrigine
          else {
            if (!o.userData.matFantome) {
              o.userData.matFantome = (o.userData.matOrigine as THREE.Material).clone()
              Object.assign(o.userData.matFantome, { transparent: true, opacity: 0.18, depthWrite: false })
            }
            o.material = o.userData.matFantome
          }
        }
        if (o instanceof CSS2DObject) o.visible = actif || this.opt.eclatee
      })
    }
    for (const c of this.itineraire.children) {
      const niv: string[] = c.userData.niveaux ?? []
      c.visible = this.opt.eclatee || niv.includes(this.niveauActif)
      if (c.userData.flotte) c.position.y = this.hauteurNiveau(niv[0]) + 1.4
    }
    this.afficherItineraireHauteurs()
  }

  private afficherItineraireHauteurs() {
    // Les rubans sont recalculés à chaque changement de vue (éclatée ou non)
    if (this.dernierItineraire && this.vueItineraire !== this.opt.eclatee) {
      this.vueItineraire = this.opt.eclatee
      this.afficherItineraire(this.dernierItineraire)
    }
  }
  private dernierItineraire: Itineraire | null = null
  private vueItineraire = false

  definirItineraire(it: Itineraire | null) {
    this.dernierItineraire = it
    this.vueItineraire = this.opt.eclatee
    this.afficherItineraire(it)
  }

  /** Position estimée : x, y du plan, niveau, cap (rad, repère du plan) ou null, rayon d'incertitude. */
  definirPosition(p: { x: number; y: number; niveau: string; cap: number | null; rayon: number } | null) {
    this.marqueur.visible = !!p
    if (!p) return
    const y = this.hauteurNiveau(p.niveau) + 0.15
    this.marqueur.userData.cible = new THREE.Vector3(p.x, y, p.y)
    if (!this.marqueur.userData.place) {
      this.marqueur.position.copy(this.marqueur.userData.cible)
      this.marqueur.userData.place = true
    }
    this.cone.visible = p.cap !== null
    if (p.cap !== null) this.cone.rotation.y = -p.cap
    const r = Math.max(0.8, Math.min(p.rayon, 15))
    this.halo.scale.setScalar(r)
    if (this.suivre) this.cible.set(p.x, y, p.y)
    if (!this.marqueur.userData.zoome) {
      this.marqueur.userData.zoome = true
      this.zoomCible = 1.9
    }
  }

  definirParticules(xs: Float64Array, ys: Float64Array, niveaux: (i: number) => string) {
    this.nuage.visible = this.opt.particules
    if (!this.opt.particules) return
    const pos = new Float32Array(xs.length * 3)
    for (let i = 0; i < xs.length; i++) {
      pos[i * 3] = xs[i]
      pos[i * 3 + 1] = this.hauteurNiveau(niveaux(i)) + 0.35
      pos[i * 3 + 2] = ys[i]
    }
    this.nuage.geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    this.nuage.geometry.computeBoundingSphere()
  }

  /** Densité de téléphones par espace (foule) : 0 = vide, 1 = saturé. */
  definirFoule(densites: Map<string, number>) {
    this.foule.visible = this.opt.foule
    for (const [id, m] of this.zonesFoule) if (!densites.has(id)) m.visible = false
    for (const [id, d] of densites) {
      const e = this.plan.espaces.find((e) => e.id === id)
      if (!e) continue
      let m = this.zonesFoule.get(id)
      if (!m) {
        const forme = new THREE.Shape(e.polygone.map(([x, y]) => new THREE.Vector2(x, -y)))
        const geo = new THREE.ShapeGeometry(forme)
        geo.rotateX(-Math.PI / 2)
        m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xe5484d, transparent: true, depthWrite: false }))
        this.zonesFoule.set(id, m)
        this.foule.add(m)
      }
      m.visible = d > 0.05
      m.position.y = this.hauteurNiveau(e.niveau) + 0.03
      ;(m.material as THREE.MeshBasicMaterial).opacity = Math.min(0.55, d * 0.6)
    }
  }

  /** Point du plan sous le doigt, sur l'étage affiché. */
  pointer(clientX: number, clientY: number): { x: number; y: number; niveau: string } | null {
    const r = this.renderer.domElement.getBoundingClientRect()
    const ndc = new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1)
    const ray = new THREE.Raycaster()
    ray.setFromCamera(ndc, this.camera)
    const g = this.niveaux.get(this.niveauActif)!
    const sols = g.children.filter((o) => o.userData.espace)
    const hit = ray.intersectObjects(sols, false)[0]
    return hit ? { x: hit.point.x, y: hit.point.z, niveau: this.niveauActif } : null
  }

  get elementCanvas(): HTMLCanvasElement {
    return this.renderer.domElement
  }

  recentrer() {
    this.suivre = true
    if (this.marqueur.visible) this.zoomCible = 1.9
  }

  recadrer(immediat = false) {
    const xs = this.plan.espaces.flatMap((e) => e.polygone.map((p) => p[0]))
    const ys = this.plan.espaces.flatMap((e) => e.polygone.map((p) => p[1]))
    this.cible.set((Math.min(...xs) + Math.max(...xs)) / 2, this.hauteurNiveau(this.niveauActif), (Math.min(...ys) + Math.max(...ys)) / 2)
    if (immediat) this.controles.target.copy(this.cible)
  }

  private redimensionner() {
    const l = this.conteneur.clientWidth
    const h = this.conteneur.clientHeight
    // Largeur visible : tout le bâtiment en portrait ; la caméra zoome quand on suit l'utilisateur
    const ratio = l / h
    const largeur = ratio < 1 ? 36 : 30 * ratio
    this.camera.left = -largeur / 2
    this.camera.right = largeur / 2
    this.camera.top = largeur / ratio / 2
    this.camera.bottom = -largeur / ratio / 2
    this.camera.updateProjectionMatrix()
    this.renderer.setSize(l, h)
    this.etiquettes.setSize(l, h)
  }

  private animer() {
    const dt = Math.min(this.horloge.getDelta(), 0.1)
    // Glissement doux de la caméra et du marqueur
    const cibleCam = this.cible
    const decalage = this.camera.position.clone().sub(this.controles.target)
    this.controles.target.lerp(cibleCam, 1 - Math.exp(-dt * 3))
    this.camera.position.copy(this.controles.target).add(decalage)
    if (this.zoomCible !== null) {
      this.camera.zoom += (this.zoomCible - this.camera.zoom) * (1 - Math.exp(-dt * 2.5))
      this.camera.updateProjectionMatrix()
      if (Math.abs(this.camera.zoom - this.zoomCible) < 0.01) this.zoomCible = null
    }
    if (this.marqueur.userData.cible) this.marqueur.position.lerp(this.marqueur.userData.cible, 1 - Math.exp(-dt * 8))
    for (const c of this.itineraire.children) {
      const t = c.userData.chevrons as THREE.Texture | undefined
      if (t) t.offset.x -= dt * 0.8
      if (c.userData.flotte) c.rotation.y += dt * 1.5
    }
    ;(this.halo.material as THREE.MeshBasicMaterial).opacity = 0.1 + 0.04 * Math.sin(performance.now() / 300)
    this.controles.update()
    this.renderer.render(this.scene, this.camera)
    this.etiquettes.render(this.scene, this.camera)
  }
}

function centre(poly: [number, number][]): [number, number] {
  const x = poly.reduce((s, p) => s + p[0], 0) / poly.length
  const y = poly.reduce((s, p) => s + p[1], 0) / poly.length
  return [x, y]
}

function etiquette(texte: string, classe: string, x: number, y: number, z: number): CSS2DObject {
  const div = document.createElement('div')
  div.className = classe
  div.textContent = texte
  const o = new CSS2DObject(div)
  o.position.set(x, y, z)
  return o
}
