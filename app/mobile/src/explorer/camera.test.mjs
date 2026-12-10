// Tests des calculs de caméra de l'explorateur (fonctions pures).
// Lancer depuis app/mobile :  node --test src/explorer/camera.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  bornerEtat,
  cadrer,
  deplacer,
  interpoler,
  pointSolSousEcran,
  projeter,
  tournerAutour,
  zoomerVers,
} from './camera.ts';

const ecran = { largeur: 400, hauteur: 800, fov: 30 };
const limites = { distanceMin: 20, distanceMax: 600, inclinaisonMin: 0, inclinaisonMax: 1.3 };
const emprise = { minX: 0, maxX: 170, minZ: -15, maxZ: 15 };
const base = { cible: [80, 20, 0], distance: 200, azimut: 0.3, inclinaison: 0.9 };
const proche = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} ≉ ${b}`);

test('la projection du point sous un pixel revient sur ce pixel', () => {
  for (const [px, py] of [[200, 400], [30, 700], [380, 120]]) {
    const p = pointSolSousEcran(base, ecran, px, py);
    assert.ok(p);
    const s = projeter(base, ecran, p);
    proche(s.x, px, 1e-6);
    proche(s.y, py, 1e-6);
  }
});

test('la cible est au centre de l’écran', () => {
  const s = projeter(base, ecran, base.cible);
  proche(s.x, 200);
  proche(s.y, 400);
});

test('zoom vers un point : le point sous les doigts ne bouge pas', () => {
  const doigts = [90, 650];
  const p = pointSolSousEcran(base, ecran, ...doigts);
  const z = zoomerVers(base, 2, p, limites);
  proche(z.distance, 100);
  const s = projeter(z, ecran, p);
  proche(s.x, doigts[0], 1e-6);
  proche(s.y, doigts[1], 1e-6);
});

test('zoom borné : la distance reste dans les limites', () => {
  assert.equal(zoomerVers(base, 100, null, limites).distance, 20);
  assert.equal(zoomerVers(base, 0.01, null, limites).distance, 600);
});

test('glisser : le sol suit le doigt (vue de dessus)', () => {
  const dessus = { ...base, inclinaison: 0, azimut: 0 };
  const p = pointSolSousEcran(dessus, ecran, 200, 400);
  const d = deplacer(dessus, ecran, 50, 30);
  const s = projeter(d, ecran, p);
  proche(s.x, 250, 1e-6);
  proche(s.y, 430, 1e-6);
});

test('glisser en vue inclinée : le point suit le doigt à peu près', () => {
  const p = pointSolSousEcran(base, ecran, 200, 400);
  const d = deplacer(base, ecran, 40, 0);
  const s = projeter(d, ecran, p);
  proche(s.x, 240, 0.5);
  proche(s.y, 400, 0.5);
});

test('bornes : la cible ne sort pas de l’emprise du navire', () => {
  const loin = { ...base, cible: [500, 20, -80], distance: 5000, inclinaison: 2 };
  const b = bornerEtat(loin, emprise, limites, 5);
  assert.deepEqual(b.cible, [175, 20, -20]);
  assert.equal(b.distance, 600);
  assert.equal(b.inclinaison, 1.3);
});

test('rotation autour du point sous les doigts : ce point reste fixe', () => {
  const doigts = [120, 520];
  const p = pointSolSousEcran(base, ecran, ...doigts);
  const r = tournerAutour(base, 0.4, p);
  const s = projeter(r, ecran, p);
  proche(s.x, doigts[0], 1e-6);
  proche(s.y, doigts[1], 1e-6);
});

test('cadrage : les huit coins de la boîte sont à l’écran', () => {
  const boite = { min: [-5, 8, -14], max: [170, 60, 14] };
  const e = cadrer(boite, 0.3, 1.0, ecran);
  for (let i = 0; i < 8; i++) {
    const c = [i & 1 ? boite.max[0] : boite.min[0], i & 2 ? boite.max[1] : boite.min[1], i & 4 ? boite.max[2] : boite.min[2]];
    const s = projeter(e, ecran, c);
    assert.ok(s.devant && s.x >= -0.5 && s.x <= 400.5 && s.y >= -0.5 && s.y <= 800.5, `coin ${i} hors écran : ${s.x}, ${s.y}`);
  }
});

test('interpolation : l’azimut prend le plus court chemin', () => {
  const a = { ...base, azimut: 3.0 };
  const b = { ...base, azimut: -3.0 };
  const m = interpoler(a, b, 0.5);
  assert.ok(Math.abs(Math.abs(m.azimut) - Math.PI) < 0.01, String(m.azimut));
});
