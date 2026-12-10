# back/

API et données (L3).

- **Stack** : Python + FastAPI, base SQLite, paquet JSON par navire pour le mode hors ligne. Options étudiées et raisons du choix : [CHOIX-TECHNIQUES.md](CHOIX-TECHNIQUES.md).
- **Contrat avec le front** : [../docs/contrat-api.md](../docs/contrat-api.md). La documentation à jour de toutes les routes est générée par l'API sur `/docs`.
- **Données sources** : plans SVG du mentor dans `data/plans/` (fond du navire, ponts 7, 8 et 11 du Mega Serena).
- **Données réelles** : ce qu'on sait du Mega Serena par des sources publiques (panneau de bord, site officiel, presse, Wikipédia), sourcé élément par élément : [data/reel/](data/reel/README.md).
- **Données fictives** : ce qui manque est inventé, rangé dans `data/fictif/`, étiqueté et remplaçable domaine par domaine. Plan : [DONNEES-FICTIVES.md](DONNEES-FICTIVES.md).

## Lancer

Il faut [uv](https://docs.astral.sh/uv/). Depuis `app/back/` :

```
uv sync                              # installe les dépendances
uv run python -m app.importation     # construit navire.db depuis data/
uv run fastapi dev app/main.py       # API sur http://127.0.0.1:8000, documentation sur /docs
```

Après toute modification de `data/`, relancer l'import : la base est reconstruite de zéro, et les choix de cabine faits pendant une démo sont effacés.

Les fichiers de `data/fictif/` sont versionnés : inutile de les régénérer pour lancer l'API. Si l'on change une règle d'invention dans `scripts/generer_fictif.py` :

```
uv run python -m scripts.generer_fictif   # réécrit data/fictif/ (graine fixe : même résultat à chaque fois)
uv run python -m app.importation
```

Tests : `uv run pytest`. Un test vérifie que les fichiers versionnés sont exactement ceux du générateur.

## Réglages (variables d'environnement)

| Variable | Défaut | Rôle |
|---|---|---|
| `DONNEES_FICTIVES` | `toutes` | `aucune` pour n'importer que le réel, ou une liste comme `lieux,garages` |
| `BASE_DE_DONNEES` | `navire.db` | Fichier SQLite construit par l'import |
| `ORIGINES_AUTORISEES` | `localhost`, tous ports | Expression régulière des origines autorisées à appeler l'API depuis un navigateur |

## Routes (version 0.2)

| Route | Contenu |
|---|---|
| `GET /sante` | Le service répond |
| `GET /sources` | Origine de chaque domaine de données : réel, fictif ou vide |
| `GET /navires`, `GET /navires/{code}` | Le navire (`MSE`), avec ses chiffres et leurs sources |
| `GET /navires/{code}/ponts` | Les 12 ponts, leur usage, le fichier de plan s'il existe |
| `GET /navires/{code}/cabines?pont=7` | Les cabines : champs du contrat et position sur le plan |
| `GET /navires/{code}/cabines/{numero}` | Une cabine |
| `GET /navires/{code}/lieux?pont=9&type=bar` | Lieux à bord et fiches identité |
| `GET /navires/{code}/garages` | Zones de garage et escalier de même couleur |
| `GET /navires/{code}/traversees` | Traversées du navire : vrais départs, navire affecté fictif |
| `GET /reservation/{id}/cabines` | **Contrat** : cabines proposées à une réservation et cabines déjà choisies |
| `POST /reservation/{id}/cabines` | **Contrat** : valider le choix, `{ "cabinesChoisies": ["7233"] }` |
| `GET /plans/{fichier}.svg` | Les plans SVG tels que fournis |

Chaque élément porte `source`, `aVerifier` et `champsFictifs` : le front peut afficher « À vérifier » ou « Donnée fictive » sur le bon champ. Les erreurs suivent le format du contrat : `{ "erreur": { "code", "message", "details" } }`. Un corps mal formé reçoit `400 REQUETE_INVALIDE`.

### Le choix de cabine (API simulée)

Réservations de démonstration, toutes sur Toulon → Bastia du 12/12/2026 à 17 h :

| Réservation | Persona | Catégorie payée |
|---|---|---|
| `FAMILLE-001` | Famille en voiture, traversée de nuit | 1 cabine extérieure, 4 places |
| `EXEMPLE-001` | Groupe de l'exemple du contrat | 2 cabines intérieures, 4 places |
| `PMR-001` | Couple dont une personne à mobilité réduite | 1 cabine intérieure PMR, 2 places |
| `CHIEN-001` | Couple avec son chien | 1 cabine extérieure acceptant les animaux |
| `SUITE-001` | Couple sans véhicule | 1 suite |

Règles :
- on ne propose que la catégorie payée, avec assez de places, accessible ou acceptant les animaux si besoin, et libre sur cette traversée ;
- un nouveau choix remplace le précédent ;
- deux passagers ne peuvent jamais obtenir la même cabine : la clé (traversée, cabine) de la table `Affectation` le garantit dans la base elle-même, et un test simule deux validations simultanées.

**Ajouts au contrat** (à valider avec le front), tous facultatifs à lire :
- `categorie`, `placesParCabine`, `traversee` et `source` dans la réponse de `GET` ;
- les étiquettes `source`, `aVerifier`, `champsFictifs` et la position sur le plan dans chaque cabine.

Les codes d'erreur sont exactement ceux du contrat.

## Organisation du code

```
app/
  main.py              création de l'application, CORS, plans servis sous /plans
  config.py            réglages
  sources.py           registre des domaines, interrupteur DONNEES_FICTIVES, fusion réel / fictif
  reservations.py      règles du choix de cabine
  modeles.py           tables SQLite
  schemas.py           formes des réponses (camelCase, comme le contrat)
  erreurs.py           erreurs au format du contrat
  routes/              routes de l'API
  importation/
    svg.py             lecture des plans : une cabine par groupe <g data-name="7101">
    importer.py        reconstruit la base depuis data/
scripts/
  generer_fictif.py    génère data/fictif/ avec une graine fixe
tests/                 plans, fusion réel / fictif, générateur, API, choix de cabine
```

Les coordonnées sont en unités des plans SVG : environ 10 unités par mètre, la proue en haut (y croît de la proue vers la poupe).
