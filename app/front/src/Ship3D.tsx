import { Component, useEffect, useRef, useState, type ReactNode } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { DoubleSide, Vector3 } from 'three';
import { Focus, Layers, Minus, Plus, RotateCcw, Scan } from 'lucide-react';
import { cabinBounds, DECK_GAP, loadModel } from './plan3d';
import { ship } from './ship';
import type { Cabin } from './types';

type Model = Awaited<ReturnType<typeof loadModel>>;
type Props = {
  deck: number;
  detail: string | null;
  available: Cabin[];
  chosen: string[];
  recommended: ReadonlySet<string>;
  hide: boolean;
  onDeck: (deck: number) => void;
  onCabin: (id: string) => void;
  onFallback: () => void;
};
type View = 'iso' | 'top';
type Layout = 'stack' | 'isolate' | 'explode';

class SceneBoundary extends Component<{ children: ReactNode; fallback: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? this.props.fallback : this.props.children; }
}

function elevation(deck: number, layout: Layout) {
  return (deck - ship.decks[0]) * DECK_GAP * (layout === 'explode' ? 3 : 1);
}

function Camera({ deck, detail, layout, view, revision, zoom, model }: Pick<Props, 'deck' | 'detail'> & {
  model: Model; layout: Layout; view: View; revision: number; zoom: { factor: number };
}) {
  const controls = useRef<OrbitControlsImpl>(null);
  const target = useRef(new Vector3());
  const destination = useRef(new Vector3());
  const moving = useRef(false);
  const camera = useThree(state => state.camera);
  const invalidate = useThree(state => state.invalidate);
  const width = useThree(state => state.size.width);

  useEffect(() => {
    const bounds = cabinBounds(model.decks.get(deck) ?? [], detail);
    const close = !bounds.isEmpty();
    const center = bounds.isEmpty() ? new Vector3() : bounds.getCenter(new Vector3());
    center.y = elevation(deck, layout);
    const distance = close ? 5.2 : width < 600 ? 26 : 20;
    target.current.copy(center);
    destination.current.set(distance, view === 'top' ? distance : distance * 0.78, view === 'top' ? 0 : distance * 0.25);
    if (view === 'top') destination.current.x = 0.002;
    destination.current.add(center);
    moving.current = true;
    invalidate();
  }, [deck, detail, layout, view, revision, model, width, invalidate]);

  useEffect(() => {
    const orbit = controls.current;
    if (!orbit || zoom.factor === 1) return;
    moving.current = false;
    const offset = camera.position.clone().sub(orbit.target);
    const distance = Math.min(orbit.maxDistance, Math.max(orbit.minDistance, offset.length() * zoom.factor));
    camera.position.copy(offset.setLength(distance).add(orbit.target));
    orbit.update();
    invalidate();
  }, [zoom, camera, invalidate]);

  useFrame((_, dt) => {
    const orbit = controls.current;
    if (!moving.current || !orbit) return;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const step = reduced ? 1 : 1 - Math.exp(-8 * dt);
    orbit.target.lerp(target.current, step);
    camera.position.lerp(destination.current, step);
    orbit.update();
    moving.current = camera.position.distanceTo(destination.current) > 0.006;
    if (moving.current) invalidate();
  });

  return <OrbitControls ref={controls} makeDefault minDistance={1.4} maxDistance={65}
    onStart={() => { moving.current = false; }} />;
}

