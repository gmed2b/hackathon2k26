import { describe, expect, it, vi } from 'vitest';
import { HttpCabinApi } from '../../src/services/api/httpCabinApi';
import { isReservationCabins, normalizeReservation } from '../../src/services/api/validate';
import { bookedCabinsLabel, crossingInfo, knownFacts, vehicleLabel } from '../../src/features/booking/reservationInfo';

/** Réponse de GET /reservation/FAMILLE-001/cabines telle que la renvoie le backend de l'équipe (version 0.4), abrégée. */
const cabin = (numero: string, pont: number) => ({
  source: 'reel', aVerifier: ['position', 'type'], champsFictifs: ['capacite'], numero, pont, type: 'exterieure', capacite: 4,
  accessiblePMR: false, animauxAcceptes: false, serrureConnectee: true, x: 23.21, y: 844.17, largeur: 34.55, hauteur: 26.69, forme: 'encoche', sectionPlan: 'centre',
});
const backend = (chosen: unknown[] = []) => ({
  reservationId: 'FAMILLE-001', navire: 'Mega Serena', passagers: { adultes: 2, enfants: 2, animaux: 0, mobiliteReduite: false },
  nbCabinesAChoisir: 1, cabinesDisponibles: [cabin('1152', 11), cabin('7233', 7)], cabinesChoisies: chosen,
  categorie: 'exterieure', placesParCabine: 4, source: 'fictif',
  traversee: { source: 'reel', aVerifier: [], champsFictifs: ['navire'], id: 'TLN-BIA-2026-12-12', navireCode: 'MSE', depart: 'Toulon', arrivee: 'Bastia', dateDepart: '2026-12-12T17:00', dateArrivee: '2026-12-13T09:00' },
});

describe('réponses du backend de l’équipe', () => {
  it('accepte les ajouts au contrat et les garde', () => {
    const raw = backend();
    expect(isReservationCabins(raw)).toBe(true);
    const r = normalizeReservation(raw as never);
    expect([r.categorie, r.placesParCabine, r.source, r.traversee?.depart]).toEqual(['exterieure', 4, 'fictif', 'Toulon']);
    expect(r.vehicule).toBeUndefined();
  });
  it('cabinesChoisies en objets Cabine (backend) ou en numéros (exemple fourni) → numéros', () => {
    expect(normalizeReservation(backend([cabin('7233', 7)]) as never).cabinesChoisies).toEqual(['7233']);
    expect(normalizeReservation(backend(['7233']) as never).cabinesChoisies).toEqual(['7233']);
  });
  it('une cabine déjà choisie absente des disponibles reste affichable', () => {
    const r = normalizeReservation(backend([cabin('8101', 8)]) as never);
    expect(r.cabinesDisponibles.map(c => c.numero)).toEqual(['1152', '7233', '8101']);
  });
  it('HttpCabinApi normalise la réponse du GET', async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify(backend([cabin('7233', 7)])), { status: 200 }));
    const r = await new HttpCabinApi('http://127.0.0.1:8000', { fetchImpl: fetchImpl as unknown as typeof fetch }).getCabins('FAMILLE-001');
    expect(r.cabinesChoisies).toEqual(['7233']);
  });
  it('refuse une réponse dont un champ du contrat manque', () => {
    const { nbCabinesAChoisir: _omit, ...rest } = backend();
    expect(isReservationCabins(rest)).toBe(false);
  });
});

describe('ce que la réservation dit déjà', () => {
  const r = normalizeReservation(backend() as never);
  it('traversée : date, heures, nuit à bord', () => {
    const c = crossingInfo(r.traversee!);
    expect([c.route, c.date, c.departure, c.arrival, c.arrivalDay, c.overnight, c.duration])
      .toEqual(['Toulon → Bastia', 'Samedi 12 décembre 2026', '17:00', '9:00', 'le lendemain', true, '16 h']);
  });
  it('cabines réservées et faits connus, sans rien inventer', () => {
    expect(bookedCabinsLabel(r)).toBe('1 cabine avec hublot, 4 places');
    expect(knownFacts(r).map(f => f.label)).toEqual(['2 adultes, 2 enfants', 'Nuit à bord · 16 h', '1 cabine avec hublot, 4 places']);
    // Le contrat de base ne donne ni trajet ni catégorie : rien n'est affiché à leur place.
    const bare = { ...r, traversee: undefined, categorie: undefined };
    expect(knownFacts(bare).map(f => f.label)).toEqual(['2 adultes, 2 enfants']);
  });
  it('véhicule : affiché seulement s’il est fourni', () => {
    expect([vehicleLabel(undefined), vehicleLabel(null), vehicleLabel('voiture')]).toEqual([null, 'Sans véhicule', 'Voiture']);
  });
});
