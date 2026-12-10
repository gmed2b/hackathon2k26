# data/reel/ : ce qu'on sait vraiment du Mega Serena

> Recherche du 10/12/2026. Chaque donnée cite ses sources (`sources.json`). Règle de [DONNEES-FICTIVES.md](../../DONNEES-FICTIVES.md) : un champ réel remplace toujours le même champ fictif.

## Les fichiers

| Fichier | Contenu |
|---|---|
| `sources.json` | Les 12 sources consultées, avec lien et fiabilité |
| `navire.json` | Identité et chiffres du navire : IMO, dimensions, capacités, première traversée, lignes |
| `ponts.json` | Les 12 ponts et leur usage : garages, cabines, espaces publics |
| `garages.json` | Les 9 zones de garage, avec couleur, pictogramme et escalier |
| `liaisons.json` | Les 3 escaliers de couleur, les ascenseurs du pont 10, le parcours jaune |
| `lieux.json` | 20 lieux à bord, avec pont, zone et description officielle |
| `traversees.json` | 4 vrais départs Toulon ↔ Bastia du site officiel ; le navire de chaque départ reste inconnu |

Format provisoire, fixé avec l'import. Chaque élément porte :
- `source` : `reel` ou `a_verifier` ;
- `sources` : les sources citées ;
- `aVerifier` : les champs douteux, en général lus sur une photo floue ;
- `inconnu` : les champs que la couche fictive complétera, avec son étiquette.

## Ce qu'on a appris

- **Le panneau de bord donne la carte du navire.** Une photo du panneau « Mega Serena – Deck 10 » donne le contenu de chaque pont :
  - **11** : Lido Beach Bar et cabines 1151 à 1192 ;
  - **10** : Palace Dancing Bar ;
  - **9** : les restaurants, bars, jeux, spa et fauteuils 901 à 930 ;
  - **8** : cabines et boutique ;
  - **7** : cabines et réception ;
  - **3, 5 et 6** : garages.
- **Garages et escaliers suivent un même code.** Zones A-B à l'avant (bleu, hippocampe), C-D au milieu (rouge, étoile de mer), E-F à l'arrière (vert, poisson), sur les ponts 3, 5 et 6. Chaque zone porte la couleur de son escalier : pour aller du garage 5C-5D à sa cabine, on prend l'escalier rouge. Les trois escaliers avaient déjà ces couleurs et ces places à l'époque Stena Line.
- **La centaine d'un numéro de cabine dit où elle se trouve.** Sur les ponts 7 et 8, les 71xx sont à l'avant et les 74xx à l'arrière : vérifié sur les SVG et sur le profil du panneau. Il n'y a pas de 83xx, car la boutique occupe ce quart du pont 8.
- **Il n'y a pas de chenil.** Corsica Ferries parle de cabines pour chiens et de « Zone Hygiène Animaux » (« Pet Toilet » sur le panneau, ponts 7 et 10). Le chien reste avec son maître : en laisse et muselé dans les espaces communs, jamais seul en cabine. L'idée « localiser le chenil » devient donc « localiser la zone hygiène animaux ».
- **Le navire.** Ex-Stena Vision, 175,37 m de long sur 30,80 m de large, jusqu'à 2 000 passagers. Première traversée : Toulon → Bastia le 28/05/2026, avec 950 passagers. Il dessert aussi Livourne ↔ Bastia.
- **L'échelle des plans.** La coque fait environ 321 unités de large dans les SVG, pour 30,80 m : environ 10 unités par mètre. Une cabine de 40 × 30 unités mesure donc environ 4 × 3 m.
- **L'orientation diffère.** Sur le panneau, la proue est à gauche ; dans les SVG, elle est en haut (y croît de la proue vers la poupe).

## Ce qui reste inconnu

- **La position exacte des lieux** dans chaque pont : on ne connaît que leur zone, parfois à vérifier. Le plan du pont 10 du panneau peut être redessiné.
- **Le type de chaque cabine** (hublot, PMR, chien, serrure connectée).
- **Les horaires des restaurants et bars.**
- **Le sens de « TOP POSITION »** (pont 8) et du parcours jaune vers la sortie du pont 3.
- **L'usage des ponts 1, 2, 4 et 12.**
- **Le navire de chaque départ.** Les horaires officiels (`cf-horaires`) donnent les vraies traversées Toulon ↔ Bastia et Livourne ↔ Bastia, mais pas le navire : rattacher une traversée au Mega Serena reste fictif.

## Ce qu'on n'a pas pu lire

- **Article d'Agenzia Nova** (24/11/2025) : protégé contre les robots. C'est le communiqué d'achat, déjà lu via World Ports.
- **Groupe Facebook « Le plan du Mega Serena »** : demande une connexion.

## Droits

- **Photos Wikimedia Commons** : réutilisables avec crédit (4 de Marcxosm sous CC BY 4.0, 1 de Quentin2a2b sous CC0).
- **Photo du panneau** : source à préciser, on ne la republie pas. Seule sa transcription est ici.
- **Descriptions des lieux** : résumées des pages officielles, pas recopiées.
