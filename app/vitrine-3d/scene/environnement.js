/**
 * Ciel, soleil, lumières et carte d'environnement, avec les ambiances
 * « jour » et « coucher de soleil » et la transition entre les deux.
 */
import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';

const NOMBRES = [
  'elevation', 'azimut', 'turbidite', 'rayleigh', 'mieCoefficient', 'mieDirectionnel',
  'nuages', 'soleilIntensite', 'cielIntensite', 'exposition',
];
const COULEURS = [
  'soleilCouleur', 'cielCouleur', 'solCouleur', 'merCouleur', 'merReflet',
  'ecumeCouleur', 'fumeeCouleur',
];

/** Copie une ambiance des paramètres en remplaçant les couleurs par des THREE.Color. */
function lireAmbiance(source) {
  const a = {};
  for (const cle of NOMBRES) a[cle] = source[cle];
  for (const cle of COULEURS) a[cle] = new THREE.Color(source[cle]);
  return a;
}

const lisser = (t) => t * t * (3 - 2 * t);

export function creerEnvironnement({ renderer, scene, parametres, qualite }) {
  const ambiances = Object.fromEntries(
    Object.entries(parametres.ambiances).map(([nom, valeurs]) => [nom, lireAmbiance(valeurs)]),
  );

  // Ciel physique de Preetham : dégradé bleu clair vers l'horizon pâle.
  const ciel = new Sky();
  ciel.scale.setScalar(10000);
  scene.add(ciel);
  const u = ciel.material.uniforms;

  // Soleil : lumière directionnelle avec ombres adoucies (PCF + rayon).
  const soleil = new THREE.DirectionalLight(0xffffff, 3);
  soleil.castShadow = true;
  soleil.shadow.mapSize.setScalar(qualite.ombres);
  Object.assign(soleil.shadow.camera, { left: -125, right: 125, top: 125, bottom: -125, near: 1, far: 1400 });
  soleil.shadow.bias = -0.0004;
  soleil.shadow.normalBias = 0.04;
  soleil.shadow.radius = 3;
  scene.add(soleil, soleil.target);

  // Lumière d'ambiance : le ciel au-dessus, la mer en dessous.
  const hemi = new THREE.HemisphereLight(0xffffff, 0x224455, 0.9);
  scene.add(hemi);

  // Carte d'environnement générée à partir du ciel (équivalent d'un HDRI,
  // sans fichier à télécharger) : elle suit l'ambiance.
  const pmrem = new THREE.PMREMGenerator(renderer);
  const sceneCiel = new THREE.Scene();
  let cibleEnvironnement = null;

  const directionSoleil = new THREE.Vector3();
  const courante = lireAmbiance(parametres.ambiances.jour);
  let nomCourant = 'jour';
  let transition = null;

  function appliquer(a) {
    directionSoleil.setFromSphericalCoords(
      1,
      THREE.MathUtils.degToRad(90 - a.elevation),
      THREE.MathUtils.degToRad(a.azimut),
    );
    u.sunPosition.value.copy(directionSoleil);
    u.turbidity.value = a.turbidite;
    u.rayleigh.value = a.rayleigh;
    u.mieCoefficient.value = a.mieCoefficient;
    u.mieDirectionalG.value = a.mieDirectionnel;
    u.cloudCoverage.value = a.nuages;

    soleil.position.copy(directionSoleil).multiplyScalar(600);
    soleil.color.copy(a.soleilCouleur);
    soleil.intensity = a.soleilIntensite;
    hemi.color.copy(a.cielCouleur);
    hemi.groundColor.copy(a.solCouleur);
    hemi.intensity = a.cielIntensite;
    renderer.toneMappingExposure = a.exposition;
  }

  function regenererEnvironnement() {
    // Le disque solaire est masqué le temps de la capture : il créerait des
    // points brillants dans les reflets.
    u.showSunDisc.value = 0;
    sceneCiel.add(ciel);
    const nouvelle = pmrem.fromScene(sceneCiel, 0, 0.1, 100, { size: 256 });
    scene.add(ciel);
    u.showSunDisc.value = 1;
    cibleEnvironnement?.dispose();
    cibleEnvironnement = nouvelle;
    scene.environment = nouvelle.texture;
    scene.environmentIntensity = parametres.rendu.intensiteEnvironnement;
  }

  appliquer(courante);
  regenererEnvironnement();

  /** Lance la transition vers une ambiance (instantanée si duree = 0). */
  function allerVers(nom, duree = 2.5) {
    if (!ambiances[nom]) return;
    nomCourant = nom;
    const depart = {};
    for (const cle of NOMBRES) depart[cle] = courante[cle];
    for (const cle of COULEURS) depart[cle] = courante[cle].clone();
    transition = { depart, arrivee: ambiances[nom], t: 0, duree: Math.max(duree, 0.0001), image: 0 };
  }

  function maj(dt) {
    u.time.value += dt; // les nuages dérivent lentement
    if (!transition) return;

    transition.t = Math.min(1, transition.t + dt / transition.duree);
    const k = lisser(transition.t);
    const { depart, arrivee } = transition;
    for (const cle of NOMBRES) courante[cle] = THREE.MathUtils.lerp(depart[cle], arrivee[cle], k);
    for (const cle of COULEURS) courante[cle].lerpColors(depart[cle], arrivee[cle], k);
    appliquer(courante);

    // La carte d'environnement est recalculée toutes les 8 images pendant la
    // transition, puis une dernière fois à l'arrivée.
    transition.image += 1;
    if (transition.t >= 1) {
      transition = null;
      regenererEnvironnement();
    } else if (transition.image % 8 === 0) {
      regenererEnvironnement();
    }
  }

  return {
    ambiance: courante,
    directionSoleil,
    soleil,
    get nom() { return nomCourant; },
    allerVers,
    maj,
    liberer() {
      cibleEnvironnement?.dispose();
      pmrem.dispose();
    },
  };
}
