import { Accessibility, AlertTriangle, ArrowLeft, Check, CheckCircle2, Download, KeyRound, Loader2, Map as MapIcon, MapPin, Navigation, PawPrint, Users } from 'lucide-react';
import { Notice } from '../../components/Notice';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { useBooking } from '../../stores/bookingStore';
import type { Cabin } from '../../types/api';
import type { PlanCabin } from '../../types/ship';
import { describePlace } from '../navigation/positioning';
import { useApp } from '../../app/context';
import { deckPhrase } from '../../data/ships';
import { typeLabel } from './filters';
import { selectionCheck } from './selection';
import { CabinPhotos } from './CabinPhotos';

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

interface Props {
  selectedCabins: Cabin[];
  locate: (cabin: Cabin) => PlanCabin | undefined;
  /** Retour à l'écran précédent (conseils ou plan). */
  onBack: () => void;
}

/**
 * Dernière étape : on relit son choix en clair, puis on valide. Rien n'est enregistré avant.
 * Hors connexion, la validation est impossible et le dit.
 */
export function RecapView({ selectedCabins, locate, onBack }: Props) {
  const { data, selected, submit, staleSince, confirm, notice } = useBooking();
  const ship = useApp().ship?.config;
  const online = useOnlineStatus();
  if (!data) return null;
  const required = data.nbCabinesAChoisir;
  const check = selectionCheck(selectedCabins, data.passagers, required);
  const offline = !online || staleSince !== null;
  const ready = selected.length === required;
  const confirmed = submit.status === 'confirmed';

  return <section className="fp-recap fp-card" aria-labelledby="fp-recap-title">
    <div className="fp-row fp-row--between">
      <h2 id="fp-recap-title" className="fp-recap__title" tabIndex={-1}>
        {confirmed && <span className="fp-recap__done" aria-hidden><Check /></span>}
        {confirmed ? `C’est noté : ${selectedCabins.map(c => `cabine ${c.numero}, ${deckPhrase(ship, c.pont)}`).join(' et ')}` : 'Vérifiez votre choix'}
      </h2>
      <span className="fp-summary__count" aria-live="polite">{selected.length} / {required} cabine{required > 1 ? 's' : ''}</span>
    </div>

    {confirmed && <Notice tone="success" live title={submit.simulation ? 'Choix enregistré — simulation' : 'Choix de cabines enregistré'}>
      {submit.simulation
        ? <span>L’API de démonstration a répondu « {submit.confirmation.statut} ». <strong>Aucune réservation Corsica Ferries n’a été modifiée.</strong></span>
        : <span>Cabines {submit.confirmation.cabinesChoisies.map(c => c.numero).join(', ')} enregistrées.</span>}
    </Notice>}
    {/* Déjà affichée en haut de page quand c'est aussi l'avis général (conflit 409). */}
    {submit.status === 'error' && submit.message !== notice?.text && <Notice tone="error" live>{submit.message}</Notice>}

    {selectedCabins.length > 0 && <CabinPhotos cabins={selectedCabins} size="sm" />}

    <ul className="fp-recap__cabins">
      {selectedCabins.map(c => {
        const plan = locate(c);
        return <li key={c.numero} className="fp-recap__cabin">
          <span className="fp-offer__num">{c.numero}</span>
          <div>
            <strong>Cabine {c.numero} · {deckPhrase(ship, c.pont)}</strong>
            <p><MapPin className="fp-icon" aria-hidden /> {plan ? capitalize(describePlace(plan)) : 'Emplacement absent des plans fournis'}</p>
            <p>{typeLabel(c.type)} · {c.capacite} place{c.capacite > 1 ? 's' : ''}</p>
            {(c.animauxAcceptes || c.accessiblePMR || c.serrureConnectee) && <p className="fp-offer__extras">
              {c.animauxAcceptes && <span><PawPrint className="fp-icon" aria-hidden /> Animaux acceptés</span>}
              {c.accessiblePMR && <span><Accessibility className="fp-icon" aria-hidden /> Accessible</span>}
              {c.serrureConnectee && <span><KeyRound className="fp-icon" aria-hidden /> S’ouvre avec le téléphone</span>}
            </p>}
          </div>
        </li>;
      })}
      {Array.from({ length: Math.max(0, required - selectedCabins.length) }, (_, i) => <li key={`vide-${i}`} className="fp-recap__cabin" data-empty="true">
        <span className="fp-offer__num">?</span>
        <div><strong>Cabine à choisir</strong><p>Il vous manque {check.remaining} cabine{check.remaining > 1 ? 's' : ''}.</p></div>
      </li>)}
    </ul>

    {check.people > 0 && <p className="fp-recap__capacity" data-ok={check.capacity >= check.people}>
      {check.capacity >= check.people ? <CheckCircle2 className="fp-icon" aria-hidden /> : <Users className="fp-icon" aria-hidden />}
      {check.capacity} place{check.capacity > 1 ? 's' : ''} pour {check.people} passager{check.people > 1 ? 's' : ''}
    </p>}
    {check.warnings.map(w => <p key={w} className="fp-recap__warn"><AlertTriangle className="fp-icon" aria-hidden /> {w}</p>)}

    {offline && <Notice tone="warning" title="Hors connexion">
      {staleSince ? `Disponibilités enregistrées le ${new Date(staleSince).toLocaleString('fr-FR')} : elles peuvent avoir changé. ` : ''}
      La confirmation est impossible hors connexion.
    </Notice>}

    {confirmed && <div className="fp-recap__app">
      <h3>Ensuite, dans l’application mobile</h3>
      <p className="fp-muted">À télécharger avant d’embarquer : le réseau n’est pas garanti à bord.</p>
      <ul>
        <li><MapIcon className="fp-icon" aria-hidden /><span><strong>Le plan du {data.navire}</strong><small>Les ponts, les services, les escaliers</small></span></li>
        <li><Navigation className="fp-icon" aria-hidden /><span><strong>Le chemin jusqu’à votre cabine</strong><small>Pas à pas, recalé par les QR codes à bord</small></span></li>
        {selectedCabins.some(c => c.serrureConnectee) && <li><KeyRound className="fp-icon" aria-hidden /><span><strong>La clé de votre cabine</strong><small>Cabine à serrure connectée</small></span></li>}
        <li><Download className="fp-icon" aria-hidden /><span><strong>Téléchargé à l’avance</strong><small>Rien à charger une fois à bord</small></span></li>
      </ul>
      <button type="button" className="fp-btn fp-btn--ghost" onClick={onBack}><ArrowLeft className="fp-icon" aria-hidden /> Changer de cabine</button>
    </div>}

    {/* Sur téléphone et tablette, les deux boutons restent collés en bas, sous le pouce ; « Valider » à droite, en grand. */}
    {!confirmed && <p id="fp-confirm-help" className="fp-small fp-muted fp-recap__help">
      {!ready ? `Sélectionnez exactement ${required} cabine${required > 1 ? 's' : ''} pour valider.` : 'Les disponibilités sont vérifiées à nouveau à l’envoi.'}
    </p>}
    {!confirmed && <div className="fp-recap__actions">
      <button type="button" className="fp-btn fp-btn--ghost fp-recap__back" onClick={onBack}><ArrowLeft className="fp-icon" aria-hidden /> <span className="fp-recap__back-label">{ready ? 'Modifier mon choix' : 'Compléter ma sélection'}</span></button>
      <button type="button" className="fp-btn fp-btn--primary fp-btn--lg fp-recap__go" onClick={() => void confirm()}
        disabled={!ready || offline || submit.status === 'sending'} aria-describedby="fp-confirm-help">
        {submit.status === 'sending' ? <><Loader2 className="fp-icon fp-spin" aria-hidden /> Envoi…</> : 'Valider mes cabines'}
      </button>
    </div>}
  </section>;
}
