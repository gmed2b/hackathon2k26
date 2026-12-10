import { ArrowLeftRight } from 'lucide-react';
import { useBooking } from '../../stores/bookingStore';

/**
 * Bouton « Choisir cette cabine » des fiches (sur le plan, en panneau sur mobile).
 * Sélection déjà complète : on échange en un geste avec une cabine déjà choisie,
 * au lieu d'un « limite atteinte » qui oblige à aller retirer une cabine ailleurs.
 */
export function ChooseCabinButton({ numero, large = false }: { numero: string; large?: boolean }) {
  const { selected, toggle, setSelection, data, submit } = useBooking();
  const max = data?.nbCabinesAChoisir ?? 0;
  const isSelected = selected.includes(numero);
  const sending = submit.status === 'sending';
  const cls = `fp-btn fp-btn--block${large ? ' fp-btn--lg' : ''}`;

  if (isSelected || selected.length < max) {
    return <button type="button" className={`${cls} ${isSelected ? 'fp-btn--outline' : 'fp-btn--primary'}`}
      onClick={() => toggle(numero)} disabled={sending} aria-pressed={isSelected}>
      {isSelected ? 'Retirer de ma sélection' : 'Choisir cette cabine'}
    </button>;
  }

  const swap = (old: string) => setSelection(selected.map(n => (n === old ? numero : n)));
  if (max === 1) {
    return <button type="button" className={`${cls} fp-btn--primary`} onClick={() => swap(selected[0])} disabled={sending}>
      <ArrowLeftRight className="fp-icon" aria-hidden /> Choisir celle-ci à la place de la {selected[0]}
    </button>;
  }
  return <div className="fp-swap" role="group" aria-labelledby={`fp-swap-${numero}`}>
    <p className="fp-swap__title" id={`fp-swap-${numero}`}>Vos {max} cabines sont choisies. Prendre la {numero} à la place de :</p>
    <div className="fp-swap__options">
      {selected.map(n => <button key={n} type="button" className="fp-btn fp-btn--sm fp-btn--outline" onClick={() => swap(n)} disabled={sending}
        aria-label={`Remplacer la cabine ${n} par la ${numero}`}>
        <ArrowLeftRight className="fp-icon" aria-hidden /> la {n}
      </button>)}
    </div>
  </div>;
}
