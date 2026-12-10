import type { ApiErrorCode } from '../../types/api';

export type ApiErrorKind = 'http' | 'network' | 'format' | 'offline';

/** Erreur unique pour l'interface : elle porte le code du contrat quand il existe. */
export class CabinApiError extends Error {
  readonly kind: ApiErrorKind;
  readonly status: number | null;
  readonly code: ApiErrorCode | string | null;
  readonly cabins: string[];

  constructor(init: { kind: ApiErrorKind; message: string; status?: number | null; code?: string | null; cabins?: string[] }) {
    super(init.message);
    this.name = 'CabinApiError';
    this.kind = init.kind;
    this.status = init.status ?? null;
    this.code = init.code ?? null;
    this.cabins = init.cabins ?? [];
  }

  get isConflict() {
    return this.status === 409 || this.code === 'CABINE_INDISPONIBLE';
  }
}

/** Messages destinés aux passagers, par code du contrat. */
export function userMessage(error: unknown): string {
  if (!(error instanceof CabinApiError)) return 'Une erreur inattendue est survenue. Réessayez.';
  switch (error.code) {
    case 'NOMBRE_CABINES_INCORRECT':
      return 'Le nombre de cabines sélectionnées ne correspond pas à votre réservation.';
    case 'CABINE_EN_DOUBLE':
      return 'Une même cabine a été sélectionnée deux fois.';
    case 'RESERVATION_INCONNUE':
      return 'Réservation introuvable. Vérifiez le numéro de réservation.';
    case 'CABINE_INDISPONIBLE':
      return error.cabins.length
        ? `Cabine${error.cabins.length > 1 ? 's' : ''} ${error.cabins.join(', ')} n’est plus disponible. Les disponibilités ont été actualisées.`
        : 'Une cabine n’est plus disponible. Les disponibilités ont été actualisées.';
  }
  if (error.kind === 'offline') return 'Vous êtes hors connexion : la confirmation nécessite une connexion.';
  if (error.kind === 'network') return 'Le service de réservation ne répond pas. Vérifiez votre connexion puis réessayez.';
  if (error.kind === 'format') return 'Réponse inattendue du service de réservation.';
  return error.message || `Erreur ${error.status ?? ''}`.trim();
}
