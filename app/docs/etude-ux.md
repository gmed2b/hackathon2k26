# Étude UX : le plan d'abord, l'action sous le pouce

Étude du 11/12/2026 sur la refonte du site de choix de cabine (`front/`) et de l'app Corsica Ferries (`mobile/`). Elle explique l'emplacement de chaque élément, en s'appuyant sur des positions mesurées avant et après la refonte.

- **Page interactive** (carte de portée du pouce, avant et après, écran par écran) : [etude-ux/index.html](etude-ux/index.html). Elle est aussi publiée en page privée sur claude.ai : Mehdi la partage depuis son compte.
- **Mesures brutes** : [etude-ux/mesures.json](etude-ux/mesures.json).
- **Pour régénérer la page** : `python3 construire.py` dans `etude-ux/`. Le script assemble `modele.html` et `mesures.json`.

## Le constat

Avant la refonte, sur le site, l'en-tête d'étape occupait 450 px sur un téléphone de 812 px, et la barre d'en-tête 86 px de plus. Le plan, qui est la surface de travail, commençait sous la barre du bas : il fallait faire défiler pour la moindre action. Dans l'app, la plupart des actions principales étaient au milieu de l'écran ou sous la ligne de flottaison.

Après la refonte :

| Mesure | Avant | Après |
|---|---|---|
| Plan visible sans défiler, téléphone 375 × 812 | 190 px (23 % de l'écran) | 489 px (60 %) |
| Plan visible sans défiler, tablette 768 × 1024 | 167 px (16 %) | 617 px (60 %) |
| Plan visible sans défiler, ordinateur 1440 × 900 | 246 px (27 %) | 565 px (63 %) |
| En-tête au-dessus du plan, téléphone (barre et bandeau) | 536 px | 179 px |
| Hauteur de page, téléphone | 1 594 px | 1 249 px |
| Actions principales de l'app en zone facile | 0 sur 7 | 6 sur 7 (la septième en extension) |

« Plan visible » compte la partie du plan affichée à l'ouverture, au-dessus de la barre du bas collante.

## Le parcours et le besoin à chaque étape

1. **Le mail, une semaine avant.** Le voyageur doit comprendre en une phrase ce qu'on attend de lui. Le mail dit « Choisissez votre cabine » et n'a qu'un bouton, qui ouvre la bonne réservation.
2. **Le bandeau de la réservation.** Il doit être sûr que c'est le bon voyage. Un billet compact le lui montre : heures, ports, date, passagers. Sur téléphone, le billet est replié et se déplie d'un geste.
3. **Le plan et le conseiller.** Il veut voir où il dormira, comparer et se faire guider. Le plan prend l'écran ; le conseiller et Continuer sont sous les pouces.
4. **Le récapitulatif.** Il vérifie avant de s'engager. Le choix vient en premier ; « Valider mes cabines » est collé en bas sur tablette et téléphone.
5. **La confirmation.** Il doit savoir que c'est noté et ce qui vient ensuite. L'écran dit « Bon voyage ! », présente la simulation comme une simulation et renvoie à l'app pour la suite.
6. **À bord, dans l'app.** Il agit debout, souvent d'une main, avec un sac ou un enfant dans l'autre. Chaque écran a une action principale, toujours en bas et au même endroit.

## Les règles de placement

1. **Une action principale par écran, en bas.** Elle est jaune, en pleine largeur ou à droite, au même endroit d'un écran à l'autre.
2. **On regarde en haut, on touche en bas.** Titres, billet et informations montent ; boutons, zoom et conseiller descendent dans la zone du pouce.
3. **La surface de travail prend le reste.** La hauteur du plan est mesurée à l'affichage (`BookingPage.tsx`, variable `--fp-chrome`) : la barre du bas ne le coupe jamais, quelle que soit la hauteur du bandeau ou des onglets.
4. **Les commandes rares restent dans les coins hauts.** Aide, compte et menu gardent leur place habituelle, loin des gestes fréquents.
5. **Rien d'essentiel à faire défiler.** Continuer, Valider, le zoom et l'action de l'app sont visibles dès l'ouverture, aux trois tailles mesurées.
6. **Des cibles de 44 px au moins.** Cela vaut pour les boutons, les onglets et le zoom du plan (passé de 40 à 44 px).

## L'état de l'art

| Source | Constat | Dans nos écrans |
|---|---|---|
| [Hoober, *How Do Users Really Hold Mobile Devices?*, UXmatters, 2013](https://uxmatters.com/mt/archives/2013/02/how-do-users-really-hold-mobile-devices.php) | Sur 1 333 personnes observées, 49 % tiennent le téléphone d'une main. 36 % le tiennent à deux mains et touchent d'une seule ; 15 % utilisent les deux. | Les actions fréquentes sont placées pour une main, gauche ou droite : la zone facile est l'union des deux pouces. |
| [Nielsen Norman Group, *Scrolling and Attention*, 2018](https://www.nngroup.com/articles/scrolling-and-attention/) | 57 % du temps de lecture se passe au-dessus de la ligne de flottaison, 74 % dans les deux premiers écrans. | Le plan et l'action de l'étape tiennent dans le premier écran ; légende et filtres passent dessous. |
| [WCAG 2.2, critère 2.5.8 (AA)](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum) | Une cible fait au moins 24 × 24 px CSS ou est assez espacée de ses voisines. Le critère 2.5.5 (AAA) demande 44 × 44 px. | Toutes les commandes mesurées font au moins 44 px de haut. |
| [Apple, conseils de conception](https://developer.apple.com/design/tips/) | Une zone de toucher d'au moins 44 × 44 points. | La barre d'action de l'app fait 56 pt de haut, le zoom du plan 44 px. |
| [Google, accessibilité Android](https://support.google.com/accessibility/android/answer/7101858) | Des cibles d'au moins 48 × 48 dp. | Les boutons principaux font de 48 à 56 px de haut sur téléphone. |

## La justification, élément par élément

### Site, téléphone (375 × 812)

| Élément | Avant | Après | Pourquoi |
|---|---|---|---|
| Continuer | facile (haut à 758 px) | facile (754 px) | L'action de l'étape. Elle est dans la barre collée en bas, à droite, sous le pouce droit. |
| Me faire conseiller | difficile (394 px, au milieu de l'en-tête) | facile (688 px, flottant en bas à gauche) | L'aide fréquente, à portée de l'autre pouce, sans se confondre avec Continuer. |
| Zoom du plan | à faire défiler (1 029 px) | facile (604 px, colonne en bas à droite du plan) | Il était sous la ligne de flottaison ; il est maintenant à portée du pouce, comme sur une carte. |
| Plan | commence à 558 px, 190 px visibles | commence à 243 px, 489 px visibles | C'est la surface de travail : elle remplit l'écran entre les onglets et la barre du bas. |
| Onglets des ponts | extension (500 px) | difficile (185 px) | Compromis assumé. Les onglets montent avec le plan qu'ils commandent : on change de pont rarement (deux ou trois ponts), on agit sur le plan souvent. |
| Besoin d'aide ? | difficile (en haut à droite) | difficile (en haut à droite) | Usage rare, à sa place habituelle. L'aide fréquente, le conseiller, est descendue. |
| Billet du trajet | dans l'en-tête d'étape de 450 px | replié sous le titre (54 px) | Il permet de vérifier que c'est le bon voyage sans quitter l'étape ; il se déplie d'un geste. |

### Site, tablette (768 × 1024) et ordinateur (1440 × 900)

Sur tablette et ordinateur, on touche du doigt ou on pointe à la souris. Le critère retenu est donc d'être visible sans défiler.

- **Zoom du plan** : à faire défiler avant (1 085 px sur tablette, 965 px sur ordinateur), visible après (900 et 776 px).
- **Plan** : son haut passe de 797 à 335 px sur tablette et de 594 à 263 px sur ordinateur.
- **Me faire conseiller** :
  - ordinateur : il est dans le bandeau, face au titre ;
  - tablette : il passe dans la barre du bas, à côté de Continuer, parce que le bandeau s'empile.
- **Récapitulatif** : « Valider mes cabines » est à droite. Sur tablette et téléphone, il est collé en bas avec le retour à côté.

### App (iPhone 18 Pro, 402 × 874 pt)

| Écran | Action principale | Avant | Après |
|---|---|---|---|
| Ma traversée | Présenter mon QR code | hors écran (il fallait faire défiler) | facile, barre du bas ; le QR s'ouvre en plein écran |
| À bord | Aller à ma cabine | difficile (haut à 427 pt) | facile (710 pt) |
| Réservation | Rechercher | difficile (474 pt, dans le formulaire) | facile (710 pt) |
| Notifications | Recevoir le rappel | hors écran | facile (711 pt) |
| Ouvrir ma cabine | Cadenas | difficile (centre à 441 pt) | extension (centre à 579 pt) |
| Itinéraire | Étape suivante | hors écran (sous la carte d'étape) | facile, avec Étape précédente à gauche |
| Retrouver ma voiture | Me guider vers ma voiture | hors écran | facile (710 pt) |

Sur À bord, les tuiles sont rangées de la moins fréquente (en haut) à la plus fréquente (en bas) : Explorer et Scanner, puis Que faire et Ouvrir ma cabine, puis Retrouver ma voiture. L'action principale est en dessous.

« Ouvrir ma cabine » était cachée sous la barre d'onglets ; elle est maintenant visible. Sur Que faire, Ouvrir ma cabine et Voiture, on revient en glissant vers la droite depuis n'importe où sur l'écran.

## La méthode

- **Site** :
  - positions relevées dans le navigateur (`getBoundingClientRect`) sur la réservation DEMO-FAC-001, en haut de page, à 375 × 812, 768 × 1024 et 1440 × 900 px ;
  - mesures « avant » prises sur la version du 11/12 au matin, avant la refonte ;
  - mesures « après » prises sur le commit `0cef75f`, avant que le zoom du plan passe de 40 à 44 px (sa colonne monte alors de 12 px).
- **App** :
  - captures du simulateur iPhone 18 Pro ;
  - boîtes relevées sur les captures ramenées à 402 × 874 pt ;
  - deux boutons à contour (Ouvrir le site, Étape précédente) lus à l'œil.
- **Zones** : chaque élément est classé à son centre.
  - Téléphone et app : la base de chaque pouce est au coin bas gauche et au coin bas droit de l'écran (main gauche ou main droite). La zone facile s'étend à moins de 65 % de la largeur de l'écran, l'extension jusqu'à 95 %, au-delà c'est difficile.
  - Tablette et ordinateur : visible ou à faire défiler.

## Les limites

- **Ce n'est pas une carte de clics.** Aucun test avec des voyageurs n'a encore été mené. La carte montre l'effort pour atteindre un élément, pas l'usage réel.
- **Le modèle de portée est une simplification** des zones décrites par Hoober, pas une mesure.
- **Une taille d'écran par famille.** Les très grandes polices système n'ont pas été mesurées.
- **Écran « Mon compte » mesuré mais absent de la page publiée** : il affiche le nom du titulaire du compte de démonstration. Ses mesures sont dans `mesures.json`.
