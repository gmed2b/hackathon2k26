# Web app d'enregistrement : consignes pour les agents et les développeurs

Hackathon Corsica Ferries Corsica Ferries. Le navire affiché est celui de la réservation (`navireCode`), lu dans son modèle cf-navire/1 (`GET /flotte/{code}`). **Une seule application** : le choix de cabine à l'enregistrement en ligne (J-7), sur le modèle du site corsica-ferries.fr. Parcours : le mail « Choisissez votre cabine » → le détail de la réservation (bandeau) → le plan 2D / la maquette 3D et le conseiller → la validation.

| Entrée | Fichiers |
|---|---|
| `/` redirige vers `/module/booking` ; l'app vit sous `/module/` → `module/index.html` → `src/app/main.tsx` | `src/app`, `src/features` (booking, viewer, exploration, navigation), `src/components`, `src/three` (dont `three/maquette/`, la maquette 3D reprise de l'ancien `front-3d/`), `src/services`, `src/stores`, `src/styles`, `src/data`, `src/types`, `src/utils`, `src/hooks`, `src/pages`, `public/module/`, `vite.config.ts`, `tests/unit`, `tests/e2e`, `scripts/`, `docs/` |

L'ancien prototype (racine de `src/`, `index.html` historique, `legacy/prototype-v1/`) a été retiré le 10/12 au soir : il reste dans l'historique git.

## Commandes

```bash
npm install
npm run dev               # http://localhost:5173/ → /module/booking (backend local attendu sur :8000, sinon ?mock)
npm run build             # tsc --noEmit + build (dist/)
npm run preview           # sert dist/ sur :4173
npm run test              # tests unitaires (Vitest)
npm run test:e2e          # Playwright Chromium sur le build de production (port 4180)
npm run screenshots       # captures 375×812 → 1920×1080 dans artifacts/screenshots/ (non versionné)
npm run email -- FAMILLE-001   # mail « Choisissez votre cabine » dans artifacts/emails/
npm run fixtures               # enregistre les réponses du back (/flotte/MSE, /flotte/FAC, réservations de démo) pour ?mock
npm run meteo                  # appel réel à Open-Meteo pour une traversée (prévision de mer)
```

`E2E_SKIP_BUILD=1 npm run test:e2e` réutilise le dernier build.

## Règles métier (non négociables)

- **Aucune donnée inventée.** Aucune position hors du modèle du navire, pas d'itinéraire tracé au jugé, pas d'accessibilité PMR supposée. Ce qui manque est affiché comme « non fourni » / « non évaluable ».
- **Rapprochement API ↔ plan strict** : même pont ET même numéro (`src/utils/correspondence.ts`). Jamais d'approximation.
- **Les plans viennent du modèle du navire** (`/flotte/{code}`, dossier `app/navires/` de Mehdi) : le front ne les modifie jamais ; il les compile en mémoire (`src/data/ships/compile.ts`, `svgCompose.ts`, `plan3d.ts`). Une position non vérifiée dans le modèle est affichée « approximative ».
- **Une confirmation du mock ou d'un backend non déclaré réel est une simulation** (`confirmsRealReservation`), affichée comme telle et transmise avec `simulation: true` à l'hôte.
- **Hors connexion : jamais de confirmation**, disponibilités marquées comme potentiellement obsolètes.
- Le module **ne remplace ni le moteur de réservation ni les consignes de sécurité** du navire.
- Données fictives toujours identifiées (`_description`, badge « API simulée · données fictives »).

## Conventions

- TypeScript strict, React 19, composants fonctionnels. État global : Zustand (`src/stores`).
- **CSS isolé** : tout est sous `.fp-root`, classes préfixées `fp-`, Tailwind sans preflight avec le préfixe `fp:`. Aucun style global ne doit fuir vers la page hôte (mode intégré).
- **Design system** : `src/styles/tokens.css` (valeurs mesurées sur corsica-ferries.fr, voir `docs/design-audit.md`) ; composants dans `src/styles/module.css`. Mélissa (design) peut modifier ces deux fichiers et `src/components/` sans toucher à la logique.
- États de cabine jamais signalés par la seule couleur : motif (hachures), pictogramme (✓ ★) et libellé `aria-label`.
- Textes en français, typographie française (espaces insécables, apostrophes ’).
- Nouveau navire : publié par l'atelier, rien à coder ; `npm run fixtures` pour le mode simulé, `src/three/maquettes.ts` s'il a une maquette 3D (voir `docs/architecture.md`, « Ajouter un navire »).
- Ne déclarez jamais un test réussi sans l'avoir exécuté.

## Documentation

- `README.md` : le point d'entrée (parcours, lancer, pages, réservations de démo, tests, configuration, limites).
- `docs/architecture.md` : dossiers, données des navires et fixtures, visualiseur, conseiller, API, hors connexion.
- `docs/design-audit.md` : audit visuel de corsica-ferries.fr et design system.
- `../docs/integration.md` : intégration GWT, `<cf-navire>`, WebView, protocole `postMessage`.

Une limite connue s'écrit dans la section « Limites » du `README.md`.
