# Hackathon 2026 · défi Corsica Ferries

🏆 **Gagnant de la 10e édition du Hackathon Coding Challenge de l'Université de Corse** (10 et 11 décembre 2026).

Projet de l'**équipe 13 « PNJ »** : Lysandre-Ange, Mohammed, Melissa et Mehdi. (Et merci à Claude, notre cinquième membre officieux. Il n'a jamais réclamé de cabine, mais il a beaucoup ramé ;)

Hackathon de l'Université de Corse (10 et 11 décembre 2026). **Choisir sa cabine en connaissance de cause à l'enregistrement, puis trouver son chemin à bord**, du garage à la cabine et retour, sans réseau.

Projet étudiant : ce n'est pas une application officielle de Corsica Ferries.

---

## 1. Le défi

Texte officiel : [app/docs/defi.md](app/docs/defi.md). Briefing oral du mentor : [app/docs/briefing-mentor.md](app/docs/briefing-mentor.md).

- **Mission** : une application pour (1) visualiser le navire et choisir sa cabine au check-in en connaissance de cause, (2) se repérer et se déplacer à bord. Le travail est fullstack : des plans fournis jusqu'à une base, une API REST et les interfaces.
- **Ce qui était fourni** : les plans SVG du check-in actuel du Mega Serena (`MSE-DECK-*.svg`, une cabine = `<g data-name="1151">`), un exemple d'API de choix de cabine, une vidéo du check-in actuel et des captures de l'app officielle. Tout est dans [app/docs/fournis/](app/docs/fournis/).
- **Contraintes** :
  - le moteur de réservation est en **GWT** et on s'y intègre sans le reconstruire ;
  - disponibilités et réservations restent dans leurs systèmes, donc l'API de choix de cabine est simulée ;
  - à bord, le module s'affiche dans l'**app mobile React Native** existante.
- **Barème**, par ordre d'importance : réflexion et scénarios, expérience utilisateur, intégration dans l'écosystème, clarté du code, nouvelles fonctionnalités, avancement, mobilité et hors connexion, sécurité, open data, couverture du cahier des charges.

**Pour qui.** Le cas le plus courant : une famille en voiture, traversée de nuit Toulon → Ajaccio, deux adultes et deux enfants, embarquement tardif, sacs à la main. Mais aussi les passagers en fauteuil, avec un chien, ou qui ont le mal de mer.

**Le problème vécu.** Le passager arrive au garage et lit « Poisson 4 » sans savoir ce que ça veut dire. Il monte, se retrouve devant le plan de tous les ponts et ne sait ni où aller ni ce qu'il y a à bord. Le lendemain matin, il doit retrouver sa voiture.

**Notre parti pris.** Un navire est décrit **une seule fois**, dans un format normé (IMDF). Tout le reste en est calculé : le plan 2D, les SVG compatibles avec le check-in GWT, la maquette 3D, le graphe de navigation, les itinéraires, le paquet hors ligne et les affiches QR. Corriger un plan, c'est corriger le modèle et publier.

## 2. Ce qu'on a produit

