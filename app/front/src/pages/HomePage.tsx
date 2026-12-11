import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { ArrowRight, BedDouble, ChevronRight, ClipboardCheck, MessagesSquare, Rotate3d } from 'lucide-react';
import { useApp, useShipReady } from '../app/context';
import { hrefFor, type Route } from '../app/runtime';
import { getApi } from '../stores/bookingStore';
import { decksWithPlan } from '../data/ships';
import { CABIN_SHOWCASES, type CabinShowcase } from '../data/cabinPhotos';
import { hasWebGL } from '../three/webgl';
import { DeckPlan2D } from '../features/viewer/DeckPlan2D';
import { shipSilhouetteUrl } from '../features/viewer/svgCompose';
import type { VisualsByDeck } from '../features/viewer/types';
import { CabinTour } from '../components/CabinTour';

const Ship3D = lazy(() => import('../three/Ship3D'));

/** Les trois écrans du parcours d'enregistrement (voir BookingPage). */
const STEPS = [
  { Icon: MessagesSquare, title: 'Vos préférences', text: 'Hublot, calme, animal, accessibilité : répondez à quelques questions.' },
  { Icon: BedDouble, title: 'Vos cabines', text: 'Un conseil expliqué, ou le choix libre sur le plan du navire.' },
  { Icon: Rotate3d, title: 'La visite', text: 'Regardez l’intérieur de la cabine avant de la choisir.' },
  { Icon: ClipboardCheck, title: 'Validation', text: 'Relisez votre sélection, puis validez.' },
];

const POINTS = [
  'Le pont entier, pas un tiers de pont',
  'Les ponts empilés, en 3D',
  'Chaque conseil est expliqué',
  'Ce qui n’est pas connu est dit',
];

type Demo = { label: string; route: Route; params: Record<string, string | null> };
/** Réservations de démonstration du backend de l'équipe (back/README.md). */
const BACKEND_DEMOS: Demo[] = [
  { label: 'Famille en voiture, 1 cabine avec hublot (FAMILLE-001)', route: 'booking', params: { reservationId: 'FAMILLE-001', mock: null } },
  { label: 'Groupe, 2 cabines sans hublot (EXEMPLE-001)', route: 'booking', params: { reservationId: 'EXEMPLE-001', mock: null } },
  { label: 'Passager à mobilité réduite (PMR-001)', route: 'booking', params: { reservationId: 'PMR-001', mock: null } },
  { label: 'Couple avec un chien (CHIEN-001)', route: 'booking', params: { reservationId: 'CHIEN-001', mock: null } },
  { label: 'Suite (SUITE-001)', route: 'booking', params: { reservationId: 'SUITE-001', mock: null } },
  { label: 'Démonstration à la fac, cabine 7213 ou 8014 (DEMO-FAC-001)', route: 'booking', params: { reservationId: 'DEMO-FAC-001', mock: null } },
];
/** Scénarios de l'API simulée en mémoire (sans backend). */
const MOCK_DEMOS: Demo[] = [
  { label: 'Démo sur plans réels (DEMO-PLAN-001)', route: 'booking', params: { reservationId: 'DEMO-PLAN-001', mock: 'normal' } },
  { label: 'Exemple d’API officiel (EXEMPLE-001)', route: 'booking', params: { reservationId: 'EXEMPLE-001', mock: 'normal' } },
  { label: 'Famille, réservation enregistrée du backend (FAMILLE-001)', route: 'booking', params: { reservationId: 'FAMILLE-001', mock: 'normal' } },
  { label: 'Démonstration à la fac (DEMO-FAC-001)', route: 'booking', params: { reservationId: 'DEMO-FAC-001', mock: 'normal' } },
  { label: 'Scénario conflit 409 (choisir 7140)', route: 'booking', params: { reservationId: 'DEMO-PLAN-001', mock: 'conflit' } },
  { label: 'Scénario erreur réseau', route: 'booking', params: { reservationId: 'DEMO-PLAN-001', mock: 'erreur-reseau' } },
];

