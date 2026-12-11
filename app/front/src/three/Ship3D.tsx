import { Component, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { Html, OrbitControls } from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { Color, DoubleSide, EdgesGeometry, MeshStandardMaterial, Vector3 } from 'three';
import { Minus, Plus, RotateCcw, RotateCw } from 'lucide-react';
import type { ShipConfig } from '../types/ship';
import type { CabinVisual, PlanMarker, VisualsByDeck } from '../features/viewer/types';
import type { CameraView, DeckLayout } from '../stores/viewerStore';
import { CABIN_HEIGHT, SCALE, deckElevation, hullHeight, loadShipModel, type ShipModel } from './plan3d';

export interface Ship3DProps {
  ship: ShipConfig;
  deck: number;
  visuals: VisualsByDeck;
  focused: string | null;
  markers?: PlanMarker[];
  /** Ponts à mettre en évidence (ex. ponts d'un service de l'annuaire). */
  highlightDecks?: number[];
  /** Toutes les cabines cliquables (exploration, choix d'une position). */
  interactiveAll?: boolean;
  camera: CameraView;
  layout: DeckLayout;
  ghostUpper: boolean;
  cameraRevision: number;
  onCabin?: (numero: string) => void;
  onDeck: (deck: number) => void;
  onFailure: (reason: string) => void;
}

const STATE_COLOR: Record<CabinVisual, string> = {
  available: '#2e7d32',
  selected: '#ffed00',
  recommended: '#1f5fbf',
  unavailable: '#c9ccd8',
  neutral: '#dfe3ee',
};

/** Matériaux partagés par état (et non un matériau par cabine). */
const materials = new Map<string, MeshStandardMaterial>();
function material(color: string, opacity = 1, emissive = '#000000') {
  const key = `${color}|${opacity}|${emissive}`;
  let m = materials.get(key);
  if (!m) {
    m = new MeshStandardMaterial({
      color: new Color(color), roughness: 0.82, metalness: 0, side: DoubleSide,
      transparent: opacity < 1, opacity, depthWrite: opacity === 1,
      emissive: new Color(emissive), emissiveIntensity: emissive === '#000000' ? 0 : 0.45,
    });
    materials.set(key, m);
  }
  return m;
}

class SceneBoundary extends Component<{ children: ReactNode; onError: (reason: string) => void }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error: unknown) { this.props.onError(error instanceof Error ? error.message : 'Erreur WebGL'); }
  render() { return this.state.failed ? null : this.props.children; }
}

const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const noRaycast = () => null;

interface RigProps extends Pick<Ship3DProps, 'ship' | 'deck' | 'focused' | 'camera' | 'layout' | 'cameraRevision'> {
  model: ShipModel;
  command: { kind: 'zoom' | 'orbit'; value: number; n: number };
}

