import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ArrowRight, BedDouble, Check, Compass, Info, Layers, Map as MapIcon, Search, Ship, Sparkles, WifiOff } from 'lucide-react';
import { confirm, demo, getReservation } from './api';
import { recommend, preferences, type Preference } from './recommendation';
import { toggle } from './selection';
import { mapped, ship } from './ship';
import { ShipMap } from './ShipMap';
import type { Cabin, Reservation } from './types';
import './style.css';

const Ship3D = lazy(() => import('./Ship3D'));

type Page = 'accueil' | 'cabines' | 'navire' | 'a-bord';
const reservationId = new URLSearchParams(location.search).get('reservationId') || 'EXEMPLE-001';
const noCabins: Cabin[] = [];
const types: Record<string, string> = { interieure: 'Intérieure', exterieure: 'Extérieure', suite: 'Suite' };
const pageFromHash = (): Page => {
  const page = location.hash.slice(1);
  return page === 'cabines' || page === 'navire' || page === 'a-bord' ? page : 'accueil';
};
const deckText = (deck: number) => `Pont ${deck}`;

function App() {
  const [page, setPage] = useState(pageFromHash);
  const [reservation, setReservation] = useState<Reservation>();
  const [loadError, setLoadError] = useState('');
  const [confirmationError, setConfirmationError] = useState('');
  const [deck, setDeck] = useState(7);
  const [detail, setDetail] = useState<string | null>(null);
  const [chosen, setChosen] = useState<string[]>([]);
  const [view, setView] = useState<'2D' | '3D'>('3D');
  const [search, setSearch] = useState('');
  const [destination, setDestination] = useState('');
  const [locatedAs, setLocatedAs] = useState('');
  const [pmr, setPmr] = useState(false);
  const [hide, setHide] = useState(false);
  const [type, setType] = useState('');
  const [preferred, setPreferred] = useState<Preference[]>([]);
  const [busy, setBusy] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [online, setOnline] = useState(navigator.onLine);

  async function load() {
    setLoadError('');
    try {
      const data = await getReservation(reservationId);
      setReservation(data);
      setChosen(data.cabinesChoisies);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Réservation inaccessible');
    }
  }

  useEffect(() => {
    void load();
    const updateStatus = () => setOnline(navigator.onLine);
    const updatePage = () => {
      setPage(pageFromHash());
      setDetail(null);
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', updatePage);
    window.addEventListener('online', updateStatus);
    window.addEventListener('offline', updateStatus);
    return () => {
      window.removeEventListener('hashchange', updatePage);
      window.removeEventListener('online', updateStatus);
      window.removeEventListener('offline', updateStatus);
    };
  }, []);

  const booking = page === 'cabines';
  const cabins = reservation?.cabinesDisponibles ?? noCabins;
  const available = booking ? cabins : noCabins;
  const decks = [...new Set([...ship.decks, ...cabins.map(cabin => cabin.pont)])].sort((a, b) => a - b);
  const selectionLimit = reservation?.nbCabinesAChoisir ?? 0;
  const detailCabin = available.find(cabin => cabin.numero === detail && cabin.pont === deck);
  const selectedCabins = cabins.filter(cabin => chosen.includes(cabin.numero));
  const { matches, unavailable } = useMemo(() => recommend(cabins, preferred), [cabins, preferred]);
  const recommended = useMemo(() => new Set(matches.map(item => item.cabin.numero)), [matches]);
  const reasons = new Map(matches.map(item => [item.cabin.numero, item.reasons]));
  const filtered = cabins.filter(cabin => (search.trim() || cabin.pont === deck)
    && cabin.numero.includes(search.trim()) && (!pmr || cabin.accessiblePMR) && (!type || cabin.type === type))
    .sort((a, b) => (reasons.get(b.numero)?.length ?? 0) - (reasons.get(a.numero)?.length ?? 0));

  function selectDeck(value: number) {
    setDeck(value);
    setDetail(null);
  }

  function focusCabin(cabin: Cabin) {
    setDeck(cabin.pont);
    setDetail(cabin.numero);
  }

  function locate(value: string) {
    const number = value.trim();
    const found = ship.decks.filter(d => mapped(d, number));
    if (found.length !== 1) {
      setLocatedAs(found.length ? 'Plusieurs ponts correspondent à ce numéro.' : 'Ce numéro ne figure pas sur les plans fournis.');
      return;
    }
    setDeck(found[0]);
    setDetail(number);
    setLocatedAs(`Cabine ${number}, pont ${found[0]}.`);
  }

  function pick(cabin: Cabin) {
    setChosen(current => toggle(current, cabin.numero, selectionLimit));
    setConfirmed(false);
    setConfirmationError('');
  }

  async function submit() {
    setBusy(true);
    setConfirmationError('');
    try {
      await confirm(reservationId, chosen);
      setConfirmed(true);
    } catch (error) {
      setConfirmationError(error instanceof Error ? error.message : 'La confirmation a échoué.');
    } finally {
      setBusy(false);
    }
  }

  const map = (home = false) => <>
    <div className="panel-head">
      <div className="decks" aria-label="Ponts du navire">
        {(home ? ship.decks : decks).map(d => <button key={d} onClick={() => selectDeck(d)}
          aria-pressed={deck === d}>Pont {d}{!ship.decks.includes(d) && ' · sans plan'}</button>)}
      </div>
      <div className="decks" aria-label="Vue du plan">
        {(['2D', '3D'] as const).map(value => <button key={value} aria-pressed={view === value}
          onClick={() => setView(value)}>{value}</button>)}
      </div>
    </div>
    {view === '3D' && ship.decks.includes(deck)
      ? <Suspense fallback={<div className="empty" role="status">Chargement de la vue 3D…</div>}><Ship3D deck={deck} detail={detail} available={available} chosen={chosen} recommended={recommended}
        hide={booking && hide} onDeck={selectDeck} onCabin={setDetail} onFallback={() => setView('2D')} /></Suspense>
      : <ShipMap deck={deck} cabins={available} chosen={chosen} detail={detail} recommended={recommended}
        hide={booking && hide} onCabin={setDetail} />}
    {home && detail && <p className="home-cabin">Cabine {detail} · {deckText(deck)}</p>}
  </>;

  return <>
    <a className="skip" href="#contenu" onClick={event => {
      event.preventDefault();
      document.getElementById('contenu')?.focus();
    }}>Aller au contenu</a>
    <header className="site-header">
      <a className="brand" href="#accueil" aria-label="Accueil CorsicaFerries"><span className="brand-icon"><Ship /></span>CorsicaFerries</a>
      <nav aria-label="Navigation principale">
        <a href="#navire" aria-current={page === 'navire' ? 'page' : undefined}>Le navire</a>
        <a href="#cabines" aria-current={booking ? 'page' : undefined}>Cabines</a>
        <a href="#a-bord" aria-current={page === 'a-bord' ? 'page' : undefined}>À bord</a>
      </nav>
      <span className="operator">Corsica Ferries</span>
    </header>
    <main id="contenu" tabIndex={-1}>
      {!online && <p className="notice" role="status"><WifiOff /> Hors connexion. Les plans enregistrés restent consultables.</p>}
      {page === 'accueil' ? <>
        <section className="hero">
          <div className="hero-copy">
            <p className="eyebrow"><span /> Mega Serena</p>
            <h1>Votre traversée.<br />Votre cabine.<br /><em>Votre chemin.</em></h1>
            <p>Explorez le Mega Serena, choisissez votre cabine et retrouvez vos repères à bord.</p>
            <div className="actions">
              <a className="primary" href="#cabines">Choisir ma cabine <ArrowRight /></a>
              <a className="secondary" href="#navire">Explorer le navire</a>
            </div>
          </div>
          <div className="hero-map">{map(true)}</div>
        </section>
        <section className="quick-links" aria-label="Accès rapides">
          <a href="#navire"><Layers /><span><strong>Explorer les ponts</strong><small>Plans interactifs des ponts 7, 8 et 11</small></span><ArrowRight /></a>
          <a href="#cabines"><BedDouble /><span><strong>Trouver une cabine</strong><small>Filtres et recommandations personnalisées</small></span><ArrowRight /></a>
          <a href="#a-bord"><Compass /><span><strong>Se repérer à bord</strong><small>Rechercher une cabine par son numéro</small></span><ArrowRight /></a>
        </section>
      </> : <>
        <div className="page-title">
          <p className="eyebrow"><span /> Mega Serena</p>
          <h1>{booking ? 'Choisir ma cabine' : page === 'a-bord' ? 'Se repérer à bord' : 'Explorer le navire'}</h1>
          {booking && demo && <p>Réservation de démonstration · disponibilités fictives</p>}
        </div>
        {booking && loadError && <p className="notice" role="alert">{loadError} <button onClick={load}>Réessayer</button></p>}
        <div className="workspace">
          <section className="panel map-panel" aria-label="Plan du navire">
            {map()}
            {booking && <div className="legend">
              <span><b className="green">+</b> Disponible</span><span><b className="yellow">✓</b> Sélectionnée</span>
              <span><b className="blue">★</b> Recommandée</span><span><b className="gray">−</b> Non proposée</span>
            </div>}
          </section>
          <aside className="panel sidebar" aria-label={booking ? 'Sélection de cabines' : 'Informations à bord'}>
            {detail && <section className="detail" aria-label={`Cabine ${detail}`}>
              <button className="close" onClick={() => setDetail(null)} aria-label="Fermer les détails">×</button>
              <h2>Cabine {detail}</h2>
              <p>{deckText(deck)}{!mapped(deck, detail) && ' · emplacement absent des plans fournis'}</p>
              {detailCabin ? <>
                <p>{types[detailCabin.type] ?? detailCabin.type} · {detailCabin.capacite} places<br />
                  {detailCabin.accessiblePMR ? 'Accessible PMR selon la réservation' : 'Accessibilité PMR non indiquée'}<br />
                  {detailCabin.animauxAcceptes ? 'Animaux acceptés' : 'Animaux non acceptés'}<br />
                  {detailCabin.serrureConnectee ? 'Serrure connectée' : 'Sans serrure connectée'}</p>
                <button className="primary" disabled={busy || (!chosen.includes(detail) && chosen.length >= selectionLimit)}
                  onClick={() => pick(detailCabin)}>{chosen.includes(detail) ? 'Retirer de ma sélection' : 'Sélectionner cette cabine'}</button>
              </> : <p>{booking ? 'Cabine non proposée pour cette réservation.' : 'Caractéristiques de la cabine non fournies.'}</p>}
            </section>}

            {booking ? <>
              <h2>Cabines disponibles</h2>
              <div className="filters">
                <label htmlFor="cabin-search">Rechercher sur tous les ponts</label>
                <input id="cabin-search" type="search" inputMode="numeric" placeholder="Numéro de cabine" value={search}
                  onChange={event => setSearch(event.target.value)} />
                <label>Type <select value={type} onChange={event => setType(event.target.value)}>
                  <option value="">Tous les types</option>
                  {Object.entries(types).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                </select></label>
                <label><input type="checkbox" checked={pmr} onChange={event => setPmr(event.target.checked)} /> Accessibilité PMR</label>
                <label><input type="checkbox" checked={hide} onChange={event => setHide(event.target.checked)} /> Atténuer les cabines non proposées sur le plan</label>
              </div>
              <details className="assistant">
                <summary><Sparkles /> Aidez-moi à choisir</summary>
                <fieldset>
                  <legend>Vos préférences</legend>
                  {preferences.map(({ id, label }) => <label key={id}>
                    <input type="checkbox" checked={preferred.includes(id)} onChange={event => {
                      const checked = event.target.checked;
                      setPreferred(current => checked ? [...current, id] : current.filter(value => value !== id));
                    }} /> {label}
                  </label>)}
                </fieldset>
                {preferred.length > 0 && <p role="status">{matches.length
                  ? `${matches.length} cabine(s) recommandée(s) sur l’ensemble des ponts.`
                  : 'Aucune recommandation avec les données et préférences actuelles.'}</p>}
                {unavailable.length > 0 && <p className="notice">Données manquantes pour ces critères : {unavailable.map(item => item.label).join(', ')}.</p>}
                {matches.filter(item => item.cabin.pont !== deck).map(({ cabin }) =>
                  <button key={cabin.numero} onClick={() => focusCabin(cabin)}>Cabine {cabin.numero} · {deckText(cabin.pont)}</button>)}
              </details>
              {!reservation && !loadError && <p role="status">Chargement de la réservation…</p>}
              {reservation && !filtered.length && <p>Aucune cabine proposée pour ces critères.</p>}
              {filtered.map(cabin => {
                const selected = chosen.includes(cabin.numero);
                return <article className={`cabin${selected ? ' selected' : ''}`} key={cabin.numero}>
                  <button className="cabin-info" onClick={() => focusCabin(cabin)}>
                    <BedDouble /><span><strong>Cabine {cabin.numero}</strong>
                    <small>{deckText(cabin.pont)} · {types[cabin.type] ?? cabin.type} · {cabin.capacite} places</small></span>
                  </button>
                  <button aria-label={`Sélectionner la cabine ${cabin.numero}`} aria-pressed={selected}
                    disabled={busy || (!selected && chosen.length >= selectionLimit)} onClick={() => pick(cabin)}>
                    {selected ? <Check /> : '+'}
                  </button>
                  {recommended.has(cabin.numero) && <small className="why">★ Recommandée · {reasons.get(cabin.numero)?.join(' · ')}</small>}
                  {!mapped(cabin.pont, cabin.numero) && <small className="warning">Emplacement absent des plans fournis</small>}
                </article>;
              })}
              {reservation && <section className="summary">
                <h2 aria-live="polite">{chosen.length} {chosen.length === 1 ? 'cabine sélectionnée' : 'cabines sélectionnées'} sur {selectionLimit}</h2>
                {!!selectedCabins.length && <p>{selectedCabins.reduce((total, cabin) => total + cabin.capacite, 0)} places</p>}
                {selectedCabins.map(cabin => <button key={cabin.numero} disabled={busy} onClick={() => pick(cabin)}>Retirer {cabin.numero} ×</button>)}
                <button className="primary" disabled={chosen.length !== selectionLimit || busy || confirmed || (!online && !demo)}
                  onClick={submit}>{busy ? 'Validation…' : 'Confirmer ma sélection'}</button>
                {confirmed && <p role="status">{demo ? 'Sélection confirmée en simulation.' : 'Sélection confirmée.'}</p>}
                {confirmationError && <p className="notice" role="alert">{confirmationError}</p>}
              </section>}
            </> : <>
              <h2><Search /> Localiser une cabine</h2>
              <form className="locate" onSubmit={event => { event.preventDefault(); locate(destination); }}>
                <label htmlFor="destination">Numéro de cabine</label>
                <input id="destination" value={destination} inputMode="numeric" required
                  onChange={event => { setDestination(event.target.value); setLocatedAs(''); }} />
                <button type="submit">Localiser</button>
              </form>
              {locatedAs && <p role="status">{locatedAs}</p>}
              <section className="summary">
                <h2><Compass /> Navigation et services</h2>
                <p><Info /> Les emplacements des restaurants, boutiques et services ainsi que le réseau de circulation restent à renseigner. Le calcul d’itinéraires est indisponible.</p>
              </section>
            </>}
          </aside>
        </div>
      </>}
    </main>
    <footer><span><MapIcon /> CorsicaFerries</span><span>Mega Serena · Prototype hackathon Corsica Ferries</span></footer>
  </>;
}

createRoot(document.getElementById('root')!).render(<App />);
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(console.warn);
}




