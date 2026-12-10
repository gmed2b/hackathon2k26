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
uv run python -m app.importation     # construit navire.db depuis data/ (environ 15 s, graphe du paquet hors ligne compris)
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
| `ORIGINES_AUTORISEES` | `localhost` et `127.0.0.1`, tous ports | Expression régulière des origines autorisées à appeler l'API depuis un navigateur. Déployé, y mettre l'origine qui sert le module (dans une iframe, c'est celle du module, pas celle de la page hôte), par exemple `https://module\.exemple\.fr` |

## Routes (version 0.4)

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
| `GET /navires/{code}/liaisons` | Escaliers et ascenseurs, avec leur couleur et les ponts desservis |
| `GET /navires/{code}/itineraire?depart=garage:5C-5D&arrivee=cabine:7233&pmr=false` | Itinéraire pas à pas, avec le tracé à dessiner sur chaque pont. Points : `cabine:7233`, `garage:5C-5D`, `lieu:dolce-vita`, et à l'arrivée `type:toilettes` pour le plus proche |
| `GET /navires/{code}/paquet` | Paquet hors ligne du navire : tout ce qui précède, plus le graphe de circulation au format du front. En-tête `ETag` : renvoyé dans `If-None-Match`, il donne `304` si rien n'a changé |
| `GET /reservation/{id}/paquet` | Paquet hors ligne du passager : ses cabines, ses itinéraires calculés d'avance, et le paquet du navire. Même `ETag` |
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

**Cabine attribuée par défaut** : comme sur le site réel (vidéo d'enregistrement), chaque réservation arrive avec une cabine attribuée d'office, dans `cabinesChoisies`, avec `statut: "ATTRIBUEE_PAR_DEFAUT"`. Le passager la garde ou en choisit une autre ; un choix validé passe le statut à `CONFIRMEE`. La vraie règle d'attribution n'est pas connue : la nôtre est tirée au hasard parmi les cabines compatibles et libres (`cabines.parDefaut` dans `data/fictif/reservations.json`).

**Ajouts au contrat**, tous facultatifs à lire, écrits dans [../docs/contrat-api.md](../docs/contrat-api.md) :
- `statut`, `vehicule`, `categorie`, `placesParCabine`, `traversee` et `source` dans la réponse de `GET` ;
- les étiquettes `source`, `aVerifier`, `champsFictifs` et la position sur le plan dans chaque cabine.

Les codes d'erreur sont exactement ceux du contrat.

### Les itinéraires

Exemple, de la voiture à la cabine :
1. « Depuis le garage 5C-5D, rejoignez l'escalier rouge (étoile de mer) : même couleur que votre zone. »
2. « Prenez l'escalier rouge (étoile de mer) et montez au pont 7. »
3. « Au pont 7, rejoignez la cabine 7233 (environ 10 m). »

Le navire est un graphe (`app/itineraires.py`) :
- **Ponts dessinés (7, 8, 11)** : on marche dans l'espace libre entre les cabines, découpé en cases d'environ 0,5 m. Le tracé suit donc les couloirs.
- **Ponts publics sans plan (9, 10)** : on va en ligne droite d'un escalier à l'autre, avec un détour forfaitaire de 20 %.
- **Garages (3, 5, 6)** : on ne traverse pas le pont entre les véhicules. On quitte sa zone par l'escalier ou l'ascenseur de sa couleur, et on y revient de même, comme l'indique la signalétique du bord.
- **Entre deux ponts** : escalier (8 m de marche équivalents par pont) ou ascenseur (20 m d'attente, plus 2 m par pont). Au-delà de trois ponts, l'ascenseur gagne.
- **Mode PMR** (`pmr=true`) : jamais d'escalier ; avec `type:toilettes`, seulement des toilettes accessibles.
- **Lieux** : `lieu:dolce-vita` va au Dolce Vita ; `type:toilettes` (ou `animaux`, `restaurant`, `bar`…) va au lieu de ce type le plus proche, et la réponse dit lequel dans `arrivee`. Exemple, pour un passager avec chien : `arrivee=type:animaux`.

Ce qui reste approximatif, et que la réponse dit (`aVerifier`, `avertissement`) :
- **Position des escaliers, ascenseurs et zones de garage** : lue sur le plan de l'application officielle.
- **Distances** : arrondies à 5 m.
- **Durée** : estimée à 1 m/s, escaliers et attente compris.
- **Garage** : on ne donne pas de distance pour rejoindre l'escalier depuis sa zone, car on ne sait pas où est garée la voiture.

Le graphe est construit au premier appel (environ 4 s), puis gardé en mémoire.

### Le mode hors ligne

On ne compte pas sur le réseau à bord : le téléphone télécharge un paquet avant d'embarquer.

**`GET /reservation/{id}/paquet`**, le paquet du passager, en un seul fichier (environ 700 Ko, 50 Ko compressé) :
- `reservation` : traversée, passagers (des nombres, aucun nom), véhicule, cabines choisies ;
- `itineraires` : calculés d'avance, même forme que `GET /itineraire`, à retrouver par `(depart, arrivee, pmr)`. De chaque cabine vers chacune des 9 zones de garage (s'il y a un véhicule : la zone n'est connue qu'à l'embarquement), vers chaque lieu et vers les autres cabines du groupe, et retour, avec et sans escalier. Pour une cabine : 128 itinéraires ;
- `plusProches` : pour chaque cabine, le lieu le plus proche de chaque type (`toilettes`, `animaux`, `restaurant`…), en mode normal et PMR ;
- `navire` : le paquet du navire ci-dessous.

Erreurs : `404 RESERVATION_INCONNUE`, et `409 CABINES_NON_CHOISIES` si aucune cabine n'est attribuée. Une réservation a toujours une cabine attribuée par défaut : son paquet est prêt avant même que le passager change de cabine.

**`GET /navires/{code}/paquet`**, le paquet du navire, le même pour tous : ponts, cabines, lieux, garages, escaliers et ascenseurs, origine des données (comme `/sources`), et le **graphe de circulation**. Il permet au front de calculer sur le téléphone un itinéraire qui n'est pas dans le paquet, par exemple depuis une cabine où l'on a scanné un QR code :
- **Format** : `NavigationGraph` du front (`front/src/types/navigation.ts`), avec le statut `brouillon` (calculé, pas validé par l'exploitant) et la source `deduit`. Identifiants des points comme dans `GET /itineraire` : `cabine:7233`, `lieu:dolce-vita`, `garage:5C-5D`, plus `palier:escalier-rouge:7` et `couloir:7:12`.
- **Ajouts au format** : le type de nœud `garage`, et `ligneDroite: true` sur les arêtes des ponts sans plan.
- **Taille** : 1 759 nœuds au lieu des 24 000 du graphe complet. On garde les couloirs empruntés par les plus courts chemins entre escaliers, lieux et cabines, et on les redresse en segments qui ne traversent aucune cabine. Sur 400 paires de points, la marche est 1,4 % plus longue en moyenne qu'avec le graphe complet, et au pire 14 % (`app/circulation.py`).
- **Longueurs** : en unités du plan. Pour un escalier ou un ascenseur, c'est un coût équivalent.
- **`stepFree`** : vrai partout sauf dans les escaliers. Il veut dire « sans escalier » ; les seuils et les portes ne sont pas vérifiés.

**Mise à jour** : chaque paquet porte une `empreinte`, aussi dans l'en-tête `ETag`. Le téléphone la renvoie dans `If-None-Match` : `304` si rien n'a changé, sinon le nouveau paquet (cabine changée, données corrigées). La date `genereLe` n'entre pas dans l'empreinte.

Le graphe compact est calculé par l'import (une dizaine de secondes) et rangé dans la base. Après un nouvel import, relancer l'API : elle garde le réseau et le paquet du navire en mémoire.

### Repère des coordonnées, pour le front

Toutes les positions servies (cabines, lieux, garages, escaliers, tracés) sont dans le repère des plans SVG du mentor : `x` de 0 à 330 en travers du navire (0 = bâbord, à gauche quand on regarde vers la proue), `y` de 0 à 1750 le long du navire (0 = proue). Environ 10,4 unités par mètre.

Le plan reconstruit par le front (`plan-navire-mse.svg`, proue à droite) tourne ce repère d'un quart de tour : dans le groupe `pont-N`, un point (x, y) de l'API se dessine en `(1750 - y, x)`. Les cabines y tombent exactement. Pour les lieux, garages, escaliers et le pont 11, mieux vaut lire les positions dans l'API que les recopier : on n'a ainsi qu'une seule source, et les tracés d'itinéraire tombent juste.

**Pont 11** : son plan SVG est un schéma. Le bloc de cabines y est environ 61 m trop à l'arrière et 11 % trop long, et les rangées intérieures ne sont pas à leur place. L'import le recale sur le plan du chantier (`recalage` dans `GET /ponts`) : une échelle et une origine par axe, plus les 18 cabines intérieures placées une par une. Les coordonnées servies incluent ce recalage : pour ce pont, dessiner les cabines de l'API plutôt que le SVG brut.

**Altitude** : `altitudeM` dans `GET /ponts` donne la hauteur des ponts 6 à 12, écrite sur le plan du chantier, pour l'idée « changer d'étage selon l'altitude ». Celle des ponts 1 à 5 est inconnue (`null`).

## Organisation du code

```
app/
  main.py              création de l'application, CORS, plans servis sous /plans
  config.py            réglages
  sources.py           registre des domaines, interrupteur DONNEES_FICTIVES, fusion réel / fictif
  reservations.py      règles du choix de cabine
  itineraires.py       graphe du navire et itinéraires pas à pas
  circulation.py       graphe compact du paquet hors ligne, au format du front
  paquet.py            paquets hors ligne du navire et du passager, empreinte et ETag
  modeles.py           tables SQLite
  schemas.py           formes des réponses (camelCase, comme le contrat)
  erreurs.py           erreurs au format du contrat
  routes/              routes de l'API
  importation/
    svg.py             lecture des plans : une cabine par groupe <g data-name="7101">
    importer.py        reconstruit la base depuis data/
scripts/
  generer_fictif.py    génère data/fictif/ avec une graine fixe
tests/                 plans, fusion réel / fictif, générateur, API, choix de cabine, itinéraires, paquets
```

Les coordonnées sont en unités des plans SVG : environ 10 unités par mètre, la proue en haut (y croît de la proue vers la poupe).
