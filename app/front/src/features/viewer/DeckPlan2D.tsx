import { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type Ref } from 'react';
import { TransformComponent, TransformWrapper, type ReactZoomPanPinchRef } from 'react-zoom-pan-pinch';
import { Maximize, Minus, Plus, ScanLine } from 'lucide-react';
import type { PlanCabin, ShipConfig } from '../../types/ship';
import { composePlan, svgEl } from './svgCompose';
import { deckName, directionLabels } from '../../data/ships';
import { beamFitScale, centerOn, labelScale, outerViewBox, toOuter, visibleBox, type Box, type Orientation, type Vec, type ZoomState } from './planGeometry';
import { PlanMinimap } from './PlanMinimap';
import { VISUAL_LABEL, type DeckVisuals, type PlanMarker } from './types';
import { rasterPlan, type ImagePlan } from './planRaster';

/** Accès au plan affiché, pour le passage 2D ↔ 3D de la maquette (ShipViewer). */
export interface DeckPlanHandle {
  /** Pont dessiné et transformation plan (unités du plan) → pixels client ; null tant que le plan n'est pas prêt. */
  projection(): { deck: number; matrice: DOMMatrix } | null;
  /** Image du plan tel qu'il est affiché sur la zone donnée (coordonnées client). */
  image(zone: DOMRect): Promise<ImagePlan | null>;
  /** Termine d'un coup les animations d'entrée du plan (le passage depuis la 3D en tient lieu). */
  finirEntree(): void;
}

interface Props {
  ship: ShipConfig;
  deck: number;
  visuals?: DeckVisuals;
  focused: string | null;
  markers?: PlanMarker[];
  /** Toutes les cabines cliquables (exploration, choix d'une position). */
  interactiveAll?: boolean;
  onCabin?: (numero: string) => void;
  label?: string;
  /** Masque la mini-carte (aperçus compacts). */
  minimap?: boolean;
  /** Infobulle au survol (souris) : titre et lignes courtes. */
  describe?: (numero: string) => { title: string; lines: string[] } | null;
  /** Molette = zoom (par défaut). À false, la molette fait défiler la page ; zoom au pincement ou Ctrl + molette. */
  wheelZoom?: boolean;
  /**
   * Cadrage à l'ouverture d'un pont : `reading` (par défaut) remplit la zone avec la largeur du navire ;
   * `overview` montre tout le navire quand le plan est horizontal (grand écran), puis zoome sur la cabine touchée.
   */
  initialView?: 'reading' | 'overview';
  handle?: Ref<DeckPlanHandle | null>;
}

const MAX_SCALE = 12;
/** Taille des numéros de cabine sur le plan (unités du plan, 10 par mètre). */
const LABEL_UNITS = 9.5;
const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Étendue (repère du plan) de chaque tranche du navire d'après les cabines du pont : [libellé, début, fin]. */
function zoneSpans(cabins: PlanCabin[]): [string, number, number][] {
  const spans: [string, number, number][] = [];
  for (const [zone, text] of [['avant', 'AVANT'], ['centre', 'MILIEU'], ['arriere', 'ARRIÈRE']] as const) {
    const ys = cabins.filter(c => c.zone === zone).flatMap(c => [c.bbox[1], c.bbox[1] + c.bbox[3]]);
    if (ys.length) spans.push([text, Math.min(...ys), Math.max(...ys)]);
  }
  return spans;
}

/**
 * Plan 2D interactif, dessiné à partir du modèle du navire (`svgCompose.ts`) et recoloré par classes CSS.
 * - Horizontal (proue à droite, comme la signalétique) si la zone est plus large que haute.
 * - Cadrage de lecture : la largeur du navire occupe la zone ; mini-carte pour la vue d'ensemble.
 * - Souris, molette, pincement, clavier (Tab entre cabines, Entrée/Espace, flèches pour se déplacer).
 */
