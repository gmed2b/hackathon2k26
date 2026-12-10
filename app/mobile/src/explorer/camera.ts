/**
 * Caméra « carte » de l'explorateur : fonctions pures, sans three.js, testées par
 * `node --test src/explorer/camera.test.mjs` (voir camera.test.mjs).
 *
 * La caméra regarde un point cible posé au sol, depuis une distance, un azimut et une inclinaison :
 *   - repère three.js : X le long du navire (vers l'avant), Y en haut, Z vers tribord ;
 *   - azimut : rotation autour de l'axe vertical (0 : la caméra est du côté +Z) ;
 *   - inclinaison : angle depuis la verticale (0 : vue de dessus, π/2 : à l'horizon).
 *
 * Gestes de carte (pas d'orbite centrée) : glisser déplace la cible dans le plan du sol, pincer
 * zoome vers le point entre les doigts, tourner fait pivoter autour de ce point, et la cible reste
 * bornée à l'emprise du navire.
 */

export type Vec3 = [number, number, number];

export type EtatCamera = {
  cible: Vec3;
  distance: number;
  azimut: number;
  inclinaison: number;
};

/** Emprise au sol (repère three.js), dans laquelle la cible doit rester. */
export type Emprise = { minX: number; maxX: number; minZ: number; maxZ: number };

export type Boite = { min: Vec3; max: Vec3 };

export type Limites = {
  distanceMin: number;
  distanceMax: number;
  inclinaisonMin: number;
  inclinaisonMax: number;
};

export type Ecran = { largeur: number; hauteur: number; fov: number };

export const INCLINAISON_MIN = 0;
export const INCLINAISON_MAX = 1.3;

const ajouter = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const soustraire = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const echelle = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
const scalaire = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const vectoriel = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const normer = (a: Vec3): Vec3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
export const borner = (v: number, min: number, max: number) => (v < min ? min : v > max ? max : v);

/** Direction de la cible vers la caméra (vecteur unitaire). */
export function directionCamera(azimut: number, inclinaison: number): Vec3 {
  return [Math.sin(inclinaison) * Math.sin(azimut), Math.cos(inclinaison), Math.sin(inclinaison) * Math.cos(azimut)];
}

/** Position de la caméra dans la scène. */
export function positionCamera(e: EtatCamera): Vec3 {
  return ajouter(e.cible, echelle(directionCamera(e.azimut, e.inclinaison), e.distance));
}

/** Repère de l'écran : vecteurs droite et haut de la caméra, et direction de visée. */
export function repereCamera(azimut: number, inclinaison: number) {
  const dir = directionCamera(azimut, inclinaison);
  const avant = echelle(dir, -1);
  // En vue de dessus (inclinaison 0), le vecteur « haut » de l'écran est l'avant horizontal.
  const droite: Vec3 = [Math.cos(azimut), 0, -Math.sin(azimut)];
  const haut = normer(vectoriel(droite, avant));
  return { avant, droite, haut };
}

/** Mètres couverts par un pixel de l'écran, à la distance de la cible. */
export function metresParPixel(distance: number, ecran: Ecran): number {
  return (2 * distance * Math.tan((ecran.fov * Math.PI) / 360)) / Math.max(1, ecran.hauteur);
}

/**
 * Rayon issu de la caméra passant par un point de l'écran (pixels, origine en haut à gauche).
 * Renvoie l'origine et la direction (unitaire).
 */
export function rayonEcran(e: EtatCamera, ecran: Ecran, px: number, py: number): { origine: Vec3; direction: Vec3 } {
  const { avant, droite, haut } = repereCamera(e.azimut, e.inclinaison);
  const t = Math.tan((ecran.fov * Math.PI) / 360);
  const aspect = ecran.largeur / Math.max(1, ecran.hauteur);
  const nx = (px / ecran.largeur) * 2 - 1;
  const ny = 1 - (py / ecran.hauteur) * 2;
  const direction = normer(ajouter(avant, ajouter(echelle(droite, nx * t * aspect), echelle(haut, ny * t))));
  return { origine: positionCamera(e), direction };
}

