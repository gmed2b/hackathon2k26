import { useEffect, useMemo, useRef } from 'react';
import glbUrl from '../../../data/navire/mega-serena-accueil.glb?url';
import { Accueil3D } from './maquette/accueil3d';
import { appliquerLivreeReelle, FLOTTAISON_M } from './livreeReelle';
import { cabinFromPinId, cabinPinId, cabinPins, cabinsToPin, placePins } from '../features/viewer/shipModelPins';
import type { VisualsByDeck } from '../features/viewer/types';
import type { ShipConfig } from '../types/ship';
import type { OnboardService } from '../types/services';

/**
 * Vue 3D du choix de cabine : la maquette du Mega Serena de Mehdi (`maquette/accueil3d.ts`, reprise de l'ancien front-3d),
 * navire assemblé sur la mer, lieux du navire épinglés, et les cabines utiles au choix (affichée, choisies, conseillées).
 * Épingles tirées du modèle du navire (`shipModelPins.ts`) : même repère que la maquette (plan général).
 * Seuls les navires qui ont une maquette (`maquettes.ts`) passent par ici ; les autres restent en 2D.
 * Ce fichier relie la maquette au choix de cabine et lui donne, une fois chargée, la livrée réelle du navire
 * (`livreeReelle.ts`). Le passage avec le plan 2D (la tranche du pont qui sort comme un tiroir) est piloté par
 * `features/viewer/MaquetteStage.tsx`, qui reçoit la maquette par `onReady`.
 */
interface Props {
  ship: ShipConfig;
  services: OnboardService[];
  visuals: VisualsByDeck;
  focused: string | null;
  /** Ponts proposés au choix (ceux qui ont un plan et des cabines proposées) : les toucher ouvre leur plan. */
  offeredDecks: number[];
  exploded: boolean;
  /** Largeur couverte à gauche par la fiche de la cabine, pour cadrer le navire à côté. */
  insetLeft?: number;
  onCabin?: (numero: string) => void;
  onDeck: (deck: number) => void;
  onFailure: (reason: string) => void;
  /** La maquette chargée (livrée comprise), puis null à sa libération. */
  onReady?: (model: Accueil3D | null) => void;
}

/** En dessous, la fiche passe en panneau du bas : rien ne couvre la vue. */
const WIDE = 760;

export default function ShipModel3D({ ship, services, visuals, focused, offeredDecks, exploded, insetLeft = 0, onCabin, onDeck, onFailure, onReady }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<Accueil3D | null>(null);
  /** Pont sans plan sur lequel la maquette est placée (null : vue d'ensemble). */
  const focusedDeck = useRef<number | null>(null);
  const latest = useRef({ offeredDecks, onCabin, onDeck, onFailure, onReady, exploded });
  latest.current = { offeredDecks, onCabin, onDeck, onFailure, onReady, exploded };

  const places = useMemo(() => placePins(services), [services]);
  const targets = useMemo(() => cabinsToPin(visuals, focused), [visuals, focused]);
  const { pins, missing } = useMemo(() => cabinPins(ship, targets), [ship, targets]);
  // Épingle mise en avant (jaune, nom toujours affiché) : la cabine affichée, sinon la première cabine choisie.
  const pinned = new Set(pins.map(p => p.id));
  const highlight = targets.find(t => t.focused && pinned.has(cabinPinId(t.numero)))
    ?? targets.find(t => t.role === 'selected' && pinned.has(cabinPinId(t.numero)));
  const highlighted = highlight ? cabinPinId(highlight.numero) : null;

  // Création et libération de la maquette (une seule par affichage de la vue 3D).
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let alive = true;
    // Navire assemblé sur la mer, sans intro ni rotation automatique : il est là, immobile, prêt à être touché.
    const model = new Accueil3D(el, glbUrl, { mention: false, eclate: latest.current.exploded, intro: false, rotationAuto: false, flottaison: FLOTTAISON_M });
    view.current = model;
    // La maquette sait afficher « Vous êtes à peu près ici » ; le choix de cabine ne s'en sert pas :
    // l'étiquette, cachée, ne doit pas non plus être lue par les lecteurs d'écran.
    el.querySelector('.a3d-vous')?.setAttribute('aria-hidden', 'true');
    let removeLivery: (() => void) | null = null;
    model.pret.then(() => {
      if (!alive) return;
      // La maquette a sa propre mer (environnement.ts) : la livrée ne garde que la coque, les marquages et la lampe.
      removeLivery = appliquerLivreeReelle(model, { mer: false });
      model.invalider();
      latest.current.onReady?.(model);
    }, (e: unknown) => {
      if (alive) latest.current.onFailure(e instanceof Error ? e.message : 'maquette 3D indisponible');
    });
    const lost = model.surPerte(reason => { if (alive) latest.current.onFailure(reason); });
    const unsubscribe = model.surSelection(s => {
      if (s.type === 'pont') {
        // Un pont proposé : son plan s'ouvre (la tranche sort du navire). Un autre : la maquette s'y place,
        // et le toucher de nouveau revient à la vue d'ensemble.
        if (latest.current.offeredDecks.includes(s.pont)) {
          focusedDeck.current = null;
          latest.current.onDeck(s.pont);
          return;
        }
        const next = focusedDeck.current === s.pont ? null : s.pont;
        focusedDeck.current = next;
        model.focaliserPont(next);
        return;
      }
      const numero = cabinFromPinId(s.id);
      if (numero) latest.current.onCabin?.(numero);
    });
    return () => {
      alive = false;
      latest.current.onReady?.(null);
      unsubscribe();
      lost();
      removeLivery?.();
      model.liberer();
      view.current = null;
      focusedDeck.current = null;
    };
  }, []);

  useEffect(() => { view.current?.definirLieux([...places, ...pins]); }, [places, pins]);
  useEffect(() => { view.current?.choisirLieu(highlighted); }, [highlighted]);

  const firstLayout = useRef(true);
  useEffect(() => {
    if (firstLayout.current) { firstLayout.current = false; return; }
    view.current?.eclater(exploded);
  }, [exploded]);

  useEffect(() => {
    const width = host.current?.clientWidth ?? 0;
    // En haut, les réglages de la vue (préréglages, ponts écartés) : le navire se cadre en dessous.
    view.current?.definirMarges({ gauche: width >= WIDE ? insetLeft : 0, haut: 52 });
  }, [insetLeft]);

  return <>
    <div ref={host} className="fp-ship-model" role="group"
      aria-label={`Maquette 3D du ${ship.name} : touchez un pont pour ouvrir son plan, ou une cabine épinglée pour l’afficher`} />
    <p className="fp-stage__caption">
      Maquette 3D non officielle, reconstituée d’après le plan général · emplacements des cabines et des lieux <strong>approximatifs</strong>
      {missing.length > 0 && ` · cabine${missing.length > 1 ? 's' : ''} ${missing.join(', ')} absente${missing.length > 1 ? 's' : ''} du modèle du navire`}
    </p>
  </>;
}
