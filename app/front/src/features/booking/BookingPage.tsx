import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { useApp } from '../../app/context';
import { Notice } from '../../components/Notice';
import { ShipLoading } from '../../components/ShipLoading';
import { useShip } from '../../stores/shipStore';
import { BottomSheet } from '../../components/BottomSheet';
import { useIsMobile } from '../../hooks/useMediaQuery';
import { getApi, useBooking } from '../../stores/bookingStore';
import { useAdvisor } from '../../stores/advisorStore';
import { useViewer } from '../../stores/viewerStore';
import { deckPhrase, locateNumber } from '../../data/ships';
import { describePlace } from '../navigation/positioning';
import { ShipViewer } from '../viewer/ShipViewer';
import { AdvisorDock, DOCK_PANEL_ID } from './AdvisorDock';
import { CabinAdvisor } from './advisor/CabinAdvisor';
import type { Combo } from './advisor/combos';
import type { AdvisorContext } from './advisor/questions';
import { CabinDetails } from './CabinDetails';
import { CabinList } from './CabinList';
import { FiltersPanel } from './FiltersPanel';
import { PlanCabinCard } from './PlanCabinCard';
import { RecapView } from './RecapView';
import { ReservationBand } from './ReservationBand';
import { SeaForecastChip } from './SeaForecastChip';
import { SelectionBar } from './SelectionBar';
import { StepBand } from './StepBand';
import { typeLabel } from './filters';
import { useBookingView } from './useBookingView';

/**
 * Choix de la cabine, une fois la réservation faite et payée sur le site (maquettes W01 à W09, sans
 * le tunnel de réservation). On clique une cabine du plan : sa fiche (photo, emplacement,
 * équipements) s'affiche sur le plan. Le conseiller pose ses questions ; dès la première réponse, le
 * plan se déplace vers la cabine conseillée (★), et chaque réponse affine le conseil.
 *
 * Page autonome : un parcours en étapes, annoncé dans la barre du haut.
 *  1. « Choisissez votre cabine » : le plan et, à sa droite, le conseiller, ouvert d'emblée (AdvisorDock) ;
 *     sa colonne se replie en une poignée, et le plan s'élargit. Sur téléphone : bouton rond et panneau du bas.
 *  2. « Continuer » : le récapitulatif de la réservation et du choix, puis « Valider ».
 *  3. La confirmation.
 * Intégré dans le moteur de réservation : un seul écran, le plan et le conseiller côte à côte.
 */
