# Données fictives : le plan

> Plan du 10/12/2026, écrit avant tout code. But : avoir assez de données pour construire et montrer le parcours complet, sans jamais faire passer une donnée inventée pour vraie (règle « Pas de faux » de [CLAUDE.md](../CLAUDE.md)), et pouvoir éteindre ou remplacer chaque donnée inventée sans toucher au code.

> **11/12/2026** : le navire (ponts, cabines, lieux, garages, escaliers) est maintenant un modèle `cf-navire/1` dans [navires/](../navires/README.md), où chaque élément dit d'où il vient (`cf.source`). Les attributs inventés des cabines sont dans le catalogue de chaque navire (`navires/<CODE>/catalogue.json`, `source: fictif`). Le générateur `scripts/generer_fictif.py` est retiré. Ici ne restent que les traversées, les réservations et l'occupation. Les sections ci-dessous gardent le plan d'origine.

## 1. Pourquoi

Les plans reçus ne donnent que les cabines des ponts 7, 8 et 11 : numéro, forme, position (détail dans [CHOIX-TECHNIQUES.md](CHOIX-TECHNIQUES.md), section 4). Il manquait tout le reste du parcours : types de cabines, escaliers fiables, lieux à bord, garages, QR codes, traversées et réservations. La recherche du 10/12 a comblé une partie de ces manques avec des sources réelles, rangées dans [data/reel/](data/reel/) : ponts, lieux, garages, escaliers. Le fictif ne complète plus que ce qui reste inconnu.

Sans données, ni le front ni le back n'avancent. Avec des données inventées mal rangées, on risque de les montrer au jury comme vraies, ou de ne plus savoir les retirer. D'où trois règles : **tout ce qui est inventé est rangé à part, étiqueté à chaque niveau, et remplaçable domaine par domaine.**

## 2. Quatre statuts pour chaque donnée

Chaque donnée porte un champ `source` qui la suit de l'import jusqu'à l'écran.

| `source` | Sens | Exemple | À l'écran |
|---|---|---|---|
| `reel` | Fournie par Corsica Ferries ou par une source ouverte, utilisée telle quelle | Numéro et position des cabines, météo Open-Meteo | Rien |
| `a_verifier` | Tirée d'un fichier réel, mais douteuse ou fondée sur une hypothèse | Escaliers en commentaire dans les SVG, type de cabine d'après sa forme | « À vérifier » |
| `deduit` | Calculée par nous à partir de données réelles | Couloirs, distances, atouts de chaque cabine | Chiffres arrondis, précédés de « environ » |
| `fictif` | Inventée pour la démo | Restaurants, réservations | « Donnée fictive » |

Une donnée `deduit` calculée à partir d'une donnée `fictif` reste fictive : la distance de votre cabine à un restaurant inventé est inventée.

## 3. Ce qu'on invente, domaine par domaine

