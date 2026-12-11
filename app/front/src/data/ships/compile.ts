/**
 * Compilation, dans le navigateur, du modèle cf-navire/1 servi par le back (`GET /flotte/{code}`) en un navire
 * prêt à afficher : ponts, plan de chaque pont (cabines et autres espaces), lieux à bord.
 *
 * - Cabines du plan : espaces `cf.type = "cabine"` qui portent un numéro (`cf.numero`), exactement ceux que le
 *   SVG du back marque `data-name` pour le moteur GWT. Le rapprochement avec l'API de réservation reste strict :
 *   même pont (ordinal du niveau) ET même numéro.
 * - Repère du plan : vue de dessus, proue en haut, 10 unités par mètre (voir `types/ship.ts`).
 * - Lieux : occupants (restaurants, bars, boutique…), équipements (réception, toilettes, zone animaux…) et
 *   zones de garage du modèle, avec leur provenance. Rien n'est ajouté côté front.
 */
import type { Level, ReponseFlotte, Ring, SourceModele, SurfaceGeometry, Texte, Unit } from '../../types/navire';
import type { DeckInfo, PlanCabin, PlanDeck, PlanRings, PlanUnit, ShipConfig, Side, Vec2, Zone } from '../../types/ship';
import type { OnboardService, ServiceCategory } from '../../types/services';

export const UNITS_PER_METER = 10;
/** Marge autour du navire dans le cadre d'affichage (repères Avant / Milieu / Arrière). */
const MARGIN = 50;

export interface ShipBundle {
  config: ShipConfig;
  services: OnboardService[];
}

export const texte = (t: Texte): string => (t ? t.fr ?? Object.values(t)[0] ?? '' : '');

function polygonsOf(g: SurfaceGeometry | null | undefined): Ring[][] {
  if (!g) return [];
  return g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
}

const round = (n: number) => Math.round(n * 10) / 10;

function bboxOf(rings: PlanRings): [number, number, number, number] {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const polygon of rings) for (const [x, y] of polygon[0] ?? []) {
    x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
  }
  return Number.isFinite(x0) ? [round(x0), round(y0), round(x1 - x0), round(y1 - y0)] : [0, 0, 0, 0];
}

/** Méthodes de saisie qui donnent la position exacte d'une cabine (lue sur le plan, relevée sur place). */
const PRECISE = new Set(['ocr', 'releve']);
const ZONES: Record<string, Zone> = { avant: 'avant', milieu: 'centre', arriere: 'arriere' };
const SIDES: Record<string, Side> = { babord: 'gauche', tribord: 'droite', axe: 'centre' };

const OCCUPANT_CATEGORY: Record<string, ServiceCategory> = {
  restaurant: 'restaurant', cafeteria: 'restaurant', foodservice: 'restaurant', fastfood: 'restaurant',
  bar: 'bar', cafe: 'cafe', shopping: 'boutique', kidsplay: 'enfants', entertainment: 'loisirs', spa: 'bien-etre',
};
const AMENITY_CATEGORY: Record<string, ServiceCategory> = {
  guestservices: 'accueil', information: 'accueil', seating: 'fauteuils', animalreliefarea: 'animaux',
};

/** Provenance lisible : le document cité par le modèle, sans chemin de fichier. */
function sourceText(s: SourceModele | undefined): string {
  if (!s?.document) return 'Modèle du navire';
  const looksLikeFile = (t: string) => /[/\\]|\.\w{2,4}$/.test(t.trim());
  const m = /^(.*?)\s*\((.*)\)\s*$/.exec(s.document);
  const text = m ? (looksLikeFile(m[1]) ? m[2] : m[1]) : s.document;
  return looksLikeFile(text) ? 'Modèle du navire' : `Modèle du navire, d’après : ${text}`;
}

