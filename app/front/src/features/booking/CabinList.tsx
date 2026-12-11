import { Accessibility, Check, KeyRound, PawPrint, Plus } from 'lucide-react';
import type { Cabin } from '../../types/api';
import type { PlanCabin } from '../../types/ship';
import { useBooking } from '../../stores/bookingStore';
import { useApp } from '../../app/context';
import { deckPhrase, deckTitle } from '../../data/ships';
import { describePlace } from '../navigation/positioning';
import { typeLabel } from './filters';

interface Props {
  cabins: Cabin[];
  total: number;
  locate: (cabin: Cabin) => PlanCabin | undefined;
  recommended: Set<string>;
  onFocus: (numero: string) => void;
}

/** Liste accessible des cabines proposées : alternative complète au plan et à la 3D. */
export function CabinList({ cabins, total, locate, recommended, onFocus }: Props) {
  const { selected, focused, toggle, data, submit } = useBooking();
  const ship = useApp().ship?.config;
  const full = !!data && selected.length >= data.nbCabinesAChoisir;
  const sorted = [...cabins].sort((a, b) => Number(selected.includes(b.numero)) - Number(selected.includes(a.numero))
    || Number(recommended.has(b.numero)) - Number(recommended.has(a.numero))
    || a.pont - b.pont || a.numero.localeCompare(b.numero, 'fr', { numeric: true }));

  return <section className="fp-stack" aria-labelledby="fp-list-title">
    <div className="fp-row fp-row--between">
      <h2 id="fp-list-title" className="fp-subtitle">Cabines proposées</h2>
      <span className="fp-small fp-muted" aria-live="polite">{cabins.length} sur {total}</span>
    </div>
    {cabins.length === 0 && <p className="fp-muted">Aucune cabine ne correspond aux filtres.</p>}
    <ul className="fp-cabin-list">
      {sorted.map(cabin => {
        const plan = locate(cabin);
        const isSelected = selected.includes(cabin.numero);
        return <li key={cabin.numero} className="fp-cabin-card" data-selected={isSelected} data-focused={focused === cabin.numero}>
          <button type="button" className="fp-cabin-card__main" onClick={() => onFocus(cabin.numero)}
            aria-label={`Cabine ${cabin.numero}, ${deckPhrase(ship, cabin.pont)}, ${typeLabel(cabin.type)}, ${cabin.capacite} places. Afficher le détail`}>
            <strong>{recommended.has(cabin.numero) && <span aria-hidden>★ </span>}Cabine {cabin.numero}</strong>
            <span className="fp-cabin-card__meta">
              <span>{deckTitle(ship, cabin.pont)}</span>·<span>{typeLabel(cabin.type)}</span>·<span>{cabin.capacite} pl.</span>
            </span>
            <span className="fp-cabin-card__meta">{plan ? describePlace(plan) : 'Emplacement absent des plans fournis'}</span>
          </button>
          <button type="button" className="fp-pick" aria-pressed={isSelected}
            disabled={submit.status === 'sending'} data-full={!isSelected && full}
            aria-label={isSelected ? `Retirer la cabine ${cabin.numero} de la sélection` : `Ajouter la cabine ${cabin.numero} à la sélection`}
            onClick={() => toggle(cabin.numero)}>
            {isSelected ? <Check className="fp-icon" aria-hidden /> : <Plus className="fp-icon" aria-hidden />}
          </button>
          {(cabin.accessiblePMR || cabin.animauxAcceptes || cabin.serrureConnectee) && <div className="fp-cabin-card__extra">
            {cabin.accessiblePMR && <span className="fp-badge"><Accessibility className="fp-icon" aria-hidden /> PMR</span>}
            {cabin.animauxAcceptes && <span className="fp-badge"><PawPrint className="fp-icon" aria-hidden /> Animaux</span>}
            {cabin.serrureConnectee && <span className="fp-badge"><KeyRound className="fp-icon" aria-hidden /> Serrure connectée</span>}
          </div>}
        </li>;
      })}
    </ul>
  </section>;
}
