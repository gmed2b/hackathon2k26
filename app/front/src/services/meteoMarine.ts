import type { Crossing } from '../types/api';

/**
 * Prévision de l'état de la mer et du vent pour la traversée réservée.
 *
 * Source : Open-Meteo (https://open-meteo.com), API publique et gratuite, sans clé, appelable depuis le
 * navigateur (réponse `access-control-allow-origin: *`, vérifiée le 11/12/2026). Données sous licence
 * CC BY 4.0 : chaque affichage porte un lien vers open-meteo.com (https://open-meteo.com/en/licence).
 *  - Vagues : https://open-meteo.com/en/docs/marine-weather-api : `wave_height` (hauteur significative
 *    moyenne, mer du vent et houle confondues) et `swell_wave_height` (houle seule), en mètres.
 *  - Vent : https://open-meteo.com/en/docs : `wind_speed_10m`, `wind_gusts_10m` (rafale maximale de
 *    l'heure écoulée) et `wind_direction_10m` (direction d'où vient le vent, en degrés), en km/h.
 *  - `timezone=Europe/Paris` : les heures de la réponse sont des heures locales « AAAA-MM-JJTHH:MM », au même
 *    format que la traversée (`dateDepart`, `dateArrivee`). Corse, Sardaigne et Italie sont dans ce fuseau.
 *
 * Règles (front/CLAUDE.md) : aucune valeur inventée ni par défaut. Port non référencé, réseau en panne,
 * réponse illisible, traversée hors de l'horizon de prévision : le résultat le dit, sans aucun chiffre.
 * Vie privée : la requête ne contient que des coordonnées et des heures, jamais l'identifiant de
 * réservation ; elle part sans en-tête Referer (`referrerPolicy: 'no-referrer'`), car l'adresse de la page
 * contient la réservation, et sans cookie (`credentials: 'omit'`). Le service worker du module ne garde
 * pas ces réponses (autre origine) : hors connexion, pas de prévision, plutôt qu'une prévision périmée.
 */

export const MARINE_URL = 'https://marine-api.open-meteo.com/v1/marine';
export const FORECAST_URL = 'https://api.open-meteo.com/v1/forecast';
export const TIMEZONE = 'Europe/Paris';
/**
 * Horizon de l'API de prévision (`forecast_days` ≤ 16, documentation Open-Meteo) : au-delà, elle refuse la
 * requête (« out of allowed range »). Les vagues s'arrêtent plus tôt (`forecast_days` ≤ 8 pour l'API marine) :
 * les heures sans vague sont alors traitées comme « hors horizon », jamais complétées.
 */
export const MAX_FORECAST_DAYS = 16;
export const DEFAULT_TIMEOUT_MS = 8000;

/* ------------------------------------------------------------------ Ports */

export interface Port {
  /** Code UN/LOCODE (pays + lieu), ex. FRTLN. */
  locode: string;
  nom: string;
  /** Coordonnées telles que publiées par UN/LOCODE, en degrés et minutes (ex. « 4307N 00556E »). */
  unlocode: string;
  lat: number;
  lon: number;
  /** Autres noms reconnus dans la réservation (nom italien ou corse). */
  alias: string[];
}

/** « 4307N 00556E » → { lat: 43.1167, lon: 5.9333 } (degrés + minutes / 60). */
export function parseUnlocode(value: string): { lat: number; lon: number } | null {
  const m = /^(\d{2})(\d{2})([NS]) (\d{3})(\d{2})([EW])$/.exec(value);
  if (!m) return null;
  const lat = (Number(m[1]) + Number(m[2]) / 60) * (m[3] === 'S' ? -1 : 1);
  const lon = (Number(m[4]) + Number(m[5]) / 60) * (m[6] === 'W' ? -1 : 1);
  return { lat: Math.round(lat * 1e4) / 1e4, lon: Math.round(lon * 1e4) / 1e4 };
}

