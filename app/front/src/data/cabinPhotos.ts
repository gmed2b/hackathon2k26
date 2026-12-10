/**
 * Photos des types de cabine (visite immersive).
 *
 * Source : photos officielles de la page « Les cabines » de corsica-ferries.fr
 * (© Corsica Ferries, usage interne au hackathon — voir references/01-officiel-cabines).
 * Elles illustrent un TYPE de cabine de la flotte, pas une cabine précise du Mega Serena :
 * l'interface le dit toujours (« photo d'illustration »).
 * Les descriptions reprennent le texte officiel de la page, sans ajout.
 *
 * Ajouter une photo : la déposer dans src/assets/cabins/ avec HO4 (intérieure),
 * CC4 (extérieure) ou LUX (suite) dans son nom. Une photo panoramique 360°
 * (équirectangulaire, largeur = 2 × hauteur) est affichée en sphère complète.
 */
const files = import.meta.glob<string>('../assets/cabins/*.{jpg,jpeg,webp,png}', { eager: true, import: 'default' });

const rank = (path: string) => (/slider/i.test(path) ? 2 : /cabine\d/i.test(path) ? 1 : 0);

function photosFor(marker: string): string[] {
  return Object.entries(files)
    .filter(([path]) => path.toUpperCase().includes(marker))
    // « cabineHO4.jpg » (vue d'ensemble) d'abord, bandeaux très larges en dernier.
    .sort(([a], [b]) => rank(a) - rank(b) || a.localeCompare(b))
    .map(([, url]) => url);
}

export type CabinShowcaseKey = 'interieure' | 'exterieure' | 'suite';

export interface CabinShowcase {
  key: CabinShowcaseKey;
  title: string;
  tagline: string;
  /** Texte officiel de la page « Les cabines ». */
  description: string;
  features: string[];
  photos: string[];
}

export const CABIN_SHOWCASES: CabinShowcase[] = [
  {
    key: 'interieure',
    title: 'Cabine intérieure',
    tagline: 'Sans hublot',
    description: 'Sans hublot, 2 ou 4 lits simples, douche et WC.',
    features: ['2 ou 4 lits simples', 'Douche et WC'],
    photos: photosFor('HO4'),
  },
  {
    key: 'exterieure',
    title: 'Cabine extérieure',
    tagline: 'Avec hublot',
    description: 'Avec hublot, 2 ou 4 lits simples ou lit double, douche et WC.',
    features: ['Hublot', '2 ou 4 lits simples ou lit double', 'Douche et WC'],
    photos: photosFor('CC4'),
  },
  {
    key: 'suite',
    title: 'Suite',
    tagline: 'Cabine Luxe, avec hublot',
    description: 'Spacieuse avec hublot, 2 ou 3 couchages (lit double, ou lit double + lit simple), couettes, TV, douche et WC.',
    features: ['Hublot', '2 ou 3 couchages', 'Couettes et TV', 'Douche et WC'],
    photos: photosFor('LUX'),
  },
];

export function showcaseFor(type: string): CabinShowcase | undefined {
  return CABIN_SHOWCASES.find(s => s.key === type && s.photos.length > 0);
}
