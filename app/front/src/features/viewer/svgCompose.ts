/**
 * Recomposition fond + pont, à l'identique de l'écran GWT « Installations » :
 * le plan de pont (viewBox 0 0 330 1750) est posé dans le repère du fond
 * (viewBox -45 -200 420 2018). Les SVG originaux ne sont jamais modifiés sur disque ;
 * seuls leurs identifiants sont préfixés en mémoire pour éviter les collisions (« plan »).
 */
const SVG_NS = 'http://www.w3.org/2000/svg';
const cache = new Map<string, Promise<string>>();

export function fetchSvg(url: string): Promise<string> {
  let p = cache.get(url);
  if (!p) {
    p = fetch(url).then(r => {
      if (!r.ok) throw new Error(`Plan inaccessible (${r.status})`);
      return r.text();
    });
    p.catch(() => cache.delete(url));
    cache.set(url, p);
  }
  return p;
}

export function prefixIds(svg: string, prefix: string): string {
  return svg
    .replace(/\bid="([^"]+)"/g, `id="${prefix}$1"`)
    .replace(/url\(#([^)]+)\)/g, `url(#${prefix}$1)`)
    .replace(/(xlink:href|href)="#([^"]+)"/g, `$1="#${prefix}$2"`);
}

function importChildren(text: string, prefix: string, target: SVGSVGElement) {
  const doc = new DOMParser().parseFromString(prefixIds(text, prefix), 'image/svg+xml');
  const root = doc.documentElement;
  if (root.nodeName !== 'svg') throw new Error('SVG illisible');
  for (const child of Array.from(root.childNodes)) {
    const name = child.nodeName.toLowerCase();
    if (name === 'metadata' || name.startsWith('sodipodi') || name === 'title') continue;
    target.appendChild(document.importNode(child, true));
  }
}

import type { Orientation } from './planGeometry';
export type { Orientation } from './planGeometry';

export interface ComposedPlan {
  svg: SVGSVGElement;
  /** Calque dans le repère du pont, pour les marqueurs et badges. */
  overlay: SVGGElement;
  deckLayer: SVGSVGElement;
}

export function composePlan(background: string, deck: string, opts: {
  orientation: Orientation;
  backgroundViewBox: [number, number, number, number];
  deckViewBox: [number, number, number, number];
  title: string;
}): ComposedPlan {
  const [bx, by, bw, bh] = opts.backgroundViewBox;
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', 'fp-plan__svg');
  svg.setAttribute('role', 'group');
  svg.setAttribute('aria-label', opts.title);
  svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
  svg.setAttribute('viewBox', opts.orientation === 'vertical'
    ? `${bx} ${by} ${bw} ${bh}`
    : `${-(by + bh)} ${bx} ${bh} ${bw}`);

  const defs = document.createElementNS(SVG_NS, 'defs');
  defs.innerHTML = `<pattern id="fp-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
    <rect width="6" height="6" style="fill:var(--fp-cabin-unavailable)"/><line x1="0" y1="0" x2="0" y2="6" stroke="#b5b9c8" stroke-width="2"/></pattern>`;
  svg.appendChild(defs);

  const rotate = document.createElementNS(SVG_NS, 'g');
  if (opts.orientation === 'horizontal') rotate.setAttribute('transform', 'rotate(90)');
  svg.appendChild(rotate);

  const bg = document.createElementNS(SVG_NS, 'svg');
  for (const [k, v] of Object.entries({ x: bx, y: by, width: bw, height: bh, viewBox: `${bx} ${by} ${bw} ${bh}`, overflow: 'visible' })) bg.setAttribute(k, String(v));
  bg.setAttribute('aria-hidden', 'true');
  importChildren(background, 'bg-', bg);
  rotate.appendChild(bg);

  const [dx, dy, dw, dh] = opts.deckViewBox;
  const deckLayer = document.createElementNS(SVG_NS, 'svg');
  for (const [k, v] of Object.entries({ x: dx, y: dy, width: dw, height: dh, viewBox: `${dx} ${dy} ${dw} ${dh}`, overflow: 'visible' })) deckLayer.setAttribute(k, String(v));
  importChildren(deck, 'dk-', deckLayer);
  rotate.appendChild(deckLayer);

  const overlay = document.createElementNS(SVG_NS, 'g');
  overlay.setAttribute('class', 'fp-overlay');
  deckLayer.appendChild(overlay);
  return { svg, overlay, deckLayer };
}

/** Recentre le numéro dans la cabine et le garde lisible quand le plan est pivoté. */
export function relabelCabin(group: SVGGElement, orientation: Orientation) {
  const shape = group.querySelector<SVGGraphicsElement>('path, rect, polygon');
  const text = group.querySelector<SVGTextElement>('text');
  if (!shape || !text) return;
  const box = shape.getBBox();
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  text.removeAttribute('transform');
  text.setAttribute('x', String(cx));
  text.setAttribute('y', String(cy));
  text.setAttribute('text-anchor', 'middle');
  text.setAttribute('dominant-baseline', 'central');
  if (orientation === 'horizontal') text.setAttribute('transform', `rotate(-90 ${cx} ${cy})`);
}

export function svgEl<K extends keyof SVGElementTagNameMap>(name: K, attrs: Record<string, string | number>): SVGElementTagNameMap[K] {
  const el = document.createElementNS(SVG_NS, name);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  return el;
}
