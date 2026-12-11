import { useId, useState, type ReactNode } from 'react';
import { BedDouble, CalendarDays, ChevronDown, Ship, Ticket, Users } from 'lucide-react';
import { getApi, useBooking } from '../../stores/bookingStore';
import { bookedCabinsLabel, crossingInfo, passengerParts } from './reservationInfo';
import { SeaForecastChip } from './SeaForecastChip';
import photoSrc from '../../assets/photos/bastia-mega-express.jpg';

interface Props {
  step: 1 | 2 | 3;
  title: string;
  lead?: ReactNode;
  /**
   * Étape 1 : le bandeau se partage en deux, le trajet à gauche et la météo de la traversée à droite.
   * Le titre n'est plus affiché (l'étape en cours est déjà écrite dans la barre des étapes) : il reste lu.
   */
  trip?: boolean;
  /** À droite du bandeau (sur grand écran seulement). */
  action?: ReactNode;
  /** Photo de mer derrière le bandeau : seulement pour la confirmation. */
  photo?: boolean;
}

/**
 * Bandeau de l'étape. Il remplace la grande photo d'en-tête : le plan est la surface de travail et
 * doit apparaître dès l'arrivée, sans défiler (voir docs/etude-ux.md). Bloc marine, titre en
 * capitales, souligné jaune (motifs mesurés sur corsica-ferries.fr), bord bas en vague.
 * Une seule exception : à la confirmation, la photo revient pour le moment « Bon voyage ».
 * Elle montre un autre navire de la compagnie (le Mega Express à Bastia) et reste créditée,
 * comme l'exige sa licence (CC BY-SA 2.5, Wikimedia Commons).
 */
export function StepBand({ step, title, lead, trip, action, photo }: Props) {
  return <section className="fp-stepband" data-step={step} data-trip={trip ? 'true' : undefined} data-photo={photo ? 'true' : undefined} aria-labelledby="fp-step-title">
    {photo && <div className="fp-stepband__photo" aria-hidden><img src={photoSrc} alt="" /></div>}
    <div className="fp-stepband__inner">
      {trip
        ? <h1 id="fp-step-title" className="fp-sr-only" tabIndex={-1}>{title}</h1>
        : <div className="fp-stepband__head">
          <h1 id="fp-step-title" className="fp-stepband__title" tabIndex={-1}>{title}</h1>
          {lead && <p className="fp-stepband__lead">{lead}</p>}
        </div>}
      {trip && <TripTicket />}
      {trip && <div className="fp-stepband__wx"><SeaForecastChip variant="panel" /></div>}
      {action && <div className="fp-stepband__action">{action}</div>}
    </div>
    {photo && <p className="fp-stepband__credit">Photo d’illustration : le Mega Express entre au port de Bastia · Lundeux, CC BY-SA 2.5, Wikimedia Commons</p>}
    <svg className="fp-stepband__wave" viewBox="0 0 1440 16" preserveAspectRatio="none" aria-hidden>
      <path d="M0 9 C 160 2 320 2 480 8 S 800 16 960 10 S 1280 2 1440 7 V16 H0 Z" />
    </svg>
  </section>;
}

/**
 * Le billet : départ, arrivée, date, passagers, cabine payée, référence. Uniquement ce que l'API
 * fournit. Sur téléphone, il se replie sur une ligne (heures, date) et se déplie d'un geste.
 * La météo de la traversée (Open-Meteo, source citée) est à côté, dans la moitié droite du bandeau.
 */
function TripTicket() {
  const data = useBooking(s => s.data);
  const [open, setOpen] = useState(false);
  const id = useId();
  if (!data) return null;
  const t = data.traversee;
  const trip = t ? crossingInfo(t) : null;
  const p = data.passagers;
  const people = [...passengerParts(p), p.animaux > 0 ? (p.animaux > 1 ? `${p.animaux} animaux` : '1 animal') : null].filter(Boolean).join(', ');
  const booked = bookedCabinsLabel(data) ?? `${data.nbCabinesAChoisir} cabine${data.nbCabinesAChoisir > 1 ? 's' : ''} à choisir`;
  const timed = !!(t && trip?.departure && trip.arrival);
  // Données fictives toujours signalées, au plus près des données elles-mêmes (le billet).
  const mock = getApi()?.mode === 'mock';
  const sim = data.source === 'fictif' || mock ? `${mock ? 'API simulée' : 'Réservation de démonstration'} · données fictives` : null;

  return <div className="fp-trip" data-open={open}>
    <button type="button" className="fp-trip__toggle" aria-expanded={open} aria-controls={id} onClick={() => setOpen(o => !o)}>
      <span className="fp-trip__brief">
        {timed ? <span><strong>{trip!.departure}</strong> → <strong>{trip!.arrival}</strong></span> : t && <span>{trip!.route}</span>}
        {trip?.shortDate && <span>{trip.shortDate}</span>}
        {people && <span>{people}</span>}
      </span>
      {sim && <span className="fp-trip__sim" title={sim}>Données fictives</span>}
      <span className="fp-sr-only">{open ? 'Masquer' : 'Afficher'} le détail de votre réservation</span>
      <ChevronDown className="fp-icon" aria-hidden />
    </button>
    <div className="fp-trip__detail" id={id}>
      {t && (timed
        ? <>
          <p className="fp-sr-only">{`Départ de ${t.depart} à ${trip!.departure}, arrivée à ${t.arrivee} à ${trip!.arrival}${trip!.arrivalDay ? ` ${trip!.arrivalDay}` : ''}, à bord du ${data.navire}.`}</p>
          <div className="fp-trip__route" aria-hidden="true">
            <span className="fp-trip__end"><strong>{trip!.departure}</strong><span>{t.depart}</span></span>
            <span className="fp-trip__line"><i /><Ship className="fp-trip__ship" /><i /></span>
            <span className="fp-trip__end fp-trip__end--to"><strong>{trip!.arrival}</strong><span>{t.arrivee}</span>{trip!.arrivalDay && <small>{trip!.arrivalDay}</small>}</span>
          </div>
        </>
        : <p className="fp-trip__route"><Ship className="fp-icon" aria-hidden /> {trip!.route}</p>)}
      <ul className="fp-trip__facts" aria-label="Votre réservation">
        {trip?.date && <li><CalendarDays className="fp-icon" aria-hidden /> {trip.date}</li>}
        {people && <li><Users className="fp-icon" aria-hidden /> {people}</li>}
        <li><BedDouble className="fp-icon" aria-hidden /> {booked.charAt(0).toUpperCase() + booked.slice(1)}</li>
        <li><Ticket className="fp-icon" aria-hidden /> Réservation {data.reservationId}</li>
        {sim && <li className="fp-trip__sim">{sim}</li>}
      </ul>
    </div>
  </div>;
}
