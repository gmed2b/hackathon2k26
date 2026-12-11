import type { ApiErrorBody, Cabin, CabinChoiceConfirmation, Crossing, ReservationCabins } from '../../types/api';

/** Validation à l'exécution des réponses : on ne fait pas confiance au réseau. */
const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;
const isString = (value: unknown): value is string => typeof value === 'string';
const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const isBoolean = (value: unknown): value is boolean => typeof value === 'boolean';

export function isCabin(value: unknown): value is Cabin {
  return isObject(value) && isString(value.numero) && isNumber(value.pont) && isString(value.type)
    && isNumber(value.capacite) && isBoolean(value.accessiblePMR) && isBoolean(value.animauxAcceptes)
    && isBoolean(value.serrureConnectee);
}

/** Réponse brute : `cabinesChoisies` en numéros (exemple fourni) ou en objets Cabine (contrat écrit, backend). */
export type RawReservationCabins = Omit<ReservationCabins, 'cabinesChoisies'> & { cabinesChoisies: (string | Cabin)[] };

export function isCrossing(value: unknown): value is Crossing {
  return isObject(value) && isString(value.id) && isString(value.depart) && isString(value.arrivee)
    && isString(value.dateDepart) && isString(value.dateArrivee);
}

export function isReservationCabins(value: unknown): value is RawReservationCabins {
  if (!isObject(value) || !isObject(value.passagers)) return false;
  const p = value.passagers;
  return isString(value.reservationId) && isString(value.navire)
    && isNumber(p.adultes) && isNumber(p.enfants) && isNumber(p.animaux) && isBoolean(p.mobiliteReduite)
    && isNumber(value.nbCabinesAChoisir) && value.nbCabinesAChoisir >= 0
    && Array.isArray(value.cabinesDisponibles) && value.cabinesDisponibles.every(isCabin)
    && Array.isArray(value.cabinesChoisies) && value.cabinesChoisies.every(c => isString(c) || isCabin(c));
}

/**
 * Forme interne unique : numéros pour `cabinesChoisies`, et uniquement les ajouts bien formés.
 * Une cabine déjà choisie n'est plus dans `cabinesDisponibles` côté backend (elle est prise, par
 * cette réservation) : on l'y remet pour qu'elle reste affichée et modifiable.
 */
export function normalizeReservation(raw: RawReservationCabins): ReservationCabins {
  const chosen = raw.cabinesChoisies.filter((c): c is Cabin => !isString(c));
  const known = new Set(raw.cabinesDisponibles.map(c => c.numero));
  const extra = raw as unknown as Record<string, unknown>;
  return {
    reservationId: raw.reservationId,
    navire: raw.navire,
    ...(isString(extra.navireCode) && /^[A-Za-z0-9]{2,6}$/.test(extra.navireCode) ? { navireCode: extra.navireCode.toUpperCase() } : {}),
    passagers: raw.passagers,
    nbCabinesAChoisir: raw.nbCabinesAChoisir,
    cabinesDisponibles: [...raw.cabinesDisponibles, ...chosen.filter(c => !known.has(c.numero))],
    cabinesChoisies: raw.cabinesChoisies.map(c => (isString(c) ? c : c.numero)),
    ...(isString(extra.categorie) ? { categorie: extra.categorie } : {}),
    ...(isNumber(extra.placesParCabine) ? { placesParCabine: extra.placesParCabine } : {}),
    ...(isCrossing(extra.traversee) ? { traversee: { id: extra.traversee.id, depart: extra.traversee.depart, arrivee: extra.traversee.arrivee, dateDepart: extra.traversee.dateDepart, dateArrivee: extra.traversee.dateArrivee } } : {}),
    ...(isString(extra.source) ? { source: extra.source } : {}),
    ...(isString(extra.vehicule) || extra.vehicule === null ? { vehicule: extra.vehicule as string | null } : {}),
  };
}

export function isConfirmation(value: unknown): value is CabinChoiceConfirmation {
  return isObject(value) && isString(value.reservationId) && isString(value.statut)
    && Array.isArray(value.cabinesChoisies) && value.cabinesChoisies.every(isCabin);
}

export function isErrorBody(value: unknown): value is ApiErrorBody {
  return isObject(value) && isObject(value.erreur) && isString(value.erreur.code) && isString(value.erreur.message);
}

/** Identifiant de réservation : caractères sûrs uniquement (il est placé dans une URL). */
export function isSafeReservationId(id: string): boolean {
  return /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(id);
}
