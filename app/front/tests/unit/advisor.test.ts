import { beforeEach, describe, expect, it } from 'vitest';
import {
  buildQuestions, cabinTypeFrom, interpret, preferencesFrom, reactionTo, type AdvisorContext,
} from '../../src/features/booking/advisor/questions';
import { matchCount, recommendCombos, type ComboContext } from '../../src/features/booking/advisor/combos';
import { MSE_SERVICES } from '../../src/data/ships/mse/services';
import { MSE } from '../../src/data/ships/mse/config';
import { findPlanCabin } from '../../src/data/ships';
import { configureBooking, useBooking } from '../../src/stores/bookingStore';
import { useAdvisor } from '../../src/stores/advisorStore';
import { MockCabinApi } from '../../src/services/api/mockCabinApi';
import type { Cabin, Passengers } from '../../src/types/api';

const c = (numero: string, pont: number, extra: Partial<Cabin> = {}): Cabin => ({
  numero, pont, type: 'interieure', capacite: 2, accessiblePMR: false, animauxAcceptes: false, serrureConnectee: false, ...extra,
});
const family: Passengers = { adultes: 4, enfants: 2, animaux: 1, mobiliteReduite: false };
const couple: Passengers = { adultes: 2, enfants: 0, animaux: 0, mobiliteReduite: false };
const advisorCtx = (passengers: Passengers, required: number, cabins: Cabin[]): AdvisorContext => ({ passengers, required, cabins, services: MSE_SERVICES });
const comboCtx = (passengers: Passengers, required: number): ComboContext => ({
  passengers, required, locate: cabin => findPlanCabin(MSE, cabin.pont, cabin.numero), services: MSE_SERVICES, planLength: 1750,
});
const numeros = (cabins: Cabin[]) => cabins.map(x => x.numero);

describe('conseiller : questions', () => {
  it('ne pose que les questions utiles à la réservation', () => {
    const ids = buildQuestions(advisorCtx(couple, 1, [c('7101', 7), c('7102', 7)])).map(q => q.id);
    // Une seule cabine, pas d'animal, un seul type proposé : ni type, ni proximité, ni animal.
    expect(ids).toEqual(['pmr', 'seasick', 'priorities']);
  });
  it('commence par le type de cabine, avec le nombre de cabines de chaque type', () => {
    const cabins = [c('7101', 7), c('7102', 7), c('7305', 7, { type: 'exterieure' }), c('9003', 9, { type: 'suite' })];
    const [first] = buildQuestions(advisorCtx(couple, 1, cabins));
    expect(first.id).toBe('type');
    expect(first.options.map(o => [o.value, o.label, o.hint])).toEqual([
      ['exterieure', 'Avec hublot', '1 disponible'],
      ['interieure', 'Sans hublot', '2 disponibles'],
      ['suite', 'Suite', '1 disponible'],
      ['egal', 'Peu importe', undefined],
    ]);
  });
  it('suggère les réponses connues par la réservation, sans les valider à la place du passager', () => {
    const questions = buildQuestions(advisorCtx(family, 2, [c('7101', 7), c('7305', 7, { type: 'exterieure' })]));
    expect(questions.map(q => q.id)).toEqual(['type', 'together', 'pet', 'pmr', 'seasick', 'priorities']);
    expect(questions.find(q => q.id === 'together')?.suggested).toBe('oui');
    expect(questions.find(q => q.id === 'pet')?.suggested).toBe('oui');
    expect(questions.find(q => q.id === 'pmr')?.suggested).toBe('non');
    expect(questions.find(q => q.id === 'type')?.suggested).toBeUndefined();
  });
  it('dit franchement ce qui n’est pas évaluable (bruit, ascenseurs)', () => {
    const text = reactionTo('priorities', ['quiet', 'lifts'], advisorCtx(family, 2, [c('7101', 7)]));
    expect(text).toMatch(/aucune donnée sur le bruit/i);
    expect(text).toMatch(/ascenseurs n’est pas fourni/);
  });
});

