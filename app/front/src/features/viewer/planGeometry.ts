/**
 * Géométrie pure du plan 2D (testée unitairement) : repère extérieur (pivoté ou non),
 * correspondance avec les pixels de la zone d'affichage, cadrage et mini-carte.
 */
export type Orientation = 'vertical' | 'horizontal';
export type Vec = [number, number];
export interface Box { x: number; y: number; w: number; h: number }
export interface ZoomState { scale: number; positionX: number; positionY: number }

/** viewBox du SVG affiché : identique au fond, ou pivoté de 90° (proue à droite). */
export function outerViewBox(background: [number, number, number, number], orientation: Orientation): Box {
  const [x, y, w, h] = background;
  return orientation === 'vertical' ? { x, y, w, h } : { x: -(y + h), y: x, w: h, h: w };
}

/** Point du plan de pont (repère du fond) → repère extérieur (rotate(90) : (x, y) → (−y, x)). */
export function toOuter([x, y]: Vec, orientation: Orientation): Vec {
  return orientation === 'vertical' ? [x, y] : [-y, x];
}

/** Mise à l'échelle « meet » du SVG dans une zone W×H à l'échelle 1. */
export function meet(vb: Box, W: number, H: number) {
  const s = Math.min(W / vb.w, H / vb.h);
  return { s, ox: (W - vb.w * s) / 2, oy: (H - vb.h * s) / 2 };
}

export function toPixels(vb: Box, W: number, H: number, [ux, uy]: Vec): Vec {
  const { s, ox, oy } = meet(vb, W, H);
  return [ox + (ux - vb.x) * s, oy + (uy - vb.y) * s];
}

/** Partie visible du plan (repère extérieur) pour un état de zoom donné. */
export function visibleBox(vb: Box, W: number, H: number, z: ZoomState): Box {
  const { s, ox, oy } = meet(vb, W, H);
  const px0 = -z.positionX / z.scale;
  const py0 = -z.positionY / z.scale;
  return { x: vb.x + (px0 - ox) / s, y: vb.y + (py0 - oy) / s, w: W / z.scale / s, h: H / z.scale / s };
}

/** Position de zoom qui centre un point du repère extérieur. */
export function centerOn(vb: Box, W: number, H: number, point: Vec, scale: number): ZoomState {
  const [px, py] = toPixels(vb, W, H, point);
  return { scale, positionX: W / 2 - px * scale, positionY: H / 2 - py * scale };
}

/**
 * Échelle qui fait occuper à la largeur du navire (sa « largeur de coque » dans le fond de plan)
 * toute la hauteur (plan horizontal) ou toute la largeur (plan vertical) de la zone.
 * C'est le cadrage de lecture : numéros lisibles, déplacement le long du navire.
 */
export function beamFitScale(vb: Box, W: number, H: number, orientation: Orientation, beamUnits: number, min = 1, max = 8): number {
  const { s } = meet(vb, W, H);
  const available = orientation === 'horizontal' ? H : W;
  return Math.min(max, Math.max(min, (available * 0.94) / (beamUnits * s)));
}

/**
 * Échelle à laquelle un texte de `fontUnits` (unités du plan) mesure `px` pixels à l'écran :
 * sert au zoom sur une cabine, pour que son numéro et ceux de ses voisines se lisent.
 */
export function labelScale(vb: Box, W: number, H: number, fontUnits: number, px: number, min = 1, max = 8): number {
  const { s } = meet(vb, W, H);
  return Math.min(max, Math.max(min, px / (fontUnits * s)));
}

/**
 * Cadre du modèle compilé (mètres) retrouvé à partir des cabines : le plan est `((maxY − y)·S, (maxX − x)·S)`
 * (compile.ts), et chaque cabine porte son point d'affichage dans les deux repères. Médiane, pour ignorer un écart isolé.
 */
export function planFrame(cabins: { center: Vec; meters: Vec }[], unitsPerMeter: number): { maxX: number; maxY: number; S: number } | null {
  if (!cabins.length) return null;
  const median = (values: number[]) => values.sort((a, b) => a - b)[Math.floor(values.length / 2)];
  return {
    maxX: median(cabins.map(c => c.meters[0] + c.center[1] / unitsPerMeter)),
    maxY: median(cabins.map(c => c.meters[1] + c.center[0] / unitsPerMeter)),
    S: unitsPerMeter,
  };
}
