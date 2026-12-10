/**
 * Contrat de l'API simulée du hackathon, repris À L'IDENTIQUE du fichier
 * `data-sources/api/exemple-api-cabines (1).json`. Ne pas renommer les champs :
 * le backend de l'équipe et, à terme, les systèmes Corsica Ferries s'y réfèrent.
 */

export type CabinType = 'interieure' | 'exterieure' | 'suite';

export interface Cabin {
  numero: string;
  pont: number;
  type: CabinType | string;
  capacite: number;
  accessiblePMR: boolean;
  animauxAcceptes: boolean;
  serrureConnectee: boolean;
}

export interface Passengers {
  adultes: number;
  enfants: number;
  animaux: number;
  mobiliteReduite: boolean;
}

/** Réponse de GET /reservation/:id/cabines */
export interface ReservationCabins {
  reservationId: string;
  navire: string;
  passagers: Passengers;
  nbCabinesAChoisir: number;
  cabinesDisponibles: Cabin[];
  cabinesChoisies: string[];
}

/** Corps de POST /reservation/:id/cabines */
export interface CabinChoiceRequest {
  cabinesChoisies: string[];
}

/** Réponse 200 de POST /reservation/:id/cabines */
export interface CabinChoiceConfirmation {
  reservationId: string;
  statut: string;
  cabinesChoisies: Cabin[];
}

export type ApiErrorCode =
  | 'NOMBRE_CABINES_INCORRECT'
  | 'CABINE_EN_DOUBLE'
  | 'RESERVATION_INCONNUE'
  | 'CABINE_INDISPONIBLE';

/** Corps d'erreur : { erreur: { code, message, details } } */
export interface ApiErrorBody {
  erreur: {
    code: ApiErrorCode | string;
    message: string;
    details?: { cabines?: string[] } & Record<string, unknown>;
  };
}