| | Pour qui | Ce que ça fait | Dossier |
|---|---|---|---|
| **La Cale**, l'outil de gestion de la flotte | Corsica Ferries (bureau d'études, exploitation) | Back-office, nommé d'après la cale du chantier naval où l'on construit et répare les navires : éditer un pont sur le plan, contrôler le modèle, publier une version immuable, imprimer les affiches QR, exporter en IMDF, fermer un ascenseur en panne (les itinéraires l'évitent tout de suite) | [`app/cale/`](app/cale/README.md) |
| **API** | Les trois applis | Choix de cabine (contrat du mentor), navires publiés, plans SVG, itinéraires, paquets hors ligne, API de la Cale | [`app/back/`](app/back/README.md) |
| **Web app d'enregistrement** | Le passager, à J-7 | Le mail → la réservation déjà chargée → plan 2D ou maquette 3D, conseiller, mer du jour, photos des cabines → validation. S'intègre au site GWT par un web component ou une iframe | [`app/front/`](app/front/README.md) |
| **App mobile « Corsica Ferries »** | Le passager, au port et à bord | Carte d'embarquement hors ligne, mémo parking, explorer le navire en 3D, guidage pas à pas sur le plan, **guidage en réalité augmentée** recalé par les QR de bord | [`app/mobile/`](app/mobile/README.md) |
| **Modèles de navires** | Tous | Mega Serena (`MSE`, 8 ponts, 432 cabines au check-in et 8 hors vente) et le bâtiment de la fac (`FAC`, qui joue le navire pendant la démo) au format cf-navire/1 | [`app/navires/`](app/navires/README.md) |
| **Pitch** | Le jury | Deck reveal.js hors ligne avec les vidéos des démos, PDF de secours | [`app/design/pitch/`](app/design/pitch/README.md) |

Le parcours de démo complet va du mail d'enregistrement au choix de la cabine 8014 dans la web app, puis à l'iPhone en mode avion, de la sortie de l'ascenseur jusqu'à la porte de la cabine, à la fac.

## 3. Architecture

```mermaid
flowchart LR
  subgraph Sources
    PDF[Plan général PDF] --> IMP
    SVG[SVG du check-in] --> IMP
    CAO[Relevé CAO de la fac] --> IMP
  end
  IMP[Importeurs<br/>back/app/navires/importeurs] --> MOD[(navires/CODE/modele<br/>cf-navire/1 = IMDF)]
  AT[Cale] -- édite / contrôle / publie --> MOD
  MOD -- publier --> VER[(versions/vNNNN.json<br/>immuables)]
  VER --> API[API FastAPI]
  DB[(SQLite navire.db<br/>réservations, cabines)] --> API
  VER -- app.importation --> DB
  API -- GET/POST /reservation --> WEB[Web app d'enregistrement]
  API -- /flotte/CODE/paquet<br/>/reservation/ID/paquet --> MOB[App mobile]
  MOB -- SQLite local --> HL[Hors ligne à bord]
  WEB -. web component / iframe .- GWT[Site de réservation GWT]
```

- **Une seule source de vérité par navire** : `app/navires/<CODE>/`. Le brouillon (`modele/`) se modifie dans la Cale, et seules les **versions publiées** sont servies aux passagers.
- **La base SQLite ne contient que l'état de l'enregistrement** (traversées, réservations, affectations) et une copie des cabines de la dernière version. Elle se reconstruit entièrement avec `uv run python -m app.importation`.
- **Le mobile ne dépend pas du réseau à bord** : il télécharge deux paquets avant l'embarquement (le navire, et la réservation avec ses itinéraires calculés d'avance) et embarque aussi ceux de la démo.

## 4. La stack

| Partie | Technologies |
|---|---|
| back | Python 3.11+, FastAPI, SQLModel / SQLite, networkx (graphe), shapely (géométrie), jsonschema, svgelements, uv, pytest |
| cale | React 19, TypeScript, Vite, plan dessiné en SVG maison, qrcode |
| front | React 19, TypeScript strict, Vite, Three.js (+ React Three Fiber), Zustand, Tailwind préfixé `fp:`, IndexedDB, service worker, Vitest, Playwright |
| mobile | Expo SDK 58 (React Native 0.88), Expo Router, expo-sqlite, expo-camera, Three.js **WebGPU** natif (`react-native-webgpu`), dev-client |
| module natif | Swift, Expo Modules API, ARKit, RealityKit, CoreMotion, Vision |
| modèle 3D | Blender (scripts Python), glTF compressé meshopt |

## 5. IMDF et le format cf-navire/1

### Pourquoi IMDF

