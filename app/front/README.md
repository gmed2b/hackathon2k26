# front/ : la web app d'enregistrement (choix de cabine)

Reprise du parcours d'enregistrement en ligne de corsica-ferries.fr, à l'étape où l'on choisit **l'emplacement** de sa cabine, comme on choisit son siège en avion. React 19, TypeScript strict, Vite 6, Three.js, Zustand. Node 22.16 ou ultérieur.

> Prototype de hackathon, non affilié à Corsica Ferries. Les réservations de démonstration sont **fictives** et signalées comme telles. Aucune réservation réelle n'est créée ni modifiée.

## Le parcours

1. **Le mail** (`npm run email -- FAMILLE-001`) : « Votre traversée approche · Choisissez votre cabine ». Le récapitulatif vient du back. Le bouton **Choisir ma cabine** ouvre le choix de cabine de cette réservation.
2. **Étape 1, Votre cabine** (`/module/booking?reservationId=FAMILLE-001`) : bandeau du trajet et prévision de mer, plan du navire de la réservation et, à droite, le **conseiller**, ouvert d'emblée. Le conseiller pose une question à la fois ; à chaque réponse, le plan va sur la cabine conseillée (★). Seules les cabines proposées par le back pour cette réservation sont sélectionnables.
3. **Étape 2, Récapitulatif** : relecture de la réservation (carte d'embarquement) et du choix, puis **Valider** (`POST /reservation/{id}/cabines`).
4. **Étape 3, Confirmation** : affichée comme une **simulation** tant que le back n'est pas déclaré réel (`VITE_API_REAL_RESERVATIONS`).

Intégré dans une page hôte (`embedded=true`), le module n'a ni en-tête ni étapes : un seul écran, le plan et le conseiller côte à côte, puis le récapitulatif.

## Lancer

```bash
npm install
npm run dev            # http://localhost:5173/ → /module/booking ; le back doit tourner sur :8000
```

Sans back : ajouter `?mock` à l'adresse (API simulée en mémoire, données fictives, badge « API simulée · données fictives »). Production locale : `npm run build && npm run preview` → http://localhost:4173/module/. Un build sans `VITE_API_URL` utilise l'API simulée.

## Pages et paramètres

Les routes marchent en chemin (`/module/booking`) ou en hash (`/module/#/booking`, sans réécriture côté serveur). `/` redirige vers `/module/booking`.

| Page | Adresse | Paramètres utiles |
|---|---|---|
| Choix de cabine | `/module/booking` | `reservationId`, `embedded=true`, `mock` ou `mock=conflit\|erreur-reseau\|lent`, `webgl=off`, `ship=` (débogage) |
| Accueil du site et scénarios de démo | `/module/` | — |
| Explorer le navire | `/module/explore` | `ship=MSE` |
| Me repérer à bord | `/module/navigation` | `at=cabin:7141`, `to=cabin:8209` ou `to=service:<id>` |
| Page hôte simulée (iframe + `postMessage`) | `/module/host-demo.html` | — |

Sans `reservationId` : `FAMILLE-001` avec le back, `DEMO-PLAN-001` avec l'API simulée.

## Réservations de démonstration

| Réservation | Navire | Contenu |
|---|---|---|
| `FAMILLE-001`, `PMR-001`, `CHIEN-001`, `SUITE-001` | Mega Serena (`MSE`) | Enregistrées depuis le back (`npm run fixtures`). Numéros réels, attributs (type, capacité, PMR, animaux, serrure) fictifs |
| `DEMO-FAC-001` | la fac de démonstration (`FAC`) | Enregistrée depuis le back ; plan 2D seul, ouvert sur l'étage de la cabine déjà attribuée |
| `DEMO-PLAN-001` | Mega Serena | 42 cabines réelles, attributs tirés au hasard ; réservation par défaut de l'API simulée ; scénario `?mock=conflit` (choisir 7140) |
| `EXEMPLE-001` | — | L'exemple d'API fourni au hackathon, tel quel. Aucune de ses cabines n'est sur les plans : le module le dit |

Avec l'API simulée, une confirmation ne modifie rien. Les fixtures sont dans `src/data/mock/`.

## Ce que fait le module

- **Plan 2D** composé en mémoire à partir du modèle du navire (`GET /flotte/{code}`, format cf-navire/1) : proue à droite sur grand écran, vue d'ensemble puis zoom sur la cabine touchée, mini-carte, pincement, clavier (Tab, Entrée). Seuls les ponts qui ont des cabines proposées sont montrés.
- **Maquette 3D** (seulement le Mega Serena, `src/three/maquettes.ts`) : le navire sur la mer, cabines et lieux épinglés depuis le modèle ; passage 3D ↔ 2D par la tranche du pont. La fac reste en 2D. Sans WebGL ou avec `?webgl=off` : plan 2D, toutes fonctions conservées.
- **Choix** : fiche de la cabine (photo d'illustration du type, emplacement, équipements), recherche par numéro, filtres, liste, sélection limitée au nombre de la réservation, alertes capacité / animal / PMR, erreurs du contrat (400, 404, 409 avec actualisation, réseau).
- **Conseiller** local, sans réseau ni modèle de langage : questions utiles à la réservation (type de cabine, proximité, animal, mal de mer, une priorité), phrases libres comprises par mots-clés, propositions de combinaisons de cabines justifiées critère par critère. Les critères sans données (calme, proximité des ascenseurs) sont « non évaluables ».
- **Prévision de mer** de la traversée (Open-Meteo, sans clé) : état de la mer, vagues, vent. Mer agitée ou pire : la question du mal de mer passe en tête.
- **Explorer** et **Me repérer** : ponts et lieux du modèle (position non vérifiée signalée « approximative ») ; position par QR code, saisie ou appui sur le plan ; indications factuelles (pont, zone, côté).
- **Intégration** : mode `embedded=true`, CSS isolé sous `.fp-root`, événements `postMessage` à origine contrôlée, élément `<cf-navire>` (`public/module/cf-navire.js`). Voir [app/docs/integration.md](../docs/integration.md).
- **Hors connexion** : service worker du module et IndexedDB (modèle du navire, dernières disponibilités marquées obsolètes) ; jamais de confirmation hors ligne.

## Choix techniques

- **Application statique sous `/module/`**, intégrée par iframe ou WebView : elle s'insère dans la page GWT sans la reconstruire.
- **Plan en SVG composé depuis le modèle** plutôt qu'en canvas : accessible (éléments DOM), recolorable en CSS, une seule source pour tous les navires.
- **three.js + React Three Fiber, chargés à la demande** : la page s'affiche sans le bloc 3D (~1 Mo non compressé).
- **Zustand** pour l'état (testable hors React). **`react-zoom-pan-pinch`** pour le zoom 2D.
- **Styles** préfixés `fp-`, tokens CSS, Tailwind v4 sans preflight : aucune fuite vers la page hôte. Montserrat auto-hébergée.
- **API** derrière une interface (`CabinApi`) avec deux adaptateurs, simulé et HTTP, et des gardes de type sur les réponses.
- **Service worker écrit à la main** : il ne met jamais en cache `/reservation/`.
- `framer-motion` figure dans `package.json` mais n'est pas utilisé.

## Tests

Dernière exécution (12/12/2026) : 140 tests unitaires et 26 tests Playwright, tous réussis.

```bash
npm run test           # Vitest : 16 fichiers, 140 tests
npm run test:e2e       # Playwright Chromium sur le build de production (port 4180) : 26 tests ; E2E_SKIP_BUILD=1 réutilise le build
npm run screenshots    # captures 375×812 → 1920×1080 dans artifacts/screenshots/
npm run meteo          # appel réel à Open-Meteo pour une traversée
```

## Configuration

Variables Vite, lues au build (voir `.env.example`) : `VITE_API_URL` (vide : back local `http://127.0.0.1:8000` en `npm run dev`, API simulée après build), `VITE_API_REAL_RESERVATIONS`, `VITE_HOST_ORIGINS`, `VITE_MODULE_ASSETS_URL`. Aucune n'est un secret.

## Documentation

| Document | Contenu |
|---|---|
| [docs/architecture.md](docs/architecture.md) | Dossiers, données des navires, fixtures, visualiseur, conseiller, API, hors connexion |
| [docs/design-audit.md](docs/design-audit.md) | Audit visuel de corsica-ferries.fr et design system du module |
| [../docs/integration.md](../docs/integration.md) | Intégration dans la page GWT, `<cf-navire>`, WebView, protocole `postMessage` |
| [CLAUDE.md](CLAUDE.md) | Règles métier et conventions pour les agents et les développeurs |

## Limites

**Simulé**
- Toute confirmation est une simulation : l'API simulée ne modifie rien, et aucun back n'est déclaré réel (`VITE_API_REAL_RESERVATIONS=false`).
- Les attributs des cabines (type, capacité, PMR, animaux, serrure) sont fictifs ; seuls les numéros et les positions viennent du modèle du navire.
- Le conseiller comprend les phrases libres par mots-clés, pas par un modèle de langage.
- La coque de la vue 3D d'exploration est illustrative, et annoncée comme telle.

**Non fait**
- Aucun itinéraire tracé : le back sait en calculer un (`GET /flotte/{code}/itineraire`), le front ne l'affiche pas.
- Calme et proximité des ascenseurs : non évalués.
- Serrure connectée : information affichée seulement, aucune ouverture.
- Une seule maquette 3D (Mega Serena). La fac n'a qu'un plan 2D.
- Pas de prix, de paiement, d'authentification ni de session Corsica Ferries. Données open data de Corsica non utilisées.
- Le protocole d'intégration (`postMessage`, `<cf-navire>`) est une proposition : Corsica Ferries ne le supporte pas.

**Non testé**
- Navigateurs autres que Chromium (Firefox, Safari, WebView).
- Ponts natifs Android / iOS (`CorsicaFerriesNative`, `webkit.messageHandlers.corsicaferries`) : code présent, jamais essayé sur appareil.
- `<cf-navire>` : aucun test automatique.
- Adaptateur HTTP contre un vrai back de production : testé avec `fetch` simulé et avec le back local de l'équipe seulement.
- Lecture de QR par la caméra (`BarcodeDetector`, absent de Safari) ; sélection d'une cabine en touchant la 3D (vérifiée à la main).
- Disponibilités gardées 24 h hors connexion : pas de test automatique.
- Lecteurs d'écran (NVDA, VoiceOver), audit axe / Lighthouse, performance sur téléphone d'entrée de gamme : non faits. Les tests 3D tournent en WebGL logiciel (SwiftShader).

**À valider**
- Les photos des cabines (page Cabines de corsica-ferries.fr) et le logo officiel : usage limité au hackathon, droits à valider avec Corsica Ferries.
