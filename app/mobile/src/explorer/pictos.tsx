import { memo } from 'react';
import { SvgXml } from 'react-native-svg';

/**
 * Pictogrammes des lieux (SVG 24 × 24, trait en currentColor), repris de l'accueil 3D web
 * (front/src/three/maquette/pictos-lieux.ts), plus « voiture » et « sortie ».
 */
const T = 'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';
const P = 'fill="currentColor" stroke="none"';

const PICTOS: Record<string, string> = {
  restaurant: `<path d="M7 3v18M4.5 3v5a2.5 2.5 0 0 0 5 0V3M17 21V3c-2 1-3.5 3.5-3.5 7 0 1.5.8 2.5 2 2.5H17" ${T}/>`,
  'self-service': `<path d="M3 18h18M5 18a7 7 0 0 1 14 0M12 11V9M10 9h4" ${T}/>`,
  bar: `<path d="M5 4h14l-7 8zM12 12v8M8 20h8M9 7.5h6" ${T}/>`,
  cafe: `<path d="M4 10h12v4a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM16 11h1.5a2.5 2.5 0 0 1 0 5H16M8 3.5c0 1-1 1.5-1 2.5s1 1 1 2M12 3.5c0 1-1 1.5-1 2.5s1 1 1 2" ${T}/>`,
  boutique: `<path d="M5 8h14l-1.2 12H6.2zM9 8V6.5a3 3 0 0 1 6 0V8" ${T}/>`,
  info: `<circle cx="12" cy="12" r="9" ${T}/><path d="M12 11v6" ${T}/><circle cx="12" cy="7.6" r="1.3" ${P}/>`,
  enfants: `<circle cx="12" cy="5" r="2.2" ${T}/><path d="M6 9l6 2.5L18 9M12 11.5V15M8.5 21l3.5-6 3.5 6" ${T}/>`,
  spa: `<path d="M12 3.5c3.2 3.3 5 6 5 8.7a5 5 0 0 1-10 0c0-2.7 1.8-5.4 5-8.7z" ${T}/><path d="M9.8 13.5a2.3 2.3 0 0 0 2.2 1.8" ${T}/>`,
  fauteuil: `<path d="M6.5 11V7a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2v4M4.5 11a1.8 1.8 0 0 1 1.8 1.8V15h11.4v-2.2a1.8 1.8 0 1 1 3.6 0V17H2.7v-4.2A1.8 1.8 0 0 1 4.5 11zM5 17v2.5M19 17v2.5" ${T}/>`,
  toilettes: `<path d="M3.5 7l1.6 10 1.9-6.5L8.9 17l1.6-10" ${T}/><path d="M20 8.6A4.2 4.2 0 0 0 16.6 7C14.3 7 13 9.2 13 12s1.3 5 3.6 5a4.2 4.2 0 0 0 3.4-1.6" ${T}/>`,
  chiens: `<circle cx="6.5" cy="10" r="1.8" ${P}/><circle cx="10" cy="6" r="1.8" ${P}/><circle cx="14" cy="6" r="1.8" ${P}/><circle cx="17.5" cy="10" r="1.8" ${P}/><path d="M12 11.5c-2.6 0-4.8 3.4-4.8 5.4 0 1.6 1.4 2.4 2.8 2 1.3-.4 2.7-.4 4 0 1.4.4 2.8-.4 2.8-2 0-2-2.2-5.4-4.8-5.4z" ${P}/>`,
  garage: `<path d="M4.5 16.5v-4l2-5.5h11l2 5.5v4M3 12.5h18M3 16.5h18v2H3zM6.5 18.5v2M17.5 18.5v2" ${T}/><circle cx="7.5" cy="14.5" r="1" ${P}/><circle cx="16.5" cy="14.5" r="1" ${P}/>`,
  voiture: `<path d="M4.5 16.5v-4l2-5.5h11l2 5.5v4M3 12.5h18M3 16.5h18v2H3zM6.5 18.5v2M17.5 18.5v2" ${T}/><circle cx="7.5" cy="14.5" r="1" ${P}/><circle cx="16.5" cy="14.5" r="1" ${P}/>`,
  cabine: `<path d="M3 18v-9M3 14h18v4M21 14v-2a3 3 0 0 0-3-3h-7v5" ${T}/><circle cx="7" cy="11.5" r="1.8" ${T}/>`,
  sortie: `<path d="M10 4H5v16h5M14 8l4 4-4 4M18 12H9" ${T}/>`,
  lieu: `<path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z" ${T}/><circle cx="12" cy="10" r="2.3" ${T}/>`,
};

export const Picto = memo(function Picto({ categorie, taille, couleur }: { categorie: string; taille: number; couleur: string }) {
  const xml = `<svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">${PICTOS[categorie] ?? PICTOS.lieu}</svg>`;
  return <SvgXml xml={xml} width={taille} height={taille} color={couleur} />;
});
