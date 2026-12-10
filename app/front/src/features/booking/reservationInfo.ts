import type { Crossing, Passengers, ReservationCabins } from '../../types/api';

/**
 * Mise en forme de ce que l'API sait déjà de la réservation (trajet, passagers, catégorie payée).
 * Règle : on n'affiche que ce qui est fourni. Un champ absent de la réponse n'est jamais deviné.
 */

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n > 1 ? many : one}`;
const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** « 2026-12-12T17:00 » → date locale, sans passer par un fuseau (l'heure est celle du port). */
export function parseLocalDate(value: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(value);
  if (!m) return null;
  const date = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]));
  return Number.isNaN(date.getTime()) ? null : date;
}

export interface CrossingInfo {
  route: string;
  /** « Samedi 12 décembre 2026 », ou null si la date est illisible. */
  date: string | null;
  departure: string | null;
  arrival: string | null;
  /** « le lendemain », « 2 jours plus tard », ou '' le même jour. */
  arrivalDay: string;
  overnight: boolean;
  /** « 16 h », « 5 h 30 » ; null si une date est illisible. */
  duration: string | null;
}

const time = (d: Date) => `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;

export function crossingInfo(t: Crossing): CrossingInfo {
  const from = parseLocalDate(t.dateDepart);
  const to = parseLocalDate(t.dateArrivee);
  const days = from && to
    ? Math.round((new Date(to.getFullYear(), to.getMonth(), to.getDate()).getTime() - new Date(from.getFullYear(), from.getMonth(), from.getDate()).getTime()) / 86_400_000)
    : 0;
  const minutes = from && to ? Math.round((to.getTime() - from.getTime()) / 60_000) : null;
  return {
    route: `${t.depart} → ${t.arrivee}`,
    date: from ? capitalize(from.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })) : null,
    departure: from ? time(from) : null,
    arrival: to ? time(to) : null,
    arrivalDay: days === 1 ? 'le lendemain' : days > 1 ? `${days} jours plus tard` : '',
    overnight: days >= 1,
    duration: minutes !== null && minutes > 0 ? `${Math.floor(minutes / 60)} h${minutes % 60 ? ` ${String(minutes % 60).padStart(2, '0')}` : ''}` : null,
  };
}

export function passengerParts(p: Passengers): string[] {
  return [p.adultes > 0 && plural(p.adultes, 'adulte'), p.enfants > 0 && plural(p.enfants, 'enfant')].filter((x): x is string => !!x);
}

/** Libellé passager d'une catégorie : ce qu'il a acheté, dans les mots du site (« sans hublot »). */
const CATEGORY: Record<string, string> = { interieure: 'sans hublot', exterieure: 'avec hublot', suite: 'Luxe (suite)' };
export const categoryPhrase = (category: string) => CATEGORY[category] ?? category;

/** « 1 cabine avec hublot, 4 places » — uniquement si la catégorie payée est fournie. */
export function installationLabel(data: ReservationCabins): string | null {
  if (!data.categorie) return null;
  const n = data.nbCabinesAChoisir;
  const places = data.placesParCabine ? `, ${plural(data.placesParCabine, 'place')}${n > 1 ? ' chacune' : ''}` : '';
  return `${plural(n, 'cabine')} ${categoryPhrase(data.categorie)}${places}`;
}

const VEHICLES: Record<string, string> = { voiture: 'Voiture', moto: 'Moto', 'camping-car': 'Camping-car', velo: 'Vélo' };
/** undefined = non fourni par l'API (rien n'est affiché) ; null = réservation sans véhicule. */
export function vehicleLabel(vehicle: string | null | undefined): string | null {
  if (vehicle === undefined) return null;
  return vehicle === null ? 'Sans véhicule' : VEHICLES[vehicle] ?? capitalize(vehicle);
}

export type FactIcon = 'users' | 'paw' | 'accessibility' | 'car' | 'moon' | 'clock' | 'bed';
export interface KnownFact { icon: FactIcon; label: string }

/** « Ce que nous savons déjà » : les informations de la réservation, sans aucune ressaisie. */
export function knownFacts(data: ReservationCabins): KnownFact[] {
  const p = data.passagers;
  const facts: KnownFact[] = [];
  const people = passengerParts(p);
  if (people.length) facts.push({ icon: 'users', label: people.join(', ') });
  if (p.animaux > 0) facts.push({ icon: 'paw', label: plural(p.animaux, 'animal', 'animaux') });
  if (p.mobiliteReduite) facts.push({ icon: 'accessibility', label: 'Mobilité réduite' });
  const vehicle = vehicleLabel(data.vehicule);
  if (vehicle) facts.push({ icon: 'car', label: vehicle });
  if (data.traversee) {
    const c = crossingInfo(data.traversee);
    if (c.duration) facts.push(c.overnight ? { icon: 'moon', label: `Nuit à bord · ${c.duration}` } : { icon: 'clock', label: `Traversée · ${c.duration}` });
  }
  const installation = installationLabel(data);
  if (installation) facts.push({ icon: 'bed', label: capitalize(installation) });
  return facts;
}
