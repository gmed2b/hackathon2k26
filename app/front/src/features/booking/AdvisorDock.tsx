import { useEffect, useRef, type KeyboardEvent, type ReactNode } from 'react';
import { ChevronDown, Compass } from 'lucide-react';

interface Props {
  open: boolean;
  onToggle: (open: boolean) => void;
  children: ReactNode;
}

export const DOCK_PANEL_ID = 'fp-advisor-dock';
/** À partir de cette largeur, le conseiller est une colonne à droite du plan ; en deçà, un panneau du bas (parcours.css). */
export const DOCK_COLUMNS_QUERY = '(min-width: 1024px)';

/**
 * Le conseiller cabine en page autonome, ouvert d'emblée.
 * - Ordinateur et tablette en largeur : une colonne à droite du plan, sous le bandeau, aussi haute que le plan
 *   et sa barre de sélection (rien ne se superpose). Repliée, elle laisse une poignée verticale « Conseiller »
 *   au bord droit du plan, qui s'élargit d'autant ; la largeur change en douceur (instantané avec
 *   prefers-reduced-motion).
 * - Téléphone et tablette en hauteur : un bouton rond en bas à droite, et un grand panneau du bas.
 * Trois commandes, toutes avec aria-expanded et aria-controls : « Replier » dans l'en-tête du conseiller,
 * la poignée, et le bouton rond (en bas à droite). Non modale : le plan reste utilisable. Repliée, elle reste
 * montée (la conversation est gardée) mais inerte. Rouverte, le focus va sur le titre du conseiller ; repliée
 * depuis l'intérieur (« Replier », Échap), le focus va à la poignée (colonne) ou au bouton rond (panneau).
 */
export function AdvisorDock({ open, onToggle, children }: Props) {
  const panel = useRef<HTMLElement>(null);
  const tab = useRef<HTMLButtonElement>(null);
  const fab = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(open);

  useEffect(() => {
    if (open === wasOpen.current) return;
    wasOpen.current = open;
    if (open) {
      const frame = requestAnimationFrame(() => panel.current?.querySelector<HTMLElement>('h2[tabindex="-1"]')?.focus({ preventScroll: true }));
      return () => cancelAnimationFrame(frame);
    }
    const active = document.activeElement;
    if (panel.current?.contains(active) || active === document.body) {
      (matchMedia(DOCK_COLUMNS_QUERY).matches ? tab.current : fab.current)?.focus({ preventScroll: true });
    }
  }, [open]);

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'Escape' || !open || e.defaultPrevented) return;
    e.preventDefault();
    onToggle(false);
  };

  return <div className="fp-dock" data-open={open} onKeyDown={onKeyDown}>
    <aside id={DOCK_PANEL_ID} className="fp-dock__panel" aria-label="Conseiller cabine" inert={!open} ref={panel}>
      {children}
    </aside>
    <button ref={tab} type="button" className="fp-dock__tab" aria-expanded={open} aria-controls={DOCK_PANEL_ID}
      aria-label="Ouvrir le conseiller" tabIndex={open ? -1 : 0} onClick={() => onToggle(true)}>
      <Compass className="fp-icon" aria-hidden />
      <span aria-hidden>Conseiller</span>
    </button>
    <button ref={fab} type="button" className="fp-dock__fab" aria-expanded={open} aria-controls={DOCK_PANEL_ID}
      aria-label={open ? 'Replier votre conseiller cabine' : 'Ouvrir votre conseiller cabine'} onClick={() => onToggle(!open)}>
      {open ? <ChevronDown className="fp-icon" aria-hidden /> : <Compass className="fp-icon" aria-hidden />}
    </button>
  </div>;
}
