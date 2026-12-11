import { douglas, ROUGH_FROM, TIMEZONE, type SeaForecast, type UnavailableReason } from '../../services/meteoMarine';

/**
 * Textes de la prévision de mer (pastille, détail, conseiller). Uniquement ce que la prévision contient :
 * aucune valeur par défaut, aucune promesse (« bouge en général moins », jamais « ne bougera pas »).
 */

/** Espace insécable : un nombre et son unité ne sont jamais séparés en fin de ligne. */
export const NBSP = ' ';

export const UNAVAILABLE_TEXT = 'Prévision non disponible';
export const BEYOND_HORIZON_TEXT = 'La prévision de mer sera disponible quelques jours avant le départ';

const oneDecimal = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const twoDecimals = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/**
 * « 1,2 m ». Avec une décimale, sauf si l'arrondi ferait passer la hauteur dans une autre classe de Douglas
 * (1,25 m, peu agitée, s'écrirait « 1,3 m ») : on garde alors deux décimales pour rester cohérent avec l'état annoncé.
 */
export function meters(height: number): string {
  const rounded = Math.round(height * 10) / 10;
  const format = douglas(rounded)?.code === douglas(height)?.code ? oneDecimal : twoDecimals;
  return `${format.format(height)}${NBSP}m`;
}

export const kmh = (speed: number) => `${Math.round(speed)}${NBSP}km/h`;

/** « Mer peu agitée » */
export const seaPhrase = (forecast: SeaForecast) => `Mer ${forecast.sea.label}`;

export const isRough = (forecast: SeaForecast) => forecast.sea.code >= ROUGH_FROM;

/** Texte de la pastille : « Mer peu agitée · vagues 1,2 m · vent 15 km/h ». */
export function chipText(forecast: SeaForecast): string {
  return [seaPhrase(forecast), `vagues ${meters(forecast.wave.value)}`, forecast.wind && `vent ${kmh(forecast.wind.value)}`]
    .filter(Boolean).join(' · ');
}

/**
 * Libellé lu par les lecteurs d'écran : il commence comme le texte affiché (commande vocale « Mer peu agitée »),
 * puis dit d'où vient la valeur et ce que fait le bouton.
 */
export function chipLabel(forecast: SeaForecast): string {
  const wind = forecast.wind ? `, vent jusqu’à ${kmh(forecast.wind.value)}` : ', vent non disponible';
  return `${seaPhrase(forecast)}, vagues jusqu’à ${meters(forecast.wave.value)}${wind}${NBSP}: prévision pour votre traversée. Afficher le détail.`;
}

const SECTORS = ['nord', 'nord-est', 'est', 'sud-est', 'sud', 'sud-ouest', 'ouest', 'nord-ouest'];
/** Direction d'où vient le vent (degrés) → secteur en huit directions : 225° → « sud-ouest ». */
export function sector(degrees: number): string {
  return SECTORS[Math.round((((degrees % 360) + 360) % 360) / 45) % 8];
}

/** Direction d'où vient le vent → « du nord-ouest », « d’est », « d’ouest ». */
export function windFrom(degrees: number): string {
  const s = sector(degrees);
  return /^[eo]/.test(s) ? `d’${s}` : `du ${s}`;
}

/** « 15 °C » (arrondi au degré). */
export const celsius = (t: number) => `${Math.round(t)}${NBSP}°C`;

/**
 * Code de temps de l'OMM (WMO 4677, celui d'Open-Meteo) → libellé court. Les codes absents de la liste
 * d'Open-Meteo restent « Temps non précisé » : jamais un temps deviné.
 */
export function skyLabel(code: number): string {
  if (code === 0) return 'Ciel dégagé';
  if (code === 1) return 'Plutôt dégagé';
  if (code === 2) return 'Partiellement nuageux';
  if (code === 3) return 'Couvert';
  if (code === 45 || code === 48) return 'Brouillard';
  if (code >= 51 && code <= 57) return 'Bruine';
  if (code >= 61 && code <= 67) return 'Pluie';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'Neige';
  if (code >= 80 && code <= 82) return 'Averses';
  if (code >= 95 && code <= 99) return 'Orage';
  return 'Temps non précisé';
}

const LOCAL = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/;
/** Heure murale de la traversée → Date « locale » pour les noms de jour (sans changer de fuseau). */
function localDate(value: string): Date | null {
  const m = LOCAL.exec(value);
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5])) : null;
}

/** « 2026-12-12T17:00 » → « sam. 17 h » (avec le jour) ou « 17 h ». */
export function hourLabel(time: string, withDay: boolean): string {
  const d = localDate(time);
  if (!d) return time;
  const hour = `${d.getHours()}${NBSP}h${d.getMinutes() ? ` ${String(d.getMinutes()).padStart(2, '0')}` : ''}`;
  return withDay ? `${d.toLocaleDateString('fr-FR', { weekday: 'short' })} ${hour}` : hour;
}

