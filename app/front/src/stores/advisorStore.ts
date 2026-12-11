import { create } from 'zustand';
import type { Answers, QuestionId } from '../features/booking/advisor/questions';

export interface ChatEntry {
  id: number;
  from: 'agent' | 'user';
  text: string;
  /** Petite précision sous le message (source, limite). */
  note?: string;
}

/**
 * Écrans du choix de cabine : « choix » (le plan ; le conseiller, à côté du plan ou, sur téléphone, dans
 * son panneau du bas, fait suivre ses conseils au plan à chaque réponse) puis « recap »
 * (récapitulatif, vérification et validation).
 */
export type BookingScreen = 'choix' | 'recap';
export type AdvisorPhase = 'asking' | 'done';

interface AdvisorState {
  /** Réservation à laquelle se rapporte la conversation (remise à zéro si elle change). */
  reservationId: string | null;
  phase: AdvisorPhase;
  screen: BookingScreen;
  answers: Answers;
  log: ChatEntry[];
  /** Proposition affichée (index dans les combinaisons, 0 = la meilleure). */
  preview: number;
  /** Dernière proposition annoncée dans la conversation (numéros joints par « + »). */
  announced: string;
  /**
   * Page autonome : colonne (ou panneau, sur téléphone) du conseiller dépliée. Ouverte d'emblée à l'arrivée sur une réservation ;
   * la replier garde la conversation.
   */
  advisorOpen: boolean;
  bind: (reservationId: string) => void;
  answer: (id: QuestionId, values: string[], entries: Omit<ChatEntry, 'id'>[]) => void;
  /** Applique plusieurs réponses d'un coup (phrase libre comprise par l'agent). */
  merge: (answers: Answers, entries: Omit<ChatEntry, 'id'>[]) => void;
  say: (entries: Omit<ChatEntry, 'id'>[]) => void;
  /** Annonce une nouvelle proposition (une seule fois par proposition). */
  announce: (key: string, entries: Omit<ChatEntry, 'id'>[]) => void;
  /** Toutes les questions ont une réponse. */
  finish: () => void;
  restart: () => void;
  go: (screen: BookingScreen) => void;
  setPreview: (index: number) => void;
  setAdvisorOpen: (open: boolean) => void;
}

let seq = 0;
const stamp = (entries: Omit<ChatEntry, 'id'>[]): ChatEntry[] => entries.map(e => ({ ...e, id: ++seq }));
const fresh = { phase: 'asking' as const, screen: 'choix' as BookingScreen, answers: {}, log: [], preview: 0, announced: '' };

/** Parcours du choix de cabine et conversation du conseiller (le calcul des propositions reste dans useBookingView). */
export const useAdvisor = create<AdvisorState>((set, get) => ({
  reservationId: null,
  ...fresh,
  advisorOpen: true,
  bind: reservationId => {
    if (get().reservationId !== reservationId) set({ reservationId, ...fresh, advisorOpen: true });
  },
  // Chaque nouvelle réponse remet en avant la meilleure proposition.
  answer: (id, values, entries) => set(s => ({ answers: { ...s.answers, [id]: values }, log: [...s.log, ...stamp(entries)], preview: 0 })),
  merge: (answers, entries) => set(s => ({ answers: { ...s.answers, ...answers }, log: [...s.log, ...stamp(entries)], preview: 0 })),
  say: entries => set(s => ({ log: [...s.log, ...stamp(entries)] })),
  announce: (key, entries) => set(s => s.announced === key ? s : { announced: key, log: [...s.log, ...stamp(entries)] }),
  finish: () => set({ phase: 'done', preview: 0 }),
  restart: () => set({ ...fresh, screen: get().screen }),
  go: screen => set({ screen }),
  setPreview: preview => set({ preview }),
  setAdvisorOpen: advisorOpen => set({ advisorOpen }),
}));
