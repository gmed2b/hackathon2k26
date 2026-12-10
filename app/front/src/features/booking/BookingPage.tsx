import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { useApp } from '../../app/context';
import { Notice } from '../../components/Notice';
import { BottomSheet } from '../../components/BottomSheet';
import { useIsMobile } from '../../hooks/useMediaQuery';
import { getApi, useBooking } from '../../stores/bookingStore';
import { useAdvisor } from '../../stores/advisorStore';
import { useViewer } from '../../stores/viewerStore';
import { locateNumber } from '../../data/ships';
import { describePlace } from '../navigation/positioning';
import { ShipViewer } from '../viewer/ShipViewer';
import { CabinAdvisor } from './advisor/CabinAdvisor';
import type { Combo } from './advisor/combos';
import type { AdvisorContext } from './advisor/questions';
import { CabinDetails } from './CabinDetails';
import { CabinList } from './CabinList';
import { FiltersPanel } from './FiltersPanel';
import { PlanCabinCard } from './PlanCabinCard';
import { RecapView } from './RecapView';
import { ReservationBand } from './ReservationBand';
import { SelectionBar } from './SelectionBar';
import { typeLabel } from './filters';
import { useBookingView } from './useBookingView';

/**
 * Choix de la cabine, une fois la réservation faite et payée sur le site (maquettes W01 à W09, sans
 * le tunnel de réservation). Un seul écran : le plan du navire et, à côté, le conseiller qui pose
 * ses questions. Dès la première réponse, le plan se déplace vers la cabine conseillée (★), et
 * chaque réponse affine le conseil. On peut aussi cliquer directement une cabine du plan : sa fiche
 * (photo, emplacement, équipements) s'affiche sur le plan. Puis on relit son choix et on valide.
 */
export function BookingPage() {
  const { runtime, ship } = useApp();
  const booking = useBooking();
  const { data, status, loadError, focused, notice, submit } = booking;
  const view = useBookingView(ship);
  const setDeck = useViewer(s => s.setDeck);
  const deck = useViewer(s => s.deck);
  const { bind, screen, go } = useAdvisor();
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
    requestAnimationFrame(() => top.current?.querySelector<HTMLElement>('[data-screen-body] h2[tabindex="-1"]')?.focus({ preventScroll: true }));
  }, [screen]);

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
  const lead = screen !== 'choix' ? null
    : already ? `Vous avez déjà choisi ${data.cabinesChoisies.length > 1 ? 'les cabines' : 'la cabine'} ${data.cabinesChoisies.join(' et ')}. Vous pouvez encore changer.`
      : `Répondez au conseiller : le plan vous montre au fur et à mesure ${many ? 'les cabines' : 'la cabine'} qu’il vous conseille.`;

  const header = <>
    {!runtime.embedded && <ReservationBand />}
    <div className="fp-flow-head">
      <div>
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

    {notice && <Notice tone={notice.tone} live action={<button type="button" className="fp-btn fp-btn--sm fp-btn--ghost" onClick={booking.dismissNotice}>Fermer</button>}>{notice.text}</Notice>}
    {screen === 'choix' && view.unlocated.length > 0 && <Notice tone="info" title={`${view.unlocated.length} cabine${view.unlocated.length > 1 ? 's' : ''} hors des plans fournis`}>
      Cabine{view.unlocated.length > 1 ? 's' : ''} {view.unlocated.map(c => `${c.numero} (pont ${c.pont})`).join(', ')} : emplacement absent des plans transmis. Elle{view.unlocated.length > 1 ? 's restent' : ' reste'} choisissable{view.unlocated.length > 1 ? 's' : ''}.
    </Notice>}
  </>;

  return <div className="fp-flow fp-checkin" ref={top} data-screen={screen} data-standalone={!runtime.embedded}>
    {screen === 'choix' && <div className="fp-choice" data-screen-body>
      <div className="fp-choice__main">
      {header}
      <div className="fp-choice__plan" ref={planRef}>
        <ShipViewer ship={config} visuals={view.visuals} focused={focused} onCabin={n => focusCabin(n)} deckBadge={badge} describe={describe}
          decks={offeredDecks} wheelZoom={false} overlay={card} scene3d="maquette"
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
      </div>
      </div>
      <div className="fp-choice__advisor">
        <CabinAdvisor ctx={ctx} advice={view.advice} focused={focused} onShow={n => focusCabin(n)} onChoose={choose} />
      </div>
    </div>}

    {screen === 'recap' && header}
    {screen === 'recap' && <div className="fp-flow-body fp-flow-body--narrow" data-screen-body>
      <RecapView selectedCabins={view.selectedCabins} locate={view.locate} onBack={() => go('choix')} />
    </div>}
    {screen === 'choix' && <BottomSheet open={isMobile && sheet} title={focused ? `Cabine ${focused}` : 'Cabine'} onClose={() => setSheet(false)}>{details}</BottomSheet>}
  </div>;
}
