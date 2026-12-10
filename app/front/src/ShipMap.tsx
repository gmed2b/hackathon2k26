import { useEffect, useRef, useState } from 'react';
import { TransformWrapper, TransformComponent } from 'react-zoom-pan-pinch';
import { Plus, Minus, Maximize } from 'lucide-react';
import { mapped, ship } from './ship';
import type { Cabin } from './types';

type Props = {
  deck: number;
  cabins: Cabin[];
  chosen: string[];
  detail: string | null;
  recommended: ReadonlySet<string>;
  hide: boolean;
  onCabin: (id: string) => void;
};

export function ShipMap({ deck, cabins, chosen, detail, recommended, hide, onCabin }: Props) {
  const [plan, setPlan] = useState<{ deck: number; svg?: string; error?: boolean }>();
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!ship.decks.includes(deck)) return;
    const controller = new AbortController();
    fetch(ship.plan(deck), { signal: controller.signal }).then(response => {
      if (!response.ok) throw new Error('Plan inaccessible');
      return response.text();
    }).then(svg => setPlan({ deck, svg })).catch(() => {
      if (!controller.signal.aborted) setPlan({ deck, error: true });
    });
    return () => controller.abort();
  }, [deck]);

  const svg = plan?.deck === deck ? plan.svg : undefined;
  useEffect(() => {
    if (!ref.current) return;
    ref.current.innerHTML = svg ?? '';
    ref.current.querySelector('svg')?.setAttribute('preserveAspectRatio', 'xMidYMid meet');
  }, [svg, deck]);

  useEffect(() => {
    ref.current?.querySelectorAll<SVGGElement>('g[data-name]').forEach(group => {
      const id = group.getAttribute('data-name') ?? '';
      if (!mapped(deck, id)) return;
      const available = cabins.some(c => c.numero === id && c.pont === deck);
      const selected = available && chosen.includes(id);
      const suggested = available && recommended.has(id);
      group.classList.toggle('available', available);
      group.classList.toggle('chosen', selected);
      group.classList.toggle('recommended', suggested);
      group.classList.toggle('focused', id === detail);
      group.style.opacity = hide && !available && detail !== id ? '0.15' : '1';
      group.setAttribute('role', 'button');
      group.setAttribute('tabindex', '0');
      group.setAttribute('aria-label', `Cabine ${id}, ${selected ? 'sélectionnée' : suggested ? 'recommandée' : available ? 'disponible' : 'non proposée'}`);
      group.onclick = () => onCabin(id);
      group.onkeydown = event => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onCabin(id);
        }
      };
    });
  }, [svg, cabins, chosen, deck, detail, hide, onCabin, recommended]);

  if (!ship.decks.includes(deck)) return <div className="empty">Plan non disponible pour le pont {deck}.</div>;
  if (plan?.deck === deck && plan.error) return <div className="empty" role="alert">Plan inaccessible.</div>;

  return <div className="map">
    {!svg && <p className="map-label" role="status">Chargement du plan…</p>}
    <TransformWrapper key={deck} minScale={0.8} maxScale={8} centerOnInit>
      {({ zoomIn, zoomOut, resetTransform }) => <>
        <div className="map-tools">
          <button aria-label="Zoom avant" onClick={() => zoomIn()}><Plus /></button>
          <button aria-label="Zoom arrière" onClick={() => zoomOut()}><Minus /></button>
          <button aria-label="Réinitialiser le plan" onClick={() => resetTransform()}><Maximize /></button>
        </div>
        <TransformComponent wrapperStyle={{ width: '100%', height: '100%' }}
          contentStyle={{ width: '100%', height: '100%' }}>
          <div className="ship-plan" ref={ref} />
        </TransformComponent>
      </>}
    </TransformWrapper>
  </div>;
}

