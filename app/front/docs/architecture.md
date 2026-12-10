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
                        ├─ DeckPlan2D (SVG officiels recomposés)
                        └─ Ship3D (React Three Fiber, chargé à la demande)
   stores : bookingStore (réservation, sélection, confirmation) · viewerStore (pont, 2D/3D, caméra)
   services : api (mock | http) · host/bridge (postMessage + natif) · offline (IndexedDB)
   données : src/data/ships/<code>/ (config, plan.generated.json, services, graphe)
```

## Dossiers

| Dossier | Rôle |
|---|---|
| `src/app` | Amorçage, routage léger (`runtime.ts` : chemin **ou** hash, paramètres d'intégration conservés), contexte, chemins des ressources (`paths.ts`) |
| `src/pages`, `src/features/*` | Pages et fonctionnalités : `booking`, `exploration`, `navigation`, `viewer` |
| `src/components` | Composants visuels partagés (Notice, BottomSheet, en-tête, étapes du check-in, pied de page) — modifiables par le design |
| `src/three` | Construction 3D (`plan3d.ts`) et scène (`Ship3D.tsx`), détection WebGL |
| `src/services/api` | Contrat de l'API, validation, adaptateurs HTTP et simulé, erreurs |
| `src/services/host` | Pont vers la page hôte (iframe) et les WebView natives |
| `src/services/offline` | IndexedDB minimal, instantanés de disponibilités, voyage confirmé |
| `src/stores` | Zustand : `bookingStore`, `viewerStore` |
| `src/data/ships` | Configuration par navire, plan indexé généré, services de la signalétique, graphe de circulation |
| `src/styles` | `tokens.css` (design tokens), `module.css` (composants), `index.css` (Tailwind sans preflight + polices) |
| `src/utils` | Géométrie SVG et rapprochement API ↔ plan, partagés avec le script d'import |
| `scripts` | `import-ship.ts` (pipeline des plans), `generate-demo-reservation.ts` |
| `public/module` | Ressources servies : SVG, photos de signalétique, service worker, page hôte de démonstration |

## Données d'un navire

`ShipConfig` (`src/types/ship.ts`) : code, nom, URL du fond et des plans, viewBox, ponts connus (avec statut `plan` / `sans-plan` et résumé de la signalétique), plages de numéros affichées à bord, espacement 3D, plan indexé (`plan.generated.json` : pour chaque cabine son identifiant, sa boîte, son centre, sa zone et son côté). Ajouter un navire ne demande aucun code de rendu : voir `data-pipeline.md`.

## Visualiseur

### Plan 2D (`DeckPlan2D.tsx`, `svgCompose.ts`, `planGeometry.ts`)

1. Les SVG (fond + pont) sont téléchargés puis **recomposés en mémoire** : identifiants préfixés pour éviter les collisions, motif de hachures pour les cabines non proposées, rotation de 90° si la zone est plus large que haute (proue à droite, comme la signalétique), numéros redressés.
2. Chaque groupe `g[data-name]` indexé devient une cabine interactive : `data-state` (`available`, `selected`, `recommended`, `unavailable`, `neutral`), `role="button"`, `aria-label`, `aria-pressed`, `tabindex` seulement si l'action est possible.
3. Couche de badges (✓ sélection, ★ recommandation, A/B pour le repérage) : l'état n'est jamais porté par la couleur seule.
4. Cadrage : `beamFitScale` remplit la zone avec la largeur du navire (numéros lisibles), centré sur les cabines proposées ; la mini-carte (`PlanMinimap`) montre la partie visible et permet de s'y déplacer. Les fonctions de géométrie sont pures et testées.

### Vue 3D (`plan3d.ts`, `Ship3D.tsx`)

- Les mêmes SVG sont lus avec `SVGLoader` ; chaque cabine indexée est extrudée (hauteur 0,07) et fusionnée en une géométrie, le sol du pont vient du calque `Layer_9`. Échelle 0,01, repère : x = largeur, z = longueur (proue vers −z), y = hauteur.
- Hauteur des ponts : `(pont − pont le plus bas) × deckSpacing3d` (× 2,6 en vue éclatée).
- Coque : extrusion du contour `path6378-7` du fond de plan, **illustrative** (légende explicite). Ponts sans plan : contour + arêtes, aucun aménagement.
- Caméra : la boîte englobante est projetée en perspective et chaque coin doit tenir dans le champ (cadrage exact quel que soit le format d'écran). Rendu à la demande (`frameloop="demand"`), mouvements amortis désactivés si `prefers-reduced-motion`.
- Repli : pas de WebGL, `?webgl=off` ou perte de contexte → plan 2D, toutes fonctions conservées. Description textuelle (`<details>`) toujours disponible.

## Réservation

`bookingStore` orchestre : `load` (GET, instantané IndexedDB, préférences pré-cochées depuis la réservation), `toggle` (limite stricte + message), `confirm` (validation locale dans le même ordre que le serveur, POST, 409 → retrait des cabines perdues et rechargement), `cancel`. Chaque changement émet un événement vers l'hôte.

`useBookingView` dérive l'affichage : cabines filtrées, localisation exacte sur les plans, états visuels par pont, nombre de cabines proposées par pont, cabines non localisées (signalées), recommandations et propositions du conseiller.

### Conseiller cabine (`src/features/booking/advisor`, `src/stores/advisorStore.ts`)

Le choix de cabine est un **parcours en trois écrans** (`BookingPage`) : `questions` (`CabinAdvisor`) → `conseils` (`AdviceView`) → `recap` (`RecapView`), plus `plan` pour le choix libre (`ShipViewer` limité aux ponts proposés, `SelectionBar` « Continuer »). L'écran courant, l'écran de retour et la proposition affichée vivent dans `advisorStore` (remis à zéro si la réservation change).

Agent conversationnel **local** : aucun appel réseau, aucune clé d'API, fonctionne hors connexion. `questions.ts` construit les questions utiles à la réservation, **le type de cabine d'abord** (avec / sans hublot, suite, avec le nombre disponible ; pas posée s'il n'y a qu'un type), puis proximité, animal, accessibilité, mal de mer, une priorité — une seule réponse par question. Il suggère les réponses connues par la réservation, comprend quelques phrases libres par mots-clés (négations comprises : « pas de fauteuil », « sans hublot ») et répète ce qu'il a compris, puis traduit les réponses en critères. `combos.ts` évalue des **combinaisons** de cabines (autant que la réservation en demande) : capacité, type choisi, animal et PMR sont des exigences sur l'ensemble ; une exigence impossible est annoncée, jamais cachée. Énumération exhaustive jusqu'à 60 000 combinaisons, sinon graines gloutonnes. Trois propositions sans cabine commune quand c'est possible.

Un vrai modèle de langage pourrait remplacer la compréhension par mots-clés, mais seulement via le back-end (clé jamais dans le front, réseau absent à bord) : le moteur de critères resterait le même, pour que chaque conseil reste justifié par les données.

### API (`src/services/api`)

| Adaptateur | Quand | Comportement |
|---|---|---|
| `MockCabinApi` | `VITE_API_URL` vide | Contrat exact (codes 400/404/409, ordre de validation), jeux `EXEMPLE-001` et `DEMO-PLAN-001`, scénarios `?mock=` ; `confirmsRealReservation = false` |
| `HttpCabinApi` | `VITE_API_URL` défini | `GET/POST {url}/reservation/:id/cabines`, identifiant validé, réponse vérifiée par garde de type (`validate.ts`), erreurs typées ; réel seulement si `VITE_API_REAL_RESERVATIONS=true` |

### Assistant (`recommendation.ts`) — pondérations

| Critère | Points max | Source | Bloquant |
|---|---|---|---|
| Voyage en famille (capacité) | 2 | API | non |
| Mobilité réduite | 3 | API (`accessiblePMR`) | **oui** |
| Animal | 3 | API (`animauxAcceptes`) | **oui** |
| Cabine extérieure | 2 | API (`type`) ; devient une exigence du conseiller quand un type est choisi à la première question | non |
| Proche des restaurants | 2 | écart de ponts (signalétique) — distance horizontale non évaluable | non |
| Cabines proches entre elles | 2 | distance sur le plan, même pont | non |
| Sensible aux mouvements | 2 | milieu du navire sur le plan + pont le plus bas proposé (indicatif) | non |
| Serrure connectée | 1 | API (`serrureConnectee`) | non |
| Calme | — | **non évaluable** (aucune donnée acoustique) | — |
| Proche des ascenseurs | — | **non évaluable** (ascenseurs absents des plans) | — |

Score affiché = points obtenus / points des seuls critères évaluables. Tri par ratio puis par points.

## Repérage (`src/features/navigation`)

- `positioning.ts` : lecture des QR (`FP1:MSE:D7:C7141` ou URL du module `?ship=MSE&at=cabin:7141`), validation contre les plans, indications factuelles (pont, zone avant/milieu/arrière, côté « en regardant vers la proue », écart de ponts, plage « Cabins » des panneaux).
- `graph.ts` : A* sur un graphe de circulation (`navigation-graph.json`). Pour le Mega Serena le graphe a le statut `manquant` → résultat `graphe-manquant`, aucun tracé. En mode PMR, une arête dont l'accessibilité est inconnue n'est jamais considérée praticable.
- `QrScanner.tsx` : `BarcodeDetector` + caméra quand le navigateur le permet, sinon saisie ou appui sur le plan.

## Intégration et hors connexion

- `bridge.ts` : enveloppe `{ protocol: 'corsicaferries', version: 1, type, payload }`, liste blanche d'origines, validation stricte des commandes, jamais `'*'` comme origine cible. Détail : `integration-gwt-webview.md`.
- `public/module/sw.js` : portée `/module/`, coquille + ressources du navire préchargées, réseau d'abord pour la navigation, cache d'abord pour les fichiers versionnés ; **n'intercepte jamais `/reservation/`** ni les autres origines.
- `snapshots.ts` : dernières disponibilités (24 h max), affichées comme potentiellement obsolètes, confirmation désactivée.

## Accessibilité

Lien d'évitement, titres hiérarchisés, focus visible (anneau mesuré sur le site), cibles ≥ 44 px, `aria-live` sur le compteur et les messages, panneaux mobiles en `role="dialog"` avec piège de focus et Échap, cabines activables au clavier, alternative textuelle à la 3D, `prefers-reduced-motion` respecté, aucun état transmis par la seule couleur.
