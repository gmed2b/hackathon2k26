# Pipeline de données des plans

## Sources

`data-sources/ships/<CODE>/` contient des **copies à l'identique** des fichiers du hackathon (jamais modifiées) et un `manifest.json` :

```json
{
  "code": "MSE",
  "name": "Mega Serena",
  "background": "plans/MSE-Background.svg",
  "decks": [{ "number": 7, "file": "plans/MSE-DECK-7.svg" }, …],
  "signage": { "knownDecks": [3, 5, 6, 7, 8, 9, 10, 11], "cabinRanges": { "7": [7101, 7466], … } },
  "apiExample": "../../api/exemple-api-cabines (1).json"
}
```

Le cahier des charges annonçait des plans « au format CSV » ; l'archive fournie contient des **SVG**. Le pipeline travaille donc sur les SVG.

## `npm run import:ship -- <CODE>`

`scripts/import-ship.ts` :

1. Lit chaque plan avec un parseur XML, compose les transformations (`translate`, `matrix`) jusqu'à chaque cabine (`src/utils/svgGeometry.ts`, partagé avec l'application).
2. **Indexe une cabine** quand un groupe `g[data-name]` numérique contient une forme et un texte identique au numéro ; relève boîte englobante, centre, calque d'origine, présence du pictogramme hublot.
3. Calcule la **zone** (avant / centre / arrière, par tiers de la longueur) et le **côté** (gauche / axe / droite en regardant vers la proue) — conventions documentées, jamais présentées comme des données Corsica Ferries.
4. Vérifie la cohérence avec la signalétique (plages de numéros affichées à bord).
5. Recense les tracés `escaliers` / `lift` : présents **uniquement en commentaires XML**, donc non exploités.
6. Rapproche l'exemple d'API des plans de façon **stricte** (même pont et même numéro, `src/utils/correspondence.ts`).
7. Écrit :
   - `src/data/ships/<code>/plan.generated.json` (index utilisé par l'application) ;
   - `public/module/ships/<code>/*.svg` (copies servies, renommées `deck-<n>.svg`, `background.svg`) ;
   - `docs/rapport-correspondances-<code>.md` et `artifacts/reports/correspondances-<code>.json` (avec empreintes SHA-256 des sources).

Résultat pour le Mega Serena : 218 cabines (pont 7), 172 (pont 8), 42 (pont 11) ; **0 / 5** cabine de l'exemple d'API ne correspond aux plans (deux sont sur le pont 9, sans plan). Voir `rapport-correspondances-mse.md`.

## Données de démonstration

`npm run generate:demo` produit `src/data/mock/demo-plan-001.json` : 42 cabines **réelles** des plans (numéros et ponts), type déduit du pictogramme hublot, autres attributs et disponibilités **tirés au hasard avec une graine fixe** et déclarés fictifs dans `_description`. Le scénario de conflit 409 (`_simulation.conflitsAuPost`) y est documenté.

## Ajouter un navire de la flotte

1. Copier les SVG dans `data-sources/ships/<CODE>/plans/` et écrire le `manifest.json`.
2. `npm run import:ship -- <CODE>` et relire le rapport (anomalies, correspondances).
3. Créer `src/data/ships/<code>/config.ts` (sur le modèle de `mse/config.ts`) : ponts connus et résumés de la signalétique, `services.ts` (sans coordonnées si elles ne sont pas fournies), `navigation-graph.json` (statut `manquant` tant qu'aucun relevé n'existe).
4. Enregistrer le navire dans `src/data/ships/index.ts`. Le module l'affiche avec `?ship=<CODE>`.

Aucun code de rendu n'est à écrire : le plan 2D, la 3D, la recherche et l'assistant fonctionnent à partir de ces données.

## Graphe de circulation (pour activer les itinéraires)

`navigation-graph.json` : nœuds (couloir, porte de cabine, escalier, ascenseur, service, repère QR) en coordonnées du plan, arêtes avec longueur et `stepFree` (praticable sans marche ; inconnu = non accessible). Il doit être relevé sur place ou fourni par Corsica Ferries ; les tracés commentés des SVG pourraient servir de point de départ **après validation**.
