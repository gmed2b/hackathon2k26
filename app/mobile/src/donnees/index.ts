/**
 * Couche de données hors ligne (expo-sqlite).
 *
 * - embarque/    : paquets embarqués dans l'app (navires FAC et MSE, réservations de démonstration)
 * - schema.ts    : tables et migration
 * - importer.ts  : range un paquet passager (paquet-passager/2) ; garde un paquet navire reçu
 * - navires.ts   : le navire de la traversée, paquet du serveur ou embarqué, adapté pour le guidage
 * - synchro.ts   : GET /reservation/{id}/paquet puis GET /flotte/{code}/paquet, avec If-None-Match
 * - requetes.ts  : lectures et écritures (parking mémo, notifications)
 * - contexte.tsx : fournisseur React et hook useDonnees()
 */
export { DonneesProvider, useDonnees, type CabineBord, type Donnees } from './contexte';
export { NOM_BASE, migrer } from './schema';
export { RESERVATION_DEMO, RESERVATION_DEMO_FAC, apiConfiguree } from './synchro';
export * from './requetes';
export type * from './types';
