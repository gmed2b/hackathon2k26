# FerryPilot — consignes pour les agents et les développeurs

Hackathon Corsica Ferries « Le navire interactif » (Mega Serena). Deux applications cohabitent dans ce dossier :

| Application | Entrée | Fichiers | Propriétaire |
|---|---|---|---|
| **Module « Mega Serena interactif »** (choix de cabine, exploration, repérage) | `/module/` → `module/index.html` → `src/app/main.tsx` | `src/app`, `src/features`, `src/components`, `src/three`, `src/services`, `src/stores`, `src/styles`, `src/data`, `src/types`, `src/utils`, `src/hooks`, `src/pages`, `public/module/`, `vite.module.config.ts`, `tests/unit`, `tests/e2e`, `docs/` | équipe front (Claude Code) |
| **Prototype historique** (check-in `?embed=checkin`, `integration.html`) | `/` → `index.html` → `src/main.tsx` | `src/*.ts(x)` à la racine de `src`, `src/style.css`, `public/sw.js`, `public/ships/`, `public/integration.html`, `vite.config.ts`, `tests/*.test.ts`, `README.md` | autre agent (Codex) |

**Ne modifiez pas les fichiers de l'autre application sans coordination.** `legacy/prototype-v1/` est un instantané en lecture seule.

## Commandes

```bash
npm install
npm run dev:module        # module : http://localhost:5173/module/  (npm run dev = prototype)
npm run build             # tsc --noEmit + build des deux entrées (dist/)
npm run test              # tests du prototype (node:test) + tests unitaires du module (Vitest)
npm run test:e2e          # Playwright Chromium sur le build de production (port 4180)
npm run screenshots       # captures 375×812 → 1920×1080 dans artifacts/screenshots/
npm run import:ship -- MSE   # régénère plan.generated.json, public/module/ships/mse, rapport de correspondances
```

`E2E_SKIP_BUILD=1 npm run test:e2e` réutilise le dernier build.

## Règles métier (non négociables)

- **Aucune donnée inventée.** Pas de coordonnées de service, pas d'ascenseur, pas d'itinéraire, pas d'accessibilité PMR supposée. Ce qui manque est affiché comme « non fourni » / « non évaluable ».
- **Rapprochement API ↔ plan strict** : même pont ET même numéro (`src/utils/correspondence.ts`). Jamais d'approximation.
- **Les SVG originaux ne sont jamais modifiés** : copies à l'identique dans `data-sources/` (sources) et `public/module/ships/` (servies) ; toute adaptation se fait en mémoire (`svgCompose.ts`, `plan3d.ts`).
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
- Nouveau navire : `data-sources/ships/<CODE>/manifest.json` → `npm run import:ship -- <CODE>` → `src/data/ships/<code>/config.ts` → enregistrement dans `src/data/ships/index.ts`.
- Ne déclarez jamais un test réussi sans l'avoir exécuté.

## Documentation

`docs/README.md` (point d'entrée du module), `docs/architecture.md`, `docs/integration-gwt-webview.md`, `docs/design-audit.md`, `docs/technical-choices.md`, `docs/data-pipeline.md`, `docs/user-needs.md`, `docs/demo-scenario.md`, `docs/features-status.md`, `docs/rapport-correspondances-mse.md`.
