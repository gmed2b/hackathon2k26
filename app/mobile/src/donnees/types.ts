/**
 * Formes du paquet hors ligne servi par le back : GET /reservation/{id}/paquet
 * (voir app/back/README.md, « Le mode hors ligne »). On ne type que ce que l'app lit.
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

export type Cabine = Provenance & {
  numero: string;
  pont: number;
  type: 'interieure' | 'exterieure' | 'suite' | string;
  capacite: number;
  accessiblePMR: boolean;
  animauxAcceptes: boolean;
  serrureConnectee: boolean;
  x: number;
  y: number;
  largeur: number;
  hauteur: number;
  forme: string;
};

export type ReservationPaquet = {
  reservationId: string;
  source: string;
  categorie: string;
  placesParCabine: number;
  passagers: { adultes: number; enfants: number; animaux: number; mobiliteReduite: boolean };
  vehicule: string | null;
  traversee: Traversee;
  cabines: Cabine[];
};

export type Etape = {
  type: 'marche' | 'escalier' | 'ascenseur' | string;
  pont: number;
  versPont: number | null;
  texte: string;
  distanceM: number | null;
  trace: [number, number][];
  liaison: string | null;
};

export type Itineraire = {
  depart: string;
  arrivee: string;
  pmr: boolean;
  distanceM: number | null;
  dureeMin: number | null;
  etapes: Etape[];
  source: string;
  aVerifier: string[];
  avertissement?: string;
};

export type Pont = Provenance & {
  numero: number;
  usage: string | null;
  planSvg: string | null;
  largeurPlan: number | null;
  hauteurPlan: number | null;
  altitudeM: number | null;
  recalage: Record<string, unknown>;
  details: Record<string, unknown>;
};

export type Lieu = Provenance & {
  id: string;
  nom: string;
  type: string | null;
  pont: number;
  zone: string | null;
  description: string | null;
  x: number | null;
  y: number | null;
  horaires: string | null;
  details?: Record<string, unknown> | null;
};

export type Garage = Provenance & {
  /** Identifiant de la paire de zones, par exemple « 3A-3B ». */
  id: string;
  pont: number;
  couleur: 'bleu' | 'rouge' | 'vert' | string;
  pictogramme: string;
  zone: string;
  escalier: string;
  x: number;
  y: number;
  yMin: number;
  yMax: number;
};

export type Liaison = Provenance & {
  id: string;
  type: 'escalier' | 'ascenseur' | 'parcours' | string;
  nom: string;
  couleur: string | null;
  zone: string | null;
  x: number | null;
  y: number | null;
  ponts: number[];
};

export type PaquetNavire = {
  format: string;
  empreinte: string;
  genereLe: string;
  avertissement: string;
  navire: { code: string; nom: string; details: Record<string, unknown> };
  ponts: Pont[];
  cabines: Cabine[];
  lieux: Lieu[];
  garages: Garage[];
  liaisons: Liaison[];
  sources: unknown[];
  /** Graphe de circulation au format NavigationGraph du front (servira au guidage, phase 2). */
  graphe: unknown;
};

export type PaquetPassager = {
  format: string;
  empreinte: string;
  genereLe: string;
  avertissement: string;
  reservation: ReservationPaquet;
  itineraires: Itineraire[];
  /** Pour chaque point de départ, le lieu le plus proche de chaque type, en mode normal et PMR. */
  plusProches: Record<string, Record<string, { normal: string | null; pmr: string | null }>>;
  navire: PaquetNavire;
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
  /** Paire de zones du back, par exemple « 3A-3B ». */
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

export type EtatSynchro = {
  /** D'où viennent les données affichées. */
  origine: 'embarque' | 'serveur';
  empreinte: string;
  genereLe: string;
  /** Dernière fois que le serveur a confirmé ou envoyé le paquet (ISO), ou null. */
  derniereVerification: string | null;
};
