# Architecture : un seul modèle de données pour toute la flotte

> Rédigé le 11/12/2026 après la discussion avec le mentor. Tout ce qui est dit de notre code a été vérifié dans le dépôt et en faisant tourner le back et le front ensemble ce matin. Les affirmations sur l'état de l'art renvoient à leur source ; ce qui n'a pas pu être confirmé est marqué **(non vérifié)**.

## En bref

1. **Le back et le front dialoguent bien.** Le parcours complet a été vérifié de bout en bout : la réservation est lue, une cabine est choisie sur le plan, le `POST` est validé, et le paquet hors ligne du mobile suit le nouveau choix.
2. **Aujourd'hui, le Mega Serena existe en cinq représentations qui ne se parlent pas**, dans trois repères différents. Ajouter un deuxième navire demanderait de refaire le travail cinq fois. C'est le point soulevé par le mentor, et il a raison.
3. **Proposition** : un **modèle de navire unique**, en mètres dans le repère du chantier naval, inspiré du standard IMDF (Apple, devenu standard OGC). Il décrit les ponts, les espaces, les portes, les escaliers, les lieux et les repères physiques. **Tout le reste en est généré** : le SVG que lit déjà le moteur GWT, la maquette 3D, le graphe d'itinéraire et le paquet hors ligne.
4. **Un atelier de plans** (back-office) permet à l'équipe Corsica Ferries de tenir ce modèle à jour : brouillon, contrôles automatiques, publication versionnée par navire, et gabarits partagés entre navires jumeaux.
5. **À bord, sans GPS**, la position vient de recalages explicites : QR code, plaque de cabine lue par l'appareil photo, point touché sur le plan ou dernière position connue. Entre deux recalages, la marche est suivie le long des coursives. Le QR n'est **pas obligatoire** au départ.

---

## 1. Ce qui tourne aujourd'hui (vérifié le 11/12)

Back (`uv run fastapi dev`) et front (`npm run dev`) lancés ensemble, appels observés dans le navigateur.

| Vérification | Résultat |
|---|---|
| `GET /reservation/{id}/cabines` pour les 5 réservations fictives | 200 pour chacune, toutes sur le Mega Serena (voir tableau ci-dessous) |
| Réservation inconnue | 404 `RESERVATION_INCONNUE` |
| `POST` avec le mauvais nombre de cabines, une cabine en double, une cabine non proposée, un JSON cassé | 400, 400, 409, 400 avec le bon code d'erreur |
| Front ouvert sur `?reservationId=CHIEN-001` | Le plan marque « disponible » les 4 cabines proposées par l'API (7457, 7458, 7459, 7466) et « sélectionnée » la 7459 attribuée par défaut |
| Choix de la 7457 puis « Valider mes cabines » | `POST` → 200, écran « C'est noté : cabine 7457, pont 7 » |
| Relecture côté back | `statut: CONFIRMEE`, cabine 7457 ; le paquet hors ligne du mobile contient la 7457 et 128 itinéraires |
| Paquet avec `If-None-Match` | 304 : le mobile ne retélécharge rien si rien n'a changé |

| Réservation | À choisir | Cabines proposées | Particularité |
|---|---|---|---|
| `FAMILLE-001` | 1 extérieure, 4 places | 49 | persona principal, 8466 par défaut |
| `EXEMPLE-001` | 2 intérieures, 4 places | 60 | l'exemple du contrat du mentor |
| `PMR-001` | 1 intérieure | 4, toutes PMR | |
| `CHIEN-001` | 1 extérieure | 4, toutes « animaux acceptés » | |
| `SUITE-001` | 1 suite | 4 | sans véhicule |

**Le numéro de réservation** arrive par l'URL (`/module/booking?reservationId=…`), comme dans le lien du mail, ou par la page hôte (`postMessage` `host:set-reservation`). Il n'y a pas de champ pour le saisir, et c'est voulu : sur le vrai site, le passager est déjà identifié par sa session. Le back retrouve le navire à partir de la réservation (réservation → traversée → navire). **En revanche, le front ignore le champ `navire` de la réponse** : il affiche toujours le Mega Serena.

