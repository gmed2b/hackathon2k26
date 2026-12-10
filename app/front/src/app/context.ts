import { createContext, useContext } from 'react';
import type { Runtime, Route } from './runtime';
import type { HostBridge } from '../services/host/bridge';
import type { ShipBundle } from '../data/ships';

export interface AppContextValue {
  runtime: Runtime;
  bridge: HostBridge;
  ship: ShipBundle;
  navigate: (route: Route, extra?: Record<string, string | null>) => void;
}

export const AppContext = createContext<AppContextValue | null>(null);

export function useApp(): AppContextValue {
  const value = useContext(AppContext);
  if (!value) throw new Error('useApp() hors de <AppContext.Provider>');
  return value;
}
