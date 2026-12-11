import { lazy, Suspense, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Box, Layers, Map as MapIcon, RotateCcw } from 'lucide-react';
import type { ShipConfig } from '../../types/ship';
import { useViewer, type CameraView, type DeckLayout } from '../../stores/viewerStore';
import { hasWebGL } from '../../three/webgl';
import { hasMaquette } from '../../three/maquettes';
import { useApp } from '../../app/context';
import { DeckPlan2D } from './DeckPlan2D';
import { Legend, type LegendKind } from './Legend';
import { MaquetteStage, type MaquetteVisual } from './MaquetteStage';
import type { PlanMarker, VisualsByDeck } from './types';

const Ship3D = lazy(() => import('../../three/Ship3D'));

interface Props {
  ship: ShipConfig;
  visuals: VisualsByDeck;
  focused: string | null;
  markers?: PlanMarker[];
  highlightDecks?: number[];
  onCabin?: (numero: string) => void;
  /** Compteur affiché sous chaque onglet de pont (ex. cabines proposées). */
  deckBadge?: (deck: number) => string | null;
  legend?: LegendKind;
  interactiveAll?: boolean;
  /** Alternative textuelle complémentaire (liste, faits). */
  description?: ReactNode;
  forceWebglOff?: boolean;
  headingId?: string;
  /** Ponts proposés dans les onglets (par défaut : tous). */
  decks?: number[];
  /** Contenu placé juste sous la scène (fiche de la cabine). */
  below?: ReactNode;
  /** Contenu posé sur la scène, en bas à gauche (fiche de la cabine affichée). */
  overlay?: ReactNode;
  /** Infobulle des cabines au survol (plan 2D). */
  describe?: (numero: string) => { title: string; lines: string[] } | null;
  /** Molette = zoom du plan 2D (par défaut) ; à false, elle fait défiler la page. */
  wheelZoom?: boolean;
  /**
   * Contenu de la vue 3D : `plans` (volumes extrudés depuis le modèle du navire, par défaut) ou `maquette`
   * (maquette du navire de l'appli 3D de Mehdi, lieux et cabines épinglés ; navires qui en ont une seulement).
   */
  scene3d?: 'plans' | 'maquette';
  /** Cadrage du plan 2D à l'ouverture d'un pont (voir DeckPlan2D). */
  initialView?: 'reading' | 'overview';
}

const CAMERAS: { id: CameraView; label: string }[] = [
  { id: 'iso', label: 'Perspective' }, { id: 'top', label: 'Dessus' }, { id: 'side', label: 'Profil' },
];
const LAYOUTS: { id: DeckLayout; label: string }[] = [
  { id: 'stack', label: 'Empilés' }, { id: 'explode', label: 'Éclatés' }, { id: 'isolate', label: 'Pont seul' },
];

