/**
 * Géométrie pure : du repère du navire (mètres, x vers l'avant, y vers bâbord) au SVG (x à droite, y vers le bas).
 *
 * Convention : le SVG garde le mètre comme unité et retourne seulement l'axe y (Y = −y). La proue est à droite,
 * bâbord en haut, comme sur le plan général ; pour un bâtiment (x est, y nord), le nord est en haut.
 * Aucune fonction ici ne touche au DOM : tout est testé dans tests/geo.test.ts.
 */
import type { Anneau, Position, Surface } from './types';

export interface Cadre {
  minx: number;
  miny: number;
  maxx: number;
  maxy: number;
}

/** viewBox SVG, en mètres, axe Y déjà retourné. */
export interface BoiteVue {
  x: number;
  y: number;
  l: number;
  h: number;
}

export const arrondir = (n: number, decimales = 3): number => {
  const f = 10 ** decimales;
  return Math.round(n * f) / f;
};

export const versSvg = ([x, y]: Position): Position => [x, y === 0 ? 0 : -y];
export const depuisSvg = ([X, Y]: Position): Position => [X, Y === 0 ? 0 : -Y];

/** Anneaux extérieurs et trous d'une surface, à plat. */
export function anneaux(geom: Surface): Anneau[] {
  return geom.type === 'Polygon' ? geom.coordinates : geom.coordinates.flat();
}

/** Chemin SVG (attribut d) d'une surface, avec la règle evenodd pour les trous. */
export function cheminSurface(geom: Surface): string {
  return anneaux(geom)
    .map(anneau => {
      const pts = anneau.map(p => versSvg(p).map(v => arrondir(v)).join(' '));
      return `M${pts.join('L')}Z`;
    })
    .join('');
}

export function pointsLigne(coords: Position[]): string {
  return coords.map(p => versSvg(p).map(v => arrondir(v)).join(',')).join(' ');
}

export function cadreDePositions(positions: Iterable<Position>): Cadre | null {
  let c: Cadre | null = null;
  for (const [x, y] of positions) {
    if (!c) c = { minx: x, miny: y, maxx: x, maxy: y };
    else {
      c.minx = Math.min(c.minx, x);
      c.miny = Math.min(c.miny, y);
      c.maxx = Math.max(c.maxx, x);
      c.maxy = Math.max(c.maxy, y);
    }
  }
  return c;
}

export function cadreSurface(geom: Surface): Cadre {
  return cadreDePositions(anneaux(geom).flat()) ?? { minx: 0, miny: 0, maxx: 0, maxy: 0 };
}

export function unirCadres(cadres: (Cadre | null | undefined)[]): Cadre | null {
  const valides = cadres.filter((c): c is Cadre => !!c);
  if (!valides.length) return null;
  return {
    minx: Math.min(...valides.map(c => c.minx)),
    miny: Math.min(...valides.map(c => c.miny)),
    maxx: Math.max(...valides.map(c => c.maxx)),
    maxy: Math.max(...valides.map(c => c.maxy)),
  };
}

/** viewBox qui montre un cadre du modèle, avec une marge en mètres. */
export function boiteDeCadre(c: Cadre, marge = 2): BoiteVue {
  return { x: c.minx - marge, y: -c.maxy - marge, l: c.maxx - c.minx + 2 * marge, h: c.maxy - c.miny + 2 * marge };
}

export const viewBox = (b: BoiteVue): string => `${arrondir(b.x)} ${arrondir(b.y)} ${arrondir(b.l)} ${arrondir(b.h)}`;

/** Zoom autour d'un point fixe (en coordonnées SVG) : facteur < 1 rapproche, > 1 éloigne. */
export function zoomer(b: BoiteVue, facteur: number, pivot: Position, limites = { min: 2, max: 2000 }): BoiteVue {
  const l = Math.min(Math.max(b.l * facteur, limites.min), limites.max);
  const f = l / b.l;
  const [px, py] = pivot;
  return { x: px - (px - b.x) * f, y: py - (py - b.y) * f, l, h: b.h * f };
}

export function deplacer(b: BoiteVue, dx: number, dy: number): BoiteVue {
  return { ...b, x: b.x - dx, y: b.y - dy };
}

/** Centre la vue sur un point du modèle ; la largeur visible ne dépasse pas `largeurMax` mètres. */
export function centrerSur(b: BoiteVue, point: Position, largeurMax = 40): BoiteVue {
  const l = Math.min(b.l, largeurMax);
  const h = (b.h * l) / b.l;
  const [X, Y] = versSvg(point);
  return { x: X - l / 2, y: Y - h / 2, l, h };
}

/** Aire signée d'un anneau (positive dans le sens trigonométrique). */
export function aireSignee(anneau: Anneau): number {
  let s = 0;
  for (let i = 0; i < anneau.length - 1; i++) {
    const [x1, y1] = anneau[i]!;
    const [x2, y2] = anneau[i + 1]!;
    s += x1 * y2 - x2 * y1;
  }
  return s / 2;
}

