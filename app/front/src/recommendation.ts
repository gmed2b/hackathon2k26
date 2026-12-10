import type { Cabin } from './types';

export const preferences = [
  { id: 'family', label: 'Voyage en famille' },
  { id: 'pet', label: 'Voyage avec un animal' },
  { id: 'access', label: 'Accessibilité PMR' },
  { id: 'quiet', label: 'Cabine calme' },
  { id: 'lifts', label: 'Proche des ascenseurs' },
  { id: 'food', label: 'Proche des restaurants' },
  { id: 'motion', label: 'Limiter les sensations de mouvement' },
  { id: 'nearby', label: 'Cabines proches les unes des autres' },
  { id: 'outside', label: 'Cabine extérieure' },
] as const;

export type Preference = typeof preferences[number]['id'];
const criteria: Partial<Record<Preference, (cabin: Cabin) => string | undefined>> = {
  family: cabin => cabin.capacite >= 3 ? `${cabin.capacite} places dans la même cabine` : undefined,
  pet: cabin => cabin.animauxAcceptes ? 'Animaux acceptés' : undefined,
  access: cabin => cabin.accessiblePMR ? 'Accessibilité PMR indiquée par la réservation' : undefined,
  outside: cabin => cabin.type === 'exterieure' ? 'Cabine extérieure' : undefined,
};

export function recommend(cabins: Cabin[], selected: Preference[]) {
  const unavailable = preferences.filter(item => selected.includes(item.id) && !criteria[item.id]);
  const matches = cabins.flatMap(cabin => {
    if (selected.includes('pet') && !cabin.animauxAcceptes) return [];
    if (selected.includes('access') && !cabin.accessiblePMR) return [];
    const reasons = selected.flatMap(id => criteria[id]?.(cabin) ?? []);
    return reasons.length ? [{ cabin, reasons }] : [];
  }).sort((left, right) => right.reasons.length - left.reasons.length);
  return { matches, unavailable };
}

