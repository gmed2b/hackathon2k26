# back/

L'API et les données du projet (L3).

- **Contrat avec le front** : [../docs/contrat-api.md](../docs/contrat-api.md). La documentation de toutes les routes est générée par l'API sur `/docs`.
- **Les navires** ne sont pas dans le back. Ils sont dans [../navires/](../navires/README.md), au format `cf-navire/1` (profil IMDF), un dossier par navire : `MSE` pour le Mega Serena, `FAC` pour le bâtiment de la fac qui joue le navire de la démo. On les édite et on les publie avec l'atelier ([../atelier/](../atelier/README.md)). Le back sert la dernière version publiée.
- **Données réelles** : les vrais départs Toulon ↔ Bastia, avec leurs sources ([data/reel/](data/reel/README.md)).
- **Données fictives** : l'affectation des navires aux départs, les réservations de démo et les cabines déjà prises (`data/fictif/`). Voir « D'où viennent les données ».

## Lancer

Il faut [uv](https://docs.astral.sh/uv/). Depuis `app/back/` :

```
uv sync                              # installe les dépendances
uv run python -m app.importation     # construit navire.db depuis les navires publiés et data/
uv run fastapi dev app/main.py       # API sur http://127.0.0.1:8000, documentation sur /docs
```

L'API refuse de démarrer si `navire.db` n'existe pas. Après une publication dans l'atelier ou une modification de `data/`, relancer l'import puis l'API : la base est reconstruite de zéro, et les choix de cabine faits pendant une démo sont effacés.

Tests : `uv run pytest` (43 tests : API, navires et atelier, choix de cabine, sources).

## Réglages (variables d'environnement)

| Variable | Défaut | Rôle |
|---|---|---|
| `NAVIRES` | `../navires` | Dossier des navires (brouillons, versions publiées, fermetures) |
| `ATELIER_JETON` | aucun | Jeton exigé par `/atelier` (`Authorization: Bearer …`). Sans jeton, l'atelier n'accepte que les appels de la machine elle-même |
| `DONNEES_FICTIVES` | `toutes` | `aucune`, ou une liste parmi `traversees`, `reservations`, `occupation` |
| `BASE_DE_DONNEES` | `navire.db` | Fichier SQLite construit par l'import |
| `ORIGINES_AUTORISEES` | `localhost` et `127.0.0.1`, tous ports | Expression régulière des origines autorisées à appeler l'API depuis un navigateur |

## Pourquoi FastAPI et SQLite

- **FastAPI** génère la spécification OpenAPI et la page `/docs` à partir du code : c'est le contrat vivant, que l'équipe Java de Corsica Ferries peut lire. Python est aussi à l'aise pour le gros du travail : la géométrie des plans (shapely) et le graphe des déplacements (networkx).
- **SQLite** : rien à installer, un seul fichier reconstruit en une commande. La clé `(traversée, cabine)` de la table `Affectation` empêche deux passagers d'obtenir la même cabine, même s'ils valident à la même seconde. SQLModel permettrait de passer à une autre base en changeant l'adresse de connexion (non testé).

## Routes

| Route | Contenu |
|---|---|
| `GET /sante`, `GET /sources` | Le service répond ; origine de chaque domaine de données (`reel`, `reel+fictif`, `fictif`, `vide`) |
| `GET /flotte` | Navires publiés : code, nom, type, version, ponts, nombre de cabines |
| `GET /flotte/{code}` | Modèle publié (`cf-navire/1`) et catalogue, avec `ETag` |
| `GET /flotte/{code}/plans/{pont}` | Plan SVG d'un pont, compatible avec le module d'enregistrement GWT (`data-name` = numéro de cabine). `{pont}` est l'identifiant du pont (`MSE:level:pont-7`) ou sa fin (`pont-7`, `R1`), pas son numéro |
| `GET /flotte/{code}/itineraire?de=…&a=…&pmr=false` | Itinéraire avec consignes en français, fermetures comprises. Points : identifiant du modèle, numéro de cabine, code ou contenu d'un QR (`7A`, `cfnav://MSE/repere/7A`), position `pos:<id du pont>:<x>:<y>` |
| `GET /flotte/{code}/paquet` | Paquet hors ligne du navire (`paquet-navire/2`) : modèle, catalogue, graphe de circulation, fermetures. `ETag` / `304` |
| `GET /flotte/{code}/reperes/{cle}` | Ce que désigne un QR scanné ou une plaque lue |
| `GET /flotte/{code}/cabines/{numero}` | Une cabine : forme, centre, côté, tranche et attributs du catalogue |
| `GET /reservation/{id}/cabines` | **Contrat** : cabines proposées et cabines de la réservation |
| `POST /reservation/{id}/cabines` | **Contrat** : valider le choix, `{ "cabinesChoisies": ["7233"] }` |
| `GET /reservation/{id}/paquet` | Paquet du passager (`paquet-passager/2`) : réservation, navire et itinéraires calculés d'avance. `ETag` / `304` |
| `/atelier/…` | Back-office de la flotte : brouillon, contrôles, publication, versions, fermetures, affiches QR, export IMDF. Voir [../atelier/README.md](../atelier/README.md) |

Les erreurs suivent le format du contrat : `{ "erreur": { "code", "message", "details" } }`. Un corps mal formé donne `400 REQUETE_INVALIDE`, et non le `422` habituel de FastAPI.

### Le choix de cabine (API simulée)

Toutes les réservations sont sur la traversée Toulon → Bastia du 12/12/2026, sauf celle de la fac.

| Réservation | Navire | Persona | Catégorie payée | Cabine par défaut |
|---|---|---|---|---|
| `FAMILLE-001` | Mega Serena | Famille en voiture (2 adultes, 2 enfants) | 1 cabine extérieure, 4 places | 8466 |
| `EXEMPLE-001` | Mega Serena | Groupe de l'exemple du contrat, en voiture | 2 cabines intérieures, 4 places | 7434 et 8423 |
| `PMR-001` | Mega Serena | Couple dont une personne à mobilité réduite, en voiture | 1 cabine intérieure PMR, 2 places | 7327 |
| `CHIEN-001` | Mega Serena | Couple avec son chien, en voiture | 1 cabine extérieure acceptant les animaux, 2 places | 7459 |
| `SUITE-001` | Mega Serena | Couple sans véhicule | 1 suite, 2 places | 8113 |
| `DEMO-FAC-001` | Fac (démonstration) | Test de guidage dans le bâtiment | 1 « cabine » intérieure, 2 places (salles 7213 et 8014) | 8014 |

Règles :
- on ne propose que la catégorie payée, avec assez de places, accessible ou acceptant les animaux si besoin, et libre sur cette traversée ;
- un nouveau choix remplace le précédent, y compris la cabine attribuée par défaut ;
- deux passagers ne peuvent jamais obtenir la même cabine sur une traversée.

**Cabine attribuée par défaut** : comme sur le site réel, chaque réservation arrive avec une cabine attribuée d'office (`statut: "ATTRIBUEE_PAR_DEFAUT"`). Un choix validé passe le statut à `CONFIRMEE`. La vraie règle d'attribution n'est pas connue : nos cabines par défaut sont écrites à la main (`cabines.parDefaut` dans `data/fictif/reservations.json`).

**Paquet du passager** : on ne sait pas dans quelle zone de garage la voiture sera garée. Le paquet contient donc les trajets entre **chaque** zone de garage et chaque cabine de la réservation, dans les deux sens, avec et sans marches. Sans véhicule (`SUITE-001`), il n'y a aucun itinéraire.

## D'où viennent les données

Règle du projet : rien d'inventé ne passe pour vrai. Chaque élément servi par l'API porte son étiquette.

| Champ | Sens |
|---|---|
| `source` | `reel` (source citée), `a_verifier` (douteux ; utilisé pour les ponts dont la hauteur est estimée) ou `fictif` (inventé pour la démo) |
| `aVerifier` | les champs douteux de l'élément (pour une cabine : `position` si elle est estimée ou interpolée) |
| `champsFictifs` | les champs inventés de l'élément |

**Ce qui est fictif** :

| Quoi | Où | Détail |
|---|---|---|
| Le navire de chaque départ | `data/fictif/traversees.json` | Les départs sont réels, mais le site officiel ne dit pas quel navire les assure. Les quatre départs sont attribués au Mega Serena (`champsFictifs: ["navire"]`) |
| La traversée de la fac | `data/fictif/traversees.json` | Entièrement inventée (Corte → Corte, 12/12/2026) |
| Les 6 réservations | `data/fictif/reservations.json` | Le défi demande lui-même une API simulée |
| Les cabines déjà prises | `data/fictif/occupation.json` | Environ 60 % des cabines de chaque traversée, tirées au hasard une fois. Au moins 4 cabines compatibles restent libres pour chaque réservation |
| Les attributs des cabines (catégorie, capacité, PMR, animaux, serrure connectée) | `navires/<CODE>/catalogue.json` | Tous fictifs, pour le Mega Serena (432 cabines) comme pour la fac. Ils sortent dans `champsFictifs` |

Chaque fichier fictif commence par un `_avertissement`. Le générateur qui les a produits a été retiré : ces fichiers se modifient à la main.

**Fusion réel et fictif** (`app/sources.py`, seul endroit qui choisit) : pour un même identifiant, un champ réel l'emporte ; un champ que le réel déclare `inconnu` est pris dans le fictif, s'il est allumé, et listé dans `champsFictifs`. Remplacer une donnée fictive revient donc à compléter `data/reel/`.

**L'interrupteur `DONNEES_FICTIVES`** : avec `aucune`, l'import ne garde que le réel. Comme aucun départ réel n'a de navire connu, la base n'a alors ni traversée ni réservation : l'API répond `404 RESERVATION_INCONNUE`. Les attributs des cabines, eux, ne dépendent pas de cet interrupteur (ils viennent du catalogue publié).

`GET /sources` donne, pour chaque domaine, ses fichiers et son statut.

## Organisation du code

```
app/
  main.py              application, CORS, gzip
  config.py            variables d'environnement
  db.py                session SQLite
  erreurs.py           erreurs au format du contrat
  modeles.py           tables SQLite
  schemas.py           formes des réponses (camelCase)
  sources.py           domaines de données, fusion réel et fictif
  reservations.py      règles du choix de cabine
  paquet.py            paquet du passager, empreinte et ETag
  navires/             bibliothèque cf-navire/1
    modele.py            lecture et écriture d'un modèle (un fichier GeoJSON par type d'élément)
    depot.py             brouillon, versions publiées
    validation.py        contrôles (schéma, références, géométrie, règles métier)
    graphe.py            graphe de circulation calculé depuis les espaces et les portes
    itineraire.py        itinéraire et consignes
    compilation.py       plan SVG, paquet hors ligne, affiches QR
    imdf.py              export IMDF (archive zip)
    service.py           cache des réseaux, fermetures
    importeurs/          amorçage d'un navire depuis ses sources (fac, Mega Serena)
  importation/         reconstruit la base depuis les navires publiés et data/
  routes/              etat, flotte, reservations, atelier
tests/                 API, navires et atelier, choix de cabine, sources
```

Positions en mètres, dans le repère du navire : x vers l'avant, y vers bâbord (pour la fac : x vers l'est, y vers le nord).

