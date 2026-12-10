export type ServiceCategory =
  | 'restaurant' | 'bar' | 'cafe' | 'boutique' | 'accueil' | 'toilettes' | 'animaux'
  | 'enfants' | 'loisirs' | 'bien-etre' | 'fauteuils' | 'cabines' | 'garage' | 'autre';

export interface OnboardService {
  id: string;
  name: string;
  deck: number;
  category: ServiceCategory;
  /** Toilettes signalées par le pictogramme fauteuil roulant. */
  accessible?: boolean;
  /** Provenance de l'information. */
  source: string;
  /** Coordonnées sur le plan du pont. `null` = inconnues (jamais inventées). */
  position: { x: number; y: number } | null;
  note?: string;
}