function CameraRig({ ship, deck, focused, camera: view, layout, cameraRevision, model, command }: RigProps) {
  const controls = useRef<OrbitControlsImpl>(null);
  const target = useRef(new Vector3());
  const destination = useRef(new Vector3());
  const moving = useRef(false);
  const camera = useThree(s => s.camera);
  const invalidate = useThree(s => s.invalidate);
  const { width, height } = useThree(s => s.size);
  const aspect = width / Math.max(1, height);
  const gl = useThree(s => s.gl);

  useEffect(() => {
    const exploded = layout === 'explode';
    const y = deckElevation(ship, deck, exploded) + CABIN_HEIGHT;
    const top = Math.max(...ship.decks.map(d => deckElevation(ship, d.number, exploded)));
    const cabin = focused ? model.decks.get(deck)?.cabins.get(focused) : undefined;
    // Centre vertical : milieu entre le bas de la coque illustrative et le pont le plus haut.
    const bottom = deckElevation(ship, Math.min(...ship.decks.map(d => d.number)), exploded) - Math.max(0.05, hullHeight(ship));
    // Repère 3D centré sur le plan de pont (cf. plan3d.ts) ; le fond de plan déborde à la proue.
    const [bx, by, bw, bh] = ship.backgroundViewBox;
    const [dx, dy, dw, dh] = ship.deckViewBox;
    const xs = [(bx - (dx + dw / 2)) * SCALE, (bx + bw - (dx + dw / 2)) * SCALE];
    const zs = [(by - (dy + dh / 2)) * SCALE, (by + bh - (dy + dh / 2)) * SCALE];
    const center = cabin ? cabin.center.clone().setY(y)
      : new Vector3((xs[0] + xs[1]) / 2, layout === 'isolate' ? y : (bottom + top + CABIN_HEIGHT) / 2, (zs[0] + zs[1]) / 2);
    const landscape = aspect >= 1;
    let dir: Vector3;
    if (view === 'top') dir = landscape ? new Vector3(0.0015, 1, 0) : new Vector3(0, 1, 0.0015);
    else if (view === 'side') dir = new Vector3(1, 0.14, 0);
    else dir = landscape ? new Vector3(0.72, 0.55, 0.42) : new Vector3(0.5, 0.62, 0.6);
    dir.normalize();
    const tanHalf = Math.tan((38 / 2) * Math.PI / 180);
    // Cadrage exact : la boîte englobante (cadre du plan, de la coque au pont le plus haut)
    // est projetée en perspective ; chaque coin doit rester dans le champ horizontal et vertical.
    const ys = layout === 'isolate' ? [y - 0.15, y + 0.15] : [bottom, top + CABIN_HEIGHT];
    const forward = dir.clone().negate();
    const right = new Vector3().crossVectors(forward, new Vector3(0, 1, 0));
    if (right.lengthSq() < 1e-9) right.set(1, 0, 0);
    right.normalize();
    const up = new Vector3().crossVectors(right, forward).normalize();
    let fit = 0;
    for (const x of xs) for (const yy of ys) for (const z of zs) {
      const p = new Vector3(x, yy, z).sub(center);
      fit = Math.max(fit, p.dot(dir) + Math.max(Math.abs(p.dot(right)) / (tanHalf * aspect), Math.abs(p.dot(up)) / tanHalf));
    }
    const distance = cabin ? 3.2 : fit * 1.06;
    target.current.copy(center);
    destination.current.copy(center).addScaledVector(dir, distance);
    moving.current = true;
    invalidate();
  }, [ship, deck, focused, view, layout, cameraRevision, model, aspect, invalidate]);

  // Attributs lus par les tests de bout en bout : distance à la cible, azimut, mouvement en cours.
  const report = useCallback(() => {
    const orbit = controls.current;
    if (!orbit) return;
    const offset = camera.position.clone().sub(orbit.target);
    gl.domElement.dataset.cameraDistance = offset.length().toFixed(2);
    gl.domElement.dataset.cameraAzimuth = Math.atan2(offset.x, offset.z).toFixed(3);
    gl.domElement.dataset.cameraMoving = String(moving.current);
  }, [camera, gl]);

  useEffect(() => {
    const orbit = controls.current;
    if (!orbit || command.n === 0) return;
    moving.current = false;
    const offset = camera.position.clone().sub(orbit.target);
    if (command.kind === 'zoom') {
      const d = Math.min(orbit.maxDistance, Math.max(orbit.minDistance, offset.length() * command.value));
      offset.setLength(d);
    } else {
      offset.applyAxisAngle(new Vector3(0, 1, 0), command.value);
    }
    camera.position.copy(orbit.target).add(offset);
    orbit.update();
    report();
    invalidate();
  }, [command, camera, invalidate, report]);

  useFrame((_, dt) => {
    const orbit = controls.current;
    if (!moving.current || !orbit) return;
    const step = reducedMotion() ? 1 : 1 - Math.exp(-7 * dt);
    orbit.target.lerp(target.current, step);
    camera.position.lerp(destination.current, step);
    orbit.update();
    moving.current = camera.position.distanceTo(destination.current) > 0.004;
    if (moving.current) invalidate();
    report();
  });

  return <OrbitControls ref={controls} makeDefault enableDamping={false} minDistance={1.2} maxDistance={70}
    maxPolarAngle={Math.PI * 0.62} onStart={() => { moving.current = false; }} />;
}