/**
 * Ports de la compagnie utiles aux traversées de démonstration (Toulon, Bastia), et quelques autres.
 * Coordonnées : référentiel UN/LOCODE de la CEE-ONU (colonne « Coordinates »), relevées le 11/12/2026 dans
 * sa copie publique https://github.com/datasets/un-locode (fichier data/code-list.csv), le site de l'UNECE
 * refusant les requêtes automatiques. Précision : la minute d'arc (environ 1,8 km) ; c'est la localité, pas
 * le quai. Cela suffit pour une prévision sur une grille de plusieurs kilomètres : Open-Meteo prend la maille
 * de mer la plus proche (`cell_selection=sea`). Les codes TLN et BIA sont aussi ceux des identifiants de
 * traversée du back (« TLN-BIA-2026-12-12 »).
 */
const PORT_TABLE: [locode: string, nom: string, unlocode: string, alias: string[]][] = [
  ['FRTLN', 'Toulon', '4307N 00556E', []],
  ['FRNCE', 'Nice', '4342N 00716E', ['nizza']],
  ['FRBIA', 'Bastia', '4242N 00927E', []],
  ['FRAJA', 'Ajaccio', '4156N 00844E', ['aiacciu']],
  ['FRCLY', 'Calvi', '4234N 00845E', []],
  ['FRILR', 'L’Île-Rousse', '4238N 00856E', ['ile rousse', 'isula rossa', 'isola rossa']],
  ['FRPVO', 'Porto-Vecchio', '4135N 00917E', ['portivechju']],
  ['ITLIV', 'Livourne', '4333N 01019E', ['livorno']],
  ['ITSVN', 'Savone', '4417N 00830E', ['savona']],
  ['ITPTO', 'Porto-Torres', '4050N 00824E', []],
  ['ITGAI', 'Golfo Aranci', '4100N 00937E', []],
];

export const PORTS: Port[] = PORT_TABLE.map(([locode, nom, unlocode, alias]) => ({ locode, nom, unlocode, alias, ...parseUnlocode(unlocode)! }));

const normalize = (text: string) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/[’'`\-_.]/g, ' ').replace(/\s+/g, ' ').trim();

/**
 * Port d'après le nom donné par la réservation (« Toulon », « Livorno »…) ou son code (« TLN », « FRTLN »).
 * Correspondance exacte (accents, casse et tirets mis à part) : « Corte (démonstration) » n'est pas un port.
 */
export function findPort(value: string | undefined | null): Port | null {
  if (!value) return null;
  const key = normalize(value);
  return PORTS.find(p => [p.nom, ...p.alias].some(n => normalize(n) === key)
    || key === p.locode.toLowerCase() || key === p.locode.slice(2).toLowerCase()) ?? null;
}

/* ------------------------------------------------------------------ Échelle de Douglas */

export interface SeaState {
  /** Chiffre du code OMM 3700 (0 à 9). */
  code: number;
  /** Terme français de Météo-France. */
  label: string;
  /** Terme anglais de l'OMM. */
  wmo: string;
  /** Borne haute de la classe, en mètres (incluse) ; Infinity pour la dernière. */
  max: number;
}

/**
 * État de la mer d'après la hauteur des vagues : échelle de Douglas telle que codifiée par l'OMM,
 * table de code 3700 « State of the sea » du Manuel des codes (OMM-N° 306, volume I.1, partie A).
 * Termes et seuils français : Météo-France, « Guide marine », édition d'octobre 2022, tableau « État de la mer »
 * (calme 0 ; ridée 0 à 0,1 m ; belle 0,1 à 0,5 ; peu agitée 0,5 à 1,25 ; agitée 1,25 à 2,5 ; forte 2,5 à 4 ;
 * très forte 4 à 6 ; grosse 6 à 9 ; très grosse 9 à 14 ; énorme > 14 m).
 * Bornes : « In all cases, the exact bounding length or height is included in the lower category »
 * (OMM, foire aux questions, https://community.wmo.int/fr/node/36226 : une mer de 4 m est « rough », forte).
 * Une hauteur égale à un seuil appartient donc à la classe inférieure : 1,25 m → peu agitée, 2,5 m → agitée.
 */
export const DOUGLAS: readonly SeaState[] = [
  { code: 0, label: 'calme', wmo: 'Calm (glassy)', max: 0 },
  { code: 1, label: 'ridée', wmo: 'Calm (rippled)', max: 0.1 },
  { code: 2, label: 'belle', wmo: 'Smooth (wavelets)', max: 0.5 },
  { code: 3, label: 'peu agitée', wmo: 'Slight', max: 1.25 },
  { code: 4, label: 'agitée', wmo: 'Moderate', max: 2.5 },
  { code: 5, label: 'forte', wmo: 'Rough', max: 4 },
  { code: 6, label: 'très forte', wmo: 'Very rough', max: 6 },
  { code: 7, label: 'grosse', wmo: 'High', max: 9 },
  { code: 8, label: 'très grosse', wmo: 'Very high', max: 14 },
  { code: 9, label: 'énorme', wmo: 'Phenomenal', max: Infinity },
];

/** À partir de « agitée » (Douglas 4), le conseiller signale la mer aux passagers sensibles au mal de mer. */
export const ROUGH_FROM = 4;

/** Classe de Douglas d'une hauteur de vagues en mètres ; null si la hauteur n'est pas un nombre positif. */
export function douglas(height: number): SeaState | null {
  if (!Number.isFinite(height) || height < 0) return null;
  return DOUGLAS.find(s => height <= s.max) ?? null;
}

/* ------------------------------------------------------------------ Heures locales */

const LOCAL = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/;

/** Heure murale « AAAA-MM-JJTHH:MM » → millisecondes, l'heure murale étant lue comme UTC (calcul calendaire seul). */
function wall(value: string): number | null {
  const m = LOCAL.exec(value);
  if (!m) return null;
  const ms = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]));
  return Number.isNaN(ms) ? null : ms;
}
const fromWall = (ms: number) => new Date(ms).toISOString().slice(0, 16);
export const addHours = (value: string, hours: number) => fromWall(wall(value)! + hours * 3_600_000);

