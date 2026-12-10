import type { CabinChoiceConfirmation, ReservationCabins } from '../../types/api';

/**
 * Port d'accès aux cabines. Deux adaptateurs interchangeables :
 * - HttpCabinApi : backend de l'équipe ou, à terme, façade des systèmes Corsica Ferries ;
 * - MockCabinApi : démonstration et tests, sans réseau.
 */
export interface CabinApi {
  readonly mode: 'http' | 'mock';
  /** Une confirmation renvoyée par cet adaptateur modifie-t-elle une réservation réelle ? */
  readonly confirmsRealReservation: boolean;
  getCabins(reservationId: string, options?: { signal?: AbortSignal }): Promise<ReservationCabins>;
  chooseCabins(reservationId: string, numeros: string[], options?: { signal?: AbortSignal }): Promise<CabinChoiceConfirmation>;
}
