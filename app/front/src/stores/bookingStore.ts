import { create } from 'zustand';
import type { CabinChoiceConfirmation, ReservationCabins } from '../types/api';
import { CabinApiError, userMessage, type CabinApi } from '../services/api';
import { loadSnapshot, saveSnapshot, saveTrip } from '../services/offline/snapshots';
import { EMPTY_FILTERS, type CabinFilters } from '../features/booking/filters';
import { toggle, validate } from '../features/booking/selection';
import { suggestedPreferences, type PreferenceId } from '../features/booking/recommendation';
import type { OutgoingEvent } from '../services/host/bridge';

type SubmitState =
  | { status: 'idle' }
  | { status: 'sending' }
  | { status: 'confirmed'; confirmation: CabinChoiceConfirmation; simulation: boolean }
  | { status: 'error'; message: string };

export interface BookingState {
  reservationId: string;
  status: 'idle' | 'loading' | 'ready' | 'error';
  data: ReservationCabins | null;
  /** Données issues du cache hors ligne (date d'enregistrement) : potentiellement obsolètes. */
  staleSince: number | null;
  loadError: string | null;
  selected: string[];
  filters: CabinFilters;
  preferences: PreferenceId[];
  submit: SubmitState;
  notice: { tone: 'info' | 'warning' | 'error'; text: string } | null;
  focused: string | null;
  load: (reservationId?: string) => Promise<void>;
  toggle: (numero: string) => void;
  /** Remplace la sélection (proposition du conseiller), dans la limite de la réservation. */
  setSelection: (numeros: string[]) => void;
  clearSelection: () => void;
  setFilters: (patch: Partial<CabinFilters>) => void;
  resetFilters: () => void;
  setPreferences: (ids: PreferenceId[]) => void;
  focus: (numero: string | null) => void;
  confirm: () => Promise<void>;
  cancel: () => void;
  dismissNotice: () => void;
}

let api: CabinApi | null = null;
let emit: (event: OutgoingEvent) => void = () => {};
let controller: AbortController | null = null;

/** Injection des dépendances (adaptateur API, pont hôte) : la logique reste testable. */
export function configureBooking(deps: { api: CabinApi; emit?: (event: OutgoingEvent) => void }) {
  api = deps.api;
  emit = deps.emit ?? (() => {});
}

export const getApi = () => api;

