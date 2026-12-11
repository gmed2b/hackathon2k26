import { useCallback } from 'react';
import { useApp } from '../../../app/context';
import { useAdvisor } from '../../../stores/advisorStore';
import { useBooking } from '../../../stores/bookingStore';
import { buildQuestions, preferencesFrom, reactionTo, type AdvisorContext } from './questions';

/** Libellé de l'action proposée quand la mer prévue est agitée ou pire. */
export const PREFER_MIDSHIP_LABEL = 'Privilégier le milieu du navire';

/**
 * Le passager accepte la suggestion liée à la mer prévue : c'est sa réponse « oui » à la question
 * « Êtes-vous sensible au mal de mer ? », qui active le critère existant `motion` (milieu du navire,
 * pont bas). Rien d'autre ne change : ni les faits du critère (`motionFacts`), ni les autres réponses.
 */
export function preferMidship(ctx: AdvisorContext): void {
  const { answers, answer, finish } = useAdvisor.getState();
  answer('seasick', ['oui'], [
    { from: 'user', text: PREFER_MIDSHIP_LABEL },
    { from: 'agent', text: reactionTo('seasick', ['oui'], ctx) },
  ]);
  const next = { ...answers, seasick: ['oui'] };
  if (buildQuestions(ctx).every(q => next[q.id])) finish();
}

/** Le critère « Sensible au mal de mer » est-il déjà pris en compte par le conseiller ? */
export function useMidshipPreferred(): boolean {
  return useAdvisor(s => preferencesFrom(s.answers).includes('motion'));
}

/** Action « Privilégier le milieu du navire » pour la pastille de la prévision (hors du conseiller). */
export function usePreferMidship(): () => void {
  const data = useBooking(s => s.data);
  const { ship } = useApp();
  return useCallback(() => {
    if (!data) return;
    preferMidship({ passengers: data.passagers, required: data.nbCabinesAChoisir, cabins: data.cabinesDisponibles, services: ship?.services ?? [] });
  }, [data, ship]);
}
