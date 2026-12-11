/**
 * Plan SVG d'un pont, dessiné dans le navigateur à partir du modèle du navire (cf-navire/1 compilé, `types/ship.ts`).
 *
 * Même structure que le SVG que le back génère pour le moteur GWT (`GET /flotte/{code}/plans/{pont}`) : chaque
 * cabine est un groupe `<g data-name="7457" data-id="MSE:unit:cabine-7457">`, son contour porte la classe
 * `cls-1` et son numéro `cls-txt` (les classes des SVG du check-in, que reprend la feuille de style du plan).
 * Le plan est dessiné ici plutôt que téléchargé : un seul fichier (le modèle) suffit pour tous les ponts, en ligne,
 * hors connexion et en mode `?mock`, et la vue 3D lit les mêmes contours.
 *
 * Repère : celui du plan (proue en haut, 10 unités par mètre) ; en horizontal, le tout pivote de 90°.
 */
import type { PlanCabin, PlanRings, PlanUnit, ShipConfig } from '../../types/ship';
import type { Orientation } from './planGeometry';
export type { Orientation } from './planGeometry';

const SVG_NS = 'http://www.w3.org/2000/svg';

export function svgEl<K extends keyof SVGElementTagNameMap>(name: K, attrs: Record<string, string | number>): SVGElementTagNameMap[K] {
  const el = document.createElementNS(SVG_NS, name);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  return el;
}

/** Contour → attribut `d` (règle de remplissage evenodd pour les trous). */
export function ringsToPath(rings: PlanRings): string {
  return rings.flatMap(polygon => polygon.map(ring => `M${ring.map(([x, y]) => `${x},${y}`).join('L')}Z`)).join('');
}

/** Espaces dont le nom n'est pas écrit sur le plan (circulations, locaux techniques, équipage). */
const UNLABELED = new Set(['coursive', 'zone-equipage', 'vide', 'local', 'palier']);
const LABEL_SIZE = 7.5;
/** Largeur moyenne d'un caractère, en fraction de la taille de police. */
const CHAR = 0.56;

/** Nom de l'espace s'il tient dans son contour, dans le sens de lecture de l'écran ; sinon sa forme courte, sinon rien. */
function fittingLabel(unit: PlanUnit, orientation: Orientation): string | null {
  if (!unit.name || UNLABELED.has(unit.type)) return null;
  const [, , w, h] = unit.bbox;
  const along = orientation === 'horizontal' ? h : w;
  const across = orientation === 'horizontal' ? w : h;
  if (across < LABEL_SIZE * 1.3) return null;
  const short = unit.name.replace(/\s*\(.*\)$/, '');
  return [unit.name, short].find(text => text.length * CHAR * LABEL_SIZE <= along * 0.92) ?? null;
}

/** Texte centré ; `across` : écrit dans l'autre sens de l'écran (cabine plus profonde que large). */
function label(text: string, [x, y]: [number, number], className: string, orientation: Orientation, across = false, size?: number): SVGTextElement {
  const turned = (orientation === 'horizontal') !== across;
  const t = svgEl('text', {
    class: className, x, y, 'text-anchor': 'middle', 'dominant-baseline': 'central',
    ...(turned ? { transform: `rotate(-90 ${x} ${y})` } : {}),
    ...(size ? { style: `font-size:${size}px` } : {}),
  });
  t.textContent = text;
  return t;
}

/** Taille des numéros de cabine (feuille de style : 9,5 unités) et largeur moyenne d'un chiffre. */
const CABIN_LABEL = 9.5;
const DIGIT = 0.62;
const CABIN_LABEL_MIN = 6.5;

/** Numéro dans le sens de lecture de l'écran, réduit s'il le faut ; dans l'autre sens si la cabine est trop étroite. */
function cabinLabel(cabin: PlanCabin, orientation: Orientation): SVGTextElement {
  const [, , w, h] = cabin.bbox;
  const wide = orientation === 'horizontal' ? h : w;
  const deep = orientation === 'horizontal' ? w : h;
  const need = cabin.id.length * DIGIT;
  const fit = (extent: number) => Math.min(CABIN_LABEL, (extent * 0.9) / need);
  const across = fit(wide) < CABIN_LABEL_MIN && deep > wide;
  const size = Math.max(5, fit(across ? deep : wide));
  return label(cabin.id, cabin.center, 'cls-txt', orientation, across, size < CABIN_LABEL ? Math.round(size * 10) / 10 : undefined);
}

export interface ComposedPlan {
  svg: SVGSVGElement;
  /** Calque dans le repère du plan, pour les marqueurs et badges. */
  overlay: SVGGElement;
  deckLayer: SVGGElement;
}

