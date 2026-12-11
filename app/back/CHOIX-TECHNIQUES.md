# Choix techniques du back-end

> Décision prise le 10/12/2026 sur la branche `back`. Ce document sert aussi de support pour l'oral : le règlement demande de pouvoir expliquer et défendre chaque choix.

**Retenu : Python + FastAPI pour l'API, SQLite comme base, et un paquet JSON par navire pour le mode hors ligne.**

## 1. Ce qui guide le choix

Quatre contraintes, tirées du [défi](../docs/defi.md) et du [briefing du mentor](../docs/briefing-mentor.md) :

1. **Pas de réseau à bord.** Le passager doit avoir sur son téléphone, avant l'embarquement, tout ce dont il aura besoin en mer : plans, cabines, lieux, itinéraires.
2. **Le back est mince.** Les réservations restent dans les systèmes de Corsica Ferries. Notre back se limite à l'API simulée du [contrat](../docs/contrat-api.md) (deux routes), aux données du navire et à quelques extras (météo, assistant).
3. **On se branche, on ne reconstruit pas.** Le moteur de réservation est en GWT (Java) et l'application mobile en React Native affiche notre front dans une webview : le seul lien entre eux et nous est une API REST.
4. **Deux jours, une personne sur le back** (le L3, avec son agent), et un jury qui note d'abord la réflexion, l'expérience utilisateur et l'intégration.

Conséquence : le back est surtout un **compilateur de données**. Il lit les plans, les vérifie, les enrichit (distances, accès PMR), les range dans une base, puis les sert de deux façons : une petite API REST, et un paquet JSON que le téléphone télécharge avant le départ.

```
plans SVG du mentor ──┐
                      ├──► import (Python) ──► SQLite ──► FastAPI ──┬──► API REST du contrat (choix de cabine)
contenu des lieux ────┘                                             ├──► paquet JSON du navire (hors ligne)
(fichiers JSON)                                                     └──► extras en ligne : météo, assistant
```

## 2. Technologie du back

### Options étudiées

| | Python + FastAPI | TypeScript + Hono | Java 21 + Spring Boot |
|---|---|---|---|
| Documentation de l'API | générée automatiquement (`/docs`, OpenAPI) | possible avec `@hono/zod-openapi`, à configurer | possible avec springdoc-openapi |
| Lecture des plans, graphe des déplacements | très à l'aise (networkx) | moins confortable | correct (JGraphT), plus verbeux |
| Code partagé avec le front | non : types TypeScript générés depuis OpenAPI | oui : types et itinéraire communs | non |
| Vitesse en 48 h | rapide | moyenne (mise en place TypeScript) | lente (beaucoup de code par fonctionnalité) |
| Lien avec Corsica Ferries | par REST | par REST | par REST, et même langage que leur serveur |

### Pourquoi Python + FastAPI

- **Le contrat devient vivant.** FastAPI génère la spécification OpenAPI et une page `/docs` cliquable à partir de nos modèles. C'est la preuve d'intégration à montrer au jury (critère n° 3) : l'équipe Java de Corsica Ferries peut générer un client depuis ce fichier, et le front en tire ses types TypeScript (`openapi-typescript`).
- **Les erreurs du contrat sont presque gratuites.** Pydantic valide ce qui entre ; les réponses `400`, `404` et `409` du contrat s'écrivent en quelques lignes.
- **Le gros du travail, c'est la donnée.** Lire les SVG, calculer les positions réelles, construire le graphe des déplacements, vérifier que chaque cabine est atteignable, calculer les distances : c'est là que Python est le plus fort.
- **Les extras suivent.** Appel à Open-Meteo, assistant IA avec la clé gardée côté serveur : bibliothèques mûres et simples.
- **C'était déjà la proposition** de [CLAUDE.md](../CLAUDE.md) : rien à renégocier avec le front.

### Pourquoi pas les autres

- **TypeScript + Hono.** Son vrai atout : partager le code d'itinéraire entre le serveur et le téléphone. Cet atout fond, car on calcule à l'import tout ce qui peut l'être (distance de chaque cabine à l'escalier de son garage, au restaurant, à la zone hygiène animaux). Il ne reste côté téléphone que la recherche d'un chemin de A à B, quelques dizaines de lignes de JavaScript. En échange, il faudrait un dossier `shared/` commun au front et au back, contraire à la règle « chacun son dossier », et une mise en place plus longue.
- **Java + Spring Boot.** L'argument « même langage que Corsica Ferries » est plus faible qu'il n'y paraît : leur moteur nous parle par REST et par une webview, quel que soit notre langage. Le coût, lui, est réel : beaucoup de code par fonctionnalité, donc moins de prototype à montrer (critère n° 6), et la machine virtuelle Java est la plus lourde à faire tourner sur un serveur à bord.

### Ce qui nous ferait changer d'avis

