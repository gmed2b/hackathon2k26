import { describe, expect, it, vi } from 'vitest';
import { MockCabinApi } from '../../src/services/api/mockCabinApi';
import { HttpCabinApi } from '../../src/services/api/httpCabinApi';
import { CabinApiError, userMessage } from '../../src/services/api/errors';
import exemple from '../../src/data/mock/exemple-api-cabines.json';

const api = (scenario?: 'normal' | 'conflit' | 'erreur-reseau') => new MockCabinApi({ scenario, latencyMs: 0 });
const error = async (p: Promise<unknown>) => {
  try { await p; } catch (e) { return e as CabinApiError; }
  throw new Error('une erreur était attendue');
};

describe('API simulée (contrat du hackathon)', () => {
  it('GET renvoie exactement l’exemple fourni pour EXEMPLE-001', async () => {
    expect(await api().getCabins('EXEMPLE-001')).toEqual(exemple['1_consulter_les_cabines'].reponse);
  });
  it('404 RESERVATION_INCONNUE', async () => {
    const e = await error(api().getCabins('INCONNUE'));
    expect([e.status, e.code]).toEqual([404, 'RESERVATION_INCONNUE']);
  });
  it('400 nombre incorrect et doublon, 409 indisponible', async () => {
    expect((await error(api().chooseCabins('EXEMPLE-001', ['7012']))).code).toBe('NOMBRE_CABINES_INCORRECT');
    expect((await error(api().chooseCabins('EXEMPLE-001', ['7012', '7012']))).code).toBe('CABINE_EN_DOUBLE');
    const e = await error(api().chooseCabins('EXEMPLE-001', ['7012', '9999']));
    expect([e.status, e.isConflict, e.cabins]).toEqual([409, true, ['9999']]);
  });
  it('POST valide : statut CONFIRMEE, jamais présenté comme réservation réelle', async () => {
    const a = api();
    const r = await a.chooseCabins('EXEMPLE-001', ['7012', '8014']);
    expect(r.statut).toBe('CONFIRMEE');
    expect(r.cabinesChoisies.map(c => c.numero)).toEqual(['7012', '8014']);
    expect(a.confirmsRealReservation).toBe(false);
  });
  it('scénario conflit : 409 une fois, la cabine disparaît des disponibilités', async () => {
    const a = api('conflit');
    const e = await error(a.chooseCabins('DEMO-PLAN-001', ['7140', '7141']));
    expect(e.status).toBe(409);
    const after = await a.getCabins('DEMO-PLAN-001');
    expect(after.cabinesDisponibles.some(c => c.numero === '7140')).toBe(false);
  });
  it('scénario erreur réseau', async () => {
    const e = await error(api('erreur-reseau').getCabins('DEMO-PLAN-001'));
    expect(e.kind).toBe('network');
    expect(userMessage(e)).toMatch(/ne répond pas/);
  });
});

describe('adaptateur HTTP', () => {
  const ok = (body: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }));

  it('appelle GET /reservation/:id/cabines et valide le format', async () => {
    const fetchImpl = vi.fn(() => ok(exemple['1_consulter_les_cabines'].reponse));
    const a = new HttpCabinApi('https://api.example.test/', { fetchImpl: fetchImpl as unknown as typeof fetch });
    await a.getCabins('EXEMPLE-001');
    expect(fetchImpl).toHaveBeenCalledWith('https://api.example.test/reservation/EXEMPLE-001/cabines', expect.objectContaining({ method: 'GET', credentials: 'same-origin' }));
  });
  it('POST envoie { cabinesChoisies } et lit le corps d’erreur 409', async () => {
    const fetchImpl = vi.fn(() => ok({ erreur: { code: 'CABINE_INDISPONIBLE', message: 'x', details: { cabines: ['7015'] } } }, 409));
    const a = new HttpCabinApi('https://api.example.test', { fetchImpl: fetchImpl as unknown as typeof fetch });
    const e = await error(a.chooseCabins('EXEMPLE-001', ['7012', '7015']));
    expect(e.isConflict).toBe(true);
    expect(e.cabins).toEqual(['7015']);
    const init = (fetchImpl.mock.calls[0] as unknown as [string, RequestInit])[1];
    expect(JSON.parse(String(init.body))).toEqual({ cabinesChoisies: ['7012', '7015'] });
  });
  it('rejette une réponse hors contrat et un identifiant dangereux', async () => {
    const a = new HttpCabinApi('https://api.example.test', { fetchImpl: (() => ok({ foo: 1 })) as unknown as typeof fetch });
    expect((await error(a.getCabins('EXEMPLE-001'))).kind).toBe('format');
    expect((await error(a.getCabins('../admin'))).status).toBe(404);
  });
  it('erreur réseau', async () => {
    const a = new HttpCabinApi('https://api.example.test', { fetchImpl: (() => Promise.reject(new TypeError('Failed to fetch'))) as unknown as typeof fetch });
    expect(['network', 'offline']).toContain((await error(a.getCabins('EXEMPLE-001'))).kind);
  });
});
