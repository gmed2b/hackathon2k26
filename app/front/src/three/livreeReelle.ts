import * as THREE from 'three';
import { textureInscription, textureLogoCheminee, ZONE_INSCRIPTION, ZONE_LOGO_CHEMINEE } from './marquages';

/**
 * Livrée réelle du Mega Serena, appliquée à la maquette de Mehdi (Accueil3D) sans modifier son code :
 * coque jaune jusqu'à 10,4 m au-dessus de la flottaison puis blanche, filet bleu marine, carène rouge,
 * cheminée marine / jaune / noire, canots orange, inscription et tête de Maure (`marquages.ts`), et la mer
 * à la flottaison quand le navire est assemblé.
 *
 * Couleurs et hauteurs mesurées sur des photos du navire (méthode : README de la vitrine 3D de Mohammed, commit ad993d7, retirée du dépôt).
 *
 * Repère de la maquette de l'équipe : mètres, X vers la proue depuis la perpendiculaire arrière,
 * Y vers le haut depuis la quille.
 */
export const LIVREE = {
  jaune: '#ffc400',
  blanc: '#ffffff',
  marine: '#15244a',
  noir: '#101216',
  carene: '#7a2418',
  canot: '#ff5a1f',
  mer: '#3d8791',
} as const;

/** Tirant d'eau du plan général (app/back/data/reel/navire.json). */
export const FLOTTAISON_M = 6.8;
const COQUE = { finCarene: 7.3, filet: [8.0, 8.9], hautJaune: 17.2 } as const;
// Cheminée (lue dans le GLB) ; bandes de bas en haut : marine jusqu'à 17 %, jaune jusqu'à 63 %, noir au-dessus.
const CHEMINEE = { x: [39.5, 63.5], y: [34.2, 44.0], bandes: [0.17, 0.63] } as const;

const GLSL_COQUE = /* glsl */ `
  float yM = vModele.y;
  diffuseColor.rgb = yM < uCoque.x ? uCarene
    : (yM >= uCoque.y && yM < uCoque.z) ? uMarine
    : yM < uCoque.w ? uJaune
    : uBlanc;
`;

const GLSL_CHEMINEE = /* glsl */ `
  if (vModele.x > uCheminee.x && vModele.x < uCheminee.y) {
    float f = (vModele.y - uCheminee.z) / (uCheminee.w - uCheminee.z);
    diffuseColor.rgb = f < uBandes.x ? uMarine : f < uBandes.y ? uJaune : uNoir;
  }
`;

// Inscription projetée sur les deux flancs. À bâbord (z < 0), elle se lit de la proue vers la poupe.
const GLSL_INSCRIPTION = /* glsl */ `
  if (abs(vModele.z) > 3.0 && vModele.x > uInscription.x && vModele.x < uInscription.y
      && vModele.y > uInscription.z && vModele.y < uInscription.w) {
    float u = (vModele.x - uInscription.x) / (uInscription.y - uInscription.x);
    if (vModele.z < 0.0) u = 1.0 - u;
    vec4 marque = texture2D(uTexInscription, vec2(u, (vModele.y - uInscription.z) / (uInscription.w - uInscription.z)));
    diffuseColor.rgb = mix(diffuseColor.rgb, marque.rgb, marque.a);
  }
`;

// Tête de Maure sur les deux faces de la cheminée, tournée vers la proue de chaque côté.
const GLSL_LOGO = /* glsl */ `
  if (abs(vModele.z) > 1.5 && vModele.x > uLogo.x && vModele.x < uLogo.y && vModele.y > uLogo.z && vModele.y < uLogo.w) {
    float u = 1.0 - (vModele.x - uLogo.x) / (uLogo.y - uLogo.x);
    vec4 marque = texture2D(uTexLogo, vec2(u, (vModele.y - uLogo.z) / (uLogo.w - uLogo.z)));
    diffuseColor.rgb = mix(diffuseColor.rgb, marque.rgb, marque.a);
  }
`;

type Uniforme = { value: THREE.Color | THREE.Vector4 | THREE.Vector2 | THREE.Texture };