/** Point du sol (plan horizontal y = hauteur) sous un point de l'écran, ou null s'il regarde le ciel. */
export function pointSolSousEcran(e: EtatCamera, ecran: Ecran, px: number, py: number, hauteur = e.cible[1]): Vec3 | null {
  const { origine, direction } = rayonEcran(e, ecran, px, py);
  if (direction[1] > -1e-4) return null;
  const k = (hauteur - origine[1]) / direction[1];
  if (k <= 0) return null;
  return ajouter(origine, echelle(direction, k));
}

/** Projette un point 3D à l'écran (pixels). `devant` est faux si le point est derrière la caméra. */
export function projeter(e: EtatCamera, ecran: Ecran, p: Vec3): { x: number; y: number; devant: boolean; profondeur: number } {
  const { avant, droite, haut } = repereCamera(e.azimut, e.inclinaison);
  const v = soustraire(p, positionCamera(e));
  const z = scalaire(v, avant);
  const t = Math.tan((ecran.fov * Math.PI) / 360);
  const aspect = ecran.largeur / Math.max(1, ecran.hauteur);
  if (z <= 1e-3) return { x: 0, y: 0, devant: false, profondeur: z };
  const nx = scalaire(v, droite) / (z * t * aspect);
  const ny = scalaire(v, haut) / (z * t);
  return { x: ((nx + 1) / 2) * ecran.largeur, y: ((1 - ny) / 2) * ecran.hauteur, devant: true, profondeur: z };
}

/** Garde la cible dans l'emprise (avec une marge en mètres) et la distance, l'inclinaison dans leurs limites. */
export function bornerEtat(e: EtatCamera, emprise: Emprise, limites: Limites, marge = 0): EtatCamera {
  return {
    cible: [borner(e.cible[0], emprise.minX - marge, emprise.maxX + marge), e.cible[1], borner(e.cible[2], emprise.minZ - marge, emprise.maxZ + marge)],
    distance: borner(e.distance, limites.distanceMin, limites.distanceMax),
    azimut: e.azimut,
    inclinaison: borner(e.inclinaison, limites.inclinaisonMin, limites.inclinaisonMax),
  };
}

/**
 * Glisser d'un doigt : le sol suit le doigt. dx, dy en pixels (vers la droite, vers le bas).
 * Le déplacement vertical est corrigé du raccourci de la perspective (sol vu en biais).
 */
export function deplacer(e: EtatCamera, ecran: Ecran, dx: number, dy: number): EtatCamera {
  const mpp = metresParPixel(e.distance, ecran);
  const droiteSol: Vec3 = [Math.cos(e.azimut), 0, -Math.sin(e.azimut)];
  const avantSol: Vec3 = [-Math.sin(e.azimut), 0, -Math.cos(e.azimut)];
  const raccourci = 1 / Math.max(0.35, Math.cos(e.inclinaison));
  const delta = ajouter(echelle(droiteSol, -dx * mpp), echelle(avantSol, dy * mpp * raccourci));
  return { ...e, cible: ajouter(e.cible, delta) };
}

/**
 * Zoom vers un point du sol : le point `pivot` reste sous les doigts (homothétie de centre `pivot`).
 * facteur > 1 rapproche. La distance est bornée ; le pivot reste fixe même à la borne.
 */
export function zoomerVers(e: EtatCamera, facteur: number, pivot: Vec3 | null, limites: Pick<Limites, 'distanceMin' | 'distanceMax'>): EtatCamera {
  const distance = borner(e.distance / Math.max(1e-6, facteur), limites.distanceMin, limites.distanceMax);
  const k = distance / e.distance;
  if (!pivot) return { ...e, distance };
  const p: Vec3 = [pivot[0], e.cible[1], pivot[2]];
  return { ...e, distance, cible: ajouter(p, echelle(soustraire(e.cible, p), k)) };
}

