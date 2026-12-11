/**
 * Modèle du navire (cf-navire/1) : `GET /flotte/{code}` du back, compilé pour l'affichage (`data/ships/compile.ts`).
 *
 * - Back : réponse gardée en IndexedDB avec son ETag. Au chargement suivant, `If-None-Match` évite de retélécharger
 *   un modèle inchangé (304) ; hors connexion, la dernière version téléchargée est utilisée.
 * - Mode `?mock` (sans back) : réponses enregistrées depuis l'API réelle (`src/data/mock/flotte-*.json`,
 *   `npm run fixtures`), chargées à la demande.
 */
import type { ReponseFlotte } from '../../types/navire';
import { compileShip, type ShipBundle } from '../../data/ships';
import { backendUrl } from '../api';
import { idbGet, idbSet } from '../offline/idb';

const FIXTURES: Record<string, () => Promise<{ default: unknown }>> = {
  MSE: () => import('../../data/mock/flotte-mse.json'),
  FAC: () => import('../../data/mock/flotte-fac.json'),
};

export class FleetError extends Error {
  constructor(message: string, readonly kind: 'inconnu' | 'reseau' | 'format') {
    super(message);
    this.name = 'FleetError';
  }
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const isCollection = (v: unknown) => isObject(v) && Array.isArray(v.features);

/** Validation à l'exécution : on ne fait pas confiance au réseau. */
export function isReponseFlotte(value: unknown): value is ReponseFlotte {
  if (!isObject(value) || !isObject(value.modele) || typeof value.version !== 'number' || typeof value.empreinte !== 'string') return false;
  const m = value.modele;
  return isObject(m.manifest) && m.manifest.format === 'cf-navire/1' && typeof m.manifest.code === 'string'
    && ['venue', 'level', 'unit', 'opening', 'relationship', 'amenity', 'anchor', 'occupant', 'section'].every(k => isCollection(m[k]));
}

interface Stored { etag: string | null; savedAt: number; data: ReponseFlotte }
const key = (code: string) => `flotte:${code}`;

async function fromBackend(base: string, code: string): Promise<ReponseFlotte> {
  const stored = await idbGet<Stored>(key(code));
  let response: Response;
  try {
    response = await fetch(`${base}/flotte/${encodeURIComponent(code)}`, {
      headers: { Accept: 'application/json', ...(stored?.etag ? { 'If-None-Match': stored.etag } : {}) },
    });
  } catch {
    if (stored) return stored.data;
    throw new FleetError('Le plan du navire est injoignable et n’a pas encore été téléchargé sur cet appareil.', 'reseau');
  }
  if (response.status === 304 && stored) return stored.data;
  if (response.status === 404) throw new FleetError(`Aucun plan publié pour le navire ${code}.`, 'inconnu');
  if (!response.ok) {
    if (stored) return stored.data;
    throw new FleetError(`Plan du navire indisponible (erreur ${response.status}).`, 'reseau');
  }
  const data: unknown = await response.json().catch(() => null);
  if (!isReponseFlotte(data)) throw new FleetError('Plan du navire illisible (format inattendu).', 'format');
  void idbSet(key(code), { etag: response.headers.get('ETag'), savedAt: Date.now(), data } satisfies Stored);
  return data;
}

async function fromFixtures(code: string): Promise<ReponseFlotte> {
  const loader = FIXTURES[code];
  if (!loader) throw new FleetError(`Le navire ${code} ne fait pas partie des données de démonstration.`, 'inconnu');
  const data = (await loader()).default;
  if (!isReponseFlotte(data)) throw new FleetError('Données de démonstration du navire illisibles.', 'format');
  return data;
}

const cache = new Map<string, Promise<ShipBundle>>();

/** Navire compilé (mis en cache pour la session). */
export function loadShip(code: string, params: URLSearchParams = new URLSearchParams(location.search)): Promise<ShipBundle> {
  const base = backendUrl(params);
  const id = `${base || 'mock'}|${code}`;
  let pending = cache.get(id);
  if (!pending) {
    pending = (base ? fromBackend(base, code) : fromFixtures(code)).then(compileShip);
    pending.catch(() => cache.delete(id));
    cache.set(id, pending);
  }
  return pending;
}
