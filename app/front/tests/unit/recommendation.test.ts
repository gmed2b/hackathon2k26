import { describe, expect, it } from 'vitest';
import { recommend, suggestedPreferences, unevaluable, type RecommendationContext } from '../../src/features/booking/recommendation';
import { MSE, MSE_SERVICES } from './navires';
import { findPlanCabin } from '../../src/data/ships';
import type { Cabin } from '../../src/types/api';

const c = (numero: string, pont: number, extra: Partial<Cabin> = {}): Cabin => ({
  numero, pont, type: 'interieure', capacite: 2, accessiblePMR: false, animauxAcceptes: false, serrureConnectee: false, ...extra,
});
const ctx = (selected: Cabin[] = []): RecommendationContext => ({
  passengers: { adultes: 2, enfants: 2, animaux: 1, mobiliteReduite: true },
  required: 1,
  locate: cabin => findPlanCabin(MSE, cabin.pont, cabin.numero),
  selected,
  services: MSE_SERVICES,
  planLength: MSE.deckViewBox[3],
});

describe('assistant de recommandation', () => {
  it('pré-coche les préférences issues de la réservation', () => {
    expect(suggestedPreferences({ adultes: 2, enfants: 1, animaux: 1, mobiliteReduite: true })).toEqual(['family', 'pet', 'pmr']);
  });
  it('exclut une cabine incompatible avec un critère bloquant (PMR, animal)', () => {
    const result = recommend([c('7101', 7), c('7305', 7, { accessiblePMR: true, animauxAcceptes: true })], ['pmr', 'pet'], ctx());
    expect(result.map(r => r.cabin.numero)).toEqual(['7305']);
  });
  it('marque « non évaluable » les critères sans données, sans points', () => {
    const [r] = recommend([c('7305', 7, { accessiblePMR: true })], ['pmr', 'quiet', 'lifts'], ctx());
    expect(r.criteria.filter(x => x.verdict === 'non-evaluable').map(x => x.id)).toEqual(['quiet', 'lifts']);
    expect(r.max).toBe(3);
    expect(unevaluable(['quiet', 'family']).map(x => x.id)).toEqual(['quiet']);
  });
  it('mal de mer : la distance aux bords (roulis) compte, si la largeur du plan est connue', () => {
    const withWidth = { ...ctx(), planWidth: MSE.deckViewBox[2] };
    const [axis, side] = recommend([c('7351', 7), c('7224', 7)], ['motion'], withWidth);
    expect([axis.cabin.numero, side.cabin.numero]).toEqual(['7224', '7351']);
    expect(axis.criteria[0]).toMatchObject({ verdict: 'oui', points: 3 });
    expect(axis.criteria[0].reason).toMatch(/^Proche du milieu du navire dans la longueur \(\d+ % de la demi-longueur\), près de l’axe, loin des bords/);
    expect(side.criteria[0]).toMatchObject({ verdict: 'partiel', points: 2 });
    expect(side.criteria[0].reason).toMatch(/côté bord \(73 % de la demi-largeur\)/);
    // Sans la largeur du plan, le roulis n'est pas évalué (aucune valeur supposée).
    const [r] = recommend([c('7351', 7)], ['motion'], ctx());
    expect(r.criteria[0]).toMatchObject({ verdict: 'oui', points: 2 });
    expect(r.criteria[0].reason).not.toMatch(/côté bord|près de l’axe/);
  });
  it('justifie la proximité par la distance sur le plan, même pont uniquement', () => {
    const selected = [c('7330', 7)];
    const [near] = recommend([c('7331', 7)], ['together'], ctx(selected));
    expect(near.criteria[0].verdict).toBe('oui');
    const other = recommend([c('8138', 8)], ['together'], ctx(selected));
    expect(other).toEqual([]);
  });
  it('restaurants : seul l’écart de ponts (signalétique) est utilisé', () => {
    const [r] = recommend([c('8209', 8)], ['food'], ctx());
    expect(r.criteria[0].verdict).toBe('partiel');
    expect(r.criteria[0].reason).toMatch(/pont 9/);
  });
});
