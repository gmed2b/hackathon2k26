import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { appliquerPose, entreeSortie, interpolerPose, plusCourt, poseDepuis, ressort, type PoseCamera } from '../../src/three/maquette/ressort';
import { choregraphie, deplacer, inverser, lacetFinal, planVersMonde, poseSurPlan, type Matrice2D, type PoseTranche, type ReperePlan } from '../../src/three/maquette/tiroir';
import { planFrame } from '../../src/features/viewer/planGeometry';
import { MSE } from './navires';

/** Projette un point three.js en pixels du conteneur (repère écran, y vers le bas). */
function pixels(camera: THREE.PerspectiveCamera, p: THREE.Vector3, largeur: number, hauteur: number): [number, number] {
  const v = p.clone().project(camera);
  return [(v.x + 1) / 2 * largeur, (1 - v.y) / 2 * hauteur];
}

describe('ressort de la caméra', () => {
  it('rejoint la cible sans la dépasser, quel que soit le pas de temps', () => {
    for (const dt of [1 / 120, 1 / 60, 1 / 30, 0.05]) {
      let x = 0, v = 0, max = 0;
      for (let t = 0; t < 3; t += dt) {
        [x, v] = ressort(x, v, 10, 0.4, dt);
        max = Math.max(max, x);
      }
      expect(x).toBeCloseTo(10, 2);
      expect(max).toBeLessThanOrEqual(10 + 1e-6);
    }
  });

  it('garde sa vitesse quand la cible change en route (interruption sans à-coup)', () => {
    let x = 0, v = 0;
    for (let i = 0; i < 10; i++) [x, v] = ressort(x, v, 10, 0.4, 1 / 60);
    const avant = v;
    [x, v] = ressort(x, v, -5, 0.4, 1 / 60);
    // Une image plus tard, la vitesse a changé de façon continue (pas de saut vers l'autre sens).
    expect(Math.sign(v)).toBe(Math.sign(avant));
    expect(Math.abs(v - avant)).toBeLessThan(Math.abs(avant));
  });

  it('tourne par le plus court chemin', () => {
    expect(plusCourt(0.1, 2 * Math.PI - 0.1)).toBeCloseTo(-0.1, 10);
    expect(plusCourt(3, -3)).toBeCloseTo(2 * Math.PI - 3, 10);
    expect(plusCourt(1, 1)).toBe(1);
  });

  it('place la caméra comme OrbitControls (regard vers la cible, verticale vers le haut) et relit la même pose', () => {
    const camera = new THREE.PerspectiveCamera(30, 1.6, 1, 5000);
    const pose: PoseCamera = { cible: new THREE.Vector3(80, 12, -14), rayon: 240, polaire: 1.2, azimut: 0.4 };
    appliquerPose(camera, pose);
    const regard = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    expect(regard.dot(pose.cible.clone().sub(camera.position).normalize())).toBeCloseTo(1, 6);
    const reference = camera.clone();
    reference.lookAt(pose.cible);
    expect(camera.quaternion.angleTo(reference.quaternion)).toBeLessThan(1e-6);
    const relue = poseDepuis(camera, pose.cible);
    expect(relue.rayon).toBeCloseTo(240, 6);
    expect(relue.polaire).toBeCloseTo(1.2, 6);
    expect(relue.azimut).toBeCloseTo(0.4, 6);
  });

  it('interpole la distance en échelle logarithmique (zoom régulier)', () => {
    const a: PoseCamera = { cible: new THREE.Vector3(), rayon: 100, polaire: 1, azimut: 3 };
    const b: PoseCamera = { cible: new THREE.Vector3(10, 0, 0), rayon: 400, polaire: 0, azimut: -3 };
    const m = interpolerPose(a, b, 0.5, { ...a, cible: new THREE.Vector3() });
    expect(m.rayon).toBeCloseTo(200, 6);
    expect(m.cible.x).toBeCloseTo(5, 6);
    // 3 → −3 passe par π (le plus court), pas par 0.
    expect(Math.abs(m.azimut)).toBeGreaterThan(3);
  });
});

