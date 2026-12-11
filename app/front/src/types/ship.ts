/**
 * Navire prêt à afficher, compilé dans le navigateur à partir du modèle cf-navire/1 servi par le back
 * (`GET /flotte/{code}`, voir `src/data/ships/compile.ts`). Rien n'est saisi à la main côté front.
 *
 * Repère du plan (commun à tous les ponts d'un navire) : vue de dessus, proue en haut, 10 unités par mètre,
 * origine au coin haut-gauche du navire. Le plan horizontal (proue à droite, bâbord en haut) s'obtient par
 * une rotation de 90° (`features/viewer/planGeometry.ts`).
 */

export type Zone = 'avant' | 'centre' | 'arriere' | 'inconnue';
export type Side = 'gauche' | 'droite' | 'centre' | 'inconnu';
export type Vec2 = [number, number];
/** Contour d'un espace dans le repère du plan : des polygones, chacun anneau extérieur puis trous éventuels. */
export type PlanRings = Vec2[][][];

export interface PlanCabin {
  /** Numéro de la cabine (`cf.numero` du modèle, `data-name` du SVG du moteur GWT). */
  id: string;
  /** Identifiant stable de l'espace dans le modèle (MSE:unit:cabine-7457). */
  unitId: string;
  /** Nom de l'espace dans le modèle (« Cabine 7457 », « Salle de cours R+1 »). */
  name: string;
  /** Tranche du navire donnée par le modèle (avant, milieu, arrière). */
  zone: Zone;
  /** Côté donné par le modèle : « gauche » = bâbord (à gauche en regardant vers la proue). */
  side: Side;
  /** Boîte englobante dans le repère du plan. */
  bbox: [number, number, number, number];
  /** Point d'affichage de la cabine dans le repère du plan. */
  center: Vec2;
  /** Même point en mètres dans le repère du navire (épingles 3D). */
  meters: Vec2;
  /** Position estimée (interpolée, convertie, saisie) plutôt que relevée sur le plan : présentée comme approximative. */
  approximate: boolean;
  rings: PlanRings;
}

/** Espace qui n'est pas une cabine vendue : coursive, hall, escalier, restaurant, garage, zone équipage… */
export interface PlanUnit {
  id: string;
  /** Type d'espace (`cf.type` du modèle). */
  type: string;
  name: string;
  rings: PlanRings;
  bbox: [number, number, number, number];
  labelAt: Vec2;
  /** Couleur de la signalétique (escaliers et ascenseurs) : bleu, rouge, vert. */
  color?: string;
}

export interface PlanDeck {
  deck: number;
  levelId: string;
  cabinCount: number;
  cabins: PlanCabin[];
  units: PlanUnit[];
  /** Portes et passages (segments), repère du plan. */
  openings: Vec2[][];
  /** Contour du pont. */
  outline: PlanRings;
}

export type DeckStatus = 'plan' | 'sans-plan';

export interface DeckInfo {
  /** Numéro du pont (ordinal du niveau dans le modèle, celui que donne l'API de réservation). */
  number: number;
  levelId: string;
  /** Nom du niveau dans le modèle (« Pont 7 », « 1er étage »). */
  name: string;
  altitude: number;
  status: DeckStatus;
  /** Résumé du pont, tiré du modèle (usage, plage de cabines, lieux). */
  summary: string;
}

export interface ShipConfig {
  code: string;
  name: string;
  /** « navire » ou « batiment » (la fac qui joue le navire pendant la démonstration). */
  kind: 'navire' | 'batiment';
  demo: boolean;
  /** Version publiée par l'atelier et empreinte du modèle. */
  version: number;
  fingerprint: string;
  /** Avertissement du modèle (échelle estimée, données fictives…). */
  notice: string | null;
  /** Repère : x = largeur (bâbord à gauche), y = longueur (proue en haut), 10 unités par mètre. */
  deckViewBox: [number, number, number, number];
  /** Cadre d'affichage : le navire et une marge pour les repères. */
  backgroundViewBox: [number, number, number, number];
  /** Unités du plan par mètre. */
  unitsPerMeter: number;
  /** Silhouette du navire (contour du « venue »), repère du plan. */
  outline: PlanRings;
  decks: DeckInfo[];
  plan: { decks: Record<string, PlanDeck> };
  /** Plus petit et plus grand numéro de cabine vendue, par pont. */
  cabinRanges: Record<number, [number, number]>;
}
