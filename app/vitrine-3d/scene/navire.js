/**
 * Chargement du navire : GLB (meshopt, et Draco si le fichier l'utilise),
 * mise à l'échelle et centrage automatiques, correction des matériaux
 * d'après la photo, mesures utiles aux effets (coque à la flottaison,
 * cheminée).
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader, DRACO_GLTF_CONFIG } from 'three/addons/loaders/DRACOLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { textureInscription, textureLogoCheminee, ZONE_INSCRIPTION, ZONE_LOGO_CHEMINEE } from '../../front/src/three/marquages.ts';

const COQUE = ['Coque jaune', 'Carène antifouling'];
const CHEMINEE = 'Cheminée';

/** Retouches simples, par nom de matériau du modèle de l'équipe. */
function retouches(c) {
  return {
    'Peinture blanche': { color: c.blanc, roughness: 0.55, metalness: 0.05 },
    'Canot orange': { color: c.canot, roughness: 0.5, metalness: 0 },
    Hublot: { color: c.vitrage, roughness: 0.12, metalness: 0.5 },
    Vitrage: { color: c.vitrage, roughness: 0.1, metalness: 0.55 },
    'Noir mat': { color: c.noir, roughness: 0.85, metalness: 0 },
    Rambarde: { color: '#e8eaec', roughness: 0.4, metalness: 0.35 },
    'Acier gris': { color: '#7b8189', roughness: 0.5, metalness: 0.6 },
  };
}

/**
 * Matériau dont la couleur dépend de la position dans le repère du modèle :
 * bandes de la coque ou de la cheminée. Le fichier d'origine n'est pas
 * modifié, tout se fait en mémoire.
 */