describe('tiroir : la tranche du pont posée exactement comme le plan 2D', () => {
  const repere: ReperePlan = { maxX: 175, maxY: 14.5, S: 10 };

  it('suit la conversion du plan (compile.ts) : ((maxY − y)·S, (maxX − x)·S)', () => {
    const [x, y] = [120, -3]; // mètres du modèle (x vers l'avant, y vers bâbord)
    const plan = [(repere.maxY - y) * repere.S, (repere.maxX - x) * repere.S];
    const monde = planVersMonde(repere, plan[0], plan[1], 20);
    expect(monde.x).toBeCloseTo(x, 10);
    expect(monde.z).toBeCloseTo(-y, 10); // three.js : Z = −y
    expect(monde.y).toBe(20);
  });

  it('inverse une transformation affine', () => {
    const m: Matrice2D = { a: 0, b: 0.8, c: -0.8, d: 0, e: 900, f: 40 };
    const [x, y] = inverser(m, 0.8 * 0 + -0.8 * 300 + 900, 0.8 * 120 + 0 * 300 + 40);
    expect(x).toBeCloseTo(120, 10);
    expect(y).toBeCloseTo(300, 10);
  });

  // Plan horizontal (proue à droite, bâbord en haut : rotate(90)) et plan vertical (téléphone), zoomés et décalés,
  // vus depuis une caméra en trois quarts, avec ou sans fiche à gauche (décalage de vue).
  const cas: { nom: string; m: Matrice2D; azimut: number; decalageX: number }[] = [
    { nom: 'horizontal', m: { a: 0, b: 0.42, c: -0.42, d: 0, e: 1450, f: 60 }, azimut: 0.4, decalageX: 0 },
    { nom: 'vertical', m: { a: 0.9, b: 0, c: 0, d: 0.9, e: -80, f: -300 }, azimut: 0.42, decalageX: 0 },
    { nom: 'horizontal avec fiche', m: { a: 0, b: 1.3, c: -1.3, d: 0, e: 1900, f: -120 }, azimut: -2.5, decalageX: -186 },
  ];
  for (const { nom, m, azimut, decalageX } of cas) {
    it(`montre chaque point du plan au même pixel qu'en 2D (${nom})`, () => {
      const [largeur, hauteur, fov] = [1440, 760, 30];
      const tranche: PoseTranche = { pivot: new THREE.Vector3(90, 0, -2), lacet: lacetFinal(m, azimut), decalage: new THREE.Vector3(0, 22, 31) };
      const hauteurPlan = 26.4;
      const pose = poseSurPlan(m, repere, { largeur, hauteur, fov, decalageX, decalageY: 26 }, hauteurPlan, tranche, azimut);
      expect(pose.polaire).toBe(0);
      const camera = new THREE.PerspectiveCamera(fov, largeur / hauteur, 1, 10000);
      camera.setViewOffset(largeur, hauteur, decalageX, 26, largeur, hauteur);
      camera.updateProjectionMatrix();
      appliquerPose(camera, pose);
      for (const [px, py] of [[0, 0], [290, 0], [0, 1750], [145, 900], [12, 1600]]) {
        const attendu = [m.a * px + m.c * py + m.e, m.b * px + m.d * py + m.f];
        const vu = pixels(camera, deplacer(tranche, planVersMonde(repere, px, py, hauteurPlan)), largeur, hauteur);
        expect(vu[0]).toBeCloseTo(attendu[0], 2);
        expect(vu[1]).toBeCloseTo(attendu[1], 2);
      }
    });
  }

  it('chorégraphie : part du navire, finit posée, et se rejoue à l’envers', () => {
    const debut = choregraphie(0);
    const fin = choregraphie(1);
    for (const k of Object.keys(debut) as (keyof typeof debut)[]) {
      expect(debut[k]).toBe(0);
      expect(fin[k]).toBe(1);
    }
    let avant = choregraphie(0);
    for (let u = 0.01; u <= 1; u += 0.01) {
      const c = choregraphie(u);
      for (const k of Object.keys(c) as (keyof typeof c)[]) expect(c[k]).toBeGreaterThanOrEqual(avant[k] - 1e-12);
      avant = c;
    }
    // Le tiroir est sorti du navire avant de monter franchement.
    expect(choregraphie(0.3).glisse).toBeGreaterThan(0.8);
    expect(choregraphie(0.3).levee).toBeLessThan(0.1);
    expect(entreeSortie(0.5)).toBeCloseTo(0.5, 10);
  });

  it('retrouve le repère du modèle compilé à partir des cabines', () => {
    const cabins = Object.values(MSE.plan.decks).flatMap(d => d.cabins);
    const frame = planFrame(cabins, MSE.unitsPerMeter);
    expect(frame).not.toBeNull();
    for (const c of cabins.slice(0, 40)) {
      expect(frame!.maxX - c.center[1] / frame!.S).toBeCloseTo(c.meters[0], 0);
      expect(frame!.maxY - c.center[0] / frame!.S).toBeCloseTo(c.meters[1], 0);
    }
  });
});
