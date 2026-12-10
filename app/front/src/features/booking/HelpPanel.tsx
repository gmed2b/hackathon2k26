import { useEffect, useRef, type ReactNode } from 'react';

interface Props {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
}

/**
 * Panneau « Besoin d'aide ? » : le conseiller monte depuis le bas de l'écran, à droite du plan sur
 * grand écran (le plan se resserre et reste visible, il suit toujours les conseils), en panneau du bas
 * sur téléphone. Il n'est pas modal : on peut continuer à cliquer sur le plan.
 * Ouverture : le focus va sur son titre. Échap ou « Fermer » : il redescend et le focus revient au
 * bouton qui l'a ouvert. Fermé, il reste monté (la conversation est gardée) mais inerte et masqué.
 */
export function HelpPanel({ open, onClose, children }: Props) {
  const ref = useRef<HTMLElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const wasOpen = useRef(open);

  useEffect(() => {
    if (open && !wasOpen.current) {
      opener.current = document.activeElement as HTMLElement | null;
      const frame = requestAnimationFrame(() => ref.current?.querySelector<HTMLElement>('h2[tabindex="-1"]')?.focus({ preventScroll: true }));
      wasOpen.current = true;
      return () => cancelAnimationFrame(frame);
    }
    if (!open && wasOpen.current) {
      wasOpen.current = false;
      // Focus rendu au déclencheur s'il est encore là, sinon au bouton de la barre du haut.
      const back = opener.current?.isConnected ? opener.current : document.querySelector<HTMLElement>('.fp-nav__help');
      if (ref.current?.contains(document.activeElement) || document.activeElement === document.body) back?.focus({ preventScroll: true });
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      // Une fiche de cabine ouverte par-dessus (téléphone) se ferme d'abord.
      if (e.key === 'Escape' && !document.querySelector('.fp-sheet')) onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  return <aside id="fp-help" className="fp-help" data-open={open} aria-label="Besoin d’aide" inert={!open} ref={ref}>
    {children}
  </aside>;
}
