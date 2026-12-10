import { useState } from 'react';
import { Accessibility, ArrowRight, BedDouble, Car, Check, Clock, Map as MapIcon, Moon, PawPrint, Rotate3d, Sparkles, Users } from 'lucide-react';
import type { ReservationCabins } from '../../types/api';
import { CABIN_SHOWCASES, type CabinShowcase } from '../../data/cabinPhotos';
import { CabinTour } from '../../components/CabinTour';
import { knownFacts, type FactIcon } from './reservationInfo';

const ICONS: Record<FactIcon, typeof Users> = { users: Users, paw: PawPrint, accessibility: Accessibility, car: Car, moon: Moon, clock: Clock, bed: BedDouble };

interface Props {
  data: ReservationCabins;
  /** En page autonome, ces informations sont dans le bandeau « Votre réservation » du haut. */
  showKnown?: boolean;
  onGuide: () => void;
  onPlan: () => void;
}

/**
 * Accueil du choix de cabine (maquette W01) : ce que la réservation dit déjà,
 * puis deux chemins — se laisser guider, ou choisir soi-même sur le plan.
 */
export function WelcomeView({ data, showKnown = true, onGuide, onPlan }: Props) {
  const [tour, setTour] = useState<CabinShowcase | null>(null);
  const facts = knownFacts(data);
  const many = data.nbCabinesAChoisir > 1;
  const showcases = CABIN_SHOWCASES.filter(s => s.photos.length > 0);
  // Catégorie payée : fournie par le backend, sinon déduite quand toutes les cabines proposées ont le même type.
  const types = [...new Set(data.cabinesDisponibles.map(c => c.type))];
  const category = data.categorie ?? (types.length === 1 ? types[0] : null);

  return <div className="fp-welcome">
    {showKnown && <section className="fp-wcard" aria-labelledby="fp-known-title">
      <div className="fp-wcard__head">
        <h2 id="fp-known-title" tabIndex={-1}>Ce que nous savons déjà</h2>
        <span className="fp-tag fp-tag--ok"><Check className="fp-icon" aria-hidden /> Rien à ressaisir</span>
      </div>
      <ul className="fp-known">
        {facts.map(f => {
          const Icon = ICONS[f.icon];
          return <li key={f.label}><Icon className="fp-icon" aria-hidden /> {f.label}</li>;
        })}
      </ul>
    </section>}

    <div className="fp-paths">
      <section className="fp-wcard fp-path" data-primary="true" aria-labelledby="fp-path-guide">
        <div className="fp-path__head"><span className="fp-path__icon" aria-hidden><Sparkles /></span><h2 id="fp-path-guide">Laissez-vous guider</h2></div>
        <p>Quelques questions et nous vous proposons {many ? 'les cabines' : 'la cabine'} qui vous ressemble{many ? 'nt' : ''}, en expliquant pourquoi.</p>
        <button type="button" className="fp-btn fp-btn--primary" onClick={onGuide}>Trouver ma cabine <ArrowRight className="fp-icon" aria-hidden /></button>
      </section>
      <section className="fp-wcard fp-path" aria-labelledby="fp-path-plan">
        <div className="fp-path__head"><span className="fp-path__icon" aria-hidden><MapIcon /></span><h2 id="fp-path-plan">Choisir sur le plan</h2></div>
        <p>Parcourez le navire pont par pont et choisissez vous-même parmi les cabines libres de votre catégorie.</p>
        <button type="button" className="fp-btn fp-btn--secondary" onClick={onPlan}>Ouvrir le plan <ArrowRight className="fp-icon" aria-hidden /></button>
      </section>
    </div>

    {showcases.length > 0 && <section className="fp-wcard" aria-labelledby="fp-types-title">
      <div className="fp-wcard__head">
        <h2 id="fp-types-title">Les cabines du {data.navire}</h2>
        <span className="fp-wcard__hint">Photos d’illustration par type de cabine</span>
      </div>
      <ul className="fp-types">
        {showcases.map(s => <li key={s.key} data-current={s.key === category}>
          <button type="button" onClick={() => setTour(s)} aria-label={`Voir en grand : ${s.title}`}>
            <img src={s.photos[0]} alt="" loading="lazy" />
            <span className="fp-types__see"><Rotate3d className="fp-icon" aria-hidden /> Voir</span>
          </button>
          <p><strong>{s.title}</strong> <span>{s.key === category ? 'Votre catégorie' : s.tagline}</span></p>
        </li>)}
      </ul>
    </section>}

    {tour && <CabinTour showcase={tour} onClose={() => setTour(null)} />}
  </div>;
}