export function composePlan(ship: ShipConfig, deck: number, opts: { orientation: Orientation; title: string }): ComposedPlan {
  const [bx, by, bw, bh] = ship.backgroundViewBox;
  const plan = ship.plan.decks[String(deck)];
  const svg = svgEl('svg', {
    class: 'fp-plan__svg', role: 'group', 'aria-label': opts.title, preserveAspectRatio: 'xMidYMid meet',
    viewBox: opts.orientation === 'vertical' ? `${bx} ${by} ${bw} ${bh}` : `${-(by + bh)} ${bx} ${bh} ${bw}`,
    'data-navire': ship.code, 'data-pont': plan?.levelId ?? '',
  });

  const defs = svgEl('defs', {});
  defs.innerHTML = `<pattern id="fp-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
    <rect width="6" height="6" style="fill:#eef0f4"/><line x1="0" y1="0" x2="0" y2="6" stroke="#d3d7e1" stroke-width="2"/></pattern>`;
  svg.appendChild(defs);

  const rotate = svgEl('g', opts.orientation === 'horizontal' ? { transform: 'rotate(90)' } : {});
  svg.appendChild(rotate);
  rotate.appendChild(svgEl('path', { class: 'fp-hull', d: ringsToPath(ship.outline), 'fill-rule': 'evenodd', 'aria-hidden': 'true' }));

  const deckLayer = svgEl('g', { class: 'fp-deck' });
  rotate.appendChild(deckLayer);
  if (plan) {
    deckLayer.appendChild(svgEl('path', { class: 'fp-deck__floor', d: ringsToPath(plan.outline), 'fill-rule': 'evenodd' }));
    // Circulations d'abord (dessous), puis les autres espaces.
    const units = [...plan.units].sort((a, b) => Number(b.type === 'coursive') - Number(a.type === 'coursive'));
    for (const unit of units) {
      const g = svgEl('g', { class: 'fp-u', 'data-id': unit.id, 'data-type': unit.type, ...(unit.color ? { 'data-color': unit.color } : {}) });
      if (unit.name) {
        const title = svgEl('title', {});
        title.textContent = unit.name;
        g.appendChild(title);
      }
      g.appendChild(svgEl('path', { d: ringsToPath(unit.rings), 'fill-rule': 'evenodd' }));
      const text = fittingLabel(unit, opts.orientation);
      if (text) g.appendChild(label(text, unit.labelAt, 'fp-u__label', opts.orientation));
      deckLayer.appendChild(g);
    }
    if (plan.openings.length) {
      deckLayer.appendChild(svgEl('path', { class: 'fp-doors', 'aria-hidden': 'true',
        d: plan.openings.map(line => `M${line.map(([x, y]) => `${x},${y}`).join('L')}`).join('') }));
    }
    for (const cabin of plan.cabins) {
      const g = svgEl('g', { 'data-name': cabin.id, 'data-id': cabin.unitId });
      g.appendChild(svgEl('path', { class: 'cls-1', d: ringsToPath(cabin.rings), 'fill-rule': 'evenodd' }));
      g.appendChild(cabinLabel(cabin, opts.orientation));
      deckLayer.appendChild(g);
    }
  }

  const overlay = svgEl('g', { class: 'fp-overlay' });
  deckLayer.appendChild(overlay);
  return { svg, overlay, deckLayer };
}

/**
 * Silhouette du navire vue de dessus (proue en haut), en image SVG : contour du modèle et pont le plus haut.
 * Sert d'illustration (page d'accueil) à la place de l'ancien fond de plan du check-in.
 */
export function shipSilhouetteUrl(ship: ShipConfig): string {
  const [bx, by, bw, bh] = ship.backgroundViewBox;
  const top = [...ship.decks].reverse().map(d => ship.plan.decks[String(d.number)]).find(d => d && d.units.length + d.cabins.length > 0);
  const fill = (type: string) => (type === 'pont-exterieur' ? '#c9e7f2' : type === 'coursive' || type === 'hall' ? '#ffffff' : '#e3e6ec');
  const parts = [
    `<path d="${ringsToPath(ship.outline)}" fill="#ffffff" stroke="#fcd333" stroke-width="10" fill-rule="evenodd"/>`,
    ...(top ? [
      ...top.units.map(u => `<path d="${ringsToPath(u.rings)}" fill="${fill(u.type)}" fill-rule="evenodd"/>`),
      ...top.cabins.map(c => `<path d="${ringsToPath(c.rings)}" fill="#f4f5f8" stroke="#bcbcbc" stroke-width="1"/>`),
    ] : []),
  ];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${bx} ${by} ${bw} ${bh}" width="${bw}" height="${bh}">${parts.join('')}</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
