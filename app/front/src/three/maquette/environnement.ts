import * as THREE from 'three'
import { Reflector } from 'three/examples/jsm/objects/Reflector.js'

/**
 * Décor de la maquette : ciel procédural, mer animée et éclairage d'ambiance qui en découle (PMREM).
 * Aucun fichier à télécharger : le ciel est un dégradé calculé dans le shader, la houle une texture de normales
 * calculée au démarrage (128 × 128, répétable), et les reflets du navire viennent d'un miroir (Reflector de
 * three/examples) rendu en demi-résolution, sur ordinateur seulement.
 *
 * La mer est posée à la flottaison du navire : la carène, sous l'eau, est cachée par la surface opaque.
 */

export type Qualite = 'haute' | 'basse'

export interface OptionsEnvironnement {
  qualite: Qualite
  /** Altitude de la surface (repère three.js, mètres). */
  flottaison: number
  /** Centre du navire, pour poser la mer autour. */
  centre: THREE.Vector3
}

/** Teintes du décor (sRGB). Ciel méditerranéen clair, mer profonde bleu-vert. */
const TEINTES = {
  zenith: '#3f7ec8',
  horizon: '#d3e3ef',
  brume: '#eef3f7',
  soleil: '#fff2dc',
  profond: '#0b3d5e',
  clair: '#1f7f99',
}

/** Direction du soleil : haut dans le ciel, en arrière-plan à gauche de la vue d'ensemble (reflet doré sur l'eau). */
export const DIRECTION_SOLEIL = new THREE.Vector3(-0.55, 0.62, -0.56).normalize()

const lineaire = (hex: string) => new THREE.Color(hex)

// ------------------------------------------------------------------ ciel

const CIEL_VERTEX = /* glsl */ `
varying vec3 vDirection;
void main() {
  vDirection = position;
  // Sphère centrée sur la caméra et projetée au fond (z = w) : le ciel est toujours derrière tout le reste.
  gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
  gl_Position.z = gl_Position.w * 0.99999;
}
`

const CIEL_FRAGMENT = /* glsl */ `
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform vec3 uBrume;
uniform vec3 uSoleil;
uniform vec3 uCouleurSoleil;
varying vec3 vDirection;
void main() {
  vec3 d = normalize(vDirection);
  float h = max(d.y, 0.0);
  vec3 c = mix(uHorizon, uZenith, pow(h, 0.5));
  c = mix(c, uBrume, exp(-h * 14.0) * 0.55);
  float s = max(dot(d, uSoleil), 0.0);
  c += uCouleurSoleil * (pow(s, 5.0) * 0.10 + pow(s, 60.0) * 0.30 + smoothstep(0.99935, 0.99965, s) * 6.0);
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`

function materiauCiel(soleil: THREE.Vector3) {
  return new THREE.ShaderMaterial({
    name: 'ciel',
    uniforms: {
      uZenith: { value: lineaire(TEINTES.zenith) },
      uHorizon: { value: lineaire(TEINTES.horizon) },
      uBrume: { value: lineaire(TEINTES.brume) },
      uSoleil: { value: soleil.clone() },
      uCouleurSoleil: { value: lineaire(TEINTES.soleil) },
    },
    vertexShader: CIEL_VERTEX,
    fragmentShader: CIEL_FRAGMENT,
    side: THREE.BackSide,
    depthWrite: false,
  })
}

// ------------------------------------------------------------------ mer

/**
 * Normales de houle répétables : somme de vagues à vecteurs d'onde entiers (la texture se raccorde sur ses bords),
 * amplitudes décroissantes avec la fréquence. Pentes codées en rouge et vert.
 */
export function textureHoule(taille = 128, graine = 7): THREE.DataTexture {
  let s = graine
  const hasard = () => ((s = (s * 16807) % 2147483647) / 2147483647)
  const vagues: { kx: number; ky: number; a: number; p: number }[] = []
  for (let i = 0; i < 28; i++) {
    const f = 1 + Math.floor(hasard() * 9)
    const angle = hasard() * Math.PI * 2
    const kx = Math.round(Math.cos(angle) * f)
    const ky = Math.round(Math.sin(angle) * f)
    if (!kx && !ky) continue
    vagues.push({ kx, ky, a: 1 / Math.pow(Math.hypot(kx, ky), 1.3), p: hasard() * Math.PI * 2 })
  }
  const pentes = new Float32Array(taille * taille * 2)
  let max = 1e-6
  for (let y = 0; y < taille; y++) {
    for (let x = 0; x < taille; x++) {
      let gx = 0
      let gy = 0
      for (const v of vagues) {
        const k = (2 * Math.PI) / taille
        const c = Math.cos(k * (v.kx * x + v.ky * y) + v.p) * v.a * k
        gx += c * v.kx
        gy += c * v.ky
      }
      const i = (y * taille + x) * 2
      pentes[i] = gx
      pentes[i + 1] = gy
      max = Math.max(max, Math.abs(gx), Math.abs(gy))
    }
  }
  const pixels = new Uint8Array(taille * taille * 4)
  for (let i = 0; i < taille * taille; i++) {
    pixels[i * 4] = Math.round(127.5 + (pentes[i * 2] / max) * 127.5)
    pixels[i * 4 + 1] = Math.round(127.5 + (pentes[i * 2 + 1] / max) * 127.5)
    pixels[i * 4 + 2] = 255
    pixels[i * 4 + 3] = 255
  }
  const t = new THREE.DataTexture(pixels, taille, taille, THREE.RGBAFormat)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.magFilter = THREE.LinearFilter
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.needsUpdate = true
  return t
}

