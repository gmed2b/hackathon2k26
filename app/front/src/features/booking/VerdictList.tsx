import { PREFERENCES, type CriterionResult, type Verdict } from './recommendation';

const SYMBOL: Record<Verdict, { icon: string; label: string }> = {
  oui: { icon: '✓', label: 'Satisfait' },
  partiel: { icon: '≈', label: 'Partiellement' },
  non: { icon: '✗', label: 'Non satisfait' },
  'non-evaluable': { icon: '?', label: 'Non évaluable' },
};

export function VerdictList({ criteria }: { criteria: CriterionResult[] }) {
  return <ul className="fp-why">
    {criteria.map(c => {
      const pref = PREFERENCES.find(p => p.id === c.id);
      return <li key={c.id} data-verdict={c.verdict}>
        <span aria-hidden>{SYMBOL[c.verdict].icon}</span>
        <span><span className="fp-sr-only">{SYMBOL[c.verdict].label} : </span><strong>{pref?.label}</strong> — {c.reason}</span>
      </li>;
    })}
  </ul>;
}
