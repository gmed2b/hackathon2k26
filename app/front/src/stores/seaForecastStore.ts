import { create } from 'zustand';
import type { Crossing } from '../types/api';
import { fetchSeaForecast, type SeaForecastResult } from '../services/meteoMarine';

export type SeaForecastEntry = { status: 'loading' } | SeaForecastResult;

interface SeaForecastState {
  /** Traversée à laquelle se rapporte `entry` (ports et horaires). */
  key: string | null;
  entry: SeaForecastEntry | null;
  /**
   * Charge la prévision de cette traversée : une seule requête par traversée, partagée par la pastille et le
   * conseiller. `force` relance après un échec (retour du réseau, bouton « Réessayer »).
   */
  ensure: (crossing: Crossing | undefined, options?: { force?: boolean }) => void;
}

export const crossingKey = (c: Crossing) => [c.depart, c.arrivee, c.dateDepart, c.dateArrivee].join('|');

let fetcher: typeof fetch | undefined;
let controller: AbortController | null = null;

/** Injection de `fetch` (tests). Sans elle, celui du navigateur. */
export function configureSeaForecast(deps: { fetch?: typeof fetch }) {
  fetcher = deps.fetch;
}

/** Prévision de la mer et du vent pour la traversée de la réservation (Open-Meteo, voir services/meteoMarine.ts). */
export const useSeaForecastStore = create<SeaForecastState>((set, get) => ({
  key: null,
  entry: null,
  ensure(crossing, { force = false } = {}) {
    if (!crossing) {
      controller?.abort();
      controller = null;
      if (get().key !== null) set({ key: null, entry: null });
      return;
    }
    const key = crossingKey(crossing);
    if (!force && key === get().key && get().entry) return;
    controller?.abort();
    const mine = new AbortController();
    controller = mine;
    set({ key, entry: { status: 'loading' } });
    fetchSeaForecast(crossing, {
      fetch: fetcher, signal: mine.signal,
      online: typeof navigator === 'undefined' ? undefined : navigator.onLine,
    }).then(
      entry => { if (controller === mine) set({ entry }); },
      () => { if (controller === mine) set({ entry: { status: 'unavailable', reason: 'network' } }); },
    );
  },
}));