**Limites constatées** :
- le front lit les numéros de cabine de l'API mais **pas leurs positions** (`x`, `y`, `largeur`, `hauteur`) : il les retrouve en relisant lui-même les SVG ;
- le front a son propre graphe de navigation pour le Mega Serena, **vide** (0 nœud), et n'appelle jamais `/paquet` ni `/navires/…` ;
- l'en-tête du front affiche encore « PROTOTYPE HACKATHON · NON OFFICIEL » et le titre d'onglet « CorsicaFerries ».

## 2. Comment le Mega Serena est traité aujourd'hui

### 2.1 Cinq représentations du même navire

| # | Où | Source | Repère, unité | Contenu | Qui s'en sert |
|---|---|---|---|---|---|
| 1 | `back/` (SQLite) | 3 SVG du mentor (ponts 7, 8, 11), lieux et escaliers saisis à la main | unités SVG (≈ 10,4 par mètre), proue en haut | 432 cabines en rectangles, 23 lieux et 9 zones de garage en points, 7 escaliers et ascenseurs | API, paquet hors ligne, mobile |
| 2 | `front/` (`import-ship.ts`) | les **mêmes** SVG, relus par un second programme | unités SVG | index des cabines, zones, plages de numéros | plan 2D du choix de cabine |
| 3 | `front/` (maquette 3D) | `design/modele-3d/donnees/cabines-ga.json` + lieux convertis par une transformation affine (écart RMS 2,7 m) | mètres, repère du plan général du chantier | 476 cabines en épingles, pas de mesh par cabine | vue 3D du choix de cabine |
| 4 | `design/modele-3d/` (Blender) | plan général (GA) du chantier, lu par OCR et détection de traits | mètres, repère du chantier | coque, ponts, murs, portes, salles, mobilier | rendu, GLB des apps |
| 5 | `data/fac/batiment-v2.json` | plans d'évacuation de la fac, relevé CAO | mètres | niveaux, espaces en polygones, murs, portes, escaliers, repères QR, graphe | guidage et AR du mobile (démo) |

Ce qui ressort :
- **deux programmes lisent les mêmes SVG** (Python dans le back, TypeScript dans le front), avec leurs propres règles ;
- **les SVG ne couvrent que 3 ponts sur 9**, alors que le plan général du chantier couvre tous les ponts (476 cabines contre 432) ;
- **le format le plus riche est celui de la fac** (`cf-plan/2`) : polygones, murs, portes, repères avec position, unités en mètres. C'est presque le schéma qu'il faut, mais il n'est utilisé que pour la démo.

### 2.2 Comment une cabine est rapprochée

- **Côté back** : chaque groupe SVG `<g data-name="7457">` dont le nom fait 3 à 5 chiffres est une cabine. Sa position est la boîte englobante de sa première forme après transformations. Le pont vient du nom du fichier (`MSE-DECK-7.svg`), la section (avant, centre, arrière) de l'identifiant du groupe parent (`AV`, `CE1`, `AR`). Le type (intérieure, extérieure, suite) est **deviné** d'après la surface et la forme, puis remplacé par les attributs fictifs.
- **Côté front, 2D** : le même `data-name`, retenu seulement si le numéro est dans l'index généré **et** sur le même pont que dans la réponse de l'API (rapprochement strict, `utils/correspondence.ts`).
- **Côté front, 3D** : une table `pont:numero` → coordonnées en mètres, tirée du plan général. Une cabine absente de la table est signalée « absente de la maquette ».

### 2.3 Les positions des pièces, cabines et lieux

| Élément | Géré ? | Comment |
|---|---|---|
| Cabines | Oui, ponts 7, 8, 11 | rectangle (boîte englobante), pas la forme réelle, pas la porte |
| Restaurants, bars, boutique, chenil, information… | En partie | **un point** par lieu, sans emprise, position estimée d'après le plan de l'app officielle |
| Garages | En partie | un point et une étendue en longueur par zone (5C-5D…) |
| Escaliers et ascenseurs | En partie | **un seul point pour tous les ponts desservis**, couleur et pictogramme réels (bleu hippocampe, rouge étoile de mer, vert poisson) |
| Coursives | Non | l'espace où l'on marche est *déduit* : le rectangle des cabines du pont, moins les cabines. Pas de murs, pas de portes |
| Ponts 3, 5, 6, 9, 10 | Non | pas de plan : on relie les lieux en ligne droite |

