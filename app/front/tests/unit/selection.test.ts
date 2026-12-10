import { describe, expect, it } from 'vitest';
import { passengerCount, selectionCheck, toggle, validate } from '../../src/features/booking/selection';
import type { Cabin, Passengers } from '../../src/types/api';

const cabin = (numero: string, extra: Partial<Cabin> = {}): Cabin => ({
  numero, pont: 7, type: 'interieure', capacite: 2, accessiblePMR: false, animauxAcceptes: false, serrureConnectee: false, ...extra,
});
const family: Passengers = { adultes: 4, enfants: 2, animaux: 1, mobiliteReduite: false };

describe('sélection', () => {
  it('ajoute puis retire une cabine', () => {
    expect(toggle([], '7101', 2)).toEqual(['7101']);
    expect(toggle(['7101'], '7101', 2)).toEqual([]);
  });
  it('ne dépasse jamais la limite de la réservation', () => {
    const full = ['7101', '7102'];
    expect(toggle(full, '7103', 2)).toBe(full);
  });
  it('valide dans le même ordre que le serveur : doublon, nombre, disponibilité', () => {
    expect(validate(['7101', '7101'], ['7101'], 2)).toBe('CABINE_EN_DOUBLE');
    expect(validate(['7101'], ['7101'], 2)).toBe('NOMBRE_CABINES_INCORRECT');
    expect(validate(['7101', '9999'], ['7101'], 2)).toBe('CABINE_INDISPONIBLE');
    expect(validate(['7101', '7102'], ['7101', '7102'], 2)).toBeNull();
  });
  it('signale capacité insuffisante, animal et PMR sans les bloquer', () => {
    expect(passengerCount(family)).toBe(6);
    const check = selectionCheck([cabin('7101'), cabin('7102')], { ...family, mobiliteReduite: true }, 2);
    expect(check.capacity).toBe(4);
    expect(check.warnings).toHaveLength(3);
    expect(selectionCheck([cabin('7101', { capacite: 4, animauxAcceptes: true }), cabin('7102')], family, 2).warnings).toEqual([]);
  });
});