export function BookingPage() {
  const { runtime, ship } = useApp();
  const booking = useBooking();
  const { data, status, loadError, focused, notice, submit } = booking;
  const view = useBookingView(ship);
  const setDeck = useViewer(s => s.setDeck);
  const deck = useViewer(s => s.deck);
  const { bind, screen, go, advisorOpen, setAdvisorOpen } = useAdvisor();
  const guided = !runtime.embedded;
  const collapseAdvisor = useCallback(() => setAdvisorOpen(false), [setAdvisorOpen]);
  const isMobile = useIsMobile();
  const [sheet, setSheet] = useState(false);
  const [planOnly, setPlanOnly] = useState<{ deck: number; numero: string } | null>(null);
  const initialDeckFor = useRef<string | null>(null);
  const top = useRef<HTMLDivElement>(null);
  const planRef = useRef<HTMLDivElement>(null);
  const shown = useRef(screen);
  const shipState = useShip();
  const config = ship?.config ?? null;
  const api = getApi();

  useEffect(() => {
    if (booking.reservationId !== runtime.reservationId || booking.status === 'idle') void booking.load(runtime.reservationId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runtime.reservationId]);

  // Le parcours et la conversation suivent la réservation chargée.
  useEffect(() => { if (data) bind(data.reservationId); }, [data, bind]);

  // À l'arrivée des données : le pont de la cabine déjà choisie, sinon celui qui contient le plus de cabines proposées.
  useEffect(() => {
    if (!data || !ship || initialDeckFor.current === data.reservationId) return;
    initialDeckFor.current = data.reservationId;
    const chosen = view.selectedCabins.find(c => view.locate(c));
    if (chosen) { setDeck(chosen.pont); return; }
    const best = [...view.countByDeck].sort((a, b) => b[1] - a[1])[0];
    if (best && !view.countByDeck.get(deck)) setDeck(best[0]);
  }, [data, ship, view, deck, setDeck]);

  // Nouvel écran : on repart du haut de la page et le focus va sur son titre
  // (le bouton qui vient d'être activé a disparu avec l'écran précédent).
  useEffect(() => {
    if (shown.current === screen) return;
    shown.current = screen;
    top.current?.scrollIntoView({ block: 'start' });
    requestAnimationFrame(() => (top.current?.querySelector<HTMLElement>('[data-screen-body] h2[tabindex="-1"]')
      ?? top.current?.querySelector<HTMLElement>('.fp-stepband h1'))?.focus({ preventScroll: true }));
  }, [screen]);

  // Page autonome, étape 1 : le plan prend exactement la hauteur que laissent le bandeau, les onglets
  // et la barre du bas, pour que « Continuer » reste visible sans défiler. La hauteur de ce qui est
  // au-dessus du plan dépend du contenu (nom de port long, onglets sur deux lignes) : on la mesure.
  // La colonne du conseiller est aussi haute que le plan et sa barre de sélection (--fp-dock-h), son pied
  // aligné sur la barre ; sur téléphone, son panneau se pose sur la barre (--fp-selbar-h).
  const planReady = !!ship && !!data;
  useLayoutEffect(() => {
    const root = top.current;
    if (!guided || screen !== 'choix' || !planReady || !root) return;
    const update = () => {
      const stage = root.querySelector<HTMLElement>('.fp-stage');
      const bar = root.querySelector<HTMLElement>('.fp-selbar');
      if (!stage || !bar) return;
      const box = stage.getBoundingClientRect();
      root.style.setProperty('--fp-chrome', `${Math.round(box.top + window.scrollY + bar.offsetHeight + 12)}px`);
      root.style.setProperty('--fp-selbar-h', `${bar.offsetHeight}px`);
      const split = root.querySelector<HTMLElement>('.fp-guided__split');
      if (split) {
        // En coordonnées de la page : du haut des colonnes au bas de la barre de sélection (position hors collage).
        const from = split.getBoundingClientRect().top + window.scrollY + (parseFloat(getComputedStyle(split).paddingTop) || 0);
        const to = box.bottom + window.scrollY + 12 + bar.offsetHeight;
        const nav = root.closest('.fp-root')?.querySelector<HTMLElement>('.fp-nav')?.offsetHeight ?? 0;
        root.style.setProperty('--fp-dock-h', `${Math.round(Math.max(480, Math.min(to - from, window.innerHeight - nav - 8)))}px`);
      }
    };
    const observer = new ResizeObserver(update);
    root.querySelectorAll('.fp-stepband, .fp-guided__body, .fp-viewer, .fp-selbar').forEach(el => observer.observe(el));
    window.addEventListener('resize', update);
    update();
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', update);
      for (const name of ['--fp-chrome', '--fp-selbar-h', '--fp-dock-h']) root.style.removeProperty(name);
    };
  }, [guided, screen, planReady]);

  const ctx = useMemo<AdvisorContext | null>(() => data ? {
    passengers: data.passagers, required: data.nbCabinesAChoisir, cabins: data.cabinesDisponibles, services: ship?.services ?? [],
  } : null, [data, ship]);

  const focusCabin = useCallback((numero: string, opts: { openSheet?: boolean } = {}) => {
    setPlanOnly(null);
    const cabin = view.byNumero.get(numero);
    if (cabin && view.locate(cabin)) setDeck(cabin.pont);
    booking.focus(numero);
    if (isMobile && opts.openSheet !== false) setSheet(true);
  }, [view, setDeck, booking, isMobile]);

  // Le plan suit le conseiller : à chaque nouvelle proposition (ou autre possibilité regardée),
  // il passe sur le bon pont, se centre sur la cabine conseillée et affiche sa fiche.
  const comboKey = view.shownCombo?.cabins.map(c => c.numero).join('+') ?? '';
  useEffect(() => {
    const first = view.shownCombo?.cabins.find(c => view.locate(c)) ?? view.shownCombo?.cabins[0];
    if (screen === 'choix' && first) focusCabin(first.numero, { openSheet: false });
  }, [comboKey]); // eslint-disable-line react-hooks/exhaustive-deps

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

  const choose = (combo: Combo) => {
    booking.setSelection(combo.cabins.map(c => c.numero));
    go('recap');
  };

  // Depuis le conseiller, « voir sur le plan » ramène au plan si l'on était au récapitulatif.
  const showFromAdvisor = (numero: string) => {
    if (screen !== 'choix') go('choix');
    focusCabin(numero);
  };

  const onSearch = (q: string): string => {
    const cabin = view.byNumero.get(q);
    const toPlan = () => planRef.current?.scrollIntoView({ block: 'start' });
    if (cabin) {
      focusCabin(q, { openSheet: false });
      toPlan();
      return view.locate(cabin) ? `Cabine ${q} : ${deckPhrase(config, cabin.pont)}, affichée sur le plan.` : `Cabine ${q} : proposée, ${deckPhrase(config, cabin.pont)} (emplacement absent des plans fournis).`;
    }
    const found = config ? locateNumber(config, q) : [];
    if (found.length) {
      setDeck(found[0].deck);
      booking.focus(q);
      setPlanOnly({ deck: found[0].deck, numero: q });
      toPlan();
      return `Cabine ${q} : présente sur le plan (${deckPhrase(config, found[0].deck)}), mais non proposée pour votre réservation.`;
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

  // Le plan vient du modèle du navire de la réservation (`navireCode`) : on l'attend.
  if (!ship || !config) {
    return <ShipLoading status={shipState.status} error={shipState.error} code={shipState.code}
      onRetry={() => shipState.code && void useShip.getState().load(shipState.code, shipState.origin, runtime.params)} />;
  }

  const p = data.passagers;
  const required = data.nbCabinesAChoisir;
  const many = required > 1;
  const offeredDecks = [...view.countByDeck.keys()];

  const focusedCabin = focused ? view.byNumero.get(focused) : undefined;
  const planOnlyInfo = planOnly && focused === planOnly.numero
    ? locateNumber(config, planOnly.numero).map(f => ({ deck: f.deck, cabin: f.cabin }))[0] ?? null : null;
  const combo = view.shownCombo;
  const advisedWith = focused && combo?.cabins.some(c => c.numero === focused) ? combo.cabins.map(c => c.numero).filter(n => n !== focused) : null;
  // Fiche de la cabine affichée : posée sur le plan (grand écran) ou en panneau du bas (mobile).
  const card = focused && !isMobile ? <PlanCabinCard key={focused} numero={focused} cabin={focusedCabin} plan={focusedCabin ? view.locate(focusedCabin) : undefined}
    planOnly={planOnlyInfo} advisedWith={advisedWith} onShow={n => focusCabin(n)} onClose={() => booking.focus(null)} /> : null;
  const details = <CabinDetails numero={focused} cabin={focusedCabin} plan={focusedCabin ? view.locate(focusedCabin) : undefined}
    planOnly={planOnlyInfo} recommendation={focused ? view.recommendationFor.get(focused) : undefined}
    onShowOnPlan={c => { setDeck(c.pont); booking.focus(c.numero); setSheet(false); planRef.current?.scrollIntoView({ block: 'start' }); }} compact />;
  const badge = (d: number) => {
    const n = view.countByDeck.get(d);
    return n ? `${n} proposée${n > 1 ? 's' : ''}` : config.decks.find(x => x.number === d)?.status === 'plan' ? 'aucune' : null;
  };

  const already = data.cabinesChoisies.length > 0;
  const alreadyText = `Vous avez déjà choisi ${data.cabinesChoisies.length > 1 ? 'les cabines' : 'la cabine'} ${data.cabinesChoisies.join(' et ')}. Vous pouvez encore changer.`;

  const notices = <>
    {notice && <Notice tone={notice.tone} live action={<button type="button" className="fp-btn fp-btn--sm fp-btn--ghost" onClick={booking.dismissNotice}>Fermer</button>}>{notice.text}</Notice>}
    {screen === 'choix' && view.unlocated.length > 0 && <Notice tone="info" title={`${view.unlocated.length} cabine${view.unlocated.length > 1 ? 's' : ''} hors des plans fournis`}>
      Cabine{view.unlocated.length > 1 ? 's' : ''} {view.unlocated.map(c => `${c.numero} (${deckPhrase(config, c.pont)})`).join(', ')} : emplacement absent des plans transmis. Elle{view.unlocated.length > 1 ? 's restent' : ' reste'} choisissable{view.unlocated.length > 1 ? 's' : ''}.
    </Notice>}
  </>;

  const plan = <div className="fp-choice__plan" ref={planRef}>
    <ShipViewer ship={config} visuals={view.visuals} focused={focused} onCabin={n => focusCabin(n)} deckBadge={badge} describe={describe}
      decks={offeredDecks} wheelZoom={false} overlay={card} scene3d="maquette" initialView={guided ? 'overview' : 'reading'}
      description={<p>Les cabines proposées sont aussi listées sous le plan, avec leurs caractéristiques et un bouton de sélection.</p>} />
    <SelectionBar selectedCabins={view.selectedCabins} onFocus={n => { focusCabin(n, { openSheet: false }); planRef.current?.scrollIntoView({ block: 'start' }); }}
      onContinue={() => go('recap')} />
    <details className="fp-more">
      <summary>Rechercher un numéro, filtrer ou voir la liste des cabines</summary>
      <div className="fp-more__body">
        <FiltersPanel types={[...new Set(view.cabins.map(c => c.type))]} maxCapacity={Math.max(1, ...view.cabins.map(c => c.capacite))} onSearch={onSearch} />
        <CabinList cabins={view.filtered} total={view.cabins.length} locate={view.locate} recommended={view.recommended} onFocus={n => focusCabin(n)} />
      </div>
    </details>
  </div>;

  const recap = <RecapView selectedCabins={view.selectedCabins} locate={view.locate} onBack={() => go('choix')} />;
  const sheetView = screen === 'choix' && <BottomSheet open={isMobile && sheet} title={focused ? `Cabine ${focused}` : 'Cabine'} onClose={() => setSheet(false)}>{details}</BottomSheet>;

  // ---------- Page autonome : le parcours en étapes ----------
  if (guided) {
    const confirmed = submit.status === 'confirmed';
    return <div className="fp-flow fp-checkin fp-guided" ref={top} data-screen={screen} data-standalone="true">
      {screen === 'choix' ? <>
        <StepBand step={1} title={many ? 'Choisissez vos cabines' : 'Choisissez votre cabine'} trip
          lead={already ? alreadyText : `Touchez une cabine du plan pour voir sa photo et son emplacement, puis choisissez-la.`} />
        <div className="fp-guided__split" key="choix">
          <div className="fp-guided__body" data-screen-body>
            {notices}
            {plan}
          </div>
          <AdvisorDock open={advisorOpen} onToggle={setAdvisorOpen}>
            <CabinAdvisor ctx={ctx} advice={view.advice} focused={focused} onShow={showFromAdvisor} onChoose={choose}
              onCollapse={collapseAdvisor} collapseControls={DOCK_PANEL_ID} />
          </AdvisorDock>
        </div>
      </> : <>
        <StepBand step={confirmed ? 3 : 2} photo={confirmed}
          title={confirmed ? 'Bon voyage !' : 'Votre récapitulatif'}
          lead={confirmed ? 'Votre choix est noté. Voici ce qui vous attend ensuite.'
            : `Vérifiez votre réservation et ${many ? 'vos cabines' : 'votre cabine'}, puis validez : rien n’est enregistré avant.`} />
        <div className="fp-guided__body" data-screen-body key="recap">
          {notices}
          <div className="fp-recap-layout">
            <div className="fp-recap-layout__main">{recap}</div>
            <div className="fp-recap-layout__aside"><ReservationBand /></div>
          </div>
        </div>
      </>}
      {sheetView}
    </div>;
  }

  // ---------- Intégré : un seul écran, le plan et le conseiller côte à côte ----------
  const lead = screen !== 'choix' ? null
    : already ? alreadyText
      : `Répondez au conseiller : le plan vous montre au fur et à mesure ${many ? 'les cabines' : 'la cabine'} qu’il vous conseille.`;

  const header = <>
    <div className="fp-flow-head">
      <div>
        <h1 className="fp-title fp-title--accent">Choisir mon emplacement cabine</h1>
        {lead && <p className="fp-flow-head__lead">{lead}</p>}
        <p className="fp-flow-head__trip">
          Réservation <strong>{data.reservationId}</strong> · {p.adultes + p.enfants} passager{p.adultes + p.enfants > 1 ? 's' : ''}
          {p.animaux ? ` et ${p.animaux > 1 ? `${p.animaux} animaux` : '1 animal'}` : ''} · <strong>{required} cabine{many ? 's' : ''} à choisir</strong>
          {api?.mode === 'mock' && <span className="fp-badge fp-badge--sim">API simulée · données fictives</span>}
        </p>
        <SeaForecastChip />
      </div>
      {submit.status !== 'confirmed' && <button type="button" className="fp-btn fp-btn--ghost fp-btn--sm" onClick={booking.cancel}>Annuler et revenir</button>}
    </div>
    {notices}
  </>;

  return <div className="fp-flow fp-checkin" ref={top} data-screen={screen} data-standalone="false">
    {screen === 'choix' && <div className="fp-choice" data-screen-body>
      <div className="fp-choice__main">
        {header}
        {plan}
      </div>
      <div className="fp-choice__advisor">
        <CabinAdvisor ctx={ctx} advice={view.advice} focused={focused} onShow={n => focusCabin(n)} onChoose={choose} />
      </div>
    </div>}

    {screen === 'recap' && header}
    {screen === 'recap' && <div className="fp-flow-body fp-flow-body--narrow" data-screen-body>{recap}</div>}
    {sheetView}
  </div>;
}
