# Choix techniques

| Sujet | Choix | Pourquoi | Alternative écartée |
|---|---|---|---|
| Socle | React 19 + TypeScript strict + Vite 6 | Écosystème de l'équipe, typage du contrat d'API, build rapide, multi-entrées | Web Components purs : plus d'effort pour un résultat équivalent dans l'iframe |
| Livraison | Application statique servie sous `/module/`, intégrée par iframe / WebView | S'insère dans GWT **sans le reconstruire** ; aucune dépendance au code propriétaire | Widget GWT natif : impose de modifier le moteur existant |
| Plan 2D | **SVG composé en mémoire depuis le modèle du navire** (cf-navire/1, `GET /flotte/{code}`) | Une seule source pour tous les navires, accessible (éléments DOM), recolorable en CSS, position approximative signalée | Canvas : perd l'accessibilité ; SVG embarqués par navire : une copie à maintenir par navire |
| Zoom 2D | `react-zoom-pan-pinch` | Pincement, molette, inertie, API programmable (cadrage, mini-carte) | Implémentation maison : temps de hackathon |
| 3D | three.js + React Three Fiber + drei, **chargés à la demande** | Extrusion des contours du modèle, rendu à la demande, 3D absente du chargement initial | Modèle 3D réaliste : aucune donnée de coque ; serait inventé |
| Coque 3D | Extrusion du contour du fond de plan, marquée « illustrative » | Donne l'échelle sans prétendre à la réalité | Pas de coque : ponts flottants difficiles à lire |
| État | Zustand | Minimal, sans fournisseur, testable hors React (tests du store) | Redux : verbeux ; contexte React seul : re-rendus |
| Styles | CSS propre préfixé `fp-` + tokens + Tailwind v4 **sans preflight** et préfixe `fp:` | **Aucune fuite de style** dans la page hôte ; tokens modifiables par le design | Tailwind avec preflight : reset global incompatible avec l'intégration |
| Police | Montserrat auto-hébergée (OFL), sous-ensemble latin | Identique au site, disponible hors connexion, pas d'appel à un service tiers | Google Fonts : requête tierce, pas hors ligne |
| Icônes | lucide-react | Légères, cohérentes, décoratives (`aria-hidden`) | — |
| Animations | Transitions CSS et interpolation de caméra, coupées par `prefers-reduced-motion` | Suffisant, sans dépendance | Framer Motion : présent dans `package.json` (stack demandée) mais **non utilisé** par le module, pour ne pas alourdir le bundle |
| API | Interface `CabinApi` + adaptateurs `MockCabinApi` / `HttpCabinApi`, gardes de type | Contrat identique en démo et en production ; erreurs typées ; bascule par `VITE_API_URL` | MSW : utile, mais l'adaptateur en mémoire suffit et fonctionne aussi dans les tests du store |
| Hors connexion | Service worker écrit à la main (portée `/module/`) + IndexedDB minimal | Contrôle exact : jamais de cache des appels `/reservation/`, cohabitation avec le service worker du prototype | Workbox : abstraction de plus, risque de capturer l'API |
| Intégration | `postMessage` avec enveloppe versionnée, liste blanche, + ponts natifs | Standard du web, compatible iframe et WebView, sécurisable | Paramètres d'URL de retour : fuite d'informations, pas d'événements |
| Itinéraires | Calculés par le back sur le modèle du navire (`/flotte/{code}/itineraire`), pas encore affichés | Un trajet n'est calculé que sur des passages réels ; jamais de ligne droite à travers les cabines | Trajet « à vol d'oiseau » dessiné : faux et dangereux |
| QR | `BarcodeDetector` si disponible ; format court + URL | Pas de bibliothèque lourde ; l'URL ouvre le module depuis l'appareil photo | Bibliothèque JS de décodage : poids, maintenance |
| Tests | Vitest (logique, store, API, géométrie) + Playwright Chromium (parcours, 3D, hors ligne, intégration, captures) | Couvre le contrat et les parcours réels sur le build de production | — |
| Données | Modèle publié par le back, mis en cache (IndexedDB + ETag) ; fixtures enregistrées pour le mode simulé (`npm run fixtures`) | Même format pour toute la flotte, hors connexion, simulé identique au réel | Copie des plans dans le front : divergence avec l'atelier |

## Points d'attention

- **Taille** : le bloc three.js (~1 Mo non compressé) n'est chargé qu'à l'ouverture de la vue 3D ; la page de choix de cabine s'affiche sans lui.
- **SwiftShader** : les tests 3D tournent avec le rendu WebGL logiciel de Chromium ; la fluidité réelle doit être vérifiée sur des téléphones d'entrée de gamme.
- **Une seule application** : le prototype historique (racine de `src/`, `legacy/`) a été retiré le 10/12 au soir ; il reste dans l'historique git. Une seule configuration Vite (`vite.config.ts`), l'application vit sous `/module/` et `/` y redirige.