/** Heure locale de Paris à cet instant, au format de la traversée. */
export function parisWallClock(now: Date): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: TIMEZONE, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(now);
  const get = (type: string) => parts.find(p => p.type === type)?.value ?? '00';
  return `${get('year')}-${get('month')}-${get('day')}T${get('hour')}:${get('minute')}`;
}

export interface CrossingWindow {
  /** Heure pleine du départ (17:30 → 17:00). */
  start: string;
  /** Heure pleine qui suit l'arrivée (07:45 → 08:00). */
  end: string;
}

/** Heures de la traversée, ramenées aux heures pleines qui l'encadrent ; null si les dates sont illisibles. */
export function crossingWindow(crossing: Pick<Crossing, 'dateDepart' | 'dateArrivee'>): CrossingWindow | null {
  const from = wall(crossing.dateDepart);
  const to = wall(crossing.dateArrivee);
  if (from === null || to === null || to <= from || to - from > 72 * 3_600_000) return null;
  const hour = 3_600_000;
  return { start: fromWall(Math.floor(from / hour) * hour), end: fromWall(Math.ceil(to / hour) * hour) };
}

/* ------------------------------------------------------------------ Points de prévision */

export type PointId = 'depart' | 'large' | 'arrivee';

export interface ForecastPoint {
  id: PointId;
  label: string;
  /** Nom court pour les tableaux : le port, ou « Au large ». */
  short: string;
  lat: number;
  lon: number;
}

/**
 * Trois points : le port de départ, le milieu en mer et le port d'arrivée. Le milieu est le point médian
 * à vol d'oiseau des deux ports (moyenne des coordonnées, écart négligeable sur ces distances) : un point
 * d'échantillonnage au large, pas la route du navire, qui n'est pas connue.
 */
