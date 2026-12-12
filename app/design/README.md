# design/

Ce qui a servi à dessiner le navire, les écrans et l'oral. Aucune appli ne charge ces fichiers directement : leurs sorties utiles sont copiées dans `data/`, `navires/`, `front/` ou `mobile/`.

| Dossier | Contenu | Ce qui en sort |
|---|---|---|
| [modele-3d/](modele-3d/README.md) | Modèle Blender du Mega Serena, construit à l'échelle d'après le plan général officiel. Scripts de construction et rendus Cycles | `data/navire/mega-serena-accueil.glb` pour le front et `mobile/assets/modeles/navire-mse.glb` pour le mobile, via `data/outils/alleger_navire.mjs` |
| [plan-navire/](plan-navire/README.md) | Plan vectoriel du Mega Serena pont par pont et sa base `navire-mse.json` (432 cabines, services, garages) | L'étendue des garages (`navires/MSE/sources/reel/garages.json`) et les scripts de `modele-3d/` |
| `maquettes/` | Maquettes des écrans (FigCraft), générées par `generer_maquettes.py` à partir des photos de `maquettes/images/` | Les captures du pitch |
| [pitch/](pitch/README.md) | Le deck web de l'oral (reveal.js), les PDF, les vidéos des démos et les scripts de tournage | L'oral du 11/12 |
