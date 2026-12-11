import { create } from 'zustand';
import type { ShipBundle } from '../data/ships';
import { FleetError, loadShip } from '../services/flotte';

/**
 * Navire affiché : celui de la réservation (`navireCode`), chargé depuis le modèle publié (`GET /flotte/{code}`).
 * Un seul navire à la fois ; changer de réservation peut changer de navire.
 */
export interface ShipState {
  /** Code demandé (MSE, FAC…), null tant que la réservation ne l'a pas donné. */
  code: string | null;
  /** Source des données (URL du back ou « mock ») : un changement recharge le navire. */
  origin: string;
  status: 'idle' | 'loading' | 'ready' | 'error';
  bundle: ShipBundle | null;
  error: string | null;
  load: (code: string, origin: string, params?: URLSearchParams) => Promise<void>;
}

export const useShip = create<ShipState>((set, get) => ({
  code: null,
  origin: '',
  status: 'idle',
  bundle: null,
  error: null,

  async load(code, origin, params) {
    const current = get();
    if (current.code === code && current.origin === origin && current.status !== 'error') return;
    set({ code, origin, status: 'loading', error: null, ...(current.bundle?.config.code === code ? {} : { bundle: null }) });
    try {
      const bundle = await loadShip(code, params);
      if (get().code === code && get().origin === origin) set({ bundle, status: 'ready' });
    } catch (error) {
      if (get().code !== code || get().origin !== origin) return;
      set({ status: 'error', bundle: null, error: error instanceof FleetError ? error.message : 'Plan du navire indisponible.' });
    }
  },
}));