export function crossingPoints(from: Port, to: Port): ForecastPoint[] {
  const mid = (a: number, b: number) => Math.round(((a + b) / 2) * 1e4) / 1e4;
  return [
    { id: 'depart', label: `Départ (${from.nom})`, short: from.nom, lat: from.lat, lon: from.lon },
    { id: 'large', label: 'Au large (milieu du trajet)', short: 'Au large', lat: mid(from.lat, to.lat), lon: mid(from.lon, to.lon) },
    { id: 'arrivee', label: `Arrivée (${to.nom})`, short: to.nom, lat: to.lat, lon: to.lon },
  ];
}

const coords = (points: ForecastPoint[]) => ({
  latitude: points.map(p => p.lat).join(','),
  longitude: points.map(p => p.lon).join(','),
});

export const MARINE_VARIABLES = ['wave_height', 'swell_wave_height'] as const;
export const WIND_VARIABLES = ['wind_speed_10m', 'wind_gusts_10m', 'wind_direction_10m'] as const;

/** URL de l'API marine : seulement des coordonnées, des heures et des noms de variables. */
export function marineUrl(points: ForecastPoint[], window: CrossingWindow): string {
  return `${MARINE_URL}?${new URLSearchParams({
    ...coords(points), hourly: MARINE_VARIABLES.join(','), timezone: TIMEZONE,
    start_hour: window.start, end_hour: window.end, cell_selection: 'sea',
  })}`;
}

/** URL de l'API de prévision (vent). `cell_selection=sea` : le vent sur l'eau, là où passe le navire. */
export function windUrl(points: ForecastPoint[], window: CrossingWindow): string {
  return `${FORECAST_URL}?${new URLSearchParams({
    ...coords(points), hourly: WIND_VARIABLES.join(','), wind_speed_unit: 'kmh', timezone: TIMEZONE,
    start_hour: window.start, end_hour: window.end, cell_selection: 'sea',
  })}`;
}

/**
 * Le ciel aux deux ports, à l'heure du départ et à celle de l'arrivée : temps (code OMM), température, jour ou nuit.
 * Une requête à part, sans `cell_selection=sea` : le temps qu'il fait sur le port, là où l'on embarque et débarque.
 * Facultative : si elle échoue, la mer et le vent restent affichés, le ciel n'apparaît pas.
 */
export const SKY_VARIABLES = ['weather_code', 'temperature_2m', 'is_day'] as const;

/** URL du ciel au port de départ et au port d'arrivée (deux points, dans cet ordre). */
export function skyUrl(points: ForecastPoint[], window: CrossingWindow): string {
  return `${FORECAST_URL}?${new URLSearchParams({
    ...coords(points.filter(p => p.id !== 'large')), hourly: SKY_VARIABLES.join(','), timezone: TIMEZONE,
    start_hour: window.start, end_hour: window.end,
  })}`;
}

/* ------------------------------------------------------------------ Résultat */

export interface Peak {
  value: number;
  time: string;
  point: PointId;
}

export interface PointSummary {
  point: ForecastPoint;
  /** Centre de la maille de mer retenue par Open-Meteo pour les vagues (peut être à quelques kilomètres). */
  grid: { lat: number; lon: number } | null;
  wave: number | null;
  swell: number | null;
  wind: number | null;
  gusts: number | null;
}

/** Une heure de la traversée : la valeur la plus forte des trois points (null si aucun ne la fournit). */
export interface HourRow {
  time: string;
  wave: number | null;
  swell: number | null;
  wind: number | null;
  gusts: number | null;
}

/** Le ciel prévu sur un port, à une heure : code de temps de l'OMM (0 ciel dégagé … 99 orage avec grêle). */
export interface SkyAt {
  point: PointId;
  time: string;
  code: number;
  /** Température à 2 m, en °C ; null si le service ne la donne pas. */
  temperature: number | null;
  /** Jour ou nuit à cette heure (soleil ou lune sur l'icône) ; null si inconnu. */
  isDay: boolean | null;
}