### 2.4 Pourquoi ça ne tient pas pour toute la flotte (10 navires fin 2026)

1. **L'import ne connaît qu'un navire** : un seul `navire.json`, des fichiers de lieux et de garages sans code de navire ; le plan d'un autre navire serait importé sous le code MSE.
2. **Des constantes propres au Mega Serena sont dispersées** dans le code : échelle 10,4, seuil de surface des suites, règles des cabines « chien » (74xx), couleurs des garages, nom des fichiers, GLB importé en dur, liste des SVG du service worker.
3. **Le repère est implicite** : on suppose un SVG de 330 × 1750 commençant à 0,0 avec la proue en haut ; le pont 11 a besoin d'une correction à la main.
4. **La géométrie de marche est devinée**, donc les distances et les consignes ne sont pas fiables.
5. **Rien n'est versionné** : l'import efface toute la base (y compris les choix des passagers), et un navire qui sort de chantier avec 20 cabines de plus n'a pas d'historique.

## 3. La proposition : le modèle de navire

### 3.1 Le principe

> **Une seule source, éditée par des humains ; tout le reste est compilé.**

```
                 ┌──────────────────────────────────────────┐
 Plans chantier  │        MODÈLE DE NAVIRE (source)         │  Référentiel cabines
 (GA PDF/DWG,  ─▶│  navire · ponts · espaces · portes ·     │◀─ du système de
 SVG GWT, IFC)   │  liaisons · lieux · repères · zones      │   réservation
   import assisté│  mètres, repère du chantier, versionné   │   (numéros, catégories)
                 └───────────────┬──────────────────────────┘
                                 │ publication d'une version
        ┌──────────────┬─────────┼──────────────┬────────────────┐
        ▼              ▼         ▼              ▼                ▼
   SVG par pont    GeoJSON    glTF 3D       Graphe de        Paquet hors ligne
   (data-name =    (web,      (nœud =       navigation       (mobile, ETag,
   numéro : le     plan 2D)   identifiant)  (portes,         par navire et
   moteur GWT le                            escaliers, PMR)  par version)
   lit tel quel)
```

Trois natures de données, trois propriétaires, jamais mélangées :

| Nature | Exemples | Propriétaire | Change |
|---|---|---|---|
| **Géométrie** | contour d'une cabine, porte, escalier, coursive | équipe des plans (atelier) | à chaque arrêt technique |
| **Catalogue** | catégorie, capacité, hublot, PMR, animaux, serrure Salto, horaires d'un bar | référentiel de la compagnie | à chaque saison |
| **Disponibilité** | cabine libre, réservée, attribuée | moteur de réservation | à chaque minute, **jamais stockée chez nous** (consigne du défi) |

Le lien entre les trois est la **clé `(navire, numéro de cabine)`**, celle qui figure déjà dans le `data-name` des SVG du moteur GWT et dans le contrat d'API.

### 3.2 Pourquoi s'inspirer d'IMDF

