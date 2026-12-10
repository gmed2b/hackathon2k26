/**
 * Construction du modèle 3D à partir des plans SVG officiels (SVGLoader).
 *
 * - Cabines : contours exacts du plan (transformations SVG appliquées), extrudés.
 * - Sol du pont : formes du calque `Layer_9` (démarcations / contour du pont).
 * - Coque : contour `path6378-7` du fond, extrudé — volume ILLUSTRATIF, pas une reproduction.
 * - Ponts sans plan : simple contour translucide, jamais de faux aménagement.
 *
 * Repère : x = largeur du plan (tribord = +x), z = longueur (proue = -z), y = hauteur.
 * 1 unité SVG = 0,01 unité 3D. L'espacement vertical des ponts est un choix d'affichage
 * (`ship.deckSpacing3d`) : la hauteur réelle entre ponts n'est pas fournie.
 */
import { BufferGeometry, ExtrudeGeometry, ShapeGeometry, Vector3, type Shape } from 'three';
import { SVGLoader } from 'three/addons/loaders/SVGLoader.js';
import type { ShapePath } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { ShipConfig } from '../types/ship';
import { fetchSvg } from '../features/viewer/svgCompose';

export const SCALE = 0.01;
export const CABIN_HEIGHT = 0.07;
const HULL_OUTLINE_ID = 'path6378-7';
const FLOOR_LAYER_ID = 'Layer_9';
/** Les dégradés/motifs ne sont pas interprétés par SVGLoader : remplacés en mémoire par une teinte neutre. */
const NEUTRAL_FILL = '#c9d6e6';

export interface CabinPiece { numero: string; geometry: BufferGeometry; center: Vector3 }
export interface FloorPiece { color: string; geometry: BufferGeometry }
export interface DeckModel { deck: number; cabins: Map<string, CabinPiece>; floor: FloorPiece[] }
export interface ShipModel {
  decks: Map<number, DeckModel>;
  /** Contour du navire (fond), à plat — utilisé pour les ponts sans plan. */
  outline: BufferGeometry;
  /** Volume de coque extrudé (illustratif). */
  hull: BufferGeometry;
  hullDepth: number;
}

function projector(ship: ShipConfig) {
  const [x, y, w, h] = ship.deckViewBox;
  const cx = x + w / 2;
  const cy = y + h / 2;
  return <T extends BufferGeometry>(geometry: T): T => {
    geometry.translate(-cx, -cy, 0);
    geometry.scale(SCALE, SCALE, SCALE);
    geometry.rotateX(Math.PI / 2);
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    return geometry;
  };
}

async function parse(url: string): Promise<ShapePath[]> {
  const text = (await fetchSvg(url)).replace(/url\(#[^)]+\)/g, NEUTRAL_FILL);
  return new SVGLoader().parse(text).paths;
}

const nodeOf = (path: ShapePath) => path.userData?.node as Element | undefined;

async function readDeck(ship: ShipConfig, deck: number, url: string, project: ReturnType<typeof projector>): Promise<DeckModel> {
  const paths = await parse(url);
  const indexed = new Set(ship.plan.decks[String(deck)]?.cabins.map(c => c.id) ?? []);
  const cabinParts = new Map<string, BufferGeometry[]>();
  const floorParts = new Map<string, BufferGeometry[]>();
  for (const path of paths) {
    const node = nodeOf(path);
    if (!node) continue;
    const numero = node.closest('g[data-name]')?.getAttribute('data-name') ?? '';
    if (indexed.has(numero)) {
      const shapes = path.toShapes();
      for (const shape of shapes) {
        const g = new ExtrudeGeometry(shape, { depth: CABIN_HEIGHT / SCALE, bevelEnabled: false, curveSegments: 4 });
        (cabinParts.get(numero) ?? cabinParts.set(numero, []).get(numero)!).push(project(g));
      }
      continue;
    }
    if (!node.closest(`[id="${FLOOR_LAYER_ID}"]`)) continue;
    const fill = (path.userData?.style as { fill?: string } | undefined)?.fill;
    if (!fill || fill === 'none') continue;
    const color = `#${path.color.getHexString()}`;
    for (const shape of path.toShapes()) {
      (floorParts.get(color) ?? floorParts.set(color, []).get(color)!).push(project(new ShapeGeometry(shape, 6)));
    }
  }
  const cabins = new Map<string, CabinPiece>();
  for (const [numero, parts] of cabinParts) {
    const geometry = parts.length === 1 ? parts[0] : mergeGeometries(parts) ?? parts[0];
    geometry.computeBoundingBox();
    const center = geometry.boundingBox!.getCenter(new Vector3());
    cabins.set(numero, { numero, geometry, center });
  }
  const floor = [...floorParts].map(([color, parts]) => ({ color, geometry: mergeGeometries(parts) ?? parts[0] }));
  return { deck, cabins, floor };
}

const cache = new Map<string, Promise<ShipModel>>();

export function loadShipModel(ship: ShipConfig): Promise<ShipModel> {
  let pending = cache.get(ship.code);
  if (pending) return pending;
  const project = projector(ship);
  pending = Promise.all([
    Promise.all(ship.decks.filter(d => d.status === 'plan' && d.planUrl)
      .map(d => readDeck(ship, d.number, d.planUrl!, project))),
    parse(ship.backgroundUrl),
  ]).then(([decks, background]) => {
    const outlinePath = background.find(p => nodeOf(p)?.getAttribute('id') === HULL_OUTLINE_ID);
    if (!outlinePath) throw new Error('Contour du navire introuvable dans le fond de plan');
    const shapes: Shape[] = outlinePath.toShapes();
    const hullDepth = 1; // unité : mis à l’échelle verticalement à l’affichage
    const hull = mergeGeometries(shapes.map(s => project(new ExtrudeGeometry(s, { depth: hullDepth / SCALE, bevelEnabled: false, curveSegments: 18 }))));
    const outline = mergeGeometries(shapes.map(s => project(new ShapeGeometry(s, 18))));
    if (!hull || !outline) throw new Error('Géométrie de coque invalide');
    if (decks.some(d => d.cabins.size === 0)) throw new Error('Aucune cabine reconnue dans un plan de pont');
    return { decks: new Map(decks.map(d => [d.deck, d])), outline, hull, hullDepth };
  });
  pending.catch(() => cache.delete(ship.code));
  cache.set(ship.code, pending);
  return pending;
}

/** Altitude d'affichage d'un pont (numérotation réelle conservée : le pont 4 absent laisse un espace). */
export function deckElevation(ship: ShipConfig, deck: number, exploded: boolean): number {
  const lowest = Math.min(...ship.decks.map(d => d.number));
  return (deck - lowest) * ship.deckSpacing3d * (exploded ? 2.6 : 1);
}