/** Colore le matériau selon la position dans le repère de la maquette (le matériau reste le même objet). */
function peindreParBandes(materiau: THREE.Material, versModele: THREE.Matrix4, uniforms: Record<string, Uniforme>, glsl: string, cle: string) {
  const types = (u: Uniforme['value']) => ('isTexture' in u ? 'sampler2D' : 'isColor' in u ? 'vec3' : 'isVector4' in u ? 'vec4' : 'vec2');
  materiau.onBeforeCompile = shader => {
    shader.uniforms.uVersModele = { value: versModele };
    Object.assign(shader.uniforms, uniforms);
    const declarations = Object.entries(uniforms).map(([nom, u]) => `uniform ${types(u.value)} ${nom};`).join('\n');
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform mat4 uVersModele;\nvarying vec3 vModele;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvModele = (uVersModele * vec4(position, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vModele;\n${declarations}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${glsl}`);
  };
  materiau.customProgramCacheKey = () => cle;
  materiau.needsUpdate = true;
}

const couleur = (hex: string) => ({ value: new THREE.Color(hex) });

/** Disque de mer dont le bord se fond dans la page (dégradé calculé, sans canvas). */
function textureBordDouce(taille = 128): THREE.DataTexture {
  const pixels = new Uint8Array(taille * taille * 4);
  for (let y = 0; y < taille; y++) {
    for (let x = 0; x < taille; x++) {
      const r = Math.hypot(x / (taille - 1) - 0.5, y / (taille - 1) - 0.5) * 2;
      const a = 1 - THREE.MathUtils.smoothstep(r, 0.45, 1);
      const i = (y * taille + x) * 4;
      pixels[i] = pixels[i + 1] = pixels[i + 2] = Math.round(a * 255);
      pixels[i + 3] = 255;
    }
  }
  const texture = new THREE.DataTexture(pixels, taille, taille, THREE.RGBAFormat);
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

interface Internes {
  navire?: THREE.Object3D;
  scene?: THREE.Scene;
}

const zone = (z: { x: readonly number[]; y: readonly number[] }) => ({ value: new THREE.Vector4(z.x[0], z.x[1], z.y[0], z.y[1]) });

/**
 * Applique la livrée à une maquette Accueil3D chargée (après `pret`).
 * `marquages` : inscription et tête de Maure (dessinées sur un canvas ; ignorées s'il n'y en a pas).
 * `mer` : disque de mer à la flottaison ; false quand la maquette a déjà sa mer (`maquette/environnement.ts`).
 * Renvoie la fonction qui retire la mer et la lumière ajoutées, ou null si la maquette n'a pas la
 * structure attendue (rien n'est alors modifié).
 */
export function appliquerLivreeReelle(vue: unknown, { marquages = true, mer: avecMer = true } = {}): (() => void) | null {
  const { navire, scene } = (vue ?? {}) as Internes;
  if (!navire?.isObject3D || !(scene as THREE.Scene | undefined)?.isScene) return null;
  const sceneVue = scene as THREE.Scene;

  navire.updateMatrixWorld(true);
  const texInscription = marquages ? textureInscription() : null;
  const texLogo = marquages ? textureLogoCheminee() : null;
  const coque: THREE.Material[] = [];
  let noeudCoque: THREE.Object3D | null = null;

  for (const noeud of navire.children) {
    // Les ponts montent et descendent (vue éclatée) : on se place dans le repère de leur nœud.
    const versNoeud = noeud.matrixWorld.clone().invert();
    noeud.traverse(objet => {
      const maille = objet as THREE.Mesh;
      if (!maille.isMesh) return;
      const versModele = versNoeud.clone().multiply(maille.matrixWorld);
      for (const materiau of [maille.material].flat() as THREE.MeshLambertMaterial[]) {
        switch (materiau.name) {
          case 'Coque jaune':
          case 'Carène antifouling':
            peindreParBandes(materiau, versModele, {
              uCoque: { value: new THREE.Vector4(COQUE.finCarene, COQUE.filet[0], COQUE.filet[1], COQUE.hautJaune) },
              uCarene: couleur(LIVREE.carene),
              uMarine: couleur(LIVREE.marine),
              uJaune: couleur(LIVREE.jaune),
              uBlanc: couleur(LIVREE.blanc),
              ...(texInscription && { uInscription: zone(ZONE_INSCRIPTION), uTexInscription: { value: texInscription } }),
            }, texInscription ? GLSL_COQUE + GLSL_INSCRIPTION : GLSL_COQUE, texInscription ? 'livree-coque-marquee' : 'livree-coque');
            coque.push(materiau);
            noeudCoque = noeud;
            break;
          case 'Cheminée':
            materiau.color?.set(LIVREE.jaune);
            peindreParBandes(materiau, versModele, {
              uCheminee: { value: new THREE.Vector4(CHEMINEE.x[0], CHEMINEE.x[1], CHEMINEE.y[0], CHEMINEE.y[1]) },
              uBandes: { value: new THREE.Vector2(CHEMINEE.bandes[0], CHEMINEE.bandes[1]) },
              uMarine: couleur(LIVREE.marine),
              uJaune: couleur(LIVREE.jaune),
              uNoir: couleur(LIVREE.noir),
              ...(texLogo && { uLogo: zone(ZONE_LOGO_CHEMINEE), uTexLogo: { value: texLogo } }),
            }, texLogo ? GLSL_CHEMINEE + GLSL_LOGO : GLSL_CHEMINEE, texLogo ? 'livree-cheminee-marquee' : 'livree-cheminee');
            break;
          case 'Canot orange':
            materiau.color?.set(LIVREE.canot);
            break;
          case 'Noir mat':
            materiau.color?.set(LIVREE.noir);
            break;
        }
      }
    });
  }

  // Visibilité de la coque (la maquette l'efface en vue éclatée ou sur un pont) : la mer et la lumière la suivent.
  const visibiliteCoque = () => {
    const m = coque[0];
    if (!m || !noeudCoque?.visible) return 0;
    return m.transparent ? m.opacity : 1;
  };

  const boite = new THREE.Box3().setFromObject(navire);
  const centre = boite.getCenter(new THREE.Vector3());

  // Lumière qui suit la caméra : le flanc regardé est éclairé, comme sur une photo prise soleil dans le dos.
  const lampe = new THREE.DirectionalLight('#fff6e8', 0);
  lampe.target.position.copy(centre);
  sceneVue.add(lampe, lampe.target);

  // Mer à la flottaison, en disque allongé qui se fond dans la page.
  const textureMer = textureBordDouce();
  const mer = new THREE.Mesh(
    new THREE.CircleGeometry(1, 96),
    new THREE.MeshBasicMaterial({ color: LIVREE.mer, alphaMap: textureMer, transparent: true, depthWrite: false, opacity: 0 }),
  );
  mer.rotation.x = -Math.PI / 2;
  mer.position.set(centre.x, FLOTTAISON_M, centre.z);
  const longueur = boite.max.x - boite.min.x;
  mer.scale.set(longueur, longueur * 0.5, 1);
  mer.renderOrder = -1;
  mer.raycast = () => {}; // la mer ne capte pas les touchers
  mer.visible = avecMer;
  if (avecMer) sceneVue.add(mer);

  const precedent = sceneVue.onBeforeRender;
  sceneVue.onBeforeRender = function (...args) {
    precedent.apply(this, args);
    const camera = args[2];
    const v = visibiliteCoque();
    lampe.intensity = 1.3 * v;
    lampe.position.copy(camera.position).add(new THREE.Vector3(0, 40, 0));
    const materiauMer = mer.material as THREE.MeshBasicMaterial;
    materiauMer.opacity = 0.85 * v;
    mer.visible = avecMer && v > 0.01;
  };

  return () => {
    sceneVue.onBeforeRender = precedent;
    sceneVue.remove(lampe, lampe.target, mer);
    lampe.dispose();
    mer.geometry.dispose();
    (mer.material as THREE.Material).dispose();
    textureMer.dispose();
    texInscription?.dispose();
    texLogo?.dispose();
  };
}