Une stack imposée par le mentor prime (voir la section Stack de [CLAUDE.md](../CLAUDE.md)). À ce jour, le briefing ne cite que React Native (application mobile) et GWT/Java (réservation), rien pour notre back.

### Outils

Python 3.11 ou plus, uv pour l'environnement, FastAPI, Pydantic, SQLModel (un même modèle pour la base et pour l'API), networkx pour le graphe, httpx pour les appels externes, pytest pour les tests.

## 3. Stockage des données

### Options étudiées

| | SQLite + paquet JSON | PostgreSQL (Docker) | Fichiers JSON seuls |
|---|---|---|---|
| Installation | aucune (inclus dans Python) | Docker sur deux PC Windows | aucune |
| Deux choix simultanés de la même cabine | refusé par la base → `409` | refusé par la base → `409` | les deux peuvent réussir |
| Démo | un fichier, reconstruit en une commande | un service à lancer avant le pitch | un fichier |
| Serveur à bord (intranet) | tel quel | un service de plus | tel quel |
| Passage en production | changer l'adresse de la base | déjà prêt | à réécrire |

### Pourquoi SQLite + JSON

- **Rien à installer, rien à lancer.** Un seul fichier, reconstruit depuis les plans en une commande : la démo est reproductible et ne dépend d'aucun service.
- **La base garantit la règle métier.** Une cabine se réserve pour une traversée, pas pour un navire : la 7023 peut être libre mardi et prise mercredi. Les choix sont donc enregistrés par (traversée, numéro de cabine) avec une contrainte d'unicité. Si deux familles cliquent la même cabine à la même seconde, la base refuse la seconde et l'API renvoie `409 CABINE_INDISPONIBLE`. C'est aussi un argument de sécurité (critère n° 8).
- **Le JSON garde son meilleur rôle.** C'est le format du paquet hors ligne que le téléphone télécharge, avec une empreinte pour ne le retélécharger que s'il a changé. C'est aussi le format des fichiers de contenu (description des lieux, horaires, photos) que M1 et M2 peuvent modifier sans toucher au code ; l'import les charge dans SQLite.
- **Évolutif sans le construire.** SQLModel repose sur SQLAlchemy : brancher plus tard une autre base revient à changer une adresse de connexion. On peut le dire au jury sans le coder.

### Pourquoi pas les autres

- **PostgreSQL.** C'est ce qu'on choisirait en production, mais ici il coûte une installation Docker sur deux machines Windows et un service de plus à faire tourner pendant la démo. Ses extensions (PostGIS, pgRouting) n'apportent rien pour un graphe que networkx traite en mémoire.
- **JSON seul.** Pas de transaction : deux choix simultanés peuvent obtenir la même cabine, et un plantage pendant une écriture peut abîmer le fichier. Validation et requêtes seraient à écrire à la main.
- **Services hébergés (Firebase, Supabase, MongoDB Atlas).** Ils ne fonctionnent plus quand le navire quitte le port et ajoutent un sous-traitant de données au dossier RGPD.

## 4. Ce que contiennent les plans SVG reçus

Fichiers du mentor reçus le 10/12/2026, rangés depuis le 11/12 dans `navires/MSE/sources/svg-checkin/` (sources du modèle `cf-navire/1`, voir [navires/README.md](../navires/README.md)) : le fond du navire (`MSE-Background.svg`) et les ponts 7, 8 et 11 du Mega Serena (code `MSE`).

