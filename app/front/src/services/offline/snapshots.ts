import type { ReservationCabins } from '../../types/api';
import { idbDelete, idbGet, idbSet } from './idb';

/**
 * Dernières disponibilités connues, pour un affichage hors connexion.
 * Elles sont présentées comme POTENTIELLEMENT OBSOLÈTES et ne permettent jamais de confirmer.
 * Aucune donnée nominative : le contrat ne contient que des numéros et des compteurs.
 */
export interface AvailabilitySnapshot {
  savedAt: number;
  data: ReservationCabins;
}

const MAX_AGE_MS = 24 * 60 * 60 * 1000;
const key = (id: string) => `snapshot:${id}`;

export async function saveSnapshot(data: ReservationCabins): Promise<void> {
  await idbSet(key(data.reservationId), { savedAt: Date.now(), data } satisfies AvailabilitySnapshot);
}

export async function loadSnapshot(id: string, now = Date.now()): Promise<AvailabilitySnapshot | null> {
  const snapshot = await idbGet<AvailabilitySnapshot>(key(id));
  if (!snapshot) return null;
  if (now - snapshot.savedAt > MAX_AGE_MS) {
    await idbDelete(key(id));
    return null;
  }
  return snapshot;
}

/** Cabine de destination mémorisée pour la navigation à bord (sans donnée personnelle). */
export interface SavedTrip {
  ship: string;
  reservationId: string;
  cabins: { numero: string; pont: number }[];
  savedAt: number;
}

export const saveTrip = (trip: SavedTrip) => idbSet('trip', trip);
export const loadTrip = () => idbGet<SavedTrip>('trip');
export const clearTrip = () => idbDelete('trip');
