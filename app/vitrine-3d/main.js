/**
 * Vitrine 3D du Mega Serena : le navire en mer, d'après la maquette 3D de
 * l'équipe (app/data/navire). Point d'entrée : rendu, boucle d'animation,
 * redimensionnement et libération des ressources.
 */
import * as THREE from 'three';
import urlModeleEquipe from '../data/navire/mega-serena-accueil.glb?url';
import { PARAMETRES as P } from './parametres.js';
import { creerEnvironnement } from './scene/environnement.js';
import { creerMer } from './scene/mer.js';
import { chargerNavire } from './scene/navire.js';
import { creerEffets } from './scene/effets.js';
import { creerCamera } from './scene/camera.js';
import { creerInterface } from './scene/interface.js';

const canvas = document.getElementById('scene');
const ui = creerInterface();

// Qualité : écran tactile ou petit écran = réglages allégés.
const mobile = matchMedia('(pointer: coarse)').matches || Math.min(innerWidth, innerHeight) < 600;
const qualite = mobile ? P.qualite.mobile : P.qualite.ordinateur;
// « Réduire les animations » : pas de roulis ni de transitions de caméra.
const mouvementReduit = matchMedia('(prefers-reduced-motion: reduce)').matches;

function creerRendu() {
  try {
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(devicePixelRatio, P.rendu.pixelRatioMax));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap; // adouci par shadow.radius
    return renderer;
  } catch (erreur) {
    console.error(erreur);
    return null;
  }
}

const renderer = creerRendu();
if (!renderer) {
  ui.erreur('Votre navigateur ne peut pas afficher la 3D (WebGL indisponible).', null);
} else {
  demarrer(renderer);
}

function demarrer(renderer) {
  const scene = new THREE.Scene();
  const environnement = creerEnvironnement({ renderer, scene, parametres: P, qualite });
  const mer = creerMer({ scene, parametres: P, qualite, environnement });
  const cam = creerCamera({ canvas, parametres: P, mouvementReduit });
  const { camera } = cam;

  let navire = null;
  let effets = null;

  // --- Interface ---
  ui.surVue((nom) => cam.allerA(nom));
  ui.surAmbiance((coucher) => environnement.allerVers(coucher ? 'coucher' : 'jour', mouvementReduit ? 0 : 2.5));
  cam.controles.addEventListener('start', () => ui.marquerVue(null));

  // --- Redimensionnement ---
  function redimensionner() {
    const largeur = canvas.clientWidth;
    const hauteur = canvas.clientHeight;
    if (!largeur || !hauteur) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio, P.rendu.pixelRatioMax));
    renderer.setSize(largeur, hauteur, false);
    cam.redimensionner(largeur / hauteur);
    effets?.redimensionner(renderer.domElement.height, camera.fov);
  }
  const observateur = new ResizeObserver(redimensionner);
  observateur.observe(canvas);
  redimensionner();
  cam.allerA('profil', true);

  // --- Chargement du navire ---
  async function charger() {
    ui.progression(0);
    try {
      navire = await chargerNavire({
        url: P.modele.url ?? urlModeleEquipe,
        parametres: P,
        surProgression: (fraction) => ui.progression(fraction),
      });
    } catch (erreur) {
      console.error(erreur);
      ui.erreur('Le modèle 3D du navire n’a pas pu être chargé.', charger);
      return;
    }
    scene.add(navire.racine);
    cam.definirNavire(navire);
    if (cam.vueActive) cam.allerA(cam.vueActive, true);
    effets = creerEffets({ scene, navire, parametres: P, qualite, environnement });
    redimensionner();
    ui.fini();
  }
  charger();

  // En développement seulement : accès depuis la console pour régler la scène.
  if (import.meta.env.DEV) {
    window.vitrine = { renderer, scene, camera, cam, environnement, mer, parametres: P, get navire() { return navire; } };
  }

  // --- Animation ---
  const m = P.mouvement;
  const deg = THREE.MathUtils.degToRad;
  const onde = (t, periode, phase = 0) => Math.sin((2 * Math.PI * t) / periode + phase);

  /** Léger roulis, tangage et pilonnement autour de la flottaison. */
  function balancer(t) {
    if (mouvementReduit) return;
    const r = navire.racine;
    r.rotation.x = deg(m.roulisDeg) * (onde(t, m.periodeRoulis) + 0.25 * onde(t, m.periodeRoulis * 0.47, 1.3)) / 1.25;
    r.rotation.z = deg(m.tangageDeg) * onde(t, m.periodeTangage, 0.7);
    r.position.y = m.pilonnementM * onde(t, m.periodePilonnement, 2.1);
  }

  let precedent = performance.now();
  let temps = 0;
  function image(maintenant) {
    const dt = Math.min((maintenant - precedent) / 1000, 0.1);
    precedent = maintenant;
    temps += dt;

    environnement.maj(dt);
    mer.maj(dt);
    if (navire) {
      balancer(temps);
      effets.maj(dt);
    }
    cam.maj(dt);
    renderer.render(scene, camera);
  }
  renderer.setAnimationLoop(image);

  // Onglet masqué : la boucle s'arrête (batterie), puis reprend sans à-coup.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      renderer.setAnimationLoop(null);
    } else {
      precedent = performance.now();
      renderer.setAnimationLoop(image);
    }
  });

  // --- Libération des ressources ---
  let libere = false;
  function liberer() {
    if (libere) return;
    libere = true;
    renderer.setAnimationLoop(null);
    observateur.disconnect();
    effets?.liberer();
    mer.liberer();
    environnement.liberer();
    cam.liberer();
    scene.traverse((objet) => {
      if (!objet.isMesh) return;
      objet.geometry?.dispose();
      for (const materiau of [objet.material].flat()) {
        for (const valeur of Object.values(materiau)) if (valeur?.isTexture) valeur.dispose();
        materiau.dispose();
      }
    });
    renderer.dispose();
  }
  addEventListener('pagehide', liberer);
  // Retour arrière depuis le cache du navigateur : la scène a été libérée, on recharge.
  addEventListener('pageshow', (e) => e.persisted && libere && location.reload());
  import.meta.hot?.dispose(liberer);
}
