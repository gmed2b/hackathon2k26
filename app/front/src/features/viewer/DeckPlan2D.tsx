import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { TransformComponent, TransformWrapper, type ReactZoomPanPinchRef } from 'react-zoom-pan-pinch';
import { Maximize, Minus, Plus, ScanLine } from 'lucide-react';
import type { ShipConfig } from '../../types/ship';
import { composePlan, fetchSvg, relabelCabin, svgEl } from './svgCompose';
import { beamFitScale, centerOn, outerViewBox, toOuter, visibleBox, type Box, type Orientation, type Vec, type ZoomState } from './planGeometry';
import { PlanMinimap } from './PlanMinimap';
import { VISUAL_LABEL, type DeckVisuals, type PlanMarker } from './types';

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
}

const MAX_SCALE = 12;
const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Plan 2D interactif : SVG officiels recomposés et recolorés par classes CSS.
 * - Horizontal (proue à droite, comme la signalétique) si la zone est plus large que haute.
 * - Cadrage de lecture : la largeur du navire occupe la zone ; mini-carte pour la vue d'ensemble.
 * - Souris, molette, pincement, clavier (Tab entre cabines, Entrée/Espace, flèches pour se déplacer).
 */
export function DeckPlan2D({ ship, deck, visuals, focused, markers = [], interactiveAll = false, onCabin, label, minimap = true, describe, wheelZoom = true }: Props) {
  const stage = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const zoom = useRef<ReactZoomPanPinchRef | null>(null);
  const overlayRef = useRef<SVGGElement | null>(null);
  const [size, setSize] = useState<{ W: number; H: number } | null>(null);
  const [state, setState] = useState<{ status: 'loading' | 'ready' | 'error'; message?: string }>({ status: 'loading' });
  const [ready, setReady] = useState(0);
  const [visible, setVisible] = useState<Box | null>(null);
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

  // Chargement et composition du plan (SVG originaux, jamais modifiés sur disque).
  useEffect(() => {
    if (!orientation || !deckInfo?.planUrl || !host.current) return;
    let cancelled = false;
    setState({ status: 'loading' });
    Promise.all([fetchSvg(ship.backgroundUrl), fetchSvg(deckInfo.planUrl)]).then(([bg, svgText]) => {
      if (cancelled || !host.current) return;
      const composed = composePlan(bg, svgText, {
        orientation, backgroundViewBox: ship.backgroundViewBox, deckViewBox: ship.deckViewBox,
        title: label ?? `Plan du pont ${deck} du ${ship.name}`,
      });
      host.current.replaceChildren(composed.svg);
      overlayRef.current = composed.overlay;
      const indexed = new Set(plan?.cabins.map(c => c.id) ?? []);
      composed.svg.querySelectorAll<SVGGElement>('g[data-name]').forEach(g => {
        const numero = g.getAttribute('data-name') ?? '';
        if (!indexed.has(numero)) return;
        g.classList.add('fp-cabin');
        g.dataset.numero = numero;
        relabelCabin(g, orientation);
      });
      setState({ status: 'ready' });
      setReady(n => n + 1);
    }).catch((error: unknown) => {
      if (!cancelled) setState({ status: 'error', message: error instanceof Error ? error.message : 'Plan inaccessible' });
    });
    return () => { cancelled = true; };
  }, [orientation, deck, deckInfo?.planUrl, ship, label, plan]);

  const apply = useCallback((z: ZoomState, animate = true) => {
    const api = zoom.current;
    if (!api || !size) return;
    const scale = Math.min(MAX_SCALE, Math.max(1, z.scale));
    const x = Math.min(0, Math.max(size.W - size.W * scale, z.positionX));
    const y = Math.min(0, Math.max(size.H - size.H * scale, z.positionY));
    api.setTransform(x, y, scale, animate && !reduced() ? 320 : 0, 'easeOut');
  }, [size]);

  const readingScale = useCallback(() => (vb && size && orientation ? beamFitScale(vb, size.W, size.H, orientation, beam) : 1), [vb, size, orientation, beam]);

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
    requestAnimationFrame(() => frameReading(false));
  }, [state.status, deck, orientation, ready, size, frameReading]);

  // États, accessibilité, badges non colorimétriques, marqueurs.
  useEffect(() => {
    const root = host.current;
    const overlay = overlayRef.current;
    if (!root || !overlay || state.status !== 'ready') return;
    overlay.replaceChildren();
    // Repères Avant / Milieu / Arrière (tiers de la longueur du plan, même convention que les fiches).
    const [, , dw, dh] = ship.deckViewBox;
    const zones = svgEl('g', { class: 'fp-zones', 'aria-hidden': 'true' });
    for (const y of [dh / 3, (2 * dh) / 3]) {
      zones.appendChild(svgEl('line', { x1: -40, x2: -4, y1: y, y2: y }));
      zones.appendChild(svgEl('line', { x1: dw + 4, x2: dw + 40, y1: y, y2: y }));
    }
    ([['AVANT', dh / 6], ['MILIEU', dh / 2], ['ARRIÈRE', (5 * dh) / 6]] as const).forEach(([text, y]) => {
      for (const x of [-22, dw + 22]) {
        const t = svgEl('text', { x, y, transform: `rotate(-90 ${x} ${y})` });
        t.textContent = text;
        zones.appendChild(t);
      }
    });
    overlay.appendChild(zones);
    const byId = new Map(plan?.cabins.map(c => [c.id, c]));
    root.querySelectorAll<SVGGElement>('g.fp-cabin').forEach(g => {
      const numero = g.dataset.numero!;
      const visual = visuals?.states.get(numero) ?? 'neutral';
      const interactive = interactiveAll || (visual !== 'unavailable' && visual !== 'neutral');
      g.dataset.state = visual;
      g.dataset.dim = String(!!visuals?.dimmed.has(numero) && numero !== focused);
      g.dataset.focused = String(numero === focused);
      g.setAttribute('role', 'button');
      g.setAttribute('tabindex', interactive ? '0' : '-1');
      g.setAttribute('aria-label', `Cabine ${numero}, ${VISUAL_LABEL[visual]}`);
      if (visual === 'selected' || visual === 'available' || visual === 'recommended') g.setAttribute('aria-pressed', String(visual === 'selected'));
      else g.removeAttribute('aria-pressed');
      const cabin = byId.get(numero);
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
  }, [visuals, focused, markers, deck, ready, state.status, interactiveAll, plan, orientation, ship.deckViewBox]);

  const centerCabin = useCallback((numero: string, minScale: number) => {
    const cabin = plan?.cabins.find(c => c.id === numero);
    const current = zoom.current?.instance.transformState;
    if (!cabin || !vb || !size || !orientation || !current) return;
    apply(centerOn(vb, size.W, size.H, toOuter(cabin.center, orientation), Math.max(current.scale, minScale)));
  }, [plan, vb, size, orientation, apply]);

  // Recentrage sur la cabine choisie depuis la liste, la recherche ou l'assistant.
  useEffect(() => {
    if (focused && state.status === 'ready') requestAnimationFrame(() => centerCabin(focused, readingScale() * 1.25));
  }, [focused, ready, state.status, centerCabin, readingScale]);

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

  return <div className="fp-plan" ref={stage}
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
        <h3>Pont {deck} · plan non fourni</h3>
        <p className="fp-muted">Aucun plan n’a été transmis pour ce pont. Il n’est pas reconstitué.</p>
        {deckInfo && <p><strong>D’après la signalétique :</strong> {deckInfo.summary}</p>}
      </div>
      : <>
        {state.status === 'loading' && <p className="fp-stage__caption" role="status">Chargement du plan du pont {deck}…</p>}
        {state.status === 'error' && <div className="fp-stage__empty" role="alert"><h3>Plan indisponible</h3><p>{state.message}</p></div>}
        {orientation && <TransformWrapper key={`${deck}-${orientation}`} ref={zoom} minScale={1} maxScale={MAX_SCALE}
          doubleClick={{ mode: 'zoomIn', step: 0.7 }} wheel={wheelZoom ? { step: 0.12 } : { step: 0.12, activationKeys: ['Control', 'Meta'] }} panning={{ velocityDisabled: true }}
          onTransformed={(_, z) => { if (vb && size) setVisible(visibleBox(vb, size.W, size.H, z)); }}>
          {({ zoomIn, zoomOut, resetTransform }) => <>
            <div className="fp-stage__tools" aria-label="Commandes du plan">
              <button type="button" className="fp-btn fp-btn--icon" aria-label="Zoom avant" onClick={() => zoomIn(0.5)}><Plus className="fp-icon" aria-hidden /></button>
              <button type="button" className="fp-btn fp-btn--icon" aria-label="Zoom arrière" onClick={() => zoomOut(0.5)}><Minus className="fp-icon" aria-hidden /></button>
              <button type="button" className="fp-btn fp-btn--icon" aria-label="Cadrage de lecture" title="Cadrage de lecture" onClick={() => frameReading(true)}><ScanLine className="fp-icon" aria-hidden /></button>
              <button type="button" className="fp-btn fp-btn--icon" aria-label="Voir tout le pont" title="Voir tout le pont" onClick={() => resetTransform(reduced() ? 0 : 300)}><Maximize className="fp-icon" aria-hidden /></button>
            </div>
            <TransformComponent wrapperStyle={{ width: '100%', height: '100%' }} contentStyle={{ width: '100%', height: '100%' }}>
              <div ref={host} className="fp-plan__host" />
            </TransformComponent>
          </>}
        </TransformWrapper>}
        {minimap && vb && orientation && plan && state.status === 'ready' && <PlanMinimap vb={vb} orientation={orientation}
          deckViewBox={ship.deckViewBox} cabins={plan.cabins} states={visuals?.states} visible={visible}
          onJump={point => {
            const current = zoom.current?.instance.transformState;
            if (current && size) apply(centerOn(vb, size.W, size.H, point, current.scale), false);
          }} />}
        {orientation && state.status === 'ready' && <div className="fp-stage__dir" data-orientation={orientation} aria-hidden>
          <span>{orientation === 'horizontal' ? '← Arrière' : 'Avant ↑'}</span>
          <span>{orientation === 'horizontal' ? 'Avant →' : 'Arrière ↓'}</span>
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
          Plan officiel · pont {deck} · {orientation === 'horizontal' ? 'proue à droite' : 'proue en haut'} · glisser pour se déplacer, {wheelZoom ? 'pincer ou molette pour zoomer' : 'pincer ou Ctrl + molette pour zoomer'}
        </p>
      </>}
  </div>;
}
