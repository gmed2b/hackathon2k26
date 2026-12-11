import type { Cabin, Passengers } from '../../types/api';
import type { PlanCabin } from '../../types/ship';
import type { OnboardService } from '../../types/services';

/**
 * Assistant de choix de cabine — score explicable.
 * Chaque critère renvoie un verdict ET sa justification, ou « non évaluable »
 * quand les données nécessaires n'existent pas. Aucune donnée n'est inventée.
 */
export const PREFERENCES = [
  { id: 'family', label: 'Voyage en famille', hint: 'Capacité suffisante pour répartir vos passagers' },
  { id: 'pmr', label: 'Mobilité réduite', hint: 'Cabines indiquées accessibles par la réservation' },
  { id: 'pet', label: 'Voyage avec un animal', hint: 'Cabines acceptant les animaux' },
  { id: 'outside', label: 'Cabine extérieure', hint: 'Type « extérieure » fourni par la réservation' },
  { id: 'quiet', label: 'Cabine calme', hint: 'Nécessite des données acoustiques' },
  { id: 'lifts', label: 'Proche des ascenseurs', hint: 'Pas encore pris en compte par le conseiller' },
  { id: 'food', label: 'Proche des restaurants', hint: 'Écart de ponts avec les restaurants (modèle du navire)' },
  { id: 'together', label: 'Cabines proches les unes des autres', hint: 'Distance sur le plan entre cabines' },
  { id: 'motion', label: 'Sensible au mal de mer', hint: 'Position sur le plan (milieu du navire, loin des bords) et hauteur du pont' },
  { id: 'smartlock', label: 'Ouverture avec le téléphone', hint: 'Serrure connectée indiquée par la réservation' },
] as const;

export type PreferenceId = typeof PREFERENCES[number]['id'];
export type Verdict = 'oui' | 'non' | 'partiel' | 'non-evaluable';

export interface CriterionResult {
  id: PreferenceId;
  verdict: Verdict;
  points: number;
  reason: string;
}

export interface Recommendation {
  cabin: Cabin;
  score: number;
  /** Score maximal atteignable avec les critères évaluables. */
  max: number;
  criteria: CriterionResult[];
  excluded: string | null;
}

export interface RecommendationContext {
  passengers: Passengers;
  required: number;
  /** Cabine localisée sur un plan (pont + numéro exacts), sinon undefined. */
  locate: (cabin: Cabin) => PlanCabin | undefined;
  /** Cabines déjà sélectionnées (pour le critère de proximité). */
  selected: Cabin[];
  services: OnboardService[];
  /** Hauteur du plan (axe proue-poupe) pour le critère mouvements (tangage). */
  planLength: number;
  /** Largeur du plan (bâbord-tribord) pour le critère mouvements (roulis) ; sans elle, le roulis n'est pas évalué. */
  planWidth?: number;
  /** Pont le plus bas parmi les cabines proposées (calculé par `recommend` si absent). */
  lowestDeck?: number;
}

const NOT_EVALUABLE: Partial<Record<PreferenceId, string>> = {
  quiet: 'Non évaluable : aucune donnée acoustique ni d’emplacement des sources de bruit (bars, machines).',
  lifts: 'Non évaluable : le conseiller ne mesure pas encore la distance aux ascenseurs (ils figurent sur le plan).',
};