function materiauABandes(origine, versModele, uniforms, glsl, cle) {
  const m = new THREE.MeshStandardMaterial({
    roughness: 0.45,
    metalness: 0.08,
    side: origine.side,
  });
  m.name = `${origine.name} (bandes)`;
  m.userData.uniforms = uniforms; // couleurs modifiables à chaud
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uVersModele = { value: versModele };
    Object.assign(shader.uniforms, uniforms);
    const declarations = Object.entries(uniforms)
      .map(([nom, u]) => `uniform ${u.value.isTexture ? 'sampler2D' : u.value.isColor ? 'vec3' : u.value.isVector4 ? 'vec4' : 'vec2'} ${nom};`)
      .join('\n');
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform mat4 uVersModele;\nvarying vec3 vModele;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvModele = (uVersModele * vec4(position, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vModele;\n${declarations}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${glsl}`);
  };
  m.customProgramCacheKey = () => cle;
  return m;
}

const GLSL_COQUE = /* glsl */ `
  float yM = vModele.y;
  diffuseColor.rgb = yM < uCoque.x ? uRouge
    : (yM >= uCoque.y && yM < uCoque.z) ? uMarine
    : yM < uCoque.w ? uJaune
    : uBlanc;
`;

const GLSL_CHEMINEE = /* glsl */ `
  if (vModele.x > uCheminee.x && vModele.x < uCheminee.y) {
    float f = (vModele.y - uCheminee.z) / (uCheminee.w - uCheminee.z);
    diffuseColor.rgb = f < uBandes.x ? uMarine : f < uBandes.y ? uJaune : uNoir;
  } else {
    diffuseColor.rgb = uJaune;
  }
`;

// Inscription projetée sur les deux flancs ; à bâbord (z < 0), elle se lit de la proue vers la poupe.
const GLSL_INSCRIPTION = /* glsl */ `
  if (abs(vModele.z) > 3.0 && vModele.x > uInscription.x && vModele.x < uInscription.y
      && vModele.y > uInscription.z && vModele.y < uInscription.w) {
    float u = (vModele.x - uInscription.x) / (uInscription.y - uInscription.x);
    if (vModele.z < 0.0) u = 1.0 - u;
    vec4 marque = texture2D(uTexInscription, vec2(u, (vModele.y - uInscription.z) / (uInscription.w - uInscription.z)));
    diffuseColor.rgb = mix(diffuseColor.rgb, marque.rgb, marque.a);
  }
`;

// Tête de Maure sur les deux faces de la cheminée, tournée vers la proue.
const GLSL_LOGO = /* glsl */ `
  if (abs(vModele.z) > 1.5 && vModele.x > uLogo.x && vModele.x < uLogo.y && vModele.y > uLogo.z && vModele.y < uLogo.w) {
    float u = 1.0 - (vModele.x - uLogo.x) / (uLogo.y - uLogo.x);
    vec4 marque = texture2D(uTexLogo, vec2(u, (vModele.y - uLogo.z) / (uLogo.w - uLogo.z)));
    diffuseColor.rgb = mix(diffuseColor.rgb, marque.rgb, marque.a);
  }
`;

const zone = (z) => ({ value: new THREE.Vector4(z.x[0], z.x[1], z.y[0], z.y[1]) });

function couleur(hex) {
  return { value: new THREE.Color(hex) };
}

/** Corrige les matériaux : couleurs de la photo, rugosité et métal réalistes. */
function corrigerMateriaux(modele, parametres) {
  const c = parametres.couleurs;
  const table = retouches(c);
  const dejaFaits = new Set();
  const { coque, cheminee } = parametres;
  const texInscription = parametres.modele.marquages ? textureInscription() : null;
  const texLogo = parametres.modele.marquages ? textureLogoCheminee() : null;

  modele.traverse((objet) => {
    if (!objet.isMesh) return;
    const origine = objet.material;
    const versModele = objet.userData.versModele;

    if (coque.corriger && COQUE.includes(origine.name)) {
      objet.material = materiauABandes(origine, versModele, {
        uCoque: { value: new THREE.Vector4(coque.finCareneM, coque.filetMarineM[0], coque.filetMarineM[1], coque.hautJauneM) },
        uRouge: couleur(c.carene),
        uMarine: couleur(c.marine),
        uJaune: couleur(c.jaune),
        uBlanc: couleur(c.blanc),
        ...(texInscription && { uInscription: zone(ZONE_INSCRIPTION), uTexInscription: { value: texInscription } }),
      }, texInscription ? GLSL_COQUE + GLSL_INSCRIPTION : GLSL_COQUE, texInscription ? 'bandes-coque-marquee' : 'bandes-coque');
      return;
    }

    if (cheminee.corriger && origine.name === CHEMINEE) {
      objet.material = materiauABandes(origine, versModele, {
        uCheminee: { value: new THREE.Vector4(cheminee.xM[0], cheminee.xM[1], cheminee.yM[0], cheminee.yM[1]) },
        uBandes: { value: new THREE.Vector2(...cheminee.bandes) },
        uMarine: couleur(c.marine),
        uJaune: couleur(c.jaune),
        uNoir: couleur(c.noir),
        ...(texLogo && { uLogo: zone(ZONE_LOGO_CHEMINEE), uTexLogo: { value: texLogo } }),
      }, texLogo ? GLSL_CHEMINEE + GLSL_LOGO : GLSL_CHEMINEE, texLogo ? 'bandes-cheminee-marquee' : 'bandes-cheminee');
      return;
    }

    const retouche = table[origine.name];
    if (retouche && !dejaFaits.has(origine)) {
      dejaFaits.add(origine);
      origine.color.set(retouche.color);
      origine.roughness = retouche.roughness;
      origine.metalness = retouche.metalness;
    }
  });
}

/**
 * Demi-largeur de la coque à la flottaison, par tranches de 1,5 m le long du
 * navire : sert à garder l'écume contre la coque.
 */
function mesurerFlottaison(modele) {
  const pas = 1.5;
  const points = [];
  const v = new THREE.Vector3();
  const maillesCoque = [];
  modele.traverse((o) => {
    if (o.isMesh && (COQUE.includes(o.userData.materiauOrigine) || /carene|coque|hull/i.test(o.name))) maillesCoque.push(o);
  });
  if (maillesCoque.length === 0) modele.traverse((o) => o.isMesh && maillesCoque.push(o));

  for (const maille of maillesCoque) {
    const position = maille.geometry.attributes.position;
    for (let i = 0; i < position.count; i++) {
      v.fromBufferAttribute(position, i).applyMatrix4(maille.matrixWorld);
      if (Math.abs(v.y) < 0.7) points.push(v.x, Math.abs(v.z));
    }
  }
  if (points.length === 0) return null;

  let xMin = Infinity;
  let xMax = -Infinity;
  for (let i = 0; i < points.length; i += 2) {
    xMin = Math.min(xMin, points[i]);
    xMax = Math.max(xMax, points[i]);
  }
  const tranches = new Float32Array(Math.ceil((xMax - xMin) / pas) + 1);
  for (let i = 0; i < points.length; i += 2) {
    const k = Math.floor((points[i] - xMin) / pas);
    tranches[k] = Math.max(tranches[k], points[i + 1]);
  }
  return {
    proueX: xMax,
    poupeX: xMin,
    demiLargeur(x) {
      if (x < xMin || x > xMax) return 0;
      return tranches[Math.floor((x - xMin) / pas)];
    },
  };
}

/**
 * Charge le navire. Renvoie la racine (pivot à la flottaison, au milieu du
 * navire), à laquelle on applique roulis, tangage et pilonnement.
 */
export function chargerNavire({ url, parametres, surProgression }) {
  // Décodeur Draco fourni par three (Vite l'inclut au build) ; il n'est
  // téléchargé que si le fichier contient de la géométrie Draco.
  const draco = new DRACOLoader().setDecoderPath(DRACO_GLTF_CONFIG);
  const chargeur = new GLTFLoader().setDRACOLoader(draco).setMeshoptDecoder(MeshoptDecoder);

  return new Promise((resoudre, rejeter) => {
    chargeur.load(
      url,
      (gltf) => {
        draco.dispose();
        try {
          resoudre(preparer(gltf.scene, parametres));
        } catch (erreur) {
          rejeter(erreur);
        }
      },
      (evenement) => {
        surProgression(evenement.lengthComputable && evenement.total > 0 ? evenement.loaded / evenement.total : null);
      },
      (erreur) => {
        draco.dispose();
        rejeter(erreur);
      },
    );
  });
}

function preparer(modele, parametres) {
  const { navire, modele: optionsModele } = parametres;

  // Repère d'origine de chaque maille, avant toute transformation : il sert
  // aux bandes de couleur et aux mesures.
  modele.updateMatrixWorld(true);
  modele.traverse((o) => {
    if (o.isMesh) {
      o.userData.versModele = o.matrixWorld.clone();
      o.userData.materiauOrigine = o.material.name;
    }
  });

  if (optionsModele.masquerInterieurs) {
    modele.traverse((o) => {
      if (/_cabines$/i.test(o.name)) o.visible = false;
    });
  }

  // Centrage et mise à l'échelle automatiques (boîte englobante).
  modele.rotation.y = THREE.MathUtils.degToRad(optionsModele.rotationDeg);
  modele.updateMatrixWorld(true);
  const boite = new THREE.Box3().setFromObject(modele);
  const taille = boite.getSize(new THREE.Vector3());
  const centre = boite.getCenter(new THREE.Vector3());
  if (!Number.isFinite(taille.x) || taille.x <= 0) throw new Error('Le modèle est vide.');

  const echelle = (navire.longueurM / taille.x) * navire.echelle;
  modele.scale.setScalar(echelle);
  modele.position.set(-centre.x * echelle, -boite.min.y * echelle - navire.tirantDEauM, -centre.z * echelle);

  corrigerMateriaux(modele, parametres);
  modele.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });

  const racine = new THREE.Group();
  racine.name = 'Navire';
  racine.add(modele);
  racine.updateMatrixWorld(true);

  const s = parametres.effets.sortieFumeeM;
  const sortieFumee = new THREE.Vector3(s.x, s.y, s.z).applyMatrix4(modele.matrix);

  return {
    racine,
    modele,
    longueur: taille.x * echelle,
    hauteur: taille.y * echelle,
    flottaison: mesurerFlottaison(modele),
    sortieFumee,
  };
}
