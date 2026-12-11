/**
 * Guidage à bord, sans réalité augmentée (TypeScript pur, testé : `npx --yes tsx --test src/navigation/tests/*.test.ts`).
 *
 * - cf-navire.ts    : formes du paquet `paquet-navire/2` (modèle cf-navire/1, graphe cf-graphe/1) servi par le back
 * - adaptateur.ts   : L'ADAPTATEUR UNIQUE paquet → modèle du guidage ; repère d'un QR ; plan du localisateur natif
 * - modele.ts       : modèle interne (niveaux, nœuds, arêtes, espaces, portes, repères, lieux, cabines) et géométrie
 * - itineraire.ts   : plus court chemin sur le graphe du paquet (règles du back), PMR, porte de destination, durée
 * - consignes.ts    : étapes en français (virages, escaliers avec leur couleur, ascenseurs, portes comptées)
 * - progression.ts  : suivi d'une position (étape, arrivée, côté de la porte, dépassement, recalcul)
 * - destinations.ts : « cabine », « voiture », « lieu:… », « type:… », « repere:… » → nœud du plan
 * - simulation.ts   : positions SIMULÉES pour rejouer un parcours
 * - bus.ts          : validerParRepere(), appelé par le scanner de QR codes
 * - memoire.ts      : dernière destination atteinte, par navire (dépend d'expo-sqlite, hors tests)
 */
export * from './modele';
export * from './adaptateur';
export * from './itineraire';
export * from './consignes';
export * from './progression';
export * from './destinations';
export * from './simulation';
export { validerParRepere, ecouterReperes } from './bus';
