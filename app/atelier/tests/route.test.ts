import { describe, expect, it } from 'vitest';
import { ecrireRoute, lireRoute } from '../src/route';

describe('adresses', () => {
  it('lit et réécrit l’adresse d’un pont et d’une sélection', () => {
    const r = lireRoute('#/navires/mse/itineraire?pont=MSE%3Alevel%3Apont-7&sel=MSE%3Aunit%3Acabine-7457');
    expect(r).toEqual({ ecran: 'navire', code: 'MSE', onglet: 'itineraire', pont: 'MSE:level:pont-7', sel: 'MSE:unit:cabine-7457' });
    expect(lireRoute(ecrireRoute(r))).toEqual(r);
  });

  it('retombe sur la flotte ou l’onglet Plan', () => {
    expect(lireRoute('')).toEqual({ ecran: 'flotte' });
    expect(lireRoute('#/navires/FAC/inconnu')).toMatchObject({ onglet: 'plan' });
  });
});
