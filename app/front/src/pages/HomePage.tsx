import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { BedDouble, Compass, Ship } from 'lucide-react';
import { useApp } from '../app/context';
import { hrefFor, type Route } from '../app/runtime';
import { hasWebGL } from '../three/webgl';
import { DeckPlan2D } from '../features/viewer/DeckPlan2D';
import type { VisualsByDeck } from '../features/viewer/types';

const Ship3D = lazy(() => import('../three/Ship3D'));

const TILES: { route: Route; title: string; text: string; Icon: typeof Ship }[] = [
  { route: 'booking', title: 'Choisir ma cabine', text: 'Plan interactif, vue 3D, filtres et assistant expliqué. Pour l’étape « Installations » du check-in.', Icon: BedDouble },
  { route: 'explore', title: 'Explorer le navire', text: 'Ponts, cabines et services du bord, tels que présentés par la signalétique.', Icon: Ship },
  { route: 'navigation', title: 'Me repérer à bord', text: 'Scanner un panneau, choisir une destination et obtenir des indications fiables.', Icon: Compass },
];

const DEMOS: { label: string; route: Route; params: Record<string, string | null> }[] = [
  { label: 'Démo sur plans réels (DEMO-PLAN-001)', route: 'booking', params: { reservationId: 'DEMO-PLAN-001', mock: null } },
  { label: 'Exemple d’API officiel (EXEMPLE-001)', route: 'booking', params: { reservationId: 'EXEMPLE-001', mock: null } },
  { label: 'Scénario conflit 409 (choisir 7140)', route: 'booking', params: { reservationId: 'DEMO-PLAN-001', mock: 'conflit' } },
  { label: 'Scénario erreur réseau', route: 'booking', params: { reservationId: 'DEMO-PLAN-001', mock: 'erreur-reseau' } },
];

export function HomePage() {
  const { ship, navigate, runtime } = useApp();
  const config = ship.config;
  const [webgl, setWebgl] = useState<boolean | null>(null);
  const [failed, setFailed] = useState(false);
  const visuals: VisualsByDeck = useMemo(() => new Map(), []);
  useEffect(() => setWebgl(runtime.webgl !== 'off' && hasWebGL()), [runtime.webgl]);

  const go = (route: Route, params: Record<string, string | null> = {}) => (e: React.MouseEvent) => {
    e.preventDefault();
    navigate(route, params);
  };

  return <>
    <section className="fp-hero">
      <div className="fp-hero__card">
        <h1>Le Mega Serena, <em>cabine par cabine</em></h1>
        <p>Choisissez vos cabines en voyant où elles se trouvent, puis retrouvez-les à bord. Un module conçu pour s’insérer dans le check-in Corsica Ferries et dans l’application mobile.</p>
        <div className="fp-row">
          <a className="fp-btn fp-btn--primary fp-btn--lg" href={hrefFor('booking')} onClick={go('booking')}>Choisir ma cabine</a>
          <a className="fp-btn fp-btn--secondary fp-btn--lg" href={hrefFor('explore')} onClick={go('explore')}>Explorer le navire</a>
        </div>
        <div className="fp-demo-switch">
          <p className="fp-subtitle" style={{ color: 'inherit' }}>Scénarios de démonstration</p>
          <ul className="fp-stack" style={{ gap: 4 }}>
            {DEMOS.map(d => <li key={d.label}><a href={hrefFor(d.route, d.params)} onClick={go(d.route, d.params)}>{d.label}</a></li>)}
            <li><a href={hrefFor('booking', { embedded: 'true' })}>Mode intégré (sans en-tête)</a></li>
            <li><a href="host-demo.html">Page hôte de démonstration (iframe + événements)</a></li>
          </ul>
          <p className="fp-small">Données de réservation fictives. Aucune réservation réelle n’est créée ni modifiée.</p>
        </div>
      </div>
      <div className="fp-hero__visual fp-stage" aria-label={`Aperçu du ${config.name}`}>
        {webgl && !failed
          ? <Suspense fallback={<p className="fp-stage__caption" role="status">Chargement de la vue 3D…</p>}>
            <Ship3D ship={config} deck={8} visuals={visuals} focused={null} camera="iso" layout="explode" ghostUpper={false}
              cameraRevision={0} onDeck={() => navigate('explore')} onFailure={() => setFailed(true)} />
            <p className="fp-stage__caption">Vue éclatée · coque illustrative · ponts 7, 8 et 11 issus des plans officiels</p>
          </Suspense>
          : webgl !== null && <DeckPlan2D ship={config} deck={8} focused={null} minimap={false} />}
      </div>
    </section>
    <nav className="fp-tiles" aria-label="Fonctions du module">
      {TILES.map(({ route, title, text, Icon }) => <a key={route} className="fp-tile" href={hrefFor(route)} onClick={go(route)}>
        <Icon className="fp-icon" aria-hidden />
        <strong>{title}</strong>
        <span className="fp-muted">{text}</span>
      </a>)}
    </nav>
  </>;
}
