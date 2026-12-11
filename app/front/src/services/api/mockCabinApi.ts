import type { CabinChoiceConfirmation, ReservationCabins } from '../../types/api';
import exemple from '../../data/mock/exemple-api-cabines.json';
import demo from '../../data/mock/demo-plan-001.json';
import recorded from '../../data/mock/reservations-enregistrees.json';
import { validate } from '../../features/booking/selection';
import { CabinApiError } from './errors';
import type { CabinApi } from './types';
import { isReservationCabins, normalizeReservation } from './validate';

export type MockScenario = 'normal' | 'conflit' | 'erreur-reseau' | 'lent';

interface Dataset {
  reservation: ReservationCabins;
  conflicts: string[];
}

/**
 * Jeux de données du mock : les réservations enregistrées depuis le back de l'équipe (`npm run fixtures`,
 * FAMILLE-001, PMR-001, CHIEN-001, SUITE-001 sur le Mega Serena, DEMO-FAC-001 sur la fac), l'exemple officiel
 * du mentor tel quel (EXEMPLE-001) et la démonstration sur plans réels (DEMO-PLAN-001).
 */
export function defaultDatasets(): Record<string, Dataset> {
  const fromBackend = Object.entries(structuredClone(recorded) as Record<string, unknown>)
    .filter(([id, body]) => !id.startsWith('_') && isReservationCabins(body))
    .map(([id, body]) => [id, { reservation: normalizeReservation(body as Parameters<typeof normalizeReservation>[0]), conflicts: [] }] as const);
  return {
    ...Object.fromEntries(fromBackend),
    'EXEMPLE-001': { reservation: structuredClone(exemple['1_consulter_les_cabines'].reponse) as ReservationCabins, conflicts: ['7015'] },
    'DEMO-PLAN-001': { reservation: structuredClone(demo.reponse) as ReservationCabins, conflicts: demo._simulation.conflitsAuPost },
  };
}

const wait = (ms: number, signal?: AbortSignal) => new Promise<void>((resolve, reject) => {
  const timer = setTimeout(resolve, ms);
  signal?.addEventListener('abort', () => {
    clearTimeout(timer);
    reject(new DOMException('Requête annulée', 'AbortError'));
  }, { once: true });
});

/**
 * Mock en mémoire, conforme au contrat (mêmes codes d'erreur, même ordre de validation).
 * Une confirmation du mock ne modifie AUCUNE réservation réelle (`confirmsRealReservation = false`).
 */
export class MockCabinApi implements CabinApi {
  readonly mode = 'mock' as const;
  readonly confirmsRealReservation = false;
  private readonly data: Record<string, Dataset>;
  private readonly scenario: MockScenario;
  private readonly latency: number;
  private conflictUsed = false;

  constructor(options: { scenario?: MockScenario; latencyMs?: number; datasets?: Record<string, Dataset> } = {}) {
    this.data = options.datasets ?? defaultDatasets();
    this.scenario = options.scenario ?? 'normal';
    this.latency = options.latencyMs ?? (this.scenario === 'lent' ? 2500 : 250);
  }

  async getCabins(reservationId: string, options: { signal?: AbortSignal } = {}): Promise<ReservationCabins> {
    await wait(this.latency, options.signal);
    if (this.scenario === 'erreur-reseau') throw new CabinApiError({ kind: 'network', message: 'Erreur réseau simulée.' });
    return structuredClone(this.find(reservationId).reservation);
  }

  async chooseCabins(reservationId: string, numeros: string[], options: { signal?: AbortSignal } = {}): Promise<CabinChoiceConfirmation> {
    await wait(this.latency, options.signal);
    if (this.scenario === 'erreur-reseau') throw new CabinApiError({ kind: 'network', message: 'Erreur réseau simulée.' });
    const dataset = this.find(reservationId);
    const r = dataset.reservation;
    const available = r.cabinesDisponibles.map(c => c.numero);

    if (this.scenario === 'conflit' && !this.conflictUsed) {
      const taken = numeros.filter(n => dataset.conflicts.includes(n));
      if (taken.length) {
        this.conflictUsed = true;
        // Simule une réservation concurrente : la cabine disparaît des disponibilités.
        r.cabinesDisponibles = r.cabinesDisponibles.filter(c => !taken.includes(c.numero));
        throw this.error(409, 'CABINE_INDISPONIBLE', `La cabine ${taken.join(', ')} n'est pas disponible pour cette réservation.`, taken);
      }
    }

    const code = validate(numeros, available, r.nbCabinesAChoisir);
    if (code === 'CABINE_INDISPONIBLE') {
      const missing = numeros.filter(n => !available.includes(n));
      throw this.error(409, code, `La cabine ${missing.join(', ')} n'est pas disponible pour cette réservation.`, missing);
    }
    if (code === 'CABINE_EN_DOUBLE') throw this.error(400, code, 'Une cabine est présente plusieurs fois.');
    if (code) throw this.error(400, code, `Vous devez choisir exactement ${r.nbCabinesAChoisir} cabine(s).`);

    r.cabinesChoisies = [...numeros];
    return {
      reservationId: r.reservationId,
      statut: 'CONFIRMEE',
      cabinesChoisies: structuredClone(r.cabinesDisponibles.filter(c => numeros.includes(c.numero))),
    };
  }

  private find(id: string): Dataset {
    const dataset = this.data[id];
    if (!dataset) throw this.error(404, 'RESERVATION_INCONNUE', `La réservation ${id} est inconnue.`);
    return dataset;
  }

  private error(status: number, code: string, message: string, cabins: string[] = []) {
    return new CabinApiError({ kind: 'http', status, code, message, cabins });
  }
}