export const useBooking = create<BookingState>((set, get) => ({
  reservationId: '',
  status: 'idle',
  data: null,
  staleSince: null,
  loadError: null,
  selected: [],
  filters: EMPTY_FILTERS,
  preferences: [],
  submit: { status: 'idle' },
  notice: null,
  focused: null,

  async load(reservationId = get().reservationId) {
    if (!api) throw new Error('configureBooking() doit être appelé avant load().');
    controller?.abort();
    controller = new AbortController();
    const first = reservationId !== get().reservationId || !get().data;
    set({ reservationId, status: 'loading', loadError: null, ...(first ? { selected: [], focused: null, submit: { status: 'idle' } } : {}) });
    try {
      const data = await api.getCabins(reservationId, { signal: controller.signal });
      const available = new Set(data.cabinesDisponibles.map(c => c.numero));
      set(state => ({
        data,
        status: 'ready',
        staleSince: null,
        // Sélection initiale = choix déjà enregistrés ; une cabine devenue indisponible est retirée.
        selected: first ? data.cabinesChoisies.filter(n => available.has(n)) : state.selected.filter(n => available.has(n)),
        preferences: first ? suggestedPreferences(data.passagers) : state.preferences,
      }));
      void saveSnapshot(data);
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
      const snapshot = error instanceof CabinApiError && (error.kind === 'network' || error.kind === 'offline')
        ? await loadSnapshot(reservationId) : null;
      if (snapshot) {
        set({ data: snapshot.data, status: 'ready', staleSince: snapshot.savedAt, loadError: null,
          preferences: first ? suggestedPreferences(snapshot.data.passagers) : get().preferences });
        return;
      }
      const message = userMessage(error);
      set({ status: 'error', loadError: message });
      emit({ type: 'module:error', payload: { code: error instanceof CabinApiError ? String(error.code ?? error.kind) : 'INCONNUE', message, status: error instanceof CabinApiError ? error.status : null } });
    }
  },

  toggle(numero) {
    const { data, selected, submit } = get();
    if (!data || submit.status === 'sending') return;
    const max = data.nbCabinesAChoisir;
    const next = toggle(selected, numero, max);
    if (next === selected && !selected.includes(numero)) {
      set({ notice: { tone: 'warning', text: `Vous avez déjà choisi ${max} cabine${max > 1 ? 's' : ''}. Retirez-en une pour en choisir une autre.` } });
      return;
    }
    set({ selected: next, submit: { status: 'idle' }, notice: null });
    emit({ type: 'selection:changed', payload: { reservationId: data.reservationId, cabins: next, required: max } });
  },

  setSelection(numeros) {
    const { data, submit } = get();
    if (!data || submit.status === 'sending') return;
    const available = new Set(data.cabinesDisponibles.map(c => c.numero));
    const next = [...new Set(numeros)].filter(n => available.has(n)).slice(0, data.nbCabinesAChoisir);
    set({ selected: next, submit: { status: 'idle' }, notice: null });
    emit({ type: 'selection:changed', payload: { reservationId: data.reservationId, cabins: next, required: data.nbCabinesAChoisir } });
  },

  clearSelection() {
    const { data } = get();
    set({ selected: [], submit: { status: 'idle' } });
    if (data) emit({ type: 'selection:changed', payload: { reservationId: data.reservationId, cabins: [], required: data.nbCabinesAChoisir } });
  },

  setFilters: patch => set(state => ({ filters: { ...state.filters, ...patch } })),
  resetFilters: () => set({ filters: EMPTY_FILTERS }),
  setPreferences: preferences => set({ preferences }),
  focus: focused => set({ focused }),
  dismissNotice: () => set({ notice: null }),

  async confirm() {
    const { data, selected, staleSince, reservationId } = get();
    if (!api || !data) return;
    if (staleSince !== null || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
      set({ submit: { status: 'error', message: 'Hors connexion : la confirmation est impossible. Vos choix sont conservés sur cet écran.' } });
      return;
    }
    const local = validate(selected, data.cabinesDisponibles.map(c => c.numero), data.nbCabinesAChoisir);
    if (local) {
      set({ submit: { status: 'error', message: userMessage(new CabinApiError({ kind: 'http', status: 400, code: local, message: local })) } });
      return;
    }
    set({ submit: { status: 'sending' }, notice: null });
    try {
      const confirmation = await api.chooseCabins(reservationId, selected);
      const simulation = !api.confirmsRealReservation;
      set({ submit: { status: 'confirmed', confirmation, simulation } });
      void saveTrip({ ship: get().data?.navireCode ?? 'MSE', reservationId, savedAt: Date.now(), cabins: confirmation.cabinesChoisies.map(c => ({ numero: c.numero, pont: c.pont })) });
      emit({ type: 'selection:confirmed', payload: { reservationId, cabins: selected, statut: confirmation.statut, simulation } });
    } catch (error) {
      const message = userMessage(error);
      if (error instanceof CabinApiError && error.isConflict) {
        // 409 : on actualise les disponibilités et on retire les cabines perdues.
        set(state => ({ selected: state.selected.filter(n => !error.cabins.includes(n)), submit: { status: 'error', message },
          notice: { tone: 'error', text: message } }));
        await get().load(reservationId);
      } else {
        set({ submit: { status: 'error', message } });
      }
      emit({ type: 'module:error', payload: { code: error instanceof CabinApiError ? String(error.code ?? error.kind) : 'INCONNUE', message, status: error instanceof CabinApiError ? error.status : null } });
    }
  },

  cancel() {
    const { reservationId } = get();
    set({ selected: [], submit: { status: 'idle' }, focused: null });
    emit({ type: 'selection:cancelled', payload: { reservationId: reservationId || null } });
  },
}));