[IMDF](https://docs.ogc.org/cs/20-094/) (Indoor Mapping Data Format) est le format d'Apple pour les plans intérieurs, devenu standard communautaire OGC en 2021, porté par Apple, Autodesk, Esri, Google, Ordnance Survey et Safe Software ([OGC](https://www.ogc.org/standards/indoor-mapping-data-format/)). Son découpage se transpose directement à un navire :

| IMDF | Navire | Exemples |
|---|---|---|
| `venue` | navire | Mega Serena, code MSE |
| `level` | pont | pont 7, altitude 19,8 m (`back/data/reel/ponts.json`) |
| `unit` | espace | cabine 7457, coursive tribord, hall de l'escalier rouge, restaurant, garage 5 |
| `opening` | porte | porte de la cabine 7457, porte coupe-feu |
| `relationship` (traversal) | liaison verticale | escalier rouge, ponts 3 à 11 |
| `amenity` | lieu, service | bar, boutique, chenil, défibrillateur, réception |
| *(extension)* | repère physique | QR « Scan & Go », panneau « Vous êtes ici », plaque de numéro. Attention : l'`anchor` d'IMDF n'est **pas** un repère physique, c'est le point d'ancrage d'une adresse ou d'un occupant. IMDF n'a pas de type pour un repère de localisation : il faut une extension |
| `section` | zone | zone de garage 5C-5D, tranche verticale avant, milieu, arrière |

Ce qu'on **adapte** :
- **Repère local en mètres, pas WGS84.** IMDF est en coordonnées GPS ; un navire bouge, et une position dans le navire n'a de sens que dans **le repère du navire**. On reprend la convention du chantier, celle du plan général : `x` le long du navire depuis la perpendiculaire arrière, positif vers l'avant ; `y` depuis l'axe ; `z` l'altitude du pont au-dessus de la ligne de base. Notre maquette 3D est déjà dans ce repère. Les équipages parlent aussi en **numéros de couple** : on peut les afficher dans l'atelier.
- **Le graphe de navigation** n'est pas édité : il est calculé à partir des espaces et des portes, dans l'esprit d'[IndoorGML 2.0](https://docs.ogc.org/is/22-045r5/22-045r5.html) (standard OGC publié en 2025 : cellules d'espace reliées par des liens de connectivité).
- **Des attributs propres au métier** : accès réservé à l'équipage, horaires, sans marche (PMR), couleur et pictogramme de la signalétique.

Autres formats regardés :

