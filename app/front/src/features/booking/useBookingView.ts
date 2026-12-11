import { useMemo } from 'react';
import type { Cabin } from '../../types/api';
import type { PlanCabin } from '../../types/ship';
import type { ShipBundle } from '../../data/ships';
import { deckTitle, findPlanCabin } from '../../data/ships';
import { useBooking } from '../../stores/bookingStore';
import { useAdvisor } from '../../stores/advisorStore';
import { applyFilters } from './filters';
import { recommend, type Recommendation } from './recommendation';
import { recommendCombos, type Combo, type ComboResult } from './advisor/combos';
import { cabinTypeFrom, preferencesFrom } from './advisor/questions';
import type { CabinVisual, VisualsByDeck } from '../viewer/types';

export interface BookingView {
  cabins: Cabin[];
  byNumero: Map<string, Cabin>;
  filtered: Cabin[];
  locate: (cabin: Cabin) => PlanCabin | undefined;
  recommendations: Recommendation[];
  recommendationFor: Map<string, Recommendation>;
  recommended: Set<string>;
  /** Propositions du conseiller (combinaisons de cabines), recalculées à chaque réponse. */
  advice: ComboResult | null;
  /** Proposition affichée (la meilleure, sauf si l'on en regarde une autre). */
  shownCombo: Combo | undefined;
  visuals: VisualsByDeck;
  countByDeck: Map<number, number>;
  unlocated: Cabin[];
  selectedCabins: Cabin[];
}

const NO_SERVICES: ShipBundle['services'] = [];

/**
 * Données dérivées de l'écran de réservation (mémoïsées, sans effet de bord). `bundle` : le navire de la réservation,
 * null tant que son modèle se charge (aucune cabine n'est alors placée).
 */
export function useBookingView(bundle: ShipBundle | null): BookingView {
  const { data, filters, preferences, selected } = useBooking();
  const { phase, answers, preview } = useAdvisor();
  const ship = bundle?.config ?? null;
  const services = bundle?.services ?? NO_SERVICES;

  return useMemo(() => {
    const cabins = data?.cabinesDisponibles ?? [];
    const passengers = data?.passagers ?? { adultes: 0, enfants: 0, animaux: 0, mobiliteReduite: false };
    const required = data?.nbCabinesAChoisir ?? 1;
    const byNumero = new Map(cabins.map(c => [c.numero, c]));
    const planCache = new Map<string, PlanCabin | undefined>();
    const locate = (cabin: Cabin) => {
      const key = `${cabin.pont}:${cabin.numero}`;
      if (!planCache.has(key)) planCache.set(key, ship ? findPlanCabin(ship, cabin.pont, cabin.numero) : undefined);
      return planCache.get(key);
    };
    const filtered = applyFilters(cabins, filters);
    const filteredSet = new Set(filtered.map(c => c.numero));
    const selectedCabins = selected.map(n => byNumero.get(n)).filter((c): c is Cabin => !!c);
    // Plan : largeur (bâbord-tribord, roulis) et longueur (proue-poupe, tangage), pour le critère mal de mer.
    const planWidth = ship?.deckViewBox[2];
    const planLength = ship?.deckViewBox[3] ?? 1;

    // Le conseiller propose dès la première réponse, puis affine à chaque réponse suivante.
    const advising = cabins.length > 0 && (phase === 'done' || Object.keys(answers).length > 0);
    // La réservation applique d'office « cabine accessible » (mobilité réduite) : ce n'est pas une question.
    const prefs = advising ? preferencesFrom(answers, passengers) : preferences;
    const recommendations = recommend(cabins, prefs, {
      passengers, required, locate, selected: selectedCabins, services, planLength, planWidth,
    });
    const recommendationFor = new Map(recommendations.map(r => [r.cabin.numero, r]));

    const advice = advising ? recommendCombos(cabins, prefs, {
      passengers, required, locate, services, planLength, planWidth,
      deckTitle: ship ? (deck: number) => deckTitle(ship, deck) : undefined,
      motionWeight: answers.seasick?.includes('oui') ? 2 : 1, cabinType: cabinTypeFrom(answers),
    }) : null;

    // Sur le plan : uniquement la proposition affichée par le conseiller (pas d'étoile sans explication).
    const shownCombo = advice?.combos[Math.min(preview, Math.max(0, advice.combos.length - 1))];
    const recommended = new Set((shownCombo?.cabins.map(c => c.numero) ?? []).filter(n => !selected.includes(n)));

    const visuals: VisualsByDeck = new Map();
    const countByDeck = new Map<number, number>();
    for (const deck of ship?.decks ?? []) {
      const plan = ship!.plan.decks[String(deck.number)];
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
    return { cabins, byNumero, filtered, locate, recommendations, recommendationFor, recommended, advice, shownCombo, visuals, countByDeck, unlocated, selectedCabins };
  }, [data, filters, preferences, selected, ship, services, phase, answers, preview]);
}
