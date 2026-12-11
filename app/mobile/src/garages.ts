import { avecArticle } from './navigation/adaptateur';
import { niveauDe, type LiaisonPlan, type Plan } from './navigation/modele';
import { couleursGarage } from './theme';

/** Une zone de garage du modèle (section « Garage 3A-3B »), avec la signalétique de ses panneaux. */
export type Garage = {
  /** « 3A-3B » : la paire de zones, comme dans le mémo parking. */
  id: string;
  nom: string;
  /** Numéro du pont. */
  pont: number;
  niveau: string;
  couleur: string | null;
  pictogramme: string | null;
  /** Escaliers et ascenseurs qui desservent la zone. */
  liaisons: string[];
  /** Position (m, repère du guidage : x vers l'avant). */
  x: number;
  y: number;
};

export function garagesDuPlan(plan: Plan | null): Garage[] {
  if (!plan) return [];
  return plan.lieux
    .filter((l) => l.categorie === 'garage')
    .map((l) => ({
      id: l.id,
      nom: l.nom,
      pont: niveauDe(plan, l.niveau).ordre,
      niveau: l.niveau,
      couleur: l.couleur ?? null,
      pictogramme: l.pictogramme ?? null,
      liaisons: l.liaisons ?? [],
      x: l.x,
      y: l.y,
    }));
}

/** Une tuile du parking mémo : une zone lettrée (3A, 3B…) comme sur les panneaux du garage. */
export type ZoneGarage = {
  /** « 3A » */
  code: string;
  pont: number;
  lettre: string;
  garage: Garage;
};

/** Découpe chaque paire (« 3A-3B ») en deux zones lettrées, dans l'ordre du navire (avant → arrière). */
export function zonesDuPont(garages: Garage[], pont: number): ZoneGarage[] {
  return garages
    .filter((g) => g.pont === pont)
    .sort((a, b) => b.x - a.x)
    .flatMap((g) => g.id.split('-').map((code) => ({ code, pont, lettre: code.replace(String(pont), '') || code, garage: g })));
}

export function pontsGarage(garages: Garage[]): number[] {
  return [...new Set(garages.map((g) => g.pont))].sort((a, b) => a - b);
}

export function couleurGarage(g: Pick<Garage, 'couleur'>) {
  return (g.couleur && couleursGarage[g.couleur]) || { fond: '#555A6E', clair: '#EBEBEB', nom: g.couleur ?? '' };
}

/** « hippocampe » → « Hippocampe » ; « étoile de mer » → « Étoile de mer » */
export function nomPictogramme(p: string | null): string {
  return p ? p.charAt(0).toUpperCase() + p.slice(1) : '';
}

/** Phrase de rappel : l'escalier qui dessert la zone, de même couleur, avec son nom tel que le modèle le donne. */
export function rappelEscalier(g: Garage, liaisons: LiaisonPlan[]): string {
  const escalier = liaisons.find((l) => g.liaisons.includes(l.id) && l.type === 'escalier');
  const nom = escalier ? avecArticle(escalier.nom) : `l’escalier ${couleurGarage(g).nom}`.trim();
  return g.couleur || g.pictogramme
    ? `Pour revenir, prenez ${nom} : même couleur et même pictogramme que votre zone.`
    : `Pour revenir, prenez ${nom}.`;
}
