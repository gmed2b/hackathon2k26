import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DOUGLAS, ROUGH_FROM, crossingPoints, crossingWindow, douglas, fetchSeaForecast, findPort, marineUrl, parseUnlocode, skyUrl, windUrl,
  type SeaForecast, type SeaForecastResult,
} from '../../src/services/meteoMarine';
import {
  celsius, chipLabel, chipText, hourLabel, isRough, meters, roughAdvice, sector, seaIntro, seasickFirst, skyLabel, windFrom,
  NBSP, SEASICK_FIRST_DOUGLAS, SEASICK_FIRST_WIND_KMH,
} from '../../src/features/booking/seaForecastText';
import { preferMidship } from '../../src/features/booking/advisor/seaAdvice';
import { preferencesFrom } from '../../src/features/booking/advisor/questions';
import { useAdvisor } from '../../src/stores/advisorStore';
import { configureSeaForecast, useSeaForecastStore } from '../../src/stores/seaForecastStore';
import type { Crossing } from '../../src/types/api';
// Réponses RÉELLES d'Open-Meteo, ENREGISTRÉES le 11/12/2026 par scripts/meteo-traversee.ts (voir `_description`).
import recorded from './fixtures/open-meteo-toulon-bastia-2026-12-12.json';
// Le ciel aux deux ports, réponse RÉELLE enregistrée le 11/12/2026 (requête `skyUrl`).
import recordedSky from './fixtures/open-meteo-ciel-toulon-bastia-2026-12-12.json';

const TLN_BIA: Crossing = { id: 'TLN-BIA-2026-12-12', depart: 'Toulon', arrivee: 'Bastia', dateDepart: '2026-12-12T17:00', dateArrivee: '2026-12-13T09:00' };
/** Instant de l'enregistrement : la traversée est alors dans l'horizon de prévision. */
const RECORDED_AT = new Date(recorded._enregistre_le);
const [MARINE, WIND] = recorded.requetes;

/** Forme d'un point de la réponse Open-Meteo (une série par variable horaire). */
type Body = { latitude: number; longitude: number; hourly: { time: string[]; [variable: string]: (string | number | null)[] } }[];
const MARINE_BODY = MARINE.body as unknown as Body;
const WIND_BODY = WIND.body as unknown as Body;
const SKY = recordedSky.requete;
const SKY_BODY = SKY.body as unknown as Body;
const clone = (body: Body): Body => JSON.parse(JSON.stringify(body));
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

/** `fetch` injecté : renvoie la réponse enregistrée de l'API marine, du ciel ou du vent selon l'URL. */
function replay(marine: unknown = MARINE_BODY, wind: unknown = WIND_BODY, status = { marine: 200, wind: 200 }, sky: unknown = SKY_BODY) {
  return vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.startsWith('https://marine-api.')) return json(marine, status.marine);
    if (url.includes('hourly=weather_code')) return json(sky);
    return json(wind, status.wind);
  });
}

const ok = (result: SeaForecastResult): SeaForecast => {
  if (result.status !== 'ok') throw new Error(`prévision attendue, obtenu ${JSON.stringify(result)}`);
  return result.forecast;
};

