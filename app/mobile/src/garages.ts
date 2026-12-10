import type { Garage, Liaison } from './donnees/types';
import { couleursGarage } from './theme';

/** Une tuile du parking mémo : une zone lettrée (3A, 3B…) comme sur les panneaux du garage. */
export type ZoneGarage = {
  /** « 3A » */
  code: string;
  pont: number;
  lettre: string;
  garage: Garage;
};

/** Découpe chaque paire du back (« 3A-3B ») en deux zones lettrées, dans l'ordre du navire (avant → arrière). */
export function zonesDuPont(garages: Garage[], pont: number): ZoneGarage[] {
  return garages
    .filter((g) => g.pont === pont)
    .sort((a, b) => a.y - b.y)
    .flatMap((g) =>
      g.id.split('-').map((code) => ({ code, pont, lettre: code.replace(String(pont), ''), garage: g })),
    );
}

export function pontsGarage(garages: Garage[]): number[] {
  return [...new Set(garages.map((g) => g.pont))].sort((a, b) => a - b);
}

export function couleurGarage(g: Pick<Garage, 'couleur'>) {
  return couleursGarage[g.couleur] ?? { fond: '#555A6E', clair: '#EBEBEB', nom: g.couleur };
}

/** « hippocampe » → « Hippocampe » ; « étoile de mer » → « Étoile de mer » */
export function nomPictogramme(p: string): string {
  return p.charAt(0).toUpperCase() + p.slice(1);
}

/** Phrase de rappel : l'escalier de même couleur que la zone, avec son nom tel que le back le donne. */
export function rappelEscalier(g: Garage, liaisons: Liaison[]): string {
  const escalier = liaisons.find((l) => l.id === g.escalier);
  // Apostrophe typographique, même si le nom venu du back utilise l'apostrophe droite.
  const nom = (escalier?.nom ?? `l’escalier ${couleurGarage(g).nom}`).replace(/'/g, '’');
  return `Pour revenir, prenez ${nom} : même couleur et même pictogramme que votre zone.`;
}