export interface SeaForecast {
  from: Port;
  to: Port;
  window: CrossingWindow;
  points: PointSummary[];
  hours: HourRow[];
  /** Hauteur significative des vagues la plus forte, tous points et toutes heures confondus. */
  wave: Peak;
  swell: Peak | null;
  /** Vent moyen le plus fort, avec sa direction au même point et à la même heure ; null si le vent manque. */
  wind: (Peak & { direction: number | null }) | null;
  gusts: Peak | null;
  /** État de la mer (Douglas) pour la hauteur `wave.value`. */
  sea: SeaState;
  /** Le ciel au départ (port de départ, heure du départ) et à l'arrivée (port d'arrivée, heure d'arrivée) ; null si absent. */
  sky: { depart: SkyAt | null; arrivee: SkyAt | null };
  /** Instant de la réception de la prévision (ISO 8601). La réponse d'Open-Meteo ne donne pas l'heure du run du modèle. */
  fetchedAt: string;
}

export type UnavailableReason =
  | 'unknown-port' | 'invalid-dates' | 'past' | 'offline' | 'network' | 'timeout' | 'service' | 'invalid-response' | 'no-data';

export type SeaForecastResult =
  | { status: 'ok'; forecast: SeaForecast }
  | { status: 'beyond-horizon' }
  | { status: 'unavailable'; reason: UnavailableReason };

const unavailable = (reason: UnavailableReason): SeaForecastResult => ({ status: 'unavailable', reason });

/* ------------------------------------------------------------------ Lecture de la réponse */