describe('échelle de Douglas (OMM, code 3700 ; termes Météo-France)', () => {
  it('donne les dix classes, de calme à énorme', () => {
    expect(DOUGLAS.map(s => s.label)).toEqual(['calme', 'ridée', 'belle', 'peu agitée', 'agitée', 'forte', 'très forte', 'grosse', 'très grosse', 'énorme']);
    expect(DOUGLAS.map(s => s.code)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });

  it('range une hauteur égale à un seuil dans la classe inférieure', () => {
    const cases: [number, string][] = [
      [0, 'calme'], [0.05, 'ridée'], [0.1, 'ridée'], [0.11, 'belle'], [0.5, 'belle'], [0.51, 'peu agitée'],
      [1.25, 'peu agitée'], [1.26, 'agitée'], [2.5, 'agitée'], [2.51, 'forte'],
      // Exemple de l'OMM : « a sea of four meters is described as rough ».
      [4, 'forte'], [4.01, 'très forte'], [6, 'très forte'], [6.01, 'grosse'], [9, 'grosse'], [9.01, 'très grosse'],
      [14, 'très grosse'], [14.01, 'énorme'], [20, 'énorme'],
    ];
    for (const [height, label] of cases) expect(douglas(height)?.label, `${height} m`).toBe(label);
  });

  it('refuse une hauteur absente ou négative (aucune classe par défaut)', () => {
    expect(douglas(-0.1)).toBeNull();
    expect(douglas(Number.NaN)).toBeNull();
    expect(douglas(Number.POSITIVE_INFINITY)).toBeNull();
  });

  it('signale la mer à partir de « agitée »', () => {
    expect(ROUGH_FROM).toBe(4);
    expect(douglas(1.25)!.code >= ROUGH_FROM).toBe(false);
    expect(douglas(1.26)!.code >= ROUGH_FROM).toBe(true);
  });
});

describe('ports et fenêtre de la traversée', () => {
  it('lit les coordonnées UN/LOCODE (degrés et minutes)', () => {
    expect(parseUnlocode('4307N 00556E')).toEqual({ lat: 43.1167, lon: 5.9333 });
    expect(parseUnlocode('4242N 00927E')).toEqual({ lat: 42.7, lon: 9.45 });
    expect(parseUnlocode('42.7, 9.45')).toBeNull();
  });

  it('reconnaît les ports par leur nom, leur nom italien ou leur code, et rien d’autre', () => {
    expect(findPort('Toulon')?.locode).toBe('FRTLN');
    expect(findPort('BASTIA')?.locode).toBe('FRBIA');
    expect(findPort('Livorno')?.nom).toBe('Livourne');
    expect(findPort('l’ile-rousse')?.locode).toBe('FRILR');
    expect(findPort('Porto Torres')?.locode).toBe('ITPTO');
    expect(findPort('TLN')?.nom).toBe('Toulon');
    expect(findPort('FRBIA')?.nom).toBe('Bastia');
    expect(findPort('Corte (démonstration)')).toBeNull();
    expect(findPort('')).toBeNull();
  });

  it('encadre la traversée par des heures pleines', () => {
    expect(crossingWindow(TLN_BIA)).toEqual({ start: '2026-12-12T17:00', end: '2026-12-13T09:00' });
    expect(crossingWindow({ dateDepart: '2026-12-11T19:30', dateArrivee: '2026-12-12T07:45' })).toEqual({ start: '2026-12-11T19:00', end: '2026-12-12T08:00' });
    expect(crossingWindow({ dateDepart: 'demain', dateArrivee: '2026-12-12T07:45' })).toBeNull();
    expect(crossingWindow({ dateDepart: '2026-12-12T09:00', dateArrivee: '2026-12-12T08:00' })).toBeNull();
  });

  it('n’envoie que des coordonnées, des heures et des noms de variables', () => {
    const points = crossingPoints(findPort('Toulon')!, findPort('Bastia')!);
    expect(points.map(p => p.id)).toEqual(['depart', 'large', 'arrivee']);
    for (const url of [marineUrl(points, crossingWindow(TLN_BIA)!), windUrl(points, crossingWindow(TLN_BIA)!)]) {
      const params = new URL(url).searchParams;
      expect([...params.keys()].sort()).toEqual(expect.arrayContaining(['latitude', 'longitude', 'hourly', 'timezone', 'start_hour', 'end_hour', 'cell_selection']));
      expect(params.get('timezone')).toBe('Europe/Paris');
      expect(url).not.toMatch(/reservation|TLN-BIA|FAMILLE/i);
    }
    // La réponse enregistrée a été obtenue avec exactement ces URL.
    expect(marineUrl(points, crossingWindow(TLN_BIA)!)).toBe(MARINE.url);
    expect(windUrl(points, crossingWindow(TLN_BIA)!)).toBe(WIND.url);
  });
});

describe('agrégation sur la traversée (réponse Open-Meteo enregistrée)', () => {
  it('garde le maximum des vagues et du vent sur les trois points et toutes les heures', async () => {
    const fetch = replay();
    const f = ok(await fetchSeaForecast(TLN_BIA, { fetch, now: RECORDED_AT }));

    expect(fetch).toHaveBeenCalledTimes(3);
    for (const [, init] of fetch.mock.calls as unknown as [string, RequestInit][]) {
      expect(init).toMatchObject({ referrerPolicy: 'no-referrer', credentials: 'omit', cache: 'no-store' });
    }
    expect(f.sea.label).toBe('peu agitée');
    expect(f.wave).toEqual({ value: 1.16, time: '2026-12-12T17:00', point: 'large' });
    expect(f.swell).toEqual({ value: 0.92, time: '2026-12-12T17:00', point: 'large' });
    expect(f.wind).toEqual({ value: 19.5, time: '2026-12-13T09:00', point: 'depart', direction: 293 });
    expect(f.gusts).toEqual({ value: 24.8, time: '2026-12-13T09:00', point: 'depart' });
    expect(f.hours).toHaveLength(17);
    expect(f.hours[0]).toEqual({ time: '2026-12-12T17:00', wave: 1.16, swell: 0.92, wind: 8.1, gusts: 14 });
    expect(f.points.map(p => [p.point.id, p.wave, p.wind])).toEqual([['depart', 0.68, 19.5], ['large', 1.16, 14.5], ['arrivee', 0.26, 9.7]]);
    expect(f.fetchedAt).toBe(RECORDED_AT.toISOString());
  });

  it('donne le ciel au port de départ et au port d’arrivée, et s’en passe si la requête échoue', async () => {
    const points = crossingPoints(findPort('Toulon')!, findPort('Bastia')!);
    expect(skyUrl(points, crossingWindow(TLN_BIA)!)).toBe(SKY.url);
    expect(new URL(SKY.url).searchParams.get('latitude')).toBe('43.1167,42.7'); // deux ports, pas le point au large
    const f = ok(await fetchSeaForecast(TLN_BIA, { fetch: replay(), now: RECORDED_AT }));
    expect(f.sky.depart).toEqual({ point: 'depart', time: '2026-12-12T17:00', code: 0, temperature: 15.3, isDay: true });
    expect(f.sky.arrivee).toEqual({ point: 'arrivee', time: '2026-12-13T09:00', code: 1, temperature: 10.2, isDay: true });
    expect([skyLabel(0), skyLabel(1), skyLabel(3), skyLabel(63), skyLabel(95)]).toEqual(['Ciel dégagé', 'Plutôt dégagé', 'Couvert', 'Pluie', 'Orage']);
    expect(celsius(15.3)).toBe(`15${NBSP}°C`);
    expect([windFrom(293), windFrom(90), windFrom(180), windFrom(270)]).toEqual(['du nord-ouest', 'd’est', 'du sud', 'd’ouest']);

    const failed = ok(await fetchSeaForecast(TLN_BIA, { fetch: replay(MARINE_BODY, WIND_BODY, undefined, { error: true }), now: RECORDED_AT }));
    expect(failed.sky).toEqual({ depart: null, arrivee: null });
    expect(failed.sea.label).toBe('peu agitée');
  });

  it('écrit la pastille en français, sans arrondi trompeur', async () => {
    const f = ok(await fetchSeaForecast(TLN_BIA, { fetch: replay(), now: RECORDED_AT }));
    expect(chipText(f)).toBe(`Mer peu agitée · vagues 1,2${NBSP}m · vent 20${NBSP}km/h`);
    expect(chipLabel(f)).toMatch(/^Mer peu agitée, vagues jusqu’à 1,2/);
    expect(isRough(f)).toBe(false);
    expect(meters(1.25)).toBe(`1,25${NBSP}m`); // « 1,3 m » contredirait « peu agitée »
    expect(meters(0.8)).toBe(`0,8${NBSP}m`);
    expect(sector(290)).toBe('ouest');
    expect(sector(293)).toBe('nord-ouest'); // secteur nord-ouest : 292,5° à 337,5°
    expect(sector(225)).toBe('sud-ouest');
    expect(sector(355)).toBe('nord');
    expect(hourLabel('2026-12-12T17:00', true)).toBe(`sam. 17${NBSP}h`);
  });

  it('conseille le milieu du navire quand la mer prévue est agitée', async () => {
    const marine = clone(MARINE_BODY);
    marine[1].hourly.wave_height[3] = 1.8; // valeur modifiée pour le test : mer agitée au large à 20 h
    const f = ok(await fetchSeaForecast(TLN_BIA, { fetch: replay(marine), now: RECORDED_AT }));
    expect(f.sea.label).toBe('agitée');
    expect(isRough(f)).toBe(true);
    expect(roughAdvice(f, TLN_BIA.dateDepart)).toBe(
      `Mer agitée prévue samedi${NBSP}: si vous êtes sensible au mal de mer, une cabine au milieu du navire, loin des bords et sur un pont bas, bouge en général moins.`);
  });

  it('mer peu agitée prévue (réponse réelle) : le conseiller commence par la mer et le mal de mer', async () => {
    const f = ok(await fetchSeaForecast(TLN_BIA, { fetch: replay(), now: RECORDED_AT }));
    expect(seasickFirst(f)).toBe(true);
    expect(seaIntro(f)).toBe(`La mer sera peu agitée pendant votre traversée${NBSP}: vagues jusqu’à 1,2${NBSP}m, vent jusqu’à 20${NBSP}km/h.`);
  });

  it('seuils du mal de mer en premier : Douglas 3 (peu agitée) ou vent moyen de 29 km/h (force 5 Beaufort)', async () => {
    expect([SEASICK_FIRST_DOUGLAS, SEASICK_FIRST_WIND_KMH]).toEqual([3, 29]);
    const f = ok(await fetchSeaForecast(TLN_BIA, { fetch: replay(), now: RECORDED_AT }));
    // Mêmes réponses, valeurs modifiées pour le test : mer belle, puis vent au seuil, puis sans vent.
    const belle = { ...f, sea: { ...f.sea, code: 2, label: 'belle' } };
    expect(seasickFirst(belle)).toBe(false);
    expect(seasickFirst({ ...belle, wind: { ...f.wind!, value: 28.9 } })).toBe(false);
    expect(seasickFirst({ ...belle, wind: { ...f.wind!, value: 29 } })).toBe(true);
    expect(seasickFirst({ ...belle, wind: null })).toBe(false);
    expect(seaIntro({ ...f, wind: null })).toBe(`La mer sera peu agitée pendant votre traversée${NBSP}: vagues jusqu’à 1,2${NBSP}m.`);
  });

  it('qualifie la mer sans le vent si seule la requête du vent échoue', async () => {
    const f = ok(await fetchSeaForecast(TLN_BIA, { fetch: replay(MARINE_BODY, { error: true, reason: 'panne' }, { marine: 200, wind: 500 }), now: RECORDED_AT }));
    expect(f.wind).toBeNull();
    expect(f.gusts).toBeNull();
    expect(chipText(f)).toBe(`Mer peu agitée · vagues 1,2${NBSP}m`);
  });
});

describe('prévision indisponible : jamais de valeur', () => {
  it('port absent de la table (traversée de démonstration de la fac)', async () => {
    const fetch = replay();
    const result = await fetchSeaForecast({ ...TLN_BIA, depart: 'Corte (démonstration)', arrivee: 'Corte (démonstration)' }, { fetch, now: RECORDED_AT });
    expect(result).toEqual({ status: 'unavailable', reason: 'unknown-port' });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('hors connexion : aucune requête', async () => {
    const fetch = replay();
    expect(await fetchSeaForecast(TLN_BIA, { fetch, now: RECORDED_AT, online: false })).toEqual({ status: 'unavailable', reason: 'offline' });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('réseau en panne, délai dépassé, erreur du service, réponse illisible', async () => {
    const down = vi.fn(async () => { throw new TypeError('Failed to fetch'); });
    expect(await fetchSeaForecast(TLN_BIA, { fetch: down, now: RECORDED_AT })).toEqual({ status: 'unavailable', reason: 'network' });

    const hanging = vi.fn((_: RequestInfo | URL, init?: RequestInit) => new Promise<Response>((_, reject) => {
      init?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
    }));
    expect(await fetchSeaForecast(TLN_BIA, { fetch: hanging, now: RECORDED_AT, timeoutMs: 10 })).toEqual({ status: 'unavailable', reason: 'timeout' });

    expect(await fetchSeaForecast(TLN_BIA, { fetch: replay({ error: true, reason: 'panne' }, WIND_BODY, { marine: 502, wind: 200 }), now: RECORDED_AT }))
      .toEqual({ status: 'unavailable', reason: 'service' });

    expect(await fetchSeaForecast(TLN_BIA, { fetch: replay({ hourly: {} }), now: RECORDED_AT })).toEqual({ status: 'unavailable', reason: 'invalid-response' });
  });

  it('traversée déjà terminée', async () => {
    const fetch = replay();
    expect(await fetchSeaForecast(TLN_BIA, { fetch, now: new Date('2026-12-14T12:00:00Z') })).toEqual({ status: 'unavailable', reason: 'past' });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('vagues absentes à quelques heures du départ : indisponible, pas hors horizon', async () => {
    const marine = clone(MARINE_BODY);
    for (const point of marine) point.hourly.wave_height = point.hourly.wave_height.map(() => null);
    expect(await fetchSeaForecast(TLN_BIA, { fetch: replay(marine), now: RECORDED_AT })).toEqual({ status: 'unavailable', reason: 'no-data' });
  });

  it('l’annulation par l’appelant rejette la promesse (rien n’est affiché)', async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(fetchSeaForecast(TLN_BIA, { fetch: replay(), now: RECORDED_AT, signal: controller.signal })).rejects.toThrow();
  });
});

describe('traversée au-delà de l’horizon de prévision', () => {
  /** La réponse enregistrée, décalée de `days` jours (heures seulement) : forme réelle, dates de test. */
  const shifted = (body: Body, days: number): Body => {
    const copy = clone(body);
    for (const point of copy) {
      point.hourly.time = point.hourly.time.map(t => {
        const d = new Date(`${t}:00Z`);
        d.setUTCDate(d.getUTCDate() + days);
        return d.toISOString().slice(0, 16);
      });
    }
    return copy;
  };
  const later = (days: number): Crossing => ({ ...TLN_BIA, dateDepart: shifted(MARINE_BODY, days)[0].hourly.time[0], dateArrivee: shifted(MARINE_BODY, days)[0].hourly.time[16] });

  it('plus de 16 jours avant : aucune requête', async () => {
    const fetch = replay();
    const result = await fetchSeaForecast({ ...TLN_BIA, dateDepart: '2027-01-15T17:00', dateArrivee: '2027-01-16T09:00' }, { fetch, now: RECORDED_AT });
    expect(result).toEqual({ status: 'beyond-horizon' });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('requête refusée par l’API (« out of allowed range »)', async () => {
    const refusal = { error: true, reason: 'Parameter \'start_hour\' is out of allowed range from 1940-01-01 to 2026-12-26' };
    expect(await fetchSeaForecast(TLN_BIA, { fetch: replay(refusal, refusal, { marine: 400, wind: 400 }), now: RECORDED_AT })).toEqual({ status: 'beyond-horizon' });
  });

  it('vagues pas encore prévues (fin de l’horizon du modèle de vagues)', async () => {
    const marine = shifted(MARINE_BODY, 9);
    for (const point of marine) point.hourly.wave_height = point.hourly.wave_height.map(() => null);
    expect(await fetchSeaForecast(later(9), { fetch: replay(marine, shifted(WIND_BODY, 9)), now: RECORDED_AT })).toEqual({ status: 'beyond-horizon' });
  });

  it('prévision qui s’arrête en cours de traversée : hors horizon, pas de maximum partiel', async () => {
    const marine = shifted(MARINE_BODY, 7);
    for (const point of marine) point.hourly.wave_height = point.hourly.wave_height.map((v, i) => (i >= 7 ? null : v));
    expect(await fetchSeaForecast(later(7), { fetch: replay(marine, shifted(WIND_BODY, 7)), now: RECORDED_AT })).toEqual({ status: 'beyond-horizon' });
  });
});

describe('lien avec le conseiller', () => {
  const ctx = {
    passengers: { adultes: 2, enfants: 0, animaux: 0, mobiliteReduite: false }, required: 1, services: [],
    cabins: [{ numero: '7101', pont: 7, type: 'interieure', capacite: 2, accessiblePMR: false, animauxAcceptes: false, serrureConnectee: false }],
  };
  beforeEach(() => useAdvisor.getState().bind(`test-${Math.random()}`));

  it('« Privilégier le milieu du navire » active le critère mal de mer, sans toucher aux autres réponses', () => {
    useAdvisor.getState().answer('pet', ['non'], []);
    expect(preferencesFrom(useAdvisor.getState().answers)).not.toContain('motion');
    preferMidship(ctx);
    const { answers, log } = useAdvisor.getState();
    expect(answers).toEqual({ pet: ['non'], seasick: ['oui'] });
    expect(preferencesFrom(answers)).toContain('motion');
    expect(log.map(e => e.from)).toEqual(['user', 'agent']);
  });
});

describe('store : une requête par traversée', () => {
  it('partage la prévision entre la pastille et le conseiller', async () => {
    const fetch = replay();
    configureSeaForecast({ fetch });
    const { ensure } = useSeaForecastStore.getState();
    ensure(TLN_BIA);
    ensure(TLN_BIA);
    expect(useSeaForecastStore.getState().entry).toEqual({ status: 'loading' });
    await vi.waitFor(() => expect(useSeaForecastStore.getState().entry?.status).not.toBe('loading'));
    // Trois requêtes (vagues, vent, ciel), pas six. La date réelle du test décide de « ok », « hors horizon » ou « terminée ».
    expect(fetch.mock.calls.length).toBeLessThanOrEqual(3);
    configureSeaForecast({});
  });
});
