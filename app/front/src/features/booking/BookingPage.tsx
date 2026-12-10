import { useCallback, useEffect, useRef, useState } from 'react';
import { ListChecks, RefreshCw } from 'lucide-react';
import { useApp } from '../../app/context';
import { Notice } from '../../components/Notice';
import { BottomSheet } from '../../components/BottomSheet';
import { useIsMobile } from '../../hooks/useMediaQuery';
import { getApi, useBooking } from '../../stores/bookingStore';
import { useViewer } from '../../stores/viewerStore';
import { locateNumber } from '../../data/ships';
import { ShipViewer } from '../viewer/ShipViewer';
import { AssistantPanel } from './AssistantPanel';
import { CabinDetails } from './CabinDetails';
import { CabinList } from './CabinList';
import { FiltersPanel } from './FiltersPanel';
import { SelectionSummary } from './SelectionSummary';
import { useBookingView } from './useBookingView';
import { passengerCount } from './selection';

export function BookingPage() {
  const { runtime, ship, navigate } = useApp();
  const booking = useBooking();
  const { data, status, loadError, selected, focused, notice, submit } = booking;
  const view = useBookingView(ship);
  const setDeck = useViewer(s => s.setDeck);
  const deck = useViewer(s => s.deck);
  const isMobile = useIsMobile();
  const [sheet, setSheet] = useState<'details' | 'summary' | null>(null);
  const [planOnly, setPlanOnly] = useState<{ deck: number; numero: string } | null>(null);
  const initialDeckFor = useRef<string | null>(null);
  const config = ship.config;
  const api = getApi();

  useEffect(() => {
    if (booking.reservationId !== runtime.reservationId || booking.status === 'idle') void booking.load(runtime.reservationId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runtime.reservationId]);

  // À l'arrivée des données : afficher le pont qui contient le plus de cabines proposées.
  useEffect(() => {
    if (!data || initialDeckFor.current === data.reservationId) return;
    initialDeckFor.current = data.reservationId;
    const best = [...view.countByDeck].sort((a, b) => b[1] - a[1])[0];
    if (best && !view.countByDeck.get(deck)) setDeck(best[0]);
  }, [data, view.countByDeck, deck, setDeck]);

  const focusCabin = useCallback((numero: string, opts: { openSheet?: boolean } = {}) => {
    setPlanOnly(null);
    const cabin = view.byNumero.get(numero);
    if (cabin && view.locate(cabin)) setDeck(cabin.pont);
    booking.focus(numero);
    if (isMobile && opts.openSheet !== false) setSheet('details');
  }, [view, setDeck, booking, isMobile]);

  const onSearch = (q: string): string => {
    const cabin = view.byNumero.get(q);
    if (cabin) {
      focusCabin(q, { openSheet: false });
      return view.locate(cabin) ? `Cabine ${q} : pont ${cabin.pont}, affichée sur le plan.` : `Cabine ${q} : proposée, pont ${cabin.pont} (emplacement absent des plans fournis).`;
    }
    const found = locateNumber(config, q);
    if (found.length) {
      setDeck(found[0].deck);
      booking.focus(q);
      setPlanOnly({ deck: found[0].deck, numero: q });
      return `Cabine ${q} : présente sur le plan du pont ${found[0].deck}, mais non proposée pour votre réservation.`;
    }
    return `Cabine ${q} introuvable sur les plans fournis et dans votre réservation.`;
  };

  if (status === 'loading' && !data) {
    return <div className="fp-stack" role="status" aria-live="polite"><p className="fp-title">Chargement de vos cabines…</p></div>;
  }
  if (status === 'error' || !data) {
    return <div className="fp-stack" style={{ maxWidth: 640 }}>
      <h1 className="fp-title fp-title--accent">Choix de cabine</h1>
      <Notice tone="error" live title="Impossible de charger les cabines">{loadError ?? 'Erreur inconnue.'}</Notice>
      <button type="button" className="fp-btn fp-btn--primary" onClick={() => void booking.load(runtime.reservationId)}>
        <RefreshCw className="fp-icon" aria-hidden /> Réessayer
      </button>
    </div>;
  }

  const focusedCabin = focused ? view.byNumero.get(focused) : undefined;
  const planOnlyInfo = planOnly && focused === planOnly.numero
    ? locateNumber(config, planOnly.numero).map(f => ({ deck: f.deck, cabin: f.cabin }))[0] ?? null : null;
  const details = <CabinDetails numero={focused} cabin={focusedCabin} plan={focusedCabin ? view.locate(focusedCabin) : undefined}
    planOnly={planOnlyInfo} recommendation={focused ? view.recommendationFor.get(focused) : undefined}
    onShowOnPlan={c => { setDeck(c.pont); booking.focus(c.numero); setSheet(null); }} compact={isMobile} />;
  const summary = <SelectionSummary selectedCabins={view.selectedCabins} onFocus={n => focusCabin(n)} embedded={runtime.embedded}
    onNavigate={() => navigate('navigation')} />;
  const types = [...new Set(view.cabins.map(c => c.type))];
  const p = data.passagers;
  const mock = api?.mode === 'mock';

  return <>
    <div className="fp-page-head">
      <div>
        <h1 className="fp-title fp-title--accent">{runtime.embedded ? 'Choisir mon emplacement cabine' : 'Choisissez vos cabines'}</h1>
        <p>Sélectionnez {data.nbCabinesAChoisir} cabine{data.nbCabinesAChoisir > 1 ? 's' : ''} sur le plan, en 3D ou dans la liste. Votre choix n’est enregistré qu’après validation.</p>
      </div>
    </div>

    <div className="fp-reservation-strip" aria-label="Votre réservation">
      <span>Réservation <strong>{data.reservationId}</strong></span>
      <span>{data.navire}</span>
      <span>{p.adultes} adulte{p.adultes > 1 ? 's' : ''}{p.enfants ? `, ${p.enfants} enfant${p.enfants > 1 ? 's' : ''}` : ''}{p.animaux ? `, ${p.animaux} animal` : ''}{p.mobiliteReduite ? ', mobilité réduite' : ''}</span>
      <span>{passengerCount(p)} passagers · {data.nbCabinesAChoisir} cabine{data.nbCabinesAChoisir > 1 ? 's' : ''} à choisir</span>
      {mock && <span className="fp-badge fp-badge--sim">API simulée · données fictives</span>}
    </div>

    {notice && <Notice tone={notice.tone} live action={<button type="button" className="fp-btn fp-btn--sm fp-btn--ghost" onClick={booking.dismissNotice}>Fermer</button>}>{notice.text}</Notice>}
    {view.unlocated.length > 0 && <Notice tone="info" title={`${view.unlocated.length} cabine${view.unlocated.length > 1 ? 's' : ''} hors des plans fournis`}>
      Cabine{view.unlocated.length > 1 ? 's' : ''} {view.unlocated.map(c => `${c.numero} (pont ${c.pont})`).join(', ')} : emplacement absent des plans transmis. Elle{view.unlocated.length > 1 ? 's restent' : ' reste'} sélectionnable{view.unlocated.length > 1 ? 's' : ''} dans la liste.
    </Notice>}

    <div className="fp-booking">
      <div className="fp-booking__filters fp-stack">
        <FiltersPanel types={types} maxCapacity={Math.max(1, ...view.cabins.map(c => c.capacite))} onSearch={onSearch} />
        <div className="fp-desktop-only"><AssistantPanel recommendations={view.recommendations} onFocus={n => focusCabin(n)} /></div>
      </div>

      <div className="fp-booking__viewer fp-stack">
        <ShipViewer ship={config} visuals={view.visuals} focused={focused} onCabin={n => focusCabin(n)}
          deckBadge={d => {
            const n = view.countByDeck.get(d);
            return n ? `${n} proposée${n > 1 ? 's' : ''}` : config.decks.find(x => x.number === d)?.status === 'plan' ? 'aucune' : null;
          }}
          description={<p>Les cabines proposées sont listées sous la vue, avec leurs caractéristiques et un bouton de sélection.</p>} />
        <div className="fp-mobile-only"><AssistantPanel recommendations={view.recommendations} onFocus={n => focusCabin(n)} /></div>
        <CabinList cabins={view.filtered} total={view.cabins.length} locate={view.locate} recommended={view.recommended} onFocus={n => focusCabin(n)} />
      </div>

      <div className="fp-booking__aside">
        <div className="fp-desktop-only fp-stack">{details}{summary}</div>
      </div>
    </div>

    {isMobile && <div className="fp-mobile-bar" role="region" aria-label="Sélection et validation">
      <div className="fp-mobile-bar__info">
        <strong>{selected.length} / {data.nbCabinesAChoisir} cabine{data.nbCabinesAChoisir > 1 ? 's' : ''}</strong>
        {selected.length ? selected.join(', ') : 'Aucune sélection'}
      </div>
      <button type="button" className="fp-btn fp-btn--outline fp-btn--sm" onClick={() => setSheet('summary')}><ListChecks className="fp-icon" aria-hidden /> Détail</button>
      <button type="button" className="fp-btn fp-btn--primary" disabled={selected.length !== data.nbCabinesAChoisir || submit.status === 'sending' || submit.status === 'confirmed'}
        onClick={() => { setSheet('summary'); void booking.confirm(); }}>Valider</button>
    </div>}
    <BottomSheet open={isMobile && sheet === 'details'} title={focused ? `Cabine ${focused}` : 'Cabine'} onClose={() => setSheet(null)}>{details}</BottomSheet>
    <BottomSheet open={isMobile && sheet === 'summary'} title="Votre sélection" onClose={() => setSheet(null)}>{summary}</BottomSheet>
  </>;
}