interface Location {
  lat: number | null;
  lon: number | null;
  time: string[];
  series: Record<string, (number | null)[]>;
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isValue = (v: unknown): v is number | null => v === null || (typeof v === 'number' && Number.isFinite(v));

/** Réponse Open-Meteo (un objet par point, en tableau) → séries par variable ; null si la forme est inattendue. */
function readLocations(body: unknown, count: number, variables: readonly string[]): Location[] | null {
  const list = Array.isArray(body) ? body : [body];
  if (list.length !== count) return null;
  const out: Location[] = [];
  for (const item of list) {
    if (!isObject(item) || !isObject(item.hourly)) return null;
    const time = item.hourly.time;
    if (!Array.isArray(time) || !time.every(t => typeof t === 'string' && LOCAL.test(t))) return null;
    const series: Record<string, (number | null)[]> = {};
    for (const v of variables) {
      const values = item.hourly[v];
      if (!Array.isArray(values) || values.length !== time.length || !values.every(isValue)) return null;
      series[v] = values;
    }
    out.push({
      lat: typeof item.latitude === 'number' ? item.latitude : null,
      lon: typeof item.longitude === 'number' ? item.longitude : null,
      time: time as string[], series,
    });
  }
  return out;
}

const maxOf = (values: (number | null)[]) => {
  const present = values.filter((v): v is number => v !== null);
  return present.length ? Math.max(...present) : null;
};

/**
 * Agrège les réponses Open-Meteo sur la traversée : pour chaque heure de la fenêtre, la valeur la plus forte
 * des trois points ; puis le maximum sur toute la traversée (choix prudent, demandé pour le conseil « mal de mer »).
 * `wind` peut manquer (requête du vent en échec) : la mer est alors qualifiée sans le vent, qui reste « non disponible ».
 * Des heures sans aucune hauteur de vague : la prévision ne couvre pas encore toute la traversée (fin de l'horizon
 * du modèle de vagues) ou le service n'a rien fourni ; on ne complète jamais.
 */
export function aggregateCrossing(input: {
  from: Port; to: Port; points: ForecastPoint[]; window: CrossingWindow;
  marine: unknown; wind: unknown | null; fetchedAt: string; now: string;
  /** Réponse de `skyUrl` (deux points : départ, arrivée) ; null ou absente si la requête a échoué. */
  sky?: unknown | null;
}): SeaForecastResult {
  const { points, window } = input;
  const marine = readLocations(input.marine, points.length, MARINE_VARIABLES);
  if (!marine) return unavailable('invalid-response');
  const wind = input.wind === null ? null : readLocations(input.wind, points.length, WIND_VARIABLES);

  const times = marine[0].time.filter(t => t >= window.start && t <= window.end);
  if (!times.length || marine.some(l => l.time.join() !== marine[0].time.join())) return unavailable('invalid-response');
  const marineIndex = new Map(marine[0].time.map((t, i) => [t, i]));
  const windIndex = wind ? new Map(wind[0].time.map((t, i) => [t, i])) : null;

  const at = (locs: Location[] | null, index: Map<string, number> | null, variable: string, p: number, time: string): number | null => {
    const i = index?.get(time);
    return locs && i !== undefined ? locs[p].series[variable][i] ?? null : null;
  };
  const wave = (p: number, t: string) => at(marine, marineIndex, 'wave_height', p, t);
  const swell = (p: number, t: string) => at(marine, marineIndex, 'swell_wave_height', p, t);
  const speed = (p: number, t: string) => at(wind, windIndex, 'wind_speed_10m', p, t);
  const gust = (p: number, t: string) => at(wind, windIndex, 'wind_gusts_10m', p, t);
  const direction = (p: number, t: string) => at(wind, windIndex, 'wind_direction_10m', p, t);

  // Heures sans aucune vague : hors de l'horizon du modèle (loin du départ) ou donnée absente.
  const missing = times.filter(t => points.every((_, p) => wave(p, t) === null));
  if (missing.length) return missing[0] >= addHours(input.now, 72) ? { status: 'beyond-horizon' } : unavailable('no-data');

  // À valeur égale, la première rencontrée (heure la plus tôt, puis départ → large → arrivée).
  const peak = (get: (p: number, t: string) => number | null): Peak | null => {
    let best: Peak | null = null;
    for (const time of times) {
      for (let p = 0; p < points.length; p++) {
        const value = get(p, time);
        if (value !== null && (best === null || value > best.value)) best = { value, time, point: points[p].id };
      }
    }
    return best;
  };

  const wavePeak = peak(wave)!;
  const sea = douglas(wavePeak.value);
  if (!sea) return unavailable('invalid-response');
  const windPeak = peak(speed);
  const windPoint = windPeak ? points.findIndex(p => p.id === windPeak.point) : -1;

  // Le ciel : port de départ à l'heure pleine du départ, port d'arrivée à l'heure pleine qui suit l'arrivée.
  const sky = input.sky == null ? null : readLocations(input.sky, 2, SKY_VARIABLES);
  const skyAt = (index: 0 | 1, point: PointId, time: string): SkyAt | null => {
    const i = sky ? sky[index].time.indexOf(time) : -1;
    if (!sky || i < 0) return null;
    const code = sky[index].series.weather_code[i];
    if (code === null || !Number.isInteger(code) || code < 0 || code > 99) return null;
    const day = sky[index].series.is_day[i];
    return { point, time, code, temperature: sky[index].series.temperature_2m[i], isDay: day === null ? null : day === 1 };
  };

  return {
    status: 'ok',
    forecast: {
      from: input.from,
      to: input.to,
      window,
      points: points.map((point, p) => ({
        point,
        grid: marine[p].lat !== null && marine[p].lon !== null ? { lat: marine[p].lat!, lon: marine[p].lon! } : null,
        wave: maxOf(times.map(t => wave(p, t))),
        swell: maxOf(times.map(t => swell(p, t))),
        wind: maxOf(times.map(t => speed(p, t))),
        gusts: maxOf(times.map(t => gust(p, t))),
      })),
      hours: times.map(time => ({
        time,
        wave: maxOf(points.map((_, p) => wave(p, time))),
        swell: maxOf(points.map((_, p) => swell(p, time))),
        wind: maxOf(points.map((_, p) => speed(p, time))),
        gusts: maxOf(points.map((_, p) => gust(p, time))),
      })),
      wave: wavePeak,
      swell: peak(swell),
      wind: windPeak ? { ...windPeak, direction: direction(windPoint, windPeak.time) } : null,
      gusts: peak(gust),
      sea,
      sky: { depart: skyAt(0, 'depart', window.start), arrivee: skyAt(1, 'arrivee', window.end) },
      fetchedAt: input.fetchedAt,
    },
  };
}

/* ------------------------------------------------------------------ Appel */

export interface SeaForecastOptions {
  /** `fetch` injectable (tests). Par défaut, celui du navigateur. */
  fetch?: typeof fetch;
  /** Instant de référence (tests). */
  now?: Date;
  /** Délai d'expiration des requêtes (mer, vent, ciel), en millisecondes. */
  timeoutMs?: number;
  /** Annulation par l'appelant (changement de réservation) : la promesse est alors rejetée (AbortError). */
  signal?: AbortSignal;
  /** `navigator.onLine` : false → « hors connexion », sans requête. */
  online?: boolean;
}

type Fetched = { ok: true; body: unknown } | { ok: false; status: number; reason: string | null };

async function getJson(doFetch: typeof fetch, url: string, signal: AbortSignal): Promise<Fetched> {
  // `no-store` : jamais une ancienne prévision resservie par le cache du navigateur.
  const response = await doFetch(url, { signal, referrerPolicy: 'no-referrer', credentials: 'omit', cache: 'no-store' });
  let body: unknown = null;
  try { body = await response.json(); } catch { body = null; }
  if (!response.ok) return { ok: false, status: response.status, reason: isObject(body) && typeof body.reason === 'string' ? body.reason : null };
  return { ok: true, body };
}

/**
 * Prévision de la mer, du vent et du ciel aux ports pour une traversée. Ne lève une erreur que si l'appelant annule (`signal`) ;
 * tout autre échec devient un résultat « indisponible » explicite.
 */
export async function fetchSeaForecast(crossing: Crossing, options: SeaForecastOptions = {}): Promise<SeaForecastResult> {
  const from = findPort(crossing.depart);
  const to = findPort(crossing.arrivee);
  if (!from || !to || from === to) return unavailable('unknown-port');
  const window = crossingWindow(crossing);
  if (!window) return unavailable('invalid-dates');

  const now = parisWallClock(options.now ?? new Date());
  if (window.end <= now) return unavailable('past');
  // Dernier jour accepté par l'API : aujourd'hui + 15 jours (16 jours de prévision, aujourd'hui compris).
  const lastDay = addHours(`${now.slice(0, 10)}T00:00`, (MAX_FORECAST_DAYS - 1) * 24).slice(0, 10);
  if (window.end.slice(0, 10) > lastDay) return { status: 'beyond-horizon' };
  if (options.online === false) return unavailable('offline');

  const doFetch = options.fetch ?? globalThis.fetch?.bind(globalThis);
  if (!doFetch) return unavailable('network');
  const points = crossingPoints(from, to);
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; controller.abort(); }, options.timeoutMs ?? DEFAULT_TIMEOUT_MS);
  const cancel = () => controller.abort();
  if (options.signal?.aborted) controller.abort();
  options.signal?.addEventListener('abort', cancel);
  try {
    const [marine, wind, sky] = await Promise.allSettled([
      getJson(doFetch, marineUrl(points, window), controller.signal),
      getJson(doFetch, windUrl(points, window), controller.signal),
      getJson(doFetch, skyUrl(points, window), controller.signal),
    ]);
    if (options.signal?.aborted) throw new DOMException('Prévision annulée', 'AbortError');
    if (marine.status === 'rejected') return unavailable(timedOut ? 'timeout' : 'network');
    if (!marine.value.ok) {
      // Requête refusée pour des heures trop lointaines : hors horizon (la traversée passée est déjà écartée).
      return marine.value.status === 400 && /out of allowed range/i.test(marine.value.reason ?? '')
        ? { status: 'beyond-horizon' } : unavailable('service');
    }
    return aggregateCrossing({
      from, to, points, window, now,
      marine: marine.value.body,
      wind: wind.status === 'fulfilled' && wind.value.ok ? wind.value.body : null,
      sky: sky.status === 'fulfilled' && sky.value.ok ? sky.value.body : null,
      fetchedAt: (options.now ?? new Date()).toISOString(),
    });
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener('abort', cancel);
  }
}
