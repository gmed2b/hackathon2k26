import type { TypeManoeuvre } from '../moteur/itineraire'

const trait = 'fill="none" stroke="#FFED00" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"'

const ICONES: Record<TypeManoeuvre | 'qr' | 'perdu', string> = {
  depart: `<path d="M12 20V5M6 11l6-6 6 6" ${trait}/>`,
  gauche: `<path d="M17 20v-7a4 4 0 0 0-4-4H5M9 5 5 9l4 4" ${trait}/>`,
  droite: `<path d="M7 20v-7a4 4 0 0 1 4-4h8M15 5l4 4-4 4" ${trait}/>`,
  'demi-tour': `<path d="M8 20V9a4 4 0 0 1 8 0v4M12 10l4 4 4-4" ${trait}/>`,
  monter: `<path d="M3 19h4v-4h4v-4h4V7h4V4" ${trait}/>`,
  descendre: `<path d="M3 5h4v4h4v4h4v4h4v3" ${trait}/>`,
  ascenseur: `<rect x="5" y="3" width="14" height="18" rx="2" ${trait}/><path d="M9 10l3-3 3 3M9 14l3 3 3-3" ${trait}/>`,
  entrer: `<path d="M4 12h11M11 8l4 4-4 4M15 4h4v16h-4" ${trait}/>`,
  arrivee: `<path d="M6 21V4M6 4h11l-2 4 2 4H6" ${trait}/>`,
  qr: `<path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 18h2v2h-2zM14 18h2M18 14h2" ${trait}/>`,
  perdu: `<circle cx="12" cy="12" r="8" ${trait}/><path d="M12 8v5M12 16v.5" ${trait}/>`,
}

export function icone(type: keyof typeof ICONES): string {
  return `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONES[type]}</svg>`
}

export const PICTO_CATEGORIE: Record<string, string> = {
  garage: '🚗',
  cabine: '🛏️',
  restaurant: '🍽️',
  'pont-exterieur': '☀️',
  sanitaires: '🚻',
  salle: '📍',
}
