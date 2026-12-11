/** Adresses de l'atelier (dans le fragment #, pour marcher sans configuration du serveur). */
import { useEffect, useState } from 'react';

export const ONGLETS = ['plan', 'controles', 'itineraire', 'exploitation', 'publier', 'catalogue', 'affiches'] as const;
export type Onglet = (typeof ONGLETS)[number];

export type Route =
  | { ecran: 'flotte' }
  | { ecran: 'navire'; code: string; onglet: Onglet; pont?: string; sel?: string };

export function lireRoute(hash: string): Route {
  const [chemin = '', requete = ''] = hash.replace(/^#/, '').split('?');
  const morceaux = chemin.split('/').filter(Boolean);
  if (morceaux[0] === 'navires' && morceaux[1]) {
    const params = new URLSearchParams(requete);
    const onglet = (ONGLETS as readonly string[]).includes(morceaux[2] ?? '') ? (morceaux[2] as Onglet) : 'plan';
    return {
      ecran: 'navire',
      code: morceaux[1].toUpperCase(),
      onglet,
      pont: params.get('pont') ?? undefined,
      sel: params.get('sel') ?? undefined,
    };
  }
  return { ecran: 'flotte' };
}

export function ecrireRoute(r: Route): string {
  if (r.ecran === 'flotte') return '#/';
  const params = new URLSearchParams();
  if (r.pont) params.set('pont', r.pont);
  if (r.sel) params.set('sel', r.sel);
  const q = params.toString();
  return `#/navires/${r.code}/${r.onglet}${q ? `?${q}` : ''}`;
}

/** Route courante ; `aller` ajoute une entrée d'historique, `remplacer` non (changement de pont, sélection). */
export function useRoute(): [Route, (r: Route) => void, (r: Route) => void] {
  const [route, setRoute] = useState<Route>(() => lireRoute(window.location.hash));
  useEffect(() => {
    const suivre = () => setRoute(lireRoute(window.location.hash));
    window.addEventListener('hashchange', suivre);
    return () => window.removeEventListener('hashchange', suivre);
  }, []);
  const aller = (r: Route) => {
    window.location.hash = ecrireRoute(r);
  };
  const remplacer = (r: Route) => {
    history.replaceState(null, '', ecrireRoute(r));
    setRoute(r);
  };
  return [route, aller, remplacer];
}
