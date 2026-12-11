/**
 * Types du modèle cf-navire/1 (profil IMDF en repère local, en mètres) et des réponses de l'API de l'atelier.
 * Référence : app/navires/schema/cf-navire-1.schema.json et app/back/app/routes/atelier.py.
 */

export const COLLECTIONS = [
  'venue', 'level', 'unit', 'opening', 'relationship', 'amenity', 'anchor', 'occupant', 'section', 'repere',
] as const;
export type TypeFeature = (typeof COLLECTIONS)[number];

export type Position = [number, number];
export type Anneau = Position[];
export type Polygone = { type: 'Polygon'; coordinates: Anneau[] };
export type MultiPolygone = { type: 'MultiPolygon'; coordinates: Anneau[][] };
export type Surface = Polygone | MultiPolygone;
export type Ligne = { type: 'LineString'; coordinates: Position[] };
export type Point = { type: 'Point'; coordinates: Position };
export type Geometrie = Surface | Ligne | Point | null;

export type Libelles = Record<string, string>;

export type MethodeSource =
  | 'releve' | 'ocr' | 'vectorisation' | 'saisie' | 'interpolee' | 'estimee' | 'fictive' | 'conversion';

export interface Source {
  document: string;
  methode?: MethodeSource;
  verifie?: boolean;
  note?: string;
}

/** Une feature GeoJSON du modèle. Les propriétés restent ouvertes : l'atelier sait éditer en JSON. */
export interface Feature {
  type: 'Feature';
  id: string;
  feature_type: TypeFeature;
  geometry: Geometrie;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  properties: Record<string, any>;
}

export interface Manifest {
  format: 'cf-navire/1';
  imdf: '1.0.0';
  code: string;
  nom: string;
  type: 'navire' | 'batiment';
  langue: string;
  langues?: string[];
  repere: { description: string; unite: 'm'; origine?: string; ecart_couples_m?: number | null };
  gabarit?: string | null;
  demo?: boolean;
  avertissement?: string;
  version?: number;
  [cle: string]: unknown;
}

export type ModeleBrut = { manifest: Manifest } & {
  [K in TypeFeature]: { type: 'FeatureCollection'; features: Feature[] };
};

export interface AttributsCabine {
  categorie?: string;
  capacite?: number;
  accessiblePMR?: boolean;
  animauxAcceptes?: boolean;
  serrureConnectee?: boolean;
  source?: string;
  [cle: string]: unknown;
}

export interface Catalogue {
  _avertissement?: string;
  _regles?: string[];
  cabines?: Record<string, AttributsCabine>;
  [cle: string]: unknown;
}

export interface Brouillon {
  empreinte: string;
  modele: ModeleBrut;
  catalogue: Catalogue;
}

export interface ResumeControles {
  erreur: number;
  alerte: number;
  info: number;
}

export interface ResumePont {
  id: string;
  nom: string;
  court: string;
  ordinal: number;
  altitude_m: number;
  parking: boolean;
}

export interface Version {
  numero: number;
  publieeLe: string;
  note: string;
  auteur: string;
  empreinte: string;
  controles: ResumeControles;
}

export interface NavireFlotte {
  code: string;
  nom: string;
  type: 'navire' | 'batiment';
  demo: boolean;
  gabarit: string | null;
  comptes: Record<TypeFeature | 'cabines', number>;
  ponts: ResumePont[];
  controles: ResumeControles;
  empreinte: string;
  derniereVersion: Version | null;
  aPublier: boolean;
  fermetures: number;
}

export type Gravite = 'erreur' | 'alerte' | 'info';

export interface Probleme {
  gravite: Gravite;
  regle: string;
  message: string;
  feature: string | null;
}

export interface Controles {
  resume: ResumeControles;
  problemes: Probleme[];
}

export interface Differences {
  version: number | null;
  ajoutes: string[];
  retires: string[];
  modifies: string[];
  catalogue_modifie?: boolean;
}

export interface Fermeture {
  id: string;
  motif: string;
  auteur: string;
  depuis: string;
  nom?: string | null;
  type?: TypeFeature | null;
}

export interface EtapeItineraire {
  type: 'depart' | 'marche' | 'escalier' | 'ascenseur' | 'arrivee';
  pont: string;
  texte: string;
  point?: Position;
  trace?: Position[];
  distance_m?: number;
  vers_pont?: string;
  liaison?: string;
  couleur?: string | null;
  pictogramme?: string | null;
}

export interface Itineraire {
  trouve: boolean;
  pmr: boolean;
  raison?: string;
  depart?: { noeud: string; ref: string | null; nom: string; pont: string };
  arrivee?: { noeud: string; ref: string | null; nom: string; pont: string };
  longueur_m?: number;
  marche_m?: number;
  duree_s?: number;
  duree_estimee?: boolean;
  ponts?: string[];
  etapes?: EtapeItineraire[];
}

export interface Affiche {
  id: string;
  code: string | null;
  contenu: string;
  pont: string | null;
  lieu: string | null;
  position: Position;
  orientation_deg: number | null;
}
