import { ArrowRight, X } from 'lucide-react';
import { useBooking } from '../../stores/bookingStore';
import type { Cabin } from '../../types/api';

interface Props {
  selectedCabins: Cabin[];
  onFocus: (numero: string) => void;
  onContinue: () => void;
}

/**
 * Barre du mode « plan » collée en bas, dans la zone du pouce : combien de cabines restent à
 * choisir, lesquelles sont prises, et un seul bouton principal pour passer à la vérification.
 * Le conseiller flotte juste au-dessus (AdvisorDock), sans jamais recouvrir « Continuer ».
 */
export function SelectionBar({ selectedCabins, onFocus, onContinue }: Props) {
  const { data, selected, submit, toggle } = useBooking();
  if (!data) return null;
  const required = data.nbCabinesAChoisir;
  const ready = selected.length === required;

  return <div className="fp-selbar" role="region" aria-label="Votre sélection" data-ready={ready}>
    <div className="fp-selbar__row">
      <span className="fp-summary__count" aria-live="polite">{selected.length} / {required}<span className="fp-selbar__unit"> cabine{required > 1 ? 's' : ''}</span></span>
      <ul className="fp-selbar__slots" aria-label="Cabines sélectionnées">
        {Array.from({ length: required }, (_, i) => {
          const c = selectedCabins[i];
          return c
            ? <li key={c.numero} className="fp-slot" data-filled="true">
              <button type="button" className="fp-slot__main" onClick={() => onFocus(c.numero)} aria-label={`Afficher la cabine ${c.numero}`}>{c.numero}</button>
              <button type="button" className="fp-slot__remove" aria-label={`Retirer la cabine ${c.numero}`} onClick={() => toggle(c.numero)}
                disabled={submit.status === 'sending'}><X className="fp-icon" aria-hidden /></button>
            </li>
            : <li key={`slot-${i}`} className="fp-slot" data-filled="false">à choisir</li>;
        })}
      </ul>
      <button type="button" className="fp-btn fp-btn--primary fp-selbar__go" onClick={onContinue} disabled={!ready}>
        Continuer <ArrowRight className="fp-icon" aria-hidden />
      </button>
    </div>
  </div>;
}
