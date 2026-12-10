import { HttpCabinApi } from './httpCabinApi';
import { MockCabinApi, type MockScenario } from './mockCabinApi';
import type { CabinApi } from './types';

export type { CabinApi } from './types';
export { CabinApiError, userMessage } from './errors';

const SCENARIOS: MockScenario[] = ['normal', 'conflit', 'erreur-reseau', 'lent'];

/** Backend de l'équipe en développement (back/README.md : `uv run fastapi dev app/main.py`). */
export const DEV_API_URL = 'http://127.0.0.1:8000';

/**
 * URL du backend, ou '' pour l'API simulée en mémoire :
 * - `?mock` (ou `?mock=conflit|erreur-reseau|lent`) force toujours l'API simulée ;
 * - VITE_API_URL défini → ce backend ;
 * - en développement (`npm run dev:module`) → le backend local de l'équipe ;
 * - sinon (build sans VITE_API_URL, tests) → API simulée.
 */
export function backendUrl(params: URLSearchParams = new URLSearchParams(location.search)): string {
  if (params.has('mock')) return '';
  const configured = import.meta.env.VITE_API_URL as string | undefined;
  return configured || (import.meta.env.MODE === 'development' ? DEV_API_URL : '');
}

export function createCabinApi(params: URLSearchParams = new URLSearchParams(location.search)): CabinApi {
  const url = backendUrl(params);
  if (url) {
    return new HttpCabinApi(url, { confirmsRealReservation: import.meta.env.VITE_API_REAL_RESERVATIONS === 'true' });
  }
  const requested = params.get('mock') as MockScenario | null;
  return new MockCabinApi({ scenario: requested && SCENARIOS.includes(requested) ? requested : 'normal' });
}
