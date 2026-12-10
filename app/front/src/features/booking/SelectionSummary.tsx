import { Compass, Loader2, X } from 'lucide-react';
import { Notice } from '../../components/Notice';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { useBooking } from '../../stores/bookingStore';
import type { Cabin } from '../../types/api';
import { selectionCheck } from './selection';

interface Props {
  selectedCabins: Cabin[];
  onFocus: (numero: string) => void;
  onNavigate?: () => void;
  embedded: boolean;
}

export function SelectionSummary({ selectedCabins, onFocus, onNavigate, embedded }: Props) {
  const { data, selected, submit, staleSince, confirm, cancel, toggle } = useBooking();
  const online = useOnlineStatus();
  if (!data) return null;
  const required = data.nbCabinesAChoisir;
  const check = selectionCheck(selectedCabins, data.passagers, required);
  const offline = !online || staleSince !== null;
  const ready = selected.length === required;

  return <section className="fp-panel fp-stack" aria-labelledby="fp-summary-title">
    <h2 id="fp-summary-title" className="fp-subtitle">Votre sélection</h2>
    <p className="fp-summary__count" aria-live="polite">{selected.length} / {required} cabine{required > 1 ? 's' : ''}</p>
    <div className="fp-progress" role="progressbar" aria-valuemin={0} aria-valuemax={required} aria-valuenow={selected.length}
      aria-label="Progression de la sélection"><span style={{ width: `${(selected.length / Math.max(1, required)) * 100}%` }} /></div>

    {selectedCabins.length > 0 && <ul className="fp-summary__chips">
      {selectedCabins.map(c => <li key={c.numero} className="fp-chip fp-chip--static">
        <button type="button" className="fp-linkish" onClick={() => onFocus(c.numero)}>{c.numero} · pont {c.pont} · {c.capacite} pl.</button>
        <button type="button" className="fp-chip__remove" aria-label={`Retirer la cabine ${c.numero}`} onClick={() => toggle(c.numero)}
          disabled={submit.status === 'sending'}><X className="fp-icon" aria-hidden /></button>
      </li>)}
    </ul>}

    <p className="fp-small">Capacité sélectionnée : <strong>{check.capacity}</strong> place{check.capacity > 1 ? 's' : ''} pour <strong>{check.people}</strong> passager{check.people > 1 ? 's' : ''}.</p>
    {check.remaining > 0 && <p className="fp-small fp-muted">Encore {check.remaining} cabine{check.remaining > 1 ? 's' : ''} à choisir.</p>}
    {check.warnings.map(w => <Notice key={w} tone="warning">{w}</Notice>)}

    {offline && <Notice tone="warning" title="Hors connexion">
      {staleSince ? `Disponibilités enregistrées le ${new Date(staleSince).toLocaleString('fr-FR')} : elles peuvent avoir changé. ` : ''}
      La confirmation est impossible hors connexion.
    </Notice>}

    {submit.status === 'confirmed'
      ? <Notice tone="success" live title={submit.simulation ? 'Choix enregistré — simulation' : 'Choix de cabines enregistré'}>
        {submit.simulation
          ? <span>L’API de démonstration a répondu « {submit.confirmation.statut} ». <strong>Aucune réservation Corsica Ferries n’a été modifiée.</strong></span>
          : <span>Cabines {submit.confirmation.cabinesChoisies.map(c => c.numero).join(', ')} enregistrées.</span>}
        {onNavigate && <button type="button" className="fp-btn fp-btn--sm fp-btn--outline" onClick={onNavigate}>
          <Compass className="fp-icon" aria-hidden /> Me repérer à bord
        </button>}
      </Notice>
      : <>
        {submit.status === 'error' && <Notice tone="error" live>{submit.message}</Notice>}
        <button type="button" className="fp-btn fp-btn--primary fp-btn--lg fp-btn--block" onClick={() => void confirm()}
          disabled={!ready || offline || submit.status === 'sending'} aria-describedby="fp-confirm-help">
          {submit.status === 'sending' ? <><Loader2 className="fp-icon fp-spin" aria-hidden /> Envoi…</> : 'Valider mes cabines'}
        </button>
        <p id="fp-confirm-help" className="fp-small fp-muted">
          {!ready ? `Sélectionnez exactement ${required} cabine${required > 1 ? 's' : ''} pour valider.` : 'Les disponibilités sont vérifiées à nouveau à l’envoi.'}
        </p>
      </>}
    {embedded && <button type="button" className="fp-btn fp-btn--ghost fp-btn--sm" onClick={cancel}>Annuler et revenir</button>}
  </section>;
}