describe('conseiller : phrases libres', () => {
  const questions = buildQuestions(advisorCtx(family, 2, [c('7101', 7), c('7305', 7, { type: 'exterieure' })]));

  it('comprend plusieurs souhaits dans une même phrase', () => {
    const { answers, understood } = interpret('J’ai le mal de mer, on voyage avec notre chien et on aimerait un hublot', questions);
    expect(answers).toMatchObject({ seasick: ['oui'], pet: ['oui'], type: ['exterieure'] });
    expect(understood).toHaveLength(3);
  });
  it('respecte la négation', () => {
    expect(interpret('Pas de mal de mer, et sans hublot', questions).answers).toMatchObject({ seasick: ['non'], type: ['interieure'] });
    expect(interpret('Pas besoin de hublot', questions).answers.type).toEqual(['egal']);
    expect(interpret('Pas de fauteuil chez nous', questions).answers.pmr).toEqual(['non']);
    expect(interpret('Mon père est en fauteuil', questions).answers.pmr).toEqual(['oui']);
  });
  it('ignore un type de cabine qui n’est pas proposé', () => {
    expect(interpret('Une suite, s’il vous plaît', questions).answers.type).toBeUndefined();
  });
  it('ne confond pas « tout de suite » avec une suite', () => {
    const withSuite = buildQuestions(advisorCtx(couple, 1, [c('7101', 7), c('9003', 9, { type: 'suite' })]));
    expect(interpret('Une suite', withSuite).answers.type).toEqual(['suite']);
    expect(interpret('Je veux réserver tout de suite', withSuite).answers.type).toBeUndefined();
  });
  it('accumule les priorités et ignore les questions non posées', () => {
    expect(interpret('près du restaurant, au calme', questions).answers.priorities).toEqual(['food', 'quiet']);
    const noPet = buildQuestions(advisorCtx(couple, 1, [c('7101', 7)]));
    expect(interpret('avec mon chien', noPet).answers.pet).toBeUndefined();
  });
  it('traduit les réponses en critères', () => {
    expect(preferencesFrom({ type: ['egal'], together: ['oui'], seasick: ['peu'], pet: ['oui'], priorities: ['food', 'quiet'] }))
      .toEqual(['together', 'pet', 'motion', 'food', 'quiet']);
    expect(preferencesFrom({ type: ['exterieure'] })).toEqual(['outside']);
    expect(cabinTypeFrom({ type: ['egal'] })).toBeUndefined();
    expect(cabinTypeFrom({ type: ['suite'] })).toBe('suite');
  });
});

describe('conseiller : combinaisons de cabines', () => {
  it('exige assez de places pour tout le monde', () => {
    const cabins = [c('7101', 7), c('7102', 7), c('7305', 7, { capacite: 4 }), c('7322', 7, { capacite: 4 })];
    const { combos, unmet } = recommendCombos(cabins, [], comboCtx(family, 2));
    expect(unmet).toEqual([]);
    expect(combos.length).toBeGreaterThan(0);
    for (const combo of combos) expect(combo.cabins.reduce((s, x) => s + x.capacite, 0)).toBeGreaterThanOrEqual(6);
  });
  it('garde au moins une cabine où l’animal est accepté', () => {
    const cabins = [c('7101', 7, { capacite: 4 }), c('7102', 7, { capacite: 4 }), c('7305', 7, { capacite: 4, animauxAcceptes: true })];
    const { combos } = recommendCombos(cabins, ['pet'], comboCtx(family, 2));
    for (const combo of combos) expect(combo.cabins.some(x => x.animauxAcceptes)).toBe(true);
  });
  it('signale une exigence impossible au lieu de la cacher', () => {
    const { combos, unmet } = recommendCombos([c('7101', 7), c('7102', 7)], ['pmr'], comboCtx(couple, 1));
    expect(unmet).toEqual(['Accessibilité']);
    expect(combos.length).toBeGreaterThan(0);
  });
  it('rapproche les cabines sur le même pont quand on le demande', () => {
    const passengers = { ...couple, enfants: 2 };
    const { combos } = recommendCombos([c('8209', 8), c('7330', 7), c('7331', 7)], ['together'], comboCtx(passengers, 2));
    expect(numeros(combos[0].cabins)).toEqual(['7330', '7331']);
    expect(combos[0].criteria.find(x => x.id === 'together')?.verdict).toBe('oui');
  });
  it('propose de vraies alternatives (pas la même cabine dans chaque proposition)', () => {
    const cabins = ['7101', '7102', '7103', '7104', '7105', '7106'].map(n => c(n, 7));
    const { combos } = recommendCombos(cabins, [], comboCtx(couple, 2));
    const all = combos.flatMap(x => numeros(x.cabins));
    expect(combos).toHaveLength(3);
    expect(new Set(all).size).toBe(all.length);
  });
  it('privilégie le type de cabine choisi et le dit', () => {
    const cabins = [c('7101', 7, { capacite: 4 }), c('7305', 7, { capacite: 4, type: 'exterieure' }), c('7322', 7, { capacite: 4 })];
    const { combos, unmet } = recommendCombos(cabins, ['outside'], { ...comboCtx(couple, 1), cabinType: 'exterieure' });
    expect(unmet).toEqual([]);
    expect(numeros(combos[0].cabins)).toEqual(['7305']);
    const type = combos[0].criteria.find(x => x.id === 'type');
    expect(type).toMatchObject({ verdict: 'oui', reason: 'Cabine avec hublot.' });
    // Le critère « hublot » n'est pas compté deux fois quand le type est choisi.
    expect(combos[0].criteria.some(x => x.id === 'outside')).toBe(false);
  });
  it('signale un type de cabine introuvable au lieu de le cacher', () => {
    const { combos, unmet } = recommendCombos([c('7101', 7), c('7102', 7)], [], { ...comboCtx(couple, 1), cabinType: 'suite' });
    expect(unmet).toEqual(['Type de cabine']);
    expect(combos.length).toBeGreaterThan(0);
  });
  it('ne compte pas les critères non évaluables dans le score affiché', () => {
    const { combos } = recommendCombos([c('7330', 7)], ['quiet', 'lifts'], comboCtx(couple, 1));
    expect(matchCount(combos[0])).toEqual({ met: 1, total: 1 });
  });
});

