import 'fast-text-encoding';

import { Asset } from 'expo-asset';
import { File } from 'expo-file-system';
import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

import {
  bornerEtat,
  cadrer,
  INCLINAISON_MAX,
  interpoler,
  pointSolSousEcran,
  positionCamera,
  projeter,
  repereCamera,
  type Boite,
  type Ecran,
  type EtatCamera,
  type Emprise,
  type Limites,
  type Vec3,
} from './camera';
import type { NiveauExplo, SourceExplo } from './sources';

/**
 * Scène de l'explorateur : three.js sur WebGPU natif (react-native-webgpu + WebGPURenderer).
 * Portage de l'accueil 3D web (ancien front-3d, repris dans front/src/three/maquette/accueil3d.ts) : un groupe par pont, ponts
 * écartés et inclinés (vue éclatée) ou pont choisi vu de dessus (vue pont), mêmes couleurs.
 * La caméra est pilotée de l'extérieur par un EtatCamera (camera.ts) : gestes de carte.
 */

/** Couleurs de rendu par nom de matériau du GLB (charte Corsica Ferries, rendu « maquette »). */
const COULEURS: Record<string, string> = {
  peinture_jaune: '#FFE600',
  antifouling: '#2B3170',
  peinture_blanche: '#FFFFFF',
  peinture_grise: '#C4C9DF',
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
};
const COULEURS_SOL: Record<string, string> = { peinture_blanche: '#9FA8CF', peinture_grise: '#9FA8CF' };

const ECHELLE_CLOISONS = 0.5;
const FACADE_ECLATEE = 0.22;
const DUREE_ECLATEMENT = 900;
const DUREE_CAMERA = 850;
const VUE_ECLATEE = { azimut: 0.3, inclinaison: 1.02 };
const VUE_PONT = { azimut: -Math.PI / 2, inclinaison: 0 };
export const FOV = 30;

type Couche = { noeud: THREE.Object3D; materiaux: THREE.MeshLambertMaterial[]; facade: boolean };

type NiveauInterne = NiveauExplo & {
  index: number;
  groupe: THREE.Group;
  altitude: number;
  boite: THREE.Box3;
  couches: Couche[];
  y: number;
  yDepart: number;
  yCible: number;
  tDebut: number;
  opacite: number;
  opaciteCible: number;
  facade: number;
  facadeCible: number;
};

export type Vue = { type: 'eclatee' } | { type: 'pont'; niveau: string };

export type Marges = { haut: number; bas: number; gauche: number; droite: number };

export type Ancre = { id: string; niveau: string; x: number; z: number };

export type Projection = { x: number; y: number; visible: boolean };

async function lireGlb(module: number): Promise<ArrayBuffer> {
  const asset = Asset.fromModule(module);
  await asset.downloadAsync();
  const uri = asset.localUri ?? asset.uri;
  if (uri.startsWith('http')) {
    // Metro en développement : le fichier est servi par le serveur de développement.
    const r = await fetch(uri);
    return r.arrayBuffer();
  }
  return new File(uri).arrayBuffer();
}

export class SceneExplorateur {
  private renderer: THREE.WebGPURenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(FOV, 1, 1, 5000);
  private niveaux: NiveauInterne[] = [];
  private coque: Couche | null = null;
  private libere = false;
  private pas = 12;
  /** Vue pont : proue en haut pour le navire (portrait), nord en haut pour la fac. */
  private azimutPont = VUE_PONT.azimut;
  private eclate = true;
  private focus: string | null = null;
  private anim: { t0: number; de: EtatCamera; a: EtatCamera } | null = null;
  private raycaster = new THREE.Raycaster();
  private marges: Marges = { haut: 0, bas: 0, gauche: 0, droite: 0 };
  private imagesMesure = 0;
  private debutMesure = 0;
  /** Images par seconde mesurées sur la dernière seconde. */
  ips = 0;
  etat: EtatCamera = { cible: [0, 0, 0], distance: 100, azimut: 0, inclinaison: 1 };
  ecran: Ecran;
  /** Appelé après chaque image (pour placer les étiquettes). */
  apresImage: (() => void) | null = null;

