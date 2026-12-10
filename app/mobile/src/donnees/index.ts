/**
 * Couche de données hors ligne (expo-sqlite).
 *
 * - schema.ts    : tables et migration
 * - importer.ts  : range un paquet passager du back dans les tables
 * - synchro.ts   : paquet embarqué au premier lancement, puis GET /reservation/{id}/paquet avec If-None-Match
 * - requetes.ts  : lectures et écritures (parking mémo, notifications)
 * - contexte.tsx : fournisseur React et hook useDonnees()
 */
export { DonneesProvider, useDonnees, type Donnees } from './contexte';
export { NOM_BASE, migrer } from './schema';
export { RESERVATION_DEMO, apiConfiguree } from './synchro';
export * from './requetes';
export type * from './types';
