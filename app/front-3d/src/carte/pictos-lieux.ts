/**
 * Pictogrammes des lieux à bord (SVG 24 × 24, trait en `currentColor`) et libellés des
 * catégories. Utilisés par les épingles de l'écran d'accueil 3D (accueil3d.ts).
 */

const T = 'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"'
const P = 'fill="currentColor" stroke="none"'

const PICTOS: Record<string, string> = {
  restaurant: `<path d="M7 3v18M4.5 3v5a2.5 2.5 0 0 0 5 0V3M17 21V3c-2 1-3.5 3.5-3.5 7 0 1.5.8 2.5 2 2.5H17" ${T}/>`,
  'self-service': `<path d="M3 18h18M5 18a7 7 0 0 1 14 0M12 11V9M10 9h4" ${T}/>`,
  bar: `<path d="M5 4h14l-7 8zM12 12v8M8 20h8M9 7.5h6" ${T}/>`,
  cafe: `<path d="M4 10h12v4a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM16 11h1.5a2.5 2.5 0 0 1 0 5H16M8 3.5c0 1-1 1.5-1 2.5s1 1 1 2M12 3.5c0 1-1 1.5-1 2.5s1 1 1 2" ${T}/>`,
  boutique: `<path d="M5 8h14l-1.2 12H6.2zM9 8V6.5a3 3 0 0 1 6 0V8" ${T}/>`,
  info: `<circle cx="12" cy="12" r="9" ${T}/><path d="M12 11v6" ${T}/><circle cx="12" cy="7.6" r="1.3" ${P}/>`,
  enfants: `<circle cx="12" cy="5" r="2.2" ${T}/><path d="M6 9l6 2.5L18 9M12 11.5V15M8.5 21l3.5-6 3.5 6" ${T}/>`,
  jeux: `<path d="M7.5 8h9a4.5 4.5 0 0 1 4.5 4.5v.5a3.2 3.2 0 0 1-5.8 1.9L14 13.5h-4l-1.2 1.4A3.2 3.2 0 0 1 3 13v-.5A4.5 4.5 0 0 1 7.5 8zM8 10.5v3M6.5 12h3" ${T}/><circle cx="15.5" cy="11" r="1" ${P}/><circle cx="17.5" cy="13" r="1" ${P}/>`,
  spa: `<path d="M12 3.5c3.2 3.3 5 6 5 8.7a5 5 0 0 1-10 0c0-2.7 1.8-5.4 5-8.7z" ${T}/><path d="M9.8 13.5a2.3 2.3 0 0 0 2.2 1.8" ${T}/>`,
  fauteuil: `<path d="M6.5 11V7a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2v4M4.5 11a1.8 1.8 0 0 1 1.8 1.8V15h11.4v-2.2a1.8 1.8 0 1 1 3.6 0V17H2.7v-4.2A1.8 1.8 0 0 1 4.5 11zM5 17v2.5M19 17v2.5" ${T}/>`,
  toilettes: `<path d="M3.5 7l1.6 10 1.9-6.5L8.9 17l1.6-10" ${T}/><path d="M20 8.6A4.2 4.2 0 0 0 16.6 7C14.3 7 13 9.2 13 12s1.3 5 3.6 5a4.2 4.2 0 0 0 3.4-1.6" ${T}/>`,
  chiens: `<circle cx="6.5" cy="10" r="1.8" ${P}/><circle cx="10" cy="6" r="1.8" ${P}/><circle cx="14" cy="6" r="1.8" ${P}/><circle cx="17.5" cy="10" r="1.8" ${P}/><path d="M12 11.5c-2.6 0-4.8 3.4-4.8 5.4 0 1.6 1.4 2.4 2.8 2 1.3-.4 2.7-.4 4 0 1.4.4 2.8-.4 2.8-2 0-2-2.2-5.4-4.8-5.4z" ${P}/>`,
  'pont-exterieur': `<circle cx="12" cy="12" r="4" ${T}/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" ${T}/>`,
  garage: `<path d="M4.5 16.5v-4l2-5.5h11l2 5.5v4M3 12.5h18M3 16.5h18v2H3zM6.5 18.5v2M17.5 18.5v2" ${T}/><circle cx="7.5" cy="14.5" r="1" ${P}/><circle cx="16.5" cy="14.5" r="1" ${P}/>`,
  cabine: `<path d="M3 18v-9M3 14h18v4M21 14v-2a3 3 0 0 0-3-3h-7v5" ${T}/><circle cx="7" cy="11.5" r="1.8" ${T}/>`,
  escalier: `<path d="M3 20h4.5v-4.5H12V11h4.5V6.5H21" ${T}/>`,
  ascenseur: `<rect x="5" y="3" width="14" height="18" rx="2" ${T}/><path d="M9 10l3-3 3 3M9 14l3 3 3-3" ${T}/>`,
  lieu: `<path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z" ${T}/><circle cx="12" cy="10" r="2.3" ${T}/>`,
}

/** Pictogramme SVG d'une catégorie de lieu (repli : épingle générique). */
export function pictoLieu(categorie: string): string {
  return `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">${PICTOS[categorie] ?? PICTOS.lieu}</svg>`
}

/** Libellé court d'une catégorie [singulier, pluriel], pour résumer un pont (« Restaurant, bars »). */
export const LIBELLES_CATEGORIES: Record<string, [string, string]> = {
  restaurant: ['restaurant', 'restaurants'],
  'self-service': ['self-service', 'self-services'],
  bar: ['bar', 'bars'],
  cafe: ['café', 'cafés'],
  boutique: ['boutique', 'boutiques'],
  info: ['information', 'information'],
  enfants: ['espace enfants', 'espaces enfants'],
  jeux: ['salle de jeux', 'salles de jeux'],
  spa: ['spa', 'spas'],
  fauteuil: ['fauteuils', 'fauteuils'],
  toilettes: ['toilettes', 'toilettes'],
  chiens: ['espace chiens', 'espaces chiens'],
  'pont-exterieur': ['pont soleil', 'ponts soleil'],
  garage: ['garage', 'garages'],
  cabine: ['cabines', 'cabines'],
}

/** Ordre d'importance des catégories pour résumer un pont en deux mots. */
export const PRIORITE_CATEGORIES = [
  'garage',
  'cabine',
  'restaurant',
  'bar',
  'pont-exterieur',
  'info',
  'boutique',
  'self-service',
  'enfants',
  'cafe',
  'jeux',
  'spa',
  'fauteuil',
  'chiens',
  'toilettes',
]