  constructor(
    private context: GPUCanvasContext & { present: () => void },
    device: GPUDevice,
    largeur: number,
    hauteur: number,
    pixelRatio: number,
  ) {
    const canvas = context.canvas as unknown as { width: number; height: number };
    canvas.width = Math.round(largeur * pixelRatio);
    canvas.height = Math.round(hauteur * pixelRatio);
    this.ecran = { largeur, hauteur, fov: FOV };
    this.renderer = new THREE.WebGPURenderer({
      // three attend un HTMLCanvasElement : le canevas natif en imite le nécessaire.
      canvas: context.canvas as unknown as HTMLCanvasElement,
      context: context as unknown as GPUCanvasContext,
      device,
      antialias: true,
      alpha: true,
    });
    this.renderer.setClearColor(0x000000, 0);
    this.camera.aspect = largeur / hauteur;
    this.camera.updateProjectionMatrix();

    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x8c96c4, 1.9));
    const soleil = new THREE.DirectionalLight(0xffffff, 2.0);
    soleil.position.set(-60, 120, 90);
    this.scene.add(soleil);
    const contre = new THREE.DirectionalLight(0xdfe4ff, 0.5);
    contre.position.set(80, 40, -100);
    this.scene.add(contre);
  }

  async demarrer(source: SourceExplo) {
    await this.renderer.init();
    const tampon = await lireGlb(source.modele);
    const gltf = await new GLTFLoader().parseAsync(tampon, '');
    if (this.libere) return;
    this.preparer(gltf.scene, source);
    this.azimutPont = source.id === 'fac' ? 0 : VUE_PONT.azimut;
    // Écart entre niveaux dans la vue éclatée (accueil 3D web : 30 m en portrait pour le navire)
    this.pas = source.id === 'fac' ? 18 : 36;
    this.appliquerDisposition(false);
    this.etat = this.etatCible();
    this.renderer.setAnimationLoop(this.boucle);
  }

  get listeNiveaux(): NiveauExplo[] {
    return this.niveaux.map(({ id, court, nom }) => ({ id, court, nom }));
  }

  private preparer(racine: THREE.Object3D, source: SourceExplo) {
    const remplacer = (noeud: THREE.Object3D, role: string) => {
      const materiaux: THREE.MeshLambertMaterial[] = [];
      noeud.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        const sources = Array.isArray(m.material) ? m.material : [m.material];
        const nouveaux = sources.map((s) => {
          const std = s as THREE.MeshStandardMaterial;
          const couleur = (role === 'sol' ? COULEURS_SOL[std.name] : undefined) ?? COULEURS[std.name] ?? std.color ?? 0xffffff;
          // Pas de normales dans les GLB allégés : facettes calculées au pixel (rendu « maquette »).
          const mat = new THREE.MeshLambertMaterial({ name: std.name, color: couleur, side: std.side, flatShading: true });
          materiaux.push(mat);
          s.dispose();
          return mat;
        });
        m.material = Array.isArray(m.material) ? nouveaux : nouveaux[0];
      });
      return materiaux;
    };

    const parNiveau = new Map<string, THREE.Object3D[]>();
    const altitudes = new Map<string, number>();
    for (const noeud of [...racine.children]) {
      const id = source.niveauDuNoeud(noeud.name, (noeud.userData ?? {}) as Record<string, unknown>);
      if (id === 'coque') {
        this.coque = { noeud, materiaux: remplacer(noeud, 'coque'), facade: false };
        continue;
      }
      if (!id) continue;
      if (!parNiveau.has(id)) parNiveau.set(id, []);
      parNiveau.get(id)!.push(noeud);
      const alt = Number(noeud.userData?.altitude_m);
      if (Number.isFinite(alt)) altitudes.set(id, alt);
    }

    const connus = source.niveaux;
    const ids = connus ? connus.map((n) => n.id).filter((id) => parNiveau.has(id)) : [...parNiveau.keys()];
    const niveaux: NiveauInterne[] = [];
    for (const id of ids) {
      const groupe = new THREE.Group();
      groupe.name = `niveau-${id}`;
      const couches: Couche[] = [];
      for (const noeud of parNiveau.get(id)!) {
        groupe.add(noeud);
        // Navire : un nœud Pont_N avec ses couches Pont_N_sol, _cloisons, _facade…
        const enfants = noeud.name.startsWith('Pont_') ? [...noeud.children] : [noeud];
        for (const g of enfants) {
          const role = g === noeud ? 'sol' : g.name.slice(noeud.name.length + 1);
          couches.push({ noeud: g, materiaux: remplacer(g, role), facade: role === 'facade' });
        }
      }
      groupe.updateMatrixWorld(true);
      let boite = new THREE.Box3().setFromObject(groupe);
      const altitude = altitudes.get(id) ?? boite.min.y;
      // Cloisons abaissées (style maquette) : on voit le sol de chaque cabine et de chaque salle.
      // Fac : les murs font la hauteur d'un étage (5 m), on les ramène à 1,5 m environ.
      const abaisser = source.id === 'navire' ? /_(cabines|cloisons)$/ : /^murs-/;
      const echelle = source.id === 'navire' ? ECHELLE_CLOISONS : 0.3;
      for (const c of couches) {
        if (abaisser.test(c.noeud.name)) {
          c.noeud.scale.y = echelle;
          c.noeud.position.y = altitude * (1 - echelle);
        }
      }
      groupe.updateMatrixWorld(true);
      boite = new THREE.Box3().setFromObject(groupe);
      const connu = connus?.find((n) => n.id === id);
      niveaux.push({
        id,
        court: connu?.court ?? id,
        nom: connu?.nom ?? `Pont ${id}`,
        index: 0,
        groupe,
        altitude,
        boite,
        couches,
        y: 0,
        yDepart: 0,
        yCible: 0,
        tDebut: 0,
        opacite: 1,
        opaciteCible: 1,
        facade: 1,
        facadeCible: 1,
      });
      this.scene.add(groupe);
    }
    if (this.coque) this.scene.add(this.coque.noeud);
    niveaux.sort((a, b) => a.altitude - b.altitude);
    niveaux.forEach((n, i) => (n.index = i));
    this.niveaux = niveaux;
    if (!niveaux.length) throw new Error('Aucun niveau dans le modèle 3D');
  }

  // ---------------------------------------------------------------- vues

  definirMarges(m: Marges) {
    this.marges = m;
  }

  /** Change de vue avec animation des ponts et de la caméra. */
  definirVue(vue: Vue, anime = true) {
    this.eclate = true;
    this.focus = vue.type === 'pont' && this.niveaux.some((n) => n.id === vue.niveau) ? vue.niveau : null;
    this.appliquerDisposition(anime);
    this.recentrer(anime);
  }

  /** Ramène la caméra sur le cadrage de la vue en cours. */
  recentrer(anime = true) {
    const cible = this.etatCible();
    if (anime) this.anim = { t0: performance.now(), de: this.etat, a: cible };
    else {
      this.anim = null;
      this.etat = cible;
    }
  }

  get vue(): Vue {
    return this.focus ? { type: 'pont', niveau: this.focus } : { type: 'eclatee' };
  }

  private appliquerDisposition(anime: boolean) {
    const maintenant = performance.now();
    const base = this.niveaux[0].altitude;
    const n = this.niveaux.length;
    const focus = this.niveaux.find((x) => x.id === this.focus) ?? null;
    for (const p of this.niveaux) {
      const cible = this.eclate ? base + p.index * this.pas - p.altitude : 0;
      if (cible !== p.yCible || !anime) {
        p.yDepart = anime ? p.y : cible;
        p.yCible = cible;
        const rang = n - 1 - p.index;
        p.tDebut = maintenant + (anime ? rang * 60 : -DUREE_ECLATEMENT);
        if (!anime) p.y = p.groupe.position.y = cible;
      }
      p.opaciteCible = !focus || p === focus ? 1 : 0;
      p.facadeCible = focus ? 0 : FACADE_ECLATEE;
      if (!anime) {
        p.opacite = p.opaciteCible;
        p.facade = p.facadeCible;
      }
    }
    if (this.coque) this.coque.noeud.visible = false;
    this.appliquerOpacites();
  }

  private appliquerOpacites() {
    for (const p of this.niveaux) {
      p.groupe.visible = p.opacite > 0.01;
      for (const c of p.couches) {
        const o = p.opacite * (c.facade ? p.facade : 1);
        c.noeud.visible = o > 0.01;
        for (const m of c.materiaux) {
          const transparent = o < 0.995;
          if (m.transparent !== transparent) {
            m.transparent = transparent;
            m.needsUpdate = true;
          }
          m.opacity = o;
          m.depthWrite = o > 0.5;
        }
      }
    }
  }

  /** Boîte de ce qui est montré : la pile éclatée, ou le pont choisi. */
  private boiteVue(): Boite {
    const b = new THREE.Box3();
    const focus = this.niveaux.find((x) => x.id === this.focus);
    for (const p of focus ? [focus] : this.niveaux) {
      const bp = p.boite.clone();
      bp.min.y = p.altitude;
      bp.max.y = focus ? p.altitude + 0.5 : Math.max(bp.max.y, p.altitude + 3);
      bp.translate(new THREE.Vector3(0, p.yCible, 0));
      b.union(bp);
    }
    return { min: [b.min.x, b.min.y, b.min.z], max: [b.max.x, b.max.y, b.max.z] };
  }

  /** Emprise au sol de la vue (bornes du déplacement). */
  emprise(): Emprise {
    const b = this.boiteVue();
    return { minX: b.min[0], maxX: b.max[0], minZ: b.min[2], maxZ: b.max[2] };
  }

  limites(): Limites {
    const b = this.boiteVue();
    const taille = Math.max(b.max[0] - b.min[0], b.max[2] - b.min[2], b.max[1] - b.min[1]);
    return { distanceMin: Math.max(8, taille * 0.12), distanceMax: taille * 4.5, inclinaisonMin: 0, inclinaisonMax: INCLINAISON_MAX };
  }

  private etatCible(): EtatCamera {
    const b = this.boiteVue();
    const { largeur, hauteur } = this.ecran;
    const m = this.marges;
    const vue = this.focus ? { ...VUE_PONT, azimut: this.azimutPont } : VUE_ECLATEE;
    const e = cadrer(b, vue.azimut, vue.inclinaison, this.ecran, {
      marge: this.focus ? 1.08 : 1.04,
      utileL: (largeur - m.gauche - m.droite) / largeur,
      utileH: (hauteur - m.haut - m.bas) / hauteur,
      decalageBas: m.bas - m.haut,
    });
    // En vue pont, la cible est posée sur le sol du pont (pivot des gestes)
    if (this.focus) e.cible[1] = b.min[1];
    // Décalage horizontal : la place des étiquettes (à gauche) et du sélecteur (à droite)
    const { droite } = repereCamera(e.azimut, e.inclinaison);
    const mpp = (2 * e.distance * Math.tan((FOV * Math.PI) / 360)) / hauteur;
    const dx = ((m.droite - m.gauche) / 2) * mpp;
    e.cible = [e.cible[0] + droite[0] * dx, e.cible[1], e.cible[2] + droite[2] * dx];
    return e;
  }

  /** Les gestes modifient l'état de caméra : l'animation en cours s'arrête. */
  modifierEtat(f: (e: EtatCamera) => EtatCamera) {
    this.anim = null;
    this.etat = bornerEtat(f(this.etat), this.emprise(), this.limites(), 10);
  }

  /** Point du sol de la vue sous un point de l'écran. */
  pointSol(px: number, py: number): Vec3 | null {
    return pointSolSousEcran(this.etat, this.ecran, px, py, this.etat.cible[1]);
  }

  /** Niveau visible sous un point de l'écran (toucher un pont dans la vue éclatée), ou null. */
  niveauSous(px: number, py: number): string | null {
    this.appliquerCamera();
    const ndc = new THREE.Vector2((px / this.ecran.largeur) * 2 - 1, 1 - (py / this.ecran.hauteur) * 2);
    this.raycaster.setFromCamera(ndc, this.camera);
    const cibles = this.niveaux.filter((p) => p.opacite > 0.5).map((p) => p.groupe);
    const hit = this.raycaster.intersectObjects(cibles, true)[0];
    if (!hit) return null;
    let o: THREE.Object3D | null = hit.object;
    while (o && !o.name.startsWith('niveau-')) o = o.parent;
    return o ? o.name.slice('niveau-'.length) : null;
  }

  /** Projette des ancres (lieux) à l'écran. */
  projeter(ancres: Ancre[], hauteurAncre = 0.4): Projection[] {
    const parId = new Map(this.niveaux.map((n) => [n.id, n]));
    return ancres.map((a) => {
      const n = parId.get(a.niveau);
      if (!n || n.opacite < 0.5) return { x: 0, y: 0, visible: false };
      const s = projeter(this.etat, this.ecran, [a.x, n.altitude + n.y + hauteurAncre, a.z]);
      return { x: s.x, y: s.y, visible: s.devant };
    });
  }

  /** Position à l'écran de l'étiquette de chaque pont (à l'arrière du pont), pour la vue éclatée. */
  projeterNiveaux(): (Projection & { id: string })[] {
    return this.niveaux.map((n) => {
      const s = projeter(this.etat, this.ecran, [n.boite.min.x, n.altitude + n.y + 0.5, (n.boite.min.z + n.boite.max.z) / 2]);
      return { id: n.id, x: s.x, y: s.y, visible: s.devant && n.opacite > 0.5 };
    });
  }

  /** Mètres par point d'écran à la cible : sert à décider d'afficher les noms selon le zoom. */
  get metresParPoint(): number {
    return (2 * this.etat.distance * Math.tan((FOV * Math.PI) / 360)) / this.ecran.hauteur;
  }

  // ---------------------------------------------------------------- boucle

  private appliquerCamera() {
    const p = positionCamera(this.etat);
    const { avant, droite, haut } = repereCamera(this.etat.azimut, this.etat.inclinaison);
    this.camera.position.set(p[0], p[1], p[2]);
    const m = new THREE.Matrix4().makeBasis(
      new THREE.Vector3(...droite),
      new THREE.Vector3(...haut),
      new THREE.Vector3(-avant[0], -avant[1], -avant[2]),
    );
    this.camera.quaternion.setFromRotationMatrix(m);
    const pres = Math.max(0.3, this.etat.distance * 0.05);
    const loin = this.etat.distance * 4 + 400;
    if (Math.abs(this.camera.near - pres) > pres * 0.1 || Math.abs(this.camera.far - loin) > loin * 0.1) {
      this.camera.near = pres;
      this.camera.far = loin;
      this.camera.updateProjectionMatrix();
    }
    this.camera.updateMatrixWorld(true);
  }

  private boucle = () => {
    if (this.libere) return;
    const maintenant = performance.now();
    const dt = 1 / 60;
    let change = false;
    for (const p of this.niveaux) {
      const t = (maintenant - p.tDebut) / DUREE_ECLATEMENT;
      const k = t <= 0 ? 0 : t >= 1 ? 1 : t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      const y = p.yDepart + (p.yCible - p.yDepart) * k;
      if (y !== p.y) p.y = p.groupe.position.y = y;
      const o = p.opacite + (p.opaciteCible - p.opacite) * (1 - Math.exp(-dt * 9));
      const f = p.facade + (p.facadeCible - p.facade) * (1 - Math.exp(-dt * 7));
      if (Math.abs(o - p.opacite) > 1e-4 || Math.abs(f - p.facade) > 1e-4) change = true;
      p.opacite = Math.abs(o - p.opaciteCible) < 0.003 ? p.opaciteCible : o;
      p.facade = Math.abs(f - p.facadeCible) < 0.003 ? p.facadeCible : f;
    }
    if (change) this.appliquerOpacites();
    if (this.anim) {
      const t = (maintenant - this.anim.t0) / DUREE_CAMERA;
      this.etat = interpoler(this.anim.de, this.anim.a, t);
      if (t >= 1) this.anim = null;
    }
    this.appliquerCamera();
    this.renderer.render(this.scene, this.camera);
    this.context.present();
    this.imagesMesure++;
    if (maintenant - this.debutMesure >= 1000) {
      this.ips = Math.round((this.imagesMesure * 1000) / (maintenant - this.debutMesure));
      this.imagesMesure = 0;
      this.debutMesure = maintenant;
    }
    this.apresImage?.();
  };

  /** Arrête le rendu et libère la mémoire GPU. */
  liberer() {
    if (this.libere) return;
    this.libere = true;
    this.renderer.setAnimationLoop(null);
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        m.geometry.dispose();
        for (const mat of Array.isArray(m.material) ? m.material : [m.material]) mat.dispose();
      }
    });
    this.renderer.dispose();
  }
}
