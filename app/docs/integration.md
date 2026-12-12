# Intégration : moteur GWT, serveur Java, WebView

> **Statut : proposition.** Nous ne connaissons ni le code GWT ni l'infrastructure de Corsica Ferries. Les routes, événements et extraits ci-dessous sont des propositions à valider avec leurs équipes ; rien ne suppose qu'ils existent déjà côté Corsica Ferries.

Ce document décrit comment la web app de choix de cabine ([front/](../front/README.md), servie sous `/module/`) s'insère dans le site et dans l'app de la compagnie. Le code est dans `front/src/services/host/bridge.ts`, `front/public/module/cf-navire.js` et `front/public/module/host-demo.html`.

Notre app mobile ([mobile/](../mobile/README.md)) est **native** : elle n'utilise pas de WebView et n'embarque pas ce module. La WebView (§ 6) reste l'intégration que nous proposons pour l'app existante de Corsica Ferries ; elle n'a été essayée sur aucun appareil.

## 1. Principe

Le module est une application statique (HTML, JS, CSS, SVG) qui ne remplace pas le moteur de réservation : il s'affiche **dans** l'étape « Installations » du check-in, reçoit l'identifiant de réservation, et rend la main à l'hôte avec la sélection. La décision finale reste au serveur de réservation.

```
Page GWT (étape Installations)                 Module /module/ (iframe ou WebView)
 ├─ <iframe src=".../module/booking?embedded=true&hostOrigin=...">
 │                                   ◄── module:ready, module:resize
 ├─ host:set-reservation ──────────►     GET /reservation/:id/cabines
 │                                   ◄── selection:changed
 │                                       POST /reservation/:id/cabines
 │                                   ◄── selection:confirmed {simulation}
 └─ revérifie côté serveur Java, puis passe à l'étape « Prestations »
```

## 2. Déploiement

- `npm run build` (dans `front/`) produit `dist/index.html` (redirection vers `/module/booking`), `dist/module/index.html`, `dist/assets/*` (fichiers versionnés par empreinte), `dist/module/ships/<code>/signage/*` (photos de panneaux), `dist/module/sw.js`, `dist/module/precache.json`, `dist/module/host-demo.html`, `dist/module/cf-navire.js`.
- Le modèle du navire vient du back (`GET /flotte/{code}`), pas du build ; l'API aussi (`VITE_API_URL`, voir `front/.env.example`).
- Servir `dist/` derrière le serveur Java (ou un CDN) **sous le même domaine que le check-in** est recommandé : cookies de session sans CORS, pas de cookies tiers, service worker de même origine. Exemple : `https://www.corsica-ferries.fr/module/`.
- Le serveur doit renvoyer `module/index.html` pour `/module/booking`, `/module/explore` et `/module/navigation` (les routes en hash `#/booking` fonctionnent sans réécriture).
- Ressources du navire sur un autre emplacement : `VITE_MODULE_ASSETS_URL`.
- En-têtes conseillés pour `/module/` : `Content-Security-Policy: default-src 'self'; img-src 'self' data: blob:; connect-src 'self' <api>; frame-ancestors <origines du check-in>; worker-src 'self'`, `Cache-Control: no-cache` pour `index.html` et `sw.js`, `immutable` pour `assets/`.

## 3. Mode intégré

Paramètre `embedded=true` (ou `1`) :

- pas d'en-tête, de fil d'étapes ni de pied de page ; titre « Choisir mon emplacement cabine » ;
- styles **isolés** : aucune règle globale (`body`, `*`, reset) ; tout est sous `.fp-root`, classes `fp-` ; tokens CSS scopés ;
- bouton « Annuler et revenir » qui émet `selection:cancelled` ;
- hauteur communiquée par `module:resize` (observateur de taille) pour une iframe sans barre de défilement.

```html
<iframe
  id="fp-module"
  title="Choix de l’emplacement cabine"
  src="https://www.corsica-ferries.fr/module/booking?embedded=true&hostOrigin=https%3A%2F%2Fwww.corsica-ferries.fr"
  style="width:100%;border:0;min-height:640px"
  allow="camera"             <!-- seulement pour la lecture de QR code (page navigation) -->
  loading="lazy"></iframe>
```

