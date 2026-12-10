import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Accessibility, BedDouble, Crosshair, Flag, QrCode, ShieldAlert } from 'lucide-react';
import { useApp } from '../../app/context';
import { Notice } from '../../components/Notice';
import { locateNumber } from '../../data/ships';
import { loadTrip, type SavedTrip } from '../../services/offline/snapshots';
import { useBooking } from '../../stores/bookingStore';
import { useViewer } from '../../stores/viewerStore';
import { ShipViewer } from '../viewer/ShipViewer';
import type { VisualsByDeck } from '../viewer/types';
import { findRoute } from './graph';
import { factualGuidance, parseLocationCode, type Destination, type Position } from './positioning';
import { canScan, QrScanner } from './QrScanner';

/** Exemple de contenu de QR code proposé pour les panneaux (format documenté, non déployé à bord). */
const DEMO_CODE = 'FP1:MSE:D7:C7141';

export function NavigationPage() {
  const { ship, runtime } = useApp();
  const config = ship.config;
  const setDeck = useViewer(s => s.setDeck);
  const booking = useBooking();
  const [position, setPosition] = useState<Position | null>(null);
  const [destination, setDestination] = useState<Destination | null>(null);
  const [pick, setPick] = useState<'position' | 'destination'>('position');
  const [pmr, setPmr] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [trip, setTrip] = useState<SavedTrip | null>(null);
  const [positionInput, setPositionInput] = useState('');
  const [destinationInput, setDestinationInput] = useState('');

  // Paramètres d'URL : ?at=cabin:7348 (QR ouvert par l'appareil photo) et ?to=service:<id> | cabin:<n>
  useEffect(() => {
    const at = runtime.params.get('at');
    if (at) {
      const result = parseLocationCode(`${location.origin}/?ship=${config.code}&at=${at}`, config);
      if (result.ok) setPosition(result.position);
      else setMessage(result.message);
    }
    const to = runtime.params.get('to') ?? '';
    const service = /^service:([\w-]+)$/.exec(to);
    if (service) {
      const s = ship.services.find(x => x.id === service[1]);
      if (s) { setDestination({ kind: 'service', service: s }); setPick('position'); }
    }
    const cabin = /^cabin:(\d{3,5})$/.exec(to);
    if (cabin) {
      const found = locateNumber(config, cabin[1])[0];
      if (found) setDestination({ kind: 'cabine', deck: found.deck, numero: cabin[1] });
    }
    void loadTrip().then(t => setTrip(t ?? null));
  }, [runtime.params, config, ship.services]);

  useEffect(() => { if (position) setDeck(position.deck); }, [position, setDeck]);

  const myCabins = useMemo(() => {
    if (trip) return trip.cabins;
    const data = booking.data;
    return booking.selected.map(n => data?.cabinesDisponibles.find(c => c.numero === n)).filter(Boolean).map(c => ({ numero: c!.numero, pont: c!.pont }));
  }, [trip, booking.data, booking.selected]);

  const guidance = factualGuidance(config, position, destination);
  const route = findRoute(ship.graph,
    position?.cabin ? `cabine:${position.cabin}` : `pont:${position?.deck ?? ''}`,
    destination?.kind === 'cabine' ? `cabine:${destination.numero}` : `service:${destination?.kind === 'service' ? destination.service.id : ''}`,
    { stepFreeOnly: pmr });
  const accessibleToilets = ship.services.filter(s => s.accessible).map(s => s.deck);
  const visuals: VisualsByDeck = useMemo(() => new Map(), []);

  const applyCode = (text: string) => {
    const result = parseLocationCode(text, config);
    setScanning(false);
    if (result.ok) {
      setPosition(result.position);
      setMessage(`Position enregistrée : pont ${result.position.deck}${result.position.cabin ? `, près de la cabine ${result.position.cabin}` : ''}.`);
    } else setMessage(result.message);
  };

  const submitPosition = (e: FormEvent) => {
    e.preventDefault();
    const n = positionInput.trim();
    const found = locateNumber(config, n)[0];
    if (found) {
      setPosition({ deck: found.deck, cabin: n, source: 'saisie' });
      setMessage(`Position : près de la cabine ${n}, pont ${found.deck}.`);
    } else setMessage(`Cabine ${n} absente des plans fournis (ponts ${Object.keys(config.plan.decks).join(', ')}).`);
  };
  const submitDestination = (e: FormEvent) => {
    e.preventDefault();
    const n = destinationInput.trim();
    const found = locateNumber(config, n)[0];
    if (found) setDestination({ kind: 'cabine', deck: found.deck, numero: n });
    else setMessage(`Cabine ${n} absente des plans fournis.`);
  };

  const onCabin = (numero: string) => {
    const found = locateNumber(config, numero)[0];
    if (!found) return;
    if (pick === 'position') {
      setPosition({ deck: found.deck, cabin: numero, source: 'saisie' });
      setPick('destination');
      setMessage(`Position : près de la cabine ${numero}. Choisissez maintenant votre destination.`);
    } else {
      setDestination({ kind: 'cabine', deck: found.deck, numero });
      setMessage(`Destination : cabine ${numero}.`);
    }
  };

  const decksByService = [...new Set(ship.services.map(s => s.deck))].sort((a, b) => b - a);

  return <>
    <div className="fp-page-head">
      <div>
        <h1 className="fp-title fp-title--accent">Me repérer à bord</h1>
        <p>Indiquez où vous êtes et où vous allez. Le module affiche uniquement ce que les plans et la signalétique permettent d’affirmer.</p>
      </div>
    </div>
    <Notice tone="warning" title="Sécurité">
      <span><ShieldAlert className="fp-icon fp-inline-icon" aria-hidden /> En cas d’alerte, suivez exclusivement les consignes de l’équipage et la signalétique d’évacuation. Ce module ne remplace pas les consignes de sécurité du navire.</span>
    </Notice>

    <div className="fp-nav">
      <div className="fp-stack fp-stack--lg">
        <section className="fp-panel fp-stack" aria-labelledby="fp-where">
          <h2 id="fp-where" className="fp-subtitle fp-row"><Crosshair className="fp-icon" aria-hidden /> 1. Où êtes-vous ?</h2>
          {position
            ? <p><strong>Pont {position.deck}</strong>{position.cabin ? `, près de la cabine ${position.cabin}` : ''} <span className="fp-badge">{position.source === 'qr' ? 'QR code' : 'saisie'}</span></p>
            : <p className="fp-muted">Position non définie.</p>}
          {scanning
            ? <QrScanner onCode={applyCode} onClose={() => setScanning(false)} />
            : <div className="fp-row">
              <button type="button" className="fp-btn fp-btn--primary" onClick={() => setScanning(true)} disabled={!canScan()}>
                <QrCode className="fp-icon" aria-hidden /> Scanner le QR d’un panneau
              </button>
              <button type="button" className="fp-btn fp-btn--secondary fp-btn--sm" onClick={() => applyCode(DEMO_CODE)}>Simuler un scan (démo)</button>
            </div>}
          {!canScan() && <p className="fp-small fp-muted">Lecture QR indisponible sur ce navigateur : saisissez le numéro de la cabine la plus proche, ou touchez-la sur le plan.</p>}
          <form className="fp-input-group" onSubmit={submitPosition}>
            <label className="fp-sr-only" htmlFor="fp-pos">Numéro de la cabine la plus proche</label>
            <input id="fp-pos" className="fp-input" inputMode="numeric" placeholder="Cabine la plus proche, ex. 7348" value={positionInput}
              onChange={e => setPositionInput(e.target.value.replace(/\D/g, '').slice(0, 5))} />
            <button type="submit" className="fp-btn fp-btn--outline" disabled={!positionInput}>OK</button>
          </form>
        </section>

        <section className="fp-panel fp-stack" aria-labelledby="fp-to">
          <h2 id="fp-to" className="fp-subtitle fp-row"><Flag className="fp-icon" aria-hidden /> 2. Où allez-vous ?</h2>
          {myCabins.length > 0 && <div className="fp-row">
            {myCabins.map(c => <button key={c.numero} type="button" className="fp-btn fp-btn--outline fp-btn--sm"
              aria-pressed={destination?.kind === 'cabine' && destination.numero === c.numero}
              onClick={() => setDestination({ kind: 'cabine', deck: c.pont, numero: c.numero })}>
              <BedDouble className="fp-icon" aria-hidden /> Ma cabine {c.numero}
            </button>)}
          </div>}
          <form className="fp-input-group" onSubmit={submitDestination}>
            <label className="fp-sr-only" htmlFor="fp-dest">Numéro de cabine de destination</label>
            <input id="fp-dest" className="fp-input" inputMode="numeric" placeholder="Cabine, ex. 8209" value={destinationInput}
              onChange={e => setDestinationInput(e.target.value.replace(/\D/g, '').slice(0, 5))} />
            <button type="submit" className="fp-btn fp-btn--outline" disabled={!destinationInput}>OK</button>
          </form>
          <div className="fp-field">
            <label className="fp-label" htmlFor="fp-service">ou un service</label>
            <select id="fp-service" className="fp-select" value={destination?.kind === 'service' ? destination.service.id : ''}
              onChange={e => {
                const s = ship.services.find(x => x.id === e.target.value);
                setDestination(s ? { kind: 'service', service: s } : null);
              }}>
              <option value="">Choisir un service…</option>
              {decksByService.map(d => <optgroup key={d} label={`Pont ${d}`}>
                {ship.services.filter(s => s.deck === d && s.category !== 'cabines').map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
              </optgroup>)}
            </select>
          </div>
          <label className="fp-check"><input type="checkbox" checked={pmr} onChange={e => setPmr(e.target.checked)} />
            <span><Accessibility className="fp-icon fp-inline-icon" aria-hidden /> Itinéraire sans marche (PMR)</span></label>
        </section>

        <section className="fp-panel fp-stack" aria-labelledby="fp-guide" aria-live="polite">
          <h2 id="fp-guide" className="fp-subtitle">3. Indications</h2>
          {message && <p className="fp-small" role="status">{message}</p>}
          {!route.ok && (position || destination) && <Notice tone="info" title="Itinéraire pas à pas indisponible">
            {route.message} Aucun tracé n’est dessiné : un trait ne traverserait pas les murs et cabines de manière fiable.
          </Notice>}
          {pmr && <Notice tone="warning" title="Accessibilité non garantie">
            L’emplacement des ascenseurs et l’accessibilité des passages ne sont pas fournis : aucun trajet ne peut être présenté comme accessible.
            Toilettes accessibles signalées aux ponts {[...new Set(accessibleToilets)].sort((a, b) => b - a).join(', ')}. Demandez l’assistance de l’équipage à la réception (pont 7).
          </Notice>}
          {guidance.facts.length > 0
            ? <ol className="fp-facts">{guidance.facts.map(f => <li key={f}>{f}</li>)}</ol>
            : <p className="fp-muted">Indiquez votre position et une destination.</p>}
          <div className="fp-row">
            {position && <button type="button" className="fp-btn fp-btn--ghost fp-btn--sm" onClick={() => setDeck(position.deck)}>Voir le départ (pont {position.deck})</button>}
            {destination && <button type="button" className="fp-btn fp-btn--ghost fp-btn--sm"
              onClick={() => setDeck(destination.kind === 'cabine' ? destination.deck : destination.service.deck)}>
              Voir la destination (pont {destination.kind === 'cabine' ? destination.deck : destination.service.deck})
            </button>}
          </div>
        </section>
      </div>

      <div className="fp-stack">
        <div className="fp-segmented" role="group" aria-label="Un appui sur le plan définit">
          <button type="button" aria-pressed={pick === 'position'} onClick={() => setPick('position')}>Toucher = ma position</button>
          <button type="button" aria-pressed={pick === 'destination'} onClick={() => setPick('destination')}>Toucher = destination</button>
        </div>
        <ShipViewer ship={config} visuals={visuals} focused={null} markers={guidance.markers} legend="navigation" interactiveAll onCabin={onCabin}
          highlightDecks={destination?.kind === 'service' ? [destination.service.deck] : []}
          description={<ol>{guidance.facts.map(f => <li key={f}>{f}</li>)}</ol>} />
      </div>
    </div>
  </>;
}
