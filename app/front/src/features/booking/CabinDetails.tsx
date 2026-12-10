import { useState } from 'react';
import { Accessibility, BedDouble, KeyRound, MapPin, PawPrint, Rotate3d, Users } from 'lucide-react';
import type { Cabin } from '../../types/api';
import type { PlanCabin } from '../../types/ship';
import { useBooking } from '../../stores/bookingStore';
import { describePlace } from '../navigation/positioning';
import { typeLabel } from './filters';
import type { Recommendation } from './recommendation';
import { VerdictList } from './VerdictList';
import { showcaseFor } from '../../data/cabinPhotos';
import { CabinTour } from '../../components/CabinTour';

interface Props {
  numero: string | null;
  cabin: Cabin | undefined;
  plan: PlanCabin | undefined;
  /** Cabine présente sur un plan mais non proposée pour cette réservation. */
  planOnly?: { deck: number; cabin: PlanCabin } | null;
  recommendation: Recommendation | undefined;
  onShowOnPlan?: (cabin: Cabin) => void;
  compact?: boolean;
}

function Spec({ on, icon, children }: { on: boolean; icon: React.ReactNode; children: React.ReactNode }) {
  return <li className="fp-spec" data-off={!on}>{icon}<span>{children}</span></li>;
}

export function CabinDetails({ numero, cabin, plan, planOnly, recommendation, onShowOnPlan, compact }: Props) {
  const { selected, toggle, data, submit } = useBooking();
  const [touring, setTouring] = useState(false);

  if (!numero) {
    return <section className="fp-panel fp-details" data-empty="true" aria-label="Détail de la cabine">
      <div className="fp-details__info fp-stack">
        <h2 className="fp-subtitle">Détail de la cabine</h2>
        <p className="fp-muted">Touchez une cabine proposée sur le plan (numéro sur fond vert) ou dans la liste pour voir ses caractéristiques ici.</p>
      </div>
    </section>;
  }

  if (!cabin) {
    return <section className="fp-panel fp-details" aria-live="polite" aria-label={`Cabine ${numero}`}>
      <div className="fp-details__info fp-stack">
      <h3>Cabine {numero}</h3>
      <p>{planOnly
        ? `Présente sur le plan du pont ${planOnly.deck} (${describePlace(planOnly.cabin)}), mais non proposée pour votre réservation (attribuée, indisponible ou d’une autre catégorie).`
        : 'Cette cabine n’est pas proposée pour votre réservation.'}</p>
      </div>
    </section>;
  }

  const isSelected = selected.includes(cabin.numero);
  const max = data?.nbCabinesAChoisir ?? 0;
  const full = !isSelected && selected.length >= max;
  const showcase = showcaseFor(cabin.type);

  return <section className="fp-panel fp-details" aria-live="polite" aria-label={`Cabine ${cabin.numero}`}>
    <div className="fp-details__info fp-stack">
    {!compact && <p className="fp-subtitle">Détail de la cabine</p>}
    <div className="fp-row fp-row--between">
      <h3>Cabine {cabin.numero}</h3>
      {isSelected && <span className="fp-badge fp-badge--navy">✓ Sélectionnée</span>}
    </div>
    <p className="fp-row fp-small"><MapPin className="fp-icon" aria-hidden />
      {plan ? `Pont ${cabin.pont}, ${describePlace(plan)}` : `Pont ${cabin.pont} — emplacement absent des plans fournis`}
    </p>
    {showcase && <button type="button" className="fp-visit" onClick={() => setTouring(true)} aria-label={`Visiter ce type de cabine : ${showcase.title}`}>
      <img src={showcase.photos[0]} alt="" loading="lazy" />
      <span><Rotate3d aria-hidden /> Visiter la cabine</span>
    </button>}
    <ul className="fp-specs">
      <Spec on icon={<BedDouble className="fp-icon" aria-hidden />}>{typeLabel(cabin.type)}</Spec>
      <Spec on icon={<Users className="fp-icon" aria-hidden />}>{cabin.capacite} place{cabin.capacite > 1 ? 's' : ''}</Spec>
      <Spec on={cabin.accessiblePMR} icon={<Accessibility className="fp-icon" aria-hidden />}>{cabin.accessiblePMR ? 'Accessible PMR' : 'Non indiquée PMR'}</Spec>
      <Spec on={cabin.animauxAcceptes} icon={<PawPrint className="fp-icon" aria-hidden />}>{cabin.animauxAcceptes ? 'Animaux acceptés' : 'Sans animaux'}</Spec>
      <Spec on={cabin.serrureConnectee} icon={<KeyRound className="fp-icon" aria-hidden />}>{cabin.serrureConnectee ? 'Serrure connectée' : 'Serrure classique'}</Spec>
    </ul>
    {cabin.serrureConnectee && <p className="fp-small fp-muted">Serrure connectée : information affichée uniquement. Le module n’ouvre aucune porte.</p>}
    {recommendation && <details className="fp-reco" open={!compact}>
      <summary>Selon vos réponses au conseiller <span className="fp-badge">{recommendation.score}/{recommendation.max} pts</span></summary>
      <VerdictList criteria={recommendation.criteria} />
    </details>}
    </div>
    <div className="fp-details__actions fp-stack">
      <button type="button" className={`fp-btn fp-btn--lg fp-btn--block ${isSelected ? 'fp-btn--outline' : 'fp-btn--primary'}`}
        onClick={() => toggle(cabin.numero)} disabled={submit.status === 'sending'} aria-pressed={isSelected}>
        {isSelected ? 'Retirer de ma sélection' : full ? `Limite atteinte (${max})` : 'Choisir cette cabine'}
      </button>
      {plan && onShowOnPlan && <button type="button" className="fp-btn fp-btn--ghost fp-btn--sm" onClick={() => onShowOnPlan(cabin)}>
        <MapPin className="fp-icon" aria-hidden /> Centrer sur le plan
      </button>}
    </div>
    {touring && showcase && <CabinTour showcase={showcase} cabinLabel={`Cabine ${cabin.numero} · photos d’illustration`} onClose={() => setTouring(false)} />}
  </section>;
}