La page de démonstration `front/public/module/host-demo.html` (servie sous `/module/host-demo.html`) fait exactement cela : elle charge le module en iframe sur `DEMO-PLAN-001`, affiche les événements reçus après vérification de l'origine et de la source, et envoie les trois commandes (le bouton de changement de réservation charge `EXEMPLE-001`).

Si l'iframe doit être en `sandbox`, il faut au minimum `allow-scripts allow-same-origin` (IndexedDB, service worker, appels API de même origine).

**Identifiant de réservation** : préférer la commande `host:set-reservation` (ou un jeton opaque à durée courte) plutôt que le numéro de réservation dans l'URL, qui se retrouve dans l'historique et les journaux. Le module valide le format (`^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$`) dans les deux cas.

## 4. Protocole postMessage

Enveloppe unique : `{ protocol: "corsicaferries", version: 1, type: string, payload: object }`.

### Événements émis par le module

| Type | Charge utile | Quand |
|---|---|---|
| `module:ready` | `{ route, reservationId, ship }` | module monté |
| `module:resize` | `{ height }` | changement de hauteur du contenu |
| `selection:changed` | `{ reservationId, cabins: string[], required }` | ajout / retrait d'une cabine |
| `selection:confirmed` | `{ reservationId, cabins, statut, simulation }` | réponse 200 du POST ; `simulation: true` si l'API n'est pas déclarée réelle |
| `selection:cancelled` | `{ reservationId }` | bouton « Annuler et revenir » ou commande `host:cancel` |
| `module:error` | `{ code, message, status }` | erreur de chargement ou de confirmation (codes du contrat) |

### Commandes acceptées par le module

| Type | Charge utile | Effet |
|---|---|---|
| `host:set-reservation` | `{ reservationId }` | charge une autre réservation |
| `host:request-height` | `{}` | renvoie `module:resize` |
| `host:cancel` | `{}` | vide la sélection, émet `selection:cancelled` |

### Sécurité

- Le module n'accepte que les origines de `VITE_HOST_ORIGINS` (plus la sienne) ; tout message mal formé, de version inconnue ou avec des champs en trop est **ignoré** (tests : `tests/unit/bridge.test.ts`).
- Origine cible des événements : `?hostOrigin=` si elle est dans la liste blanche, sinon l'origine du document parent si elle est autorisée ; **jamais `'*'`**.
- L'hôte doit faire de même : vérifier `event.origin` **et** `event.source === iframe.contentWindow`, le protocole et la version (voir `front/public/module/host-demo.html`).
- Le nom du protocole, `corsicaferries`, et des ponts natifs (`CorsicaFerriesNative`) vient d'un nom de travail du projet. Il est gardé tel quel dans le code.
- `selection:confirmed` est une **information d'interface**, pas une preuve : le serveur Java doit relire l'état de la réservation avant de passer à l'étape suivante.

Tests : `front/tests/unit/bridge.test.ts` (validation des messages) et `front/tests/e2e/integration.spec.ts` (mode intégré, page hôte simulée dans les deux sens, hors connexion).

### Exemple côté GWT (JSNI, illustratif)

```java
private native void listenToCabinModule(String moduleOrigin, JavaScriptObject frameWindow) /*-{
  var self = this;
  $wnd.addEventListener('message', $entry(function (e) {
    if (e.origin !== moduleOrigin || e.source !== frameWindow) return;
    var m = e.data;
    if (!m || m.protocol !== 'corsicaferries' || m.version !== 1 || typeof m.type !== 'string') return;
    if (m.type === 'module:resize') self.@fr.example.checkin.CabinStep::onResize(I)(m.payload.height | 0);
    if (m.type === 'selection:confirmed') self.@fr.example.checkin.CabinStep::onConfirmed(Ljava/lang/String;)(JSON.stringify(m.payload));
    if (m.type === 'selection:cancelled') self.@fr.example.checkin.CabinStep::onCancelled()();
  }));
}-*/;
```

## 5. L'élément `<cf-navire>`