## Limites

- **Tout le choix de cabine est simulé** : réservations, cabines déjà prises, navire de chaque départ et attributs des cabines (voir plus haut). Les dates des traversées sont fixes (10 au 13/12/2026).
- **La base est jetable** : chaque import l'efface, choix de cabine compris. Après une publication, il faut relancer l'import puis l'API à la main.
- **Pas de prix, de modèle de véhicule ni de nom de passager** : l'API ne les fournit pas, et le front ne les affiche pas.
- **Zone de garage inconnue** : le paquet du passager calcule les trajets depuis toutes les zones de garage du navire.
- **Durées estimées** : la durée d'un itinéraire repose sur une vitesse de marche supposée (1,2 m/s, 0,8 m/s en PMR) et 30 s d'attente par ascenseur (`duree_estimee: true`).
- **Accès à l'atelier** : un seul jeton partagé, pas de comptes. Le nom de l'auteur (`X-Auteur`) est déclaratif.
- **Publication sans verrou** : le numéro de version est le nombre de fichiers `v*.json` plus un (`depot.publier`). Si un fichier de version manque ou si deux publications partent en même temps, une version existante peut être écrasée.
- **Pas de contrôle de concurrence sur le brouillon** : deux personnes qui modifient le même brouillon s'écrasent. La route `/empreinte` existe, mais aucune écriture ne la vérifie.
- **Les fermetures n'expirent pas** : un ascenseur fermé le reste jusqu'à ce qu'on le rouvre dans l'atelier.
- **Bug connu** : `champsFictifs` mélange les noms de champs, `accessiblePMR` en camelCase mais `animaux_acceptes` et `serrure_connectee` en snake_case (`app/importation/importer.py`).
- **Non fait** : la météo et l'assistant envisagés au départ ne sont pas dans le back (la pastille de l'état de la mer du front appelle Open-Meteo directement).
