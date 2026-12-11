/**
 * Configuration d'exécution lue dans l'URL. Routes proposées (non officielles) :
 *   /booking?reservationId=EXEMPLE-001&embedded=true
 *   /navigation?embedded=true
 *   /explore?embedded=true
 * Les mêmes routes fonctionnent en hash (#/booking) pour un hébergement statique sans réécriture.
 */
import { moduleDirectory } from './paths';
import { backendUrl } from '../services/api';

export type Route = 'home' | 'booking' | 'navigation' | 'explore';
export const ROUTES: Route[] = ['home', 'booking', 'navigation', 'explore'];

export interface Runtime {
  route: Route;
  embedded: boolean;
  reservationId: string;
  /** `?ship=` : force un navire (débogage). Sans lui, le navire est celui de la réservation. */
  ship: string | null;
  /** ?webgl=off force le repli 2D (tests, appareils faibles). */
  webgl: 'auto' | 'off';
  params: URLSearchParams;
}

/** Réservation de démonstration de l'API simulée en mémoire. */
export const DEFAULT_RESERVATION = 'DEMO-PLAN-001';
/** Réservation de démonstration du backend de l'équipe (persona principal, back/README.md). */
export const BACKEND_DEFAULT_RESERVATION = 'FAMILLE-001';

export function routeFromLocation(loc: Pick<Location, 'pathname' | 'hash'> = location): Route {
  const fromHash = loc.hash.replace(/^#\/?/, '').split(/[?/]/)[0];
  if ((ROUTES as string[]).includes(fromHash)) return fromHash as Route;
  const last = loc.pathname.replace(/\/+$/, '').split('/').pop() ?? '';
  return (ROUTES as string[]).includes(last) ? (last as Route) : 'home';
}

export function readRuntime(loc: Pick<Location, 'pathname' | 'hash' | 'search'> = location): Runtime {
  const params = new URLSearchParams(loc.search);
  // En production, l'identifiant vient de la session du site (paramètre ou commande de l'hôte) :
  // le passager ne le saisit jamais. Sans lui, on ouvre la réservation de démonstration.
  const fallback = backendUrl(params) ? BACKEND_DEFAULT_RESERVATION : DEFAULT_RESERVATION;
  const id = params.get('reservationId') ?? fallback;
  return {
    route: routeFromLocation(loc),
    embedded: params.get('embedded') === 'true' || params.get('embedded') === '1',
    reservationId: /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(id) ? id : fallback,
    ship: /^[A-Za-z0-9]{2,6}$/.test(params.get('ship') ?? '') ? params.get('ship')!.toUpperCase() : null,
    webgl: params.get('webgl') === 'off' ? 'off' : 'auto',
    params,
  };
}

/** URL d'une route, en conservant les paramètres d'intégration (embedded, ship, reservationId…). */
export function hrefFor(route: Route, extra: Record<string, string | null> = {}, loc: Pick<Location, 'href' | 'hash' | 'search'> = location): string {
  const params = new URLSearchParams(loc.search);
  for (const [k, v] of Object.entries(extra)) {
    if (v === null) params.delete(k);
    else params.set(k, v);
  }
  const query = params.toString() ? `?${params}` : '';
  if (loc.hash.startsWith('#/')) return `${query}#/${route === 'home' ? '' : route}`;
  return `${moduleDirectory(new URL(loc.href).pathname)}${route === 'home' ? '' : route}${query}`;
}
