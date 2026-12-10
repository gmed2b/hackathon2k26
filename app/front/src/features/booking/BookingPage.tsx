import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Map as MapIcon, RefreshCw } from 'lucide-react';
import { useApp } from '../../app/context';
import { Notice } from '../../components/Notice';
import { BottomSheet } from '../../components/BottomSheet';
import { useIsMobile } from '../../hooks/useMediaQuery';
import { getApi, useBooking } from '../../stores/bookingStore';
import { useAdvisor, type BookingScreen } from '../../stores/advisorStore';
import { useViewer } from '../../stores/viewerStore';
import { locateNumber } from '../../data/ships';
import { describePlace } from '../navigation/positioning';
import { ShipViewer } from '../viewer/ShipViewer';
import { AdviceView } from './advisor/AdviceView';
import { CabinAdvisor } from './advisor/CabinAdvisor';
import type { Combo } from './advisor/combos';
import type { AdvisorContext } from './advisor/questions';
import { CabinDetails } from './CabinDetails';
import { CabinList } from './CabinList';
import { FiltersPanel } from './FiltersPanel';
import { RecapView } from './RecapView';
import { ReservationBand } from './ReservationBand';
import { CabinPanel } from './CabinPanel';
import { WelcomeView } from './WelcomeView';
import { SelectionBar } from './SelectionBar';
import { typeLabel } from './filters';
import { useBookingView } from './useBookingView';

const STEPS = ['Vos préférences', 'Vos cabines', 'Validation'];
const STEP_OF: Record<BookingScreen, number> = { accueil: 0, questions: 0, conseils: 1, plan: 1, recap: 2 };
const EYEBROW: Record<BookingScreen, string> = {
  accueil: 'Votre cabine', questions: 'Conseiller cabine', conseils: 'Conseiller cabine', plan: 'Choisir sur le plan', recap: 'Validation',
};

/**
 * Choix de la cabine, une fois la réservation faite et payée sur le site (maquettes W01 à W09, sans
 * le tunnel de réservation). L'accueil rappelle ce que la réservation dit déjà (rien à ressaisir) et
 * montre les cabines en photos, puis le choix se fait en trois étapes, un écran à la fois :
 * 1. le conseiller pose ses questions (type de cabine d'abord) ;
 * 2. il propose des cabines, expliquées et situées sur le plan — ou l'on choisit soi-même sur le plan ;
 * 3. on relit son choix et on valide.
 */
