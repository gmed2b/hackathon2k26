import { Accessibility, BedDouble, Car, CheckCircle2, PawPrint, Ship, Users } from 'lucide-react';
import { useBooking } from '../../stores/bookingStore';
import { bookedCabinsLabel, crossingInfo, passengerParts, vehicleLabel } from './reservationInfo';

const sameSet = (a: string[], b: string[]) => a.length === b.length && a.every(n => b.includes(n));

/**
 * Colonne « Votre réservation » (maquettes W01–W09) : la réservation déjà faite sur le site.
 * Tout vient de GET /reservation/:id/cabines. Les prix, le modèle du véhicule et les noms des
 * passagers ne sont pas dans l'API : ils ne sont pas affichés (aucune donnée inventée).
 * En mode intégré, la page hôte a déjà son récapitulatif : le module ne l'affiche pas.
 */
export function ReservationSummary() {
  const { data, selected, submit } = useBooking();
  if (!data) return null;
  const p = data.passagers;
  const trip = data.traversee ? crossingInfo(data.traversee) : null;
  const people = passengerParts(p);
  const vehicle = vehicleLabel(data.vehicule);
  const booked = bookedCabinsLabel(data);
  const required = data.nbCabinesAChoisir;
  const cabins = selected.map(n => data.cabinesDisponibles.find(c => c.numero === n)).filter(c => !!c);
  const numbers = cabins.map(c => `${c.numero} (pont ${c.pont})`).join(', ');
  const status = submit.status === 'confirmed' || (selected.length > 0 && sameSet(selected, data.cabinesChoisies)) ? 'choisie'
    : selected.length > 0 ? 'encours' : 'vide';

  return <aside className="fp-resa" aria-labelledby="fp-resa-title">
    <h2 id="fp-resa-title" className="fp-resa__title">Votre réservation</h2>
    <p className="fp-resa__ref">Réservation <strong>{data.reservationId}</strong></p>

    {trip
      ? <div className="fp-resa__trip">
        <p className="fp-resa__route">{trip.route}</p>
        {trip.date && <p className="fp-resa__date">{trip.date}</p>}
        <p className="fp-resa__times">
          {trip.departure && <strong>Départ {trip.departure}</strong>}
          {trip.arrival && <span>Arrivée {trip.arrival}{trip.arrivalDay && ` ${trip.arrivalDay}`}</span>}
        </p>
      </div>
      : <p className="fp-resa__missing">Trajet et horaires : non fournis par le service de réservation.</p>}

    <ul className="fp-resa__lines">
      <li><Ship className="fp-icon" aria-hidden /><span><strong>{data.navire}</strong></span></li>
      {people.length > 0 && <li><Users className="fp-icon" aria-hidden /><span><strong>{people.join(', ')}</strong></span></li>}
      {p.animaux > 0 && <li><PawPrint className="fp-icon" aria-hidden /><span><strong>{p.animaux > 1 ? `${p.animaux} animaux` : '1 animal'}</strong></span></li>}
      {p.mobiliteReduite && <li><Accessibility className="fp-icon" aria-hidden /><span><strong>Mobilité réduite</strong><small>Seules les cabines adaptées sont proposées.</small></span></li>}
      {vehicle && <li><Car className="fp-icon" aria-hidden /><span><strong>{vehicle}</strong></span></li>}
      <li><BedDouble className="fp-icon" aria-hidden /><span>
        <strong>Cabine{required > 1 ? 's' : ''} réservée{required > 1 ? 's' : ''}</strong>
        <small>{booked ?? `${required} cabine${required > 1 ? 's' : ''} à choisir`}</small>
      </span></li>
    </ul>

    <div className="fp-resa__cabin" data-status={status} aria-live="polite">
      {status === 'vide' && <>
        <p className="fp-resa__cabin-title"><BedDouble className="fp-icon" aria-hidden /> {required > 1 ? `Vos ${required} cabines` : 'Votre cabine'}</p>
        <p>Pas encore choisie{required > 1 ? 's' : ''}. Choisissez-{required > 1 ? 'les' : 'la'} parmi les {data.cabinesDisponibles.length} proposées.</p>
      </>}
      {status === 'encours' && <>
        <p className="fp-resa__cabin-title"><BedDouble className="fp-icon" aria-hidden /> Cabine{cabins.length > 1 ? 's' : ''} {numbers}</p>
        <p>{selected.length < required ? `En cours de choix : encore ${required - selected.length} à choisir.` : 'En cours de choix. Validez pour l’enregistrer.'}</p>
      </>}
      {status === 'choisie' && <>
        <p className="fp-resa__cabin-title"><CheckCircle2 className="fp-icon" aria-hidden /> Cabine{cabins.length > 1 ? 's' : ''} {numbers}</p>
        <p>{submit.status === 'confirmed' && submit.simulation ? 'Choix enregistré (simulation).' : 'Choix enregistré.'} Vous pouvez encore le modifier.</p>
      </>}
    </div>

    {data.source === 'fictif' && <p className="fp-resa__note">Réservation de démonstration : données fictives.</p>}
  </aside>;
}
