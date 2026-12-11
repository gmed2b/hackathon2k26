/**
 * Formes du paquet hors ligne d'un navire, `paquet-navire/2`, servi par `GET /flotte/{code}/paquet`
 * (app/back/app/navires/compilation.py). On ne type que ce que l'app lit.
 *
 * Le modèle est au format cf-navire/1 (app/navires/schema/cf-navire-1.schema.json) : un profil d'IMDF
 * (OGC 20-094) en GeoJSON, en MÈTRES dans le repère du navire : x vers l'avant, y vers bâbord
 * (pour un bâtiment : x vers l'est, y vers le nord). Le graphe `cf-graphe/1` est calculé par le back
 * à partir des espaces et des portes : le téléphone n'a qu'à y chercher un plus court chemin.
 */

export type Libelles = Record<string, string>;
export type Position = [number, number];

export type GeometriePoint = { type: 'Point'; coordinates: Position };
export type GeometrieLigne = { type: 'LineString'; coordinates: Position[] };
export type GeometrieSurface =
  | { type: 'Polygon'; coordinates: Position[][] }
  | { type: 'MultiPolygon'; coordinates: Position[][][] };

export type Source = { document: string; methode?: string; verifie?: boolean; note?: string };

type Feature<T extends string, G, P> = { type: 'Feature'; id: string; feature_type: T; geometry: G; properties: P };
type Collection<F> = { type: 'FeatureCollection'; name?: string; features: F[] };

export type Manifest = {
  format: string;
  code: string;
  nom: string;
  type: 'navire' | 'batiment';
  langue: string;
  demo?: boolean;
  avertissement?: string;
  version?: number;
};

export type Niveau = Feature<
  'level',
  GeometrieSurface | null,
  {
    ordinal: number;
    name: Libelles;
    short_name: Libelles;
    category?: string;
    restriction?: string | null;
    cf: { altitude_m: number; usage?: string | null; public?: boolean; source?: Source };
  }
>;

export type TypeEspace = string;

export type Unite = Feature<
  'unit',
  GeometrieSurface,
  {
    category: string;
    level_id: string;
    name?: Libelles;
    restriction?: string | null;
    accessibility?: string[] | null;
    display_point?: GeometriePoint;
    cf: {
      type: TypeEspace;
      numero?: string | null;
      traversable?: boolean;
      cote?: 'babord' | 'tribord' | 'axe' | null;
      tranche?: 'avant' | 'milieu' | 'arriere' | null;
      role_demo?: string | null;
      source?: Source;
    };
  }
>;

export type Ouverture = Feature<
  'opening',
  GeometrieLigne,
  {
    category: string;
    level_id: string;
    name?: Libelles;
    door?: { type?: string | null; automatic?: boolean; material?: string | null } | null;
    cf: { unites: string[]; sans_marche?: boolean; source?: Source };
  }
>;

export type Relation = Feature<
  'relationship',
  null,
  {
    category: 'elevator' | 'escalator' | 'ramp' | 'stairs' | 'traversal';
    intermediary: { id: string; feature_type: string }[];
    name?: Libelles;
    hours?: string | null;
    cf: { couleur?: string | null; pictogramme?: string | null; sans_marche?: boolean; longueur_m?: number | null; source?: Source };
  }
>;

export type Amenite = Feature<
  'amenity',
  GeometriePoint,
  {
    category: string;
    unit_ids: string[];
    name?: Libelles;
    hours?: string | null;
    accessibility?: string[] | null;
    cf?: { description?: string | null; source?: Source };
  }
>;

export type Ancre = Feature<'anchor', GeometriePoint, { unit_id: string }>;

export type Occupant = Feature<
  'occupant',
  null,
  {
    category: string;
    name: Libelles;
    anchor_id: string;
    hours?: string | null;
    cf?: { description?: string | null; source?: Source };
  }
>;

export type Section = Feature<
  'section',
  GeometrieSurface,
  {
    category: string;
    level_id: string;
    name?: Libelles;
    display_point?: GeometriePoint;
    cf?: { type?: string; couleur?: string | null; pictogramme?: string | null; liaisons?: string[]; source?: Source };
  }
>;

export type RepereCf = Feature<
  'repere',
  GeometriePoint,
  {
    type: 'qr' | 'plaque' | 'panneau';
    code?: string | null;
    level_id: string;
    unit_id: string;
    contenu: string;
    orientation_deg?: number | null;
    hauteur_m?: number | null;
    taille_m?: number | null;
    source?: Source;
  }
>;

export type ModeleCfNavire = {
  manifest: Manifest;
  venue: Collection<Feature<'venue', GeometrieSurface, { name: Libelles }>>;
  level: Collection<Niveau>;
  unit: Collection<Unite>;
  opening: Collection<Ouverture>;
  relationship: Collection<Relation>;
  amenity: Collection<Amenite>;
  anchor: Collection<Ancre>;
  occupant: Collection<Occupant>;
  section: Collection<Section>;
  repere: Collection<RepereCf>;
};

/** Nœud du graphe : porte, centre d'un espace (`…#centre`) ou point rattaché (`…#point`). */
export type NoeudGraphe = {
  id: string;
  /** Identifiant du pont (level). */
  pont: string;
  x: number;
  y: number;
  type: string;
  ref: string | null;
  nom: string | null;
  /** Faux : jamais traversé par un itinéraire, seulement départ ou arrivée (cabine, lieu, QR). */
  passage: boolean;
};

export type AreteGraphe = {
  de: string;
  a: string;
  /** Mètres (escalier : longueur parcourue ; ascenseur : dénivelé). */
  longueur: number;
  mode: 'marche' | 'escalier' | 'ascenseur';
  sans_marche: boolean;
  denivele?: number;
  /** Liaison verticale (relationship) d'un escalier ou d'un ascenseur. */
  liaison?: string;
  /** Espace traversé par une arête de marche. */
  espace?: string;
  /** Polyligne de la marche, dans un sens ou dans l'autre ; vide pour un escalier ou un ascenseur. */
  trace: Position[];
};

export type GrapheCf = {
  format: string;
  noeuds: NoeudGraphe[];
  aretes: AreteGraphe[];
  /** Identifiant d'une feature (porte, espace, lieu, QR, zone, liaison) → nœud du graphe. */
  points: Record<string, string>;
};

/** Attributs commerciaux d'une cabine, hors plan (catalogue.json du navire). */
export type CatalogueCabine = {
  categorie?: string;
  capacite?: number;
  accessiblePMR?: boolean;
  animauxAcceptes?: boolean;
  serrureConnectee?: boolean;
  source?: string;
};

export type PaquetNavire = {
  format: string;
  navire: {
    code: string;
    nom: string;
    type: 'navire' | 'batiment';
    version: number | null;
    empreinte: string;
    demo: boolean;
    avertissement: string | null;
  };
  modele: ModeleCfNavire;
  catalogue: { _avertissement?: string; cabines?: Record<string, CatalogueCabine> };
  graphe: GrapheCf;
  /** Espaces, portes ou liaisons fermés ce jour (déjà retirés du graphe par le back). */
  fermetures: string[];
};

export const FORMAT_PAQUET_NAVIRE = 'paquet-navire/2';

/** Texte d'un libellé IMDF dans la langue voulue, sinon le premier disponible. */
export function texteLibelle(l: Libelles | null | undefined, langue = 'fr'): string | null {
  if (!l) return null;
  return l[langue] ?? Object.values(l)[0] ?? null;
}
