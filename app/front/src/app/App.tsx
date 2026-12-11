import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppContext, type AppContextValue } from './context';
import { hrefFor, readRuntime, type Route, type Runtime } from './runtime';
import { getShip } from '../data/ships';
import { createHostBridge } from '../services/host/bridge';
import { createCabinApi } from '../services/api';
import { configureBooking, useBooking } from '../stores/bookingStore';
import { useAdvisor } from '../stores/advisorStore';
import { useHostResize } from '../hooks/useHostResize';
import { StandaloneHeader } from '../components/StandaloneHeader';
import { CheckinHeader } from '../components/CheckinHeader';
import { Footer } from '../components/Footer';
import { ConnectionStatus } from '../components/ConnectionStatus';
import { HomePage } from '../pages/HomePage';
import { BookingPage } from '../features/booking/BookingPage';
import { ExplorePage } from '../features/exploration/ExplorePage';
import { NavigationPage } from '../features/navigation/NavigationPage';

const TITLES: Record<Route, string> = {
  home: 'Mega Serena interactif',
  booking: 'Choix de cabine',
  explore: 'Explorer le navire',
  navigation: 'Me repérer à bord',
};

export function App() {
  const [runtime, setRuntime] = useState<Runtime>(() => readRuntime());
  const root = useRef<HTMLDivElement>(null);
  const main = useRef<HTMLElement>(null);
  const bridge = useMemo(() => createHostBridge(runtime.params, runtime.embedded), []); // eslint-disable-line react-hooks/exhaustive-deps
  const ship = getShip(runtime.ship);
  // Panneau « Besoin d'aide ? » ouvert : sur grand écran, la page se resserre pour lui laisser la place.
  const helpOpen = useAdvisor(s => s.helpOpen) && !runtime.embedded && runtime.route === 'booking';

  // Dépendances injectées une seule fois (adaptateur API + pont hôte).
  // L'adaptateur ne change que si l'on bascule entre le backend et l'API simulée (`?mock`).
  const mock = runtime.params.get('mock');
  const configured = useRef<string | null | undefined>(undefined);
  if (configured.current !== mock) {
    if (configured.current !== undefined) useBooking.setState({ status: 'idle', data: null, reservationId: '', selected: [], submit: { status: 'idle' } });
    configured.current = mock;
    configureBooking({ api: createCabinApi(runtime.params), emit: e => bridge.emit(e) });
  }

  useEffect(() => {
    const sync = () => setRuntime(readRuntime());
    addEventListener('popstate', sync);
    addEventListener('hashchange', sync);
    return () => {
      removeEventListener('popstate', sync);
      removeEventListener('hashchange', sync);
    };
  }, []);

  const navigate = useCallback((route: Route, extra: Record<string, string | null> = {}) => {
    history.pushState(null, '', hrefFor(route, extra));
    setRuntime(readRuntime());
    scrollTo({ top: 0 });
    requestAnimationFrame(() => main.current?.focus({ preventScroll: true }));
  }, []);

  useEffect(() => {
    document.title = runtime.embedded ? TITLES[runtime.route] : `${TITLES[runtime.route]} — Corsica Ferries`;
  }, [runtime.route, runtime.embedded]);

  useEffect(() => {
    bridge.emit({ type: 'module:ready', payload: { route: runtime.route, reservationId: runtime.route === 'booking' ? runtime.reservationId : null, ship: ship.config.code } });
    return bridge.onCommand(command => {
      if (command.type === 'host:set-reservation') navigate('booking', { reservationId: command.payload.reservationId });
      if (command.type === 'host:request-height' && root.current) bridge.emit({ type: 'module:resize', payload: { height: Math.ceil(root.current.getBoundingClientRect().height) } });
      if (command.type === 'host:cancel') useBooking.getState().cancel();
    });
  }, [bridge]); // eslint-disable-line react-hooks/exhaustive-deps

  useHostResize(root, bridge, runtime.embedded);

  const value: AppContextValue = { runtime, bridge, ship, navigate };
  const page = { home: <HomePage />, booking: <BookingPage />, explore: <ExplorePage />, navigation: <NavigationPage /> }[runtime.route];

  return <AppContext.Provider value={value}>
    <div className="fp-root" ref={root} data-embedded={runtime.embedded} data-route={runtime.route} data-help={helpOpen ? 'open' : 'closed'} lang="fr">
      <a className="fp-skip" href="#fp-main" onClick={e => { e.preventDefault(); main.current?.focus(); }}>Aller au contenu</a>
      {!runtime.embedded && (runtime.route === 'booking' ? <CheckinHeader /> : <StandaloneHeader />)}
      <main id="fp-main" className="fp-main" ref={main} tabIndex={-1}>
        {runtime.embedded && <div className="fp-embedded-status"><ConnectionStatus /></div>}
        {page}
      </main>
      {!runtime.embedded && <Footer />}
    </div>
  </AppContext.Provider>;
}