/** Accueil de la version web : uniquement l'enregistrement et le choix de cabine. */
export function HomePage() {
  const { navigate, runtime } = useApp();
  const config = useShipReady().config;
  const silhouette = useMemo(() => shipSilhouetteUrl(config), [config]);
  // Aperçu : le pont qui compte le plus de cabines.
  const previewDeck = Object.values(config.plan.decks).sort((a, b) => b.cabinCount - a.cabinCount)[0]?.deck ?? config.decks[0]?.number ?? 0;
  const [tour, setTour] = useState<CabinShowcase | null>(null);
  const [webgl, setWebgl] = useState<boolean | null>(null);
  const [failed, setFailed] = useState(false);
  const visuals: VisualsByDeck = useMemo(() => new Map(), []);
  useEffect(() => setWebgl(runtime.webgl !== 'off' && hasWebGL()), [runtime.webgl]);

  const planDecks = decksWithPlan(config);
  const cabinDecks = Object.values(config.plan.decks).filter(d => d.cabinCount > 0).length;
  const cabinCount = Object.values(config.plan.decks).reduce((sum, d) => sum + d.cabinCount, 0);
  const showcases = CABIN_SHOWCASES.filter(s => s.photos.length > 0);

  const go = (route: Route, params: Record<string, string | null> = {}) => (e: React.MouseEvent) => {
    e.preventDefault();
    navigate(route, params);
  };

  return <div className="fp-web">
    {/* ---------- Bandeau d'ouverture ---------- */}
    <section className="fp-web-hero">
      <img className="fp-web-hero__ship" src={silhouette} alt="" aria-hidden />
      <div className="fp-web-hero__content">
        <p className="fp-web-eyebrow">Enregistrement en ligne · {config.name}</p>
        <h1>Choisissez votre cabine <em>en la voyant.</em></h1>
        <p className="fp-web-hero__lead">Voyez où elle se trouve sur le navire, visitez-la en images, puis validez votre choix en quelques minutes.</p>
        <div className="fp-web-checkin">
          <a className="fp-btn fp-btn--primary fp-btn--lg" href={hrefFor('booking')} onClick={go('booking')}>Commencer l’enregistrement <ArrowRight className="fp-icon" aria-hidden /></a>
          <p className="fp-web-checkin__help">
            Votre réservation {runtime.reservationId} est déjà connue : rien à ressaisir.
            Réservation de démonstration, aucune réservation réelle n’est modifiée.
          </p>
        </div>
      </div>
    </section>

    {/* ---------- Le parcours ---------- */}
    <ol className="fp-web-steps" aria-label="Les étapes de l’enregistrement">
      {STEPS.map(({ Icon, title, text }, i) => <li key={title}>
        <Icon aria-hidden />
        <strong><span>{i + 1}.</span> {title}</strong>
        <p>{text}</p>
      </li>)}
    </ol>

    {/* ---------- Le navire ---------- */}
    <section className="fp-web-about" aria-labelledby="fp-web-about-title">
      <div className="fp-web-about__text">
        <p className="fp-web-eyebrow">Le navire</p>
        <h2 id="fp-web-about-title">Sachez où vous dormirez avant d’embarquer.</h2>
        <p>Le plan du {config.name} est affiché pont par pont. Vous voyez d’un coup d’œil où se trouve chaque cabine proposée pour votre réservation.</p>
        <ul className="fp-web-points">
          {POINTS.map(p => <li key={p}><ChevronRight aria-hidden />{p}</li>)}
        </ul>
      </div>
      <img className="fp-web-about__ship" src={silhouette} alt={`Le ${config.name} vu de dessus (silhouette tirée du modèle du navire)`} />
      <div className="fp-web-about__side">
        <div className="fp-web-preview fp-stage" aria-label={`Aperçu des ponts du ${config.name}`}>
          {webgl && !failed
            ? <Suspense fallback={<p className="fp-stage__caption" role="status">Chargement de la vue 3D…</p>}>
              <Ship3D ship={config} deck={previewDeck} visuals={visuals} focused={null} camera="iso" layout="explode" ghostUpper={false}
                cameraRevision={0} onDeck={() => {}} onFailure={() => setFailed(true)} />
            </Suspense>
            : webgl !== null && <DeckPlan2D ship={config} deck={previewDeck} focused={null} minimap={false} />}
        </div>
        <p className="fp-web-preview__caption">Ponts {planDecks.join(', ')} tirés du modèle du navire (version {config.version}) · coque illustrative</p>
        <dl className="fp-web-stats">
          <div><dt>Cabines sur le plan</dt><dd>{cabinCount}</dd></div>
          <div><dt>Ponts de cabines</dt><dd>{cabinDecks}</dd></div>
          <div><dt>Types de cabine</dt><dd>{showcases.length}</dd></div>
          <div><dt>Étapes pour choisir</dt><dd>{STEPS.length}</dd></div>
        </dl>
      </div>
    </section>

    {/* ---------- Les cabines ---------- */}
    <section className="fp-web-cabins" id="fp-web-cabines" aria-labelledby="fp-web-cabins-title">
      <p className="fp-web-eyebrow">Les cabines</p>
      <h2 id="fp-web-cabins-title">Visitez votre cabine avant de la choisir.</h2>
      <p className="fp-web-cabins__lead">Ouvrez une cabine et faites glisser l’image pour regarder autour de vous.</p>
      <div className="fp-web-cards">
        {showcases.map(s => <article key={s.key} className="fp-web-card">
          <button type="button" className="fp-web-card__photo" onClick={() => setTour(s)} aria-label={`Visiter : ${s.title}`}>
            <img src={s.photos[0]} alt="" loading="lazy" />
            <span><Rotate3d aria-hidden /> Visiter</span>
          </button>
          <h3>{s.title}</h3>
          <p className="fp-web-card__tag">{s.tagline}</p>
          <p>{s.description}</p>
          <button type="button" className="fp-btn fp-web-btn-ghost" onClick={() => setTour(s)}>Visiter la cabine</button>
        </article>)}
      </div>
      <p className="fp-web-note">Photos d’illustration par type de cabine (© Corsica Ferries). L’aménagement exact peut varier selon le navire.</p>
    </section>

    {/* ---------- Appel final + scénarios du jury ---------- */}
    <section className="fp-web-cta">
      <h2>Prêt à choisir ?</h2>
      <a className="fp-btn fp-btn--primary fp-btn--lg" href={hrefFor('booking')} onClick={go('booking')}>Commencer l’enregistrement</a>
      <details className="fp-web-demos">
        <summary>Scénarios de démonstration (jury)</summary>
        <ul>
          {(getApi()?.mode === 'http' ? [...BACKEND_DEMOS, ...MOCK_DEMOS.map(d => ({ ...d, label: `API simulée · ${d.label}` }))] : MOCK_DEMOS).map(d => <li key={d.label}><a href={hrefFor(d.route, d.params)} onClick={go(d.route, d.params)}>{d.label}</a></li>)}
          <li><a href={hrefFor('booking', { embedded: 'true' })}>Mode intégré (sans en-tête)</a></li>
          <li><a href="host-demo.html">Page hôte de démonstration (iframe + événements)</a></li>
        </ul>
      </details>
    </section>

    {tour && <CabinTour showcase={tour} onClose={() => setTour(null)} />}
  </div>;
}
