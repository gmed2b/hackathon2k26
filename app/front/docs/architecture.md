# Architecture du module

## Vue d'ensemble

```
module/index.html ─► src/app/main.tsx ─► <App> (src/app/App.tsx)
                                  │
            runtime (URL : route, embedded, reservationId, ship, webgl)
                                  │
     ┌──────────────┬─────────────┼───────────────┬────────────────┐
  HomePage     BookingPage    ExplorePage    NavigationPage   (en-tête / pied
                   │              │               │            si autonome)
                   └──────── ShipViewer ──────────┘
                        ├─ DeckPlan2D (SVG composé depuis le modèle du navire)
                        └─ ShipModel3D (maquette) · Ship3D (ponts extrudés), chargés à la demande
   stores : bookingStore (réservation, sélection, confirmation) · advisorStore (écran, conversation)
            viewerStore (pont, 2D/3D, caméra) · shipStore (navire compilé) · seaForecastStore (prévision de mer)
   services : api (mock | http) · host/bridge (postMessage + natif) · offline (IndexedDB) · meteoMarine (Open-Meteo)
   navire : services/flotte (GET /flotte/{code}, cache IndexedDB + ETag, fixtures en ?mock)
            → data/ships/compile.ts → stores/shipStore (useShip)
```

## Dossiers

