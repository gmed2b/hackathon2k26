import type { ShipConfig, PlanCabin } from '../../types/ship';

export { compileShip, texte, UNITS_PER_METER, type ShipBundle } from './compile';

/**
 * Navire ouvert sans réservation (accueil, exploration, repérage) : le Mega Serena. Avec une réservation, le navire
 * est celui de la réservation (`navireCode` de GET /reservation/{id}/cabines). `?ship=` le force (débogage).
 */
export const DEFAULT_SHIP = 'MSE';

export function decksWithPlan(ship: ShipConfig): number[] {
  return ship.decks.filter(d => d.status === 'plan').map(d => d.number);
}

/** Recherche stricte : pont ET numéro. */
export function findPlanCabin(ship: ShipConfig, deck: number, numero: string): PlanCabin | undefined {
  return ship.plan.decks[String(deck)]?.cabins.find(c => c.id === numero);
}

/** Ponts dont le plan contient ce numéro (recherche « sur tous les ponts »). */
export function locateNumber(ship: ShipConfig, numero: string): { deck: number; cabin: PlanCabin }[] {
  return Object.values(ship.plan.decks).flatMap(d => {
    const cabin = d.cabins.find(c => c.id === numero);
    return cabin ? [{ deck: d.deck, cabin }] : [];
  });
}

/** Nom du niveau donné par le modèle (« Pont 7 », « 1er étage »). */
export function deckName(ship: ShipConfig, deck: number): string {
  return ship.decks.find(d => d.number === deck)?.name ?? `Pont ${deck}`;
}

/** Le même nom, pour une phrase (« pont 7 », « 1er étage ») ; « pont N » si le navire n'est pas encore chargé. */
export function deckPhrase(ship: ShipConfig | null | undefined, deck: number): string {
  const name = ship ? deckName(ship, deck) : `Pont ${deck}`;
  return name.charAt(0).toLowerCase() + name.slice(1);
}

/** Le même nom, en début de phrase (« Pont 7 », « 1er étage »). */
export function deckTitle(ship: ShipConfig | null | undefined, deck: number): string {
  const name = deckPhrase(ship, deck);
  return name.charAt(0).toUpperCase() + name.slice(1);
}

/**
 * Sens du plan en mots. Navire : proue (avant) et poupe (arrière). Bâtiment de la démonstration : points cardinaux
 * du modèle (x vers l'est, y vers le nord).
 */
export function directionLabels(ship: ShipConfig) {
  return ship.kind === 'batiment'
    ? { front: 'Est', back: 'Ouest', right: 'est à droite', up: 'est en haut' }
    : { front: 'Avant', back: 'Arrière', right: 'proue à droite', up: 'proue en haut' };
}
