import { niveauDe, type LieuPlan, type Plan } from './navigation/modele';

/** Catégories de l'écran « Que faire à bord ». Les lieux viennent du modèle du navire, aucun n'est inventé ici. */
export type Categorie = {
  id: string;
  titre: string;
  /** Nom d'icône Ionicons. */
  icone: string;
  /** Catégorie dont on montre le plus proche (`type:` des destinations). */
  typeProche?: string;
  correspond: (l: LieuPlan) => boolean;
};

export const CATEGORIES: Categorie[] = [
  {
    id: 'restaurants',
    titre: 'Restaurants',
    icone: 'restaurant-outline',
    typeProche: 'restaurant',
    correspond: (l) => l.categorie === 'restaurant' || l.categorie === 'self-service' || l.categorie === 'cafe',
  },
  { id: 'bars', titre: 'Bars', icone: 'wine-outline', typeProche: 'bar', correspond: (l) => l.categorie === 'bar' },
  { id: 'boutique', titre: 'Boutique', icone: 'bag-handle-outline', typeProche: 'boutique', correspond: (l) => l.categorie === 'boutique' },
  { id: 'enfants', titre: 'Espace enfants', icone: 'happy-outline', typeProche: 'enfants', correspond: (l) => l.categorie === 'enfants' },
  { id: 'pont-exterieur', titre: 'Pont extérieur', icone: 'sunny-outline', typeProche: 'pont-exterieur', correspond: (l) => l.categorie === 'pont-exterieur' },
  { id: 'toilettes', titre: 'Toilettes', icone: 'man-outline', typeProche: 'toilettes', correspond: (l) => l.categorie === 'toilettes' },
  { id: 'chenil', titre: 'Chenil et animaux', icone: 'paw-outline', typeProche: 'animaux', correspond: (l) => l.categorie === 'animaux' },
  { id: 'information', titre: 'Information', icone: 'information-circle-outline', typeProche: 'information', correspond: (l) => l.categorie === 'information' },
];

const TRANCHES: Record<string, string> = { avant: 'à l’avant', milieu: 'au milieu', arriere: 'à l’arrière' };

/** « Pont 9, au milieu » ; dans un bâtiment : « 1er étage ». */
export function situation(plan: Plan, l: Pick<LieuPlan, 'niveau' | 'tranche'>): string {
  const n = niveauDe(plan, l.niveau);
  const niveau = plan.type === 'navire' ? n.court : n.nom.charAt(0).toUpperCase() + n.nom.slice(1);
  return l.tranche && TRANCHES[l.tranche] ? `${niveau}, ${TRANCHES[l.tranche]}` : niveau;
}
