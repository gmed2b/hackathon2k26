import { RefreshCw } from 'lucide-react';
import { Notice } from './Notice';

interface Props {
  status: 'idle' | 'loading' | 'ready' | 'error';
  error: string | null;
  code: string | null;
  onRetry: () => void;
}

/** Attente du plan du navire (modèle publié), ou erreur avec un bouton pour réessayer. */
export function ShipLoading({ status, error, code, onRetry }: Props) {
  if (status === 'error') {
    return <div className="fp-stack" style={{ maxWidth: 640 }}>
      <Notice tone="error" live title="Plan du navire indisponible">{error ?? 'Erreur inconnue.'}</Notice>
      <button type="button" className="fp-btn fp-btn--primary" onClick={onRetry}><RefreshCw className="fp-icon" aria-hidden /> Réessayer</button>
    </div>;
  }
  return <div className="fp-stack" role="status" aria-live="polite">
    <p className="fp-title">Chargement du plan du navire{code ? ` (${code})` : ''}…</p>
  </div>;
}
