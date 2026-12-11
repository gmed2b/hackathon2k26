export type ServiceCategory =
  | 'restaurant' | 'bar' | 'cafe' | 'boutique' | 'accueil' | 'toilettes' | 'animaux'
  | 'enfants' | 'loisirs' | 'bien-etre' | 'fauteuils' | 'cabines' | 'garage' | 'autre';

/** Lieu à bord, tiré du modèle du navire (occupants, équipements, zones de garage). */
export interface OnboardService {
  id: string;
  name: string;
  deck: number;
  category: ServiceCategory;
  /** Catégorie IMDF d'origine dans le modèle (restaurant, cafeteria, restroom.wheelchair, parking…). */
  imdfCategory: string;
  /** Signalé accessible (fauteuil roulant) par le modèle. */
  accessible?: boolean;
  /** Provenance de l'information (document source du modèle). */
  source: string;
  /** Position vérifiée sur place ? Sinon l'interface la présente comme approximative. */
  verified: boolean;
  /** Coordonnées dans le repère du plan. `null` = inconnues (jamais inventées). */
  position: { x: number; y: number } | null;
  /** Même point en mètres, repère du navire (épingles 3D). */
  meters: [number, number] | null;
  /** Espace qui accueille le lieu (« Hall milieu (escalier rouge) »). */
  place?: string;
  /** Couleur de la signalétique (zones de garage : bleu, rouge, vert). */
  color?: string;
  note?: string;
}