- **Une cabine = un groupe** `<g data-name="7101">` qui contient sa forme (`<rect>` ou `<path>`) et son numéro (`<text>`). Les groupes sont rangés par zone (`AV`, `CE1`, `AR`) et par côté (`gauche`, `centre`, `droite`). Les positions passent par des `transform` imbriqués : l'import doit calculer les coordonnées réelles.
- **Cabines visibles** : pont 7 : 218 (de 7101 à 7466) ; pont 8 : 172 (de 8101 à 8466) ; pont 11 : 42 (de 1151 à 1192). Les cabines du pont 11 commencent par « 11 », pas par « 1 » : le pont se lit dans le nom du fichier, jamais dans le numéro. Sur ce même pont, les numéros se suivent le long de chaque rangée (1151 à 1162 sur la rangée côté coque) : la règle « pair d'un bord, impair de l'autre » relevée sur le Mega Express ne vaut pas ici. Le bord d'une cabine se lit donc dans sa position, pas dans son numéro. En revanche, sur les ponts 7 et 8, la centaine dit où se trouve la cabine le long du navire : les 71xx sont dans le premier quart à l'avant, les 74xx dans le dernier à l'arrière. C'est vérifié sur les SVG et sur le panneau de bord (voir `data/reel/`).
- **Les ponts ont le même cadre** (`viewBox` 330 × 1750). Vérifié depuis avec le plan de l'application officielle : les ponts 7 et 8 s'y superposent exactement. Le pont 11, lui, est un schéma (bloc trop à l'arrière et trop long) : l'import le recale sur le plan du chantier (voir `data/reel/README.md`).
- **Les éléments en commentaire ne sont pas affichés et ne s'importent pas tels quels.** La cabine « 6328 » du pont 8 est en commentaire et placée hors du plan : un reste d'un autre fichier, pas une vraie cabine.
- **Escaliers et ascenseurs** (classes `cls-esc` et `cls-com`) existent mais sont tous en commentaire, aux mêmes coordonnées sur les trois ponts. L'ascenseur du pont 7 y est copié trois fois au même endroit, et deux escaliers du pont 8 sont rangés hors du plan. Les cages d'escalier étant alignées d'un pont à l'autre, certaines positions sont peut-être justes, mais on ne s'en sert pour l'itinéraire qu'après vérification (mentor, ou plans de ponts dans `references/02-plans-ponts/`).
- **Ce qui n'est pas dans les SVG.** Toutes les cabines ont la même classe `cls-1` : ni type (hublot, PMR, animaux, serrure connectée), ni lieux (restaurants, boutiques, zones pour les chiens, information, garages). Le type vient de l'API simulée (champs du contrat). Les lieux viennent de [data/reel/lieux.json](data/reel/lieux.json), tirés du panneau de bord et du site officiel. Les cabines le long de la coque sont dessinées avec une encoche sur la paroi extérieure, ce qui évoque un hublot : **hypothèse à faire confirmer par le mentor** avant de l'afficher (règle « Pas de faux »).
- **Ponts sans plan.** Seuls les ponts 7, 8 et 11 ont un SVG. Grâce au panneau de bord, on sait ce que contiennent les autres : garages aux ponts 3, 5 et 6, espaces publics aux ponts 9 et 10 (voir [data/reel/ponts.json](data/reel/ponts.json)). Leurs plans restent à demander au mentor.

## 5. Les idées de l'équipe et leur effet sur ces choix

Toutes ne seront pas faites. Aucune ne demande PostgreSQL ou Java.

| Idée | Ce que le back doit faire | Effet sur le choix |
|---|---|---|
| Mode hors ligne | Produire le paquet JSON versionné : cabines, lieux, graphe, QR codes, météo. Fait : paquet du navire (graphe compris) et paquet du passager (itinéraires calculés d'avance), avec empreinte et `ETag`. Restent les QR codes et la météo | Principal moteur : un back qui compile des données |
| Intranet du bateau avec le portail | Faire tourner la même API sur une machine à bord, sans internet | SQLite et un seul processus : rien à changer |
| État de la mer (Open-Meteo) | Récupérer la prévision de la traversée en construisant le paquet | Lisible hors ligne ; valorise l'open data (critère n° 9). L'offre gratuite est réservée à l'usage non commercial : un vrai déploiement demanderait leur offre payante. Citer la source (licence CC BY 4.0) |
| Altitude pour changer d'étage | Stocker la hauteur de chaque pont (fait : `altitudeM`, plan du chantier) | Une page web n'a pas accès au baromètre : la mesure doit venir de l'application React Native, recalée à chaque scan de QR code |
| Cacher les cabines déjà réservées | Disponibilité par traversée et contrainte d'unicité | Exclut le JSON seul |
| Mode PMR | Typer les liaisons du graphe (escalier, ascenseur, rampe) et chercher un chemin sans escalier | Modèle de données, pas de technologie |
| Fiche identité pour chaque élément | Table des lieux avec un champ libre, alimentée par les fichiers de contenu | Colonnes JSON de SQLite |
| Passager avec chien | Il n'y a pas de chenil : le chien reste avec son maître. Il faut localiser les zones hygiène animaux (réelles, ponts 7 et 10) ; le champ `animauxAcceptes` est déjà dans le contrat | Aucun |
| Recommandation de cabines | Calculer à l'import les atouts de chaque cabine : distance à l'escalier de son garage, au restaurant, à la zone hygiène animaux, aux zones bruyantes. Pour le mal de mer, le milieu du navire et les ponts bas bougent moins | networkx ; montrer un classement et ses raisons, jamais une note inventée |
| Mini agent IA, chat et vocal | Côté serveur uniquement (la clé ne va jamais dans le front), et en ligne : donc au check-in | Rien à changer. La voix marche dans les navigateurs, mal dans les webviews |
| Prévenir ou non de sa présence à bord | Consentement explicite, données effacées au débarquement | Demande l'intranet ; argument sécurité et RGPD |
| Couleurs selon l'affluence | Compter les scans de QR codes anonymes par zone sur un quart d'heure et pousser le résultat en direct | Demande l'intranet ; sans vraies données, l'afficher comme simulé |
| Simple d'utilisation | Faire les calculs côté back pour que l'écran propose peu de choix, mais les bons | Aucun |