const MER_VERTEX = /* glsl */ `
uniform mat4 textureMatrix;
varying vec4 vUvReflet;
varying vec3 vMonde;
void main() {
  vUvReflet = textureMatrix * vec4(position, 1.0);
  vec4 monde = modelMatrix * vec4(position, 1.0);
  vMonde = monde.xyz;
  gl_Position = projectionMatrix * viewMatrix * monde;
}
`

const MER_FRAGMENT = /* glsl */ `
uniform sampler2D tDiffuse;
uniform vec3 color;
uniform sampler2D uHoule;
uniform float uTemps;
uniform float uReflet;
uniform float uLoin;
uniform vec3 uProfond;
uniform vec3 uClair;
uniform vec3 uHorizon;
uniform vec3 uZenith;
uniform vec3 uSoleil;
uniform vec3 uCouleurSoleil;
varying vec4 vUvReflet;
varying vec3 vMonde;

vec2 pente(vec2 p, float echelle, vec2 vitesse) {
  return texture2D(uHoule, p / echelle + vitesse * uTemps).rg * 2.0 - 1.0;
}

void main() {
  vec2 p = vMonde.xz;
  vec2 g = pente(p, 74.0, vec2(0.0042, 0.0026)) + pente(p, 29.0, vec2(-0.0071, 0.0049)) * 0.6;
  #ifndef MER_SIMPLE
  g += pente(p, 11.0, vec2(0.012, -0.009)) * 0.35;
  #endif
  float dist = distance(cameraPosition, vMonde);
  // Au loin, la houle s'aplatit (sinon elle scintille) et la mer rejoint la brume de l'horizon.
  float proche = 1.0 - smoothstep(uLoin * 0.12, uLoin * 0.6, dist);
  vec3 n = normalize(vec3(-g.x * 0.16 * proche, 1.0, -g.y * 0.16 * proche));
  vec3 v = normalize(cameraPosition - vMonde);
  float fresnel = 0.02 + 0.98 * pow(1.0 - max(dot(n, v), 0.0), 5.0);
  vec3 r = reflect(-v, n);
  vec3 ciel = mix(uHorizon, uZenith, pow(clamp(r.y, 0.0, 1.0), 0.5));
  if (uReflet > 0.5) {
    vec2 uv = vUvReflet.xy / vUvReflet.w + n.xz * 0.05 * proche;
    ciel = texture2D(tDiffuse, uv).rgb;
  }
  float lumiere = clamp(dot(n, uSoleil), 0.0, 1.0);
  vec3 eau = mix(uProfond, uClair, 0.18 + 0.5 * lumiere * lumiere);
  vec3 c = mix(eau, ciel, fresnel);
  float s = max(dot(r, uSoleil), 0.0);
  c += uCouleurSoleil * (pow(s, 380.0) * 7.0 + pow(s, 22.0) * 0.08) * proche;
  c = mix(c, uHorizon, smoothstep(uLoin * 0.3, uLoin * 0.92, dist));
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`

function shaderMer(houle: THREE.Texture, soleil: THREE.Vector3) {
  return {
    name: 'mer',
    uniforms: {
      tDiffuse: { value: null as THREE.Texture | null },
      color: { value: new THREE.Color() },
      textureMatrix: { value: new THREE.Matrix4() },
      uHoule: { value: houle },
      uTemps: { value: 0 },
      uReflet: { value: 0 },
      uLoin: { value: 2000 },
      uProfond: { value: lineaire(TEINTES.profond) },
      uClair: { value: lineaire(TEINTES.clair) },
      uHorizon: { value: lineaire(TEINTES.horizon) },
      uZenith: { value: lineaire(TEINTES.zenith) },
      uSoleil: { value: soleil.clone() },
      uCouleurSoleil: { value: lineaire(TEINTES.soleil) },
    },
    vertexShader: MER_VERTEX,
    fragmentShader: MER_FRAGMENT,
  }
}

// ------------------------------------------------------------------ décor complet