| Domaine (fichier) | Ce qu'on invente | Sur quoi on s'appuie | Remplacé par |
|---|---|---|---|
| **Attributs des cabines** (`cabines-attributs.json`) | **Type** : hypothèse tirée du dessin (`a_verifier`), déjà calculée par l'import. Les 4 plus grandes cabines, aux coins avant des ponts 7 et 8, sont des `suite` ; les cabines côté coque, des `exterieure` ; les autres, des `interieure`. **Capacité**, **PMR**, **animaux acceptés**, **serrure connectée** (`fictif`) : quelques cabines PMR par pont près d'un ascenseur, un bloc de cabines pour chien sur un pont, une partie des cabines à serrure connectée | Forme des cabines dans les SVG ; page officielle Cabines : interne 2 ou 4 lits, externe 2 ou 4 lits ou lit double, luxe 2 ou 3 couchages, cabines chien au sol en linoléum, cabines PMR | La liste des types fournie par le mentor |
| **Escaliers et ascenseurs** (`liaisons.json`) | Plus rien : tout vient maintenant du réel | **Réel, à vérifier** : trois noyaux escalier + ascenseur (bleu à l'avant, rouge au milieu, vert à l'arrière), placés sur le plan du chantier (concordant à 2 m près avec l'application), avec les ponts desservis ([data/reel/liaisons.json](data/reel/liaisons.json)) | Les positions exactes (mentor) |
| **Ponts sans plan** (`ponts.json`) | Le dessin des ponts 3, 5, 6, 9 et 10 : rectangles simples dans le même cadre 330 × 1750 que les vrais ponts, lieux placés dans leur vraie zone. Hauteur de chaque pont : environ 3 m | **Réel** : quels ponts existent et ce qu'ils contiennent ([data/reel/ponts.json](data/reel/ponts.json)). Le pont 10 peut être redessiné d'après le panneau de bord (`a_verifier`). Hauteurs : plan technique du **Mega Express** (2,7 à 3,2 m par pont), pas du Mega Serena | Les SVG de ces ponts |
| **Lieux et fiches identité** (`lieux.json`) | Seulement ce qui manque : horaires, quelques descriptions | **Réel** : 23 lieux avec leur vrai nom, leur pont, leur zone, une position lue sur le plan de l'application (à vérifier) et une description officielle ([data/reel/lieux.json](data/reel/lieux.json)). Les textes manquants peuvent être rédigés par M1 et M2 | Le plan des lieux du mentor |
| **Garages** (`garages.json`) | Plus rien : tout vient maintenant du réel | **Réel, à vérifier** : 9 zones sur les ponts 3, 5 et 6, avec couleur, pictogramme, escalier et étendue mesurée sur le plan de l'application ([data/reel/garages.json](data/reel/garages.json)) | Le plan des garages (mentor) |
| **QR codes à bord** (`qr-codes.json`) | Un QR code par palier d'escalier et par lieu, identifiant du type `MSE-07-ESC-ROUGE` | L'app officielle utilise déjà des QR codes à bord ; leur liste n'est pas publique. Le plan du chantier porte 34 points numérotés à la main, peut-être ces QR codes : non repris, faute de confirmation | La vraie liste des QR codes |
| **Traversées** (`traversees.json`) | Seulement le navire affecté à chaque départ : quatre vrais départs Toulon ↔ Bastia qui se suivent, comme les rotations d'un même navire | **Réel** : lignes, dates et heures du site officiel ([data/reel/traversees.json](data/reel/traversees.json)), qui ne disent pas quel navire assure le départ | Les systèmes de Corsica Ferries (hors périmètre) |
| **Réservations** (`reservations.json`) | Une réservation par persona (famille, passager à mobilité réduite, passager avec chien, couple en suite) et `EXEMPLE-001` du contrat, toutes sur Toulon → Bastia du 12/12/2026. Chacune a sa cabine attribuée par défaut, tirée au hasard parmi les cabines compatibles et libres | Le défi demande lui-même une API simulée ; la catégorie payée limite le choix (briefing du mentor) ; le site réel attribue une cabine par défaut (vidéo d'enregistrement), mais sa règle n'est pas connue | Le vrai système de réservation (le défi l'exclut) |
| **Occupation** (`occupation.json`) | Les cabines déjà prises par d'autres passagers, tirées au hasard pour chaque traversée (environ 60 %, taux réglable). Au moins 4 cabines compatibles restent libres pour chaque réservation de démo | Rien | Le vrai système de réservation |
| **Affluence** (`affluence.json`), seulement si l'idée est retenue | Fréquentation par zone au fil de la traversée | Rien | Comptage des scans de QR codes sur l'intranet du bord |

**Ce qui n'est pas inventé** :
- **Les calculs** (couloirs, graphe des déplacements, distances, atouts de chaque cabine pour la recommandation) ont le statut `deduit` et se recalculent seuls à chaque import. Si l'on éteint les lieux fictifs, la distance « cabine → restaurant » disparaît avec eux.
- **Les distances en mètres** reposent sur une échelle estimée : la coque fait environ 321 unités de large dans les SVG pour 30,80 m réels, soit environ 10 unités par mètre. Les distances s'affichent donc arrondies et précédées de « environ ».
- **La météo** est réelle (Open-Meteo). Pour travailler hors ligne, on peut garder un instantané d'une vraie réponse : il reste `reel`, avec sa date.

## 4. Comment c'est étiqueté

Trois niveaux, pour qu'une donnée fictive ne perde jamais son étiquette :

1. **Le dossier.** Tout ce qui est inventé vit dans `data/fictif/`, et nulle part ailleurs.
2. **Le fichier.** Chaque fichier commence par un avertissement :
   ```json
   {
     "_avertissement": "DONNÉES FICTIVES inventées pour la démo du hackathon. Elles ne décrivent pas le vrai Mega Serena.",
     "_regles": "Comment elles ont été produites : graine, sources d'inspiration.",
     "donnees": []
   }
   ```
3. **La donnée.** Chaque élément porte son champ `source`, conservé dans la base, dans l'API et dans le paquet hors ligne. S'il mélange réel et inventé, il porte aussi la liste de ses champs inventés (`champsFictifs`) et de ses champs douteux (`aVerifier`).

Ce qui en découle :
- **Côté API** : `GET /sources` donne, pour chaque domaine, son statut et le fichier utilisé. Le paquet hors ligne contient la même liste.
- **Côté écran** : le front affiche « Donnée fictive » ou « À vérifier » d'après `source` (choix de Mehdi).
- **Pour le jury** : la section 8 de [SPEC.md](../SPEC.md), « Ce qui est simulé dans la démo », renvoie à ce document.

## 5. Comment on l'éteint ou le remplace

**Priorité des sources, champ par champ.** La recherche du 10/12 l'a montré : le réel arrive par morceaux. On connaît le vrai nom et le pont du Dolce Vita, mais pas sa position exacte. L'import fusionne donc les deux couches élément par élément, grâce au même identifiant (`dolce-vita`) dans `data/reel/` et `data/fictif/` :

1. chaque champ présent dans `data/reel/` l'emporte ;
2. un champ que le réel déclare `inconnu` est pris dans `data/fictif/`, si les données fictives sont allumées pour ce domaine ;
3. sinon, le champ reste vide.

L'élément garde la liste de ses champs inventés (`champsFictifs`), et l'écran n'étiquette que ceux-là : « position approximative » sur le Dolce Vita, plutôt qu'un restaurant entier marqué comme faux.

Remplacer une donnée fictive revient donc à **compléter `data/reel/`**. Si le mentor envoie un CSV, un petit convertisseur le met au même format. Le champ passe à `reel` et son étiquette disparaît d'elle-même, sans changer le code.

**Un seul interrupteur**, la variable `DONNEES_FICTIVES` :

| Valeur | Effet | Usage |
|---|---|---|
| `toutes` (par défaut) | Tous les domaines fictifs sont allumés | Développer, faire la démo |
| `aucune` | N'importe que le réel | Montrer au jury ce qui est vrai |
| une liste, par ex. `lieux,garages` | N'allume que ces domaines | Tester un domaine à la fois |

**Un domaine éteint ne casse rien.** La fonction qui en dépend se cache au lieu de planter :
- sans lieux, pas de calque des lieux ;
- sans réservation, l'API renvoie `404 RESERVATION_INCONNUE`, comme prévu par le contrat ;
- dans le paquet hors ligne, un champ inconnu vaut `null` et le front affiche « non renseigné ».

Le type de cabine n'est jamais vide : à défaut de vraie liste ou de fichier fictif, il retombe sur l'hypothèse tirée de la forme (`a_verifier`).

## 6. Où c'est géré dans le code

Le fictif n'est traité qu'à trois endroits. L'API et les calculs ne savent pas d'où viennent les données : ils lisent la base, et chaque ligne porte sa `source`.

- **`data/fictif/`** : les fichiers.
- **`scripts/generer_fictif.py`** (`uv run python -m scripts.generer_fictif`) : génère les attributs des 432 cabines, les traversées, les réservations et l'occupation, avec une graine fixe. Tout le monde obtient ainsi la même cabine 7023 à chaque génération, et un test vérifie que les fichiers versionnés sont exactement ceux du générateur. Les petits fichiers, comme les lieux et les fiches, s'écriront à la main.
- **`app/sources.py`** : le registre des domaines. Pour chacun, il connaît ses fichiers réel et fictif et lit `DONNEES_FICTIVES`. C'est le seul endroit qui choisit entre réel et fictif.

Les fichiers générés sont versionnés. Le front peut s'en servir comme données factices (règle 2 de [CLAUDE.md](../CLAUDE.md)) sans lancer Python, et front et back travaillent sur le même jeu de données.

## 7. Ordre de travail

1. **Cabines réelles** : import depuis les SVG (numéro, pont, forme, position), statut `reel`.
2. **De quoi faire tourner l'API du contrat** de bout en bout : attributs des cabines, traversées, réservations.
3. **De quoi relier la voiture à la cabine** : escaliers et ascenseurs, ponts manquants, garages.
4. **Lieux, fiches identité et QR codes**, avec M1 et M2 pour les textes.
5. **Affluence**, seulement si l'idée est retenue.

## 8. À valider

- **Avec Mehdi** :
  - ajouter le champ `source` aux objets de l'API. C'est un ajout, compatible avec le contrat actuel, mais [contrat-api.md](../docs/contrat-api.md) est un fichier partagé ;
  - faire pointer la section 8 de SPEC.md vers ce document.
- **Avec le mentor** : le 11/12/2026, il a confirmé n'avoir rien de plus que ce qui est déjà dans le dépôt. Les champs ci-dessous restent donc fictifs (et marqués comme tels) pour la démo. Ce qu'il aurait fallu :
  - le type de chaque cabine ;
  - la position des escaliers, ascenseurs et lieux ;
  - les plans des ponts 3, 5, 6, 9 et 10 ;
  - les QR codes ;
  - le sens de « TOP POSITION » sur le panneau du pont 8.
