/**
 * Pont d'échange avec l'application hôte (page GWT, iframe, WebView).
 * PROPOSITION d'intégration : ces événements ne sont pas, à ce jour, supportés
 * par Corsica Ferries. Voir docs/integration-gwt-webview.md.
 *
 * Sécurité :
 *  - les messages sortants ne partent que vers une origine autorisée (jamais '*') ;
 *  - les messages entrants sont ignorés si l'origine n'est pas dans la liste blanche
 *    ou si le format ne correspond pas exactement au schéma attendu.
 */

export const PROTOCOL = 'corsicaferries';
export const VERSION = 1;

export type OutgoingEvent =
  | { type: 'module:ready'; payload: { route: string; reservationId: string | null; ship: string | null } }
  | { type: 'selection:changed'; payload: { reservationId: string; cabins: string[]; required: number } }
  | { type: 'selection:confirmed'; payload: { reservationId: string; cabins: string[]; statut: string; simulation: boolean } }
  | { type: 'selection:cancelled'; payload: { reservationId: string | null } }
  | { type: 'module:error'; payload: { code: string; message: string; status: number | null } }
  | { type: 'module:resize'; payload: { height: number } };

export type IncomingCommand =
  | { type: 'host:set-reservation'; payload: { reservationId: string } }
  | { type: 'host:request-height'; payload: Record<string, never> }
  | { type: 'host:cancel'; payload: Record<string, never> };

export interface Envelope<T> {
  protocol: typeof PROTOCOL;
  version: typeof VERSION;
  type: string;
  payload: T;
}

type NativeChannel = { postMessage: (message: string) => void };
declare global {
  interface Window {
    /** Android WebView : addJavascriptInterface(obj, "CorsicaFerriesNative") */
    CorsicaFerriesNative?: NativeChannel;
    webkit?: { messageHandlers?: { corsicaferries?: NativeChannel } };
  }
}

/** Liste blanche : VITE_HOST_ORIGINS (séparées par des virgules) + l'origine du module. */
export function allowedOrigins(env: string | undefined = import.meta.env.VITE_HOST_ORIGINS, self = location.origin): string[] {
  const list = (env ?? '').split(',').map(o => o.trim()).filter(o => /^https?:\/\/[^/\s]+$/.test(o));
  return [...new Set([self, ...list])];
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Validation stricte d'une commande entrante. Renvoie null si le message doit être ignoré. */
export function parseIncoming(data: unknown, origin: string, allowed: string[]): IncomingCommand | null {
  if (!allowed.includes(origin)) return null;
  if (!isRecord(data) || data.protocol !== PROTOCOL || data.version !== VERSION || typeof data.type !== 'string') return null;
  const payload = isRecord(data.payload) ? data.payload : null;
  if (!payload) return null;
  switch (data.type) {
    case 'host:set-reservation':
      return typeof payload.reservationId === 'string' && /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(payload.reservationId)
        ? { type: 'host:set-reservation', payload: { reservationId: payload.reservationId } }
        : null;
    case 'host:request-height':
      return Object.keys(payload).length === 0 ? { type: 'host:request-height', payload: {} } : null;
    case 'host:cancel':
      return Object.keys(payload).length === 0 ? { type: 'host:cancel', payload: {} } : null;
    default:
      return null;
  }
}

export interface HostBridge {
  readonly embedded: boolean;
  readonly targetOrigin: string | null;
  emit(event: OutgoingEvent): void;
  onCommand(handler: (command: IncomingCommand) => void): () => void;
  /** Journal des derniers messages émis (affiché dans la page de démonstration). */
  readonly log: Envelope<unknown>[];
}

/**
 * Origine cible : `?hostOrigin=` seulement si elle figure dans la liste blanche,
 * sinon l'origine du document parent quand elle est connue et autorisée.
 */
export function resolveTargetOrigin(params: URLSearchParams, allowed: string[], referrer = document.referrer): string | null {
  const requested = params.get('hostOrigin');
  if (requested && allowed.includes(requested)) return requested;
  try {
    const parentOrigin = referrer ? new URL(referrer).origin : null;
    if (parentOrigin && allowed.includes(parentOrigin)) return parentOrigin;
  } catch {
    /* référent illisible : ignoré */
  }
  return window.parent !== window ? null : location.origin;
}

export function createHostBridge(params: URLSearchParams, embedded: boolean): HostBridge {
  const allowed = allowedOrigins();
  const targetOrigin = resolveTargetOrigin(params, allowed);
  const log: Envelope<unknown>[] = [];

  return {
    embedded,
    targetOrigin,
    log,
    emit(event) {
      const envelope: Envelope<unknown> = { protocol: PROTOCOL, version: VERSION, type: event.type, payload: event.payload };
      log.push(envelope);
      if (log.length > 50) log.shift();
      if (window.parent !== window && targetOrigin) window.parent.postMessage(envelope, targetOrigin);
      const text = JSON.stringify(envelope);
      window.CorsicaFerriesNative?.postMessage(text);
      window.webkit?.messageHandlers?.corsicaferries?.postMessage(text);
      window.dispatchEvent(new CustomEvent('corsicaferries:event', { detail: envelope }));
    },
    onCommand(handler) {
      const listener = (event: MessageEvent) => {
        const command = parseIncoming(event.data, event.origin, allowed);
        if (command) handler(command);
      };
      window.addEventListener('message', listener);
      return () => window.removeEventListener('message', listener);
    },
  };
}
