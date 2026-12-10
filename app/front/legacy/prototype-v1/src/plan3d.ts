import { Box3, ExtrudeGeometry, ShapeGeometry } from 'three';
import { SVGLoader } from 'three/addons/loaders/SVGLoader.js';
import { mapped, ship } from './ship';

export const DECK_GAP = 0.28;
type Piece = { geometry: ShapeGeometry | ExtrudeGeometry; cabin?: string };
type Model = { decks: Map<number, Piece[]>; hull: ExtrudeGeometry[] };

function project(geometry: Piece['geometry']) {
  geometry.translate(-165, -875, 0);
  geometry.scale(0.01, 0.01, 0.01);
  geometry.rotateX(Math.PI / 2);
  geometry.computeBoundingBox();
  return geometry;
}

async function parse(url: string) {
  const response = await fetch(url);
  if (!response.ok) throw new Error('Plan inaccessible');
  return new SVGLoader().parse(await response.text()).paths;
}

async function readDeck(deck: number): Promise<Piece[]> {
  const paths = await parse(ship.plan(deck));
  return paths.flatMap(path => {
    const node = path.userData?.node;
    if (!(node instanceof Element)) return [];
    const group = node.parentElement;
    const id = group?.getAttribute('data-name');
    const cabin = id && mapped(deck, id) ? id : undefined;
    if (!cabin && !node?.closest('[id="Layer_9"]')) return [];
    return path.toShapes().map(shape => ({
      cabin,
      geometry: project(cabin
        ? new ExtrudeGeometry(shape, { depth: 8, bevelEnabled: false, curveSegments: 5 })
        : new ShapeGeometry(shape, 8)),
    }));
  });
}

let cached: Promise<Model> | undefined;
export function loadModel() {
  cached ??= Promise.all([
    Promise.all(ship.decks.map(async deck => [deck, await readDeck(deck)] as const)),
    parse(ship.background),
  ]).then(([decks, background]) => {
    const outline = background.find(path => (path.userData?.node as Element | undefined)?.id === 'path6378-7');
    if (!outline) throw new Error('Contour du navire inaccessible');
    const hull = outline.toShapes().map(shape => {
      const geometry = new ExtrudeGeometry(shape, { depth: 65, bevelEnabled: false, curveSegments: 16 });
      project(geometry);
      return geometry;
    });
    if (!hull.length || decks.some(([, pieces]) => !pieces.some(piece => piece.cabin))) {
      throw new Error('Géométrie du navire inaccessible');
    }
    return { decks: new Map(decks), hull };
  }).catch((error: unknown) => {
    cached = undefined;
    throw error;
  });
  return cached;
}

export function cabinBounds(pieces: Piece[], cabin: string | null) {
  const bounds = new Box3();
  if (cabin) {
    for (const piece of pieces) {
      if (piece.cabin === cabin && piece.geometry.boundingBox) bounds.union(piece.geometry.boundingBox);
    }
  }
  return bounds;
}


