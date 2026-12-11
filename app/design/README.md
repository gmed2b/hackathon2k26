# design/

Tout ce qui sert à dessiner le navire et l'interface. Rien ici n'est chargé directement par les applis : les sorties utiles sont copiées dans `data/`, `front/` ou `mobile/`.

| Dossier | Contenu | Sortie utilisée par |
|---|---|---|
| [modele-3d/](modele-3d/README.md) | Modèle Blender du Mega Serena à l'échelle (plan général officiel), scripts de construction, rendus Cycles | `data/navire/mega-serena-accueil.glb` (front) et `mobile/assets/modeles/navire-mse.glb` (mobile), via `data/outils/alleger_navire.mjs` |
| [plan-navire/](plan-navire/README.md) | Plan vectoriel pont par pont, base `navire-mse.json` (432 cabines, services, garages) | (outil `lieux_navire_mse.mjs` retiré le 11/12 : les lieux sont dans `navires/MSE/`) `front/src/three/maquette/navire-mse.ts` |
| `maquettes/` | Maquettes de l'app (FigCraft), générées par `generer_maquettes.py` (le `.figcraft` et les rendus sont versionnés : dépôt privé) | pitch |
| `tableau-blanc/` | Tableau blanc de l'équipe (Excalidraw), servi en local sur :5190 | idéation |