| Format | Verdict |
|---|---|
| **IFC / BIM** (`IfcSpace`) | Bon format d'**entrée** quand le chantier l'exporte (AVEVA Hull & Outfitting exporte en IFC, DXF, DGN : [AVEVA](https://docs.aveva.com/bundle/hull-and-outfitting/page/1097299.html)). Mauvais format de travail : les `IfcSpace` sont souvent incomplets ou de géométrie invalide ([TU Delft](https://repository.tudelft.nl/record/uuid:012b76ed-1f90-4964-aec2-00aef2caae3e)). Pour une flotte de navires anciens, on n'aura probablement que des GA en PDF ou DWG **(non vérifié)** |
| **OSM Simple Indoor Tagging** | Proche d'IMDF, très ouvert, mais pensé pour la saisie collaborative ([wiki OSM](https://wiki.openstreetmap.org/wiki/Simple_Indoor_Tagging)) |
| **glTF 2.0 + `EXT_structural_metadata`** | Bon format de **sortie 3D** : chaque nœud porte l'identifiant de l'espace, et les propriétés se décrivent par un schéma partagé ([spécification](https://github.com/KhronosGroup/glTF/blob/756893d30d02b22f54ddef08aafa9d2e98de145d/extensions/2.0/Vendor/EXT_structural_metadata/README.md)). C'est une extension Cesium, pas ratifiée par Khronos |
| **Mapbox indoor, Google Indoor Maps** | Hébergés chez un tiers, en WGS84, fonctions expérimentales ([Mapbox](https://docs.mapbox.com/help/dive-deeper/indoor-mapping/)) |

### 3.3 Le schéma (version 1)

Format d'échange : un dossier par navire et par version, en JSON validé par un **JSON Schema** (lisible, versionnable dans git pendant le hackathon) ; en production, PostgreSQL + PostGIS pour les contrôles géométriques.

```
flotte/
  MSE/
    navire.json            identité, repère, gabarit hérité, version publiée
    ponts.json             numéro, nom, altitude, usage, calque de fond calé
    espaces.geojson        polygones : cabine, coursive, hall, escalier, ascenseur,
                           restaurant, garage, pont extérieur, zone équipage…
    portes.geojson         segments entre deux espaces : largeur, sans marche, accès
    liaisons.json          escaliers et ascenseurs : ponts desservis, emprise
                           par pont, couleur, pictogramme, sans marche
    lieux.json             services rattachés à un espace : catégorie, horaires
    reperes.json           QR, panneaux, plaques : position, orientation, hauteur, contenu
    zones.json             zones de garage, tranches avant/milieu/arrière
  catalogue/MSE-cabines.json   catégorie, capacité, hublot, PMR, animaux, Salto
```

Une cabine dans `espaces.geojson` (position réelle de la 7457 dans `design/modele-3d/donnees/cabines-ga.json`) :

```json
{
  "type": "Feature",
  "id": "MSE:cabine:7457",
  "properties": {
    "categorie": "cabine",
    "numero": "7457",
    "pont": 7,
    "porte": "MSE:porte:7457",
    "source": { "document": "GA rév. 1 du 11/12/2025", "methode": "interpolée", "verifie": false }
  },
  "geometry": { "type": "Polygon", "coordinates": [[[-8.48, 4.6], [-6.17, 4.6], [-6.17, 7.35], [-8.48, 7.35], [-8.48, 4.6]]] }
}
```

Un repère dans `reperes.json` (valeurs d'exemple : les affiches du navire ne sont pas relevées) :

```json
{
  "id": "MSE:repere:QR-P8-ESC-ROUGE",
  "type": "qr",
  "pont": 8,
  "position": [61.2, 0.0, 1.5],
  "orientation": 90,
  "espace": "MSE:hall:escalier-rouge:8",
  "contenu": "cfnav://MSE/repere/QR-P8-ESC-ROUGE"
}
```

Règles :
- **Identifiants stables et lisibles** (`MSE:cabine:7457`) : ils survivent aux refontes du dessin, et c'est par eux que se font tous les liens (SVG, 3D, catalogue, réservation, QR).
- **Chaque donnée dit d'où elle vient** (`source`, `verifie`). On garde la règle du dépôt : pas de faux, ce qui est estimé est dit.
- **Héritage entre navires jumeaux** : `navire.json` peut déclarer un gabarit ; le navire ne stocke que ses différences.

### 3.4 Ce qui est généré à chaque publication

| Sortie | Pour qui | Pourquoi c'est important |
|---|---|---|
| **SVG par pont**, avec `data-name` = numéro | moteur GWT actuel | le site de réservation continue de marcher **sans rien reconstruire** (contrainte du défi) |
| GeoJSON ou SVG enrichi | plan 2D du web et du mobile | une seule source pour les deux applis |
| glTF par navire, nœuds nommés par identifiant | vue 3D | extrusion automatique des espaces ; un modèle détaillé (Blender) peut s'y ajouter s'il garde les mêmes identifiants |
| Graphe de navigation, version normale et PMR | itinéraires | calculé à partir des vraies portes et coursives, plus deviné |
| Paquet hors ligne par navire et par version (ETag) | mobile | le téléphone ne télécharge que ce qui a changé |
| Affiches QR en PDF | équipage | imprimées depuis la liste des repères |
| Rapport de contrôle | atelier | voir ci-dessous |

### 3.5 L'atelier de plans (back-office)

Inspiré de [Mappedin](https://www.mappedin.com/resources/blog/product-101-draft-publish-mode/) (brouillon, publication programmée, droits de publication séparés) et de [MapsIndoors](https://docs.mapsindoors.com/products/cms/data-concepts) (hiérarchie site, bâtiment, étage, lieu ; import en masse par API). Ni l'un ni l'autre ne décrit d'historique numéroté : on l'ajoute.

1. **Importer** : déposer le GA (PDF, DWG, SVG ou IFC) d'un pont, le caler par deux points connus. La détection automatique propose murs, portes et numéros de cabine : **c'est ce que fait déjà notre chaîne `design/modele-3d`** (357 cabines lues par OCR sur 476).
2. **Corriger** : valider ou retoucher les polygones, placer les lieux, les escaliers et les QR.
3. **Contrôler automatiquement** avant publication :
   - chaque cabine du référentiel de réservation existe sur le plan, et l'inverse ;
   - aucun polygone ne se chevauche ; chaque porte relie deux espaces ;
   - le graphe est connexe ; chaque cabine PMR a un trajet sans marche vers son garage, le restaurant et le point de rassemblement ;
   - chaque QR a une position et une orientation.
4. **Prévisualiser** en 2D, en 3D et sur un itinéraire.
5. **Publier** une version immuable (`MSE v14`) ; les paquets et les SVG sont régénérés, les apps se mettent à jour par ETag.
6. **Gérer au quotidien depuis le bord** (rôle commissaire) : bar fermé, ascenseur en panne. Ce sont des **surcharges temporaires** qui recalculent les itinéraires sans toucher au plan.

### 3.6 Comment on y va

| Étape | Quoi | Quand |
|---|---|---|
| 1 | Écrire le JSON Schema et convertir le Mega Serena (GA en mètres + SVG du mentor + lieux et escaliers déjà sourcés) | hackathon |
| 2 | Brancher le back sur ce dossier (un dossier par navire) ; générer depuis lui le SVG et le paquet | hackathon si le temps le permet, sinon démontré sur un pont |
| 3 | Faire lire au front la configuration du navire depuis l'API au lieu du code (`/navires/{code}/paquet`) | après |
| 4 | Ajouter un deuxième navire : la **fac**, déjà en mètres avec murs, portes et QR, prouve que le schéma n'est pas propre au Mega Serena | démonstrable vite |
| 5 | L'atelier de plans | après le hackathon |

## 4. Guider à bord, d'un point A à un point B

### 4.1 Ce qu'on a déjà

- **Itinéraire** : A* sur le graphe du plan, mode PMR (arêtes à marches exclues), pénalité sur l'ascenseur hors PMR.
- **Consignes** : sens (« tournez à droite », seuils à 30°, 60°, 150°), distance arrondie (au mètre sous 10 m, à 5 m sous 50 m), changement de pont (« Prenez l'ascenseur jusqu'au pont 7 »), comptage des portes (« Cabine 7213 : 3e porte à droite »), lecture à voix haute et vibration différente à gauche et à droite.
- **Suivi** : arrivée à moins de 1,5 m, « Faites demi-tour » au-delà de 3 m, recalcul au-delà de 5 m d'écart.
- **Localisation (AR, fac uniquement)** : filtre particulaire de 1 000 particules qui recale ARKit sur le plan, murs en contrainte dure, QR lus par Vision, estime à pied en repli, changement d'étage validé par la hauteur ARKit et le baromètre. **Testé en simulation seulement**, jamais sur iPhone.
- **Sur le navire**, le graphe est un brouillon (positions estimées) et l'écran « Naviguer » ne reçoit **aucun capteur** : position par étapes manuelles, QR ou simulation.

### 4.2 Trois modes d'affichage, une seule position

| Mode | Pour qui, quand | Inspiration |
|---|---|---|
| **Simplifié (liste d'étapes)** : « Escalier rouge → pont 8 → coursive côté mer → 3e porte à droite » | par défaut ; marche même sans position ; lisible au lecteur d'écran | les consignes à repères sont nettement préférées par les usagers ([Springer](https://link.springer.com/article/10.1007/s10708-016-9703-5)) et un seul repère par consigne suffit sur un petit écran ([arXiv](https://arxiv.org/pdf/1904.01694)) |
| **Plan** : pont en 2D, trajet, point bleu avec cercle d'incertitude | pour se situer, choisir où aller | Google Maps : cercle d'incertitude, faisceau de cap, point gris pour la dernière position connue ([Google](https://support.google.com/maps/answer/2839911)). Les avis sur MSC for Me réclament un plan classique ([App Store](https://apps.apple.com/gb/app/msc-for-me/id1221939391)) |
| **AR** : flèches au sol, mât de destination | courtes séquences, aux bifurcations et dans les grands halls | Google Live View en intérieur (aéroports, gares, centres commerciaux : [Google](https://blog.google/intl/en-au/products/explore-get-answers/indoor-live-view-sydney-airport/)) |

Règles de rédaction des consignes, à garder :
- **un repère par consigne**, pris dans la signalétique réelle du navire : couleur et animal de l'escalier, nom du bar, plage de numéros de cabines ;
- **chaque changement de pont est une étape à part** ;
- **le mètre seulement en complément** (« 3e porte à droite » plutôt que « 12 m ») ;
- éviter bâbord et tribord, inconnus de beaucoup de passagers : « côté mer », « vers l'avant du navire », ou la couleur de l'escalier.

### 4.3 Comment les pionniers font l'AR, et pourquoi on ne peut pas copier

- **Google Live View** reconnaît où l'on est en comparant l'image de la caméra à des dizaines de milliards d'images Street View ([Google](https://blog.google/products/maps/redefining-what-map-can-be-new-information-and-ai/)). L'API publique (ARCore Geospatial) n'est précise que là où Street View existe ([Google](https://developers.google.com/ar/develop/geospatial)). La façon dont Google localise en intérieur n'est pas publiée.
- **Apple** fait de même avec ses propres images de cartes, en extérieur, dans les villes couvertes, avec le réseau ([Apple](https://developer.apple.com/documentation/arkit/tracking-geographic-locations-in-ar.md)).
- **Immersal** ou **Niantic** permettent de scanner un lieu privé et de s'y localiser, parfois hors ligne ([Immersal](https://docs.zap.works/mattercraft/vps/immersal/), [Niantic](https://nianticspatial.com/docs/nsdk/how-to/vps/tooling/create_vps_activated_location/)). Il faudrait scanner chaque navire, et des coursives toutes identiques sont un cas difficile **(non vérifié)**.
- **Les croisiéristes** qui guident vraiment posent une infrastructure : MSC annonce environ 3 000 balises Bluetooth par navire pour une précision d'environ 5 m ([MSC](https://www.msccruises.com/on-board/internet-and-apps/msc-for-me), [Seatrade](https://www.seatrade-cruise.com/hotel-operations-entertainment/msc-cruises-launches-new-digital-guest-experience-programme-msc-for-me)). Carnival et Royal Caribbean montrent surtout des plans de pont.

**Conclusion** : la localisation visuelle des géants repose sur des images d'extérieur qui ne couvriront jamais l'intérieur d'un ferry. Ce qu'on reprend d'eux, c'est l'**interface** (cercle d'incertitude, point gris, position collée au trajet, peu de recalculs) et l'idée de **reconnaître ce que voit la caméra**, appliquée à ce qu'un navire a en abondance : des numéros.

### 4.4 Se localiser sans GPS

Le GPS ne passe pas dans une coque en acier, et même s'il passait, il donnerait la position du navire en mer, pas celle du passager dans le navire. Il faut un repère propre au navire.

| Source | Précision | Coût | Verdict |
|---|---|---|---|
| **QR code** posé aux paliers, au garage, à la réception | exacte au scan (position, et cap si l'orientation de l'affiche est relevée) | quelques affiches par pont ; existe déjà (« Scan & Go ») | **recalage principal** |
| **Plaque de cabine lue par la caméra** (OCR sur l'appareil, hors ligne : Apple Vision, ML Kit) | à la porte près | aucun : un navire a des centaines de plaques numérotées | **recalage gratuit et original** : aucun produit commercial trouvé, seulement de la recherche ([INSUS](https://doaj.org/article/36656e41ed7448b1ac908a5ed7716a72), [OCRAPOSE](https://arxiv.org/pdf/1704.05591)). Déjà codé dans notre module Swift, désactivé faute de portes numérotées dans le plan |
| **ARKit** (suivi visuel et inertiel du téléphone) | centimétrique sur quelques dizaines de mètres, puis dérive | aucun | **déplacement entre deux recalages** |
| **Estime à pied** (pas + cap) | dérive vite ; le roulis brouille l'accéléromètre (aucune compensation publiée trouvée) | aucun | repli quand ARKit est perdu, **collée au graphe des coursives** |
| **Baromètre** | un pont fait 2,5 à 3 m, proche de l'erreur du capteur ; la ventilation fait dériver la pression ([Microsoft Research](https://microsoft.com/en-us/research/wp-content/uploads/2016/02/hotmobile14b.pdf)) | aucun | seulement « je viens de changer de pont », près d'un escalier |
| **Champ magnétique** (IndoorAtlas) | 0,1 à 2 m annoncés par l'éditeur | relevé à faire | sur un navire, le champ est fortement perturbé ([Atlantis Press](https://atlantis-press.com/article/126003558.pdf)) et changerait peut-être avec le cap **(non vérifié)** : à écarter |
| **Balises Bluetooth, Wi-Fi RTT, UWB** | 1 à 5 m | infrastructure sur chaque navire | **piste pour plus tard** : le Wi-Fi de bord existe déjà, à étudier avec la compagnie |

Le moteur qui combine tout ça existe déjà dans notre module Swift : un filtre à particules qui garde les hypothèses compatibles avec les murs et les recale à chaque QR ou plaque lue.

### 4.5 Savoir d'où l'on part : le QR n'est pas obligatoire

À l'ouverture, l'app propose **la position la plus probable** et la fait confirmer d'un geste :

1. **Le contexte du voyage** : juste après l'embarquement en voiture, on est au garage (zone connue par le mémo parking). Le matin d'une traversée de nuit, on est très probablement à la cabine.
2. **La dernière position connue** : la dernière arrivée de guidage, le dernier QR ou la dernière plaque lue.
3. **« Où êtes-vous ? »** : ma cabine, ma voiture, une liste de lieux, ou **toucher le plan** (2D ou 3D).
4. **Scanner** : un QR, ou simplement **viser la porte la plus proche** pour lire son numéro.

**La dernière position connue** (votre idée) se stocke comme ceci :

```json
{ "navire": "MSE", "pont": 7, "x": -7.32, "y": 5.98,
  "source": "arrivee-guidage", "lieu": "MSE:cabine:7457",
  "date": "2026-12-12T23:41:00+01:00", "rayonM": 2 }
```

À la réouverture, le rayon d'incertitude grandit avec le temps écoulé et les pas comptés pendant que l'app était fermée (CoreMotion les donne). On affiche alors :
- rayon petit → point bleu, guidage direct ;
- rayon moyen → point gris et « Vous êtes à votre cabine ? Oui / Non » ;
- rayon grand → l'écran « Où êtes-vous ? ».

Les sources n'en donnent pas de méthode publiée : la règle est à concevoir et à régler nous-mêmes **(non vérifié)**. Aujourd'hui, le mobile ne garde que la dernière destination atteinte, sans position ni date.

**L'AR qu'on lance à tout moment** pour « regarder autour » est le prolongement naturel : la caméra lit les QR et les plaques, le filtre converge, et la position est confirmée sans rien toucher. La lecture des panneaux de couleur (escaliers) est une piste, pas encore codée.

## 5. Ce qu'on propose de faire maintenant

| Priorité | Action | Effet sur le barème |
|---|---|---|
| 1 | Présenter ce document au jury, avec le schéma du § 3.1 | intégration (3), structuration (4), réflexion (1) |
| 2 | Écrire le JSON Schema et convertir le Mega Serena, au moins un pont complet | démontre la proposition au lieu de la décrire |
| 3 | Brancher la fac comme second « navire » dans le back | « tous les navires » démontré |
| 4 | Faire lire au front le navire de la réservation (champ `navire`) | multi-navire de bout en bout |
| 5 | Stocker la dernière position connue avec sa date et son rayon, et l'écran « Vous êtes à votre cabine ? » | guidage plus naturel, démo plus fluide |
| 6 | Ajouter les numéros de porte au plan de la fac et activer la lecture des plaques | localisation sans QR, démontrable |

## Sources principales

- Défi : [defi.md](defi.md) ; contrat d'API : [contrat-api.md](contrat-api.md)
- Veilles déjà faites : [recherche/localisation-etat-de-l-art.md](recherche/localisation-etat-de-l-art.md), [recherche/capteurs-reperage.md](recherche/capteurs-reperage.md)
- IMDF : [OGC 20-094](https://docs.ogc.org/cs/20-094/) ; IndoorGML 2.0 : [OGC 22-045r5](https://docs.ogc.org/is/22-045r5/22-045r5.html)
- Back-offices : [Mappedin](https://www.mappedin.com/resources/blog/product-101-draft-publish-mode/), [MapsIndoors](https://docs.mapsindoors.com/products/cms/data-concepts)
- Croisière : [MSC for Me](https://www.msccruises.com/on-board/internet-and-apps/msc-for-me), [Carnival HUB](https://www.carnival.com/hub-app)
- AR : [Google Live View intérieur](https://blog.google/intl/en-au/products/explore-get-answers/indoor-live-view-sydney-airport/), [ARCore Geospatial](https://developers.google.com/ar/develop/geospatial), [ARKit geotracking](https://developer.apple.com/documentation/arkit/tracking-geographic-locations-in-ar.md)
