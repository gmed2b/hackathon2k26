import type { ReactNode } from 'react';
import { BedDouble, CalendarDays, Ship, Ticket, Users } from 'lucide-react';
import { getApi, useBooking } from '../../stores/bookingStore';
import { bookedCabinsLabel, crossingInfo, passengerParts } from './reservationInfo';
import photo from '../../assets/photos/bastia-mega-express.jpg';

interface Props {
  step: 1 | 2 | 3;
  /** Titre de l'étape (h1). Un <em> y est mis en valeur en jaune. */
  title: ReactNode;
  lead?: ReactNode;
  /** Sous le titre : la traversée en quelques pastilles. */
  children?: ReactNode;
  /** À droite du bloc marine (grand écran). */
  aside?: ReactNode;
}

/**
 * En-tête de chaque étape, sur le modèle de la page d'accueil de corsica-ferries.fr : photo de mer
 * sous un voile bleu nuit, bloc marine aux angles droits, titre en capitales.
 * La photo est une photo d'illustration (un autre navire de la compagnie, le Mega Express, à Bastia),
 * créditée en bas à droite comme l'exige sa licence (CC BY-SA 2.5, Wikimedia Commons).
 */
export function StepHero({ step, title, lead, children, aside }: Props) {
  return <section className="fp-stephero" data-step={step} aria-labelledby="fp-stephero-title">
    <div className="fp-stephero__photo" aria-hidden><img src={photo} alt="" /></div>
    <div className="fp-stephero__inner">
      <div className="fp-stephero__panel">
        <p className="fp-stephero__eyebrow"><span>Étape {step}</span> sur 3</p>
        <h1 id="fp-stephero-title" className="fp-stephero__title" tabIndex={-1}>{title}</h1>
        {lead && <p className="fp-stephero__lead">{lead}</p>}
        {children}
      </div>
      {aside && <div className="fp-stephero__aside">{aside}</div>}
    </div>
    <svg className="fp-stephero__waves" viewBox="0 0 1440 60" preserveAspectRatio="none" aria-hidden>
      <path className="fp-stephero__wave fp-stephero__wave--back" d="M0 34 C 180 10 360 10 540 30 S 900 54 1080 32 S 1320 12 1440 26 V60 H0 Z" />
      <path className="fp-stephero__wave fp-stephero__wave--front" d="M0 42 C 200 24 400 26 600 40 S 1000 58 1200 40 S 1380 30 1440 38 V60 H0 Z" />
    </svg>
    <p className="fp-stephero__credit">Photo d’illustration : le Mega Express entre au port de Bastia · Lundeux, CC BY-SA 2.5, Wikimedia Commons</p>
  </section>;
}

/** La réservation en pastilles, sous le titre de l'étape 1 : uniquement ce que l'API fournit. */
export function TripChips() {
  const data = useBooking(s => s.data);
  if (!data) return null;
  const trip = data.traversee ? crossingInfo(data.traversee) : null;
  const p = data.passagers;
  const people = [...passengerParts(p), p.animaux > 0 ? (p.animaux > 1 ? `${p.animaux} animaux` : '1 animal') : null].filter(Boolean).join(', ');
  const booked = bookedCabinsLabel(data) ?? `${data.nbCabinesAChoisir} cabine${data.nbCabinesAChoisir > 1 ? 's' : ''} à choisir`;
  const mock = getApi()?.mode === 'mock';
  return <ul className="fp-stephero__chips" aria-label="Votre réservation">
    {data.traversee && <li data-chip="route"><Ship className="fp-icon" aria-hidden />
      {trip?.departure && trip.arrival
        ? <span><strong>{trip.departure}</strong> {data.traversee.depart} → <strong>{trip.arrival}</strong> {data.traversee.arrivee}{trip.arrivalDay && ` ${trip.arrivalDay}`}</span>
        : <span>{trip?.route}</span>}
    </li>}
    {trip?.date && <li data-chip="date"><CalendarDays className="fp-icon" aria-hidden /> {trip.date}</li>}
    {people && <li data-chip="people"><Users className="fp-icon" aria-hidden /> {people}</li>}
    <li data-chip="booked"><BedDouble className="fp-icon" aria-hidden /> {booked.charAt(0).toUpperCase() + booked.slice(1)}</li>
    <li data-chip="ref"><Ticket className="fp-icon" aria-hidden /> Réservation {data.reservationId}</li>
    {(data.source === 'fictif' || mock) && <li className="fp-stephero__sim">{mock ? 'API simulée' : 'Réservation de démonstration'} · données fictives</li>}
  </ul>;
}
