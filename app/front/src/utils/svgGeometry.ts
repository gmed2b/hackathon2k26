/**
 * Géométrie SVG minimale, sans DOM : utilisée par le pipeline d'import (Node)
 * et par les tests. Calcule des boîtes englobantes conservatrices
 * (les points de contrôle des courbes encadrent la courbe).
 */

/** Matrice affine SVG [a, b, c, d, e, f]. */
export type Matrix = [number, number, number, number, number, number];
export type Point = [number, number];
export type BBox = { x: number; y: number; width: number; height: number };

export const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];

export function multiply(m: Matrix, n: Matrix): Matrix {
  return [
    m[0] * n[0] + m[2] * n[1],
    m[1] * n[0] + m[3] * n[1],
    m[0] * n[2] + m[2] * n[3],
    m[1] * n[2] + m[3] * n[3],
    m[0] * n[4] + m[2] * n[5] + m[4],
    m[1] * n[4] + m[3] * n[5] + m[5],
  ];
}

export function apply(m: Matrix, [x, y]: Point): Point {
  return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
}

/** Analyse l'attribut transform (translate, scale, matrix, rotate, skewX, skewY). */
export function parseTransform(value: string | null | undefined): Matrix {
  if (!value) return IDENTITY;
  let result: Matrix = IDENTITY;
  const re = /(matrix|translate|scale|rotate|skewX|skewY)\s*\(([^)]*)\)/g;
  for (const match of value.matchAll(re)) {
    const name = match[1];
    const n = (match[2].match(/-?\d*\.?\d+(?:e[-+]?\d+)?/gi) ?? []).map(Number);
    let t: Matrix = IDENTITY;
    if (name === 'matrix' && n.length === 6) t = n as Matrix;
    else if (name === 'translate') t = [1, 0, 0, 1, n[0] ?? 0, n[1] ?? 0];
    else if (name === 'scale') t = [n[0] ?? 1, 0, 0, n[1] ?? n[0] ?? 1, 0, 0];
    else if (name === 'rotate') {
      const a = ((n[0] ?? 0) * Math.PI) / 180;
      const [cx, cy] = [n[1] ?? 0, n[2] ?? 0];
      const r: Matrix = [Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), 0, 0];
      t = multiply(multiply([1, 0, 0, 1, cx, cy], r), [1, 0, 0, 1, -cx, -cy]);
    } else if (name === 'skewX') t = [1, 0, Math.tan(((n[0] ?? 0) * Math.PI) / 180), 1, 0, 0];
    else if (name === 'skewY') t = [1, Math.tan(((n[0] ?? 0) * Math.PI) / 180), 0, 1, 0, 0];
    result = multiply(result, t);
  }
  return result;
}

const PARAMS: Record<string, number> = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 };

/** Points d'un chemin SVG (extrémités et points de contrôle) en coordonnées locales. */
export function pathPoints(d: string): Point[] {
  const tokens = d.match(/[a-zA-Z]|-?\d*\.?\d+(?:e[-+]?\d+)?/gi) ?? [];
  const points: Point[] = [];
  let i = 0;
  let cmd = '';
  let x = 0;
  let y = 0;
  let startX = 0;
  let startY = 0;
  const num = () => Number(tokens[i++]);
  while (i < tokens.length) {
    if (/[a-zA-Z]/.test(tokens[i])) cmd = tokens[i++];
    const upper = cmd.toUpperCase();
    const rel = cmd !== upper;
    if (upper === 'Z') {
      x = startX;
      y = startY;
      continue;
    }
    if (!(upper in PARAMS)) throw new Error(`Commande SVG non gérée : ${cmd}`);
    if (i >= tokens.length || /[a-zA-Z]/.test(tokens[i])) continue;
    const ox = rel ? x : 0;
    const oy = rel ? y : 0;
    switch (upper) {
      case 'M':
      case 'L':
      case 'T': {
        x = ox + num();
        y = oy + num();
        if (upper === 'M') {
          startX = x;
          startY = y;
          cmd = rel ? 'l' : 'L';
        }
        points.push([x, y]);
        break;
      }
      case 'H':
        x = ox + num();
        points.push([x, y]);
        break;
      case 'V':
        y = oy + num();
        points.push([x, y]);
        break;
      case 'C': {
        const c = [num(), num(), num(), num(), num(), num()];
        points.push([ox + c[0], oy + c[1]], [ox + c[2], oy + c[3]]);
        x = ox + c[4];
        y = oy + c[5];
        points.push([x, y]);
        break;
      }
      case 'S':
      case 'Q': {
        const c = [num(), num(), num(), num()];
        points.push([ox + c[0], oy + c[1]]);
        x = ox + c[2];
        y = oy + c[3];
        points.push([x, y]);
        break;
      }
      case 'A': {
        const [rx, ry] = [num(), num()];
        num();
        num();
        num();
        const ex = ox + num();
        const ey = oy + num();
        // Encadrement conservateur de l'arc par ses rayons.
        points.push([x - rx, y - ry], [x + rx, y + ry], [ex - rx, ey - ry], [ex + rx, ey + ry]);
        x = ex;
        y = ey;
        points.push([x, y]);
        break;
      }
    }
  }
  return points;
}

/** Le tracé contient-il des courbes (pictogramme « hublot » des plans Corsica Ferries) ? */
export function hasCurves(d: string): boolean {
  return /[cCsSqQaA]/.test(d.replace(/e[-+]?\d/gi, ''));
}

export function bboxOf(points: Point[]): BBox {
  if (!points.length) return { x: 0, y: 0, width: 0, height: 0 };
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const [px, py] of points) {
    minX = Math.min(minX, px);
    minY = Math.min(minY, py);
    maxX = Math.max(maxX, px);
    maxY = Math.max(maxY, py);
  }
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

export function rectPoints(x: number, y: number, width: number, height: number): Point[] {
  return [[x, y], [x + width, y], [x + width, y + height], [x, y + height]];
}

export function round(value: number, digits = 2): number {
  const f = 10 ** digits;
  return Math.round(value * f) / f;
}
