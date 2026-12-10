import { beforeEach, describe, expect, it, vi } from 'vitest';
import { configureBooking, useBooking } from '../../src/stores/bookingStore';
import { MockCabinApi } from '../../src/services/api/mockCabinApi';
import type { OutgoingEvent } from '../../src/services/host/bridge';

let events: OutgoingEvent[];
const setup = (scenario: 'normal' | 'conflit' = 'normal') => {
  events = [];
  configureBooking({ api: new MockCabinApi({ scenario, latencyMs: 0 }), emit: e => events.push(e) });
  useBooking.setState({ reservationId: '', status: 'idle', data: null, selected: [], submit: { status: 'idle' }, notice: null, staleSince: null });
};

describe('parcours de réservation (store)', () => {
  beforeEach(() => setup());

  it('charge la réservation et pré-coche les préférences', async () => {
    await useBooking.getState().load('DEMO-PLAN-001');
    const s = useBooking.getState();
    expect(s.status).toBe('ready');
    expect(s.data?.nbCabinesAChoisir).toBe(2);
    expect(s.preferences).toEqual(['family', 'pet']);
  });
  it('limite de sélection : message explicite, pas d’ajout', async () => {
    await useBooking.getState().load('DEMO-PLAN-001');
    const [a, b, c] = useBooking.getState().data!.cabinesDisponibles.map(x => x.numero);
    useBooking.getState().toggle(a);
    useBooking.getState().toggle(b);
    useBooking.getState().toggle(c);
    expect(useBooking.getState().selected).toEqual([a, b]);
    expect(useBooking.getState().notice?.text).toMatch(/déjà choisi 2 cabines/);
    expect(events.filter(e => e.type === 'selection:changed')).toHaveLength(2);
  });
  it('confirmation simulée : signalée comme simulation à l’hôte', async () => {
    await useBooking.getState().load('DEMO-PLAN-001');
    const [a, b] = useBooking.getState().data!.cabinesDisponibles.map(x => x.numero);
    useBooking.getState().toggle(a);
    useBooking.getState().toggle(b);
    await useBooking.getState().confirm();
    const submit = useBooking.getState().submit;
    expect(submit.status).toBe('confirmed');
    if (submit.status === 'confirmed') expect(submit.simulation).toBe(true);
    expect(events.find(e => e.type === 'selection:confirmed')?.payload).toMatchObject({ simulation: true });
  });
  it('409 : la cabine perdue est retirée et les disponibilités rechargées', async () => {
    setup('conflit');
    await useBooking.getState().load('DEMO-PLAN-001');
    useBooking.getState().toggle('7140');
    useBooking.getState().toggle('7141');
    await useBooking.getState().confirm();
    const s = useBooking.getState();
    expect(s.selected).toEqual(['7141']);
    expect(s.data?.cabinesDisponibles.some(c => c.numero === '7140')).toBe(false);
    expect(s.notice?.tone).toBe('error');
  });
  it('hors connexion : aucune confirmation', async () => {
    await useBooking.getState().load('DEMO-PLAN-001');
    const [a, b] = useBooking.getState().data!.cabinesDisponibles.map(x => x.numero);
    useBooking.getState().toggle(a);
    useBooking.getState().toggle(b);
    const spy = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    await useBooking.getState().confirm();
    expect(useBooking.getState().submit.status).toBe('error');
    spy.mockRestore();
  });
});
