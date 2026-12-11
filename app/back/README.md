# back/

API et données (L3).

- **Stack** : Python + FastAPI, base SQLite, uv. Options étudiées et raisons du choix : [CHOIX-TECHNIQUES.md](CHOIX-TECHNIQUES.md).
- **Contrat avec le front** : [../docs/contrat-api.md](../docs/contrat-api.md). La documentation à jour de toutes les routes est générée par l'API sur `/docs`.
- **Les navires** ne sont plus dans le back : ils sont dans [../navires/](../navires/README.md), au format `cf-navire/1` (profil IMDF), un dossier par navire (`MSE` le Mega Serena, `FAC` le bâtiment de la fac qui joue le navire de la démo). On les édite et on les publie avec l'atelier ([../atelier/](../atelier/README.md)). Le back lit la dernière version publiée.
- **Données réelles** : les vrais départs, sourcés ([data/reel/](data/reel/README.md)).
- **Données fictives** : ce qui manque (affectation des navires, réservations de démo, cabines déjà prises) est inventé, rangé dans `data/fictif/`, étiqueté et remplaçable domaine par domaine. Plan : [DONNEES-FICTIVES.md](DONNEES-FICTIVES.md).

## Lancer

Il faut [uv](https://docs.astral.sh/uv/). Depuis `app/back/` :

```
uv sync                              # installe les dépendances
uv run python -m app.importation     # construit navire.db depuis les navires publiés et data/
uv run fastapi dev app/main.py       # API sur http://127.0.0.1:8000, documentation sur /docs
```

Après une publication dans l'atelier ou une modification de `data/`, relancer l'import puis l'API : la base est reconstruite de zéro, et les choix de cabine faits pendant une démo sont effacés.

Tests : `uv run pytest`.

## Réglages (variables d'environnement)

| Variable | Défaut | Rôle |
|---|---|---|
| `NAVIRES` | `../navires` | Dossier des navires (modèles, versions publiées, fermetures du jour) |
| `ATELIER_JETON` | aucun | Jeton exigé par `/atelier` (`Authorization: Bearer …`). Sans jeton, l'atelier n'accepte que ce poste (127.0.0.1) |
| `DONNEES_FICTIVES` | `toutes` | `aucune` pour n'importer que le réel, ou une liste comme `reservations,occupation` |
| `BASE_DE_DONNEES` | `navire.db` | Fichier SQLite construit par l'import |
| `ORIGINES_AUTORISEES` | `localhost` et `127.0.0.1`, tous ports | Expression régulière des origines autorisées à appeler l'API depuis un navigateur |

## Routes

| Route | Contenu |
|---|---|
| `GET /sante`, `GET /sources` | Le service répond ; origine de chaque domaine de données (réel, fictif, vide) |
| `GET /flotte` | Navires publiés : code, nom, version, ponts, nombre de cabines |
| `GET /flotte/{code}` | Modèle publié (`cf-navire/1`), avec `ETag` |
| `GET /flotte/{code}/plans/{pont}` | Plan SVG d'un pont, compatible avec le module d'enregistrement (`data-name` = numéro de cabine) |
| `GET /flotte/{code}/itineraire?de=…&a=…&pmr=false` | Itinéraire avec consignes en français, fermetures du jour comprises. Points : numéro de cabine, id d'un élément du modèle, contenu d'un QR, `pos:<pont>:<x>:<y>` |
| `GET /flotte/{code}/paquet` | Paquet hors ligne du navire (`paquet-navire/2`) : modèle, catalogue, graphe de circulation, fermetures. `ETag` / `304` |
| `GET /flotte/{code}/reperes/{cle}` | Ce que désigne un QR scanné ou une plaque lue |
| `GET /flotte/{code}/cabines/{numero}` | Une cabine : où elle est et ce qu'elle offre |
| `GET /reservation/{id}/cabines` | **Contrat** : cabines proposées et cabines choisies, avec `navireCode` |
| `POST /reservation/{id}/cabines` | **Contrat** : valider le choix, `{ "cabinesChoisies": ["7233"] }` |
| `GET /reservation/{id}/paquet` | Paquet du passager (`paquet-passager/2`) : réservation, navire et itinéraires calculés d'avance (garage ↔ cabine, avec et sans marches). `ETag` / `304` |
| `/atelier/…` | Back-office de la flotte : brouillon, contrôles, publication, versions, fermetures, affiches QR, export IMDF. Voir [../atelier/README.md](../atelier/README.md) |

Les erreurs suivent le format du contrat : `{ "erreur": { "code", "message", "details" } }`.

### Le choix de cabine (API simulée)

| Réservation | Navire | Persona | Catégorie payée |
|---|---|---|---|
| `FAMILLE-001` | Mega Serena | Famille en voiture, traversée de nuit | 1 cabine extérieure, 4 places |
| `EXEMPLE-001` | Mega Serena | Groupe de l'exemple du contrat | 2 cabines intérieures, 4 places |
| `PMR-001` | Mega Serena | Couple dont une personne à mobilité réduite | 1 cabine intérieure PMR, 2 places |
| `CHIEN-001` | Mega Serena | Couple avec son chien | 1 cabine extérieure acceptant les animaux |
| `SUITE-001` | Mega Serena | Couple sans véhicule | 1 suite |
| `DEMO-FAC-001` | Fac (démonstration) | Test de guidage dans le bâtiment | 1 « cabine » intérieure (salles 7213 et 8014) |

Règles :
- on ne propose que la catégorie payée, avec assez de places, accessible ou acceptant les animaux si besoin, et libre sur cette traversée ;
- un nouveau choix remplace le précédent ;
- deux passagers ne peuvent jamais obtenir la même cabine : la clé (traversée, cabine) de la table `Affectation` le garantit dans la base.

**Cabine attribuée par défaut** : comme sur le site réel, chaque réservation arrive avec une cabine attribuée d'office (`statut: "ATTRIBUEE_PAR_DEFAUT"`). Un choix validé passe le statut à `CONFIRMEE`. La vraie règle d'attribution n'est pas connue : la nôtre est fictive (`cabines.parDefaut` dans `data/fictif/reservations.json`).

Les attributs des cabines (type, capacité, PMR, animaux, serrure connectée) viennent du catalogue du navire (`navires/<CODE>/catalogue.json`). Ceux qui sont inventés y sont marqués `source: fictif` et sortent dans `champsFictifs`.

## Organisation du code

```
app/
  main.py              application, CORS
  navires/             bibliothèque cf-navire/1
    modele.py            lecture et écriture d'un modèle (un fichier GeoJSON par type d'élément)
    depot.py             brouillon, versions publiées
    validation.py        contrôles (schéma, références, géométrie, règles métier)
    graphe.py            graphe de circulation calculé depuis les espaces et les portes
    itineraire.py        itinéraire et consignes
    compilation.py       plan SVG, paquet hors ligne, affiches QR
    imdf.py              export IMDF (archive Apple)
    service.py           cache des réseaux, fermetures du jour
    importeurs/          amorçage d'un navire depuis ses sources (fac, Mega Serena)
  importation/         reconstruit la base depuis les navires publiés et data/
  reservations.py      règles du choix de cabine
  paquet.py            paquet du passager, empreinte et ETag
  routes/              etat, flotte, reservations, atelier
tests/                 API, navires et atelier, choix de cabine, sources
```

Positions en mètres, dans le repère du navire : x vers l'avant, y vers bâbord (pour la fac : x vers l'est, y vers le nord).
