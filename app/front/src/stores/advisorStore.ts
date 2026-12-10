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
 * Écrans du choix de cabine, un à la fois :
 * accueil (ce que l'on sait déjà, deux chemins) → questions du conseiller → conseils → validation ;
 * « plan » = choix libre sur le plan.
 */
export type BookingScreen = 'accueil' | 'questions' | 'conseils' | 'plan' | 'recap';
export type AdvisorPhase = 'asking' | 'done';

interface AdvisorState {
  /** Réservation à laquelle se rapporte la conversation (remise à zéro si elle change). */
  reservationId: string | null;
  phase: AdvisorPhase;
  screen: BookingScreen;
  /** Écran où revenir depuis la validation (« Modifier »). */
  back: 'conseils' | 'plan';
  answers: Answers;
  log: ChatEntry[];
  /** Proposition affichée (index dans les combinaisons). */
  preview: number;
  bind: (reservationId: string) => void;
  answer: (id: QuestionId, values: string[], entries: Omit<ChatEntry, 'id'>[]) => void;
  /** Applique plusieurs réponses d'un coup (phrase libre comprise par l'agent). */
  merge: (answers: Answers, entries: Omit<ChatEntry, 'id'>[]) => void;
  say: (entries: Omit<ChatEntry, 'id'>[]) => void;
  /** Toutes les questions ont une réponse : place aux conseils. */
  finish: () => void;
  restart: () => void;
  go: (screen: BookingScreen) => void;
  setPreview: (index: number) => void;
}

let seq = 0;
const stamp = (entries: Omit<ChatEntry, 'id'>[]): ChatEntry[] => entries.map(e => ({ ...e, id: ++seq }));
const fresh = { phase: 'asking' as const, screen: 'accueil' as BookingScreen, back: 'conseils' as const, answers: {}, log: [], preview: 0 };

/** Parcours du choix de cabine et conversation du conseiller (le calcul des propositions reste dans useBookingView). */
export const useAdvisor = create<AdvisorState>((set, get) => ({
  reservationId: null,
  ...fresh,
  bind: reservationId => {
    if (get().reservationId !== reservationId) set({ reservationId, ...fresh });
  },
  answer: (id, values, entries) => set(s => ({ answers: { ...s.answers, [id]: values }, log: [...s.log, ...stamp(entries)] })),
  merge: (answers, entries) => set(s => ({ answers: { ...s.answers, ...answers }, log: [...s.log, ...stamp(entries)] })),
  say: entries => set(s => ({ log: [...s.log, ...stamp(entries)] })),
  finish: () => set({ phase: 'done', preview: 0, screen: 'conseils' }),
  restart: () => set({ ...fresh, screen: 'questions' }),
  go: screen => set(s => ({ screen, back: screen === 'recap' ? (s.screen === 'plan' ? 'plan' : 'conseils') : s.back })),
  setPreview: preview => set({ preview }),
}));
