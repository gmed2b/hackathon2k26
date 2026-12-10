import type { ShipConfig, PlanCabin } from '../../types/ship';
import type { OnboardService } from '../../types/services';
import type { NavigationGraph } from '../../types/navigation';
import { MSE, MSE_NAVIGATION_GRAPH, MSE_SERVICES_DIRECTORY } from './mse/config';

export interface ShipBundle {
  config: ShipConfig;
  services: OnboardService[];
  graph: NavigationGraph;
}

/** Registre de la flotte : un navire = une configuration indépendante. */
const FLEET: Record<string, ShipBundle> = {
  MSE: { config: MSE, services: MSE_SERVICES_DIRECTORY, graph: MSE_NAVIGATION_GRAPH },
};

export const DEFAULT_SHIP = 'MSE';

export function getShip(code: string | null | undefined): ShipBundle {
  return FLEET[(code ?? DEFAULT_SHIP).toUpperCase()] ?? FLEET[DEFAULT_SHIP];
}

export function decksWithPlan(ship: ShipConfig): number[] {
  return ship.decks.filter(d => d.status === 'plan').map(d => d.number);
}

/** Recherche stricte : pont ET numéro. */
export function findPlanCabin(ship: ShipConfig, deck: number, numero: string): PlanCabin | undefined {
  return ship.plan.decks[String(deck)]?.cabins.find(c => c.id === numero);
}

/** Ponts dont le plan contient ce numéro (recherche « sur tous les ponts »). */
export function locateNumber(ship: ShipConfig, numero: string): { deck: number; cabin: PlanCabin }[] {
  return Object.values(ship.plan.decks).flatMap(d => {
    const cabin = d.cabins.find(c => c.id === numero);
    return cabin ? [{ deck: d.deck, cabin }] : [];
  });
}
