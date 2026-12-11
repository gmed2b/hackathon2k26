import { Accessibility, BedDouble, CalendarDays, Car, Check, CheckCircle2, PawPrint, Ship, Users } from 'lucide-react';
import { useBooking } from '../../stores/bookingStore';
import { bookedCabinsLabel, crossingInfo, passengerParts, vehicleLabel } from './reservationInfo';
import { SeaForecastChip } from './SeaForecastChip';

const sameSet = (a: string[], b: string[]) => a.length === b.length && a.every(n => b.includes(n));

/**
 * Bandeau « Votre réservation », en haut de page : tout ce que le site sait déjà, sans rien ressaisir.
 * Tout vient de GET /reservation/:id/cabines. Les prix, le modèle du véhicule et les noms des
 * passagers ne sont pas dans l'API : ils ne sont pas affichés (aucune donnée inventée). Sous la date, la
 * pastille de l'état de la mer prévu (Open-Meteo), seule donnée qui ne vient pas de la réservation.
 * En mode intégré, la page hôte a déjà son récapitulatif : le module ne l'affiche pas.
 */
export function ReservationBand() {
  const { data, selected, submit } = useBooking();
  if (!data) return null;
  const p = data.passagers;
  const trip = data.traversee ? crossingInfo(data.traversee) : null;
  const ports = data.traversee ? { from: data.traversee.depart, to: data.traversee.arrivee } : null;
  const people = [...passengerParts(p), p.animaux > 0 ? (p.animaux > 1 ? `${p.animaux} animaux` : '1 animal') : null].filter(Boolean).join(', ');
  const vehicle = vehicleLabel(data.vehicule);
  const required = data.nbCabinesAChoisir;
  const booked = bookedCabinsLabel(data) ?? `${required} cabine${required > 1 ? 's' : ''} à choisir`;
  const status = submit.status === 'confirmed' || (selected.length > 0 && sameSet(selected, data.cabinesChoisies)) ? 'choisie'
    : selected.length > 0 ? 'encours' : 'vide';

  return <section className="fp-band" aria-labelledby="fp-band-title">
    <div className="fp-band__head">
      <h2 id="fp-band-title">Votre réservation <span>{data.reservationId}</span></h2>
      <span className="fp-tag fp-tag--ok"><Check className="fp-icon" aria-hidden /> Rien à ressaisir</span>
      {data.source === 'fictif' && <span className="fp-badge fp-badge--sim">Réservation de démonstration · données fictives</span>}
    </div>
    <dl className="fp-band__facts">
      <div className="fp-band__trip">
        <dt><Ship className="fp-icon" aria-hidden /> Traversée</dt>
        <dd>
          {trip && ports && trip.departure && trip.arrival
            ? <>
              <p className="fp-sr-only">{`Départ de ${ports.from} à ${trip.departure}, arrivée à ${ports.to} à ${trip.arrival}${trip.arrivalDay && ` ${trip.arrivalDay}`}, à bord du ${data.navire}${trip.duration ? `, ${trip.duration} de traversée` : ''}.`}</p>
              <div className="fp-ticket" aria-hidden="true">
                <span className="fp-ticket__end"><strong>{trip.departure}</strong><span>{ports.from}</span></span>
                <span className="fp-ticket__mid">{trip.duration}<i />{data.navire}</span>
                <span className="fp-ticket__end fp-ticket__end--to"><strong>{trip.arrival}</strong><span>{ports.to}</span>{trip.arrivalDay && <small>{trip.arrivalDay}</small>}</span>
              </div>
            </>
            : <strong>{trip ? trip.route : data.navire}</strong>}
          <small className="fp-band__date"><CalendarDays className="fp-icon" aria-hidden /> {trip?.date ?? 'Date non fournie par le service de réservation'}</small>
          <SeaForecastChip />
        </dd>
      </div>
      <div>
        <dt><Users className="fp-icon" aria-hidden /> Passagers</dt>
        <dd><strong>{people || '—'}</strong>
          {(p.mobiliteReduite || vehicle) && <small>
            {p.mobiliteReduite && <><Accessibility className="fp-icon" aria-hidden /> Mobilité réduite</>}
            {p.mobiliteReduite && vehicle && ' · '}
            {vehicle && <><Car className="fp-icon" aria-hidden /> {vehicle}</>}
          </small>}
          {p.animaux > 0 && !p.mobiliteReduite && !vehicle && <small><PawPrint className="fp-icon" aria-hidden /> Animal à bord</small>}
        </dd>
      </div>
      <div>
        <dt><BedDouble className="fp-icon" aria-hidden /> Cabine{required > 1 ? 's' : ''} réservée{required > 1 ? 's' : ''}</dt>
        <dd><strong>{booked.charAt(0).toUpperCase() + booked.slice(1)}</strong></dd>
      </div>
      <div className="fp-band__cabin" data-status={status} aria-live="polite">
        <dt>{status === 'choisie' ? <CheckCircle2 className="fp-icon" aria-hidden /> : <BedDouble className="fp-icon" aria-hidden />} {required > 1 ? 'Vos cabines' : 'Votre cabine'}</dt>
        <dd>
          <strong>{selected.length ? selected.join(', ') : 'Pas encore choisie'}</strong>
          <small>{status === 'choisie' ? (submit.status === 'confirmed' && submit.simulation ? 'Enregistrée (simulation)' : 'Enregistrée · modifiable')
            : status === 'encours' ? (selected.length < required ? `Encore ${required - selected.length} à choisir` : 'À valider')
              : `${data.cabinesDisponibles.length} libre${data.cabinesDisponibles.length > 1 ? 's' : ''} dans votre catégorie`}</small>
        </dd>
      </div>
    </dl>
  </section>;
}
