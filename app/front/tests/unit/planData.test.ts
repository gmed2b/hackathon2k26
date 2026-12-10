import { describe, expect, it } from 'vitest';
import { MSE, MSE_SERVICES_DIRECTORY } from '../../src/data/ships/mse/config';
import { matchCabins } from '../../src/utils/correspondence';
import exemple from '../../src/data/mock/exemple-api-cabines.json';
import demo from '../../src/data/mock/demo-plan-001.json';

const index = Object.fromEntries(Object.values(MSE.plan.decks).map(d => [String(d.deck), d.cabins.map(c => c.id)]));

describe('données du Mega Serena issues du pipeline', () => {
  it('cabines indexées par pont (data-name = texte)', () => {
    expect(Object.fromEntries(Object.values(MSE.plan.decks).map(d => [d.deck, d.cabinCount]))).toEqual({ 7: 218, 8: 172, 11: 42 });
  });
  it('tous les numéros sont dans les plages de la signalétique', () => {
    for (const d of Object.values(MSE.plan.decks)) {
      const [min, max] = MSE.signageCabinRanges[d.deck];
      expect(d.cabins.every(c => Number(c.id) >= min && Number(c.id) <= max)).toBe(true);
    }
  });
  it('l’exemple d’API officiel ne correspond à aucune cabine des plans (aucun rapprochement inventé)', () => {
    const matches = matchCabins(exemple['1_consulter_les_cabines'].reponse.cabinesDisponibles, index);
    expect(matches.filter(m => m.status === 'correspondance-exacte')).toHaveLength(0);
    expect(matches.filter(m => m.status === 'pont-sans-plan').map(m => m.numero)).toEqual(['9003', '9007']);
  });
  it('le jeu de démonstration n’utilise que des cabines réelles des plans', () => {
    const matches = matchCabins(demo.reponse.cabinesDisponibles, index);
    expect(matches.every(m => m.status === 'correspondance-exacte')).toBe(true);
    expect(demo._description).toMatch(/fictiv/i);
  });
  it('aucun service n’a de coordonnées inventées', () => {
    expect(MSE_SERVICES_DIRECTORY.every(s => s.position === null)).toBe(true);
  });
  it('les ponts sans plan ne sont jamais reconstruits', () => {
    expect(MSE.decks.filter(d => d.status === 'sans-plan').every(d => !d.planUrl)).toBe(true);
  });
});