[IMDF](https://docs.ogc.org/cs/20-094/index.html) (Indoor Mapping Data Format) a été créé par Apple pour décrire l'intérieur des bâtiments (aéroports, centres commerciaux) et publié comme standard communautaire OGC 20-094. C'est du **GeoJSON** : un fichier par type d'objet, des polygones et des points avec des propriétés normées. Il couvre exactement ce qu'est un navire vu par un passager : des étages (les ponts), des espaces (cabines, coursives, halls), des portes, des escaliers et ascenseurs qui relient les étages, des commerces et des services.

Pour Corsica Ferries, c'est un format ouvert et lisible, versionnable dans git, exportable vers les outils du marché, et le même pour toute la flotte. Aujourd'hui, la compagnie n'a pas d'outil dédié pour tenir les plans de ses navires.

### Le profil cf-navire/1

Schéma complet : [app/navires/schema/cf-navire-1.schema.json](app/navires/schema/cf-navire-1.schema.json) (JSON Schema 2020-12).

| Type IMDF | À bord | Propriétés métier (`properties.cf`) |
|---|---|---|
| `venue` | le navire | `imo`, `longueur_m`, `largeur_m` |
| `level` | un pont ; `ordinal` = numéro du pont | `altitude_m`, `usage`, `public` |
| `unit` | un espace : cabine, coursive, hall, escalier, ascenseur, restaurant, garage… | `type` (23 valeurs), `numero`, `traversable`, `cote` (bâbord, tribord), `tranche` |
| `opening` | une porte entre deux espaces | `unites` (les deux espaces), `sans_marche` |
| `relationship` | un escalier ou un ascenseur qui relie des ponts | `couleur`, `pictogramme`, `sans_marche`, `longueur_m` |
| `occupant` + `anchor` | un commerce et son point d'ancrage | `description` |
| `amenity` | un service ponctuel : toilettes, information, défibrillateur | `description` |
| `section` | une zone de garage, avec l'escalier à prendre | `couleur`, `pictogramme` (crabe, poisson…), `liaisons` |
| `repere` *(extension)* | un repère physique : QR « Scan & Go », plaque, panneau | `code`, `contenu` (`cfnav://MSE/repere/7A`), `orientation_deg`, `hauteur_m`, `taille_m` |

Nous avons fait **deux écarts assumés** par rapport à IMDF :

1. **Les coordonnées sont en mètres dans le repère du navire** (x vers l'avant depuis le couple 0, y vers bâbord, z vers le haut), et non en WGS84 : un navire bouge, donc une latitude n'a pas de sens à bord. L'export IMDF strict (`GET /cale/navires/{code}/export/imdf`, un zip) pose le navire en un point d'ancrage fictif.
2. **Les identifiants sont lisibles** (`MSE:unit:cabine-7457`). L'UUID v4 exigé par IMDF est dans `properties.uuid`. Il est dérivé de l'identifiant par sha256, donc jamais réattribué.

**La provenance est obligatoire.** Chaque objet porte `cf.source` : le document d'origine, la méthode (`releve`, `ocr`, `vectorisation`, `saisie`, `interpolee`, `estimee`, `fictive`, `conversion`), `verifie` et une note. Rien d'estimé ou d'inventé ne passe pour vrai : l'API et les interfaces le signalent.

Exemple de cabine (abrégé) :

```json
{
  "type": "Feature", "id": "MSE:unit:cabine-1151", "feature_type": "unit",
  "geometry": { "type": "Polygon", "coordinates": [[[69.6, 12.2], [69.6, 8.9], [70.9, 8.9], "…"]] },
  "properties": {
    "category": "room", "level_id": "MSE:level:pont-11", "name": { "fr": "Cabine 1151" },
    "display_point": { "type": "Point", "coordinates": [70.25, 10.55] },
    "uuid": "8ed07642-9684-494d-bcfb-655c635d3fb2",
    "cf": { "type": "cabine", "numero": "1151", "cote": "babord", "tranche": "milieu",
            "source": { "document": "Plan général Forship 26-000-001", "methode": "saisie", "verifie": false } }
  }
}
```

### Un navire sur disque

```
app/navires/<CODE>/
  modele/           le brouillon : manifest.json + un .geojson par type, trié par id pour des différences lisibles
  catalogue.json    attributs commerciaux des cabines (catégorie, capacité, PMR, animaux, serrure), hors plan
  versions/         versions publiées et immuables : v0001.json… (modèle + catalogue + empreinte + contrôles + auteur)
  sources/          documents d'origine (plan général, SVG du check-in, relevés)
  exploitation.json fermetures du jour (ascenseur en panne…), hors git
```

Le cycle de vie : **amorcer** depuis les documents (importeur), **corriger** dans la Cale, **contrôler** (schéma, références, géométrie, chevauchements, espaces isolés, accès sans marche aux cabines PMR : une erreur bloque la publication), **publier**, **réimporter** la base, puis **exploiter** (les fermetures s'appliquent sans republier).

## 6. Le schéma de données

### La base SQLite (`app/back/app/modeles.py`)

```mermaid
erDiagram
  Navire ||--o{ Pont : a
  Navire ||--o{ Cabine : a
  Navire ||--o{ Traversee : assure
  Traversee ||--o{ Reservation : contient
  Traversee ||--o{ Affectation : "cabines prises"
  Reservation |o--o{ Affectation : choisit
  Navire {
    string code PK
    string nom
    json details
  }
  Pont {
    string navire_code PK
    int numero PK
    string usage
    float altitude_m
  }
  Cabine {
    string navire_code PK
    string numero PK
    int pont
    float x
    float y
    string type
    int capacite
    bool accessible_pmr
    bool animaux_acceptes
    json champs_fictifs
  }
  Traversee {
    string id PK
    string navire_code FK
    string depart
    string arrivee
    datetime date_depart
  }
  Reservation {
    string id PK
    string traversee_id FK
    int adultes
    int enfants
    int animaux
    bool mobilite_reduite
    string categorie
    int nb_cabines
  }
  Affectation {
    string traversee_id PK
    string numero PK
    string reservation_id FK
    bool par_defaut
  }
```

- `Affectation` a pour clé `(traversee_id, numero)`. Une cabine ne peut donc être prise qu'une fois par traversée : si deux passagers la choisissent en même temps, la base refuse le second et l'API répond **409 `CABINE_INDISPONIBLE`**. Une affectation sans réservation représente l'occupation simulée par les autres passagers.
- La base est **dérivée** de la dernière version publiée de chaque navire (`app/back/app/importation/`) :
  - `level` donne `Pont` ;
  - chaque `unit` de type `cabine` donne `Cabine`, avec le centre et l'emprise calculés par shapely ;
  - `catalogue.json` complète les cabines avec leurs attributs commerciaux ;
  - traversées et réservations viennent de `app/back/data/{reel,fictif}/`.
- Chaque ligne garde sa provenance (`source`, `a_verifier`, `champs_fictifs`).

### Les paquets hors ligne

| Paquet | Route | Contenu |
|---|---|---|
| `paquet-navire/2` | `GET /flotte/{code}/paquet` | modèle cf-navire/1, catalogue, graphe `cf-graphe/1`, fermetures |
| `paquet-passager/2` | `GET /reservation/{id}/paquet` | réservation, référence au navire, itinéraires garage ↔ cabine dans les deux sens, avec et sans marches |

Les deux paquets portent un `ETag` (empreinte sha256) et répondent `304` si rien n'a changé. Côté mobile, ils sont rangés dans expo-sqlite : tables `reservation`, `reservation_cabine`, `carte_embarquement`, `paquet_navire`, `parking_memo`, `notifications`, `meta`.

### Le graphe de navigation (`app/back/app/navires/graphe.py`, `itineraire.py`)

- **Nœuds** : un par porte, plus un nœud « centre » par espace. Les lieux, repères QR et zones de garage sont rattachés à leur espace.
- **Arêtes** : dans un espace traversable (coursive, hall, escalier…), chaque paire de portes est reliée par le plus court chemin **à l'intérieur du polygone**. Ce chemin est calculé par un graphe de visibilité sur le contour rétréci de 0,35 m. Les escaliers et ascenseurs (`relationship`) relient les ponts, et les cabines ne servent que de destination.
- **Itinéraire** : plus court chemin pondéré avec networkx.
  - En **PMR**, seules les arêtes sans marche sont permises.
  - Hors PMR, l'ascenseur est pénalisé de 20 m équivalents.
  - Les éléments fermés (`exploitation.json`) sont retirés du graphe.
  - Les consignes en français sont découpées aux virages de 35° ou plus : « vers l'avant », « à bâbord ».
- **Départ et arrivée** acceptent un id, un numéro de cabine, un contenu de QR (`cfnav://…`) un code de QR (`7A`) ou une position `pos:<id du pont>:<x>:<y>`.

## 7. Comment fonctionne chaque partie

### L'API (`app/back/`)

| Groupe | Routes principales |
|---|---|
| Choix de cabine (contrat du mentor) | `GET` et `POST /reservation/{id}/cabines`, `GET /reservation/{id}/paquet` |
| Flotte (passagers) | `GET /flotte`, `/flotte/{code}` (ETag), `/flotte/{code}/plans/{pont}` (SVG avec `data-name`, compatible avec le check-in GWT), `/flotte/{code}/itineraire?de&a&pmr`, `/flotte/{code}/paquet`, `/flotte/{code}/reperes/{cle}` |
| Cale | `/cale/navires…` : brouillon, features, catalogue, contrôles, différences, publier, versions, affiches, export IMDF, fermetures |
| État | `/sante`, `/sources` |

Les erreurs ont toujours la même forme : `{ "erreur": { "code", "message", "details" } }`. Contrat détaillé : [app/docs/contrat-api.md](app/docs/contrat-api.md). La Cale exige un jeton (`CALE_JETON`) ou un appel depuis la machine locale.

### La Cale (`app/cale/`)

Il a huit écrans : Flotte, Plan (édition des espaces, portes, lieux, QR sur fond de plan), Contrôles, Itinéraire de test, Exploitation (fermetures), Publier (différences avec la version précédente), Catalogue, Affiches QR et export IMDF. Il parle uniquement à `/cale`.

### La web app d'enregistrement (`app/front/`)

- **Parcours** : le mail d'enregistrement (`npm run email`), puis `/module/booking?reservationId=…`. La réservation est déjà chargée. Le passager voit le plan 2D, **composé à partir du modèle**, ou la maquette 3D (GLB du Mega Serena). Il a ensuite :
  - un conseiller, qui pose une question à la fois (type de cabine, proximité, animal, mal de mer, priorité) et fait suivre le plan ;
  - la mer du jour (Open-Meteo) ;
  - les photos des cabines.

  Puis il valide.
- **Données** : l'API réelle, ou une API simulée au même format (`?mock`, ou en l'absence de back). Le modèle du navire est gardé dans IndexedDB avec `If-None-Match`.
- **Intégration dans l'existant** :
  - un web component `<cf-navire reservation="…">` (`public/module/cf-navire.js`) à poser dans la page GWT ;
  - un mode `embedded=true` ;
  - des messages `postMessage` dont l'origine est contrôlée ;
  - une page hôte de démonstration ;
  - un service worker pour le hors ligne.

  Détail : [app/docs/integration.md](app/docs/integration.md).

### L'app mobile (`app/mobile/`)

Elle reproduit en écrans natifs, de façon simplifiée, l'app Corsica Ferries. Nos nouveautés sont dans l'onglet **À bord**. Il n'y a **pas de WebView** : tout est natif, y compris la 3D.

| Écran (`src/app/(onglets)/…`) | Rôle |
|---|---|
| `index` | Ma traversée : carte d'embarquement avec QR, disponible hors ligne |
| `a-bord/voiture` | Mémo parking : zone de garage (couleur et animal) et photo |
| `a-bord/scanner` | Scan d'un QR de bord (`cfnav://…`) : « vous êtes ici », puis le chemin |
| `a-bord/explorer` | Le navire en 3D pont par pont (Three.js WebGPU, `src/explorer/`) |
| `a-bord/naviguer` | Guidage façon GPS sur le plan 2D, consignes pas à pas et voix |
| `a-bord/guidage-ar` | **Guidage en réalité augmentée** (module natif, voir plus bas) |
| `a-bord/que-faire` | Les lieux à bord et leur chemin |

- **Données** (`src/donnees/`) : base expo-sqlite à migrations. Si `EXPO_PUBLIC_API_URL` est défini, l'app synchronise toutes les 10 s, au premier plan et au tirer-pour-rafraîchir (ETag, et rien ne change sur un 304). Les paquets de la démo sont aussi **embarqués** dans l'app (`src/donnees/embarque/`), et l'app garde la version la plus récente des deux.
- **Navigation** (`src/navigation/`) : un adaptateur traduit le paquet en plan (graphe, repères, portes), calcule l'itinéraire sur l'appareil, produit les consignes et exporte un plan `cf-plan/2` pour le localisateur natif.

### Le module natif `capteurs-bord` (`app/mobile/modules/capteurs-bord/`)

Il s'agit d'un module Expo local, écrit en Swift et autolinké. Son pod est compilé en `-O` même en Debug, à cause du filtre à particules. Il expose deux modules :

- **`GuidageAR`**, celui que l'app utilise :
  - une vue native `GuidageARView` qui reçoit le plan, l'itinéraire, la destination, la consigne et un point de départ facultatif ;
  - des événements : `onEstimation` (à environ 5 Hz : état `inconnue`, `converge`, `ambigu` ou `perdu`, puis position, pont, cap, rayon d'incertitude), `onArrivee` et `onFermer`.
- **`CapteursBord`** : une API de mesures brutes (pas, altitude, QR, affluence BLE, iBeacon) émises par lots toutes les 50 ms. Elle a été écrite pour l'ancienne architecture WebView et n'est plus appelée par l'app.

#### ARKit et RealityKit

- **Une seule `ARSession`** (`ARWorldTrackingConfiguration`, alignement sur la gravité) est partagée par la lecture des QR, l'odométrie et l'affichage.
  - En guidage, la session détecte les plans horizontaux et verticaux.
  - Si l'appareil le permet, elle active la segmentation des personnes avec profondeur, pour que les passants masquent les flèches.
- **Affichage** (`VueGuidageAR.swift`) :
  - une entité racine porte le repère du navire, et sa transformation est l'inverse de l'estimation du localisateur, lissée sur 0,3 s ;
  - des chevrons jaunes cernés de marine sont posés au sol tous les 0,8 m sur les 20 m suivants ;
  - un mât et une étiquette marquent la destination ;
  - un mini-plan rond et les consignes s'affichent en bas ;
  - les flèches n'apparaissent que si le suivi est bon et que le sol a été vu.
- **Recalage sur le modèle** : un QR « Scan & Go » vu par la caméra donne une position absolue.
  - `PoseQr.swift` calcule le centre et la normale du QR dans le monde ARKit. Plusieurs poses sont moyennées avant d'être passées au localisateur.
  - Après plus de 3 s de relocalisation, la session est réinitialisée puis réancrée.

#### Les capteurs

- **CoreMotion** (`Mouvement.swift`) :
  - device motion à 100 Hz ;
  - détection de pas sur l'accélération verticale, avec une longueur de pas selon Weinberg, étalonnée par `CMPedometer` ;
  - baromètre (`CMAltimeter`) pour les changements de pont.
  - **Pas de boussole** : l'acier du navire fausse le magnétomètre.
- **Vision** :
  - `VNDetectBarcodesRequest` lit les QR sur l'image ARKit, toutes les 0,15 s en guidage ;
  - `VNRecognizeTextRequest` lit les numéros de porte (7213 et 8014 à la fac). C'est actif, mais ça n'a jamais été vérifié sur place.
- **Le localisateur** (`ios/Localisation/`, Swift pur, sans dépendance à iOS) est un **filtre à 1000 particules** sur la transformation entre le repère ARKit et le plan du navire (angle, échelle, translation, pont).
  - Il avance tous les 0,25 m de trajectoire ARKit.
  - Une particule qui traverse un mur prend un poids nul. Les murs viennent d'une grille praticable de 10 cm (`CartePraticable`, parcours d'Amanatides–Woo) : c'est du **map matching par les murs**.
  - Les QR et les numéros de porte lus sont des observations absolues.
  - Le **changement de pont** (`DetecteurEtage`) combine le dénivelé ARKit et le baromètre. Il n'est admis que près d'un escalier ou d'un ascenseur, et si le dénivelé est cohérent.
  - Si le suivi ARKit est perdu plus d'une seconde, le localisateur se replie sur les pas. Dans un ascenseur, il gèle ARKit.
  - L'estimation passe à « converge » quand le groupe de particules dominant est net et que le rayon d'incertitude est d'au plus 3 m.
  - Côté JS, l'itinéraire est recalculé à la première position sûre à plus de 3 m du tracé, puis à chaque écart de plus de 5 m, au plus toutes les 4 s.
- **Rejeu et tests** :
  - des sessions de capteurs peuvent être enregistrées au format `cf-session/1`, avec un geste caché (5 touchers sur le titre) ;
  - le même pilote les rejoue en direct ou en test ;
  - les tests SwiftPM sont dans `tests-localisation/` (`swift test`) : carte, localisateur, pilote, diagnostic, sur le plan de la fac.

Format des QR : `cfnav://<navire>/repere/<id>`, par exemple `cfnav://fac-demo/repere/QR-R1-ESC-A`. Principe, calcul de la pose d'un QR et protocole de test à la fac : [app/docs/reperage-ar.md](app/docs/reperage-ar.md).

## 8. Lancer en local (Mac)

Il faut Node 22+, [uv](https://docs.astral.sh/uv/) et Xcode pour l'app iOS.

```sh
# 1. L'API (http://127.0.0.1:8000, documentation sur /docs)
cd app/back && uv sync && uv run python -m app.importation && uv run fastapi dev app/main.py

# 2. La Cale (http://localhost:5180)
cd app/cale && npm install && npm run dev

# 3. La web app (sans back : ajouter ?mock)
cd app/front && npm install && npm run dev
#    http://localhost:5173/module/booking?reservationId=FAMILLE-001

# 4. Le mail d'enregistrement, point d'entrée de la démo
cd app/front && npm run email -- FAMILLE-001 --site http://localhost:5173
#    ouvrir app/front/artifacts/emails/enregistrement-FAMILLE-001.eml dans Mail

# 5. L'app mobile (build de développement, pas d'Expo Go)
cd app/mobile && npm install && npx expo run:ios
#    synchronisée avec le back du Mac : EXPO_PUBLIC_API_URL=http://<ip>:8000 npx expo start --dev-client
#    sur iPhone en Release, sans Mac ni réseau ensuite : EQUIPE_APPLE=XXXXXXXXXX outils/installer-iphone.sh

# 6. Le pitch (http://localhost:5195, F plein écran, S vue orateur)
python3 -m http.server 5195 --directory app/design/pitch/web
```

> Après chaque changement de `app/back/` ou une nouvelle publication de navire, relancez `uv run python -m app.importation`. La base `navire.db` n'est pas versionnée.

Réservations de démo :

- back : `FAMILLE-001`, `CHIEN-001`, `PMR-001`, `SUITE-001`, `EXEMPLE-001`, `DEMO-FAC-001` ;
- API simulée du front : `DEMO-PLAN-001`.

Tests :

```sh
cd app/back && uv run pytest -q                            # API, navires, réservations, sources
cd app/front && npm test && npm run test:e2e                # Vitest + Playwright
cd app/cale && npm test
cd app/mobile && npx tsc --noEmit && npx tsx --test src/navigation/tests/navigation.test.ts
cd app/mobile/modules/capteurs-bord/tests-localisation && swift test -c release
```

## 9. Ce qui est simulé (à dire au jury)

- **Le navire est joué par le bâtiment de la fac** (`navires/FAC/`), relevé sur les plans d'évacuation. Dans la version publiée (v5), tout se joue au R+1 : le garage 3A est devant l'ascenseur, la salle de cours joue la cabine 7213 et la porte de l'escalier A la cabine 8014.
- **L'API de choix de cabine est simulée** : disponibilités, autres passagers et réservations sont fictifs (`app/back/data/fictif/`, voir [app/back/README.md](app/back/README.md)).
- **Les attributs commerciaux des cabines du Mega Serena sont fictifs** : catégorie, capacité, PMR, animaux. Ponts 1, 2, 4 et 12 absents ; ponts 3 et 5 estimés à partir du contour du pont 6.
- **L'app mobile n'est pas celle de la compagnie** : elle en reprend l'architecture et la marque pour montrer l'intégration. Elle n'est publiée sur aucun store.
- **Les QR de bord** ont été imprimés et collés par l'équipe aux paliers de la fac (`app/data/fac/qr-codes-a-imprimer.pdf`).

## 10. Les limites, honnêtement

Ce qui suit vient d'une relecture du code à la fin du hackathon. Le détail est dans la section « Limites » du README de chaque appli.

**Jamais mesuré**
- **La précision du repérage n'a jamais été mesurée sur un téléphone.** L'écran AR a tourné sur iPhone à la fac (vidéo du pitch), mais aucune marche réelle n'a été enregistrée ni rejouée. Les seuls chiffres viennent de trajets simulés sur le Mac.
- Rien n'a été essayé sur un navire en mouvement. ARKit peut y dériver.
- Aucun test avec de vrais passagers. L'étude UX mesure des positions à l'écran, pas l'usage.

**Données**
- Aucun élément des deux modèles n'est vérifié sur place (`verifie: false` partout). Sur le Mega Serena, 53 espaces sont estimés et 58 interpolés. Les 34 QR sont des repères supposés. L'échelle de la fac est estimée à ±6 %.
- Les attributs commerciaux de toutes les cabines sont fictifs, et les cabines attribuées par défaut ont été choisies à la main : on ne connaît pas la vraie règle.
- Les durées d'itinéraire sont des estimations : 1,2 m/s à pied, 0,8 m/s en PMR, 30 s par ascenseur.

**Pas fait**
- La web app ne trace aucun itinéraire, alors que le back sait le calculer. Elle n'évalue ni le calme ni la proximité des ascenseurs : le conseiller les marque « non évaluable ».
- Le conseiller comprend les phrases par mots-clés. Il n'utilise aucun modèle de langage.
- La serrure connectée est seulement affichée : aucune cabine ne s'ouvre. Pas de prix, de paiement ni de vraie connexion au compte Corsica Ferries.
- On ne sait pas où la voiture est garée : le paquet du passager calcule les trajets depuis toutes les zones de garage.
- L'AR ne marche que sur le plan de la fac. Sur le Mega Serena, le bouton propose la démo de la fac.
- Le plan 2D du mobile (Naviguer) ne reçoit aucune position mesurée : on avance par étapes, par QR ou par « J'y suis ».
- Les données open data ne sont pas utilisées, sauf la météo marine d'Open-Meteo.

**Essayé, mais pas abouti**
- **QR sans orientation** : aucune des affiches de la fac n'a son orientation relevée. Le QR donne alors la position seule, et le cap vient des premiers pas. En simulation, le filtre se trompe un moment dans l'escalier en colimaçon.
- Les murs vus par ARKit sont enregistrés mais pas utilisés par le localisateur. Le point de départ touché sur le plan est prévu dans la vue native, mais l'app ne le transmet pas.
- Les tests Swift tournent sur le relevé CAO de la fac, avec ses murs. L'app envoie un plan exporté du paquet, sans murs : aucun test ne couvre ce plan-là.
- **Code mort** : l'API `CapteursBord` (mesures brutes, affluence Bluetooth, balises iBeacon), écrite pour l'ancienne architecture WebView, n'est plus appelée. Les autorisations Bluetooth et localisation d'`app.json` ne servent qu'à elle.

**Intégration et plateformes**
- Le web component `<cf-navire>`, le protocole `postMessage` et la WebView sont des propositions. Ils ne sont pas testés dans le vrai moteur GWT ni dans l'app de la compagnie, et `<cf-navire>` n'a pas de test automatique.
- La web app n'est testée que sous Chromium (Vitest et Playwright). Ni Safari, ni Firefox, ni lecteur d'écran.
- L'app mobile ne tourne en pratique que sur iOS : le module natif n'a que du code Apple, et l'app n'a jamais été construite pour Android.

**Limites de l'outillage**
- Rien n'empêche deux personnes de modifier le même brouillon en même temps : le dernier qui enregistre gagne. Une publication, elle, n'écrase jamais une version existante (une seconde publication simultanée reçoit un 409).
- Les fermetures n'expirent pas toutes seules : il faut rouvrir l'élément dans la Cale.
- La base SQLite est jetable : chaque import efface les choix de cabine. Relancer l'importeur de la fac ramènerait l'ancienne disposition et perdrait la v5 retouchée dans la Cale.

## 11. Le dépôt

```
app/
  CLAUDE.md      règles de l'équipe et des agents de code
  navires/       les navires au format cf-navire/1 : MSE (Mega Serena), FAC (démo) ; schéma JSON
  back/          API FastAPI + SQLite + bibliothèque cf-navire (importeurs, contrôles, graphe, export IMDF)
  cale/       back-office de la flotte
  front/         web app d'enregistrement (choix de cabine)
  mobile/        app iOS (Expo) + module natif Swift capteurs-bord
  data/          GLB allégé du navire, relevé CAO de la fac, outils de conversion et affiches QR
  design/        modèle Blender du Mega Serena, plan vectoriel, maquettes, pitch
  docs/          défi, briefing, contrats, études UX, recherches, fichiers fournis
linkedin/        après la victoire : slide de titre, photo d'équipe et démo de la Cale
```

> Les fichiers fournis par Corsica Ferries (`app/docs/fournis/`, `app/navires/MSE/sources/`) et les photos officielles des cabines (`app/front/src/assets/cabins/`, `app/design/maquettes/images/`) sont versionnés avec l'accord du mentor parce que le dépôt est privé. **Retirez-les avant toute publication.**

## L'équipe

Équipe 13 « PNJ », quatre étudiants de l'Université de Corse :

| Qui | Année | GitHub | Rôle |
|---|---|---|---|
| Lysandre-Ange | Licence 3 | [@angelfirela](https://github.com/angelfirela) | Back-end et données |
| Mohammed | Master 1 | [@momo12235554](https://github.com/momo12235554) | Web app de choix de cabine, design |
| Melissa | Master 2 | [@meyylt](https://github.com/meyylt) | Web app de choix de cabine, design |
| Mehdi | Master 1 | [@gmed2b](https://github.com/gmed2b) | Capitaine : app mobile, module natif, modèle 3D, navires, Cale, intégration, pitch |
