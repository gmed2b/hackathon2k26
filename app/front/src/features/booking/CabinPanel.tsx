import { MousePointerClick } from 'lucide-react';
import type { ReactNode } from 'react';
import { useBooking } from '../../stores/bookingStore';

/**
 * Colonne de droite : la fiche de la cabine sur laquelle on vient de cliquer (photos, emplacement,
 * équipements, bouton pour la choisir), toujours visible à côté du plan ou des conseils : pas besoin
 * de descendre dans la page. Sans cabine cliquée, elle rappelle la sélection et explique quoi faire.
 */
export function CabinPanel({ children, hasFocus }: { children: ReactNode; hasFocus: boolean }) {
  const { data, selected, toggle, focus, submit } = useBooking();
  if (!data) return null;
  const required = data.nbCabinesAChoisir;
  return <aside className="fp-cpanel" aria-label="Détail de la cabine">
    <div className="fp-cpanel__sel">
      <span>{required > 1 ? 'Vos cabines' : 'Votre cabine'} · {selected.length}/{required}</span>
      <ul aria-label="Cabines sélectionnées">
        {Array.from({ length: required }, (_, i) => {
          const n = selected[i];
          return n
            ? <li key={n} data-filled="true"><button type="button" onClick={() => focus(n)} aria-label={`Afficher la cabine ${n}`}>{n}</button>
              <button type="button" className="fp-cpanel__x" onClick={() => toggle(n)} disabled={submit.status === 'sending'} aria-label={`Retirer la cabine ${n}`}>×</button></li>
            : <li key={`vide-${i}`} data-filled="false">à choisir</li>;
        })}
      </ul>
    </div>
    {hasFocus ? children : <div className="fp-cpanel__empty">
      <MousePointerClick aria-hidden />
      <p><strong>Cliquez sur une cabine</strong></p>
      <p>Sur le plan ou dans un conseil : ses photos, son emplacement et ses équipements s’affichent ici.</p>
    </div>}
  </aside>;
}
