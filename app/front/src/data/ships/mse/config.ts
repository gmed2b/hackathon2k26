import type { ShipConfig, ShipPlanData } from '../../../types/ship';
import type { NavigationGraph } from '../../../types/navigation';
import plan from './plan.generated.json';
import graph from './navigation-graph.json';
import { MSE_SERVICES } from './services';
import { moduleAssetsUrl } from '../../../app/paths';

const base = `${moduleAssetsUrl()}ships/mse/`;

/**
 * Configuration du Mega Serena. Pour un autre navire : dupliquer ce dossier,
 * lancer `npm run import:ship -- <CODE>` et enregistrer la config dans `../index.ts`.
 */
export const MSE: ShipConfig = {
  code: 'MSE',
  name: 'Mega Serena',
  backgroundUrl: `${base}background.svg`,
  backgroundViewBox: [-45, -200, 420, 2017.9396],
  deckViewBox: [0, 0, 330, 1750],
  plan: plan as unknown as ShipPlanData,
  deckSpacing3d: 0.34,
  signageCabinRanges: { 7: [7101, 7466], 8: [8101, 8466], 11: [1151, 1192] },
  decks: [
    { number: 3, status: 'sans-plan', summary: 'Garages · sortie' },
    { number: 5, status: 'sans-plan', summary: 'Garages' },
    { number: 6, status: 'sans-plan', summary: 'Garages' },
    { number: 7, status: 'plan', planUrl: `${base}deck-7.svg`, summary: 'Réception · cabines 7101–7466' },
    { number: 8, status: 'plan', planUrl: `${base}deck-8.svg`, summary: 'Cabines 8101–8466 · boutique' },
    { number: 9, status: 'sans-plan', summary: 'Restaurants · bars · espace enfants · spa' },
    { number: 10, status: 'sans-plan', summary: 'Palace Dancing Bar · hygiène animaux' },
    { number: 11, status: 'plan', planUrl: `${base}deck-11.svg`, summary: 'Lido Beach Bar · cabines 1151–1192' },
  ],
};

export const MSE_SERVICES_DIRECTORY = MSE_SERVICES;
export const MSE_NAVIGATION_GRAPH = graph as NavigationGraph;
