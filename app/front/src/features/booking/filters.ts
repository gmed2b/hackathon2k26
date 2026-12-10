import type { Cabin } from '../../types/api';

export interface CabinFilters {
  query: string;
  types: string[];
  minCapacity: number;
  pmr: boolean;
  pets: boolean;
  smartLock: boolean;
  /** Masquer sur le plan les cabines non proposées pour la réservation. */
  hideUnavailable: boolean;
}

export const EMPTY_FILTERS: CabinFilters = {
  query: '', types: [], minCapacity: 0, pmr: false, pets: false, smartLock: false, hideUnavailable: false,
};

export const TYPE_LABELS: Record<string, string> = {
  interieure: 'Intérieure (sans hublot)',
  exterieure: 'Extérieure (avec hublot)',
  suite: 'Suite',
};

export const typeLabel = (type: string) => TYPE_LABELS[type] ?? type;

export function applyFilters(cabins: Cabin[], f: CabinFilters): Cabin[] {
  const q = f.query.trim();
  return cabins.filter(c =>
    (!q || c.numero.includes(q))
    && (!f.types.length || f.types.includes(c.type))
    && c.capacite >= f.minCapacity
    && (!f.pmr || c.accessiblePMR)
    && (!f.pets || c.animauxAcceptes)
    && (!f.smartLock || c.serrureConnectee));
}

export function activeFilterCount(f: CabinFilters): number {
  return (f.types.length ? 1 : 0) + (f.minCapacity ? 1 : 0) + Number(f.pmr) + Number(f.pets) + Number(f.smartLock) + Number(f.hideUnavailable);
}
