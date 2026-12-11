/**
 * Formes du paquet passager servi par le back : `GET /reservation/{id}/paquet`, format `paquet-passager/2`
 * (voir app/docs/contrat-api.md). Le navire lui-même vient à part, `GET /flotte/{code}/paquet`
 * (src/navigation/cf-navire.ts). On ne type que ce que l'app lit.
 */

/** Étiquettes portées par chaque élément : origine, champs à vérifier, champs inventés. */
export type Provenance = {
  source: string;
  aVerifier: string[];
  champsFictifs: string[];
};

export type Traversee = Provenance & {
  id: string;
  navireCode: string;
  depart: string;
  arrivee: string;
  /** Heure locale, sans fuseau : « 2026-12-12T17:00 ». */
  dateDepart: string;
  dateArrivee: string;
};

/** Cabine de la réservation (attributs commerciaux : voir champsFictifs). */
export type Cabine = Provenance & {
  numero: string;
  /** Numéro du pont (ordinal du niveau dans le modèle du navire). */
  pont: number;
  type: 'interieure' | 'exterieure' | 'suite' | string;
  capacite: number;
  accessiblePMR: boolean;
  animauxAcceptes: boolean;
  serrureConnectee: boolean;
};

export type ReservationPaquet = {
  reservationId: string;
  source: string;
  statut?: string;
  categorie: string;
  placesParCabine: number;
  passagers: { adultes: number; enfants: number; animaux: number; mobiliteReduite: boolean };
  vehicule: string | null;
  traversee: Traversee;
  cabines: Cabine[];
};

export type PaquetPassager = {
  format: string;
  empreinte: string;
  genereLe: string;
  avertissement: string;
  reservation: ReservationPaquet;
  /** Navire de la traversée : son paquet se télécharge à part (`paquet`, chemin de l'API). */
  navire: { code: string; nom: string; version: number | null; empreinte: string; paquet: string };
  /** Trajets garage ↔ cabine calculés par le back (même forme que `/flotte/{code}/itineraire`). */
  itineraires: { de: string; a: string; pmr: boolean; trouve: boolean; longueur_m?: number }[];
};

/** Carte d'embarquement : rien de tout cela n'est dans le paquet du back, c'est une donnée de démonstration. */
export type CarteEmbarquement = {
  reservationId: string;
  /** Contenu du QR code à présenter à l'embarquement. */
  code: string;
  immatriculation: string | null;
  /** Heure locale, sans fuseau : « 2026-12-12T15:00 ». */
  heureLimite: string;
  champsFictifs: string[];
};

export type ParkingMemo = {
  reservationId: string;
  pont: number;
  /** Lettre de la zone (A à F), comme sur les panneaux du garage. */
  zone: string;
  /** Zone de garage du modèle, par exemple « 3A-3B ». */
  garageId: string;
  photoUri: string | null;
  note: string | null;
  enregistreLe: string;
};

export type Notification = {
  id: string;
  titre: string;
  corps: string;
  recueLe: string;
  lue: boolean;
  /** Écran à ouvrir quand on touche la notification. */
  lien: string | null;
  demo: boolean;
};

export type Origine = 'embarque' | 'serveur';

export type EtatSynchro = {
  /** D'où vient la réservation affichée. */
  origine: Origine;
  empreinte: string;
  genereLe: string;
  /** Dernière fois que le serveur a confirmé ou envoyé le paquet (ISO), ou null. */
  derniereVerification: string | null;
  /** Le navire : version publiée du modèle, d'où il vient. */
  navire: { code: string; version: number | null; origine: Origine } | null;
};
