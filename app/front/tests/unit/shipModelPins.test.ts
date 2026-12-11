import { describe, expect, it } from 'vitest';
import { cabinFromPinId, cabinPinId, cabinPins, cabinsToPin, placePins } from '../../src/features/viewer/shipModelPins';
import type { CabinVisual, VisualsByDeck } from '../../src/features/viewer/types';
import { MSE, MSE_SERVICES } from './navires';

const visuals = (decks: Record<number, Record<string, CabinVisual>>): VisualsByDeck =>
  new Map(Object.entries(decks).map(([deck, states]) => [Number(deck), { states: new Map(Object.entries(states)), dimmed: new Set<string>() }]));

describe('Maquette 3D de Mehdi dans le choix de cabine', () => {
  it('épingle les lieux du modèle du navire, garages colorés par zone', () => {
    const places = placePins(MSE_SERVICES);
    expect(places.length).toBeGreaterThan(10);
    expect(places.find(p => p.nom === 'Dolce Vita')).toMatchObject({ categorie: 'restaurant', pont: 9, approximatif: true });
    expect(places.some(p => p.id.startsWith('cabine-'))).toBe(false);
    for (const garage of places.filter(p => p.categorie === 'garage')) expect(garage.couleur).toMatch(/^#[0-9A-F]{6}$/i);
  });

  it('épingle la cabine affichée, les cabines choisies et celles du conseiller, pas les autres', () => {
    const targets = cabinsToPin(visuals({ 11: { 1152: 'selected', 1153: 'available', 1170: 'recommended' }, 8: { 8466: 'available' } }), '8466');
    expect(targets).toEqual(expect.arrayContaining([
      { numero: '1152', deck: 11, role: 'selected', focused: false },
      { numero: '1170', deck: 11, role: 'recommended', focused: false },
      { numero: '8466', deck: 8, role: 'shown', focused: true },
    ]));
    expect(targets.find(t => t.numero === '1153')).toBeUndefined();
  });

  it('rapproche les cabines par pont ET numéro, et signale celles absentes du modèle', () => {
    const { pins, missing } = cabinPins(MSE, [
      { numero: '1152', deck: 11, role: 'selected', focused: true },
      { numero: '8466', deck: 8, role: 'recommended', focused: false },
      { numero: '8466', deck: 7, role: 'shown', focused: false }, // bon numéro, mauvais pont : pas d'épingle
    ]);
    expect(pins.map(p => [p.id, p.nom, p.pont])).toEqual([
      ['cabine-1152', 'Votre cabine 1152', 11],
      ['cabine-8466', 'Cabine 8466 · conseillée', 8],
    ]);
    expect(missing).toEqual(['8466']);
    // Position du point d'affichage de la cabine dans le modèle, en mètres (repère de la maquette).
    const cabin = MSE.plan.decks['8'].cabins.find(c => c.id === '8466')!;
    expect(pins.find(p => p.id === 'cabine-8466')).toMatchObject({ x: cabin.meters[0], y: cabin.meters[1], approximatif: cabin.approximate });
  });

  it('retrouve le numéro de cabine depuis l’épingle touchée', () => {
    expect(cabinFromPinId(cabinPinId('7213'))).toBe('7213');
    expect(cabinFromPinId('p11-bar')).toBeNull();
  });
});