export function DeckPlan2D({ ship, deck, visuals, focused, markers = [], interactiveAll = false, onCabin, label, minimap = true, describe, wheelZoom = true, initialView = 'reading', handle }: Props) {
  const stage = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const zoom = useRef<ReactZoomPanPinchRef | null>(null);
  const overlayRef = useRef<SVGGElement | null>(null);
  const composedRef = useRef<{ deck: number; svg: SVGSVGElement; deckLayer: SVGGElement } | null>(null);
  const entreeFinie = useRef<SVGSVGElement | null>(null);
  const [size, setSize] = useState<{ W: number; H: number } | null>(null);
  const [state, setState] = useState<{ status: 'loading' | 'ready' | 'error'; message?: string }>({ status: 'loading' });
  const [ready, setReady] = useState(0);
  const [visible, setVisible] = useState<Box | null>(null);
  const [zoomed, setZoomed] = useState(false);
  const [hover, setHover] = useState<{ numero: string; x: number; y: number } | null>(null);
  const deckInfo = ship.decks.find(d => d.number === deck);
  const plan = ship.plan.decks[String(deck)];
  const onCabinRef = useRef(onCabin);
  onCabinRef.current = onCabin;

  const orientation: Orientation | null = size ? (size.W > size.H * 1.05 ? 'horizontal' : 'vertical') : null;
  const vb = useMemo(() => orientation ? outerViewBox(ship.backgroundViewBox, orientation) : null, [orientation, ship.backgroundViewBox]);
  const beam = ship.backgroundViewBox[2];

  useLayoutEffect(() => {
    const el = stage.current;
    if (!el) return;
    const update = () => {
      const r = el.getBoundingClientRect();
      if (r.width && r.height) setSize(prev => (prev && Math.abs(prev.W - r.width) < 1 && Math.abs(prev.H - r.height) < 1 ? prev : { W: r.width, H: r.height }));
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Composition du plan à partir du modèle (déjà chargé : pas d'attente réseau par pont).
  useEffect(() => {
    if (!orientation || deckInfo?.status !== 'plan' || !host.current) return;
    try {
      const composed = composePlan(ship, deck, { orientation, title: label ?? `Plan : ${deckName(ship, deck)}, ${ship.name}` });
      host.current.replaceChildren(composed.svg);
      overlayRef.current = composed.overlay;
      composedRef.current = { deck, svg: composed.svg, deckLayer: composed.deckLayer };
      composed.svg.querySelectorAll<SVGGElement>('g[data-name]').forEach(g => {
        g.classList.add('fp-cabin');
        g.dataset.numero = g.getAttribute('data-name') ?? '';
      });
      setState({ status: 'ready' });
      setReady(n => n + 1);
    } catch (error) {
      setState({ status: 'error', message: error instanceof Error ? error.message : 'Plan illisible' });
    }
  }, [orientation, deck, deckInfo?.status, ship, label]);

  useImperativeHandle(handle, () => ({
    projection() {
      const c = composedRef.current;
      const m = c && c.svg.isConnected ? c.deckLayer.getScreenCTM() : null;
      return c && m && state.status === 'ready' ? { deck: c.deck, matrice: DOMMatrix.fromMatrix(m) } : null;
    },
    image(zone) {
      const c = composedRef.current;
      return c ? rasterPlan(c.svg, c.deckLayer, zone) : Promise.resolve(null);
    },
    finirEntree() {
      // Une fois par plan composé : les animations d'entrée n'existent qu'à la composition.
      if (!composedRef.current || entreeFinie.current === composedRef.current.svg) return;
      entreeFinie.current = composedRef.current.svg;
      for (const a of stage.current?.getAnimations({ subtree: true }) ?? []) {
        // Seules les animations finies (entrée du plan) ; le halo de la cabine choisie tourne en boucle.
        if (Number.isFinite(a.effect?.getComputedTiming().endTime ?? Infinity)) a.finish();
      }
    },
  }), [state.status]);

  const apply = useCallback((z: ZoomState, animate = true, duration = 320) => {
    const api = zoom.current;
    if (!api || !size) return;
    const scale = Math.min(MAX_SCALE, Math.max(1, z.scale));
    const x = Math.min(0, Math.max(size.W - size.W * scale, z.positionX));
    const y = Math.min(0, Math.max(size.H - size.H * scale, z.positionY));
    api.setTransform(x, y, scale, animate && !reduced() ? duration : 0, duration > 320 ? 'easeInOutCubic' : 'easeOut');
  }, [size]);

  const readingScale = useCallback(() => (vb && size && orientation ? beamFitScale(vb, size.W, size.H, orientation, beam) : 1), [vb, size, orientation, beam]);

  /** Zoom sur une cabine : ses voisines restent visibles et les numéros se lisent (≈ 12 px sur grand écran). */
  const focusScale = useCallback(() => {
    if (!vb || !size || !orientation) return 1;
    const fit = readingScale();
    return orientation === 'horizontal'
      ? Math.max(fit * 1.15, labelScale(vb, size.W, size.H, LABEL_UNITS, 12, 1, MAX_SCALE))
      : Math.max(fit * 1.25, labelScale(vb, size.W, size.H, LABEL_UNITS, 10, 1, MAX_SCALE));
  }, [vb, size, orientation, readingScale]);

  /** Cadrage de lecture centré sur les cabines proposées (ou le milieu du pont). */
  const frameReading = useCallback((animate: boolean) => {
    if (!vb || !size || !orientation || !plan) return;
    const offered = plan.cabins.filter(c => {
      const s = visuals?.states.get(c.id);
      return s === 'available' || s === 'selected' || s === 'recommended';
    });
    const pool = offered.length ? offered : plan.cabins;
    const cy = pool.reduce((sum, c) => sum + c.center[1], 0) / Math.max(1, pool.length);
    const [dx, , dw] = ship.deckViewBox;
    apply(centerOn(vb, size.W, size.H, toOuter([dx + dw / 2, cy], orientation), readingScale()), animate);
  }, [vb, size, orientation, plan, visuals, ship.deckViewBox, apply, readingScale]);

  /** Vue d'ensemble : tout le navire si le plan est horizontal, sinon le cadrage de lecture. */
  const frameStart = useCallback((animate: boolean) => {
    if (initialView === 'overview' && orientation === 'horizontal') apply({ scale: 1, positionX: 0, positionY: 0 }, animate, 520);
    else frameReading(animate);
  }, [initialView, orientation, apply, frameReading]);

  // Cadrage initial à chaque nouveau pont / orientation.
  const framedFor = useRef<{ key: string; W: number } | null>(null);
  useEffect(() => {
    if (state.status !== 'ready' || !orientation || !size) return;
    // Recadrage aussi quand la largeur change nettement (rotation, redimensionnement) ; pas pour une barre de
    // défilement qui apparaît ou la barre d'adresse mobile, qui effaceraient le zoom choisi par le passager.
    const key = `${deck}-${orientation}-${ready}`;
    const last = framedFor.current;
    if (last && last.key === key && Math.abs(last.W - size.W) < 80) return;
    framedFor.current = { key, W: size.W };
    requestAnimationFrame(() => frameStart(false));
  }, [state.status, deck, orientation, ready, size, frameStart]);

  // États, accessibilité, badges non colorimétriques, marqueurs.
  useEffect(() => {
    const root = host.current;
    const overlay = overlayRef.current;
    if (!root || !overlay || state.status !== 'ready') return;
    overlay.replaceChildren();
    // Repères Avant / Milieu / Arrière : étendue des tranches du modèle (cf.tranche des cabines), navire seulement.
    const [, , dw] = ship.deckViewBox;
    const zones = svgEl('g', { class: 'fp-zones', 'aria-hidden': 'true' });
    for (const [text, y0, y1] of ship.kind === 'navire' ? zoneSpans(plan?.cabins ?? []) : []) {
      const y = (y0 + y1) / 2;
      for (const x of [-25, dw + 25]) {
        zones.appendChild(svgEl('line', { x1: x, x2: x, y1: y0 + 6, y2: y1 - 6 }));
        const t = svgEl('text', { x, y, transform: `rotate(-90 ${x} ${y})` });
        t.textContent = text;
        zones.appendChild(t);
      }
    }
    overlay.appendChild(zones);
    const byId = new Map(plan?.cabins.map(c => [c.id, c]));
    // Ordre d'apparition des cabines proposées, de la poupe à la proue (animation d'entrée du plan).
    const offeredOrder = new Map((plan?.cabins ?? [])
      .filter(c => { const s = visuals?.states.get(c.id); return s === 'available' || s === 'recommended' || s === 'selected'; })
      .sort((a, b) => b.center[1] - a.center[1])
      .map((c, i) => [c.id, i]));
    root.querySelectorAll<SVGGElement>('g.fp-cabin').forEach(g => {
      const numero = g.dataset.numero!;
      const visual = visuals?.states.get(numero) ?? 'neutral';
      const interactive = interactiveAll || (visual !== 'unavailable' && visual !== 'neutral');
      g.dataset.state = visual;
      g.dataset.dim = String(!!visuals?.dimmed.has(numero) && numero !== focused);
      g.dataset.focused = String(numero === focused);
      const order = offeredOrder.get(numero);
      if (order !== undefined) g.style.setProperty('--fp-i', String(order));
      else g.style.removeProperty('--fp-i');
      g.setAttribute('role', 'button');
      g.setAttribute('tabindex', interactive ? '0' : '-1');
      if (visual === 'selected' || visual === 'available' || visual === 'recommended') g.setAttribute('aria-pressed', String(visual === 'selected'));
      else g.removeAttribute('aria-pressed');
      g.setAttribute('aria-label', `Cabine ${numero}, ${VISUAL_LABEL[visual]}`);
      const cabin = byId.get(numero);
      if (cabin && visual === 'selected') {
        const [hx, hy, hw, hh] = cabin.bbox;
        overlay.appendChild(svgEl('rect', { class: 'fp-sel-halo', x: hx - 3, y: hy - 3, width: hw + 6, height: hh + 6, rx: 3 }));
      }
      if (cabin && (visual === 'selected' || visual === 'recommended')) {
        const [x, y, w] = cabin.bbox;
        const badge = svgEl('g', { class: 'fp-mark', transform: `translate(${x + w - 3} ${y + 3})` });
        badge.appendChild(svgEl('circle', { r: 6.5, fill: visual === 'selected' ? 'var(--fp-navy)' : 'var(--fp-navy-deep)' }));
        const t = svgEl('text', orientation === 'horizontal' ? { transform: 'rotate(-90)' } : {});
        t.textContent = visual === 'selected' ? '✓' : '★';
        badge.appendChild(t);
        overlay.appendChild(badge);
      }
    });
    for (const marker of markers.filter(m => m.deck === deck)) {
      const cabin = byId.get(marker.cabin);
      if (!cabin) continue;
      const [cx, cy] = cabin.center;
      const g = svgEl('g', { class: 'fp-mark', transform: `translate(${cx} ${cy})` });
      const color = marker.role === 'depart' ? 'var(--fp-navy-deep)' : '#b3261e';
      g.appendChild(svgEl('circle', { class: 'fp-marker-pin', r: 12, fill: color, opacity: 0.6 }));
      g.appendChild(svgEl('circle', { r: 11, fill: color }));
      const t = svgEl('text', orientation === 'horizontal' ? { transform: 'rotate(-90)', 'font-size': 11 } : { 'font-size': 11 });
      t.textContent = marker.role === 'depart' ? 'A' : 'B';
      g.appendChild(t);
      overlay.appendChild(g);
    }
  }, [visuals, focused, markers, deck, ready, state.status, interactiveAll, plan, orientation, ship.deckViewBox, ship.kind]);

  const centerCabin = useCallback((numero: string, minScale: number) => {
    const cabin = plan?.cabins.find(c => c.id === numero);
    const current = zoom.current?.instance.transformState;
    if (!cabin || !vb || !size || !orientation || !current) return;
    const scale = Math.max(current.scale, minScale);
    // Plongée depuis la vue d'ensemble : un peu plus lente, pour suivre où l'on va.
    apply(centerOn(vb, size.W, size.H, toOuter(cabin.center, orientation), scale), true, scale > current.scale * 1.3 ? 620 : 320);
  }, [plan, vb, size, orientation, apply]);

  // Recentrage (et zoom en douceur depuis la vue d'ensemble) sur la cabine touchée, cherchée ou conseillée.
  useEffect(() => {
    if (focused && state.status === 'ready') requestAnimationFrame(() => centerCabin(focused, focusScale()));
  }, [focused, ready, state.status, centerCabin, focusScale]);

  const down = useRef<{ x: number; y: number } | null>(null);
  const pick = (target: EventTarget | null) => {
    const g = (target as Element | null)?.closest?.('g.fp-cabin') as SVGGElement | null;
    if (g && g.getAttribute('tabindex') === '0') onCabinRef.current?.(g.dataset.numero!);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const g = (e.target as Element).closest?.('g.fp-cabin');
    if (g && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      pick(g);
      return;
    }
    const step = 120;
    const moves: Record<string, Vec> = { ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] };
    const move = moves[e.key];
    const current = zoom.current?.instance.transformState;
    if (move && current && !g) {
      e.preventDefault();
      apply({ scale: current.scale, positionX: current.positionX + move[0], positionY: current.positionY + move[1] });
    }
  };

  const hasPlan = deckInfo?.status === 'plan';
  const directions = directionLabels(ship);
  // Côté de l'écran où se trouve la cabine affichée : la fiche se pose de l'autre côté pour ne pas la cacher.
  const focusSide = (() => {
    const cabin = focused && visible && orientation === 'horizontal' ? plan?.cabins.find(c => c.id === focused) : undefined;
    if (!cabin || !visible) return undefined;
    return toOuter(cabin.center, 'horizontal')[0] < visible.x + visible.w / 2 ? 'left' : 'right';
  })();

  return <div className="fp-plan" ref={stage} data-zoomed={zoomed} data-orientation={orientation ?? undefined} data-focus-side={focusSide}
    onPointerDown={e => { down.current = { x: e.clientX, y: e.clientY }; }}
    onClick={e => {
      const d = down.current;
      if (d && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 6) return;
      pick(e.target);
    }}
    onFocus={e => {
      const g = (e.target as Element).closest?.('g.fp-cabin') as SVGGElement | null;
      if (!g || !visible || !orientation) return;
      const cabin = plan?.cabins.find(c => c.id === g.dataset.numero);
      if (!cabin) return;
      const [ox, oy] = toOuter(cabin.center, orientation);
      if (ox < visible.x || ox > visible.x + visible.w || oy < visible.y || oy > visible.y + visible.h) centerCabin(cabin.id, 1);
    }}
    onKeyDown={onKeyDown}
    onPointerMove={e => {
      if (!describe || e.pointerType !== 'mouse' || e.buttons) { if (hover) setHover(null); return; }
      const g = (e.target as Element).closest?.('g.fp-cabin') as SVGGElement | null;
      const box = stage.current?.getBoundingClientRect();
      if (!g || !box || g.getAttribute('tabindex') !== '0') { if (hover) setHover(null); return; }
      setHover({ numero: g.dataset.numero!, x: e.clientX - box.left, y: e.clientY - box.top });
    }}
    onPointerLeave={() => setHover(null)}>
    {!hasPlan
      ? <div className="fp-stage__empty" role="status">
        <h3>{deckName(ship, deck)} · plan non fourni</h3>
        <p className="fp-muted">Le modèle du navire ne décrit aucun espace sur ce niveau. Il n’est pas reconstitué.</p>
        {deckInfo && <p><strong>D’après le modèle :</strong> {deckInfo.summary}</p>}
      </div>
      : <>
        {state.status === 'loading' && <p className="fp-stage__caption" role="status">Préparation du plan…</p>}
        {state.status === 'error' && <div className="fp-stage__empty" role="alert"><h3>Plan indisponible</h3><p>{state.message}</p></div>}
        {orientation && <TransformWrapper key={`${deck}-${orientation}`} ref={zoom} minScale={1} maxScale={MAX_SCALE}
          doubleClick={{ mode: 'zoomIn', step: 0.7 }} wheel={wheelZoom ? { step: 0.12 } : { step: 0.12, activationKeys: ['Control', 'Meta'] }} panning={{ velocityDisabled: true }}
          onTransformed={(_, z) => { setZoomed(z.scale > 1.04); if (vb && size) setVisible(visibleBox(vb, size.W, size.H, z)); }}>
          {({ zoomIn, zoomOut, resetTransform }) => <>
            <div className="fp-stage__tools" aria-label="Commandes du plan">
              <button type="button" className="fp-btn fp-btn--icon" aria-label="Zoom avant" title="Zoom avant" onClick={() => zoomIn(0.5)}><Plus className="fp-icon" aria-hidden /></button>
              <button type="button" className="fp-btn fp-btn--icon" aria-label="Zoom arrière" title="Zoom arrière" onClick={() => zoomOut(0.5)}><Minus className="fp-icon" aria-hidden /></button>
              {initialView === 'reading' && <button type="button" className="fp-btn fp-btn--icon" aria-label="Cadrage de lecture" title="Cadrage de lecture" onClick={() => frameReading(true)}><ScanLine className="fp-icon" aria-hidden /></button>}
              <button type="button" className="fp-btn fp-btn--icon fp-stage__all" aria-label="Voir tout le pont" title="Voir tout le pont" data-active={!zoomed}
                onClick={() => resetTransform(reduced() ? 0 : 520, 'easeInOutCubic')}><Maximize className="fp-icon" aria-hidden /><span className="fp-stage__tool-label" aria-hidden>Tout le pont</span></button>
            </div>
            <TransformComponent wrapperStyle={{ width: '100%', height: '100%' }} contentStyle={{ width: '100%', height: '100%' }}>
              <div ref={host} className="fp-plan__host" />
            </TransformComponent>
          </>}
        </TransformWrapper>}
        {minimap && vb && orientation && plan && state.status === 'ready' && <PlanMinimap vb={vb} orientation={orientation}
          outline={ship.outline} cabins={plan.cabins} states={visuals?.states} visible={visible}
          onJump={point => {
            const current = zoom.current?.instance.transformState;
            if (current && size) apply(centerOn(vb, size.W, size.H, point, current.scale), false);
          }} />}
        {orientation && state.status === 'ready' && <div className="fp-stage__dir" data-orientation={orientation} aria-hidden>
          <span>{orientation === 'horizontal' ? `← ${directions.back}` : `${directions.front} ↑`}</span>
          <span>{orientation === 'horizontal' ? `${directions.front} →` : `${directions.back} ↓`}</span>
        </div>}
        {hover && (() => {
          const info = describe?.(hover.numero);
          if (!info || !size) return null;
          const left = Math.min(hover.x + 14, size.W - 230);
          const top = hover.y > size.H - 120 ? hover.y - 96 : hover.y + 16;
          return <div className="fp-hovercard" style={{ left, top }} aria-hidden>
            <strong>{info.title}</strong>
            {info.lines.map(line => <span key={line}>{line}</span>)}
          </div>;
        })()}
        <p className="fp-stage__caption">
          Plan {ship.name} · {deckName(ship, deck)} · {orientation === 'horizontal' ? directions.right : directions.up} · glisser pour se déplacer, {wheelZoom ? 'pincer ou molette pour zoomer' : 'pincer ou Ctrl + molette pour zoomer'}
        </p>
      </>}
  </div>;
}
