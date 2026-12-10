import { Check, Ship } from 'lucide-react';
import { useApp } from '../app/context';
import { useBooking } from '../stores/bookingStore';
import { ConnectionStatus } from './ConnectionStatus';

/** Étapes du tunnel d'enregistrement existant (GWT) ; le module occupe « Installations ». */
const STEPS = ['Votre réservation', 'Vérification', 'Installations', 'Prestations', 'Paiement', 'Confirmation'];
const ACTIVE = 2;

/**
 * Habillage de la page autonome d'enregistrement (maquettes W01–W09) : barre du site et étapes
 * du tunnel. Il imite l'environnement d'accueil pour la démonstration ; en mode intégré, la page
 * GWT fournit le sien et rien de ceci n'est affiché.
 */
export function TunnelHeader() {
  const { ship, navigate } = useApp();
  const data = useBooking(s => s.data);
  const trip = data?.traversee ? `${data.traversee.depart} → ${data.traversee.arrivee}` : null;
  return <>
    <header className="fp-topbar">
      <a className="fp-topbar__brand" href="#/" onClick={e => { e.preventDefault(); navigate('home'); }} aria-label="Accueil du prototype">
        <strong>Le navire interactif</strong>
        <span className="fp-tag fp-tag--yellow">Prototype hackathon · non officiel</span>
      </a>
      <div className="fp-topbar__meta">
        <span className="fp-topbar__trip"><Ship className="fp-icon" aria-hidden /> {ship.config.name}{trip && ` · ${trip}`}</span>
        <ConnectionStatus />
      </div>
    </header>
    <nav className="fp-tunnel" aria-label="Étapes de l’enregistrement (tunnel existant, pour repère)">
      <ol>
        {STEPS.map((step, i) => <li key={step} aria-current={i === ACTIVE ? 'step' : undefined} data-done={i < ACTIVE}>
          <span className="fp-tunnel__dot" aria-hidden>{i < ACTIVE ? <Check /> : i + 1}</span>
          <span>{step}</span>
        </li>)}
      </ol>
    </nav>
  </>;
}
