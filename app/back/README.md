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

Après toute modification de `data/`, relancer l'import : la base est reconstruite de zéro.

Tests : `uv run pytest`

## Réglages (variables d'environnement)

| Variable | Défaut | Rôle |
|---|---|---|
| `DONNEES_FICTIVES` | `toutes` | `aucune` pour n'importer que le réel, ou une liste comme `lieux,garages` |
| `BASE_DE_DONNEES` | `navire.db` | Fichier SQLite construit par l'import |
| `ORIGINES_AUTORISEES` | `localhost`, tous ports | Expression régulière des origines autorisées à appeler l'API depuis un navigateur |

## Routes (version 0.1, lecture seule)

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
| `GET /plans/{fichier}.svg` | Les plans SVG tels que fournis |

Chaque élément porte `source`, `aVerifier` et `champsFictifs` : le front peut afficher « À vérifier » ou « Donnée fictive » sur le bon champ. Les erreurs suivent le format du contrat : `{ "erreur": { "code", "message", "details" } }`.

Les routes du contrat (`/reservation/{id}/cabines`) arrivent avec l'étape 2 : elles ont besoin des traversées et réservations fictives.

## Organisation du code

```
app/
  main.py              création de l'application, CORS, plans servis sous /plans
  config.py            réglages
  sources.py           registre des domaines, interrupteur DONNEES_FICTIVES, fusion réel / fictif
  modeles.py           tables SQLite
  schemas.py           formes des réponses (camelCase, comme le contrat)
  erreurs.py           erreurs au format du contrat
  routes/              routes de l'API
  importation/
    svg.py             lecture des plans : une cabine par groupe <g data-name="7101">
    importer.py        reconstruit la base depuis data/
tests/                 plans, fusion réel / fictif, API
```

Les coordonnées sont en unités des plans SVG : environ 10 unités par mètre, la proue en haut (y croît de la proue vers la poupe).