/** Jour de la semaine du départ : « samedi ». */
export function weekday(dateDepart: string): string | null {
  return localDate(dateDepart)?.toLocaleDateString('fr-FR', { weekday: 'long' }) ?? null;
}

/** « jeudi 11 décembre à 10 h 54 », à l'heure de Paris (celle de la traversée). */
export function fetchedLabel(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const day = d.toLocaleDateString('fr-FR', { timeZone: TIMEZONE, weekday: 'long', day: 'numeric', month: 'long' });
  const parts = new Intl.DateTimeFormat('fr-FR', { timeZone: TIMEZONE, hour: 'numeric', minute: '2-digit', hourCycle: 'h23' }).formatToParts(d);
  const get = (type: string) => parts.find(p => p.type === type)?.value ?? '';
  return `${day} à ${Number(get('hour'))}${NBSP}h${NBSP}${get('minute')}`;
}

/**
 * Conseil quand la mer prévue est agitée ou pire : on suggère (milieu du navire, loin des bords), on n'impose rien.
 * « Mer agitée prévue samedi : si vous êtes sensible au mal de mer, une cabine au milieu du navire, loin des bords
 * et sur un pont bas, bouge en général moins. »
 */
export function roughAdvice(forecast: SeaForecast, dateDepart: string): string {
  const day = weekday(dateDepart);
  return `Mer ${forecast.sea.label} prévue${day ? ` ${day}` : ' pour votre traversée'}${NBSP}: si vous êtes sensible au mal de mer, `
    + 'une cabine au milieu du navire, loin des bords et sur un pont bas, bouge en général moins.';
}

/**
 * Quand le conseiller parle d'abord de la mer et pose tout de suite « Êtes-vous sensible au mal de mer ? ».
 * - Mer au moins « peu agitée » : degré 3 de l'échelle de Douglas (vagues de 0,5 à 1,25 m, table de l'OMM),
 *   le premier degré où les mouvements du navire se sentent à bord.
 * - Ou vent moyen d'au moins 29 km/h : bas de la force 5 Beaufort (« bonne brise », 29 à 38 km/h),
 *   quand la mer se creuse au large même si les vagues relevées au départ restent petites.
 * Valeurs maximales prévues sur la traversée (trois points, heure par heure), jamais une valeur par défaut.
 */
export const SEASICK_FIRST_DOUGLAS = 3;
export const SEASICK_FIRST_WIND_KMH = 29;

export const seasickFirst = (forecast: SeaForecast) =>
  forecast.sea.code >= SEASICK_FIRST_DOUGLAS || (forecast.wind?.value ?? 0) >= SEASICK_FIRST_WIND_KMH;

/** « La mer sera peu agitée pendant votre traversée : vagues jusqu’à 1,2 m, vent jusqu’à 20 km/h. » */
export function seaIntro(forecast: SeaForecast): string {
  const wind = forecast.wind ? `, vent jusqu’à ${kmh(forecast.wind.value)}` : '';
  return `La mer sera ${forecast.sea.label} pendant votre traversée${NBSP}: vagues jusqu’à ${meters(forecast.wave.value)}${wind}.`;
}

/** Mention sobre quand la mer prévue est calme à peu agitée. */
export function calmNote(forecast: SeaForecast): string {
  return `Prévision pour votre traversée${NBSP}: mer ${forecast.sea.label}, vagues jusqu’à ${meters(forecast.wave.value)}.`;
}

/** Pourquoi la prévision manque (détail de la pastille). */
export const UNAVAILABLE_REASON: Record<UnavailableReason, string> = {
  'unknown-port': 'Les ports de cette traversée ne figurent pas dans la table des ports utilisée pour la prévision de mer.',
  'invalid-dates': 'Les horaires de la traversée fournis par la réservation sont illisibles.',
  past: 'Cette traversée est terminée.',
  offline: 'Vous êtes hors connexion : la prévision sera chargée au retour du réseau.',
  network: 'Le service de prévision Open-Meteo n’a pas pu être joint.',
  timeout: 'Le service de prévision Open-Meteo n’a pas répondu à temps.',
  service: 'Le service de prévision Open-Meteo a refusé la demande.',
  'invalid-response': 'La réponse du service de prévision est illisible : aucune valeur n’est affichée.',
  'no-data': 'Le service de prévision ne fournit pas la hauteur des vagues pour toutes les heures de la traversée.',
};

/** Échecs qu'un nouvel essai peut résoudre. */
export const RETRYABLE: UnavailableReason[] = ['offline', 'network', 'timeout', 'service'];
