import { ChevronLeft, ChevronRight, MapPin, Star } from 'lucide-react';
import { useAdvisor } from '../../../stores/advisorStore';
import type { Combo, ComboResult } from './combos';

const MARK = { oui: '✓', partiel: '≈', non: '✗', 'non-evaluable': '?' } as const;
const SAY = { oui: 'Oui', partiel: 'En partie', non: 'Non', 'non-evaluable': 'Non évaluable' } as const;

interface Props {
  advice: ComboResult;
  /** Cabine affichée sur le plan. */
  focused: string | null;
  onShow: (numero: string) => void;
  onChoose: (combo: Combo) => void;
}

/**
 * Proposition du conseiller, épinglée sous la conversation : elle change à chaque réponse, en même
 * temps que le plan. Ses raisons sont dites en clair, les autres possibilités restent à un clic.
 */
export function AdvicePin({ advice, focused, onShow, onChoose }: Props) {
  const { phase, preview, setPreview, announced } = useAdvisor();
  const { combos, unmet } = advice;
  if (!combos.length) return <div className="fp-pin"><p className="fp-small">Aucune cabine à proposer pour cette réservation.</p></div>;

  const index = Math.min(preview, combos.length - 1);
  const combo = combos[index];
  const key = combo.cabins.map(c => c.numero).join('+');
  const many = combo.cabins.length > 1;

  return <section className="fp-pin" aria-labelledby="fp-pin-title" data-fresh={index === 0 && key === announced}>
    <p className="fp-pin__rank"><Star className="fp-icon" aria-hidden /> {index === 0 ? (phase === 'done' ? 'Mon conseil' : 'Mon conseil pour l’instant') : `Autre possibilité (${index + 1} sur ${combos.length})`}</p>
    <h3 id="fp-pin-title" className="fp-pin__title">
      {many ? 'Cabines ' : 'Cabine '}
      {combo.cabins.map((c, i) => <span key={c.numero}>{i > 0 && ' et '}
        <button type="button" className="fp-pin__num" aria-pressed={focused === c.numero} onClick={() => onShow(c.numero)}
          aria-label={`Montrer la cabine ${c.numero} sur le plan`}>{c.numero}</button>
      </span>)}
    </h3>
    <p className="fp-pin__where"><MapPin className="fp-icon" aria-hidden /> {combo.where}</p>
    {unmet.length > 0 && <p className="fp-pin__unmet">Impossible : {unmet.join(', ').toLowerCase()}. Voici la plus proche.</p>}

    <details className="fp-pin__why">
      <summary>Pourquoi ce choix</summary>
      <ul className="fp-reasons">
        {combo.criteria.map(c => <li key={c.id} data-verdict={c.verdict}>
          <span aria-hidden>{MARK[c.verdict]}</span>
          <span><span className="fp-sr-only">{SAY[c.verdict]} : </span><strong>{c.label}</strong> — {c.reason}</span>
        </li>)}
      </ul>
    </details>

    <div className="fp-pin__actions">
      <button type="button" className="fp-btn fp-btn--primary fp-pin__cta" onClick={() => onChoose(combo)}>
        {many ? 'Choisir ces cabines' : 'Choisir cette cabine'}
      </button>
      {combos.length > 1 && <div className="fp-pin__nav" role="group" aria-label="Autres possibilités">
        <button type="button" className="fp-btn fp-btn--ghost fp-btn--icon fp-btn--sm" onClick={() => setPreview(index - 1)} disabled={index === 0}
          aria-label="Possibilité précédente"><ChevronLeft className="fp-icon" aria-hidden /></button>
        <button type="button" className="fp-btn fp-btn--ghost fp-btn--icon fp-btn--sm" onClick={() => setPreview(index + 1)} disabled={index === combos.length - 1}
          aria-label="Autre possibilité"><ChevronRight className="fp-icon" aria-hidden /></button>
      </div>}
    </div>
  </section>;
}
