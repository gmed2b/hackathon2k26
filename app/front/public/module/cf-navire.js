/**
 * <cf-navire> : greffe le module dans une page existante du site (GWT, HTML généré côté serveur)
 * sans rien reconstruire. Un fichier JavaScript, aucune dépendance, aucun style global :
 *
 *   <script type="module" src="/module/cf-navire.js"></script>
 *   <cf-navire reservation="FAMILLE-001"></cf-navire>
 *
 * Le navire (plan, ponts, lieux) est celui de la réservation (`navireCode` de l'API) : rien à préciser.
 *
 *   // Côté GWT (JsInterop) ou JavaScript de la page :
 *   navire.addEventListener('cabines-choisies', e => moteur.validerCabines(e.detail.numeros));
 *
 * L'élément ouvre le module dans une iframe (isolation des styles et des scripts) et traduit ses
 * messages postMessage (enveloppe « corsicaferries », version 1) en événements DOM :
 *   navire-pret        { reservation, navire }   (navire : null, sauf forçage de débogage ?ship=)
 *   selection-modifiee { reservation, numeros, aChoisir }
 *   cabines-choisies   { reservation, numeros, statut, simulation }
 *   choix-annule       { reservation }
 *   navire-erreur      { code, message, statut }
 * PROPOSITION d'intégration : à valider avec Corsica Ferries. L'origine de la page hôte doit
 * figurer dans VITE_HOST_ORIGINS au build du module, sinon il n'émet rien vers elle.
 */
const MODULE_URL = new URL('./', import.meta.url);
const SAFE_ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;

class CfNavire extends HTMLElement {
  static observedAttributes = ['reservation'];
  #frame = null;
  #onMessage = event => {
    if (!this.#frame || event.source !== this.#frame.contentWindow || event.origin !== MODULE_URL.origin) return;
    const data = event.data;
    if (!data || data.protocol !== 'corsicaferries' || data.version !== 1 || typeof data.payload !== 'object') return;
    const p = data.payload;
    const fire = (name, detail) => this.dispatchEvent(new CustomEvent(name, { detail, bubbles: true }));
    if (data.type === 'module:ready') fire('navire-pret', { reservation: p.reservationId, navire: p.ship });
    if (data.type === 'selection:changed') fire('selection-modifiee', { reservation: p.reservationId, numeros: p.cabins, aChoisir: p.required });
    if (data.type === 'selection:confirmed') fire('cabines-choisies', { reservation: p.reservationId, numeros: p.cabins, statut: p.statut, simulation: p.simulation });
    if (data.type === 'selection:cancelled') fire('choix-annule', { reservation: p.reservationId });
    if (data.type === 'module:error') fire('navire-erreur', { code: p.code, message: p.message, statut: p.status });
    if (data.type === 'module:resize' && Number.isFinite(p.height)) this.#frame.style.height = `${Math.max(320, Math.ceil(p.height))}px`;
  };

  connectedCallback() {
    if (this.#frame) return;
    const url = new URL(MODULE_URL);
    url.searchParams.set('embedded', 'true');
    url.searchParams.set('hostOrigin', location.origin);
    const reservation = this.getAttribute('reservation');
    if (reservation && SAFE_ID.test(reservation)) url.searchParams.set('reservationId', reservation);
    url.hash = '#/booking';
    const frame = document.createElement('iframe');
    frame.title = this.getAttribute('titre') || 'Choix de cabine';
    frame.src = url.href;
    frame.style.cssText = 'display:block;width:100%;height:720px;border:0;';
    this.style.display = 'block';
    this.#frame = frame;
    addEventListener('message', this.#onMessage);
    this.append(frame);
  }

  disconnectedCallback() {
    removeEventListener('message', this.#onMessage);
    this.#frame?.remove();
    this.#frame = null;
  }

  /** Changement de réservation sans recharger le module (commande `host:set-reservation`). */
  attributeChangedCallback(name, previous, value) {
    if (name !== 'reservation' || !this.#frame || previous === null || !value || !SAFE_ID.test(value)) return;
    this.#frame.contentWindow?.postMessage({ protocol: 'corsicaferries', version: 1, type: 'host:set-reservation', payload: { reservationId: value } }, MODULE_URL.origin);
  }
}

if (!customElements.get('cf-navire')) customElements.define('cf-navire', CfNavire);
