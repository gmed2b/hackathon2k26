/**
 * Caméra et contrôles : OrbitControls amortis, bornés (jamais sous la mer),
 * vues prédéfinies avec transitions qui tournent autour du navire.
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

/**
 * Vues prédéfinies. direction : d'où l'on regarde, depuis le point visé
 * (X vers la proue, Y vers le haut, Z vers tribord) ; cadrage : part de la
 * longueur du navire qui doit tenir dans la largeur de l'image.
 */
const VUES = {
  // De profil, côté bâbord, presque au ras de l'eau, proue à gauche : comme la photo.
  profil: { direction: [0, 0.05, -1], cible: [0, 12, 0], cadrage: 1.12 },
  proue: { direction: [0.86, 0.2, -0.47], cible: [12, 13, 0], cadrage: 1.25 },
  poupe: { direction: [-0.82, 0.26, 0.5], cible: [-8, 13, 0], cadrage: 1.25 },
  dessus: { direction: [0, 1, -0.16], cible: [0, 8, 0], cadrage: 1.35 },
};

const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

export function creerCamera({ canvas, parametres, mouvementReduit }) {
  const p = parametres.camera;
  const camera = new THREE.PerspectiveCamera(p.fov, 1, 2, 30000);
  const controles = new OrbitControls(camera, canvas);
  controles.enableDamping = true;
  controles.dampingFactor = 0.07;
  controles.minDistance = p.distanceMin;
  controles.maxDistance = p.distanceMax;
  controles.minPolarAngle = 0.04;
  controles.maxPolarAngle = Math.PI / 2 - 0.015; // jamais sous l'horizon du point visé
  controles.zoomSpeed = 0.8;
  controles.rotateSpeed = 0.6;

  let longueur = parametres.navire.longueurM;
  let hauteur = 42;
  let transition = null;
  let vueActive = 'profil';
  let vueModifiee = false;

  // Le point visé reste sur le navire, toujours au-dessus de l'eau.
  controles.addEventListener('change', () => {
    const c = controles.target;
    c.x = THREE.MathUtils.clamp(c.x, -longueur * 0.6, longueur * 0.6);
    c.y = THREE.MathUtils.clamp(c.y, 2, 45);
    c.z = THREE.MathUtils.clamp(c.z, -45, 45);
    if (camera.position.y < 2) camera.position.y = 2;
  });
  // Toute action de l'utilisateur interrompt la transition en cours.
  controles.addEventListener('start', () => {
    transition = null;
    vueModifiee = true;
  });

  function pose(nom) {
    const vue = VUES[nom];
    const vertical = THREE.MathUtils.degToRad(camera.fov);
    const horizontal = 2 * Math.atan(Math.tan(vertical / 2) * camera.aspect);
    const distance = THREE.MathUtils.clamp(
      Math.max(
        (longueur * vue.cadrage) / 2 / Math.tan(horizontal / 2),
        (hauteur * 1.35) / 2 / Math.tan(vertical / 2),
      ),
      p.distanceMin,
      p.distanceMax,
    );
    const cible = new THREE.Vector3(...vue.cible);
    const position = new THREE.Vector3(...vue.direction).normalize().multiplyScalar(distance).add(cible);
    return { position, cible };
  }

  /** Va à une vue prédéfinie, en tournant autour du navire. */
  function allerA(nom, instantane = false) {
    if (!VUES[nom]) return;
    vueActive = nom;
    vueModifiee = false;
    const arrivee = pose(nom);
    if (instantane || mouvementReduit) {
      transition = null;
      controles.target.copy(arrivee.cible);
      camera.position.copy(arrivee.position);
      controles.update();
      return;
    }
    const depart = new THREE.Spherical().setFromVector3(camera.position.clone().sub(controles.target));
    const fin = new THREE.Spherical().setFromVector3(arrivee.position.clone().sub(arrivee.cible));
    // Plus court chemin autour du navire.
    let dTheta = fin.theta - depart.theta;
    dTheta = Math.atan2(Math.sin(dTheta), Math.cos(dTheta));
    transition = {
      t: 0,
      depart,
      fin,
      dTheta,
      cibleDepart: controles.target.clone(),
      cibleFin: arrivee.cible,
    };
  }

  const spherique = new THREE.Spherical();
  function maj(dt) {
    if (transition) {
      transition.t = Math.min(1, transition.t + dt / p.dureeTransition);
      const k = easeInOutCubic(transition.t);
      const { depart, fin } = transition;
      spherique.set(
        depart.radius * (fin.radius / depart.radius) ** k,
        THREE.MathUtils.lerp(depart.phi, fin.phi, k),
        depart.theta + transition.dTheta * k,
      );
      controles.target.lerpVectors(transition.cibleDepart, transition.cibleFin, k);
      camera.position.setFromSpherical(spherique).add(controles.target);
      camera.lookAt(controles.target);
      if (transition.t >= 1) transition = null;
    }
    controles.update(dt);
  }

  return {
    camera,
    controles,
    allerA,
    maj,
    get vueActive() { return vueModifiee ? null : vueActive; },
    definirNavire(dimensions) {
      longueur = dimensions.longueur;
      hauteur = dimensions.hauteur;
    },
    /** Après un redimensionnement, la vue choisie est recadrée si l'utilisateur ne l'a pas modifiée. */
    redimensionner(aspect) {
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
      if (!vueModifiee && !transition) allerA(vueActive, true);
    },
    liberer() {
      controles.dispose();
    },
  };
}
