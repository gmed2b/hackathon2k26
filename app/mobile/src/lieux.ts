import type { Lieu } from './donnees/types';

/** Catégories de l'écran « Que faire à bord ». Les lieux viennent du paquet du navire, aucun n'est inventé ici. */
export type Categorie = {
  id: string;
  titre: string;
  /** Nom d'icône Ionicons. */
  icone: string;
  /** Type du lieu le plus proche à demander dans plusProches (paquet du back). */
  typeProche?: string;
  correspond: (l: Lieu) => boolean;
};

export const CATEGORIES: Categorie[] = [
  {
    id: 'restaurants',
    titre: 'Restaurants',
    icone: 'restaurant-outline',
    typeProche: 'restaurant',
    correspond: (l) => l.type === 'restaurant' || l.type === 'self-service' || l.type === 'cafe',
  },
  { id: 'bars', titre: 'Bars', icone: 'wine-outline', typeProche: 'bar', correspond: (l) => l.type === 'bar' },
  { id: 'boutique', titre: 'Boutique', icone: 'bag-handle-outline', typeProche: 'boutique', correspond: (l) => l.type === 'boutique' },
  { id: 'enfants', titre: 'Espace enfants', icone: 'happy-outline', typeProche: 'enfants', correspond: (l) => l.type === 'enfants' },
  {
    id: 'pont-exterieur',
    titre: 'Pont extérieur',
    icone: 'sunny-outline',
    // Le paquet n'a pas de type « pont extérieur » : on montre les lieux du pont 11, décrit comme
    // « cabines et bar extérieur » par les données du navire.
    correspond: (l) => l.pont === 11,
  },
  { id: 'toilettes', titre: 'Toilettes', icone: 'man-outline', typeProche: 'toilettes', correspond: (l) => l.type === 'toilettes' },
  { id: 'chenil', titre: 'Chenil et animaux', icone: 'paw-outline', typeProche: 'animaux', correspond: (l) => l.type === 'animaux' },
  { id: 'information', titre: 'Information', icone: 'information-circle-outline', typeProche: 'information', correspond: (l) => l.type === 'information' },
];

const ZONES: Record<string, string> = { avant: 'à l’avant', milieu: 'au milieu', arriere: 'à l’arrière' };

/** « Pont 9, au milieu » */
export function situation(l: Pick<Lieu, 'pont' | 'zone'>): string {
  return l.zone && ZONES[l.zone] ? `Pont ${l.pont}, ${ZONES[l.zone]}` : `Pont ${l.pont}`;
}

/** Libellé lisible d'une destination « cabine:7243 », « garage:3A-3B », « lieu:dolce-vita ». */
export function libelleDestination(vers: string, lieux: Lieu[]): string {
  const [genre, id = ''] = vers.split(':');
  if (genre === 'cabine') return `Cabine ${id}`;
  if (genre === 'garage') return `Garage ${id}`;
  if (genre === 'lieu') return lieux.find((l) => l.id === id)?.nom ?? id;
  if (genre === 'type') return `${id} le plus proche`;
  return vers;
}