/** Résumé d'un pont : usage indiqué par le modèle, plage de cabines, lieux principaux. */
function summarize(level: Level, cabins: PlanCabin[], services: OnboardService[]): string {
  const usage = level.properties.cf.usage;
  const parts = [usage ? usage.charAt(0).toUpperCase() + usage.slice(1) : texte(level.properties.name)];
  if (cabins.length) {
    const numbers = cabins.map(c => Number(c.id)).filter(Number.isFinite).sort((a, b) => a - b);
    parts.push(cabins.length === 1 ? `cabine ${cabins[0].id}` : `cabines ${numbers[0]} – ${numbers[numbers.length - 1]}`);
  }
  const places = services.filter(s => ['restaurant', 'bar', 'cafe', 'boutique', 'accueil'].includes(s.category)).map(s => s.name);
  if (places.length) parts.push([...new Set(places)].slice(0, 3).join(', ') + (places.length > 3 ? '…' : ''));
  return parts.join(' · ');
}

export function compileShip(reponse: ReponseFlotte): ShipBundle {
  const m = reponse.modele;
  const manifest = m.manifest;
  const levels = [...m.level.features].sort((a, b) => a.properties.ordinal - b.properties.ordinal);
  const levelById = new Map(levels.map(l => [l.id, l]));
  const unitById = new Map(m.unit.features.map(u => [u.id, u]));

  // Cadre : toutes les surfaces du modèle.
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const f of [...m.venue.features, ...levels, ...m.unit.features]) {
    for (const polygon of polygonsOf(f.geometry)) for (const [x, y] of polygon[0] ?? []) {
      minX = Math.min(minX, x); minY = Math.min(minY, y); maxX = Math.max(maxX, x); maxY = Math.max(maxY, y);
    }
  }
  const S = UNITS_PER_METER;
  /** Mètres (x vers l'avant, y vers bâbord) → plan (proue en haut, bâbord à gauche). */
  const toPlan = ([x, y]: [number, number]): Vec2 => [round((maxY - y) * S), round((maxX - x) * S)];
  const ringsOf = (g: SurfaceGeometry | null | undefined): PlanRings => polygonsOf(g).map(p => p.map(r => r.map(toPlan)));
  const width = round((maxY - minY) * S);
  const length = round((maxX - minX) * S);

  // Couleur de signalétique des escaliers et ascenseurs (liaisons verticales).
  const colorOfUnit = new Map<string, string>();
  for (const r of m.relationship.features) {
    const color = r.properties.cf?.couleur;
    if (color) for (const i of r.properties.intermediary ?? []) colorOfUnit.set(i.id, color);
  }

  const deckOf = (levelId: string | undefined) => (levelId ? levelById.get(levelId)?.properties.ordinal : undefined);

  // Lieux à bord.
  const services: OnboardService[] = [];
  const place = (unit: Unit | undefined) => (unit ? texte(unit.properties.name) || undefined : undefined);
  const located = (point: [number, number] | undefined) => (point
    ? { position: (([x, y]) => ({ x, y }))(toPlan(point)), meters: [point[0], point[1]] as [number, number] }
    : { position: null, meters: null });
  const anchors = new Map(m.anchor.features.map(a => [a.id, a]));
  for (const o of m.occupant.features) {
    const anchor = anchors.get(o.properties.anchor_id);
    const unit = anchor ? unitById.get(anchor.properties.unit_id) : undefined;
    const deck = deckOf(unit?.properties.level_id);
    if (deck === undefined) continue;
    const name = texte(o.properties.name);
    const category = OCCUPANT_CATEGORY[o.properties.category]
      ?? (/spa|bien-être|wellness/i.test(name) ? 'bien-etre' : 'autre');
    const src = o.properties.cf?.source;
    services.push({
      id: o.id.split(':').pop()!, name, deck, category, imdfCategory: o.properties.category, source: sourceText(src), verified: src?.verifie === true,
      ...located(anchor?.geometry.coordinates), place: place(unit), note: o.properties.cf?.description ?? undefined,
    });
  }
  for (const a of m.amenity.features) {
    const unit = unitById.get(a.properties.unit_ids[0]);
    const deck = deckOf(unit?.properties.level_id);
    if (deck === undefined) continue;
    const cat = a.properties.category;
    const category: ServiceCategory = cat.startsWith('restroom') ? 'toilettes' : AMENITY_CATEGORY[cat] ?? 'autre';
    const accessible = cat.includes('wheelchair') || !!a.properties.accessibility?.includes('wheelchair');
    const src = a.properties.cf?.source;
    services.push({
      id: a.id.split(':').pop()!, name: texte(a.properties.name), deck, category, imdfCategory: cat, source: sourceText(src),
      verified: src?.verifie === true, ...located(a.geometry.coordinates), place: place(unit),
      ...(accessible ? { accessible } : {}), note: a.properties.cf?.description ?? undefined,
    });
  }
  for (const s of m.section.features) {
    if (s.properties.category !== 'parking') continue;
    const deck = deckOf(s.properties.level_id);
    if (deck === undefined) continue;
    const src = s.properties.cf?.source;
    const picto = s.properties.cf?.pictogramme;
    services.push({
      id: s.id.split(':').pop()!, name: texte(s.properties.name), deck, category: 'garage', imdfCategory: 'parking', source: sourceText(src),
      verified: src?.verifie === true, ...located(s.properties.display_point?.coordinates),
      color: s.properties.cf?.couleur ?? undefined,
      note: picto ? `Signalétique : ${picto}${s.properties.cf?.couleur ? ` (${s.properties.cf.couleur})` : ''}.` : undefined,
    });
  }

  // Ponts et plans.
  const planDecks: Record<string, PlanDeck> = {};
  const decks: DeckInfo[] = [];
  const cabinRanges: Record<number, [number, number]> = {};
  for (const level of levels) {
    const deck = level.properties.ordinal;
    const units = m.unit.features.filter(u => u.properties.level_id === level.id);
    const cabins: PlanCabin[] = [];
    const others: PlanUnit[] = [];
    for (const u of units) {
      const cf = u.properties.cf;
      const rings = ringsOf(u.geometry);
      const bbox = bboxOf(rings);
      const point = u.properties.display_point?.coordinates;
      const labelAt: Vec2 = point ? toPlan(point) : [round(bbox[0] + bbox[2] / 2), round(bbox[1] + bbox[3] / 2)];
      if (cf.type === 'cabine' && cf.numero) {
        cabins.push({
          id: cf.numero, unitId: u.id, name: texte(u.properties.name) || `Cabine ${cf.numero}`,
          zone: ZONES[cf.tranche ?? ''] ?? 'inconnue', side: SIDES[cf.cote ?? ''] ?? 'inconnu',
          bbox, center: labelAt, meters: point ? [point[0], point[1]] : [maxX - labelAt[1] / S, maxY - labelAt[0] / S], rings,
          approximate: !(cf.source?.verifie || PRECISE.has(cf.source?.methode ?? '')),
        });
      } else {
        others.push({ id: u.id, type: cf.type, name: texte(u.properties.name), rings, bbox, labelAt, color: colorOfUnit.get(u.id) });
      }
    }
    cabins.sort((a, b) => a.id.localeCompare(b.id, 'fr', { numeric: true }));
    planDecks[String(deck)] = {
      deck, levelId: level.id, cabinCount: cabins.length, cabins, units: others, outline: ringsOf(level.geometry),
      openings: m.opening.features.filter(o => o.properties.level_id === level.id).map(o => o.geometry.coordinates.map(toPlan)),
    };
    const numbers = cabins.map(c => Number(c.id)).filter(Number.isFinite);
    if (numbers.length) cabinRanges[deck] = [Math.min(...numbers), Math.max(...numbers)];
    decks.push({
      number: deck, levelId: level.id, name: texte(level.properties.name) || `Pont ${deck}`, altitude: level.properties.cf.altitude_m,
      status: units.length ? 'plan' : 'sans-plan', summary: summarize(level, cabins, services.filter(s => s.deck === deck)),
    });
  }

  const config: ShipConfig = {
    code: manifest.code,
    name: manifest.nom,
    kind: manifest.type === 'batiment' ? 'batiment' : 'navire',
    demo: manifest.demo === true,
    version: reponse.version,
    fingerprint: reponse.empreinte,
    notice: manifest.avertissement ?? null,
    deckViewBox: [0, 0, width, length],
    backgroundViewBox: [-MARGIN, -MARGIN, width + 2 * MARGIN, length + 2 * MARGIN],
    unitsPerMeter: S,
    outline: m.venue.features.flatMap(v => ringsOf(v.geometry)),
    decks,
    plan: { decks: planDecks },
    cabinRanges,
  };
  return { config, services };
}
