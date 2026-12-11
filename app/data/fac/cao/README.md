# Relevé CAO du bâtiment de la fac

Le bâtiment de la fac joue le navire dans la démo de guidage (SPEC.md, section 8). Ce dossier contient son relevé CAO, refait à partir des photos des plans d'évacuation, ainsi que la chaîne qui produit le relevé `navires/FAC/sources/batiment-v2.json` (format cf-plan/2, source du modèle cf-navire/1 de la fac) et la maquette `../batiment-v2.glb`.

**Rien n'a été mesuré sur place.** Toutes les longueurs viennent d'une échelle estimée d'après les normes. Les hauteurs d'étage sont estimées elles aussi. Chaque élément du plan porte la source « plan d'évacuation, relevé CAO » et une fiabilité.

La v1 (`batiment.json`, `batiment.glb`, `blender_fac.py`, `releve_fac.py`) est retirée le 11/12 : elle reste dans l'historique git.

## Fichiers

| Fichier | Contenu |
|---|---|
| `batiment-fac.dxf` | Dessin CADCraft, en mètres, avec y vers le nord. Calques par étage : `<NIV>-MURS`, `-PORTES`, `-ESPACES`, `-ESCALIERS`, `-ASCENSEUR`, `-REPERES`, `-COTES` (NIV = RDC, R1, R2). |
| `batiment-fac.scr` | Script CADCraft qui produit le DXF. Il est généré par `../../outils/releve_cao_fac.py`. |
| `fonds/<NIV>-redresse.jpg` | Photos redressées : vue de face, nord en haut. `homographies.json` donne les transformations, `insertion-fonds.json` la position de chaque photo dans le dessin. |
| `rendus/cotes-<NIV>.png` | Rendu CADCraft de chaque étage avec ses cotes (toutes estimées). |
| `rendus/superposition-<NIV>.jpg` | Le dessin superposé sur la photo redressée : murs en rouge, portes en jaune, espaces en vert, escaliers en bleu, ascenseur en magenta, QR en orange. Le graphe de circulation est en bleu foncé et les lieux en violet. |

## Refaire la chaîne

```sh
cd app/data/outils
uv run redresse_fac.py        # photos-plans/*.jpg → cao/fonds/*-redresse.jpg (OpenCV)
python3 releve_cao_fac.py     # relevé (pixels) → cao/batiment-fac.scr
# CADCraft : nouveau dessin métrique, style de cote COTES-M (texte 0,2), exécuter batiment-fac.scr,
#            enregistrer cao/batiment-fac.dxf, puis rendre chaque étage en masquant les calques des autres.
uv run dxf_vers_plan.py       # DXF → navires/FAC/sources/batiment-v2.json (échoue si une liaison traverse un mur)
# puis : réimporter la fac (back/app/navires/importeurs/fac.py), contrôler et publier dans l'atelier
uv run plan_vers_glb.py       # relevé → ../fac/batiment-v2.glb
uv run superpose_fac.py       # contrôle visuel → cao/rendus/superposition-*.jpg
```

## Méthode

