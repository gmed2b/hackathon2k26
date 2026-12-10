import { describe, expect, it } from 'vitest';
import { activeFilterCount, applyFilters, EMPTY_FILTERS } from '../../src/features/booking/filters';
import type { Cabin } from '../../src/types/api';

const cabins: Cabin[] = [
  { numero: '7101', pont: 7, type: 'interieure', capacite: 2, accessiblePMR: false, animauxAcceptes: false, serrureConnectee: false },
  { numero: '7141', pont: 7, type: 'exterieure', capacite: 4, accessiblePMR: false, animauxAcceptes: true, serrureConnectee: true },
  { numero: '8138', pont: 8, type: 'exterieure', capacite: 3, accessiblePMR: true, animauxAcceptes: true, serrureConnectee: false },
];

describe('filtres', () => {
  it('sans filtre, tout est conservé', () => expect(applyFilters(cabins, EMPTY_FILTERS)).toHaveLength(3));
  it('recherche par numéro (sous-chaîne)', () => expect(applyFilters(cabins, { ...EMPTY_FILTERS, query: '41' }).map(c => c.numero)).toEqual(['7141']));
  it('combine type, capacité et équipements', () => {
    const f = { ...EMPTY_FILTERS, types: ['exterieure'], minCapacity: 3, pets: true, pmr: true };
    expect(applyFilters(cabins, f).map(c => c.numero)).toEqual(['8138']);
    expect(activeFilterCount(f)).toBe(4);
  });
  it('serrure connectée', () => expect(applyFilters(cabins, { ...EMPTY_FILTERS, smartLock: true }).map(c => c.numero)).toEqual(['7141']));
});
