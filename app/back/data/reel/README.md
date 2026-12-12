# data/reel/ : ce qu'on sait vraiment du Mega Serena

> Recherche du 10/12/2026. Chaque donnée cite ses sources (`sources.json`). Un champ réel remplace toujours le même champ fictif : voir [back/README.md](../../README.md#doù-viennent-les-données).

## Les fichiers

Le back ne lit dans ce dossier que `traversees.json`. Les données sur le navire sont devenues des sources du modèle `cf-navire/1` du Mega Serena, qui les cite élément par élément : elles sont dans [navires/MSE/sources/reel/](../../../navires/MSE/sources/reel/). Les notes de recherche ci-dessous les concernent.

| Fichier | Où | Contenu |
|---|---|---|
| `traversees.json` | ici | 4 vrais départs Toulon ↔ Bastia (10 au 13/12/2026) du site officiel ; le navire de chaque départ est `inconnu` |
| `sources.json` | ici et dans `navires/MSE/sources/reel/` | Les 14 sources consultées, avec lien et fiabilité |
| `navire.json` | `navires/MSE/sources/reel/` | Identité et chiffres du navire : IMO, dimensions et capacités du plan du chantier, première traversée, lignes |
| `ponts.json` | `navires/MSE/sources/reel/` | Les 12 ponts : usage, altitude (ponts 6 à 12), nombre de cabines, mètres de voies. Recalage du plan du pont 11 |
| `garages.json` | `navires/MSE/sources/reel/` | Les 9 zones de garage, avec couleur, pictogramme, escalier et étendue le long du navire |
| `liaisons.json` | `navires/MSE/sources/reel/` | Les 3 escaliers de couleur et les 3 ascenseurs, placés sur le plan du chantier, avec les ponts desservis ; le parcours jaune |
| `lieux.json` | `navires/MSE/sources/reel/` | 23 lieux à bord, avec pont, zone, position lue sur le plan de l'application et description officielle |

Chaque élément porte :
- `source` : `reel` ou `a_verifier` ;
- `sources` : les sources citées ;
- `aVerifier` : les champs douteux, en général lus sur une photo floue ;
- `inconnu` : les champs que la couche fictive complète (pour les traversées : le navire).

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

## Ce qu'apporte le plan de l'application officielle

Capture de l'écran « Plan du navire » de l'application Corsica Ferries (onglet « À bord »), fournie le 10/12 : un profil et les vues de dessus des ponts 3 à 11, proue à droite.

- **Une échelle commune.** Les cabines des ponts 7 et 8 des SVG s'y superposent exactement, cabine par cabine. On a donc pu lire les autres ponts dans les mêmes unités.
- **Le plan du pont 11 est mal placé.** Son bloc de cabines est environ 61 m trop à l'arrière, ce qui explique les « grandes zones vides à l'avant » du pont 11 dans la vidéo d'enregistrement. Le plan du chantier a précisé depuis la correction (voir plus bas).
- **Les garages.** Chaque zone occupe un tiers de pont : A-B à l'avant, C-D au milieu, E-F à l'arrière. A, C, E sont à bâbord, B, D, F à tribord. L'application colore C-D en orange, le panneau en rouge.
- **Trois noyaux d'escalier et d'ascenseur**, un par couleur. L'ascenseur de chaque noyau tombe dans la zone de garage de sa couleur :
  - avant, bleu : ponts 3 à 10 ;
  - milieu, rouge : ponts 3 à 11, seul ascenseur du pont 11 ;
  - arrière, vert : ponts 3 à 8.
- **Les ponts 9 et 10 dessinés en entier**, avec leurs lieux. Chaque lieu est placé sur son logo ou son pictogramme. Le plan montre aussi deux Sweet Café et trois blocs de toilettes au pont 9, là où le panneau n'en cite qu'un.

La capture est dans `docs/fournis/` (dépôt privé depuis le 11/12/2026 : versionnés avec l'accord du mentor, à retirer avant toute publication).

## Comparaison avec le plan reconstruit du front

Mehdi a reconstruit un plan vectoriel du navire (`plan-navire-mse.svg`, 10/12, « document de travail, non officiel ») à partir des mêmes sources : les SVG du mentor et le plan de l'application. Comparaison :

- **Cabines** : identiques aux nôtres, à un quart de tour près (proue à droite).
- **Pont 11** : il le recale lui aussi, de 659 unités au lieu de 610. Les deux confirment que le SVG du pont 11 est mal placé.
- **Lieux et garages** : ses positions sont toutes 3 à 5 m plus à l'avant que les nôtres. Superposées à la capture de l'application, les nôtres tombent sur les logos et les siennes à côté ; idem pour le pont 11. On garde donc les nôtres.
- **Nouveau chez lui** : un « Pont soleil et piscines » au pont 11. Il ne figure ni sur le panneau ni dans nos sources : non repris tant qu'on ne sait pas d'où il vient.
- **Absent chez lui** : escaliers et ascenseurs, zone A-B du pont 5.

## Ce qu'apporte le plan du chantier

Plan d'aménagement général (« General Arrangement ») du Mega Serena, dessiné par Tekno Consulting pour Forship, le propriétaire, mis à jour « as built » le 11/12/2025, au 1:200. Scan de deux feuilles sur trois (ponts 6 à 12 et profil), reçu le 10/12. **Document propriétaire** : il ne peut être ni reproduit ni communiqué sans l'autorisation de Forship. Il est dans `navires/MSE/sources/` (dépôt privé depuis le 11/12/2026 : versionnés avec l'accord du mentor, à retirer avant toute publication).

On l'a recalé sur les SVG du mentor : leurs cabines s'y superposent mur pour mur sur la plus grande partie des ponts 7 et 8. Les numéros de couple de l'axe permettent de passer d'une feuille à l'autre.

- **Escaliers et ascenseurs, placés sur le plan.** Chaque noyau est un hall avec une volée qui monte et une qui descend. L'avant a deux ascenseurs côte à côte, l'arrière un ascenseur de secours (« FIRE LIFT »). La gaine du milieu est au même endroit aux ponts 7 et 11. Les positions lues sur l'application étaient justes à 2 m près.
- **Pont 11.** Le plan du chantier et l'application concordent ; le SVG est un schéma : bloc trop à l'arrière, 11 % trop long, rangées intérieures déplacées. L'import applique maintenant une échelle et une origine par axe, qui superposent exactement les deux rangées extérieures, et place les 18 cabines intérieures une par une.
- **Altitude des ponts 6 à 12** au-dessus de la ligne de base : de 16,5 m à 34,15 m, écrits sur le plan. Celle des ponts 3 et 5 n'y est pas cotée : le modèle prend la valeur lue sur les étiquettes du profil (8,8 m et 14,0 m), marquée estimée. Ces deux ponts reprennent aussi le contour du pont 6, faute de plan.
- **Dimensions et capacités** : 175,48 m, 30,82 m, 39 191 de jauge brute, 19,9 nœuds au maximum. Cabines passagers : 54 au pont 2, 219 au pont 7, 180 au pont 8, 42 au pont 11. Mètres de voies par pont de garage : le pont 4 porte 420 m de voies pour voitures.
- **Repris comme QR supposés** : 34 points numérotés à la main sur le scan (7A à 11F). Ce sont peut-être les QR codes du bord, mais rien ne le confirme. Leurs positions mesurées (`navires/MSE/sources/qr-codes-8309d23.json`) sont devenues les 34 repères du modèle, marqués non vérifiés : un itinéraire « depuis le point 7B » n'a de sens que si ce sont bien les QR du bord.

**Écarts avec les SVG :**
- Le plan du chantier dessine des cabines absentes des SVG : 7201 à 7212, 7324 à 7326 et 7343 au pont 7 et 8401 à 8422 au pont 8. Leur nombre correspond aux cabines d'équipage de son tableau (16 et 22).
- Au pont 8, il dessine aussi 8201 à 8205 et 8217 à 8219, absentes du SVG : ce sont les 8 cabines passagers d'écart (180 contre 172). Dans ce quart du pont, sa rangée haute est numérotée deux cabines plus bas que le SVG (8259 du chantier = 8261 du SVG), et le SVG place 8259 et 8260 dans le hall d'escalier.
- Au pont 7, le SVG place 7101 sur une case « VOID » du plan du chantier, juste après le hall avant.
- On garde le SVG pour les cabines : c'est lui qui concorde avec l'application officielle, et le plan du chantier date de décembre 2025, avant la fin de la refonte.

## Ce qui reste inconnu

Le mentor n'a pas ces éléments (réponse du 11/12/2026) et il n'y aura pas d'autre envoi : on a construit avec ce qu'on avait. Ce qui est estimé ou inventé dans le modèle le dit (`cf.source`).

- **La position exacte des lieux** : placés d'après le plan de l'application, à quelques mètres près. Le pont 3 n'y a pas de pictogramme de sortie : sa position est estimée.
- **Les toilettes accessibles** : déduites du pictogramme fauteuil roulant du plan, à vérifier.
- **Les ponts 1 à 5 sur le plan du chantier** : la feuille 3/3 (garages, cabines du pont 2) manque, donc aussi leur forme et leur altitude cotée.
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
