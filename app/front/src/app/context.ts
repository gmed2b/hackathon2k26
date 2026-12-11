import { createContext, useContext } from 'react';
import type { Runtime, Route } from './runtime';
import type { HostBridge } from '../services/host/bridge';
import type { ShipBundle } from '../data/ships';

export interface AppContextValue {
  runtime: Runtime;
  bridge: HostBridge;
  /** Navire affiché (modèle publié, compilé) ; null tant qu'il se charge (ou que la réservation n'est pas lue). */
  ship: ShipBundle | null;
  navigate: (route: Route, extra?: Record<string, string | null>) => void;
}

export const AppContext = createContext<AppContextValue | null>(null);

export function useApp(): AppContextValue {
  const value = useContext(AppContext);
  if (!value) throw new Error('useApp() hors de <AppContext.Provider>');
  return value;
}

/** Navire chargé : pour les pages qu'App n'affiche qu'une fois le modèle prêt (accueil, exploration, repérage). */
export function useShipReady(): ShipBundle {
  const { ship } = useApp();
  if (!ship) throw new Error('useShipReady() avant le chargement du navire');
  return ship;
}
