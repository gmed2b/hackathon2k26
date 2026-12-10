import { useMemo, useRef, useState } from 'react';
import {
  Accessibility, Armchair, Baby, BedDouble, Car, Coffee, Compass, DoorOpen, Flower2, Gamepad2, Info, PawPrint,
  ShoppingBag, Toilet, Utensils, Wine, X,
} from 'lucide-react';
import { useApp } from '../../app/context';
import { Notice } from '../../components/Notice';
import { findPlanCabin } from '../../data/ships';
import { useViewer } from '../../stores/viewerStore';
import type { OnboardService, ServiceCategory } from '../../types/services';
import { describePlace } from '../navigation/positioning';
import { ShipViewer } from '../viewer/ShipViewer';
import type { VisualsByDeck } from '../viewer/types';

const ICON: Record<ServiceCategory, typeof Info> = {
  restaurant: Utensils, bar: Wine, cafe: Coffee, boutique: ShoppingBag, accueil: Info, toilettes: Toilet, animaux: PawPrint,
  enfants: Baby, loisirs: Gamepad2, 'bien-etre': Flower2, fauteuils: Armchair, cabines: BedDouble, garage: Car, autre: DoorOpen,
};
const FILTERS: { id: string; label: string; match: (s: OnboardService) => boolean }[] = [
  { id: 'all', label: 'Tout', match: () => true },
  { id: 'food', label: 'Restauration & bars', match: s => ['restaurant', 'bar', 'cafe'].includes(s.category) },
  { id: 'family', label: 'Famille & loisirs', match: s => ['enfants', 'loisirs', 'bien-etre', 'boutique'].includes(s.category) },
  { id: 'pmr', label: 'Accessibilité', match: s => !!s.accessible },
  { id: 'pets', label: 'Animaux', match: s => s.category === 'animaux' },
  { id: 'practical', label: 'Pratique', match: s => ['toilettes', 'accueil', 'garage', 'fauteuils', 'autre', 'cabines'].includes(s.category) },
];
const SIGNAGE = [
  { src: 'signage/panneau-pont-9.webp', caption: 'Panneau « Vous êtes ici », pont 9 (photo fournie pour le hackathon).' },
  { src: 'signage/panneau-pont-10.webp', caption: 'Panneau « Vous êtes ici », pont 10 (photo fournie pour le hackathon).' },
];

