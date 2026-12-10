import type { CabinChoiceConfirmation, ReservationCabins } from '../../types/api';
import { CabinApiError } from './errors';
import type { CabinApi } from './types';
import { isConfirmation, isErrorBody, isReservationCabins, isSafeReservationId, normalizeReservation } from './validate';

/** Adaptateur REST : GET / POST /reservation/:id/cabines, contrat du hackathon. */
export class HttpCabinApi implements CabinApi {
  readonly mode = 'http' as const;
  readonly confirmsRealReservation: boolean;
  private readonly baseUrl: string;
  private readonly fetchImpl: typeof fetch;
  private readonly credentials: RequestCredentials;

  constructor(baseUrl: string, options: { fetchImpl?: typeof fetch; confirmsRealReservation?: boolean; credentials?: RequestCredentials } = {}) {
    this.baseUrl = baseUrl.replace(/\/+$/, '');
    this.fetchImpl = options.fetchImpl ?? fetch.bind(globalThis);
    // 'include' sera nécessaire derrière la session Corsica Ferries (cookies) — à valider avec leur CORS.
    this.credentials = options.credentials ?? 'same-origin';
    // Par défaut, le backend de l'équipe est lui aussi une API simulée : on ne l'annonce pas comme réel.
    this.confirmsRealReservation = options.confirmsRealReservation ?? false;
  }

  getCabins(reservationId: string, options: { signal?: AbortSignal } = {}): Promise<ReservationCabins> {
    return this.request(reservationId, 'GET', undefined, options.signal, isReservationCabins).then(normalizeReservation);
  }

  chooseCabins(reservationId: string, numeros: string[], options: { signal?: AbortSignal } = {}): Promise<CabinChoiceConfirmation> {
    return this.request(reservationId, 'POST', { cabinesChoisies: numeros }, options.signal, isConfirmation);
  }

  private async request<T>(id: string, method: 'GET' | 'POST', body: unknown, signal: AbortSignal | undefined,
    guard: (value: unknown) => value is T): Promise<T> {
    if (!isSafeReservationId(id)) {
      throw new CabinApiError({ kind: 'http', status: 404, code: 'RESERVATION_INCONNUE', message: 'Identifiant de réservation invalide.' });
    }
    let response: Response;
    try {
      response = await this.fetchImpl(`${this.baseUrl}/reservation/${encodeURIComponent(id)}/cabines`, {
        method,
        signal,
        credentials: this.credentials,
        headers: { Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json' } : {}) },
        body: body ? JSON.stringify(body) : undefined,
      });
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') throw error;
      const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
      throw new CabinApiError({ kind: offline ? 'offline' : 'network', message: 'Service de réservation injoignable.' });
    }
    let data: unknown = null;
    try {
      data = await response.json();
    } catch {
      data = null;
    }
    if (!response.ok) {
      if (isErrorBody(data)) {
        throw new CabinApiError({
          kind: 'http', status: response.status, code: data.erreur.code, message: data.erreur.message,
          cabins: Array.isArray(data.erreur.details?.cabines) ? data.erreur.details.cabines.filter(c => typeof c === 'string') : [],
        });
      }
      throw new CabinApiError({ kind: 'http', status: response.status, message: `Erreur ${response.status}` });
    }
    if (!guard(data)) throw new CabinApiError({ kind: 'format', status: response.status, message: 'Format de réponse non conforme au contrat.' });
    return data;
  }
}
