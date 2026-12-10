import { Ship } from 'lucide-react';
import { useApp } from '../app/context';
import { useBooking } from '../stores/bookingStore';
import { ConnectionStatus } from './ConnectionStatus';
import logo from '../assets/brand/corsica-ferries-logo.png';

/**
 * Barre du haut du choix de cabine en page autonome. La réservation est déjà faite et payée sur le
 * site : on ne montre ni tunnel ni étapes de réservation, seulement le navire et la traversée.
 * Logo Corsica Ferries sur bloc jaune comme sur le site, toujours accompagné de la mention
 * « Prototype hackathon · non officiel ». En mode intégré, la page hôte fournit son propre habillage
 * et rien de ceci n'est affiché.
 */
export function CheckinHeader() {
  const { ship, navigate } = useApp();
  const data = useBooking(s => s.data);
  const trip = data?.traversee ? `${data.traversee.depart} → ${data.traversee.arrivee}` : null;
  return <header className="fp-topbar">
    <a className="fp-topbar__brand" href="#/" onClick={e => { e.preventDefault(); navigate('home'); }} aria-label="Accueil du prototype">
      <span className="fp-logo"><img src={logo} alt="Corsica Ferries" width={114} height={40} /></span>
      <strong>Corsica Ferries</strong>
      <span className="fp-tag fp-tag--yellow">Prototype hackathon · non officiel</span>
    </a>
    <div className="fp-topbar__meta">
      <span className="fp-topbar__trip"><Ship className="fp-icon" aria-hidden /> {ship.config.name}{trip && ` · ${trip}`}</span>
      <ConnectionStatus />
    </div>
  </header>;
}
