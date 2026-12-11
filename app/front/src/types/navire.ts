/**
 * Modèle de navire au format cf-navire/1 (profil d'IMDF en GeoJSON), tel que le sert le back :
 * `GET /flotte/{code}` → { version, empreinte, modele, catalogue }.
 * Schéma complet : app/navires/schema/cf-navire-1.schema.json. Seuls les champs lus par le front sont typés.
 *
 * Repère : mètres dans le repère du navire, x vers l'avant (depuis la perpendiculaire arrière), y vers bâbord.
 * Pour un bâtiment (la fac de la démonstration) : x vers l'est, y vers le nord.
 */

export type Ring = [number, number][];
export interface PolygonGeometry { type: 'Polygon'; coordinates: Ring[] }
export interface MultiPolygonGeometry { type: 'MultiPolygon'; coordinates: Ring[][] }
export interface PointGeometry { type: 'Point'; coordinates: [number, number] }
export interface LineStringGeometry { type: 'LineString'; coordinates: [number, number][] }
export type SurfaceGeometry = PolygonGeometry | MultiPolygonGeometry;

/** Texte multilingue : { fr: "…" }. */
export type Texte = Record<string, string> | null | undefined;

/** Provenance d'une donnée du modèle. */
export interface SourceModele {
  document?: string;
  methode?: string;
  verifie?: boolean;
  note?: string;
}

export interface Feature<G, P> {
  type: 'Feature';
  id: string;
  feature_type: string;
  geometry: G;
  properties: P;
}

export interface FeatureCollection<F> { type: 'FeatureCollection'; features: F[] }

export type Venue = Feature<SurfaceGeometry, { category: string; name: Texte; display_point?: PointGeometry; cf?: Record<string, unknown> }>;

export type Level = Feature<SurfaceGeometry, {
  category: string;
  ordinal: number;
  name: Texte;
  short_name: Texte;
  cf: { altitude_m: number; usage?: string | null; public?: boolean; source?: SourceModele };
}>;

export type Unit = Feature<SurfaceGeometry, {
  category: string;
  level_id: string;
  name?: Texte;
  accessibility?: string[] | null;
  restriction?: string | null;
  display_point?: PointGeometry;
  cf: {
    /** Type d'espace propre au format : cabine, coursive, hall, escalier, ascenseur, restaurant, bar, garage… */
    type: string;
    numero?: string;
    cote?: 'babord' | 'tribord' | 'axe' | string;
    tranche?: 'avant' | 'milieu' | 'arriere' | string;
    role_demo?: string | null;
    source?: SourceModele;
  };
}>;

export type Opening = Feature<LineStringGeometry, { category: string; level_id: string; cf?: { unites?: string[]; sans_marche?: boolean } }>;

export type Relationship = Feature<null, {
  category: string;
  name?: Texte;
  intermediary?: { id: string; feature_type: string }[];
  cf?: { couleur?: string | null; pictogramme?: string | null; sans_marche?: boolean; source?: SourceModele };
}>;

export type Amenity = Feature<PointGeometry, {
  category: string;
  unit_ids: string[];
  name?: Texte;
  accessibility?: string[] | null;
  cf?: { description?: string | null; source?: SourceModele };
}>;

export type Anchor = Feature<PointGeometry, { unit_id: string }>;

export type Occupant = Feature<null, {
  category: string;
  name?: Texte;
  anchor_id: string;
  cf?: { description?: string | null; source?: SourceModele };
}>;

export type Section = Feature<SurfaceGeometry, {
  category: string;
  level_id: string;
  name?: Texte;
  display_point?: PointGeometry;
  cf?: { type?: string; couleur?: string | null; pictogramme?: string | null; source?: SourceModele };
}>;

export type Repere = Feature<PointGeometry, { type: string; code?: string; level_id: string; unit_id?: string; contenu?: string }>;

export interface ManifesteNavire {
  format: 'cf-navire/1';
  code: string;
  nom: string;
  /** « navire » ou « batiment » (la fac de la démonstration). */
  type: 'navire' | 'batiment' | string;
  demo?: boolean;
  avertissement?: string | null;
  repere?: { description?: string; unite?: string; origine?: string };
  version?: number;
}

export interface ModeleNavire {
  manifest: ManifesteNavire;
  venue: FeatureCollection<Venue>;
  level: FeatureCollection<Level>;
  unit: FeatureCollection<Unit>;
  opening: FeatureCollection<Opening>;
  relationship: FeatureCollection<Relationship>;
  amenity: FeatureCollection<Amenity>;
  anchor: FeatureCollection<Anchor>;
  occupant: FeatureCollection<Occupant>;
  section: FeatureCollection<Section>;
  repere: FeatureCollection<Repere>;
}

/** Fiche d'une cabine dans le catalogue de la compagnie (données fictives pour la démonstration). */
export interface FicheCatalogue {
  categorie?: string;
  capacite?: number;
  accessiblePMR?: boolean;
  animauxAcceptes?: boolean;
  serrureConnectee?: boolean;
  source?: string;
}

/** Réponse de GET /flotte/{code}. */
export interface ReponseFlotte {
  version: number;
  empreinte: string;
  modele: ModeleNavire;
  catalogue: { _avertissement?: string; cabines?: Record<string, FicheCatalogue> } & Record<string, unknown>;
}
