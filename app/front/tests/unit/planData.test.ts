import { describe, expect, it } from 'vitest';
import { matchCabins } from '../../src/utils/correspondence';
import { isReponseFlotte } from '../../src/services/flotte';
import exemple from '../../src/data/mock/exemple-api-cabines.json';
import demo from '../../src/data/mock/demo-plan-001.json';
import flotteMse from '../../src/data/mock/flotte-mse.json';
import recorded from '../../src/data/mock/reservations-enregistrees.json';
import { FAC, FAC_BUNDLE, MSE, MSE_SERVICES } from './navires';
import type { Cabin } from '../../src/types/api';

const indexOf = (ship: typeof MSE) => Object.fromEntries(Object.values(ship.plan.decks).map(d => [String(d.deck), d.cabins.map(c => c.id)]));
const index = indexOf(MSE);

describe('modèle du Mega Serena (cf-navire/1, GET /flotte/MSE)', () => {
  it('la réponse enregistrée est bien un modèle cf-navire/1', () => {
    expect(isReponseFlotte(flotteMse)).toBe(true);
    expect(MSE.code).toBe('MSE');
    expect(MSE.kind).toBe('navire');
  });
  it('ponts du modèle, numérotés comme l’API de réservation, avec leurs altitudes', () => {
    expect(MSE.decks.map(d => d.number)).toEqual([3, 5, 6, 7, 8, 9, 10, 11]);
    expect(MSE.decks.every(d => d.status === 'plan' && d.altitude > 0)).toBe(true);
  });
  it('cabines vendues indexées par pont (data-name du SVG GWT = cf.numero)', () => {
    expect(Object.fromEntries(Object.values(MSE.plan.decks).filter(d => d.cabinCount).map(d => [d.deck, d.cabinCount]))).toEqual({ 7: 218, 8: 172, 11: 42 });
    expect(MSE.cabinRanges).toEqual({ 7: [7101, 7466], 8: [8101, 8466], 11: [1151, 1192] });
  });
  it('les cabines hors vente (zone équipage) ne sont pas des cabines du plan', () => {
    expect(index['7']).not.toContain('7209');
    expect(MSE.plan.decks['7'].units.some(u => u.type === 'zone-equipage' && u.name.includes('7209'))).toBe(true);
  });
  it('l’exemple d’API officiel ne correspond à aucune cabine du plan (aucun rapprochement inventé)', () => {
    const matches = matchCabins(exemple['1_consulter_les_cabines'].reponse.cabinesDisponibles, index);
    expect(matches.filter(m => m.status === 'correspondance-exacte')).toHaveLength(0);
    // Tous les ponts ont un plan dans le modèle ; aucun de ces numéros n'y figure (9003 et 9007 : pont 9, sans cabine).
    expect(matches.every(m => m.status === 'absente-du-plan-du-pont')).toBe(true);
    expect(matches.map(m => m.numero)).toEqual(expect.arrayContaining(['9003', '9007']));
  });
  it('le jeu de démonstration et les réservations du back n’utilisent que des cabines du modèle', () => {
    expect(matchCabins(demo.reponse.cabinesDisponibles, index).every(m => m.status === 'correspondance-exacte')).toBe(true);
    expect(demo._description).toMatch(/fictiv/i);
    for (const id of ['FAMILLE-001', 'PMR-001', 'CHIEN-001', 'SUITE-001']) {
      const r = (recorded as unknown as Record<string, { navireCode: string; cabinesDisponibles: Cabin[] }>)[id];
      expect(r.navireCode).toBe('MSE');
      expect(matchCabins(r.cabinesDisponibles, index).every(m => m.status === 'correspondance-exacte')).toBe(true);
    }
  });
  it('lieux tirés du modèle, avec leur provenance ; positions signalées non vérifiées', () => {
    const names = MSE_SERVICES.map(s => s.name);
    expect(names).toEqual(expect.arrayContaining(['Dolce Vita', 'Réception', 'Lido Beach Bar']));
    expect(MSE_SERVICES.every(s => s.source.startsWith('Modèle du navire'))).toBe(true);
    expect(MSE_SERVICES.filter(s => s.position).every(s => s.verified === false)).toBe(true);
    expect(MSE_SERVICES.filter(s => s.category === 'garage').every(s => s.color)).toBe(true);
  });
  it('repère du plan : proue en haut, bâbord à gauche, 10 unités par mètre', () => {
    // 7101 est à l'avant (tranche « avant ») et à bâbord dans le modèle.
    const c = MSE.plan.decks['7'].cabins.find(x => x.zone === 'avant' && x.side === 'gauche')!;
    const back = MSE.plan.decks['7'].cabins.find(x => x.zone === 'arriere' && x.side === 'droite')!;
    expect(c.center[1]).toBeLessThan(back.center[1]);
    expect(c.center[0]).toBeLessThan(back.center[0]);
    expect(MSE.deckViewBox[3] / MSE.unitsPerMeter).toBeGreaterThan(170);
  });
});

describe('modèle de la fac (démonstration)', () => {
  it('bâtiment de démonstration : 3 niveaux, cabines 7213 et 8014', () => {
    expect(FAC.kind).toBe('batiment');
    expect(FAC.demo).toBe(true);
    expect(FAC.decks.map(d => [d.number, d.name])).toEqual([[0, 'Rez-de-chaussée'], [1, '1er étage'], [2, '2e étage']]);
    expect(indexOf(FAC)).toEqual({ 0: [], 1: ['7213'], 2: ['8014'] });
  });
  it('la réservation DEMO-FAC-001 correspond au plan de la fac', () => {
    const r = (recorded as unknown as Record<string, { navireCode: string; cabinesDisponibles: Cabin[] }>)['DEMO-FAC-001'];
    expect(r.navireCode).toBe('FAC');
    expect(matchCabins(r.cabinesDisponibles, indexOf(FAC)).every(m => m.status === 'correspondance-exacte')).toBe(true);
  });
  it('l’entrée « Garage 3A » est un lieu du modèle', () => {
    expect(FAC_BUNDLE.services.some(s => s.category === 'garage' && s.deck === 0)).toBe(true);
  });
});
