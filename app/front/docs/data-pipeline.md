# Données des navires

Le front ne contient plus de plan à lui : chaque navire est **un modèle cf-navire/1** (profil IMDF, GeoJSON en mètres), publié par l'atelier et servi par le back. Format et workflow : `app/navires/README.md` (dossier de Mehdi). Le front ne fait que **lire** ces modèles.

## D'où vient le navire affiché

1. La réservation (`GET /reservation/{id}/cabines`) porte `navireCode` (`MSE`, `FAC`…). Sans réservation (exploration, repérage), le navire par défaut est `MSE`. `?ship=<CODE>` force un navire, pour le débogage seulement.
2. `src/services/flotte/index.ts` charge `GET /flotte/{code}` (modèle + catalogue). La réponse est gardée dans IndexedDB avec son `ETag` : requête conditionnelle (`If-None-Match`, 304), et repli sur la copie gardée hors connexion. En `?mock` (sans back), elle vient des fixtures enregistrées (voir plus bas).
3. `src/data/ships/compile.ts` compile le modèle pour l'interface : repère du plan (proue en haut, 10 unités par mètre), contours des espaces, portes, cabines (numéro, zone avant / milieu / arrière, côté bâbord / tribord, centre en mètres), ponts (nom, altitude, résumé), lieux (restaurants, bars, toilettes, garages…) avec leur provenance.

Rien n'est inventé : une cabine dont la position n'est ni relevée ni vérifiée dans le modèle (`cf.source.methode` hors `ocr` / `releve`, `verifie: false`) est marquée **approximative** ; les lieux non vérifiés aussi.

## Rapprochement API ↔ plan

Strict : même pont **et** même numéro (`src/utils/correspondence.ts`). Une cabine de la réservation absente du modèle est signalée « hors des plans fournis », jamais placée au jugé. Les tests `tests/unit/planData.test.ts` vérifient le rapprochement des réservations enregistrées (FAMILLE-001, PMR-001, CHIEN-001, SUITE-001, DEMO-FAC-001) et de `DEMO-PLAN-001`.

## Plan 2D et 3D

- 2D (`svgCompose.ts`) : le SVG est composé à partir du modèle (coque, espaces, portes, cabines, numéros ajustés à la taille de la cabine). Plus aucun fichier SVG n'est embarqué.
- 3D « plans » (`plan3d.ts`) : les mêmes contours extrudés, à l'altitude de chaque pont.
- Maquette 3D (`ShipModel3D.tsx`, navires listés dans `src/three/maquettes.ts`, aujourd'hui le seul Mega Serena) : épingles des cabines et des lieux placées avec les mètres du modèle, même repère que la maquette. Un navire ou bâtiment sans maquette (la fac, `FAC`) reste en 2D, sans bouton 3D.

## Fixtures du mode simulé

`npm run fixtures` (back lancé sur `:8000`, ou `-- --api URL`) enregistre **telles quelles** les réponses du back :

- `src/data/mock/flotte-mse.json`, `src/data/mock/flotte-fac.json` : `GET /flotte/{code}` ;
- `src/data/mock/reservations-enregistrees.json` : `GET /reservation/{id}/cabines` des réservations de démonstration (fictives, signalées par `_description`).

À relancer après chaque publication d'un navire, sur une base fraîchement importée (`cd app/back && uv run python -m app.importation`).

`src/data/mock/demo-plan-001.json` est figé : son générateur, qui lisait les anciens SVG, a été retiré ; ses numéros figurent tous dans le modèle du Mega Serena (vérifié par les tests).

## Ajouter un navire

Côté front, rien à coder : publier le navire avec l'atelier, puis `npm run fixtures` pour le mode simulé (et ajouter son code à la liste des fixtures dans `scripts/enregistrer-fixtures.ts` et `src/services/flotte/index.ts`). S'il a une maquette 3D, l'ajouter à `src/three/maquettes.ts`.

## Itinéraires

Le back sait calculer un itinéraire (`GET /flotte/{code}/itineraire`) ; le front ne l'affiche pas encore. La page de repérage donne des indications factuelles (pont, zone, côté, écart de ponts) et le dit.