export function ShipViewer({ ship, visuals, focused, markers = [], highlightDecks = [], onCabin, deckBadge, legend = 'booking', interactiveAll, description, forceWebglOff, headingId, decks: onlyDecks, below, overlay, describe, wheelZoom, scene3d = 'plans', initialView }: Props) {
  const v = useViewer();
  const services = useApp().ship?.services;
  // Maquette 3D : ce que montre la scène (plan, maquette, ou le passage de la tranche entre les deux).
  const [maquetteVisual, setMaquetteVisual] = useState<MaquetteVisual>('plan');
  // Une fois la maquette ouverte, la scène garde la hauteur de la vue 3D : le plan 2D et la maquette se superposent
  // exactement, et le passage de l'un à l'autre ne change pas la taille de la scène.
  const [maquetteOpened, setMaquetteOpened] = useState(false);
  // `?webgl=off` force le repli 2D (démonstration, appareils faibles, tests).
  const webglOff = useApp().runtime.webgl === 'off' || !!forceWebglOff;
  const [failure, setFailure] = useState<string | null>(null);
  const allDecks = [...ship.decks].sort((a, b) => b.number - a.number);
  const decks = onlyDecks?.length ? allDecks.filter(d => onlyDecks.includes(d.number)) : allDecks;
  const info = ship.decks.find(d => d.number === v.deck);

  useEffect(() => {
    if (v.webgl !== 'unknown') return;
    v.setWebgl(!webglOff && hasWebGL() ? 'ok' : 'indisponible');
  }, [v, webglOff]);

  const onFailure = useCallback((reason: string) => {
    setFailure(reason);
    useViewer.getState().setWebgl('indisponible');
  }, []);

  // Sans maquette (la fac de la démonstration), le choix de cabine reste en plan 2D.
  const can3d = scene3d === 'plans' || hasMaquette(ship.code);
  const is3d = can3d && v.mode === '3d' && v.webgl === 'ok';
  const maquette = scene3d === 'maquette' && can3d;
  if (maquette && is3d && !maquetteOpened) setMaquetteOpened(true);
  const offeredDecks = decks.filter(d => d.status === 'plan').map(d => d.number);

  // Maquette 3D : choisir un pont (onglet, ou pont touché sur la maquette) ouvre son plan, la tranche sortant du navire.
  const chooseDeck = (deck: number) => {
    v.setDeck(deck);
    if (maquette && is3d) v.setMode('2d');
  };

  // Onglet du pont actif toujours visible quand la rangée défile (mobile).
  const tabsRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const row = tabsRef.current;
    const active = row?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!row || !active) return;
    const left = active.offsetLeft - row.offsetLeft;
    if (left < row.scrollLeft || left + active.offsetWidth > row.scrollLeft + row.clientWidth) {
      row.scrollTo({ left: left - (row.clientWidth - active.offsetWidth) / 2, behavior: 'auto' });
    }
  }, [v.deck]);

  return <section className="fp-viewer" aria-labelledby={headingId}>
    <div className="fp-viewer__bar">
      <div className="fp-deck-tabs" role="group" aria-label="Choisir un pont" ref={tabsRef}>
        {decks.map(d => {
          const badge = deckBadge?.(d.number);
          return <button key={d.number} type="button" className="fp-deck-tab" data-status={d.status}
            aria-pressed={d.number === v.deck} onClick={() => chooseDeck(d.number)}
            aria-label={`${d.name}${d.status === 'plan' ? '' : ', plan non fourni'}${badge ? `, ${badge}` : ''}`}>
            <span>{d.name}</span>
            <small>{d.status === 'plan' ? (badge ?? 'plan') : 'sans plan'}</small>
          </button>;
        })}
      </div>
      {can3d && <div className="fp-segmented" role="group" aria-label="Type de vue">
        <button type="button" aria-pressed={!is3d} onClick={() => v.setMode('2d')}><MapIcon className="fp-icon" aria-hidden /> Plan 2D</button>
        <button type="button" aria-pressed={is3d} disabled={v.webgl === 'indisponible'} onClick={() => v.setMode('3d')}
          title={v.webgl === 'indisponible' ? 'Vue 3D indisponible sur cet appareil' : undefined}>
          <Box className="fp-icon" aria-hidden /> Vue 3D
        </button>
      </div>}
    </div>

    {is3d && scene3d === 'plans' && <div className="fp-viewer__bar fp-viewer__bar--3d" role="toolbar" aria-label="Réglages de la vue 3D">
      <div className="fp-segmented fp-segmented--sm" role="group" aria-label="Angle de caméra">
        {CAMERAS.map(c => <button key={c.id} type="button" aria-pressed={v.camera === c.id} onClick={() => v.setCamera(c.id)}>{c.label}</button>)}
      </div>
      <div className="fp-segmented fp-segmented--sm" role="group" aria-label="Disposition des ponts">
        {LAYOUTS.map(l => <button key={l.id} type="button" aria-pressed={v.layout === l.id} onClick={() => v.setLayout(l.id)}>
          {l.id === 'explode' && <Layers className="fp-icon" aria-hidden />}{l.label}
        </button>)}
      </div>
      <label className="fp-check fp-check--inline">
        <input type="checkbox" checked={v.ghostUpper} onChange={e => v.setGhostUpper(e.target.checked)} />
        <span>Ponts supérieurs transparents</span>
      </label>
      <button type="button" className="fp-btn fp-btn--ghost fp-btn--sm" onClick={v.resetCamera}><RotateCcw className="fp-icon" aria-hidden /> Recentrer</button>
    </div>}

    <div className="fp-stage" data-mode={is3d || (maquette && (maquetteOpened || maquetteVisual !== 'plan')) ? '3d' : '2d'}
      data-scene={maquette ? 'maquette' : undefined} data-visual={maquette ? maquetteVisual : undefined}>
      {maquette
        ? <MaquetteStage ship={ship} services={services ?? []} deck={v.deck} visuals={visuals} focused={focused} markers={markers}
          interactiveAll={interactiveAll} onCabin={onCabin} describe={describe} wheelZoom={wheelZoom} initialView={initialView}
          overlay={!!overlay} offeredDecks={offeredDecks} want3d={is3d} available={v.webgl === 'ok'}
          onDeck={chooseDeck} onFailure={onFailure} onVisual={setMaquetteVisual} />
        : is3d
        ? <Suspense fallback={<p className="fp-stage__caption" role="status">Chargement de la vue 3D…</p>}>
          <Ship3D ship={ship} deck={v.deck} visuals={visuals} focused={focused} markers={markers}
            highlightDecks={highlightDecks} interactiveAll={interactiveAll} camera={v.camera} layout={v.layout} ghostUpper={v.ghostUpper}
            cameraRevision={v.cameraRevision} onCabin={onCabin} onDeck={v.setDeck} onFailure={onFailure} />
          <p className="fp-stage__caption">
            Coque et hauteurs <strong>illustratives</strong> · cabines et contours issus du modèle du navire · {info?.status === 'plan' ? `${info.name} actif` : `${info?.name ?? `pont ${v.deck}`} : plan non fourni`}
          </p>
        </Suspense>
        : <DeckPlan2D ship={ship} deck={v.deck} visuals={visuals.get(v.deck)} focused={focused} markers={markers}
          interactiveAll={interactiveAll} onCabin={onCabin} describe={describe} wheelZoom={wheelZoom} initialView={initialView} />}
      {overlay && <div className="fp-stage__overlay">{overlay}</div>}
    </div>
    {below}

    {failure && <p className="fp-notice fp-notice--warning" role="status">
      La vue 3D a été désactivée ({failure}). Le plan 2D reste entièrement utilisable.
    </p>}
    {can3d && v.webgl === 'indisponible' && !failure && <p className="fp-muted fp-small">Vue 3D indisponible sur cet appareil : le plan 2D offre toutes les fonctions.</p>}
    {!can3d && <p className="fp-muted fp-small">Pas de maquette 3D pour {ship.kind === 'batiment' ? 'ce bâtiment' : 'ce navire'} : le plan 2D offre toutes les fonctions.</p>}

    <Legend kind={legend} />

    <details className="fp-textalt">
      <summary>Description textuelle du navire</summary>
      <ul>
        {allDecks.map(d => <li key={d.number}>
          <strong>{d.name}</strong> — {d.summary}{d.status === 'plan' ? '' : ' (plan non fourni)'}
          {deckBadge?.(d.number) ? ` · ${deckBadge(d.number)}` : ''}
        </li>)}
      </ul>
      {description}
    </details>
  </section>;
}