function evaluate(id: PreferenceId, cabin: Cabin, ctx: RecommendationContext): CriterionResult {
  const missing = NOT_EVALUABLE[id];
  if (missing) return { id, verdict: 'non-evaluable', points: 0, reason: missing };
  const plan = ctx.locate(cabin);
  switch (id) {
    case 'family': {
      const people = ctx.passengers.adultes + ctx.passengers.enfants;
      const need = Math.ceil(people / Math.max(1, ctx.required));
      return cabin.capacite >= need
        ? { id, verdict: 'oui', points: 2, reason: `${cabin.capacite} places : permet de répartir ${people} passagers dans ${ctx.required} cabine(s).` }
        : { id, verdict: 'non', points: 0, reason: `${cabin.capacite} places, il en faut ${need} par cabine en moyenne.` };
    }
    case 'pmr':
      return cabin.accessiblePMR
        ? { id, verdict: 'oui', points: 3, reason: 'Indiquée accessible PMR par la réservation.' }
        : { id, verdict: 'non', points: 0, reason: 'Non indiquée accessible PMR.' };
    case 'pet':
      return cabin.animauxAcceptes
        ? { id, verdict: 'oui', points: 3, reason: 'Animaux acceptés selon la réservation.' }
        : { id, verdict: 'non', points: 0, reason: 'Animaux non acceptés.' };
    case 'outside':
      return cabin.type === 'exterieure'
        ? { id, verdict: 'oui', points: 2, reason: 'Type « extérieure » fourni par la réservation.' }
        : { id, verdict: 'non', points: 0, reason: `Type « ${cabin.type} » : le hublot n’est pas garanti par les données.` };
    case 'food': {
      const decks = [...new Set(ctx.services.filter(s => s.category === 'restaurant').map(s => s.deck))];
      if (!decks.length) return { id, verdict: 'non-evaluable', points: 0, reason: 'Non évaluable : aucun restaurant référencé.' };
      const gap = Math.min(...decks.map(d => Math.abs(d - cabin.pont)));
      const verdict: Verdict = gap <= 1 ? 'partiel' : 'non';
      return {
        id, verdict, points: gap === 0 ? 2 : gap === 1 ? 1 : 0,
        reason: `Restaurants au pont ${decks.join(', ')} : ${gap === 0 ? 'même pont' : `${gap} pont(s) d’écart`}. Distance sur le pont non évaluée (positions des restaurants approximatives).`,
      };
    }
    case 'together': {
      const others = ctx.selected.filter(s => s.numero !== cabin.numero);
      if (!others.length) return { id, verdict: 'non-evaluable', points: 0, reason: 'Sélectionnez une première cabine pour comparer les distances.' };
      if (!plan) return { id, verdict: 'non-evaluable', points: 0, reason: 'Emplacement de cette cabine absent des plans fournis.' };
      const distances = others.map(o => {
        const p = ctx.locate(o);
        if (!p || o.pont !== cabin.pont) return null;
        return Math.hypot(p.center[0] - plan.center[0], p.center[1] - plan.center[1]);
      });
      if (distances.every(d => d === null)) {
        return { id, verdict: 'non', points: 0, reason: 'Pas sur le même pont que votre sélection (ou emplacement inconnu).' };
      }
      const nearest = Math.min(...distances.filter((d): d is number => d !== null));
      // 25 unités du plan (2,5 m) ≈ largeur d'une cabine le long de la coursive (médiane du Mega Serena : 2,4 m).
      const cabinsAway = Math.round(nearest / 25);
      return {
        id, verdict: cabinsAway <= 3 ? 'oui' : 'partiel', points: cabinsAway <= 3 ? 2 : 1,
        reason: `Même pont que votre sélection, à environ ${cabinsAway} largeur(s) de cabine sur le plan.`,
      };
    }
    case 'motion': {
      if (!plan) return { id, verdict: 'non-evaluable', points: 0, reason: 'Emplacement absent des plans fournis.' };
      const m = motionFacts(cabin, plan, ctx);
      const points = Number(m.central) + Number(m.axis) + Number(m.low);
      const max = m.lateral === null ? 2 : 3;
      const side = m.lateral === null ? null
        : `${m.axis ? 'près de l’axe, loin des bords' : 'côté bord'} (${Math.round(m.lateral * 100)} % de la demi-largeur)`;
      return {
        id, verdict: points === max ? 'oui' : points > 0 ? 'partiel' : 'non', points,
        reason: [`${m.central ? 'Proche du milieu' : 'Éloignée du milieu'} du navire dans la longueur (${Math.round(m.offset * 100)} % de la demi-longueur)`,
          side, m.low ? `sur le pont le plus bas proposé (${cabin.pont})` : `pont ${cabin.pont}, plus haut que le pont ${m.lowest}`]
          .filter(Boolean).join(', ') + '. ' + MOTION_WHY,
      };
    }
    case 'smartlock':
      return cabin.serrureConnectee
        ? { id, verdict: 'oui', points: 1, reason: 'Serrure connectée : s’ouvre avec l’application mobile (selon la réservation).' }
        : { id, verdict: 'non', points: 0, reason: 'Serrure classique : clé ou carte remise à bord.' };
  }
  return { id, verdict: 'non-evaluable', points: 0, reason: 'Critère inconnu.' };
}

