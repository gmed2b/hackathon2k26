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

/** Traversée de la réservation (ajout du backend de l'équipe au contrat, facultatif). */
export interface Crossing {
  id: string;
  depart: string;
  arrivee: string;
  /** Date et heure locales, ex. « 2026-12-12T17:00 ». */
  dateDepart: string;
  dateArrivee: string;
}

/**
 * Réponse de GET /reservation/:id/cabines.
 * Les champs facultatifs sont les ajouts du backend de l'équipe (back/README.md) : le front les
 * affiche s'ils sont présents et ne les invente jamais s'ils manquent.
 */
export interface ReservationCabins {
  reservationId: string;
  navire: string;
  /**
   * Code du navire (MSE, FAC…) : le plan, les ponts et les lieux viennent de son modèle publié (`GET /flotte/{code}`).
   * Ajout du backend de l'équipe ; absent de l'exemple du mentor (le Mega Serena est alors affiché).
   */
  navireCode?: string;
  passagers: Passengers;
  nbCabinesAChoisir: number;
  cabinesDisponibles: Cabin[];
  /** Numéros des cabines déjà choisies (le backend renvoie des objets Cabine : voir normalizeReservation). */
  cabinesChoisies: string[];
  /** Catégorie payée à la réservation : « interieure », « exterieure » ou « suite ». */
  categorie?: string;
  placesParCabine?: number;
  traversee?: Crossing;
  /** « fictif » : réservation simulée pour la démonstration. */
  source?: string;
  /** Type de véhicule, ou null sans véhicule. Absent de GET /cabines à ce jour (seulement dans /paquet). */
  vehicule?: string | null;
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
