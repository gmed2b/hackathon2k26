# Le choix de cabine au check-in aujourd'hui : analyse de la vidéo Corsica Ferries

Analyse du 10 décembre 2026, pour le défi Corsica Ferries « Le navire interactif ». Source : la vidéo remise par Corsica Ferries, `docs/fournis/checkin_cabine.mp4` (22,8 s, 2612 × 1568, 60 images/s, sans son). Pour comparer, les plans `docs/fournis/MSE-DECK-7.svg`, `MSE-DECK-8.svg`, `MSE-DECK-11.svg` et `MSE-Background.svg` (Mega Serena).

Méthode : extraction d'images avec ffmpeg (une vingtaine d'images clés, plus des planches contact pour suivre les transitions), lecture image par image, puis comparaison avec le contenu des fichiers SVG. Les horodatages sont approximatifs (à 0,2 s près).

Conventions :

- **[Observé]** : visible dans la vidéo ou lu dans les fichiers fournis.
- **[Déduit]** : notre interprétation, à vérifier auprès des coaches de Corsica Ferries.

Les textes de l'interface sont cités entre guillemets tels qu'ils s'affichent, fautes et majuscules comprises.

---

## Résumé en 5 points

1. **Une cabine est attribuée d'office, le passager peut la changer.** L'écran « INSTALLATIONS » s'ouvre sur « Choix cabine en cours de modification » avec la cabine 1169 déjà surlignée. Une infobulle dit « Cabine attribuée par défaut. Cliquez dessus pour la visualiser ! ». Dans la vidéo, l'utilisateur la remplace par la 1170. **[Observé]**
2. **Le plan est un plan 2D vertical, très zoomé, d'un seul pont (« Pont 11 »).** On se déplace en faisant défiler le plan ou en cliquant sur une mini-carte « Avant / Centre / Arrière ». Aucun changement de pont n'est montré. **[Observé]**
3. **Le seul critère visible avant le clic, c'est la couleur.** Une légende à cinq couleurs distingue la sélection, l'indisponible, la cabine standard sans hublot, la cabine avec hublot et la cabine avec hublot de luxe. Le type et la capacité n'apparaissent qu'après le clic, dans une fiche avec photo. **[Observé]**
4. **Aucun repère pour choisir « en connaissance de cause ».** Ni escaliers, ni ascenseur, ni restaurant, ni réception, ni bâbord/tribord, ni information sur le bruit. Le centre et l'avant du pont 11 sont des zones vides sans aucun nom. Dans les trois SVG de ponts fournis, les escaliers et l'ascenseur existent mais sont mis en commentaire, donc jamais affichés. **[Observé]**
5. **La validation se fait en deux temps, et la vidéo s'arrête avant.** Après le clic sur une cabine, il faut appuyer sur « VALIDER VOTRE CABINE ». Pendant ce temps, « ETAPE SUIVANTE » passe en gris et le récapitulatif ne change pas : il indique toujours « 1 Cabine sans hublot pour 3 passagers », alors que la fiche de la 1170 dit « pour 4 passagers ». **[Observé]**

---

## 1. Le parcours, étape par étape

Contexte affiché dans le récapitulatif de droite pendant toute la vidéo **[Observé]** : « Votre réservation », « RETOUR TOULON → BASTIA (dispo) », « vendredi 20 novembre 2026 », « Départ 19h », « Arrivée 7h30 le lendemain », « Escapade J1 -30% », « 3 adultes », « Voiture (VB) » (« Dacia Sandero », « Longueur : de 4.01m à 5.00m », « Hauteur : jusqu'à 1.90m », « Largeur : jusqu'à 2.00m »), « Installations » avec « 1 Cabine sans hublot pour 3 passagers », « Frais et taxes », « Prix total (TTC) 142,34 € » et une case à cocher « SURBOOK ». Chaque ligne affiche un prix barré à côté du prix réduit.