function Scene(props: Ship3DProps & { model: ShipModel }) {
  const { ship, model, deck, layout, ghostUpper, visuals, focused, markers = [], highlightDecks = [] } = props;
  const exploded = layout === 'explode';
  const outlineEdges = useMemo(() => new EdgesGeometry(model.outline, 20), [model.outline]);
  const lowest = Math.min(...ship.decks.map(d => d.number));
  const firstPlanDeck = Math.min(...ship.decks.filter(d => d.status === 'plan').map(d => d.number));
  // Coque illustrative sous le pont le plus bas (navire seulement ; la fac de la démonstration n'en a pas).
  const hullTop = deckElevation(ship, lowest, exploded) - 0.02;
  const hullBottom = hullTop - hullHeight(ship);
  // Étiquettes des ponts : à tribord, vers l'arrière (repère 3D centré sur le plan).
  const [, , dw, dh] = ship.deckViewBox;
  const labelAt: [number, number, number] = [(dw / 2 + 30) * SCALE, 0.05, dh * 0.36 * SCALE];

  const click = (handler: () => void) => (event: ThreeEvent<MouseEvent>) => {
    if (event.delta > 6) return;
    event.stopPropagation();
    handler();
  };

  return <>
    <hemisphereLight args={['#ffffff', '#c7cbe0', 1.6]} />
    <directionalLight position={[8, 14, -6]} intensity={1.6} />

    {layout !== 'isolate' && hullTop > hullBottom && <mesh geometry={model.hull} position={[0, hullTop, 0]} scale={[1, hullTop - hullBottom, 1]}
      material={material('#f2cd2e', deck < firstPlanDeck ? 0.28 : 1)} raycast={noRaycast} />}

    {ship.decks.map(info => {
      if (layout === 'isolate' && info.number !== deck) return null;
      const y = deckElevation(ship, info.number, exploded);
      const active = info.number === deck;
      const ghost = ghostUpper && layout === 'stack' && info.number > deck;
      const highlighted = highlightDecks.includes(info.number);
      const deckModel = model.decks.get(info.number);
      const states = visuals.get(info.number);

      // Étiquette toujours montée (masquée par l’attribut hidden) : évite de recréer des racines React.
      // Position relative au groupe du pont (déjà placé à la hauteur y).
      const label = <Html position={labelAt} zIndexRange={[30, 0]} wrapperClass="fp-3d-label-wrap">
        {/* Ponts empilés : trop proches pour lire toutes les étiquettes ; seul le pont actif est nommé. */}
        <button type="button" tabIndex={-1} hidden={!active && (ghost || layout === 'stack')}
          className={`fp-3d-label${active ? ' fp-3d-label--active' : ''}${info.status !== 'plan' ? ' fp-3d-label--missing' : ''}${highlighted ? ' fp-3d-label--highlight' : ''}`}
          onClick={() => props.onDeck(info.number)}>
          {info.name}{info.status !== 'plan' ? ' · plan non fourni' : ''}
        </button>
      </Html>;

      if (!deckModel) {
        // Pont sans plan : contour du navire uniquement, aucun aménagement inventé.
        const opacity = active ? 0.55 : highlighted ? 0.45 : ghost ? 0.05 : 0.16;
        return <group key={info.number} position={[0, y, 0]}>
          <mesh geometry={model.outline} material={material(highlighted ? '#dce0ec' : '#ffffff', opacity)}
            onClick={click(() => props.onDeck(info.number))} raycast={ghost ? noRaycast : undefined} />
          <lineSegments geometry={outlineEdges} raycast={noRaycast}>
            <lineBasicMaterial color={active ? '#00206e' : '#8a90b8'} transparent opacity={ghost ? 0.15 : 0.7} />
          </lineSegments>
          {label}
        </group>;
      }

      const floorOpacity = ghost ? 0.08 : 1;
      return <group key={info.number} position={[0, y, 0]}>
        {deckModel.floor.map((piece, index) =>
          <mesh key={piece.color} geometry={piece.geometry} position={[0, index * 0.0015, 0]} raycast={noRaycast}
            material={material(highlighted && !active ? '#dce0ec' : piece.color, floorOpacity)} />)}
        {[...deckModel.cabins.values()].map(cabin => {
          const state = states?.states.get(cabin.numero) ?? 'neutral';
          const dimmed = !!states?.dimmed.has(cabin.numero) && cabin.numero !== focused;
          const isFocused = active && cabin.numero === focused;
          const opacity = ghost ? 0.1 : dimmed ? 0.25 : !active && layout !== 'isolate' ? 0.9 : 1;
          return <mesh key={cabin.numero} geometry={cabin.geometry} position={[0, CABIN_HEIGHT + 0.006, 0]}
            material={material(STATE_COLOR[state], opacity, isFocused ? '#1f5fbf' : '#000000')}
            raycast={ghost ? noRaycast : undefined}
            onClick={click(() => {
              if (active && props.onCabin && (props.interactiveAll || (state !== 'unavailable' && state !== 'neutral'))) props.onCabin(cabin.numero);
              else if (!active) props.onDeck(info.number);
            })} />;
        })}
        {markers.filter(m => m.deck === info.number).map(m => {
          const c = deckModel.cabins.get(m.cabin);
          if (!c) return null;
          return <group key={`${m.role}-${m.cabin}`} position={[c.center.x, CABIN_HEIGHT + 0.02, c.center.z]}>
            <mesh position={[0, 0.32, 0]} rotation={[Math.PI, 0, 0]} raycast={noRaycast}
              material={material(m.role === 'depart' ? '#00206e' : '#b3261e')}>
              <coneGeometry args={[0.13, 0.5, 20]} />
            </mesh>
            <Html position={[0, 0.72, 0]} center zIndexRange={[40, 0]}>
              <span className="fp-3d-pin">{m.role === 'depart' ? 'A · vous' : 'B · destination'}</span>
            </Html>
          </group>;
        })}
        {label}
      </group>;
    })}
  </>;
}

