import { useApp } from '../app/context';

export function Footer() {
  const ship = useApp().ship?.config;
  return <footer className="fp-footer">
    <span>Données de réservation fictives. {ship?.demo
      ? `Plan : ${ship.name}, version ${ship.version}. ${ship.notice ?? ''}`
      : `Plan : modèle du ${ship?.name ?? 'navire'}${ship ? ` (version ${ship.version})` : ''}, reconstitué pour le hackathon.`}</span>
    <span>Ce module ne remplace pas les consignes de sécurité et d’évacuation du navire.</span>
  </footer>;
}
