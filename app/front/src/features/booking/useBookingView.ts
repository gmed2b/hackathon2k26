import { useMemo } from 'react';
import type { Cabin } from '../../types/api';
import type { PlanCabin } from '../../types/ship';
import type { ShipBundle } from '../../data/ships';
import { findPlanCabin } from '../../data/ships';
import { useBooking } from '../../stores/bookingStore';
import { applyFilters } from './filters';
import { recommend, type Recommendation } from './recommendation';
import type { CabinVisual, VisualsByDeck } from '../viewer/types';

/** Nombre de cabines mises en avant par l'assistant sur le plan. */
export const RECOMMENDED_ON_PLAN = 5;

export interface BookingView {
  cabins: Cabin[];
  byNumero: Map<string, Cabin>;
  filtered: Cabin[];
  locate: (cabin: Cabin) => PlanCabin | undefined;
  recommendations: Recommendation[];
  recommendationFor: Map<string, Recommendation>;
  recommended: Set<string>;
  visuals: VisualsByDeck;
  countByDeck: Map<number, number>;
  unlocated: Cabin[];
  selectedCabins: Cabin[];
}

/** Données dérivées de l'écran de réservation (mémoïsées, sans effet de bord). */
export function useBookingView(bundle: ShipBundle): BookingView {
  const { data, filters, preferences, selected } = useBooking();
  const ship = bundle.config;

  return useMemo(() => {
    const cabins = data?.cabinesDisponibles ?? [];
    const byNumero = new Map(cabins.map(c => [c.numero, c]));
    const planCache = new Map<string, PlanCabin | undefined>();
    const locate = (cabin: Cabin) => {
      const key = `${cabin.pont}:${cabin.numero}`;
      if (!planCache.has(key)) planCache.set(key, findPlanCabin(ship, cabin.pont, cabin.numero));
      return planCache.get(key);
    };
    const filtered = applyFilters(cabins, filters);
    const filteredSet = new Set(filtered.map(c => c.numero));
    const selectedCabins = selected.map(n => byNumero.get(n)).filter((c): c is Cabin => !!c);
    const recommendations = recommend(cabins, preferences, {
      passengers: data?.passagers ?? { adultes: 0, enfants: 0, animaux: 0, mobiliteReduite: false },
      required: data?.nbCabinesAChoisir ?? 1,
      locate,
      selected: selectedCabins,
      services: bundle.services,
      planLength: ship.deckViewBox[3],
    });
    const recommendationFor = new Map(recommendations.map(r => [r.cabin.numero, r]));
    const recommended = new Set(recommendations.filter(r => !selected.includes(r.cabin.numero))
      .slice(0, RECOMMENDED_ON_PLAN).map(r => r.cabin.numero));

    const visuals: VisualsByDeck = new Map();
    const countByDeck = new Map<number, number>();
    for (const deck of ship.decks) {
      const plan = ship.plan.decks[String(deck.number)];
      if (!plan) continue;
      const states = new Map<string, CabinVisual>();
      const dimmed = new Set<string>();
      for (const pc of plan.cabins) {
        const cabin = byNumero.get(pc.id);
        const offered = !!cabin && cabin.pont === deck.number;
        const state: CabinVisual = !offered ? 'unavailable'
          : selected.includes(pc.id) ? 'selected'
            : recommended.has(pc.id) ? 'recommended' : 'available';
        states.set(pc.id, state);
        if (!offered && filters.hideUnavailable) dimmed.add(pc.id);
        if (offered && !filteredSet.has(pc.id) && state !== 'selected') dimmed.add(pc.id);
        if (offered) countByDeck.set(deck.number, (countByDeck.get(deck.number) ?? 0) + 1);
      }
      visuals.set(deck.number, { states, dimmed });
    }
    const unlocated = cabins.filter(c => !locate(c));
    return { cabins, byNumero, filtered, locate, recommendations, recommendationFor, recommended, visuals, countByDeck, unlocated, selectedCabins };
  }, [data, filters, preferences, selected, ship, bundle.services]);
}
