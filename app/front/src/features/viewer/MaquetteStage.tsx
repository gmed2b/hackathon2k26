import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Box, Layers, Ship, Square } from 'lucide-react';
import type { ShipConfig } from '../../types/ship';
import type { OnboardService } from '../../types/services';
import type { Accueil3D, SourcePlan, VueMaquette } from '../../three/maquette/accueil3d';
import { DeckPlan2D, type DeckPlanHandle } from './DeckPlan2D';
import { planFrame } from './planGeometry';
import type { PlanMarker, VisualsByDeck } from './types';

const ShipModel3D = lazy(() => import('../../three/ShipModel3D'));

/**
 * Scène du choix de cabine pour un navire qui a une maquette 3D : le plan 2D et la maquette sont deux calques
 * superposés, et l'on passe de l'un à l'autre par la tranche du pont, qui sort du navire comme un tiroir, pivote
 * et monte jusqu'à se poser exactement comme le plan 2D (même place, même échelle), puis s'y fond. Le chemin
 * inverse la rentre dans le navire. Interrompable à tout instant, instantané si l'appareil demande des mouvements
 * réduits. La géométrie est dans `three/maquette/tiroir.ts`, l'animation dans `accueil3d.ts`.
 *
 *   plan ──(Vue 3D)──▶ vers-navire ──▶ navire ──(Plan 2D, un pont choisi)──▶ vers-plan ──▶ plan
 */
type Visuel = 'plan' | 'navire' | 'vers-plan' | 'vers-navire';

/** Fondu entre la vue 3D (qui montre alors l'image du plan) et le plan 2D, en ms (voir module.css). */
const FONDU = 180;

const VUES: { id: VueMaquette; label: string; icon: typeof Box }[] = [
  { id: 'trois-quarts', label: 'Trois quarts', icon: Box },
  { id: 'profil', label: 'Profil', icon: Ship },
  { id: 'dessus', label: 'Dessus', icon: Square },
];

interface Props {
  ship: ShipConfig;
  services: OnboardService[];
  deck: number;
  visuals: VisualsByDeck;
  focused: string | null;
  markers: PlanMarker[];
  interactiveAll?: boolean;
  onCabin?: (numero: string) => void;
  describe?: (numero: string) => { title: string; lines: string[] } | null;
  wheelZoom?: boolean;
  initialView?: 'reading' | 'overview';
  /** Une fiche est posée sur la scène, en haut à gauche : la maquette se cadre à côté. */
  overlay: boolean;
  offeredDecks: number[];
  /** Vue demandée (bouton « Plan 2D / Vue 3D »). */
  want3d: boolean;
  /** WebGL disponible et maquette chargeable. */
  available: boolean;
  /** Un pont proposé touché sur la maquette : son plan s'ouvre. */
  onDeck: (deck: number) => void;
  onFailure: (reason: string) => void;
  /** Ce que la scène montre (le plan, la maquette, ou un passage de l'un à l'autre). */
  onVisual?: (visual: Visuel) => void;
}

const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const wait = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));

