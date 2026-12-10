# Rapport de correspondances — Mega Serena (MSE)

> Généré par `scripts/import-ship.ts`. Relancer `npm run import:ship -- MSE` après toute mise à jour des sources.

## Plans analysés

| Pont | Fichier source | viewBox | Cabines indexées | Avec pictogramme hublot | Sans pictogramme | Zones calculées avant/centre/arrière | SHA-256 (12) |
|---|---|---|---|---|---|---|---|
| 7 | `plans/MSE-DECK-7.svg` | 0 0 330 1750 | 218 | 80 | 138 | 73 / 60 / 85 | `586387559653` |
| 8 | `plans/MSE-DECK-8 (2).svg` | 0 0 330 1750 | 172 | 65 | 107 | 82 / 46 / 44 | `720a50514d0a` |
| 11 | `plans/MSE-DECK-11 (2).svg` | 0 0 330 1750 | 42 | 24 | 18 | 0 / 0 / 42 | `f05a04cb3df5` |
| fond | `plans/MSE-Background.svg` | -45 -200 420 2017.9396 | — | — | — | — | `f8735915165a` |

Repère : le plan de pont (viewBox 0 0 330 1750) se superpose au fond (viewBox -45 -200 420 2018) sans transformation supplémentaire ; la proue est en haut (y faible).

Zones : calculées par tiers de la longueur du plan (convention documentée). Les calques d’origine `AV`, `CE1`, `AR` sont conservés dans le champ `layer` mais se chevauchent en longueur (ex. pont 11 : toutes les cabines sont dans `CE1` alors qu’elles sont situées vers l’arrière).

## Anomalies détectées dans les SVG

Aucune : chaque groupe `data-name` numérique contient une forme et un texte identique au numéro.

## Escaliers et ascenseurs

| Pont | Blocs commentés | Tracés « escaliers » commentés | Tracés « lift » commentés | Escaliers actifs | Ascenseurs actifs |
|---|---|---|---|---|---|
| 7 | 7 | 7 | 13 | 0 | 0 |
| 8 | 6 | 7 | 5 | 0 | 0 |
| 11 | 4 | 7 | 1 | 0 | 0 |

Les plans contiennent des tracés nommés `escaliers` et `lift` **uniquement à l’intérieur de commentaires XML** : ils ne sont pas affichés par le moteur GWT et ont manifestement été désactivés.
Ils ne sont donc **pas exploités** (ni dessinés, ni utilisés pour un itinéraire ou le critère « proche des ascenseurs »). S’ils étaient confirmés à jour par Corsica Ferries, ils pourraient amorcer le graphe de navigation (`src/data/ships/<code>/navigation-graph.json`).

## Cohérence avec la signalétique photographiée

- Pont 7 : plage affichée 7101–7466 ; tous les numéros du plan sont dans la plage.
- Pont 8 : plage affichée 8101–8466 ; tous les numéros du plan sont dans la plage.
- Pont 11 : plage affichée 1151–1192 ; tous les numéros du plan sont dans la plage.
- Ponts connus par la signalétique : 3, 5, 6, 7, 8, 9, 10, 11. Ponts avec plan fourni : 7, 8, 11.
- Ponts sans plan : 3, 5, 6, 9, 10 — affichés comme « plan non fourni », jamais reconstruits.

## Rapprochement avec l’exemple d’API

Source : `data-sources/api/exemple-api-cabines (1).json` (données déclarées 100 % fictives par le fichier).

**0 / 5** cabine(s) de l’exemple d’API correspondent exactement (pont + numéro) à une cabine des plans.

| Cabine API | Pont API | Statut | Numéro trouvé sur le plan du pont |
|---|---|---|---|
| 7012 | 7 | Numéro absent du plan de ce pont | — |
| 7023 | 7 | Numéro absent du plan de ce pont | — |
| 8014 | 8 | Numéro absent du plan de ce pont | — |
| 9003 | 9 | Pont sans plan fourni | — |
| 9007 | 9 | Pont sans plan fourni | — |

Conséquence produit : ces cabines restent sélectionnables dans la liste, avec la mention
« emplacement absent des plans fournis ». Elles ne sont jamais positionnées sur un plan.
