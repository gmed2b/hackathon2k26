/** Données de navire produites par le pipeline `scripts/import-ship.ts`. */

export type Zone = 'avant' | 'centre' | 'arriere' | 'inconnue';
export type Side = 'gauche' | 'droite' | 'centre' | 'inconnu';

export interface PlanCabin {
  /** Numéro lu dans `data-name` ET dans le texte du groupe (les deux doivent concorder). */
  id: string;
  /** Zone longitudinale calculée (tiers de la longueur du plan, proue en haut). */
  zone: Zone;
  /** Côté calculé (tiers de la largeur du plan) — « gauche » = gauche du plan proue en haut. */
  side: Side;
  /** Calque d'origine du SVG (AV, CE1, AR). Regroupement de dessin, pas une zone fiable. */
  layer: string;
  /** Libellé du groupe parent dans le SVG (gauche-4, droite, centre…), brut. */
  groupLabel: string;
  /** Boîte englobante en coordonnées du plan de pont (viewBox 0 0 330 1750). */
  bbox: [number, number, number, number];
  center: [number, number];
  /** Pictogramme hublot présent dans le tracé (chemin avec encoche courbe). Indice graphique, pas une donnée métier. */
  portholeGlyph: boolean;
}

export interface PlanDeck {
  deck: number;
  source: { file: string; sha256: string; bytes: number };
  viewBox: [number, number, number, number];
  cabinCount: number;
  cabins: PlanCabin[];
  anomalies: string[];
}

export interface ShipPlanData {
  ship: string;
  shipName: string;
  generatedBy: string;
  background: { file: string; sha256: string; viewBox: [number, number, number, number] };
  decks: Record<string, PlanDeck>;
}

export type DeckStatus = 'plan' | 'sans-plan';

export interface DeckInfo {
  number: number;
  status: DeckStatus;
  /** URL publique du SVG (copie à l'identique de l'original). */
  planUrl?: string;
  /** Libellé court issu de la signalétique (usage principal du pont). */
  summary: string;
}

/** Configuration indépendante par navire : un fichier par navire de la flotte. */
export interface ShipConfig {
  code: string;
  name: string;
  backgroundUrl: string;
  /** Position du repère du pont dans le repère du fond (déduite des viewBox). */
  backgroundViewBox: [number, number, number, number];
  deckViewBox: [number, number, number, number];
  decks: DeckInfo[];
  plan: ShipPlanData;
  /** Espacement vertical d'affichage entre ponts (unités 3D) — hauteur réelle inconnue. */
  deckSpacing3d: number;
  /** Plages de cabines indiquées par la signalétique, par pont. */
  signageCabinRanges: Record<number, [number, number]>;
}
