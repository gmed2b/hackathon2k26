import { useOnlineStatus } from '../hooks/useOnlineStatus';

export function ConnectionStatus() {
  const online = useOnlineStatus();
  return <span className="fp-status" data-online={online} role="status">
    {online ? 'En ligne' : 'Hors connexion'}
  </span>;
}
