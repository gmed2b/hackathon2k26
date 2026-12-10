/**
 * Guidage à bord, sans réalité augmentée (TypeScript pur, testé : `npx --yes tsx --test src/navigation/tests/*.test.ts`).
 *
 * - modele.ts       : modèle interne commun (niveaux, nœuds, arêtes, espaces, murs, portes, repères, lieux) et géométrie
 * - plan-cf.ts      : chargement d'un plan cf-plan/2 (bâtiment de la fac)
 * - plan-navire.ts  : adaptateur du graphe du paquet navire (Mega Serena)
 * - itineraire.ts   : A*, mode PMR, porte de destination, durée estimée
 * - consignes.ts    : étapes en français (virages, escaliers, ascenseurs, portes comptées)
 * - progression.ts  : suivi d'une position (étape, arrivée, côté de la porte, dépassement, recalcul)
 * - destinations.ts : « cabine », « voiture », « lieu:… », « type:… », « repere:… » → nœud du plan
 * - simulation.ts   : positions SIMULÉES pour rejouer un parcours
 * - bus.ts          : validerParRepere(), appelé par le scanner de QR codes
 * - source.ts       : plan du navire ou de la fac selon le réglage (dépend d'expo-sqlite, hors tests)
 */
export * from './modele';
export { chargerPlanCf, type FichierCfPlan } from './plan-cf';
export { adapterGrapheNavire, type GrapheNavire, type ComplementsNavire } from './plan-navire';
export * from './itineraire';
export * from './consignes';
export * from './progression';
export * from './destinations';
export * from './simulation';
export { validerParRepere, ecouterReperes } from './bus';