/** Pourquoi ces trois positions : une phrase, sans promesse. */
export const MOTION_WHY = 'Indication générale, pas une mesure du navire : le tangage se sent moins au milieu de la longueur, '
  + 'le roulis moins loin des bords, et les deux moins sur les ponts bas.';

/**
 * Faits utilisés pour le mal de mer, lus sur le plan (indication générale, pas une mesure du navire) :
 * - tangage (le navire pique de l'avant et de l'arrière) : distance au milieu dans la longueur, `center[1]` sur
 *   l'axe proue-poupe ; « au milieu » = dans le tiers central ;
 * - roulis (le navire penche d'un bord sur l'autre) : distance à l'axe du navire, `center[0]` sur la largeur ;
 *   « loin des bords » = dans la moitié centrale. Sur le Mega Serena, les cabines le long de la coque sont à
 *   73-81 % de la demi-largeur, les cabines intérieures en général sous 40 % (relevé du 11/12/2026) ;
 * - hauteur : le pont le plus bas parmi les cabines proposées.
 */
export function motionFacts(cabin: Cabin, plan: PlanCabin, ctx: Pick<RecommendationContext, 'planLength' | 'planWidth' | 'lowestDeck'>) {
  const offset = Math.abs(plan.center[1] - ctx.planLength / 2) / (ctx.planLength / 2);
  const lateral = ctx.planWidth ? Math.abs(plan.center[0] - ctx.planWidth / 2) / (ctx.planWidth / 2) : null;
  const lowest = ctx.lowestDeck ?? cabin.pont;
  return { offset, central: offset < 0.33, lateral, axis: lateral !== null && lateral < 0.5, low: cabin.pont <= lowest, lowest };
}

/** Points maximum par critère (pondération documentée dans docs/architecture.md). */
export const MAX_POINTS: Record<PreferenceId, number> = { family: 2, pmr: 3, pet: 3, outside: 2, quiet: 2, lifts: 2, food: 2, together: 2, motion: 3, smartlock: 1 };

/** Critères bloquants : une cabine incompatible est exclue (PMR, animal). */
const HARD: PreferenceId[] = ['pmr', 'pet'];

export function recommend(cabins: Cabin[], preferences: PreferenceId[], context: RecommendationContext): Recommendation[] {
  if (!preferences.length) return [];
  const ctx: RecommendationContext = { ...context, lowestDeck: context.lowestDeck ?? Math.min(...cabins.map(c => c.pont)) };
  return cabins.map(cabin => {
    const criteria = preferences.map(id => evaluate(id, cabin, ctx));
    const blocking = criteria.find(c => HARD.includes(c.id) && c.verdict === 'non');
    const evaluable = criteria.filter(c => c.verdict !== 'non-evaluable');
    const max = evaluable.reduce((sum, c) => sum + MAX_POINTS[c.id], 0);
    return {
      cabin,
      criteria,
      score: criteria.reduce((sum, c) => sum + c.points, 0),
      max,
      excluded: blocking ? blocking.reason : null,
    };
  }).filter(r => !r.excluded && r.score > 0)
    .sort((a, b) => b.score / (b.max || 1) - a.score / (a.max || 1) || b.score - a.score
      || a.cabin.numero.localeCompare(b.cabin.numero, 'fr', { numeric: true }));
}

/** Critères impossibles à évaluer pour l'ensemble de la sélection de préférences. */
export function unevaluable(preferences: PreferenceId[]): { id: PreferenceId; reason: string }[] {
  return preferences.flatMap(id => (NOT_EVALUABLE[id] ? [{ id, reason: NOT_EVALUABLE[id]! }] : []));
}

/** Préférences pré-cochées à partir de la réservation (données réelles de l'API). */
export function suggestedPreferences(p: Passengers): PreferenceId[] {
  const out: PreferenceId[] = [];
  if (p.enfants > 0) out.push('family');
  if (p.animaux > 0) out.push('pet');
  if (p.mobiliteReduite) out.push('pmr');
  return out;
}