| Temps | Ce qu'on voit | Ce que fait l'utilisateur |
|---|---|---|
| 0,0 à 1,2 s | Titre « INSTALLATIONS », phrase « Choisissez maintenant votre emplacement cabine, et completez vos options de confort. » (sic, sans accent). Bloc vide : seulement les boutons « ‹ ETAPE PRÉCÉDENTE » et « ETAPE SUIVANTE › ». Pas de plan. | Rien (le curseur est immobile). |
| 1,2 à 1,6 s | La page se réaffiche. En haut, une barre d'étapes, coupée par le bord de l'écran ; on y lit probablement « VOTRE RÉSERVATION », « VÉRIFICATION », « INSTALLATIONS » (en gras), « PRESTATIONS », « PAIEMENT », « CONFIRMATION », avec un onglet jaune « Booking Web » à gauche. Apparaissent le sous-titre « Choix cabine en cours de modification » et la « Légende ». La zone du plan reste blanche. | Un disque jaune apparaît brièvement sur le récapitulatif (indicateur de clic de l'outil d'enregistrement, **[Déduit]**). |
| 2,0 à 3,0 s | Le plan s'affiche sous un chevron « ^ » : coque verticale soulignée de jaune et de noir, canots de sauvetage orange à l'extérieur, puis les cabines 1151 à 1192. La 1169 est en jaune pâle, les autres en vert ou en gris. | Le plan défile (molette, **[Déduit]**). |
| 3,3 à 4,6 s | Le plan descend jusqu'à l'arrière du navire (dernières cabines 1151, 1152, 1180, 1181, 1182, puis une grande zone vide). | Défilement. |
| 4,7 à 5,8 s | Dessin de la proue vue de dessus (avant du navire, en haut de l'écran). | Défilement vers le haut. |
| 6,2 à 7,4 s | Retour vers les cabines et la poupe. | Défilement. |
| 7,5 à 9,2 s | La page entière descend. Apparaissent, à gauche du plan, une mini-carte en forme de navire découpée en « Avant », « Centre », « Arrière » (la partie affichée est surlignée en jaune), le libellé « Pont 11 » avec une petite icône de ponts empilés, un chevron « v » sous le plan, les boutons d'étape et le pied de page « © COPYRIGHT 2026 CORSICAFERRIES / SARDINIAFERRIES, TOUS DROITS RÉSERVÉS ». | Défilement de la page. |
| 9,9 à 10,5 s | Vue « Arrière » avec toutes les cabines. | Le curseur se pose sur « Arrière ». |
| 11,4 à 12,5 s | Le plan glisse vers le centre : une zone crème vide entre les canots, sans aucune légende. | Clic sur « Centre » (la case passe en jaune vif). |
| 13,6 à 14,5 s | Le plan glisse jusqu'à la proue. | Clic sur « Avant ». |
| 15,0 à 16,0 s | Le plan redescend, traverse le centre vide et revient aux cabines. | Clic sur « Arrière ». |
| 16,5 s | Infobulle jaune sur la 1169 : « Cabine attribuée par défaut. Cliquez dessus pour la visualiser ! » | Survol de la 1169. |
| 16,9 s | La case 1170 grossit. | Survol de la 1170. |
| 17,6 à 17,9 s | La 1170 passe en jaune vif, la 1169 repasse en vert. Le bouton « ETAPE SUIVANTE » devient gris foncé. | Clic sur la 1170. |
| 18,8 à 19,7 s | Le plan repart tout seul vers l'avant (centre vide puis proue). La 1170 sort de l'écran. La mini-carte surligne « Avant ». | Le curseur reste à droite du plan, loin de la mini-carte. |
| 19,7 à 20,5 s | Au-dessus du plan, à la place de la légende, une fiche se termine par le badge « Cabine Standard » et le bouton jaune « VALIDER VOTRE CABINE ». | Aucun clic visible. |
| 21,4 à 22,8 s (fin) | La page remonte. La fiche est entière : photo d'une cabine (couchette à couverture bleue, miroir, tablette) avec une croix de fermeture, titre « Cabine sans hublot pour 4 passagers », « N°1170 », sous-titre identique « Cabine sans hublot pour 4 passagers », badge « Cabine Standard », bouton « VALIDER VOTRE CABINE ». Récapitulatif inchangé : « 1 Cabine sans hublot pour 3 passagers », « 142,34 € ». | La vidéo s'arrête avant tout clic sur « VALIDER VOTRE CABINE ». |

En résumé, l'utilisateur passe environ 15 secondes (de 2 s à 17,6 s) à parcourir le plan avant de cliquer sur une cabine, et il ne choisit qu'une seule cabine, ce qui correspond à la réservation (« 1 Cabine »). **[Observé]**

Deux éléments à gauche de l'écran ne font pas partie de l'application **[Déduit]** : un bloc rouge et noir avec un bouton stop, un bouton pause et un compte à rebours (de « 4:53 » à « 4:31 »), qui vient de l'outil d'enregistrement d'écran. Un autre élément reste non identifié : des bandes grises horizontales surmontées d'une barre jaune, à gauche du plan en début de vidéo, qui débordent de la coque. Il pourrait s'agir d'une vue en coupe des ponts mal dimensionnée **[Déduit, incertain]**.

---

## 2. Éléments d'interface et couleurs

### Légende

Affichée au-dessus du plan, avec un bouton « ⊟ » qui sert probablement à la replier (non utilisé dans la vidéo). **[Observé]**

| Couleur de la pastille | Texte |
|---|---|
| Jaune | « Cabine en cours de sélection » |
| Gris très clair | « Cabine indisponible ou attribuée » |
| Vert | « Cabine standard (sans hublot) » |
| Bleu | « Cabine avec hublot » |
| Violet | « Cabine avec hublot de luxe » |

### États des cabines sur le pont 11 (vue « Arrière »)

**[Observé]**

- **Vertes (disponibles)** : 1164, 1165, 1167, 1168, 1170, 1171, 1172, 1173, 1174, soit 9 cabines.
- **Jaune pâle bordée de jaune** : 1169, la cabine attribuée par défaut, avant le changement.
- **Jaune vif** : 1170 après le clic. La 1169 repasse alors en vert.
- **Grises** : toutes les cabines le long de la coque (1151 à 1162 à gauche, 1181 à 1192 à droite), plus 1163, 1166 et 1175 à 1180.
- **Aucune cabine bleue ni violette** n'apparaît dans la vidéo.
- Les cabines le long de la coque portent un demi-cercle blanc du côté extérieur, que n'ont pas les cabines intérieures. Il représente probablement le hublot **[Déduit]**.
- Chaque case affiche uniquement le numéro de la cabine.

### Navigation dans le plan

**[Observé]**

- Le plan est vertical, avec la proue en haut. Il est affiché très grand, si bien qu'on ne voit qu'un tiers du pont à la fois.
- On s'y déplace de deux façons : en faisant défiler le plan, ou en cliquant sur la mini-carte « Avant / Centre / Arrière ». Le passage d'une section à l'autre est animé.
- La section affichée est surlignée en jaune pâle sur la mini-carte, et la section cliquée en jaune vif.
- Des chevrons « ^ » au-dessus du plan et « v » en dessous sont présents. Ils ne sont pas utilisés dans la vidéo, leur rôle (changer de pont ou faire défiler) n'est pas visible.
- Le libellé « Pont 11 » s'accompagne d'une icône de ponts empilés dont la couche du haut est jaune. On ne voit aucun autre pont.

### Interactions sur une cabine

**[Observé]**

- **Au survol**, la case grossit. Pour la cabine attribuée par défaut, une infobulle jaune s'affiche.
- **Au clic**, la case passe en jaune vif, la cabine précédente se libère et une fiche remplace la légende (photo, type, capacité, numéro, catégorie). Le bouton « VALIDER VOTRE CABINE » apparaît et « ETAPE SUIVANTE » passe en gris foncé.
- La fiche utilise une police à empattements (style Times), différente du reste de la page.

### Ce que la vidéo montre de l'usage des SVG

- **Les numéros du plan sont ceux du SVG.** Le pont 11 de la vidéo montre exactement les 42 cabines de `MSE-DECK-11.svg` (1151 à 1192). Elles sont disposées pareil : une rangée contre chaque bord de la coque, deux colonnes accolées au centre et une rangée intérieure à droite. **[Observé]**
- **Les formes aussi viennent du SVG.** Dans le SVG, les cabines contre la coque sont des `path` avec une encoche en demi-cercle, et les cabines intérieures des `rect`. C'est exactement ce qu'on voit à l'écran. **[Observé]**
- **Les cabines sont cliquables et leur couleur suit leur état** (disponible, indisponible, sélectionnée). Comme le SVG ne définit pas la classe `cls-1`, la couleur est sans doute appliquée par la page hôte selon l'état de chaque cabine. **[Observé pour le clic et les couleurs, Déduit pour le mécanisme]**
- **Les escaliers et l'ascenseur sont absents de l'écran et désactivés dans les fichiers.** Dans les trois SVG de ponts, tous les éléments `escaliers*` et `lift*` (et `lift_icon_bloc` sur les ponts 7 et 8) sont placés dans des commentaires XML. Ils ne sont donc jamais dessinés. **[Observé]**
- **Le décor vient sans doute de `MSE-Background.svg`.** La coque, la proue et les canots orange correspondent aux éléments `bateau_1_`, `lifeboats_left_1_` et `lifeboats_right_1_` de ce fichier, superposé au plan du pont. **[Déduit]**
- **La mini-carte ne correspond pas aux groupes du SVG.** Le SVG du pont 11 contient trois groupes `AV`, `CE1` et `AR`. `AV` et `AR` sont vides, et toutes les cabines sont dans `CE1`. Pourtant, la vidéo montre les cabines quand « Arrière » est actif : dans le SVG, elles occupent le dernier tiers de la hauteur (y ≈ 1200 à 1540 sur 1750). La mini-carte découpe donc probablement la hauteur du plan en trois parts, sans lien avec ces groupes. **[Déduit]**
- **Le format du SVG explique le défilement.** Avec un `viewBox` de 330 × 1750 et `preserveAspectRatio="xMidYMin slice"`, le plan est très haut et étroit, ce qui oblige à faire défiler. **[Déduit]**

---

## 3. Points de friction observés

Tout ce qui suit est visible dans la vidéo, ou absent de la vidéo.

1. **Aucun lieu du navire sur le plan.** Pas d'escalier, d'ascenseur, de restaurant, de bar, de réception, de sanitaires ni d'accès au garage. Le centre et l'avant du pont 11 sont de grands aplats crème sans nom.
2. **Aucune orientation lisible.** Pas de mention « bâbord » ou « tribord », pas de côté mer ou côté port. Le sens du navire se devine seulement par le dessin de la proue et par la case « Avant » de la mini-carte.
3. **Un seul pont visible.** Aucun changement de pont n'a lieu dans la vidéo, et aucune commande explicite pour le faire n'est visible. On ne sait pas où se trouve le pont 11 par rapport au garage.
4. **Beaucoup de navigation pour peu d'information.** Environ 15 s de défilement et trois clics sur la mini-carte avant de choisir. Le plan passe et repasse sur des zones vides (centre et proue).
5. **La cabine choisie disparaît de l'écran.** Juste après le clic sur la 1170, le plan repart vers l'avant. La fiche s'affiche plus haut, au-dessus du plan.
6. **Les informations n'arrivent qu'après le clic.** Au survol, une cabine disponible grossit mais n'affiche ni son type, ni sa capacité, ni son prix. Seule la cabine attribuée par défaut a une infobulle, qui n'informe pas non plus.
7. **La fiche cabine est pauvre.** Elle donne la photo, le type « sans hublot », la capacité « 4 passagers », le numéro et la catégorie « Cabine Standard ». Le titre et le sous-titre sont identiques. Elle ne dit rien de l'accessibilité PMR, des animaux, de la position, du bruit ou des équipements.
8. **Deux cas sous une seule couleur.** « Cabine indisponible ou attribuée » regroupe deux situations. Toutes les cabines à hublot sont grises, et le passager ne peut pas savoir pourquoi.
9. **Une capacité incohérente et non expliquée.** La réservation annonce « 1 Cabine sans hublot pour 3 passagers », la fiche de la 1170 « Cabine sans hublot pour 4 passagers ». Le récapitulatif et le prix ne bougent pas après le choix.
10. **Une validation peu claire.** Après le clic, « ETAPE SUIVANTE » devient gris sans explication, et l'action attendue, « VALIDER VOTRE CABINE », se trouve ailleurs dans la page.
11. **Un affichage lent et instable.** Au début, le bloc reste vide pendant environ 1 s, puis le plan met encore 0,5 à 1 s à apparaître. Des éléments graphiques débordent de la coque (bandes grises à gauche).
12. **Pas de vue mobile.** La vidéo montre un écran d'ordinateur. Rien n'indique comment ce parcours se comporte sur téléphone.

---

## 4. Déductions

À vérifier avec les coaches de Corsica Ferries.

- **Il s'agit d'une modification au check-in.** L'écran fait partie d'un tunnel en six étapes. Le système attribue une cabine automatiquement, et le passager peut la changer (« Choix cabine en cours de modification », « Cabine attribuée par défaut »). C'est cohérent avec l'enregistrement en ligne à J-7 décrit dans `app-corsica-ferries.md`.
- **L'écran filmé n'est peut-être pas celui que voit un passager.** L'onglet « Booking Web » et la case « SURBOOK » (surréservation ?) font penser à un environnement interne ou de test. À confirmer.
- **Seules les cabines de la catégorie réservée sont proposées.** Ce serait la raison pour laquelle toutes les cabines à hublot sont grises : la réservation porte sur une « Cabine sans hublot ».
- **Le passager choisit son emplacement à l'aveugle.** Il ne dispose que du numéro, de la couleur et d'une position sur un plan sans repères. Il ne peut pas arbitrer selon la distance à l'escalier de son garage, au restaurant ou à la sortie, ni selon le calme ou le côté.
- **Les données de repères existent déjà en partie.** Les escaliers et l'ascenseur sont dessinés dans les SVG, mais commentés. Ils pourraient être réactivés sans redessiner les plans.
- **La photo de la fiche est probablement une photo type de la catégorie,** et non celle de la cabine 1170. Rien dans la vidéo ne permet de le vérifier.

---

## 5. Ce que ça implique pour notre solution

1. **Mettre des repères sur le plan.** Escaliers, ascenseurs, accès au garage, restaurant, bar, réception, en partant des éléments déjà présents (mais commentés) dans les SVG et des plans fournis par Corsica Ferries. Afficher pour chaque cabine sa position (avant, centre ou arrière, bâbord ou tribord) et sa proximité avec ces lieux, sans inventer de distances que les données ne donnent pas.
2. **Informer avant le clic, pas après.** Au survol ou au toucher : type, capacité, hublot, PMR, animaux, position. Ajouter un filtre et des cabines suggérées selon le profil (famille, PMR, chien, voiture au garage), pour éviter 15 s de défilement à l'aveugle.
3. **Montrer tout le pont d'un coup.** Une vue d'ensemble de chaque pont, un sélecteur de ponts visible, et la cabine choisie qui reste à l'écran. Le plan ne doit pas repartir de lui-même, et il ne faut pas faire défiler de grandes zones vides.
4. **Des états et une validation sans ambiguïté.** Distinguer « occupée » et « hors de votre catégorie », expliquer les écarts de capacité, prévoir une seule action de validation à côté de la cabine choisie, et mettre le récapitulatif à jour tout de suite.
5. **Rester compatible avec leur format.** Garder la structure `<g data-name="NNNN">` des SVG et l'échange par numéros de cabine (`exemple-api-cabines.json`), pour s'intégrer au moteur GWT existant. Concevoir d'abord pour le téléphone, puisque l'écran actuel n'a été montré que sur ordinateur.
