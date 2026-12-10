import type { CarteEmbarquement, ReservationPaquet } from './types';

/**
 * Carte d'embarquement de DÉMONSTRATION.
 *
 * Le paquet du back ne contient ni code d'embarquement, ni immatriculation, ni heure limite
 * d'enregistrement : ce sont des données du système de réservation de la compagnie, hors de notre portée.
 * On les fabrique ici, et chaque champ inventé est listé dans `champsFictifs` pour que l'écran
 * l'affiche comme « Donnée de démonstration ».
 */
export function carteDeDemonstration(reservation: ReservationPaquet): CarteEmbarquement {
  return {
    reservationId: reservation.reservationId,
    // Contenu du QR : un identifiant lisible, préfixé DEMO pour qu'aucun lecteur ne le prenne pour un vrai billet.
    code: `DEMO-${reservation.reservationId}-${reservation.traversee.id}`,
    // Plaque « spécimen » des documents officiels français : manifestement fictive.
    immatriculation: reservation.vehicule ? 'AA-123-AA' : null,
    // Inventée : deux heures avant le départ. La vraie règle est celle des conditions de la compagnie.
    heureLimite: decalerHeures(reservation.traversee.dateDepart, -2),
    champsFictifs: ['code', 'immatriculation', 'heureLimite'],
  };
}

/** Décale une heure locale « AAAA-MM-JJTHH:MM » d'un nombre entier d'heures, sans passer par les fuseaux. */
function decalerHeures(dateLocale: string, heures: number): string {
  const [date, heure] = dateLocale.split('T');
  const [a, m, j] = date.split('-').map(Number);
  const [h, min] = heure.split(':').map(Number);
  const d = new Date(Date.UTC(a, m - 1, j, h + heures, min));
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())}T${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`;
}
