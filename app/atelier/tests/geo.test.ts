import { describe, expect, it } from 'vitest';
import {
  aireSurface, boiteDeCadre, cadreSurface, centreSurface, centrerSur, cheminSurface, depuisSvg, matriceFond, pointDansSurface,
  rectangle, segmentPorte, segmentSurBord, tailleEtiquette, versSvg, zoomer,
} from '../src/geo';
import type { Surface } from '../src/types';

const carre = (x0: number, y0: number, x1: number, y1: number): Surface => ({
  type: 'Polygon',
  coordinates: [[[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]]],
});

describe('mètres → SVG', () => {
  it('retourne l’axe y : bâbord (y > 0) en haut du plan', () => {
    expect(versSvg([12, 3])).toEqual([12, -3]);
    expect(depuisSvg(versSvg([12, 3]))).toEqual([12, 3]);
    expect(versSvg([5, 0])).toEqual([5, 0]); // pas de −0
  });

  it('écrit un polygone en chemin SVG, trous compris', () => {
    const avecTrou: Surface = { type: 'Polygon', coordinates: [carre(0, 0, 4, 4).coordinates[0] as never, [[1, 1], [2, 1], [2, 2], [1, 2], [1, 1]]] };
    expect(cheminSurface(carre(0, 0, 2, 1))).toBe('M0 0L2 0L2 -1L0 -1L0 0Z');
    expect(cheminSurface(avecTrou).match(/M/g)).toHaveLength(2);
  });

  it('cadre un pont avec une marge, axe y retourné', () => {
    const b = boiteDeCadre(cadreSurface(carre(-10, -5, 90, 15)), 2);
    expect(b).toEqual({ x: -12, y: -17, l: 104, h: 24 });
  });

  it('zoome autour du point visé sans le déplacer', () => {
    const b = { x: 0, y: 0, l: 100, h: 50 };
    const z = zoomer(b, 0.5, [80, 10]);
    expect(z.l).toBe(50);
    expect(z.h).toBe(25);
    // le pivot reste à la même fraction de la vue
    expect((80 - z.x) / z.l).toBeCloseTo(0.8);
    expect((10 - z.y) / z.h).toBeCloseTo(0.2);
  });

  it('borne le zoom', () => {
    expect(zoomer({ x: 0, y: 0, l: 3, h: 2 }, 0.1, [1, 1]).l).toBe(2);
  });

  it('centre la vue sur un point du modèle', () => {
    const c = centrerSur({ x: 0, y: 0, l: 200, h: 100 }, [50, 4], 40);
    expect(c.l).toBe(40);
    expect(c.h).toBe(20);
    expect(c.x + c.l / 2).toBe(50);
    expect(c.y + c.h / 2).toBe(-4);
  });

  it('transforme un calque de fond pixels → mètres en matrice SVG', () => {
    // x = 0.05·px − 14 ; y = −0.05·py + 16 → X = 0.05·px − 14 ; Y = 0.05·py − 16
    expect(matriceFond([0.05, 0, -14, 0, -0.05, 16])).toBe('matrix(0.05 0 0 0.05 -14 -16)');
  });
});

describe('géométrie des espaces', () => {
  it('centre, aire et appartenance', () => {
    const g = carre(0, 0, 4, 2);
    expect(centreSurface(g)).toEqual([2, 1]);
    expect(aireSurface(g)).toBe(8);
    expect(pointDansSurface([1, 1], g)).toBe(true);
    expect(pointDansSurface([5, 1], g)).toBe(false);
  });

  it('exclut les trous', () => {
    const g: Surface = { type: 'Polygon', coordinates: [[[0, 0], [4, 0], [4, 4], [0, 4], [0, 0]], [[1, 1], [3, 1], [3, 3], [1, 3], [1, 1]]] };
    expect(pointDansSurface([2, 2], g)).toBe(false);
    expect(pointDansSurface([0.5, 0.5], g)).toBe(true);
    expect(aireSurface(g)).toBe(12);
  });

  it('trace un rectangle dans les deux sens de glissé', () => {
    expect(rectangle([3, 2], [1, 5])).toEqual(carre(1, 2, 3, 5));
  });

  it('pose une porte au milieu du mur commun de deux espaces', () => {
    // cabine (x 10 → 12,6) contre la coursive (y 0 → 2), mur commun y = 2
    const coursive = carre(0, 0, 30, 2);
    const cabine = carre(10, 2, 12.6, 5.3);
    const [a, b] = segmentPorte(coursive, cabine, 0.9);
    expect(a[1]).toBeCloseTo(2);
    expect(b[1]).toBeCloseTo(2);
    expect(Math.abs(b[0] - a[0])).toBeCloseTo(0.9);
    expect((a[0] + b[0]) / 2).toBeCloseTo(11.3);
  });

  it('tolère un petit jour entre deux murs', () => {
    const [a, b] = segmentPorte(carre(0, 0, 2, 2), carre(2.2, 0, 4, 2), 1);
    expect(a[0]).toBeCloseTo(2.1);
    expect(b[0]).toBeCloseTo(2.1);
  });

  it('réduit la porte à la longueur du mur commun', () => {
    const [a, b] = segmentPorte(carre(0, 0, 10, 2), carre(4, 2, 4.5, 4), 0.9);
    expect(Math.hypot(b[0] - a[0], b[1] - a[1])).toBeCloseTo(0.5);
  });

  it('pose une porte vers l’extérieur sur le bord le plus proche du clic', () => {
    const [a, b] = segmentSurBord(carre(0, 0, 4, 2), [2, 2.6], 1);
    expect(a[1]).toBeCloseTo(2);
    expect((a[0] + b[0]) / 2).toBeCloseTo(2);
  });

  it('dimensionne les étiquettes, verticales dans une cabine étroite', () => {
    const etroite = tailleEtiquette(1.3, 3.3, 4);
    expect(etroite.pivote).toBe(true);
    expect(etroite.taille).toBeLessThanOrEqual(1.3 * 0.55 + 0.01);
    const large = tailleEtiquette(12, 4, 10);
    expect(large.pivote).toBe(false);
    expect(large.taille * 10 * 0.62).toBeLessThanOrEqual(12);
  });
});

describe('ajustement de la vue', () => {
  it('montre tout le pont en laissant libres les bords des commandes', async () => {
    const { ajusterCadre } = await import('../src/geo');
    const b = ajusterCadre({ minx: 0, miny: -10, maxx: 100, maxy: 10 }, 1000, 500, { gauche: 100, haut: 0, droite: 0, bas: 0 }, 0);
    // 900 px utiles pour 100 m → 9 px/m, limité par la largeur
    expect(b.l).toBeCloseTo(1000 / 9);
    expect(b.h).toBeCloseTo(500 / 9);
    // le bord gauche du navire tombe à 100 px du bord de l'écran
    expect((0 - b.x) * 9).toBeCloseTo(100);
    // centré verticalement : y = 0 au milieu
    expect(b.y + b.h / 2).toBeCloseTo(0);
  });
});
