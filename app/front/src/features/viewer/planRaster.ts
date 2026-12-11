/**
 * Image du plan 2D tel qu'il est affiché (couleurs, états des cabines, numéros), pour la maquette 3D : la tranche du pont
 * se change en cette image pendant le passage 3D → 2D, si bien que le plan 2D apparaît ensuite sans que rien ne bouge
 * (et l'inverse pour le passage 2D → 3D). Voir `three/maquette/tiroir.ts`.
 *
 * Le SVG du plan est cloné avec ses styles calculés (la feuille de style de la page ne s'applique pas à une image),
 * recadré sur la partie visible (plus une marge), puis dessiné dans un canevas à la résolution de l'écran.
 */

/** Styles recopiés dans l'image : ceux que la feuille du plan (module.css) définit. */
const STYLES = [
  'fill', 'fill-opacity', 'fill-rule', 'stroke', 'stroke-width', 'stroke-opacity', 'stroke-dasharray', 'stroke-linecap',
  'stroke-linejoin', 'opacity', 'font-family', 'font-size', 'font-weight', 'visibility', 'display',
] as const;

/** Éléments animés en continu (halo de la cabine choisie, marqueurs) : ils apparaissent avec le plan 2D. */
const EXCLUS = '.fp-sel-halo, .fp-marker-pin';

/** Côté maximal de l'image (pixels physiques). */
const MAX = 4096;

export interface ImagePlan {
  toile: HTMLCanvasElement;
  /** Coins de l'image dans le repère du plan (unités du plan) : haut-gauche, haut-droit, bas-droit, bas-gauche. */
  coins: [number, number][];
}

/**
 * Dessine le plan affiché. `zone` : rectangle (coordonnées client) à couvrir, en général la vue elle-même.
 * `deck` : le groupe du pont (repère du plan, avant la rotation du plan horizontal).
 */
export async function rasterPlan(svg: SVGSVGElement, deck: SVGGraphicsElement, zone: DOMRect, ratio = window.devicePixelRatio || 1): Promise<ImagePlan | null> {
  const ecran = svg.getScreenCTM();
  const plan = deck.getScreenCTM();
  if (!ecran || !plan) return null;
  const versSvg = ecran.inverse();
  const vb = svg.viewBox.baseVal;

  // Partie visible du plan, en unités du SVG, élargie de 12 % et bornée au cadre du plan.
  const points = [[zone.left, zone.top], [zone.right, zone.top], [zone.right, zone.bottom], [zone.left, zone.bottom]]
    .map(([x, y]) => new DOMPoint(x, y).matrixTransform(versSvg));
  let x0 = Math.min(...points.map(p => p.x));
  let x1 = Math.max(...points.map(p => p.x));
  let y0 = Math.min(...points.map(p => p.y));
  let y1 = Math.max(...points.map(p => p.y));
  const mx = (x1 - x0) * 0.12;
  const my = (y1 - y0) * 0.12;
  x0 = Math.max(vb.x, x0 - mx);
  x1 = Math.min(vb.x + vb.width, x1 + mx);
  y0 = Math.max(vb.y, y0 - my);
  y1 = Math.min(vb.y + vb.height, y1 + my);
  if (x1 <= x0 || y1 <= y0) return null;

  // Résolution : celle de l'écran (pixels physiques), bornée.
  const echelle = Math.hypot(ecran.a, ecran.b) * ratio;
  let largeur = (x1 - x0) * echelle;
  let hauteur = (y1 - y0) * echelle;
  const reduction = Math.min(1, MAX / Math.max(largeur, hauteur));
  largeur = Math.max(1, Math.round(largeur * reduction));
  hauteur = Math.max(1, Math.round(hauteur * reduction));

  const copie = svg.cloneNode(true) as SVGSVGElement;
  const originaux = svg.querySelectorAll('*');
  const copies = copie.querySelectorAll('*');
  const retirer: Element[] = [];
  originaux.forEach((el, i) => {
    const c = copies[i];
    if (!c) return;
    if (el.matches(EXCLUS)) { retirer.push(c); return; }
    if (el instanceof SVGElement && !(el instanceof SVGDefsElement) && !el.closest('defs')) {
      const calcule = getComputedStyle(el);
      c.setAttribute('style', STYLES.map(p => `${p}:${calcule.getPropertyValue(p)}`).join(';'));
    }
  });
  for (const el of retirer) el.remove();
  copie.removeAttribute('class');
  copie.removeAttribute('style');
  copie.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  copie.setAttribute('viewBox', `${x0} ${y0} ${x1 - x0} ${y1 - y0}`);
  copie.setAttribute('width', String(largeur));
  copie.setAttribute('height', String(hauteur));
  copie.setAttribute('preserveAspectRatio', 'none');

  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(copie)], { type: 'image/svg+xml' }));
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    await img.decode();
    const toile = document.createElement('canvas');
    toile.width = largeur;
    toile.height = hauteur;
    toile.getContext('2d')?.drawImage(img, 0, 0, largeur, hauteur);
    // Coins de l'image : unités du SVG → repère du plan (inverse de la rotation du plan horizontal).
    const versPlan = plan.inverse().multiply(ecran);
    const coins = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(([x, y]) => {
      const p = new DOMPoint(x, y).matrixTransform(versPlan);
      return [p.x, p.y] as [number, number];
    });
    return { toile, coins };
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}
