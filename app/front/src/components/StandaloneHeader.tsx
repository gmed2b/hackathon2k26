import { Compass, Ship, BedDouble } from 'lucide-react';
import type { Route } from '../app/runtime';
import { useApp } from '../app/context';
import { ConnectionStatus } from './ConnectionStatus';

const LINKS: { route: Route; label: string; Icon: typeof Ship }[] = [
  { route: 'booking', label: 'Choisir ma cabine', Icon: BedDouble },
  { route: 'explore', label: 'Explorer le navire', Icon: Ship },
  { route: 'navigation', label: 'Me repérer à bord', Icon: Compass },
];

/**
 * En-tête du mode autonome uniquement (jamais en mode intégré).
 * Le logo officiel n'est pas redistribué : bloc jaune typographique à la place.
 */
export function StandaloneHeader() {
  const { runtime, navigate } = useApp();
  const go = (route: Route) => (e: React.MouseEvent) => { e.preventDefault(); navigate(route); };
  return <header className="fp-header">
    <a className="fp-header__brand" href="#/" onClick={go('home')} aria-label="Accueil du module Mega Serena">
      <strong>corsica ferries</strong>
      <span>Mega Serena · prototype</span>
    </a>
    <nav className="fp-header__nav" aria-label="Sections du module">
      {LINKS.map(({ route, label, Icon }) =>
        <a key={route} href={`#/${route}`} onClick={go(route)} aria-current={runtime.route === route ? 'page' : undefined} aria-label={label}>
          <Icon className="fp-icon" aria-hidden /><span>{label}</span>
        </a>)}
    </nav>
    <div className="fp-header__meta"><ConnectionStatus /></div>
  </header>;
}
