import type { ApiErrorBody, Cabin, CabinChoiceConfirmation, ReservationCabins } from '../../types/api';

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

export function isReservationCabins(value: unknown): value is ReservationCabins {
  if (!isObject(value) || !isObject(value.passagers)) return false;
  const p = value.passagers;
  return isString(value.reservationId) && isString(value.navire)
    && isNumber(p.adultes) && isNumber(p.enfants) && isNumber(p.animaux) && isBoolean(p.mobiliteReduite)
    && isNumber(value.nbCabinesAChoisir) && value.nbCabinesAChoisir >= 0
    && Array.isArray(value.cabinesDisponibles) && value.cabinesDisponibles.every(isCabin)
    && Array.isArray(value.cabinesChoisies) && value.cabinesChoisies.every(isString);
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
