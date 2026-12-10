import { useRef } from 'react';
import type { PlanCabin } from '../../types/ship';
import type { Box, Orientation, Vec } from './planGeometry';
import type { CabinVisual } from './types';

const FILL: Record<CabinVisual, string> = {
  available: 'var(--fp-cabin-available)',
  selected: 'var(--fp-cabin-selected)',
  recommended: 'var(--fp-cabin-recommended)',
  unavailable: '#cfd2dd',
  neutral: '#cfd2dd',
};

interface Props {
  vb: Box;
  orientation: Orientation;
  deckViewBox: [number, number, number, number];
  cabins: PlanCabin[];
  states?: Map<string, CabinVisual>;
  visible: Box | null;
  onJump: (outerPoint: Vec) => void;
}

/**
 * Vue d'ensemble du pont (silhouette schématique + cabines) avec le cadre visible.
 * Un appui ou un glissé déplace la vue principale. Décorative pour les lecteurs d'écran :
 * la navigation clavier passe par les cabines elles-mêmes et la liste.
 */
export function PlanMinimap({ vb, orientation, deckViewBox, cabins, states, visible, onJump }: Props) {
  const ref = useRef<SVGSVGElement>(null);
  const dragging = useRef(false);
  const [dx, dy, dw, dh] = deckViewBox;

  const jump = (clientX: number, clientY: number) => {
    const svg = ref.current;
    if (!svg) return;
    const r = svg.getBoundingClientRect();
    const s = Math.min(r.width / vb.w, r.height / vb.h);
    const ox = (r.width - vb.w * s) / 2;
    const oy = (r.height - vb.h * s) / 2;
    onJump([vb.x + (clientX - r.left - ox) / s, vb.y + (clientY - r.top - oy) / s]);
  };

  return <svg ref={ref} className={`fp-minimap fp-minimap--${orientation}`} viewBox={`${vb.x} ${vb.y} ${vb.w} ${vb.h}`}
    aria-hidden="true" focusable="false"
    onPointerDown={e => { dragging.current = true; e.currentTarget.setPointerCapture(e.pointerId); jump(e.clientX, e.clientY); e.stopPropagation(); }}
    onPointerMove={e => { if (dragging.current) jump(e.clientX, e.clientY); }}
    onPointerUp={() => { dragging.current = false; }}
    onClick={e => e.stopPropagation()}>
    <g transform={orientation === 'horizontal' ? 'rotate(90)' : undefined}>
      {/* Silhouette schématique (repère : proue en haut du plan). */}
      <path d={`M ${dx} ${dy + 260} Q ${dx} ${dy - 40} ${dx + dw / 2} ${dy - 150} Q ${dx + dw} ${dy - 40} ${dx + dw} ${dy + 260} V ${dy + dh} H ${dx} Z`}
        fill="var(--fp-white)" stroke="var(--fp-navy)" strokeWidth={6} />
      {cabins.map(c => <rect key={c.id} x={c.bbox[0]} y={c.bbox[1]} width={c.bbox[2]} height={c.bbox[3]}
        fill={FILL[states?.get(c.id) ?? 'neutral']} />)}
    </g>
    {visible && <rect className="fp-minimap__view" x={visible.x} y={visible.y} width={visible.w} height={visible.h} />}
  </svg>;
}
