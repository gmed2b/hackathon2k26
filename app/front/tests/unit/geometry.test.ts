import { describe, expect, it } from 'vitest';
import { apply, bboxOf, parseTransform, pathPoints } from '../../src/utils/svgGeometry';
import { beamFitScale, centerOn, outerViewBox, toOuter, toPixels, visibleBox } from '../../src/features/viewer/planGeometry';

describe('géométrie SVG', () => {
  it('compose translate et matrix comme le navigateur', () => {
    expect(apply(parseTransform('translate(4,-20)'), [10, 10])).toEqual([14, -10]);
    const m = parseTransform('matrix(0.99553259,0,0,0.78950316,-140.24574,-16.434233)');
    expect(apply(m, [0, 0])).toEqual([-140.24574, -16.434233]);
  });
  it('boîte englobante d’un chemin relatif', () => {
    expect(bboxOf(pathPoints('m 10,10 h 40 v 50 h -40 z'))).toEqual({ x: 10, y: 10, width: 40, height: 50 });
  });
});

describe('géométrie du plan affiché', () => {
  const bg: [number, number, number, number] = [-45, -200, 420, 2017.9396];
  it('pivot horizontal : proue à droite', () => {
    const vb = outerViewBox(bg, 'horizontal');
    expect(vb.w).toBeCloseTo(2017.9396);
    const bow = toOuter([165, 0], 'horizontal');
    const stern = toOuter([165, 1750], 'horizontal');
    expect(bow[0]).toBeGreaterThan(stern[0]);
  });
  it('centrer un point puis lire la zone visible est cohérent', () => {
    const vb = outerViewBox(bg, 'horizontal');
    const point = toOuter([165, 900], 'horizontal');
    const z = centerOn(vb, 800, 500, point, 3);
    const v = visibleBox(vb, 800, 500, z);
    expect(v.x + v.w / 2).toBeCloseTo(point[0], 4);
    expect(v.y + v.h / 2).toBeCloseTo(point[1], 4);
    expect(toPixels(vb, 800, 500, [vb.x, vb.y])[0]).toBeCloseTo(0, 4);
  });
  it('cadrage de lecture : la largeur du navire remplit la zone', () => {
    const vb = outerViewBox(bg, 'horizontal');
    const k = beamFitScale(vb, 800, 500, 'horizontal', 420);
    expect(k).toBeGreaterThan(2);
    expect(beamFitScale(vb, 800, 500, 'horizontal', 420, 1, 2)).toBe(2);
  });
});