/** Rotation de la vue autour d'un point du sol (angle en radians, sens trigonométrique vu du dessus). */
export function tournerAutour(e: EtatCamera, angle: number, pivot: Vec3 | null): EtatCamera {
  const azimut = e.azimut + angle;
  if (!pivot) return { ...e, azimut };
  const dx = e.cible[0] - pivot[0];
  const dz = e.cible[2] - pivot[2];
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  // Rotation autour de l'axe vertical, dans le même sens que l'azimut
  return { ...e, azimut, cible: [pivot[0] + dx * c + dz * s, e.cible[1], pivot[2] - dx * s + dz * c] };
}

/** Inclinaison en glissant à deux doigts : vers le haut, la vue se couche (plus d'inclinaison). */
export function incliner(e: EtatCamera, dyPixels: number, limites: Pick<Limites, 'inclinaisonMin' | 'inclinaisonMax'>): EtatCamera {
  return { ...e, inclinaison: borner(e.inclinaison - dyPixels * 0.005, limites.inclinaisonMin, limites.inclinaisonMax) };
}

/**
 * Cadre une boîte : renvoie l'état de caméra qui la fait tenir à l'écran pour un azimut et une
 * inclinaison donnés (même calcul que l'accueil 3D web). `utile` : part de l'écran disponible
 * (0 à 1) en largeur et en hauteur, `decalage` : décalage de la cible vers le bas de l'écran (pixels).
 */
export function cadrer(
  boite: Boite,
  azimut: number,
  inclinaison: number,
  ecran: Ecran,
  options: { marge?: number; utileL?: number; utileH?: number; decalageBas?: number } = {},
): EtatCamera {
  const { marge = 1.05, utileL = 1, utileH = 1, decalageBas = 0 } = options;
  const centre: Vec3 = [(boite.min[0] + boite.max[0]) / 2, (boite.min[1] + boite.max[1]) / 2, (boite.min[2] + boite.max[2]) / 2];
  const dir = directionCamera(azimut, inclinaison);
  const { droite, haut } = repereCamera(azimut, inclinaison);
  const t = Math.tan((ecran.fov * Math.PI) / 360);
  const tanV = t * Math.max(0.2, utileH);
  const tanH = t * (ecran.largeur / Math.max(1, ecran.hauteur)) * Math.max(0.2, utileL);
  let d = 0;
  for (let i = 0; i < 8; i++) {
    const v: Vec3 = soustraire([i & 1 ? boite.max[0] : boite.min[0], i & 2 ? boite.max[1] : boite.min[1], i & 4 ? boite.max[2] : boite.min[2]], centre);
    const z = scalaire(v, dir);
    d = Math.max(d, z + Math.abs(scalaire(v, droite)) / tanH, z + Math.abs(scalaire(v, haut)) / tanV);
  }
  d *= marge;
  // Décalage : la cible remonte d'autant de pixels que l'interface en cache en bas
  const mpp = metresParPixel(d, ecran);
  const cible = ajouter(centre, echelle(haut, -(decalageBas / 2) * mpp));
  return { cible, distance: d, azimut, inclinaison };
}

/** Courbe d'animation (accélère puis ralentit). */
export const adoucir = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/** Interpolation entre deux états, l'azimut par le plus court chemin. */
export function interpoler(a: EtatCamera, b: EtatCamera, t: number): EtatCamera {
  const k = adoucir(t);
  let dAz = (b.azimut - a.azimut) % (2 * Math.PI);
  if (dAz > Math.PI) dAz -= 2 * Math.PI;
  if (dAz < -Math.PI) dAz += 2 * Math.PI;
  return {
    cible: ajouter(a.cible, echelle(soustraire(b.cible, a.cible), k)),
    distance: a.distance + (b.distance - a.distance) * k,
    azimut: a.azimut + dAz * k,
    inclinaison: a.inclinaison + (b.inclinaison - a.inclinaison) * k,
  };
}
