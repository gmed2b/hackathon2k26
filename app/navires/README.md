# Les navires de la flotte (format cf-navire/1)

Un seul modèle par navire, d'où sortent le plan 2D, les plans SVG du check-in, le graphe de navigation, le paquet
hors ligne, les affiches QR et l'export IMDF. Personne ne redessine un plan à la main : on corrige le modèle,
on publie, tout le reste est recalculé.

Pourquoi ce format : [docs/architecture-flotte.md](../docs/architecture-flotte.md).

## Le format

**cf-navire/1** est un profil d'[IMDF](https://docs.ogc.org/cs/20-094/index.html) (Indoor Mapping Data Format,
Apple, standard communautaire OGC 20-094) : les mêmes types d'objets GeoJSON, avec deux écarts assumés.

| Type | Ce que c'est à bord | Exemple |
|---|---|---|
| `venue` | le navire (ou le bâtiment de démo) | Mega Serena |
| `level` | un pont, `ordinal` = numéro du pont, altitude dans `cf.altitude_m` | Pont 7, 19,8 m |
| `unit` | un espace : cabine, coursive, hall, escalier, ascenseur, restaurant, garage… (`cf.type`) | cabine 7457 |
| `opening` | une porte ou un passage entre deux espaces (`cf.unites`) | porte de la 7457 |
| `relationship` | un escalier ou un ascenseur qui relie des ponts, avec sa couleur et son pictogramme | escalier rouge, étoile de mer |
| `occupant` + `anchor` | un commerce et son point d'ancrage | Dolce Vita |
| `amenity` | un service ponctuel : toilettes, information, défibrillateur… | toilettes du pont 7 |
| `section` | une zone : zone de garage, avec l'escalier à prendre | Garage 5C-5D |
| `repere` *(extension)* | un repère physique de localisation : QR « Scan & Go », plaque, panneau | QR 7A |

Écarts avec IMDF :
1. **Coordonnées en mètres** dans le repère du navire (x vers l'avant depuis le couple 0, y vers bâbord, z vers le
   haut ; pour la fac x vers l'est, y vers le nord). Un navire bouge : le WGS84 n'a pas de sens à bord. L'export
   IMDF strict pose le navire à un point d'ancrage fictif (`manifest.geo`).
2. **Identifiants lisibles** (`MSE:unit:cabine-7457`) ; l'UUID v4 exigé par IMDF est dans `properties.uuid`,
   dérivé de l'identifiant, donc jamais réattribué.

Ce qui est propre au métier est dans `properties.cf` : type d'espace, numéro de cabine, côté, tranche,
traversable, couleur d'escalier, et surtout **`source`** (document, méthode : relevé, OCR, interpolée, estimée,
fictive… et `verifie`). Règle du projet : rien d'estimé ou d'inventé ne passe pour vrai.

Le schéma complet : [schema/cf-navire-1.schema.json](schema/cf-navire-1.schema.json).

## Un navire sur disque

```
navires/<CODE>/
  modele/           le brouillon : manifest.json + un .geojson par type (trié par id, pour des différences lisibles)
  catalogue.json    attributs commerciaux des cabines (catégorie, capacité, PMR, animaux, serrure) : hors plan
  versions/         versions publiées, immuables : v0001.json, v0002.json…
  sources/          documents d'origine (plan général, SVG du check-in, relevés) ; PDF et images compris (dépôt privé depuis le 11/12/2026 : versionnés avec l'accord du mentor, à retirer avant toute publication)
  exploitation.json fermetures du jour (ascenseur en panne…), hors git
```

Navires présents :

| Code | Nom | D'où vient le modèle |
|---|---|---|
| `MSE` | Mega Serena | plan général du chantier (Forship 26-000-001), OCR et vectorisation de `design/modele-3d/`, numéros des SVG du check-in. Ponts 1, 2, 4 et 12 absents ; ponts garage estimés |
| `FAC` | Fac (démonstration) | relevé CAO des plans d'évacuation ; deux salles jouent les cabines 7213 et 8014, l'entrée le garage 3A |

## Le workflow

1. **Amorcer** un navire depuis ses documents, une seule fois : un importeur par navire
   (`back/app/navires/importeurs/mse.py`, `fac.py`) écrit `modele/`. Le relancer écrase le brouillon.
2. **Corriger et compléter** dans l'atelier (`atelier/`) : espaces, portes, lieux, QR, catalogue.
3. **Contrôler** : schéma, références, géométrie, chevauchements, portes, espaces isolés, accès sans marche des
   cabines PMR. Une erreur bloque la publication.
4. **Publier** : une version immuable, avec sa note et son auteur. L'API passagers (`/flotte`) sert la dernière.
5. **Mettre à jour la base des réservations** : `cd back && uv run python -m app.importation`, puis redémarrer l'API.
6. **Exploiter** : fermer un ascenseur ou une coursive depuis l'atelier ; les itinéraires l'évitent tout de suite,
   sans republier.

Un navire jumeau (même plan) se crée dans l'atelier à partir d'un autre : on ne corrige que les différences.

## Commandes

```bash
cd back
uv run python -m app.navires.importeurs.fac        # amorcer la fac depuis son relevé
uv run python -m app.navires.importeurs.mse        # amorcer le Mega Serena (le PDF du plan général : MSE_PLAN_PDF=…)
uv run pytest -q tests/test_navires.py             # contrôles, graphe, itinéraires, cycle de publication
```
