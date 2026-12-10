import type { OnboardService } from '../../../types/services';

/**
 * Annuaire des services du Mega Serena, transcrit des deux photographies de la
 * signalétique « Vous êtes ici » fournies (panneaux pont 9 et pont 10). Les deux
 * panneaux portent la même légende ; aucune information n'a été ajoutée.
 *
 * Positions : AUCUNE coordonnée n'est connue (les plans SVG ne contiennent que les
 * cabines). `position` reste `null` ; l'interface l'indique explicitement.
 */
const source = 'Panneau de signalétique photographié à bord (ponts 9 et 10)';

export const MSE_SERVICES: OnboardService[] = [
  { id: 'lido-beach-bar', name: 'Lido Beach Bar', deck: 11, category: 'bar', source, position: null },
  { id: 'cabines-11', name: 'Cabines 1151 – 1192', deck: 11, category: 'cabines', source, position: null },

  { id: 'palace-dancing-bar', name: 'Palace Dancing Bar', deck: 10, category: 'bar', source, position: null },
  { id: 'toilettes-10', name: 'Toilettes', deck: 10, category: 'toilettes', source, position: null },
  { id: 'toilettes-pmr-10', name: 'Toilettes accessibles', deck: 10, category: 'toilettes', accessible: true, source, position: null },
  { id: 'animaux-10', name: 'Espace hygiène animaux', deck: 10, category: 'animaux', source, position: null, note: 'Libellé du panneau : « Pet Toilet ».' },

  { id: 'yellows', name: 'Yellow’s', deck: 9, category: 'restaurant', source, position: null },
  { id: 'riviera-lounge', name: 'Riviera Lounge', deck: 9, category: 'bar', source, position: null },
  { id: 'sweet-cafe', name: 'Sweet Café', deck: 9, category: 'cafe', source, position: null },
  { id: 'dolce-vita', name: 'Dolce Vita Restaurant', deck: 9, category: 'restaurant', source, position: null },
  { id: 'main-street-burger', name: 'Main Street Burger', deck: 9, category: 'restaurant', source, position: null },
  { id: 'children-play-room', name: 'Espace enfants', deck: 9, category: 'enfants', source, position: null, note: 'Libellé du panneau : « Children Play Room ».' },
  { id: 'video-games', name: 'Salle de jeux vidéo', deck: 9, category: 'loisirs', source, position: null, note: 'Libellé du panneau : « Video Games Room ».' },
  { id: 'wellness-spa', name: 'Wellness SPA', deck: 9, category: 'bien-etre', source, position: null },
  { id: 'toilettes-9', name: 'Toilettes', deck: 9, category: 'toilettes', source, position: null },
  { id: 'toilettes-pmr-9', name: 'Toilettes accessibles', deck: 9, category: 'toilettes', accessible: true, source, position: null, note: 'Pictogramme fauteuil roulant sur le panneau.' },
  { id: 'pullman', name: 'Fauteuils Pullman 901 – 930', deck: 9, category: 'fauteuils', source, position: null, note: 'Libellé du panneau : « Pullman Seats 901 - 930 ».' },

  { id: 'cabines-8', name: 'Cabines 8101 – 8466', deck: 8, category: 'cabines', source, position: null },
  { id: 'boutique', name: 'Boutique', deck: 8, category: 'boutique', source, position: null, note: 'Libellé du panneau : « Boutique Shop ».' },
  { id: 'top-position', name: 'Top Position', deck: 8, category: 'autre', source, position: null, note: 'Mention présente sur le panneau ; signification à confirmer avec Corsica Ferries.' },

  { id: 'reception', name: 'Réception', deck: 7, category: 'accueil', source, position: null },
  { id: 'cabines-7', name: 'Cabines 7101 – 7466', deck: 7, category: 'cabines', source, position: null },
  { id: 'toilettes-7', name: 'Toilettes', deck: 7, category: 'toilettes', source, position: null },
  { id: 'toilettes-pmr-7', name: 'Toilettes accessibles', deck: 7, category: 'toilettes', accessible: true, source, position: null },
  { id: 'animaux-7', name: 'Espace hygiène animaux', deck: 7, category: 'animaux', source, position: null, note: 'Libellé du panneau : « Pet Toilet ».' },

  { id: 'garage-6', name: 'Garages 6A-6B, 6C-6D, 6E-6F', deck: 6, category: 'garage', source, position: null },
  { id: 'garage-5', name: 'Garages 5A-5B, 5C-5D, 5E-5F', deck: 5, category: 'garage', source, position: null },
  { id: 'garage-3', name: 'Garages 3A-3B, 3C-3D, 3E-3F', deck: 3, category: 'garage', source, position: null },
  { id: 'exit-3', name: 'Sortie (EXIT)', deck: 3, category: 'autre', source, position: null },
];