export class Environnement {
  readonly ciel: THREE.Mesh
  readonly mer: THREE.Mesh
  readonly soleil = DIRECTION_SOLEIL.clone()
  private miroir: Reflector | null = null
  private houle: THREE.DataTexture
  private envCible: THREE.WebGLRenderTarget | null = null
  private scene: THREE.Scene

  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, options: OptionsEnvironnement) {
    this.scene = scene
    this.houle = textureHoule()

    this.ciel = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), materiauCiel(this.soleil))
    this.ciel.name = 'Ciel'
    this.ciel.frustumCulled = false
    this.ciel.renderOrder = -10
    this.ciel.raycast = () => {}

    const geometrie = new THREE.CircleGeometry(9000, 72)
    const shader = shaderMer(this.houle, this.soleil)
    if (options.qualite === 'haute') {
      const miroir = new Reflector(geometrie, { shader, textureWidth: 512, textureHeight: 512, multisample: 0, clipBias: 0.002 })
      // Le reflet n'est recalculé que si la vue ou le navire ont changé : au repos, seule la houle bouge,
      // et le reflet de l'image précédente reste juste (un rendu de la scène économisé à chaque image).
      const rendreMiroir = miroir.onBeforeRender
      miroir.onBeforeRender = (...args) => {
        if (!this.refletsActifs || !this.miroirPerime) return
        this.miroirPerime = false
        rendreMiroir.apply(miroir, args)
      }
      this.miroir = miroir
      this.mer = miroir
      ;(this.mer.material as THREE.ShaderMaterial).uniforms.uReflet.value = 1
    } else {
      const materiau = new THREE.ShaderMaterial({ ...shader, defines: { MER_SIMPLE: '' } })
      this.mer = new THREE.Mesh(geometrie, materiau)
    }
    this.mer.name = 'Mer'
    this.mer.rotation.x = -Math.PI / 2
    this.mer.position.set(options.centre.x, options.flottaison, options.centre.z)
    this.mer.raycast = () => {}
    scene.add(this.ciel, this.mer)

    // Éclairage d'ambiance tiré du ciel (réflexions sur les vitrages, lumière douce sur les ponts).
    const pmrem = new THREE.PMREMGenerator(renderer)
    const sceneCiel = new THREE.Scene()
    const cielEnv = new THREE.Mesh(this.ciel.geometry, this.ciel.material)
    cielEnv.frustumCulled = false
    sceneCiel.add(cielEnv)
    this.envCible = pmrem.fromScene(sceneCiel, 0.02, 0.1, 100)
    pmrem.dispose()
    scene.environment = this.envCible.texture
  }

  get avecReflets() {
    return this.miroir !== null && !this.refletsCoupes
  }

  /**
   * Calques vus dans le reflet : seulement le calque 0 (coque, façades, sols, ciel). L'intérieur des ponts (calque 2,
   * caché par les façades) et l'image du plan (calque 1) n'y sont pas dessinés : moitié moins de travail par reflet.
   */
  preparerReflet(camera: THREE.Camera) {
    this.miroir?.getReflectionCamera(camera).layers.set(0)
  }

  /**
   * À chaque image rendue : temps de la houle, distance du plan lointain. `change` : la vue ou le navire ont bougé
   * depuis l'image précédente (le reflet est alors recalculé).
   */
  maj(temps: number, camera: THREE.PerspectiveCamera, change = true) {
    const u = (this.mer.material as THREE.ShaderMaterial).uniforms
    u.uTemps.value = temps
    u.uLoin.value = camera.far
    if (change) this.miroirPerime = true
  }

  /** Taille du miroir des reflets : la moitié de celle du canevas (pixels physiques). */
  redimensionner(largeur: number, hauteur: number) {
    this.miroir?.getRenderTarget().setSize(Math.max(64, Math.round(largeur / 2)), Math.max(64, Math.round(hauteur / 2)))
  }

  /** Renonce aux reflets pour de bon (appareil trop lent) : la mer garde sa houle, son ciel et son soleil. */
  couperReflets() {
    this.refletsActifs = false
    this.refletsCoupes = true
    ;(this.mer.material as THREE.ShaderMaterial).uniforms.uReflet.value = 0
  }

  private refletsCoupes = false

  /** Reflets du miroir recalculés ou non (inutiles quand le décor est voilé : on économise un rendu). */
  set reflets(oui: boolean) {
    if (this.refletsCoupes) return
    if (oui && !this.refletsActifs) this.miroirPerime = true
    this.refletsActifs = oui
  }

  private refletsActifs = true
  private miroirPerime = true

  liberer() {
    this.scene.remove(this.ciel, this.mer)
    if (this.scene.environment === this.envCible?.texture) this.scene.environment = null
    this.envCible?.dispose()
    this.ciel.geometry.dispose()
    ;(this.ciel.material as THREE.Material).dispose()
    this.mer.geometry.dispose()
    ;((this.mer.material as THREE.ShaderMaterial).uniforms.uHoule.value as THREE.Texture | null)?.dispose()
    ;(this.mer.material as THREE.Material).dispose()
    this.miroir?.dispose()
    this.houle.dispose()
  }
}
