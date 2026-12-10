/** État visuel d'une cabine — toujours doublé d'un pictogramme ou d'un motif (jamais la couleur seule). */
export type CabinVisual = 'available' | 'selected' | 'recommended' | 'unavailable' | 'neutral';

export interface DeckVisuals {
  states: Map<string, CabinVisual>;
  /** Cabines atténuées (filtrées ou masquées). */
  dimmed: Set<string>;
}

export type VisualsByDeck = Map<number, DeckVisuals>;

export interface PlanMarker {
  deck: number;
  cabin: string;
  role: 'depart' | 'arrivee';
}

export const VISUAL_LABEL: Record<CabinVisual, string> = {
  available: 'disponible',
  selected: 'sélectionnée',
  recommended: 'recommandée',
  unavailable: 'non proposée pour votre réservation',
  neutral: 'cabine du plan',
};