export default function Ship3D(props: Ship3DProps) {
  const [model, setModel] = useState<ShipModel>();
  const [command, setCommand] = useState<RigProps['command']>({ kind: 'zoom', value: 1, n: 0 });
  const { onFailure } = props;

  useEffect(() => {
    let active = true;
    loadShipModel(props.ship).then(m => { if (active) setModel(m); })
      .catch((error: unknown) => { if (active) onFailure(error instanceof Error ? error.message : 'Modèle 3D indisponible'); });
    return () => { active = false; };
  }, [props.ship, onFailure]);

  if (!model) return <p className="fp-stage__caption" role="status">Construction de la vue 3D à partir du modèle du navire…</p>;
  const send = (kind: 'zoom' | 'orbit', value: number) => setCommand(c => ({ kind, value, n: c.n + 1 }));

  return <div className="fp-3d">
    <SceneBoundary onError={onFailure}>
      <Canvas frameloop="demand" dpr={[1, 1.75]} aria-hidden="true"
        camera={{ position: [18, 12, 8], fov: 38, near: 0.05, far: 200 }}
        gl={{ antialias: true, alpha: true, powerPreference: 'low-power', failIfMajorPerformanceCaveat: false }}
        onCreated={({ gl }) => {
          // Fond transparent : la scène prend le fond de la zone d'affichage (mer sur la page autonome).
          gl.setClearColor('#f1f3f8', 0);
          gl.domElement.addEventListener('webglcontextlost', event => {
            event.preventDefault();
            onFailure('Contexte WebGL perdu');
          });
        }}>
        <Scene {...props} model={model} />
        <CameraRig {...props} model={model} command={command} />
      </Canvas>
    </SceneBoundary>
    <div className="fp-stage__tools fp-stage__tools--bottom" aria-label="Commandes de la vue 3D">
      <button type="button" className="fp-btn fp-btn--icon" aria-label="Pivoter vers la gauche" onClick={() => send('orbit', -Math.PI / 8)}><RotateCcw className="fp-icon" aria-hidden /></button>
      <button type="button" className="fp-btn fp-btn--icon" aria-label="Pivoter vers la droite" onClick={() => send('orbit', Math.PI / 8)}><RotateCw className="fp-icon" aria-hidden /></button>
      <button type="button" className="fp-btn fp-btn--icon" aria-label="Zoom avant" onClick={() => send('zoom', 0.78)}><Plus className="fp-icon" aria-hidden /></button>
      <button type="button" className="fp-btn fp-btn--icon" aria-label="Zoom arrière" onClick={() => send('zoom', 1.28)}><Minus className="fp-icon" aria-hidden /></button>
    </div>
  </div>;
}