export function ExplorePage() {
  const { ship, navigate } = useApp();
  const config = ship.config;
  const viewer = useViewer();
  const [filter, setFilter] = useState('all');
  const [service, setService] = useState<OnboardService | null>(null);
  const [cabin, setCabin] = useState<string | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const base = config.backgroundUrl.replace(/background\.svg$/, '');

  const visuals: VisualsByDeck = useMemo(() => new Map(), []);
  const decks = [...config.decks].sort((a, b) => b.number - a.number);
  const services = ship.services.filter(FILTERS.find(f => f.id === filter)!.match);
  const cabinInfo = cabin ? findPlanCabin(config, viewer.deck, cabin) : undefined;

  const openService = (s: OnboardService) => {
    setService(s);
    viewer.setDeck(s.deck);
    dialog.current?.showModal();
  };

  return <>
    <div className="fp-page-head">
      <div>
        <h1 className="fp-title fp-title--accent">Explorer le {config.name}</h1>
        <p>Parcourez les ponts et les services du navire. Les cabines proviennent des plans officiels ; les services, de la signalétique du bord.</p>
      </div>
    </div>
    <div className="fp-explore">
      <div className="fp-stack">
        <ShipViewer ship={config} visuals={visuals} focused={cabin} legend="explore" interactiveAll
          highlightDecks={service ? [service.deck] : []} onCabin={n => setCabin(n)} />
        {cabin && <Notice tone="info" title={`Cabine ${cabin} · pont ${viewer.deck}`}
          action={<button type="button" className="fp-btn fp-btn--sm fp-btn--ghost" onClick={() => setCabin(null)}><X className="fp-icon" aria-hidden /> Fermer</button>}>
          {cabinInfo ? `Située ${describePlace(cabinInfo)}.` : ''} Sa disponibilité se consulte à l’étape « Installations » du check-in.
        </Notice>}
      </div>

      <div className="fp-stack fp-stack--lg">
        <section className="fp-panel fp-stack" aria-labelledby="fp-decks-title">
          <h2 id="fp-decks-title" className="fp-subtitle">Les ponts</h2>
          <div className="fp-deck-list">
            {decks.map(d => {
              const count = ship.services.filter(s => s.deck === d.number && s.category !== 'cabines').length;
              return <button key={d.number} type="button" className="fp-deck-row" aria-pressed={viewer.deck === d.number}
                onClick={() => viewer.setDeck(d.number)}>
                <span className="fp-deck-row__num" aria-hidden>{d.number}</span>
                <span><strong>Pont {d.number}</strong><br /><span className="fp-small">{d.summary}</span></span>
                <span className={`fp-badge${d.status === 'plan' ? ' fp-badge--ok' : ''}`}>{d.status === 'plan' ? `plan · ${config.plan.decks[String(d.number)]?.cabinCount ?? 0} cab.` : 'sans plan'}{count ? ` · ${count} serv.` : ''}</span>
              </button>;
            })}
          </div>
        </section>

        <section className="fp-panel fp-stack" aria-labelledby="fp-services-title">
          <h2 id="fp-services-title" className="fp-subtitle">Services à bord</h2>
          <div className="fp-chips" role="group" aria-label="Filtrer les services">
            {FILTERS.map(f => <button key={f.id} type="button" className="fp-chip" aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>{f.label}</button>)}
          </div>
          <ul className="fp-service-grid">
            {services.map(s => {
              const Icon = s.accessible ? Accessibility : ICON[s.category];
              return <li key={s.id}><button type="button" className="fp-service" onClick={() => openService(s)} aria-haspopup="dialog">
                <span className="fp-service__icon" aria-hidden><Icon className="fp-icon" /></span>
                <span><strong>{s.name}</strong><small>Pont {s.deck}{s.accessible ? ' · accessible' : ''}</small></span>
              </button></li>;
            })}
          </ul>
          <p className="fp-small fp-muted">Source : signalétique photographiée à bord. L’emplacement précis de chaque service sur son pont n’est pas fourni : seul le pont est indiqué.</p>
        </section>
      </div>
    </div>

    <dialog ref={dialog} className="fp-dialog" aria-labelledby="fp-service-title" onClose={() => setService(null)}>
      {service && <div className="fp-dialog__body">
        <div className="fp-row fp-row--between">
          <h2 id="fp-service-title" className="fp-title">{service.name}</h2>
          <button type="button" className="fp-btn fp-btn--icon fp-btn--ghost" aria-label="Fermer" onClick={() => dialog.current?.close()}><X className="fp-icon" aria-hidden /></button>
        </div>
        <ul className="fp-specs">
          <li className="fp-spec">Pont {service.deck}</li>
          <li className="fp-spec" data-off={!service.accessible}>{service.accessible ? 'Signalé accessible (pictogramme)' : 'Accessibilité non précisée'}</li>
        </ul>
        {service.note && <p className="fp-small">{service.note}</p>}
        <Notice tone="info">Emplacement précis sur le pont : <strong>non fourni</strong>. Repérez le pictogramme sur les panneaux « Vous êtes ici ».</Notice>
        <p className="fp-small fp-muted">Source : {service.source}.</p>
        <figure className="fp-photo">
          <img src={`${base}${SIGNAGE[service.deck === 10 ? 1 : 0].src}`} alt={`Panneau de signalétique du ${config.name} listant les services par pont`} loading="lazy" />
          <figcaption>{SIGNAGE[service.deck === 10 ? 1 : 0].caption}</figcaption>
        </figure>
        <div className="fp-row">
          <button type="button" className="fp-btn fp-btn--primary" onClick={() => { dialog.current?.close(); navigate('navigation', { to: `service:${service.id}` }); }}>
            <Compass className="fp-icon" aria-hidden /> M’y rendre
          </button>
          <button type="button" className="fp-btn fp-btn--outline" onClick={() => dialog.current?.close()}>Voir le pont {service.deck}</button>
        </div>
      </div>}
    </dialog>
  </>;
}