export function BookingPage() {
  const { runtime, ship } = useApp();
  const booking = useBooking();
  const { data, status, loadError, focused, notice, submit } = booking;
  const view = useBookingView(ship);
  const setDeck = useViewer(s => s.setDeck);
  const deck = useViewer(s => s.deck);
  const { bind, phase, screen, back, preview, go } = useAdvisor();
  const isMobile = useIsMobile();
  const [sheet, setSheet] = useState(false);
  const [planOnly, setPlanOnly] = useState<{ deck: number; numero: string } | null>(null);
  const initialDeckFor = useRef<string | null>(null);
  const top = useRef<HTMLDivElement>(null);
  const planRef = useRef<HTMLDivElement>(null);
  const shown = useRef(screen);
  const config = ship.config;
  const api = getApi();

  useEffect(() => {
    if (booking.reservationId !== runtime.reservationId || booking.status === 'idle') void booking.load(runtime.reservationId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runtime.reservationId]);

  // Le parcours et la conversation suivent la réservation chargée.
  useEffect(() => { if (data) bind(data.reservationId); }, [data, bind]);

  // À l'arrivée des données : afficher le pont qui contient le plus de cabines proposées.
  useEffect(() => {
    if (!data || initialDeckFor.current === data.reservationId) return;
    initialDeckFor.current = data.reservationId;
    const best = [...view.countByDeck].sort((a, b) => b[1] - a[1])[0];
    if (best && !view.countByDeck.get(deck)) setDeck(best[0]);
  }, [data, view.countByDeck, deck, setDeck]);

  // Nouvel écran : on repart du haut de la page et le focus va sur son titre
  // (le bouton qui vient d'être activé a disparu avec l'écran précédent).
  useEffect(() => {
    if (shown.current === screen) return;
    shown.current = screen;
    top.current?.scrollIntoView({ block: 'start' });
    requestAnimationFrame(() => top.current?.querySelector<HTMLElement>('.fp-flow-body h2[tabindex="-1"]')?.focus({ preventScroll: true }));
  }, [screen]);

  // Écran des conseils : la fiche de droite montre d'emblée la première cabine de la proposition affichée.
  const shownCombo = phase === 'done' ? view.advice?.combos[Math.min(preview, Math.max(0, (view.advice?.combos.length ?? 1) - 1))] : undefined;
  const comboKey = shownCombo?.cabins.map(c => c.numero).join('+') ?? '';
  useEffect(() => {
    if (screen !== 'conseils' || !shownCombo?.cabins.length) return;
    const current = useBooking.getState().focused;
    if (!current || !shownCombo.cabins.some(c => c.numero === current)) booking.focus(shownCombo.cabins[0].numero);
  }, [screen, comboKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const ctx = useMemo<AdvisorContext | null>(() => data ? {
    passengers: data.passagers, required: data.nbCabinesAChoisir, cabins: data.cabinesDisponibles, services: ship.services,
  } : null, [data, ship.services]);

  const focusCabin = useCallback((numero: string, opts: { openSheet?: boolean } = {}) => {
    setPlanOnly(null);
    const cabin = view.byNumero.get(numero);
    if (cabin && view.locate(cabin)) setDeck(cabin.pont);
    booking.focus(numero);
    if (isMobile && opts.openSheet !== false) setSheet(true);
  }, [view, setDeck, booking, isMobile]);

  const describe = useCallback((numero: string) => {
    const cabin = view.byNumero.get(numero);
    if (!cabin) return null;
    const plan = view.locate(cabin);
    const extras = [cabin.animauxAcceptes && 'animaux acceptés', cabin.accessiblePMR && 'accessible', cabin.serrureConnectee && 's’ouvre avec le téléphone']
      .filter(Boolean).join(' · ');
    return {
      title: `Cabine ${numero}`,
      lines: [`${typeLabel(cabin.type)} · ${cabin.capacite} place${cabin.capacite > 1 ? 's' : ''}`, plan ? describePlace(plan) : '', extras].filter(Boolean),
    };
  }, [view]);

  /** Ouvre le plan, sur le pont de la proposition affichée s'il y en a une. */
  const openPlan = () => {
    const combo = phase === 'done' ? view.advice?.combos[Math.min(preview, (view.advice?.combos.length ?? 1) - 1)] : undefined;
    const first = combo?.cabins.find(c => view.locate(c));
    if (first) setDeck(first.pont);
    go('plan');
  };

  const choose = (combo: Combo) => {
    booking.setSelection(combo.cabins.map(c => c.numero));
    go('recap');
  };

  const onSearch = (q: string): string => {
    const cabin = view.byNumero.get(q);
    const toPlan = () => planRef.current?.scrollIntoView({ block: 'start' });
    if (cabin) {
      focusCabin(q, { openSheet: false });
      toPlan();
      return view.locate(cabin) ? `Cabine ${q} : pont ${cabin.pont}, affichée sur le plan.` : `Cabine ${q} : proposée, pont ${cabin.pont} (emplacement absent des plans fournis).`;
    }
    const found = locateNumber(config, q);
    if (found.length) {
      setDeck(found[0].deck);
      booking.focus(q);
      setPlanOnly({ deck: found[0].deck, numero: q });
      toPlan();
      return `Cabine ${q} : présente sur le plan du pont ${found[0].deck}, mais non proposée pour votre réservation.`;
    }
    return `Cabine ${q} introuvable sur les plans fournis et dans votre réservation.`;
  };

  if (status === 'loading' && !data) {
    return <div className="fp-stack" role="status" aria-live="polite"><p className="fp-title">Chargement de vos cabines…</p></div>;
  }
  if (status === 'error' || !data || !ctx) {
    return <div className="fp-stack" style={{ maxWidth: 640 }}>
      <h1 className="fp-title fp-title--accent">Choix de cabine</h1>
      <Notice tone="error" live title="Impossible de charger votre réservation">{loadError ?? 'Erreur inconnue.'}</Notice>
      {import.meta.env.DEV && api?.mode === 'http' && <p className="fp-small fp-muted">
        Développement : le backend de l’équipe doit tourner sur le port 8000 (<code>uv run fastapi dev app/main.py</code> dans <code>back/</code>).
        Ajoutez <code>?mock</code> à l’adresse pour utiliser l’API simulée en mémoire.
      </p>}
      <button type="button" className="fp-btn fp-btn--primary" onClick={() => void booking.load(runtime.reservationId)}>
        <RefreshCw className="fp-icon" aria-hidden /> Réessayer
      </button>
    </div>;
  }

  const p = data.passagers;
  const required = data.nbCabinesAChoisir;
  // Écran demandé mais pas encore disponible (conseils sans réponses) : retour aux questions.
  const current: BookingScreen = screen === 'conseils' && !(phase === 'done' && view.advice) ? 'questions' : screen;
  const step = STEP_OF[current];
  const offeredDecks = [...view.countByDeck.keys()];

  const focusedCabin = focused ? view.byNumero.get(focused) : undefined;
  const planOnlyInfo = planOnly && focused === planOnly.numero
    ? locateNumber(config, planOnly.numero).map(f => ({ deck: f.deck, cabin: f.cabin }))[0] ?? null : null;
  // Fiche de la cabine cliquée : colonne de droite (page autonome), sous le plan (mode intégré)
  // ou panneau du bas (mobile).
  const showPanel = !runtime.embedded && !isMobile && (current === 'conseils' || current === 'plan');
  const details = <CabinDetails numero={focused} cabin={focusedCabin} plan={focusedCabin ? view.locate(focusedCabin) : undefined}
    planOnly={planOnlyInfo} recommendation={focused && phase === 'done' ? view.recommendationFor.get(focused) : undefined}
    onShowOnPlan={c => {
      setDeck(c.pont); booking.focus(c.numero); setSheet(false);
      if (current === 'plan') planRef.current?.scrollIntoView({ block: 'start' }); else go('plan');
    }} compact={isMobile} />;
  const badge = (d: number) => {
    const n = view.countByDeck.get(d);
    return n ? `${n} proposée${n > 1 ? 's' : ''}` : config.decks.find(x => x.number === d)?.status === 'plan' ? 'aucune' : null;
  };

  const many = required > 1;
  const already = data.cabinesChoisies.length > 0;
  const lead = current !== 'accueil' ? null
    : already ? `Vous avez déjà choisi ${data.cabinesChoisies.length > 1 ? 'les cabines' : 'la cabine'} ${data.cabinesChoisies.join(' et ')}. Vous pouvez encore changer.`
      : `${data.cabinesDisponibles.length} cabine${data.cabinesDisponibles.length > 1 ? 's sont libres' : ' est libre'} dans votre catégorie. Vérifions ensemble ${many ? 'lesquelles vous conviennent' : 'laquelle vous convient'}.`;

  return <div className="fp-flow fp-checkin" ref={top} data-screen={current} data-standalone={!runtime.embedded} data-panel={showPanel}>
    {!runtime.embedded && <ReservationBand />}
    <div className="fp-checkin__cols">
    <div className="fp-checkin__main">
    <div className="fp-flow-head">
      <div>
        {!runtime.embedded && <p className="fp-eyebrow">{EYEBROW[current]}</p>}
        <h1 className="fp-title fp-title--accent">{runtime.embedded ? 'Choisir mon emplacement cabine' : many ? 'Choisissons vos cabines' : 'Choisissons votre cabine'}</h1>
        {lead && <p className="fp-flow-head__lead">{lead}</p>}
        {runtime.embedded
          ? <p className="fp-flow-head__trip">
            Réservation <strong>{data.reservationId}</strong> · {p.adultes + p.enfants} passager{p.adultes + p.enfants > 1 ? 's' : ''}
            {p.animaux ? ` et ${p.animaux > 1 ? `${p.animaux} animaux` : '1 animal'}` : ''} · <strong>{required} cabine{many ? 's' : ''} à choisir</strong>
            {api?.mode === 'mock' && <span className="fp-badge fp-badge--sim">API simulée · données fictives</span>}
          </p>
          : api?.mode === 'mock' && <p className="fp-flow-head__trip"><span className="fp-badge fp-badge--sim">API simulée · données fictives</span></p>}
      </div>
      {runtime.embedded && submit.status !== 'confirmed' && <button type="button" className="fp-btn fp-btn--ghost fp-btn--sm" onClick={booking.cancel}>Annuler et revenir</button>}
    </div>

    {current !== 'accueil' && <ol className="fp-steps-bar" aria-label="Étapes">
      {STEPS.map((label, i) => <li key={label} aria-current={i === step ? 'step' : undefined} data-done={i < step}>
        <span aria-hidden>{i < step ? '✓' : i + 1}</span>{label}
      </li>)}
    </ol>}

    {notice && <Notice tone={notice.tone} live action={<button type="button" className="fp-btn fp-btn--sm fp-btn--ghost" onClick={booking.dismissNotice}>Fermer</button>}>{notice.text}</Notice>}
    {current !== 'questions' && view.unlocated.length > 0 && <Notice tone="info" title={`${view.unlocated.length} cabine${view.unlocated.length > 1 ? 's' : ''} hors des plans fournis`}>
      Cabine{view.unlocated.length > 1 ? 's' : ''} {view.unlocated.map(c => `${c.numero} (pont ${c.pont})`).join(', ')} : emplacement absent des plans transmis. Elle{view.unlocated.length > 1 ? 's restent' : ' reste'} choisissable{view.unlocated.length > 1 ? 's' : ''}.
    </Notice>}

    {current === 'accueil' && <div className="fp-flow-body">
      <WelcomeView data={data} showKnown={runtime.embedded} onGuide={() => go('questions')} onPlan={openPlan} />
    </div>}

    {current === 'questions' && <div className="fp-flow-body fp-flow-body--narrow">
      <CabinAdvisor ctx={ctx} />
      <div className="fp-flow-links fp-flow-links--center">
        <button type="button" className="fp-btn fp-btn--ghost" onClick={openPlan}><MapIcon className="fp-icon" aria-hidden /> Je préfère choisir moi-même sur le plan</button>
      </div>
    </div>}

    {current === 'conseils' && view.advice && <div className="fp-flow-body">
      <AdviceView advice={view.advice} ship={config} visuals={view.visuals} locate={view.locate} onChoose={choose} onManual={openPlan} describe={describe}
        focused={focused} onCabin={n => focusCabin(n)} />
    </div>}

    {current === 'plan' && <div className="fp-flow-body fp-manual">
      <div className="fp-manual__head">
        <div>
          <h2 className="fp-manual__title" tabIndex={-1}>Choisissez sur le plan</h2>
          <p className="fp-muted">Touchez une cabine proposée (numéro sur fond vert) pour voir ses détails et la choisir.</p>
        </div>
        <button type="button" className="fp-btn fp-btn--ghost fp-btn--sm" onClick={() => go(phase === 'done' ? 'conseils' : 'questions')}>
          <ArrowLeft className="fp-icon" aria-hidden /> {phase === 'done' ? 'Revenir aux conseils' : 'Me faire conseiller'}
        </button>
      </div>
      <div ref={planRef} className="fp-manual__plan">
        <ShipViewer ship={config} visuals={view.visuals} focused={focused} onCabin={n => focusCabin(n)} deckBadge={badge} describe={describe}
          decks={offeredDecks} wheelZoom={false} below={runtime.embedded && !isMobile && details}
          description={<p>Les cabines proposées sont aussi listées sous le plan, avec leurs caractéristiques et un bouton de sélection.</p>} />
      </div>
      <details className="fp-more">
        <summary>Rechercher un numéro, filtrer ou voir la liste des cabines</summary>
        <div className="fp-more__body">
          <FiltersPanel types={[...new Set(view.cabins.map(c => c.type))]} maxCapacity={Math.max(1, ...view.cabins.map(c => c.capacite))} onSearch={onSearch} />
          <CabinList cabins={view.filtered} total={view.cabins.length} locate={view.locate} recommended={view.recommended} onFocus={n => focusCabin(n)} />
        </div>
      </details>
      <SelectionBar selectedCabins={view.selectedCabins} onFocus={n => { focusCabin(n, { openSheet: false }); planRef.current?.scrollIntoView({ block: 'start' }); }}
        onContinue={() => go('recap')} />
    </div>}

    {current === 'recap' && <div className="fp-flow-body fp-flow-body--narrow">
      <RecapView selectedCabins={view.selectedCabins} locate={view.locate}
        onBack={() => go(back === 'conseils' && phase === 'done' ? 'conseils' : 'plan')} />
    </div>}
    </div>
    {showPanel && <CabinPanel hasFocus={!!focused}>{details}</CabinPanel>}
    </div>
    {(current === 'plan' || current === 'conseils') && <BottomSheet open={isMobile && sheet} title={focused ? `Cabine ${focused}` : 'Cabine'} onClose={() => setSheet(false)}>{details}</BottomSheet>}
  </div>;
}
