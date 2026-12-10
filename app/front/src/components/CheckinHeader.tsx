import type { CSSProperties } from 'react';
import { Check, LifeBuoy, X } from 'lucide-react';
import { useApp } from '../app/context';
import { useAdvisor } from '../stores/advisorStore';
import { useBooking } from '../stores/bookingStore';
import { ConnectionStatus } from './ConnectionStatus';
import logo from '../assets/brand/corsica-ferries-logo.png';

/**
 * Barre du haut du choix de cabine en page autonome, sur le modèle de l'en-tête de corsica-ferries.fr :
 * logo sur bloc jaune, liens en capitales marine, bloc marine à droite (ici « Besoin d'aide ? »).
 * Elle reste en haut de l'écran pendant tout le parcours :
 * - les étapes (1 votre cabine, 2 récapitulatif, 3 confirmation), cliquables pour revenir en arrière ;
 * - « Besoin d'aide ? » ouvre ou ferme le panneau du conseiller, à tout moment.
 * La mention « Prototype hackathon · non officiel » est toujours visible (bandeau du haut).
 * En mode intégré, la page hôte fournit son propre habillage et rien de ceci n'est affiché.
 */
export function CheckinHeader() {
  const { ship, navigate } = useApp();
  const { data, selected, submit } = useBooking();
  const { screen, go, helpOpen, setHelp } = useAdvisor();
  const required = data?.nbCabinesAChoisir ?? 1;
  const confirmed = submit.status === 'confirmed';
  const current = screen === 'choix' ? 1 : confirmed ? 3 : 2;
  const ready = !!data && selected.length === required;
  const steps = [
    { n: 1, label: required > 1 ? 'Vos cabines' : 'Votre cabine', open: current !== 1 ? () => go('choix') : null },
    { n: 2, label: 'Récapitulatif', open: current === 1 && ready ? () => go('recap') : null },
    { n: 3, label: 'Confirmation', open: null },
  ];

  return <header className="fp-topbar fp-nav">
    <p className="fp-nav__strip">
      <strong>Prototype hackathon · non officiel</strong>
      <span className="fp-nav__disclaimer">Ce site n’est pas celui de Corsica Ferries</span>
      <ConnectionStatus />
    </p>
    <div className="fp-nav__bar">
      <a className="fp-topbar__brand" href="#/" onClick={e => { e.preventDefault(); navigate('home'); }} aria-label="Accueil du prototype">
        <span className="fp-logo"><img src={logo} alt="Corsica Ferries" width={114} height={40} /></span>
        <span className="fp-nav__name"><strong>Corsica Ferries</strong><small>{ship.config.name}</small></span>
      </a>
      {data && <nav className="fp-nav__steps" aria-label="Étapes du choix de cabine">
        <ol className="fp-stepper" style={{ '--fp-step': current } as CSSProperties}>
          {steps.map(s => {
            const state = s.n < current ? 'done' : s.n === current ? 'current' : 'todo';
            const body = <>
              <span className="fp-stepper__dot" aria-hidden>{state === 'done' ? <Check /> : s.n}</span>
              <span className="fp-stepper__label">{s.label}</span>
            </>;
            return <li key={s.n} data-state={state} aria-current={state === 'current' ? 'step' : undefined}>
              {s.open
                ? <button type="button" onClick={s.open}>{body}<span className="fp-sr-only">{state === 'done' ? ' (étape terminée, y revenir)' : ''}</span></button>
                : <span className="fp-stepper__static">{body}</span>}
            </li>;
          })}
        </ol>
      </nav>}
      {data && <button type="button" className="fp-nav__help" aria-expanded={helpOpen} aria-controls="fp-help" data-open={helpOpen}
        onClick={() => setHelp(!helpOpen)}>
        {helpOpen ? <X className="fp-icon" aria-hidden /> : <LifeBuoy className="fp-icon" aria-hidden />}
        <span>Besoin d’aide ?</span>
      </button>}
    </div>
  </header>;
}