| Dossier | Rôle |
|---|---|
| `src/app` | Amorçage, routage léger (`runtime.ts` : chemin **ou** hash, paramètres d'intégration conservés), contexte, chemins des ressources (`paths.ts`) |
| `src/pages`, `src/features/*` | Pages et fonctionnalités : accueil du site (`HomePage`), `booking` (dont `advisor/`), `exploration`, `navigation`, `viewer` |
| `src/components` | Composants visuels partagés (Notice, BottomSheet, en-têtes, visite des cabines, pied de page) : modifiables par le design |
| `src/three` | Maquette 3D du Mega Serena (`maquette/`, `ShipModel3D.tsx`, `livreeReelle.ts`, liste `maquettes.ts`), ponts extrudés de l'exploration (`plan3d.ts`, `Ship3D.tsx`), détection WebGL |
| `src/services/api` | Contrat de l'API, validation, adaptateurs HTTP et simulé, erreurs |
| `src/services/flotte` | Chargement du modèle du navire (`GET /flotte/{code}` ou fixtures) |
| `src/services/host` | Pont vers la page hôte (iframe) et les WebView natives |
| `src/services/offline` | IndexedDB minimal, instantanés de disponibilités, voyage confirmé |
| `src/services/meteoMarine.ts` | Prévision de mer et de vent de la traversée (Open-Meteo) |
| `src/stores` | Zustand : `bookingStore`, `advisorStore`, `viewerStore`, `shipStore`, `seaForecastStore` |
| `src/data` | Compilation d'un modèle cf-navire/1 (`ships/compile.ts`, `ships/index.ts`), fixtures du mode simulé (`mock/`), photos des types de cabine (`cabinPhotos.ts`) |
| `src/styles` | `tokens.css` (design tokens), `module.css` (composants), `checkin.css`, `parcours.css`, `web.css` (page autonome), `index.css` (Tailwind sans preflight + polices) |
| `src/utils` | Rapprochement strict API ↔ plan |
| `scripts` | `enregistrer-fixtures.ts` (réponses du back pour le mode simulé), `email-enregistrement.ts` (mail « Choisissez votre cabine »), `meteo-traversee.ts` (appel réel à Open-Meteo) |
| `public/module` | Ressources servies : photos de signalétique, service worker, page hôte de démonstration, élément `<cf-navire>` |

## Données d'un navire

Le front ne contient aucun plan à lui. Chaque navire est **un modèle cf-navire/1** (profil IMDF, GeoJSON en mètres), publié par l'atelier et servi par le back. Format et workflow : [app/navires/README.md](../../navires/README.md). Le front ne fait que **lire** ces modèles.

### D'où vient le navire affiché

1. La réservation (`GET /reservation/{id}/cabines`) porte `navireCode` (`MSE`, `FAC`). Sans réservation (exploration, repérage), le navire par défaut est `MSE`. `?ship=<CODE>` force un navire, pour le débogage seulement.
2. `src/services/flotte/index.ts` charge `GET /flotte/{code}` (modèle + catalogue) et vérifie le format. La réponse est gardée dans IndexedDB avec son `ETag` : requête conditionnelle (`If-None-Match`, 304), et repli sur la copie gardée hors connexion. En `?mock`, elle vient des fixtures enregistrées.
3. `compileShip` (`src/data/ships/compile.ts`) la transforme en `ShipConfig` (`src/types/ship.ts`) : repère du plan (proue en haut, 10 unités par mètre), contours des espaces, portes, cabines (numéro, zone avant / milieu / arrière, côté, centre en mètres), ponts (nom, altitude, résumé), plages de numéros ; et en lieux (`OnboardService` : restaurants, bars, toilettes, garages…) avec leur provenance.

Rien n'est inventé : une cabine ou un lieu dont la position n'est ni relevée ni vérifiée dans le modèle est marqué **approximatif**.

### Rapprochement API ↔ plan

Strict : même pont **et** même numéro (`src/utils/correspondence.ts`). Une cabine de la réservation absente du modèle est signalée « hors des plans fournis », jamais placée au jugé. `tests/unit/planData.test.ts` vérifie le rapprochement des réservations enregistrées (FAMILLE-001, PMR-001, CHIEN-001, SUITE-001, DEMO-FAC-001) et de `DEMO-PLAN-001`, et le nombre de cabines du Mega Serena par pont (7 : 218, 8 : 172, 11 : 42).

### Fixtures du mode simulé

`npm run fixtures` (back lancé sur `:8000`, ou `-- --api URL`) enregistre **telles quelles** les réponses du back :

- `src/data/mock/flotte-mse.json`, `src/data/mock/flotte-fac.json` : `GET /flotte/{code}` ;
- `src/data/mock/reservations-enregistrees.json` : `GET /reservation/{id}/cabines` des réservations de démonstration (fictives, signalées par `_description`).

À relancer après chaque publication d'un navire, sur une base fraîchement importée (`cd app/back && uv run python -m app.importation`).

`src/data/mock/demo-plan-001.json` est figé : son générateur a été retiré ; ses numéros figurent tous dans le modèle du Mega Serena (vérifié par les tests). `exemple-api-cabines.json` est l'exemple d'API fourni au hackathon.

### Ajouter un navire

Rien à coder pour l'afficher depuis le back : le publier avec l'atelier. Pour le mode simulé, ajouter son code à `NAVIRES` dans `scripts/enregistrer-fixtures.ts` et à `FIXTURES` dans `src/services/flotte/index.ts`, puis `npm run fixtures`. S'il a une maquette 3D dans le même repère que son modèle, l'ajouter à `src/three/maquettes.ts`.

## Visualiseur

### Plan 2D (`DeckPlan2D.tsx`, `svgCompose.ts`, `planGeometry.ts`)

1. Le SVG est **composé en mémoire** à partir du modèle (`composePlan`) : coque, espaces colorés par type, portes, cabines (numéros ajustés à leur taille), motif de hachures pour les cabines non proposées, rotation de 90° si la zone est plus large que haute (proue à droite), numéros redressés.
2. Chaque groupe `g[data-name]` indexé devient une cabine interactive : `data-state` (`available`, `selected`, `recommended`, `unavailable`, `neutral`), `role="button"`, `aria-label`, `aria-pressed`, `tabindex` seulement si l'action est possible.
3. Couche de badges (✓ sélection, ★ recommandation, A/B pour le repérage) : l'état n'est jamais porté par la couleur seule.
4. Cadrage : `beamFitScale` remplit la zone avec la largeur du navire (numéros lisibles), centré sur les cabines proposées ; la mini-carte (`PlanMinimap`) montre la partie visible et permet de s'y déplacer. Les fonctions de géométrie sont pures et testées.

### Vue 3D (`plan3d.ts`, `Ship3D.tsx`)

- Choix de cabine (`ShipModel3D.tsx`, `MaquetteStage.tsx`) : la maquette du Mega Serena (`three/maquette/`, GLB `app/data/navire/mega-serena-accueil.glb`, livrée de `livreeReelle.ts`), seulement pour les navires listés dans `three/maquettes.ts` ; épingles des cabines et des lieux placées avec les mètres du modèle (même repère que la maquette) ; passage au plan 2D par la tranche du pont.
- Exploration (`plan3d.ts`, `Ship3D.tsx`) : les contours du modèle sont extrudés (cabines hauteur 0,07, sol coloré par type d'espace). Échelle 0,01, repère : x = largeur, z = longueur (proue vers −z), y = hauteur.
- Hauteur des ponts : altitude du modèle (× 2,6 en vue éclatée).
- Coque : extrusion du contour du navire, **illustrative** (légende explicite) ; aucune coque pour un bâtiment.
- Caméra : la boîte englobante est projetée en perspective et chaque coin doit tenir dans le champ (cadrage exact quel que soit le format d'écran). Rendu à la demande (`frameloop="demand"`), mouvements amortis désactivés si `prefers-reduced-motion`.
- Repli : pas de WebGL, `?webgl=off` ou perte de contexte → plan 2D, toutes fonctions conservées. Description textuelle (`<details>`) toujours disponible.

## Réservation

`bookingStore` orchestre : `load` (GET, instantané IndexedDB, préférences pré-cochées depuis la réservation), `toggle` (limite stricte + message), `confirm` (validation locale dans le même ordre que le serveur, POST, 409 → retrait des cabines perdues et rechargement), `cancel`. Chaque changement émet un événement vers l'hôte.

`useBookingView` dérive l'affichage : cabines filtrées, localisation exacte sur les plans, états visuels par pont, nombre de cabines proposées par pont, cabines non localisées (signalées), recommandations et propositions du conseiller.

### Conseiller cabine (`src/features/booking/advisor`, `src/stores/advisorStore.ts`)

Deux écrans (`BookingPage`, état dans `advisorStore`) : `choix` puis `recap`.

- Page autonome : étape 1 `choix`, le plan (`ShipViewer`, ponts proposés seulement, `SelectionBar` « Continuer ») et, à droite, le conseiller (`AdvisorDock` + `CabinAdvisor`), ouvert d'emblée et repliable ; sur téléphone, bouton rond et panneau du bas. Étape 2 `recap` (`RecapView`, `ReservationBand`), étape 3 la confirmation sur le même écran.
- Mode intégré : un seul écran, le plan et le conseiller côte à côte, puis le récapitulatif.

À chaque nouvelle proposition, le plan passe sur le bon pont, se centre sur la cabine conseillée (★) et affiche sa fiche.

Agent **local** : aucun appel réseau, aucune clé d'API, fonctionne hors connexion. `questions.ts` ne pose que les questions utiles à la réservation, une réponse par question : le type de cabine (seulement s'il y en a plusieurs), la proximité (s'il y a plusieurs cabines), l'animal (s'il y en a un), le mal de mer (en tête si la mer prévue est agitée), puis une priorité (restaurants, ouverture par téléphone). Il suggère les réponses connues par la réservation, comprend quelques phrases libres par mots-clés (négations comprises : « sans hublot ») et répète ce qu'il a compris. L'accessibilité PMR n'est pas une question : elle vient de la réservation. `combos.ts` évalue des **combinaisons** de cabines (autant que la réservation en demande) : capacité, type choisi, animal et PMR sont des exigences sur l'ensemble ; une exigence impossible est annoncée, jamais cachée. Énumération exhaustive jusqu'à 60 000 combinaisons, sinon graines gloutonnes. Trois propositions, sans cabine commune quand c'est possible.

Un vrai modèle de langage pourrait remplacer la compréhension par mots-clés, mais seulement via le back-end (clé jamais dans le front, réseau absent à bord) : le moteur de critères resterait le même, pour que chaque conseil reste justifié par les données.

### API (`src/services/api`)

| Adaptateur | Quand | Comportement |
|---|---|---|
| `MockCabinApi` | `?mock`, ou build sans `VITE_API_URL` | Contrat exact (codes 400/404/409, ordre de validation), jeux enregistrés depuis le back (`npm run fixtures`), `EXEMPLE-001` et `DEMO-PLAN-001`, scénarios `?mock=conflit|erreur-reseau|lent` ; `confirmsRealReservation = false` |
| `HttpCabinApi` | `VITE_API_URL` défini, ou `npm run dev` (back local `http://127.0.0.1:8000`) | `GET/POST {url}/reservation/:id/cabines`, identifiant validé, réponse vérifiée par garde de type (`validate.ts`), erreurs typées ; réel seulement si `VITE_API_REAL_RESERVATIONS=true` |

### Assistant (`recommendation.ts`) — pondérations

| Critère | Points max | Source | Bloquant |
|---|---|---|---|
| Voyage en famille (capacité) | 2 | API | non |
| Mobilité réduite | 3 | API (`accessiblePMR`) | **oui** |
| Animal | 3 | API (`animauxAcceptes`) | **oui** |
| Cabine extérieure | 2 | API (`type`) ; devient une exigence du conseiller quand un type est choisi à la première question | non |
| Proche des restaurants | 2 | écart de ponts (modèle du navire) — distance sur le pont non évaluée | non |
| Cabines proches entre elles | 2 | distance sur le plan, même pont | non |
| Sensible aux mouvements | 3 (2 si l'écart à l'axe est inconnu) | milieu du navire dans la longueur, près de l'axe, pont le plus bas proposé (indicatif) | non |
| Serrure connectée | 1 | API (`serrureConnectee`) | non |
| Calme | — | **non évaluable** (aucune donnée acoustique) | — |
| Proche des ascenseurs | — | **non évaluable** (le conseiller ne mesure pas encore cette distance ; les ascenseurs figurent sur le plan) | — |

Score affiché = points obtenus / points des seuls critères évaluables. Tri par ratio puis par points.

## Repérage (`src/features/navigation`)

- `positioning.ts` : lecture des QR (`FP1:MSE:D7:C7141` ou URL du module `?ship=MSE&at=cabin:7141`), validation contre les plans, indications factuelles (pont, zone avant/milieu/arrière, côté « en regardant vers la proue », écart de ponts, plage « Cabins » des panneaux).
- Itinéraire : pas encore affiché (« Itinéraire pas à pas indisponible ») ; le back le calcule sur le modèle (`GET /flotte/{code}/itineraire`), à brancher.
- `QrScanner.tsx` : `BarcodeDetector` + caméra quand le navigateur le permet, sinon saisie ou appui sur le plan.

## Intégration et hors connexion

- `bridge.ts` : enveloppe `{ protocol: 'corsicaferries', version: 1, type, payload }`, liste blanche d'origines, validation stricte des commandes, jamais `'*'` comme origine cible. Détail : [app/docs/integration.md](../../docs/integration.md).
- `public/module/sw.js` : portée `/module/`, coquille + ressources du navire préchargées, réseau d'abord pour la navigation, cache d'abord pour les fichiers versionnés ; **n'intercepte jamais `/reservation/`** ni les autres origines.
- `snapshots.ts` : dernières disponibilités (24 h max), affichées comme potentiellement obsolètes, confirmation désactivée.
- Le service worker n'est enregistré qu'après build (`import.meta.env.PROD`), et pas avec `?nosw`.

## Accessibilité

Lien d'évitement, titres hiérarchisés, focus visible (anneau mesuré sur le site), cibles ≥ 44 px, `aria-live` sur le compteur et les messages, panneaux mobiles en `role="dialog"` avec piège de focus et Échap, cabines activables au clavier, alternative textuelle à la 3D, `prefers-reduced-motion` respecté, aucun état transmis par la seule couleur.
