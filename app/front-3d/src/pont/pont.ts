import type { MessageHote, MessageWeb } from './messages'

declare global {
  interface Window {
    ReactNativeWebView?: { postMessage(data: string): void }
    /** Point d'entrée appelé par l'hôte : injectJavaScript("window.cfNavPont.recevoir(...)"). */
    cfNavPont?: { recevoir(m: MessageHote | MessageHote[]): void }
  }
}

/**
 * Pont avec l'app mobile hôte. Dans un navigateur ordinaire, il n'y a pas d'hôte :
 * le module bascule alors sur les capteurs du navigateur (voir navigateur.ts).
 */
export class Pont {
  readonly hote = typeof window !== 'undefined' && !!window.ReactNativeWebView

  constructor(private surMessage: (m: MessageHote) => void) {
    const recevoir = (m: MessageHote | MessageHote[]) => {
      for (const x of Array.isArray(m) ? m : [m]) this.surMessage(x)
    }
    window.cfNavPont = { recevoir }
    // react-native-webview : webViewRef.postMessage(chaine) déclenche un événement « message »
    const surEvenement = (e: Event) => {
      const data = (e as MessageEvent).data
      if (typeof data !== 'string' || !data.startsWith('{') && !data.startsWith('[')) return
      try {
        recevoir(JSON.parse(data))
      } catch {
        /* message étranger au pont */
      }
    }
    window.addEventListener('message', surEvenement)
    document.addEventListener('message', surEvenement)
  }

  envoyer(m: MessageWeb) {
    if (this.hote) window.ReactNativeWebView!.postMessage(JSON.stringify(m))
  }
}