`front/public/module/cf-navire.js` est un web component sans dépendance. Il ouvre le module dans une iframe (`embedded=true`, `hostOrigin` de la page, route `#/booking`) et traduit les messages `postMessage` en événements DOM. La page hôte n'a pas à écrire le code d'écoute du § 4.

```html
<script type="module" src="/module/cf-navire.js"></script>
<cf-navire reservation="FAMILLE-001"></cf-navire>
<script>
  document.querySelector('cf-navire').addEventListener('cabines-choisies', e => console.log(e.detail.numeros));
</script>
```

| Événement DOM | Détail | Message d'origine |
|---|---|---|
| `navire-pret` | `{ reservation, navire }` | `module:ready` |
| `selection-modifiee` | `{ reservation, numeros, aChoisir }` | `selection:changed` |
| `cabines-choisies` | `{ reservation, numeros, statut, simulation }` | `selection:confirmed` |
| `choix-annule` | `{ reservation }` | `selection:cancelled` |
| `navire-erreur` | `{ code, message, statut }` | `module:error` |

`module:resize` règle la hauteur de l'iframe (320 px au moins). Changer l'attribut `reservation` envoie `host:set-reservation`. L'élément n'accepte que les messages de son iframe et de l'origine du module. L'origine de la page hôte doit figurer dans `VITE_HOST_ORIGINS` au build du module, sinon le module ne lui envoie rien. **Aucun test automatique** ne couvre cet élément.

## 6. WebView de l'application mobile (proposition)

Rappel : notre app mobile est native et n'utilise pas ce pont. Ce qui suit vaut pour une app qui chargerait le module dans une WebView, comme celle de Corsica Ferries. Le code côté module existe ; il n'a été essayé sur aucun appareil.

Le module publie aussi chaque événement (chaîne JSON) sur les ponts natifs s'ils existent :

| Plateforme | Côté natif | Côté module |
|---|---|---|
| Android | `webView.addJavascriptInterface(bridge, "CorsicaFerriesNative")` avec `@JavascriptInterface public void postMessage(String json)` | `window.CorsicaFerriesNative.postMessage(json)` |
| iOS | `userContentController.add(handler, name: "corsicaferries")` | `window.webkit.messageHandlers.corsicaferries.postMessage(json)` |
| Les deux | — | `CustomEvent('corsicaferries:event')` sur `window` |

Commandes depuis le natif : `evaluateJavascript("window.postMessage({protocol:'corsicaferries',version:1,type:'host:set-reservation',payload:{reservationId:'…'}}, location.origin)")` — l'origine est alors celle du module, donc acceptée.

Points d'attention :

- **Hors connexion** : le service worker fonctionne dans Android WebView ; dans WKWebView il exige les « App-Bound Domains » (iOS 14+). À défaut, embarquer `dist/` dans l'application et charger le module localement.
- **Caméra (QR)** : `BarcodeDetector` n'existe pas partout (absent de Safari/WKWebView). Le module propose alors la saisie ou l'appui sur le plan ; l'application peut aussi scanner nativement puis ouvrir l'URL `…/module/navigation?ship=MSE&at=cabin:7141`.
- Respecter les zones sûres (`env(safe-area-inset-bottom)` est déjà pris en compte par la barre mobile et les panneaux).

## 7. QR codes à bord (proposition)

Format court `FP1:<navire>:D<pont>[:C<cabine repère>]` (ex. `FP1:MSE:D7:C7141`) ou URL du module `…/module/navigation?ship=MSE&at=cabin:7141` (ouvre directement le module depuis l'appareil photo). Une cabine repère absente des plans ou un autre navire sont refusés.

## 8. À valider avec Corsica Ferries

1. Origines exactes du check-in, de l'application et du module (liste blanche, CSP `frame-ancestors`).
2. Mode d'authentification de l'API (cookie de session de même domaine recommandé) et format de l'identifiant transmis.
3. Noms d'événements et comportement attendu de l'étape GWT après `selection:confirmed`.
4. Vérification sur place des positions marquées approximatives dans le modèle des navires (cabines, lieux), et de l'accessibilité des circulations.
5. Convention bâbord / tribord des plans (le module dit « à gauche en regardant vers la proue » en attendant).
6. Droits d'usage des photos de signalétique et des plans dans l'application publique.
