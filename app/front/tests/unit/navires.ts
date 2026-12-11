/**
 * Navires des tests : modèles cf-navire/1 enregistrés depuis le back (`npm run fixtures`), compilés comme dans
 * l'application (`src/data/ships/compile.ts`).
 */
import flotteMse from '../../src/data/mock/flotte-mse.json';
import flotteFac from '../../src/data/mock/flotte-fac.json';
import { compileShip } from '../../src/data/ships';
import type { ReponseFlotte } from '../../src/types/navire';

export const MSE_BUNDLE = compileShip(flotteMse as unknown as ReponseFlotte);
export const FAC_BUNDLE = compileShip(flotteFac as unknown as ReponseFlotte);
export const MSE = MSE_BUNDLE.config;
export const MSE_SERVICES = MSE_BUNDLE.services;
export const FAC = FAC_BUNDLE.config;