describe('conseiller : application d’une proposition', () => {
  beforeEach(() => {
    configureBooking({ api: new MockCabinApi({ scenario: 'normal', latencyMs: 0 }), emit: () => undefined });
    useBooking.setState({ reservationId: '', status: 'idle', data: null, selected: [], submit: { status: 'idle' }, notice: null, staleSince: null });
  });

  it('sélectionne les cabines proposées, dans la limite et parmi les disponibles', async () => {
    await useBooking.getState().load('DEMO-PLAN-001');
    const [a, b, d] = useBooking.getState().data!.cabinesDisponibles.map(x => x.numero);
    useBooking.getState().setSelection([a, 'INCONNUE', a, b, d]);
    expect(useBooking.getState().selected).toEqual([a, b]);
  });
  it('remet le parcours à zéro quand la réservation change', () => {
    const advisor = useAdvisor.getState();
    advisor.bind('A');
    advisor.answer('seasick', ['oui'], [{ from: 'user', text: 'Oui' }]);
    expect(useAdvisor.getState().answers.seasick).toEqual(['oui']);
    useAdvisor.getState().bind('A');
    expect(useAdvisor.getState().answers.seasick).toEqual(['oui']);
    useAdvisor.getState().bind('B');
    expect(useAdvisor.getState()).toMatchObject({ phase: 'asking', screen: 'choix', answers: {}, log: [] });
  });
  it('reste sur l’écran du choix pendant les questions, puis passe à la validation', () => {
    const advisor = useAdvisor.getState();
    advisor.bind('C');
    advisor.setPreview(2);
    advisor.answer('type', ['exterieure'], [{ from: 'user', text: 'Avec hublot' }]);
    // Une nouvelle réponse remet en avant la meilleure proposition, sans changer d'écran.
    expect(useAdvisor.getState()).toMatchObject({ screen: 'choix', preview: 0 });
    useAdvisor.getState().finish();
    expect(useAdvisor.getState()).toMatchObject({ phase: 'done', screen: 'choix' });
    useAdvisor.getState().go('recap');
    expect(useAdvisor.getState().screen).toBe('recap');
    useAdvisor.getState().go('choix');
    useAdvisor.getState().restart();
    expect(useAdvisor.getState()).toMatchObject({ phase: 'asking', screen: 'choix', answers: {}, announced: '' });
  });
  it('n’annonce chaque proposition qu’une fois', () => {
    useAdvisor.getState().bind('D');
    useAdvisor.getState().announce('7223+7226', [{ from: 'agent', text: 'Je vous conseille 7223 et 7226.' }]);
    useAdvisor.getState().announce('7223+7226', [{ from: 'agent', text: 'Je vous conseille 7223 et 7226.' }]);
    expect(useAdvisor.getState().log).toHaveLength(1);
    expect(useAdvisor.getState().announced).toBe('7223+7226');
  });
});