1. **Redressement.** On applique l'orientation EXIF (3024 × 4032, portrait). Les segments du plan sont détectés par LSD, puis on estime les deux points de fuite (horizontales et verticales) par moindres carrés robustes. Avec la focale du téléphone (24 mm équivalent), on en déduit une rotation H = K·R·K⁻¹ qui ramène la photo de face. Inclinaisons corrigées : RDC 1,28°, R+1 0,52°, R+2 1,36°.
2. **Recalage des étages.** Les trois étages sont ramenés dans le repère du RDC par une similitude sans rotation. Le rapport d'échelle vient du pas des marches de la galerie extérieure : 20,6 px au RDC, 21,6 px au R+1, 18,8 px au R+2. La translation est calée sur le centre de la cabine d'ascenseur (cercle du plan). Les façades nord, sud et est et la cage de l'escalier B se superposent à 15 px près, soit environ 20 cm.
3. **Relevé.** Les murs (axe et épaisseur), les portes (baie), les espaces (polygones à l'axe des murs), les escaliers, l'ascenseur et les repères QR sont relevés en pixels dans `releve_cao_fac.py`. Les coordonnées sont mesurées sur les photos par profils et traits, pas lues à l'œil. Le mobilier n'est pas relevé.
4. **Dessin CADCraft.** Le script `batiment-fac.scr` crée les calques et dessine les murs, découpés aux portes. Les cotes sont ajoutées : longueur et largeur libres de chaque pièce rectangulaire, du hall et des couloirs, et largeur de chaque baie.
5. **Plan de navigation.** `dxf_vers_plan.py` relit le DXF et rattache chaque étiquette au plus petit polygone qui la contient. Il génère ensuite le graphe de circulation :
   - un nœud de part et d'autre de chaque porte, à 0,5 m du mur ;
   - les nœuds de l'axe médian des couloirs et du hall ;
   - un nœud en retrait de chaque angle rentrant ;
   - les lieux, les paliers et la cabine ;
   - les liaisons de visibilité dans chaque espace ;
   - les liaisons verticales.

   Il **teste chaque liaison contre les murs** (shapely, tolérance de 1 cm) et vérifie que tous les lieux sont joignables depuis l'entrée. Il échoue au moindre défaut.

## Paramètres

| Paramètre | Valeur | Où | Statut |
|---|---|---|---|
| `METRES_PAR_PIXEL` | 0,0136 m par pixel de la photo redressée du RDC | `releve_cao_fac.py` | estimé d'après les normes, ±6 % |
| `ECHELLE_CORRECTION` | 1,0 | `dxf_vers_plan.py` | à régler sans redessiner : cote mesurée / cote du dessin |
| `HAUTEUR_RDC_R1` | 5,0 m | `dxf_vers_plan.py` | estimée : l'escalier hélicoïdal monte toute la hauteur de l'amphi |
| `HAUTEUR_R1_R2` | 3,6 m | `dxf_vers_plan.py` | estimée (hauteur d'étage courante) |
| `DEMI_NIVEAU_R2` | 1,2 m | `dxf_vers_plan.py` | estimée : petite volée de l'escalier A du R+2 (7 marches comptées sur le plan × 17 cm) |
| Marche / giron | 0,17 m / 0,28 m | `dxf_vers_plan.py` | normes d'ERP, sert à la longueur des volées |
| Origine | pixel (230, 720) de la photo redressée du RDC = coin nord-ouest | `releve_cao_fac.py` | convention |

### Échelle : estimation d'après les normes

Aucune cote n'est imprimée sur les plans et aucune mesure n'a été prise sur place. L'échelle est la médiane de six indices, chacun rapporté à une valeur normalisée (pixels de la photo redressée du RDC) :

| Indice | Mesure sur la photo | Norme | m/px |
|---|---|---|---|
| Doubles portes, ouverture dans le mur | 115 à 128 px | 2 UP, baie ≈ 1,60 m pour 1,40 m de passage | 0,0131 |
| Doubles portes, deux vantaux | 2 × 50 à 55 px | 2 UP = 1,40 m | 0,0133 |
| Tables de cours à deux places (R+1) | 97 px au R+1, soit 92 px au RDC | 1,20 à 1,30 m | 0,0135 |
| Giron de l'escalier B (intérieur) | 21,3 px | 28 à 30 cm | 0,0136 |
| Giron de la galerie extérieure | 20,6 px | 28 à 30 cm | 0,0141 |
| Porte simple, vantail | 60 à 65 px | 1 UP = 0,90 m | 0,0145 |

La médiane vaut **0,0136 m/px** et les indices vont de 0,0131 à 0,0145, d'où une **incertitude de l'ordre de ±6 %**. À cette échelle, le bâtiment mesure environ 30 × 26 m au RDC. Ces chiffres restent **à confirmer par une cote mesurée** : une seule longueur mesurée sur place suffit à fixer `ECHELLE_CORRECTION`.

## Ce que le relevé dit du bâtiment

Les données de la démo viennent des réponses du capitaine.

- **Départ (« garage »)** : le hall d'entrée du RDC, au point bleu « Vous êtes ici » près de la façade sud-est. Nœud `rdc-entree`, repère `QR-RDC-ENTREE`.
- **Cabine** : la salle aux tables du R+1, au nord-ouest, à côté des toilettes ouest. Nœud `r1-salle-1`, lieu `lieu-r1-salle-1`, rôle « Cabine 7213 ». La salle du conseil redevient une salle ordinaire.
- **Restaurant** : l'amphithéâtre du RDC (`rdc-amphi`).
- **Ascenseur** : il dessert le RDC, le R+1 et le R+2. Au R+1 la porte s'ouvre au sud. Au R+2 la cabine est au bout est du couloir : en sortant, on longe le couloir vers l'ouest jusqu'à la porte du palier de l'escalier A.
- **Escalier B** (près des toilettes du RDC) : escalier hélicoïdal qui monte toute la hauteur de l'amphi. Il arrive au R+1 dans la zone de la flèche verte d'évacuation, à l'est de l'amphi.
- **Escalier A** (au nord de l'amphi) : escalier en U entre le R+1 et le R+2, retracé le 11/12 d'après le plan et la description du capitaine sur place. La porte du couloir ouvre sur un palier, face à une verrière : derrière, on voit la grande volée, qui descend au R+1. À droite du palier, la petite volée (7 marches) descend vers l'ouest au pied de la salle nord. Elle rejoint le haut de la grande volée. À gauche, le palier se prolonge en passage étroit le long de la verrière et s'ouvre sur la salle sud, de plain-pied. Le couloir, l'ascenseur, les salles nord-est, le palier et la salle sud forment le sous-niveau `R2-haut` (champs `sous_niveau` et `altitude`). La salle nord est un demi-niveau plus bas. Dans le modèle, la liaison « escalier A » enchaîne `r1-escalier-a` → `r2-escalier-a` (grande volée) → `r2-palier-a` (petite volée, avec des marches). **Conséquence : la cabine 8014 (salle sud) est accessible sans marche depuis l'ascenseur ; la salle nord ne l'est pas.**
- **Grand escalier est (ESC-EXT-NE)** : il est extérieur. Il reste dessiné (`escaliers[].exterieur = true`) mais n'entre pas dans le graphe.
- Tout est ouvert : aucune porte n'est verrouillée dans le graphe.

## Fiabilité par étage

**sûr** : lisible sans ambiguïté sur le plan. **déduit** : reconstitué à partir d'indices du plan. **incertain** : hypothèse.

### RDC
- **Sûr** :
  - salle de cours nord, amphithéâtre (scène à l'ouest), couloirs nord et sud, deux blocs de toilettes, hall d'accueil (double hauteur), cabine d'ascenseur ;
  - portes de la salle, de l'amphi, des couloirs vers le hall, de l'ascenseur et des deux portes est du hall ;
  - cage de l'escalier B ;
  - escalier extérieur nord-est.
- **Déduit** : palier de l'escalier B et son ouverture, porte du local. La bande à y ≈ 1930-1986 px est lue comme une poutre ou un bord de dalle, pas comme un mur.
- **Incertain** : les portes d'entrée des toilettes, depuis les couloirs ; le local à l'est des toilettes.

### R+1
- **Sûr** :
  - salle aux tables (nord-ouest), salle nord ;
  - haut de l'amphithéâtre, salle du conseil ;
  - toilettes et espaces d'attente sécurisés (EAS) nord-est et sud-est ;
  - cabine d'ascenseur (porte au sud), cage de l'escalier B.
- **Déduit** :
  - forme du couloir en U ;
  - palier et sas de l'escalier B ;
  - escalier A et sa porte ;
  - porte de la salle aux tables (depuis le couloir, au pied de quelques marches intérieures marquées « incertain »).
- **Incertain** : locaux entre l'amphi et la salle du conseil (sans porte relevée) ; passage ouest, toilettes ouest et local ouest. Aucune porte relevée ne les relie au reste : ils sont hors du graphe. Le passage sous l'ascenseur, entre le couloir nord et le couloir est, ne fait que 0,4 à 0,6 m entre faces de murs au relevé. Il est sans doute plus large en réalité. Le graphe y passe (marge aux murs de 5 cm).

### R+2
- **Sûr** :
  - deux salles de cours séparées par un mur en baïonnette : la salle nord (4 rangées de tables) et la salle sud (6 rangées), qui joue la cabine 8014 ;
  - escalier A en U : grande volée, petite volée, palier, verrière entre le palier et la grande volée ;
  - porte du couloir sur le palier, passage du palier vers la salle sud ;
  - salle du fond, couloir, deux salles nord-est ;
  - porte est de la salle du fond, avec ses marches.
- **Déduit** :
  - cabine d'ascenseur (boîte au bout du couloir, sans le cercle du symbole) ;
  - porte de l'ascenseur à l'ouest ;
  - les deux passages entre la salle nord et l'escalier A (pied de la petite volée, haut de la grande) ;
  - sortie ouest de la salle sud ;
  - hauteur du demi-niveau (marches comptées, hauteur de marche supposée).
- **Incertain** :
  - le bloc sud-est est traité comme un vide sur les étages inférieurs (`vides`, hors espaces) : la porte est de la salle du fond y mène, elle est donc comptée comme une sortie ;
  - la salle du fond n'a aucune porte vers la salle sud sur le plan : elle est isolée du reste (alerte des contrôles). Le bar de démonstration (Lido Beach Bar) est passé dans la salle nord ;
  - l'estrade au nord de la salle nord (7 marches, ESC-NORD-R2) n'est pas modélisée comme un espace ;
  - la sortie ouest de la salle du fond ;
  - les salles nord-est : aucune porte relevée, hors du graphe.

## Contrôles

- **Superpositions** : le dessin et les photos concordent à quelques pixels sur les trois étages (voir `rendus/superposition-*.jpg`).
- **Test des murs** de `dxf_vers_plan.py` : 154 liaisons à plat, **0 traversée de mur**. Tous les lieux sont joignables depuis `rdc-entree`. Huit nœuds isolés sont retirés, ceux du passage ouest du R+1.
- **Tests du front rejoués sur `batiment-v2.json`** : une copie de `front-3d/test/reperage.test.ts` a tourné hors du dépôt, sans rien modifier dans `front-3d/`.
  - **Réussis** : itinéraires entrée → salle du conseil, → amphi et → salle nord-ouest du R+1 sans escalier, et le repérage simulé de ces trajets. Entrée → cabine par l'ascenseur : erreur médiane 1,1 m, erreur finale 1,5 m au plus. Entrée → amphi : erreur médiane 0,5 m. Entrée → salle R+2 par l'ascenseur : erreur médiane 1,2 m.
  - **« Évite les escaliers » vers `r2-salle-1`** : échouait avec le relevé du 10/12, où la salle de cours du R+2 était d'un seul bloc au pied de la volée. Depuis le retracé du 11/12, la salle sud (cabine 8014) est de plain-pied avec le couloir : le trajet par l'ascenseur est sans marche (back et tests du mobile).
  - **Repérage simulé par les escaliers** : il dépasse le seuil de 3 m du test. Erreur médiane : 1,2 m vers la salle du conseil (erreur finale 3,1 m), 3,1 m vers le R+2, 3,7 m vers la salle nord-ouest. En cause, le simulateur du front, qui modélise tout escalier comme deux volées droites avec un demi-tour : l'escalier B est hélicoïdal.

## Pour passer le front sur la v2 (historique : `front-3d/` est retiré, l'app mobile lit déjà la v2)

- Importer `data/fac/batiment-v2.json` au lieu de `batiment.json`. Les champs cf-plan/1 sont tous là ; le type `Plan` attend `format: 'cf-plan/1'`.
- Dans `src/plan/demo-navire.ts`, faire pointer `'cabine-7213'` vers `'lieu-r1-salle-1'` au lieu de `'lieu-r1-salle-conseil'`.
- Les tests qui utilisent `r1-salle-conseil` comme cabine et `r2-salle-1` sans escalier sont à revoir.
- La maquette `batiment-v2.glb` utilise le même repère que `batiment.glb` : X vers l'est, Y vers le haut, Z vers le sud. Elle est centrée sur le milieu du bâtiment, à (17,49 ; 19,60) dans le plan. Elle contient un nœud par espace (nommé par son id), un nœud `murs-<NIV>` par étage et un nœud `escalier-<id>` par cage.

## Note sur les photos

Dans la première version du dossier, `plan-rdc.jpg` et `plan-r2.jpg` étaient inversés. Ils ont été corrigés dans `photos-plans/` : chaque photo porte maintenant le nom de l'étage imprimé dessus (« RDC », « R+1 », « R+2 »).
