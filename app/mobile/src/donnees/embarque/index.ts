/**
 * Paquets EMBARQUÉS dans l'app : la démonstration marche sans aucun réseau, même au premier lancement.
 *
 * Ce sont des copies exactes de ce que le back publie (versions publiées FAC v3 et MSE v2), avec l'ETag
 * renvoyé par le serveur : la première synchronisation répond 304 si rien n'a changé. Pour les régénérer
 * (back lancé, depuis app/mobile) : voir README.md, « Les données hors ligne ».
 *
 * Les fichiers ne sont lus qu'à la demande (require dans une fonction) : le Mega Serena pèse 3,5 Mo.
 */
import type { PaquetNavire } from '../../navigation/cf-navire';
import type { PaquetPassager } from '../types';

export type Embarque<T> = { etag: string; empreinte: string; version?: number; charger: () => T };

export const NAVIRES_EMBARQUES: Record<string, Embarque<PaquetNavire>> = {
  FAC: { etag: '"fe57c98363efa5eb7317"', empreinte: 'e7c6e507e68286a1', version: 3, charger: () => require('./navire-FAC.json') as PaquetNavire },
  MSE: { etag: '"aa36cadbe9ea9d45101f"', empreinte: '22efc23accad4d8d', version: 2, charger: () => require('./navire-MSE.json') as PaquetNavire },
};

/** Réservations de démonstration (données fictives, voir le champ `source` du paquet). */
export const RESERVATIONS_EMBARQUEES: Record<string, Embarque<PaquetPassager>> = {
  /** Persona : famille en voiture, traversée de nuit Toulon → Bastia sur le Mega Serena. */
  'FAMILLE-001': { etag: '"05dd6db02fc39693"', empreinte: '05dd6db02fc39693', charger: () => require('./reservation-FAMILLE-001.json') as PaquetPassager },
  /** Démonstration filmée à la fac : le bâtiment joue le navire, départ du Garage 3A (hall d'entrée). */
  'DEMO-FAC-001': { etag: '"5d95808003fde574"', empreinte: '5d95808003fde574', charger: () => require('./reservation-DEMO-FAC-001.json') as PaquetPassager },
};