export function MaquetteStage({ ship, services, deck, visuals, focused, markers, interactiveAll, onCabin, describe, wheelZoom, initialView, overlay, offeredDecks, want3d, available, onDeck, onFailure, onVisual }: Props) {
  const plan = useRef<DeckPlanHandle>(null);
  const layer3d = useRef<HTMLDivElement>(null);
  const [model, setModel] = useState<Accueil3D | null>(null);
  const [mounted, setMounted] = useState(false);
  const [visual, setVisual] = useState<Visuel>('plan');
  const [layers, setLayers] = useState({ plan: true, model: false });
  const [view, setView] = useState<VueMaquette>('trois-quarts');
  const [exploded, setExploded] = useState(false);

  // Valeurs lues par les passages en cours (asynchrones) : toujours les dernières.
  const state = useRef({ visual, layers, deck, model });
  state.current.deck = deck;
  state.current.model = model;
  const generation = useRef(0);
  const report = useRef(onVisual);
  report.current = onVisual;

  const show = useCallback((next: Visuel) => {
    state.current.visual = next;
    setVisual(next);
    report.current?.(next);
  }, []);
  const stack = useCallback((next: { plan: boolean; model: boolean }) => {
    state.current.layers = next;
    setLayers(next);
  }, []);

  // Repère du modèle compilé, retrouvé à partir des cabines (voir planFrame).
  const frame = useMemo(() => planFrame(Object.values(ship.plan.decks).flatMap(d => d.cabins), ship.unitsPerMeter), [ship]);

  /** Le plan 2D tel qu'il est affiché, vu depuis la maquette (pixels du calque 3D). */
  const source = useCallback((n: number): SourcePlan | null => {
    if (!frame) return null;
    return {
      repere: frame,
      projection() {
        const el = layer3d.current;
        const handle = plan.current;
        if (!el || !handle) return null;
        // Le passage tient lieu d'animation d'entrée du plan : elle est terminée d'un coup, sinon le plan bouge encore.
        handle.finirEntree();
        const p = handle.projection();
        if (!p || p.deck !== n) return null;
        const r = el.getBoundingClientRect();
        const m = p.matrice;
        return { a: m.a, b: m.b, c: m.c, d: m.d, e: m.e - r.left, f: m.f - r.top };
      },
      image() {
        const el = layer3d.current;
        return el && plan.current ? plan.current.image(el.getBoundingClientRect()) : Promise.resolve(null);
      },
    };
  }, [frame]);

  /** 2D → 3D : la maquette se pose sur le plan (même image), apparaît par-dessus, puis la tranche rentre. */
  const toModel = useCallback(async () => {
    const m = state.current.model;
    // Déjà sur la maquette (un pont choisi ailleurs, par exemple) : rien ne bouge.
    if (!m || state.current.visual === 'navire') return;
    const g = ++generation.current;
    const n = state.current.deck;
    const src = source(n);
    show('vers-navire');
    m.suspendre(false);
    // Mouvements réduits : pas de tranche à poser sur le plan, la maquette remplace le plan d'un coup.
    if (state.current.layers.plan && src && !reducedMotion()) {
      const placed = await m.poserSurPlan(n, src);
      if (g !== generation.current) return;
      if (placed) {
        stack({ plan: true, model: true });
        await wait(reducedMotion() ? 0 : FONDU + 20);
        if (g !== generation.current) return;
      }
    }
    stack({ plan: false, model: true });
    if (src) await m.versNavire(n, src);
    if (g !== generation.current) return;
    show('navire');
  }, [show, stack, source]);

  /** 3D → 2D : la tranche du pont sort, se pose comme le plan, puis le plan 2D prend le relais. */
  const toPlan = useCallback(async () => {
    const m = state.current.model;
    const g = ++generation.current;
    const n = state.current.deck;
    const src = source(n);
    if (!m || !src || state.current.visual === 'plan') {
      stack({ plan: true, model: false });
      show('plan');
      m?.suspendre(true);
      return;
    }
    show('vers-plan');
    if (state.current.layers.model) {
      stack({ plan: false, model: true });
      await m.versPlan(n, src);
      if (g !== generation.current) return;
    }
    // Même image des deux côtés : le plan 2D apparaît dessous, la maquette s'efface par-dessus.
    stack({ plan: true, model: false });
    await wait(reducedMotion() ? 0 : FONDU + 20);
    if (g !== generation.current) return;
    m.suspendre(true);
    show('plan');
  }, [show, stack, source]);

  useEffect(() => {
    if (!available) {
      generation.current++;
      stack({ plan: true, model: false });
      show('plan');
      setMounted(false);
      return;
    }
    if (want3d) {
      setMounted(true);
      if (model) void toModel();
    } else if (model) void toPlan();
  }, [want3d, available, model, deck, toModel, toPlan, show, stack]);

  // Démontée en plein passage : les suites asynchrones s'arrêtent.
  useEffect(() => () => { generation.current++; }, []);

  const ready = useCallback((m: Accueil3D | null) => {
    if (m) m.vue('trois-quarts');
    setModel(m);
  }, []);

  const chooseView = (id: VueMaquette) => {
    setView(id);
    model?.vue(id);
  };

  const interactive3d = visual === 'navire';
  const loading = want3d && available && !model;

  return <>
    <div className="fp-maquette__plan" data-visible={layers.plan} inert={!layers.plan} aria-hidden={!layers.plan || undefined}>
      <DeckPlan2D ship={ship} deck={deck} visuals={visuals.get(deck)} focused={focused} markers={markers} handle={plan}
        interactiveAll={interactiveAll} onCabin={onCabin} describe={describe} wheelZoom={wheelZoom} initialView={initialView} />
    </div>
    {mounted && <div ref={layer3d} className="fp-maquette__navire" data-visible={layers.model} data-active={interactive3d}
      inert={!interactive3d} aria-hidden={!layers.model || undefined}>
      <Suspense fallback={null}>
        <ShipModel3D ship={ship} services={services} visuals={visuals} focused={focused} exploded={exploded}
          offeredDecks={offeredDecks} insetLeft={overlay ? 372 : 0}
          onCabin={onCabin} onDeck={onDeck} onFailure={onFailure} onReady={ready} />
      </Suspense>
      {interactive3d && <div className="fp-maquette__vues" role="toolbar" aria-label="Réglages de la vue 3D">
        <div className="fp-maquette__groupe" role="group" aria-label="Point de vue">
          {VUES.map(({ id, label, icon: Icon }) => <button key={id} type="button" aria-pressed={view === id} title={label}
            onClick={() => chooseView(id)}><Icon className="fp-icon" aria-hidden /><span>{label}</span></button>)}
        </div>
        <button type="button" aria-pressed={exploded} title="Ponts écartés" onClick={() => setExploded(e => !e)}>
          <Layers className="fp-icon" aria-hidden /><span>Ponts écartés</span>
        </button>
      </div>}
    </div>}
    {loading && <p className="fp-maquette__charge" role="status"><span aria-hidden className="fp-maquette__roue" />Chargement de la maquette 3D…</p>}
  </>;
}

export type { Visuel as MaquetteVisual };
