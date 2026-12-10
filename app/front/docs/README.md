# Mega Serena interactif — module de choix de cabine et de repérage à bord

Module web conçu pour s'insérer dans le parcours d'enregistrement Corsica Ferries (étape « Installations ») et dans l'application mobile : le passager **voit où se trouvent les cabines proposées pour sa réservation** — plan 2D officiel ou maquette 3D des ponts —, choisit ses cabines avec un assistant explicable, puis **se repère à bord**.

> Prototype de hackathon, non affilié officiellement à Corsica Ferries. Les plans de pont sont ceux fournis pour le hackathon ; les données de réservation de démonstration sont **fictives** et identifiées comme telles. Aucune réservation réelle n'est créée ni modifiée.

## Démarrage

```bash
npm install
npm run dev:module          # Vite affiche l'URL ; ouvrir <url>/module/
```

Production locale : `npm run build && npm run preview:module` → http://localhost:4173/module/

| Page | Route (chemin ou hash) | Paramètres utiles |
|---|---|---|
| Accueil + scénarios de démo | `/module/` | — |
| Choix de cabine | `/module/booking` · `#/booking` | `reservationId`, `embedded=true`, `mock=conflit\|erreur-reseau\|lent`, `webgl=off` |
| Explorer le navire | `/module/explore` | `ship=MSE` |
| Me repérer à bord | `/module/navigation` | `at=cabin:7141`, `to=cabin:8209` ou `to=service:<id>` |
| Page hôte GWT simulée | `/module/host-demo.html` | — |

Réservations de démonstration : `DEMO-PLAN-001` (42 cabines réelles des plans, attributs fictifs, défaut) et `EXEMPLE-001` (l'exemple d'API officiel du hackathon, dont aucune cabine ne figure sur les plans — le module le montre honnêtement).

## Ce que fait le module

- **Plan 2D** à partir des SVG officiels (non modifiés) : orientation horizontale proue à droite sur grand écran, cadrage de lecture où les numéros sont lisibles, mini-carte, zoom/pincement, clavier (Tab, Entrée, flèches).
- **Vue 3D** des ponts réellement fournis (7, 8, 11) extrudés depuis les mêmes SVG, ponts empilés / éclatés / isolés, transparence des ponts supérieurs, caméra perspective / dessus / profil, rotation et zoom tactiles. Coque **illustrative** signalée comme telle ; ponts sans plan (3, 5, 6, 9, 10) affichés en simple contour « plan non fourni ». Repli 2D automatique sans WebGL.
- **Choix de cabine** : recherche, filtres, sélection multiple limitée au nombre de la réservation, capacité vs passagers, alertes animal / PMR, validation, gestion des erreurs du contrat (400, 404, 409 avec actualisation, réseau).
- **Assistant** : chaque critère donne un verdict justifié ; les critères sans données (calme, proximité des ascenseurs) sont marqués « non évaluable » et ne rapportent aucun point.
- **Exploration** : annuaire des services issu des panneaux photographiés, par pont, sans emplacement inventé.
- **Repérage** : position par QR code (ou saisie / appui sur le plan), destination cabine ou service, indications factuelles. **Aucun itinéraire n'est tracé** : le graphe de circulation n'a pas été fourni.
- **Intégration** : mode `embedded=true` sans en-tête ni pied de page, CSS isolé, événements `postMessage` à origine contrôlée, ponts natifs Android / iOS.
- **Hors connexion** : service worker propre au module + IndexedDB ; disponibilités marquées obsolètes ; jamais de confirmation hors ligne.

## Tests

```bash
npm run test         # node:test (prototype) + Vitest (module)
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
| [data-pipeline.md](data-pipeline.md) | Import des plans, ajout d'un navire |
| [rapport-correspondances-mse.md](rapport-correspondances-mse.md) | Correspondances API ↔ plans (généré) |
| [user-needs.md](user-needs.md) | Synthèse des besoins utilisateurs |
| [demo-scenario.md](demo-scenario.md) | Scénario de démonstration pour le jury |
| [features-status.md](features-status.md) | Fonctions réalisées, simulées, bloquées |
