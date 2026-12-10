# Modèle 3D du Mega Serena

Modèle Blender du navire, construit à partir du **plan général officiel** (GA Forship / Tekno Consulting, rév. 1 du 11/12/2025, 2 pages). Il est à l'échelle 1:1 en mètres. Ce n'est pas un document officiel de Corsica Ferries.

| Fichier | Contenu |
|---|---|
| `mega-serena.blend` | Scène Blender complète : coque, superstructure, ponts, 476 cabines, équipements, mer, ciel et 4 caméras |
| `mega-serena.glb` | Version web (three.js, 9,9 Mo) sans mer ni ciel. Chaque cabine est un nœud `Cabine_7446` avec ses propriétés dans `userData` ; chaque pont est un nœud `Pont_N` |
| `rendus/` | Vues trois-quarts avant, profil et arrière, plus une vue éclatée des ponts |
| `construire_navire.py` | Génère toute la scène (paramétrique, se relance en quelques secondes) |
| `rendre.py`, `exporter_glb.py` | Rendus Cycles et export GLB |
| `donnees/cabines-ga.json` | Les cabines en mètres : numéro, pont, x, y, largeur, profondeur, source de la position |
| `donnees/zones-ga.json` | Halls d'escalier (orange) et espaces publics (vert) détectés par leur couleur sur le GA |
| `textures/plan-pont-N.jpg` | Le GA découpé pont par pont et calé en mètres, posé en calque sur chaque pont |
| `outils/` | OCR (Apple Vision), conversion en mètres, nettoyage, préparation des textures |

## Régénérer

```bash
B=/Applications/Blender.app/Contents/MacOS/Blender
$B -b --factory-startup --python construire_navire.py -- mega-serena.blend
$B -b mega-serena.blend --python rendre.py -- Cam_trois_quarts_avant rendus/vue.png 100 128
$B -b mega-serena.blend --python rendre.py -- Cam_coupe rendus/eclate.png 100 64 eclate
$B -b mega-serena.blend --python exporter_glb.py -- mega-serena.glb
```

## Repère

- **X** : le long du navire, en mètres depuis le couple 0 (perpendiculaire arrière), positif vers l'avant.
- **Y** : vers bâbord.
- **Z** : depuis la quille.
- La flottaison est à 6,80 m.
- Dans le GLB (glTF, Y vers le haut), l'export fait la conversion.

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
  | `interpole` (entre deux voisines de la même rangée) | 88 | Bonne |
  | `svg-relatif` (déduite du SVG du check-in) | 31 | Moins sûre |

  Contrôle : les boîtes calculées, superposées au plan, recouvrent les cabines dessinées.
- **Largeur des ponts 7 à 11** : 28,5 m mesurés sur le plan, contre 30,30 m de largeur hors membres. La superstructure est donc légèrement en retrait du bordé. **À confirmer avec les coaches.**

## Ce qui est reconstruit (plausible, non mesuré)

- **Formes de carène sous la flottaison** (bulbe, bouchain, voûte) : aucun plan de formes n'a été fourni.
- **Altitudes des ponts 3 et 5** (8,8 m et 14,0 m) : lues sur les étiquettes du profil, pas sur des cotes.
- **Intérieur des cabines** : aménagement type d'une cabine de ferry (2 couchettes, bloc sanitaire, porte côté coursive). Ce n'est pas le mobilier réel de chaque cabine.
- **Ponts 9 et 10** (restaurants, bars, Pullman) : plan officiel en calque, plus les zones colorées. Pas de mobilier en 3D.
- **Zones de garage** (3, 5, 6) : relevées sur l'app officielle, approximatives.
- **Couleurs de la livrée** : le jaune de coque, la carène rouge et les canots orange ne sont pas vérifiés. Le lettrage de la compagnie n'est volontairement pas reproduit.

## Ce que le plan nous apprend

- **Les SVG du check-in sont schématiques**, pas à l'échelle. La cabine 7119, par exemple, y est décalée d'environ 20 m par rapport au plan réel. Pour un choix de cabine fondé sur la distance aux escaliers ou aux services, il faut ce modèle-ci.
- **Les cabines 7201-7212 et 8401-8422 existent bien**, mais elles ne figurent pas dans le SVG du check-in. Elles ne sont donc pas proposées au choix. Les cabines 1109-1114 du pont 11 sont les cabines d'officiers (6 au tableau des capacités).
- **Le tableau des capacités du GA** compte 495 cabines passagers : 219 au pont 7, 180 au pont 8, 42 au pont 11 et 54 au pont 2.
- **Les repères manuscrits 7A à 11F** sont entourés aux paliers d'escalier sur le GA. Il s'agit probablement des emplacements des QR codes « SCAN & GO ». **À confirmer avec les coaches** : ce serait la base exacte du repérage à bord.

Le plan général et les données qui en sont tirées viennent de Corsica Ferries. **Ne pas publier ce dossier sur un dépôt public sans leur accord.**
