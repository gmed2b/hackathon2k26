import type { Cabin } from '../types/api.ts';

/**
 * Rapprochement STRICT entre les cabines de l'API et les cabines des plans :
 * même pont ET même numéro. Aucune correspondance approchée n'est inventée.
 */
export type MatchStatus =
  | 'correspondance-exacte'
  | 'pont-sans-plan'
  | 'absente-du-plan-du-pont'
  | 'numero-present-sur-un-autre-pont';

export interface CabinMatch {
  numero: string;
  pont: number;
  status: MatchStatus;
  /** Ponts dont le plan contient ce numéro (information, jamais utilisée pour déplacer la cabine). */
  foundOnDecks: number[];
}

export function matchCabins(cabins: Cabin[], planIndex: Record<string, string[]>): CabinMatch[] {
  const decksWithPlan = Object.keys(planIndex).map(Number);
  return cabins.map(cabin => {
    const foundOnDecks = decksWithPlan.filter(deck => planIndex[String(deck)]?.includes(cabin.numero));
    let status: MatchStatus;
    if (!decksWithPlan.includes(cabin.pont)) status = 'pont-sans-plan';
    else if (foundOnDecks.includes(cabin.pont)) status = 'correspondance-exacte';
    else if (foundOnDecks.length) status = 'numero-present-sur-un-autre-pont';
    else status = 'absente-du-plan-du-pont';
    return { numero: cabin.numero, pont: cabin.pont, status, foundOnDecks };
  });
}

export const MATCH_LABELS: Record<MatchStatus, string> = {
  'correspondance-exacte': 'Correspondance exacte (pont et numéro)',
  'pont-sans-plan': 'Pont sans plan fourni',
  'absente-du-plan-du-pont': 'Numéro absent du plan de ce pont',
  'numero-present-sur-un-autre-pont': 'Numéro présent sur le plan d’un autre pont (non rapproché)',
};