function ModelMeshes({ model, layout, ...props }: Props & { model: Model; layout: Layout }) {
  return <>
    <ambientLight intensity={1.4} />
    <directionalLight position={[6, 12, 4]} intensity={2} />
    <group dispose={null}>
      {layout !== 'isolate' && model.hull.map((geometry, index) =>
        <mesh key={index} geometry={geometry} position={[0, -0.07, 0]}>
          <meshStandardMaterial color="#d2a900" roughness={0.75} side={DoubleSide} />
        </mesh>)}
      {[...model.decks].map(([deck, pieces]) => {
        if (layout === 'isolate' && props.deck !== deck) return null;
        const upper = layout === 'stack' && deck > props.deck;
        const active = deck === props.deck;
        return <group key={deck} position={[0, elevation(deck, layout), 0]}>
          {pieces.map(({ geometry, cabin }, index) => {
            const available = !!cabin && props.available.some(c => c.pont === deck && c.numero === cabin);
            const selected = available && props.chosen.includes(cabin!);
            const focused = active && cabin && props.detail === cabin;
            const recommended = available && props.recommended.has(cabin!);
            const color = selected ? '#ffdd00' : focused ? '#8bb6ff' : recommended ? '#3674e8' :
              available ? '#10b981' : cabin ? '#a8bbce' : '#f6f9fc';
            const opacity = upper ? 0.20 : props.hide && cabin && !available && !focused ? 0.16 : 1;
            return <mesh key={index} geometry={geometry} position={[0, cabin ? 0.085 : index * 0.00005, 0]}
              onClick={upper ? undefined : event => {
                if (event.delta > 5) return;
                event.stopPropagation();
                if (cabin && active) props.onCabin(cabin);
                else props.onDeck(deck);
              }}>
              <meshStandardMaterial color={color} opacity={opacity} transparent={opacity < 1}
                depthWrite={opacity === 1} side={DoubleSide} roughness={0.85}
                emissive={focused ? '#225db8' : '#000000'} emissiveIntensity={0.35} />
            </mesh>;
          })}
        </group>;
      })}
    </group>
  </>;
}

export default function Ship3D(props: Props) {
  const [view, setView] = useState<View>('iso');
  const [layout, setLayout] = useState<Layout>('stack');
  const [revision, reset] = useState(0);
  const [zoom, setZoom] = useState({ factor: 1 });
  const [model, setModel] = useState<Model>();
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    loadModel().then(value => { if (active) setModel(value); })
      .catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, []);

  const fallback = <div className="empty" role="status">
    <p>La vue 3D est indisponible sur cet appareil.</p>
    <button onClick={props.onFallback}>Ouvrir le plan 2D</button>
  </div>;
  if (error) return fallback;
  if (!model) return <div className="empty" role="status">Chargement du navire…</div>;

  return <div className="scene-wrap">
    <div className="scene" aria-label="Vue interactive du Mega Serena">
      <SceneBoundary fallback={fallback}>
        <Canvas fallback={fallback} frameloop="demand" dpr={[1, 1.5]}
          camera={{ position: [24, 16, 5], fov: 42, near: 0.1, far: 120 }}>
          <ModelMeshes {...props} model={model} layout={layout} />
          <Camera {...props} model={model} view={view} layout={layout} revision={revision} zoom={zoom} />
        </Canvas>
      </SceneBoundary>
      <span className="scene-caption">Coque illustrative · détails issus des plans</span>
    </div>
    <div className="scene-tools" aria-label="Commandes de la vue 3D">
      <button onClick={() => { setView('iso'); reset(n => n + 1); }} aria-pressed={view === 'iso'}><Scan /> Isométrique</button>
      <button onClick={() => { setView('top'); reset(n => n + 1); }} aria-pressed={view === 'top'}><Focus /> Dessus</button>
      <button onClick={() => setLayout(layout === 'isolate' ? 'stack' : 'isolate')} aria-pressed={layout === 'isolate'}>Isoler le pont</button>
      <button onClick={() => setLayout(layout === 'explode' ? 'stack' : 'explode')} aria-pressed={layout === 'explode'}><Layers /> Vue éclatée</button>
      <button onClick={() => { setView('iso'); setLayout('stack'); reset(n => n + 1); }} aria-label="Réinitialiser la caméra"><RotateCcw /></button>
      <button onClick={() => setZoom({ factor: 0.8 })} aria-label="Zoom avant"><Plus /></button>
      <button onClick={() => setZoom({ factor: 1.25 })} aria-label="Zoom arrière"><Minus /></button>
    </div>
  </div>;
}


