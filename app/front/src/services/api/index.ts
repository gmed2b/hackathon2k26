import { HttpCabinApi } from './httpCabinApi';
import { MockCabinApi, type MockScenario } from './mockCabinApi';
import type { CabinApi } from './types';

export type { CabinApi } from './types';
export { CabinApiError, userMessage } from './errors';

const SCENARIOS: MockScenario[] = ['normal', 'conflit', 'erreur-reseau', 'lent'];

/**
 * Choix de l'adaptateur :
 * - VITE_API_URL défini → HttpCabinApi (backend de l'équipe) ;
 * - sinon → MockCabinApi. `?mock=conflit|erreur-reseau|lent` active un scénario de démonstration.
 */
export function createCabinApi(params: URLSearchParams = new URLSearchParams(location.search)): CabinApi {
  const url = import.meta.env.VITE_API_URL as string | undefined;
  if (url) {
    return new HttpCabinApi(url, { confirmsRealReservation: import.meta.env.VITE_API_REAL_RESERVATIONS === 'true' });
  }
  const requested = params.get('mock') as MockScenario | null;
  return new MockCabinApi({ scenario: requested && SCENARIOS.includes(requested) ? requested : 'normal' });
}