/** Centre de gravité de l'anneau extérieur (le premier polygone d'un multipolygone). */
export function centreSurface(geom: Surface): Position {
  const anneau = geom.type === 'Polygon' ? geom.coordinates[0] : geom.coordinates[0]?.[0];
  if (!anneau || anneau.length < 3) return [0, 0];
  const a = aireSignee(anneau);
  if (Math.abs(a) < 1e-9) {
    const c = cadreSurface(geom);
    return [(c.minx + c.maxx) / 2, (c.miny + c.maxy) / 2];
  }
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < anneau.length - 1; i++) {
    const [x1, y1] = anneau[i]!;
    const [x2, y2] = anneau[i + 1]!;
    const k = x1 * y2 - x2 * y1;
    cx += (x1 + x2) * k;
    cy += (y1 + y2) * k;
  }
  return [cx / (6 * a), cy / (6 * a)];
}

function dansAnneau([x, y]: Position, anneau: Anneau): boolean {
  let dedans = false;
  for (let i = 0, j = anneau.length - 1; i < anneau.length; j = i++) {
    const [xi, yi] = anneau[i]!;
    const [xj, yj] = anneau[j]!;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) dedans = !dedans;
  }
  return dedans;
}

/** Le point est-il dans la surface (trous exclus) ? */
export function pointDansSurface(p: Position, geom: Surface): boolean {
  const polys = geom.type === 'Polygon' ? [geom.coordinates] : geom.coordinates;
  return polys.some(([ext, ...trous]) => !!ext && dansAnneau(p, ext) && !trous.some(t => dansAnneau(p, t)));
}

export function aireSurface(geom: Surface): number {
  const polys = geom.type === 'Polygon' ? [geom.coordinates] : geom.coordinates;
  return polys.reduce((s, [ext, ...trous]) => s + Math.abs(aireSignee(ext ?? [])) - trous.reduce((t, a) => t + Math.abs(aireSignee(a)), 0), 0);
}

/** Rectangle (polygone GeoJSON fermé, sens trigonométrique) à partir de deux coins opposés. */
export function rectangle(a: Position, b: Position, decimales = 2): Surface {
  const x0 = arrondir(Math.min(a[0], b[0]), decimales);
  const x1 = arrondir(Math.max(a[0], b[0]), decimales);
  const y0 = arrondir(Math.min(a[1], b[1]), decimales);
  const y1 = arrondir(Math.max(a[1], b[1]), decimales);
  return { type: 'Polygon', coordinates: [[[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]]] };
}

const sous = (a: Position, b: Position): Position => [a[0] - b[0], a[1] - b[1]];
const plus = (a: Position, b: Position): Position => [a[0] + b[0], a[1] + b[1]];
const fois = (a: Position, k: number): Position => [a[0] * k, a[1] * k];
const scal = (a: Position, b: Position): number => a[0] * b[0] + a[1] * b[1];
const vect = (a: Position, b: Position): number => a[0] * b[1] - a[1] * b[0];
const norme = (a: Position): number => Math.hypot(a[0], a[1]);

export const distance = (a: Position, b: Position): number => norme(sous(a, b));

/** Point du segment [a, b] le plus proche de p. */
export function projeterSurSegment(p: Position, a: Position, b: Position): Position {
  const ab = sous(b, a);
  const l2 = scal(ab, ab);
  if (l2 === 0) return a;
  const t = Math.min(1, Math.max(0, scal(sous(p, a), ab) / l2));
  return plus(a, fois(ab, t));
}

function cotes(geom: Surface): [Position, Position][] {
  const sortie: [Position, Position][] = [];
  for (const anneau of anneaux(geom)) for (let i = 0; i < anneau.length - 1; i++) sortie.push([anneau[i]!, anneau[i + 1]!]);
  return sortie;
}

function segmentCentre(centre: Position, direction: Position, largeur: number): [Position, Position] {
  const d = fois(direction, 1 / (norme(direction) || 1));
  const a = plus(centre, fois(d, -largeur / 2));
  const b = plus(centre, fois(d, largeur / 2));
  return [[arrondir(a[0]), arrondir(a[1])], [arrondir(b[0]), arrondir(b[1])]];
}

/**
 * Segment d'une porte entre deux espaces : posé au milieu de leur plus long bord commun (murs parallèles à moins
 * de `tolerance` mètres l'un de l'autre). Sans bord commun : au plus près des deux espaces.
 */
