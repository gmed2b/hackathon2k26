import type { ApiErrorCode, Cabin, Passengers } from '../../types/api';

/** Ajoute ou retire une cabine, sans jamais dépasser la limite de la réservation. */
export function toggle(ids: string[], id: string, max: number): string[] {
  if (ids.includes(id)) return ids.filter(x => x !== id);
  return ids.length < max ? [...ids, id] : ids;
}

/** Mêmes règles que le serveur (codes 400 / 409 du contrat), dans le même ordre. */
export function validate(ids: string[], available: string[], max: number): ApiErrorCode | null {
  if (new Set(ids).size !== ids.length) return 'CABINE_EN_DOUBLE';
  if (ids.length !== max) return 'NOMBRE_CABINES_INCORRECT';
  if (ids.some(id => !available.includes(id))) return 'CABINE_INDISPONIBLE';
  return null;
}

export function passengerCount(p: Passengers): number {
  return p.adultes + p.enfants;
}

/** Synthèse de la sélection face aux besoins déclarés dans la réservation. */
export function selectionCheck(selected: Cabin[], passengers: Passengers, required: number) {
  const capacity = selected.reduce((sum, c) => sum + c.capacite, 0);
  const people = passengerCount(passengers);
  const warnings: string[] = [];
  if (selected.length === required && capacity < people) {
    warnings.push(`Capacité totale ${capacity} places pour ${people} passagers.`);
  }
  if (passengers.animaux > 0 && selected.length === required && !selected.some(c => c.animauxAcceptes)) {
    warnings.push('Votre réservation comporte un animal : aucune cabine sélectionnée n’accepte les animaux.');
  }
  if (passengers.mobiliteReduite && selected.length === required && !selected.some(c => c.accessiblePMR)) {
    warnings.push('Votre réservation signale une mobilité réduite : aucune cabine sélectionnée n’est indiquée accessible.');
  }
  return { capacity, people, remaining: Math.max(0, required - selected.length), warnings };
}
