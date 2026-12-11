# Mega Serena interactif — module de choix de cabine et de repérage à bord

Module web conçu pour s'insérer dans le parcours d'enregistrement Corsica Ferries (étape « Installations ») et dans l'application mobile : le passager **voit où se trouvent les cabines proposées pour sa réservation** — plan 2D officiel ou maquette 3D des ponts —, choisit ses cabines avec un assistant explicable, puis **se repère à bord**.

> Prototype de hackathon, non affilié officiellement à Corsica Ferries. Les plans de pont sont ceux fournis pour le hackathon ; les données de réservation de démonstration sont **fictives** et identifiées comme telles. Aucune réservation réelle n'est créée ni modifiée.

## Démarrage

```bash
npm install
npm run dev          # Vite affiche l'URL ; ouvrir <url>/module/
```

Production locale : `npm run build && npm run preview` → http://localhost:4173/module/

| Page | Route (chemin ou hash) | Paramètres utiles |
|---|---|---|
| Accueil + scénarios de démo | `/module/` | — |
| Choix de cabine | `/module/booking` · `#/booking` | `reservationId`, `embedded=true`, `mock=conflit\|erreur-reseau\|lent`, `webgl=off` |
| Explorer le navire | `/module/explore` | `ship=MSE` (débogage : force un navire) |
| Me repérer à bord | `/module/navigation` | `at=cabin:7141`, `to=cabin:8209` ou `to=service:<id>` |
| Page hôte GWT simulée | `/module/host-demo.html` | — |

Réservations de démonstration : `DEMO-PLAN-001` (42 cabines réelles du Mega Serena, attributs fictifs, défaut en `?mock`), `FAMILLE-001`, `PMR-001`, `CHIEN-001`, `SUITE-001` (Mega Serena) et `DEMO-FAC-001` (la fac de démonstration), enregistrées depuis le back, et `EXEMPLE-001` (l'exemple d'API officiel du hackathon, dont aucune cabine ne figure sur les plans — le module le montre honnêtement). Le navire affiché est celui de la réservation (`navireCode`).

## Ce que fait le module

- **Plan 2D** composé à partir du modèle du navire (`GET /flotte/{code}`, format cf-navire/1) : orientation horizontale proue à droite sur grand écran, cadrage de lecture où les numéros sont lisibles, mini-carte, zoom/pincement, clavier (Tab, Entrée, flèches).
- **Vue 3D** (navires qui ont une maquette, aujourd'hui le Mega Serena) : au choix de cabine, la maquette avec les cabines et les lieux épinglés depuis le modèle ; à l'exploration, les ponts du modèle extrudés à leur altitude, empilés / éclatés / isolés. Coque **illustrative** signalée comme telle. Sans maquette (la fac) ou sans WebGL : plan 2D, toutes fonctions conservées.
- **Choix de cabine** : recherche, filtres, sélection multiple limitée au nombre de la réservation, capacité vs passagers, alertes animal / PMR, validation, gestion des erreurs du contrat (400, 404, 409 avec actualisation, réseau).
- **Assistant** : chaque critère donne un verdict justifié ; les critères sans données (calme, proximité des ascenseurs) sont marqués « non évaluable » et ne rapportent aucun point.
- **Exploration** : ponts et lieux du modèle du navire ; un emplacement non vérifié est signalé « position approximative ».
- **Repérage** : position par QR code (ou saisie / appui sur le plan), destination cabine ou service, indications factuelles. **Aucun itinéraire n'est tracé** par le front pour l'instant (le back sait en calculer : `GET /flotte/{code}/itineraire`).
- **Intégration** : mode `embedded=true` sans en-tête ni pied de page, CSS isolé, événements `postMessage` à origine contrôlée, ponts natifs Android / iOS.
- **Hors connexion** : service worker propre au module + IndexedDB ; disponibilités marquées obsolètes ; jamais de confirmation hors ligne.

## Tests

```bash
npm run test         # Vitest (tests unitaires)
npm run test:e2e     # Playwright Chromium, build de production
npm run screenshots  # artifacts/screenshots/<page>-<largeur>x<hauteur>.png
```

## Configuration

Voir `.env.example` : `VITE_API_URL`, `VITE_API_REAL_RESERVATIONS`, `VITE_HOST_ORIGINS`, `VITE_MODULE_ASSETS_URL`.

## Documentation

| Document | Contenu |
|---|---|
| [architecture.md](architecture.md) | Dossiers, flux de données, visualiseur, API, pont hôte, hors connexion, pondérations de l'assistant |
| [integration-gwt-webview.md](integration-gwt-webview.md) | Intégration dans le moteur GWT, la page Java et les WebView |
| [design-audit.md](design-audit.md) | Audit visuel du site Corsica Ferries et design system |
| [technical-choices.md](technical-choices.md) | Choix techniques et alternatives écartées |
| [data-pipeline.md](data-pipeline.md) | Données des navires (modèle cf-navire/1), fixtures du mode simulé, ajout d'un navire |
| [user-needs.md](user-needs.md) | Synthèse des besoins utilisateurs |
| [demo-scenario.md](demo-scenario.md) | Scénario de démonstration pour le jury |
| [features-status.md](features-status.md) | Fonctions réalisées, simulées, bloquées |