export function segmentPorte(a: Surface, b: Surface, largeur = 0.9, tolerance = 0.3): [Position, Position] {
  let meilleur: { centre: Position; direction: Position; longueur: number } | null = null;
  for (const [a0, a1] of cotes(a)) {
    const da = sous(a1, a0);
    const la = norme(da);
    if (la < 1e-6) continue;
    const ua = fois(da, 1 / la);
    for (const [b0, b1] of cotes(b)) {
      const db = sous(b1, b0);
      const lb = norme(db);
      if (lb < 1e-6) continue;
      if (Math.abs(vect(ua, fois(db, 1 / lb))) > 0.05) continue; // pas parallèles
      const ecart = Math.abs(vect(ua, sous(b0, a0)));
      if (ecart > tolerance) continue;
      const t1 = scal(sous(b0, a0), ua);
      const t2 = scal(sous(b1, a0), ua);
      const debut = Math.max(0, Math.min(t1, t2));
      const fin = Math.min(la, Math.max(t1, t2));
      const longueur = fin - debut;
      if (longueur > 0.2 && (!meilleur || longueur > meilleur.longueur)) {
        const surA = plus(a0, fois(ua, (debut + fin) / 2));
        const surB = projeterSurSegment(surA, b0, b1);
        meilleur = { centre: fois(plus(surA, surB), 0.5), direction: ua, longueur };
      }
    }
  }
  if (meilleur) return segmentCentre(meilleur.centre, meilleur.direction, Math.min(largeur, meilleur.longueur));
  // Pas de mur commun : on prend les deux points les plus proches.
  let proche: { pa: Position; pb: Position; d: number; direction: Position } | null = null;
  for (const [a0, a1] of cotes(a)) {
    for (const [b0, b1] of cotes(b)) {
      const essais: [Position, Position, Position][] = [
        [a0, projeterSurSegment(a0, b0, b1), sous(b1, b0)],
        [a1, projeterSurSegment(a1, b0, b1), sous(b1, b0)],
        [projeterSurSegment(b0, a0, a1), b0, sous(a1, a0)],
        [projeterSurSegment(b1, a0, a1), b1, sous(a1, a0)],
      ];
      for (const [pa, pb, direction] of essais) {
        const d = distance(pa, pb);
        if (!proche || d < proche.d) proche = { pa, pb, d, direction };
      }
    }
  }
  if (!proche) return [[0, 0], [largeur, 0]];
  return segmentCentre(fois(plus(proche.pa, proche.pb), 0.5), proche.direction, largeur);
}

/** Segment d'une porte vers l'extérieur : sur le bord de l'espace le plus proche du point cliqué. */
export function segmentSurBord(a: Surface, point: Position, largeur = 0.9): [Position, Position] {
  let proche: { p: Position; d: number; direction: Position } | null = null;
  for (const [a0, a1] of cotes(a)) {
    const p = projeterSurSegment(point, a0, a1);
    const d = distance(p, point);
    if (!proche || d < proche.d) proche = { p, d, direction: sous(a1, a0) };
  }
  if (!proche) return [point, plus(point, [largeur, 0])];
  return segmentCentre(proche.p, proche.direction, largeur);
}

/**
 * Taille de l'étiquette d'un espace (en mètres) pour qu'elle tienne dedans ; une cabine étroite et longue
 * reçoit une étiquette verticale.
 */
export function tailleEtiquette(largeur: number, hauteur: number, nbCaracteres: number): { taille: number; pivote: boolean } {
  const pivote = hauteur > largeur * 1.3 && nbCaracteres > 2;
  const long = pivote ? hauteur : largeur;
  const court = pivote ? largeur : hauteur;
  const taille = Math.min(court * 0.55, (long * 0.92) / (Math.max(nbCaracteres, 1) * 0.62), 2.4);
  return { taille: Math.max(arrondir(taille, 2), 0.2), pivote };
}

/** Transformation SVG d'un calque de fond (pixels → mètres : x = a·px + b·py + c, y = d·px + e·py + f). */
export function matriceFond(affine: number[]): string {
  const [a = 1, b = 0, c = 0, d = 0, e = 1, f = 0] = affine;
  // Y = −y : on retourne la deuxième ligne de la transformation.
  return `matrix(${a} ${-d} ${b} ${-e} ${c} ${-f})`;
}

/**
 * viewBox qui montre tout un cadre dans un écran de `largeur` × `hauteur` pixels, en laissant libres les bords
 * (en pixels) où flottent les commandes du plan.
 */
export function ajusterCadre(
  c: Cadre,
  largeur: number,
  hauteur: number,
  bords = { gauche: 0, haut: 0, droite: 0, bas: 0 },
  marge = 1,
): BoiteVue {
  const L = c.maxx - c.minx + 2 * marge;
  const H = c.maxy - c.miny + 2 * marge;
  const utileL = Math.max(largeur - bords.gauche - bords.droite, 1);
  const utileH = Math.max(hauteur - bords.haut - bords.bas, 1);
  const s = Math.min(utileL / L, utileH / H); // pixels par mètre
  const libreX = utileL / s - L;
  const libreY = utileH / s - H;
  return {
    x: c.minx - marge - bords.gauche / s - libreX / 2,
    y: -c.maxy - marge - bords.haut / s - libreY / 2,
    l: largeur / s,
    h: hauteur / s,
  };
}
