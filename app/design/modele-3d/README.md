# Modèle 3D du Mega Serena

Modèle Blender du navire, construit à partir du **plan général officiel** (GA Forship / Tekno Consulting, rév. 1 du 11/12/2025, 2 pages). Il est à l'échelle 1:1 en mètres. Ce n'est pas un document officiel de Corsica Ferries.

| Fichier | Contenu |
|---|---|
| `mega-serena.blend` | Scène Blender complète : coque, superstructure, ponts, 476 cabines, équipements, mer, ciel et 5 caméras |
| `mega-serena.glb` | Export complet (hors git, ~50 Mo), entrée de l'allègement |
| `../../data/navire/mega-serena-accueil.glb` | **Le GLB des apps** (web et mobile, 2,2 Mo) : voir « Intégration three.js » plus bas |
| `rendus/` | Vues trois-quarts avant, profil et arrière, plus une vue éclatée des ponts |
| `construire_navire.py` | Génère toute la scène (paramétrique, se relance en quelques secondes) |
| `rendre.py`, `exporter_glb.py` | Rendus Cycles et export GLB |
| `donnees/cabines-ga.json` | Les cabines en mètres : numéro, pont, x, y, largeur, profondeur, source de la position |
| `donnees/zones-ga.json` | Halls d'escalier (orange) et espaces publics (vert) détectés par leur couleur sur le GA |
| `textures/plan-pont-N.jpg` | Le GA découpé pont par pont et calé en mètres, posé en calque sur chaque pont |
| `textures/livree-*.png`, `tete-maure-cheminee.png` | Livrée de la coque (tribord, bâbord) et tête de Maure de la cheminée, générées par `outils/livree.py` |
| `donnees/semantique-pont-6..9.json` | Salles, mobilier et équipements lus sur le GA tuile par tuile (`outils/fusionner_lectures.py`), sans relecture |
| `outils/` | OCR (Apple Vision), conversion en mètres, nettoyage, préparation des textures |

## Régénérer

```bash
B=/Applications/Blender.app/Contents/MacOS/Blender
$B -b --factory-startup --python construire_navire.py -- mega-serena.blend
$B -b mega-serena.blend --python rendre.py -- Cam_trois_quarts_avant rendus/vue.png 100 128
$B -b mega-serena.blend --python rendre.py -- Cam_coupe rendus/eclate.png 100 64 eclate
$B -b mega-serena.blend --python exporter_glb.py -- mega-serena.glb
node ../../data/outils/alleger_navire.mjs        # → app/data/navire/mega-serena-accueil.glb
```

La livrée se régénère avec `uv run --with pillow python outils/livree.py` (avant `construire_navire.py`).

## Repère

- **X** : le long du navire, en mètres depuis le couple 0 (perpendiculaire arrière), positif vers l'avant.
- **Y** : vers bâbord.
- **Z** : depuis la quille.
- La flottaison est à 6,80 m.
- Dans le GLB (glTF, Y vers le haut), l'export fait la conversion.

## Intégration three.js (`app/data/navire/mega-serena-accueil.glb`)

Un seul fichier pour le choix de cabine web, la WebView et le mobile.
- Taille : 2,2 Mo, environ 525 000 triangles, environ 860 appels de dessin, dont un par cabine.
- Compression meshopt : il faut `GLTFLoader.setMeshoptDecoder(MeshoptDecoder)`.
- Sans normales : utiliser `flatShading`.

