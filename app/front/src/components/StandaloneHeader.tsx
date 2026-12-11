import { Compass, Ship, BedDouble } from 'lucide-react';
import type { Route } from '../app/runtime';
import { useApp } from '../app/context';
import { ConnectionStatus } from './ConnectionStatus';
import logo from '../assets/brand/corsica-ferries-logo.png';

/**
 * Deux produits distincts : la version web (ordinateur) ne propose que l'enregistrement
 * et le choix de cabine ; l'exploration et le repérage à bord appartiennent à la version
 * mobile (`mobile: true` → liens affichés seulement sur petit écran).
 */
const LINKS: { route: Route; label: string; Icon: typeof Ship; mobile?: boolean }[] = [
  { route: 'booking', label: 'Enregistrement', Icon: BedDouble },
  { route: 'explore', label: 'Explorer le navire', Icon: Ship, mobile: true },
  { route: 'navigation', label: 'Me repérer à bord', Icon: Compass, mobile: true },
];

/**
 * En-tête du mode autonome uniquement (jamais en mode intégré).
 * Logo Corsica Ferries sur le bloc jaune, comme sur le site, et le nom du navire affiché.
 */
export function StandaloneHeader() {
  const { runtime, navigate, ship } = useApp();
  const name = ship?.config.name ?? 'Corsica Ferries';
  const go = (route: Route) => (e: React.MouseEvent) => { e.preventDefault(); navigate(route); };
  return <header className="fp-header">
    <a className="fp-header__brand" href="#/" onClick={go('home')} aria-label={`Accueil du module ${name}`}>
      <img className="fp-header__logo" src={logo} alt="Corsica Ferries" width={126} height={44} />
      <span>{name}</span>
    </a>
    <nav className="fp-header__nav" aria-label="Sections du module">
      {LINKS.map(({ route, label, Icon, mobile }) =>
        <a key={route} data-mobile-only={mobile || undefined} href={`#/${route}`} onClick={go(route)} aria-current={runtime.route === route ? 'page' : undefined} aria-label={label}>
          <Icon className="fp-icon" aria-hidden /><span>{label}</span>
        </a>)}
    </nav>
    <div className="fp-header__meta"><ConnectionStatus /></div>
  </header>;
}
