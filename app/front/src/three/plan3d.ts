/**
 * Volumes 3D des ponts, construits à partir du modèle du navire (cf-navire/1 compilé, `types/ship.ts`).
 *
 * - Cabines : contours du modèle, extrudés.
 * - Sol du pont : espaces du modèle (coursives, halls, escaliers, restaurants, garages…), teinte par type.
 * - Coque : contour du navire extrudé de la ligne de base au pont le plus bas — volume ILLUSTRATIF.
 * - Hauteurs : altitudes des ponts données par le modèle (`cf.altitude_m`).
 *
 * Repère : x = largeur du plan (tribord = +x), z = longueur (proue = -z), y = hauteur.
 * 1 unité du plan (0,1 m) = 0,01 unité 3D : 1 unité 3D = 10 m.
 */
import { BufferGeometry, ExtrudeGeometry, Path, Shape, ShapeGeometry, Vector2, Vector3 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { PlanRings, ShipConfig } from '../types/ship';

export const SCALE = 0.01;
export const CABIN_HEIGHT = 0.07;
/** Écartement des ponts en vue éclatée. */
const EXPLODE = 2.6;

/** Teinte du sol par type d'espace (`cf.type` du modèle). */
const FLOOR_COLORS: Record<string, string> = {
  coursive: '#e8ecf3', hall: '#dde5f1', palier: '#dde5f1', escalier: '#bfcde6', ascenseur: '#aebcd8',
  'zone-equipage': '#d5d8e0', local: '#d5d8e0', vide: '#eef0f4', garage: '#cfd5de', 'pont-exterieur': '#cfe4ee',
  restaurant: '#f1e2c4', self: '#f1e2c4', bar: '#f1e2c4', salon: '#f1e2c4', boutique: '#f1e2c4',
  'espace-enfants': '#f1e2c4', sanitaires: '#d7e7f3', salle: '#e4e1f0', amphi: '#e4e1f0',
};
const FLOOR_DEFAULT = '#e4e7ee';
const DECK_COLOR = '#f6f7fa';

export interface CabinPiece { numero: string; geometry: BufferGeometry; center: Vector3 }
export interface FloorPiece { color: string; geometry: BufferGeometry }
export interface DeckModel { deck: number; cabins: Map<string, CabinPiece>; floor: FloorPiece[] }
export interface ShipModel {
  decks: Map<number, DeckModel>;
  /** Contour du navire, à plat — utilisé pour les ponts sans plan. */
  outline: BufferGeometry;
  /** Volume de coque extrudé (illustratif), hauteur 1, mis à l'échelle à l'affichage. */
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

/** Contour du modèle → formes three.js (anneau extérieur, trous). */
function shapesOf(rings: PlanRings): Shape[] {
  return rings.filter(polygon => (polygon[0]?.length ?? 0) >= 3).map(([outer, ...holes]) => {
    const shape = new Shape(outer.map(([x, y]) => new Vector2(x, y)));
    for (const hole of holes) shape.holes.push(new Path(hole.map(([x, y]) => new Vector2(x, y))));
    return shape;
  });
}

const merge = (parts: BufferGeometry[]) => (parts.length === 1 ? parts[0] : mergeGeometries(parts) ?? parts[0]);

function buildDeck(ship: ShipConfig, deck: number, project: ReturnType<typeof projector>): DeckModel | null {
  const plan = ship.plan.decks[String(deck)];
  if (!plan) return null;
  const cabins = new Map<string, CabinPiece>();
  for (const cabin of plan.cabins) {
    const parts = shapesOf(cabin.rings).map(s => project(new ExtrudeGeometry(s, { depth: CABIN_HEIGHT / SCALE, bevelEnabled: false, curveSegments: 4 })));
    if (!parts.length) continue;
    const geometry = merge(parts);
    geometry.computeBoundingBox();
    cabins.set(cabin.id, { numero: cabin.id, geometry, center: geometry.boundingBox!.getCenter(new Vector3()) });
  }
  const floorParts = new Map<string, BufferGeometry[]>();
  const add = (color: string, rings: PlanRings) => {
    for (const s of shapesOf(rings)) (floorParts.get(color) ?? floorParts.set(color, []).get(color)!).push(project(new ShapeGeometry(s, 6)));
  };
  add(DECK_COLOR, plan.outline);
  for (const unit of plan.units) add(FLOOR_COLORS[unit.type] ?? FLOOR_DEFAULT, unit.rings);
  const floor = [...floorParts].map(([color, parts]) => ({ color, geometry: merge(parts) }));
  return { deck, cabins, floor };
}

const cache = new Map<string, Promise<ShipModel>>();

export function loadShipModel(ship: ShipConfig): Promise<ShipModel> {
  const key = `${ship.code}|${ship.fingerprint}`;
  let pending = cache.get(key);
  if (pending) return pending;
  pending = new Promise<ShipModel>((resolve, reject) => {
    // Construction différée d'une image : l'indicateur de chargement s'affiche d'abord.
    setTimeout(() => {
      try {
        const project = projector(ship);
        const decks = ship.decks.map(d => buildDeck(ship, d.number, project)).filter((d): d is DeckModel => !!d);
        const shapes = shapesOf(ship.outline);
        const hullDepth = 1;
        const hull = shapes.length ? mergeGeometries(shapes.map(s => project(new ExtrudeGeometry(s, { depth: hullDepth / SCALE, bevelEnabled: false, curveSegments: 18 })))) : null;
        const outline = shapes.length ? mergeGeometries(shapes.map(s => project(new ShapeGeometry(s, 18)))) : null;
        if (!hull || !outline) throw new Error('Contour du navire absent du modèle');
        if (!decks.some(d => d.cabins.size > 0)) throw new Error('Aucune cabine dans le modèle du navire');
        resolve({ decks: new Map(decks.map(d => [d.deck, d])), outline, hull, hullDepth });
      } catch (error) {
        reject(error instanceof Error ? error : new Error('Modèle 3D illisible'));
      }
    }, 0);
  });
  pending.catch(() => cache.delete(key));
  cache.set(key, pending);
  return pending;
}

const lowestAltitude = (ship: ShipConfig) => Math.min(...ship.decks.map(d => d.altitude));

/** Hauteur d'affichage d'une altitude du modèle (mètres), le pont le plus bas à 0. */
export function altitudeElevation(ship: ShipConfig, altitude: number, exploded: boolean): number {
  return (altitude - lowestAltitude(ship)) * ship.unitsPerMeter * SCALE * (exploded ? EXPLODE : 1);
}

/** Hauteur d'affichage d'un pont, d'après son altitude dans le modèle. */
export function deckElevation(ship: ShipConfig, deck: number, exploded: boolean): number {
  const info = ship.decks.find(d => d.number === deck);
  return info ? altitudeElevation(ship, info.altitude, exploded) : 0;
}

/** Hauteur de la coque sous le pont le plus bas : de la ligne de base (altitude 0) à ce pont, illustrative. */
export function hullHeight(ship: ShipConfig): number {
  return ship.kind === 'navire' ? Math.max(0.2, lowestAltitude(ship) * ship.unitsPerMeter * SCALE) : 0;
}