- **Repère** : mètres. glTF `x` = X du modèle (vers l'avant), `y` = altitude depuis la quille, `z` = −Y (bâbord vers −z). Un point de l'app (x, y en mètres sur un pont) se place en `(x, altitudePont, −y)`.
- **Arbre** :
  - `Pont_3` … `Pont_12` : `userData.pont`, `altitude_m`, `ecart_eclate_m` (décalage vertical conseillé pour la vue éclatée).
  - Sous chaque pont, des groupes par rôle : `Pont_N_sol`, `_cloisons`, `_cabines`, `_mobilier`, `_equipements`, `_facade`, `_reperes` (nœuds vides des salles, avec nom et emprise).
  - `Coque` : œuvres vives.
- **Cabines** : un nœud `Cabine_<numéro>` par cabine (476 : 232 au pont 7, 197 au pont 8, 47 au pont 11), jamais fusionné. Il est placé au centre du sol de la cabine.
  - `userData` :
    - `numero` (chaîne, comme l'API), `pont`, `exterieure`, `proposee_checkin`, `vitrine` ;
    - `largeur_m`, `profondeur_m`, `surface_m2`, `x_m`, `y_m` (centre dans le repère du modèle) ;
    - `cote_porte`, `source_position`.
  - **Jointure avec le back** : sur `numero`. Les 432 cabines de `back/navire.db` (`GET /reservation/{id}/cabines`) ont toutes leur nœud.
  - La catégorie, la disponibilité et le prix viennent toujours de l'API, jamais du modèle. Les 44 cabines en plus ne sont pas proposées au check-in.
- **Cliquer** :
  - Lancer le rayon sur la liste des nœuds `Cabine_*` seulement : les cloisons ne masquent alors rien, même en vue de dessus.
  - Avant de colorer une cabine (catégorie, sélection), cloner son matériau : il est partagé.
- **Vue de dessus d'un pont** : caméra à la verticale du centre du pont, au-dessus de `altitude + ecart_eclate_m`. Masquer les ponts supérieurs et les façades. Les numéros s'ancrent sur la position monde des nœuds `Cabine_*`.
- **Mobile, AR** : même fichier, même repère que `donnees/cabines-ga.json` et que le modèle du navire `navires/MSE/` (cf-navire/1 : x vers l'avant, y vers bâbord). Une position 2D à bord est (x, y) en mètres sur le pont courant.
- **Si les appels de dessin pèsent sur mobile** : fusionner les sols de cabine d'un pont au chargement (`BatchedMesh`), en gardant les nœuds pour la jointure et les étiquettes.

## Ce qui vient du plan officiel (mesuré)

- **Cartouche** :
  - longueur hors tout 175,48 m, entre perpendiculaires 154,20 m ;
  - largeur hors membres 30,30 m, largeur maximale 30,82 m ;
  - tirant d'eau 6,80 m, tirant d'air 43,00 m ;
  - 39 191 GT.
- **Altitudes des ponts** (inscrites sur le plan) : 6 = 16,50 m, 7 = 19,80 m, 8 = 22,025 m, 9 = 24,75 m, 10 = 27,75 m, 11 = 30,50 m, 12 = 34,15 m.
- **Échelle** : 18,9 px/m sur le scan à 400 dpi. Couples espacés de 0,6 m à l'arrière et à l'avant, 0,7 m au centre. On retrouve bien les 175,5 m hors tout.
- **Profil** : étrave, voûte, superstructure, cheminée (base 40,0 à 62,8 m, sommet à 44 m), mât (vers 119,5 m) et rangées de fenêtres.
- **Cabines des ponts 7, 8 et 11** : numéros lus par OCR sur le GA. Sur 476 cabines :

  | Source de la position | Cabines | Fiabilité |
  |---|---|---|
  | `ocr` (lue sur le plan) | 357 | Sûre |
  | `interpole` (entre deux voisines de la même rangée) | 86 | Bonne |
  | `svg-relatif` (déduite du SVG du check-in) | 33 | Moins sûre |

  8126 et 8127 avaient été prolongées dans l'axe de leur rangée, hors du pont. Sur le plan du check-in, elles forment avec 8125 une rangée transversale : `construire_navire.py` les place à côté de 8125, en `svg-relatif`.

  Contrôle : les boîtes calculées, superposées au plan, recouvrent les cabines dessinées.
- **Largeur des ponts 7 à 11** : 28,5 m mesurés sur le plan, contre 30,30 m de largeur hors membres. La superstructure est donc légèrement en retrait du bordé. **À confirmer avec les coaches.**

## Ce qui est reconstruit (plausible, non mesuré)

- **Formes de carène sous la flottaison** (bulbe, bouchain, voûte) : aucun plan de formes n'a été fourni.
- **Altitudes des ponts 3 et 5** (8,8 m et 14,0 m) : lues sur les étiquettes du profil, pas sur des cotes.
- **Intérieur des cabines** : seules 6 cabines « vitrines » sont meublées (aménagement type : 2 couchettes, bloc sanitaire). Il y en a une extérieure, une intérieure et la plus grande, aux ponts 7 et 8. Les autres n'ont que leur sol et leur porte. Ce n'est pas le mobilier réel.
- **Mobilier des salles** : il est lu sur le GA pour les ponts 6 à 9 (pont 9 en partie). Ailleurs, dans les espaces publics (teinte verte du plan), les petites formes dessinées deviennent tables et chaises, d'après leur forme.
- **Zones de garage** (3, 5, 6) : relevées sur l'app officielle, approximatives.
- **Livrée** (décision du capitaine, 10/12) : les hauteurs viennent des relevés de Mohammed sur des photos du Mega Serena (`front/src/three/livreeReelle.ts`).
  - Coque : carène rouge jusqu'à 7,3 m, filet marine de 8,0 à 8,9 m, jaune jusqu'à 17,2 m.
  - Inscription : entre x = 39,5 et 133,3 m.
  - Cheminée : marine, jaune, puis noire.
  - Le dessin vient des photos libres du Mega Express et du Mega Express Two.
  - La tête de Maure est le fichier officiel (`mobile/assets/marque/`).
  - Le texte est en Georgia Bold, proche du logotype mais pas identique.
  - La place du nom du navire est supposée.

## Ce que le plan nous apprend

- **Les SVG du check-in sont schématiques**, pas à l'échelle. La cabine 7119, par exemple, y est décalée d'environ 20 m par rapport au plan réel. Pour un choix de cabine fondé sur la distance aux escaliers ou aux services, il faut ce modèle-ci.
- **Les cabines 7201-7212 et 8401-8422 existent bien**, mais elles ne figurent pas dans le SVG du check-in. Elles ne sont donc pas proposées au choix. Les cabines 1109-1114 du pont 11 sont les cabines d'officiers (6 au tableau des capacités).
- **Le tableau des capacités du GA** compte 495 cabines passagers : 219 au pont 7, 180 au pont 8, 42 au pont 11 et 54 au pont 2.
- **Les repères manuscrits 7A à 11F** sont entourés aux paliers d'escalier sur le GA. Il s'agit probablement des emplacements des QR codes « SCAN & GO ». **Non confirmé** (le mentor n'a pas l'information, 11/12/2026 : ils ne servent donc pas au recalage) : ce serait la base exacte du repérage à bord.

Le plan général et les données qui en sont tirées viennent de Corsica Ferries. **Ne pas publier ce dossier sur un dépôt public sans leur accord.**
