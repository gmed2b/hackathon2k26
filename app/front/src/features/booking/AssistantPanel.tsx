import { Sparkles } from 'lucide-react';
import { useBooking } from '../../stores/bookingStore';
import { PREFERENCES, unevaluable, type PreferenceId, type Recommendation } from './recommendation';
import { VerdictList } from './VerdictList';

interface Props {
  recommendations: Recommendation[];
  onFocus: (numero: string) => void;
}

/** Assistant : préférences cochées → classement explicable (critères, points, limites). */
export function AssistantPanel({ recommendations, onFocus }: Props) {
  const { preferences, setPreferences } = useBooking();
  const toggle = (id: PreferenceId) => setPreferences(preferences.includes(id) ? preferences.filter(p => p !== id) : [...preferences, id]);
  const missing = unevaluable(preferences);
  const top = recommendations.slice(0, 3);

  return <section className="fp-panel fp-stack" aria-labelledby="fp-assistant-title">
    <h2 id="fp-assistant-title" className="fp-subtitle fp-row"><Sparkles className="fp-icon" aria-hidden /> Assistant de choix</h2>
    <p className="fp-small fp-muted">Cochez ce qui compte pour vous. Les préférences issues de votre réservation sont pré-cochées.</p>
    <div className="fp-chips" role="group" aria-label="Vos préférences">
      {PREFERENCES.map(p => <button key={p.id} type="button" className="fp-chip" aria-pressed={preferences.includes(p.id)}
        title={p.hint} onClick={() => toggle(p.id)}>{p.label}</button>)}
    </div>
    {missing.length > 0 && <ul className="fp-small fp-muted fp-stack" aria-label="Critères non évaluables">
      {missing.map(m => <li key={m.id}>⚠ {m.reason}</li>)}
    </ul>}
    {preferences.length > 0 && <div className="fp-stack" aria-live="polite">
      {top.length === 0
        ? <p className="fp-small">Aucune cabine proposée ne satisfait ces critères (les critères PMR et animal sont éliminatoires).</p>
        : top.map((r, i) => <details key={r.cabin.numero} className="fp-reco" open={i === 0}>
          <summary>
            <span className="fp-reco__rank" aria-hidden>★</span>
            <span><strong>Cabine {r.cabin.numero}</strong> · pont {r.cabin.pont}</span>
            <span className="fp-badge">{r.score}/{r.max} pts</span>
          </summary>
          <VerdictList criteria={r.criteria} />
          <button type="button" className="fp-btn fp-btn--sm fp-btn--outline" onClick={() => onFocus(r.cabin.numero)}>Voir cette cabine</button>
        </details>)}
      {recommendations.length > 0 && <p className="fp-small fp-muted">Les {Math.min(5, recommendations.length)} premières sont marquées ★ sur le plan.</p>}
    </div>}
  </section>;
}
