import { useState } from 'react';
import { Accessibility, Images, KeyRound, MapPin, PawPrint, Star, X } from 'lucide-react';
import { useBooking } from '../../stores/bookingStore';
import { showcaseFor } from '../../data/cabinPhotos';
import { CabinTour } from '../../components/CabinTour';
import type { Cabin } from '../../types/api';
import type { PlanCabin } from '../../types/ship';
import { describePlace } from '../navigation/positioning';
import { typeLabel } from './filters';

interface Props {
  numero: string;
  cabin?: Cabin;
  plan?: PlanCabin;
  /** Cabine présente sur le plan mais non proposée pour la réservation. */
  planOnly?: { deck: number; cabin: PlanCabin } | null;
  /** Autres cabines de la proposition du conseiller, si celle-ci en fait partie. */
  advisedWith?: string[] | null;
  onShow: (numero: string) => void;
  onClose: () => void;
}

/**
 * Fiche de la cabine affichée sur le plan, posée sur le plan lui-même : photo, emplacement,
 * équipements et bouton pour la choisir, sans quitter le plan ni descendre dans la page.
 * La photo est celle du TYPE de cabine (photo d'illustration), jamais présentée comme la cabine exacte.
 */
export function PlanCabinCard({ numero, cabin, plan, planOnly, advisedWith, onShow, onClose }: Props) {
  const { selected, toggle, data, submit } = useBooking();
  const [touring, setTouring] = useState(false);
  const close = <button type="button" className="fp-pcard__close" onClick={onClose} aria-label="Fermer la fiche"><X className="fp-icon" aria-hidden /></button>;

  if (!cabin) {
    return <section className="fp-pcard" aria-live="polite" aria-label={`Cabine ${numero}`}>
      <div className="fp-pcard__head"><h3>Cabine {numero}</h3>{close}</div>
      <p className="fp-small">{planOnly
        ? `Pont ${planOnly.deck}, ${describePlace(planOnly.cabin)}. Elle n’est pas proposée pour votre réservation (attribuée, indisponible ou d’une autre catégorie).`
        : 'Cette cabine n’est pas proposée pour votre réservation.'}</p>
    </section>;
  }

  const isSelected = selected.includes(cabin.numero);
  const max = data?.nbCabinesAChoisir ?? 0;
  const full = !isSelected && selected.length >= max;
  const showcase = showcaseFor(cabin.type);
  const advised = !!advisedWith;

  return <section className="fp-pcard" aria-live="polite" aria-label={`Cabine ${cabin.numero}`} data-advised={advised}>
    <div className="fp-pcard__head">
      <h3>Cabine {cabin.numero}</h3>
      {advised && <span className="fp-badge fp-badge--advised"><Star className="fp-icon" aria-hidden /> Conseillée</span>}
      {isSelected && <span className="fp-badge fp-badge--navy">✓ Choisie</span>}
      {close}
    </div>
    <div className="fp-pcard__body">
      {showcase && <button type="button" className="fp-pcard__photo" onClick={() => setTouring(true)} aria-label={`Voir les photos : ${showcase.title}`}>
        <img src={showcase.photos[0]} alt="" loading="lazy" />
        <span><Images className="fp-icon" aria-hidden /> {showcase.photos.length}</span>
      </button>}
      <div className="fp-pcard__info">
        <p><strong>{typeLabel(cabin.type)}</strong> · {cabin.capacite} place{cabin.capacite > 1 ? 's' : ''}</p>
        <p className="fp-pcard__where"><MapPin className="fp-icon" aria-hidden />
          {plan ? `Pont ${cabin.pont}, ${describePlace(plan)}` : `Pont ${cabin.pont} — emplacement absent des plans fournis`}</p>
        {(cabin.animauxAcceptes || cabin.accessiblePMR || cabin.serrureConnectee) && <p className="fp-pcard__extras">
          {cabin.animauxAcceptes && <span><PawPrint className="fp-icon" aria-hidden /> Animaux acceptés</span>}
          {cabin.accessiblePMR && <span><Accessibility className="fp-icon" aria-hidden /> Accessible</span>}
          {cabin.serrureConnectee && <span><KeyRound className="fp-icon" aria-hidden /> S’ouvre avec le téléphone</span>}
        </p>}
        {showcase && <small className="fp-pcard__note">Photo d’illustration du type de cabine</small>}
      </div>
    </div>
    {advisedWith && advisedWith.length > 0 && <p className="fp-pcard__with">
      Conseillée avec {advisedWith.length > 1 ? 'les cabines' : 'la cabine'}{' '}
      {advisedWith.map((n, i) => <span key={n}>{i > 0 && ', '}<button type="button" className="fp-pcard__link" onClick={() => onShow(n)}>{n}</button></span>)}
    </p>}
    <button type="button" className={`fp-btn fp-btn--block ${isSelected ? 'fp-btn--outline' : 'fp-btn--primary'}`}
      onClick={() => toggle(cabin.numero)} disabled={submit.status === 'sending'} aria-pressed={isSelected}>
      {isSelected ? 'Retirer de ma sélection' : full ? `Limite atteinte (${max})` : 'Choisir cette cabine'}
    </button>
    {touring && showcase && <CabinTour showcase={showcase} cabinLabel={`Cabine ${cabin.numero} · photos d’illustration`} onClose={() => setTouring(false)} />}
  </section>;
}
