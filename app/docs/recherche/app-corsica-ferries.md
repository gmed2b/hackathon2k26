# L'application mobile Corsica Ferries et sa section « À bord »

Recherche documentaire du 9 décembre 2026, pour le défi Corsica Ferries du hackathon de l'Université de Corse : « concevoir une application pour faciliter la réservation de cabines et leur localisation ».

Conventions utilisées dans ce document :

- **[Vérifié]** : lu directement dans une source, lien donné.
- **[Source commerciale]** : affirmé par un prestataire qui se présente comme auteur de l'app. Corsica Ferries ne l'a pas confirmé.
- **[Supposition]** : notre déduction, à vérifier à bord ou auprès de Corsica Ferries.

---

## Résumé en 5 points

1. **« Me repérer à bord » repose sur des QR codes affichés à bord, pas sur de la réalité augmentée.** Les notes de version de l'App Store sont claires : la version 3.2.0 (9 décembre 2025) permet de voir le plan du bateau en scannant les QR codes à bord. Le plan du Mega Serena a été ajouté en version 3.4.8 (17 juillet 2026). Les plans sont donc propres à chaque navire. Aucune source publique ne dit s'il existe un guidage pas à pas jusqu'à la cabine, ni quels navires sont équipés de QR codes. **[Vérifié]**
2. **« Ouvrir ma cabine » est une clé de cabine numérique sur smartphone, arrivée elle aussi en version 3.2.0 (9 décembre 2025).** La presse l'a présentée en mai 2026 comme une nouveauté de la saison 2026 : le téléphone sert de clé, sans passer par la réception. **[Vérifié]** Le prestataire qui revendique l'app parle de Bluetooth Low Energy (BLE). **[Source commerciale]** Les permissions Android déclarées (Bluetooth et NFC) vont dans ce sens. **[Vérifié]** Le fabricant des serrures et la liste des navires équipés ne sont publiés nulle part.
3. **L'app existe sur iOS et sur Android.** Sur l'App Store France, elle a la note de 2,8/5 (291 notes). Sur Google Play, elle a la note de 2,5/5 (957 avis) et plus de 500 000 téléchargements. Sur les deux stores, la dernière version est la 3.4.12, publiée le 21 septembre 2026. **[Vérifié]**
4. **Les avis récents sur Google Play (2026) disent que la clé et le plan ne fonctionnent pas bien.** On y lit par exemple : ouverture de cabine en échec, plan impossible, application inutile sans réseau à bord. Ces fonctions sont neuves et la dépendance au réseau est un point faible. **[Vérifié]**
5. **Sur le site, on choisit l'emplacement de sa cabine à l'enregistrement en ligne, qui ouvre 7 jours avant le départ.** La carte d'embarquement indique le numéro de cabine et le pont. Aucune source consultée ne montre un plan interactif des ponts pendant ce choix. **[Vérifié pour le délai, non trouvé pour le plan]** Chez les concurrents ferries directs (Corsica Linea, La Méridionale, Moby, GNV), nous n'avons trouvé ni clé numérique ni plan interactif. Les croisiéristes (MSC, Royal Caribbean, Celebrity) proposent, eux, des plans de ponts dans l'app et une clé numérique sur certains navires.

---

## 1. Comment fonctionne « Me repérer à bord » ?

### Ce qui est vérifié

- **Fonctionnement par scan de QR codes.** Note de version 3.2.0 du 9 décembre 2025, sur la fiche App Store en anglais : *« View the ship's deck plan by scanning QR codes on board »*. La fiche française dit la même chose : plan du bateau consultable en scannant des QR codes à bord. Le bouton ouvre la caméra pour cette raison. ([App Store FR](https://apps.apple.com/fr/app/corsica-ferries/id1072157006), [App Store EN](https://apps.apple.com/lk/app/id1072157006?l=en-gb))
- **Historique des versions liées au plan** (App Store FR, historique des versions) :
  - 3.2.0 (09/12/2025) : plan via QR code, déverrouillage de cabine, code Wi-Fi et Food pass depuis la carte d'embarquement.
  - 3.3.1 (15/12/2025) : mode hors ligne.
  - 3.4.0 (19/05/2026) : correction de l'affichage du plan après le scan d'un QR code.
  - 3.4.6 (18/06/2026) : traductions des permissions caméra pour le scan des QR codes.
  - 3.4.8 (17/07/2026) : *« Added the ship map for the Mega Serena »* et forte baisse de la consommation de batterie pendant l'affichage du plan.
  - Les années des versions 3.4.x se déduisent de la date de la version 3.4.12 (21 septembre 2026), donnée par l'API iTunes et par Google Play.
- **Description Google Play** : la liste des fonctions se termine par *« Repérez vous à bord. »* ([Google Play](https://play.google.com/store/apps/details?id=fr.corsicaweb.corsicaferries&hl=fr))
- **Google Play classe l'app dans la catégorie « Cartes et navigation ».** Les permissions déclarées comprennent la caméra, la position précise (GPS et réseau), le Bluetooth et le NFC. ([Google Play](https://play.google.com/store/apps/details?id=fr.corsicaweb.corsicaferries&hl=fr))
- **Mega Serena.** C'est l'ancien Stena Vision, acheté en novembre 2025. Sa première traversée Toulon-Bastia a eu lieu le 28 mai 2026. Son plan n'est arrivé dans l'app qu'en juillet 2026. ([TourMaG, 28/05/2026](https://www.tourmag.com/Corsica-Ferries-le-Mega-Serena-realise-sa-premiere-traversee-_a131997.html))

### Ce qu'affirme le prestataire [Source commerciale]

Le studio Appstronaute présente l'app Corsica Ferries comme l'une de ses réalisations, avec une collaboration depuis 2022. Il décrit :

- une « géolocalisation à bord via QR codes et plans vectoriels SVG » ;
- une « navigation indoor » qu'il qualifie de précise ;
- une app développée en React Native et TypeScript.

Il ne parle pas de réalité augmentée. ([Appstronaute](https://appstronaute.com/projects/corsica-ferries))

### Ce qu'on ne sait pas

- **Guidage jusqu'à la cabine** : rien dans les sources publiques. Aucune ne dit si l'app trace un itinéraire ou si elle montre seulement le plan avec l'endroit du QR code scanné.
- **Navires équipés de QR codes** : liste non publiée. Le plan du Mega Serena est cité nommément, ce qui laisse penser que les autres navires avaient déjà le leur. **[Supposition]**
- **Date de mise en place des QR codes à bord, emplacement et nombre des panneaux** : non trouvés.
- **Réalité augmentée** : aucune source n'en parle.

### Notre hypothèse de fonctionnement [Supposition]

1. Le passager ouvre « Me repérer à bord », et la caméra s'active.
2. Il scanne un QR code fixé à bord, par exemple sur un palier ou près d'un ascenseur.
3. Le QR code identifie le navire, le pont et la position.
4. L'app affiche le plan SVG du pont avec un marqueur « vous êtes ici ».

Le plan semble embarqué dans l'app (mode hors ligne, plan ajouté par mise à jour), ce qui permettrait de l'utiliser sans réseau. La baisse de consommation de batterie de la version 3.4.8 suggère un affichage animé, ou une boussole qui reste active. À vérifier à bord.

---

## 2. Comment fonctionne « Ouvrir ma cabine » ?

### Ce qui est vérifié

- **Date d'arrivée : version 3.2.0 du 9 décembre 2025.** Note de version : *« Unlock your cabin directly from the app »*, que la fiche française rend par « Déverrouillez votre cabine directement depuis l'application ». ([App Store FR](https://apps.apple.com/fr/app/corsica-ferries/id1072157006), [App Store EN](https://apps.apple.com/lk/app/id1072157006?l=en-gb))
  - Un moteur de recherche résume la fiche en attribuant la fonction à la version 3.1.0 du 13/10/2025. La lecture directe des fiches FR et EN la place bien en 3.2.0 ; la 3.1.0 concerne la taille de police.
- **Annonce dans la presse en mai 2026** : « accès dématérialisé aux cabines », le smartphone servant de clé sans passage par la réception. Les articles ne nomment ni technologie, ni navire, ni prestataire. ([TourMaG, 04/05/2026](https://www.tourmag.com/Corsica-Ferries-renforce-son-offre-estivale-2026-et-accelere-sa-transformation-digitale_a131627.html), [Petites Affiches, 04/05/2026](https://www.petitesaffiches.fr/actualites,069/economie,045/corsica-ferries-muscle-son-offre,42362.html), [La Quotidienne, 06/05/2026](https://www.laquotidienne.fr/corsica-ferries-2026-une-saison-estivale-sur-le-bout-des-doigts/))
- **Permissions Android** : association à des appareils Bluetooth, accès aux paramètres Bluetooth, contrôle de la communication en champ proche (NFC). Ces permissions sont cohérentes avec une clé numérique. ([Google Play](https://play.google.com/store/apps/details?id=fr.corsicaweb.corsicaferries&hl=fr))
- **Avant la clé numérique**, un blog de 2020 décrivait une clé magnétique remise par l'équipage. ([Voyager en photos, 2020](https://voyagerenphotos.com/2020/10/avis-corsica-ferries/))

### Ce qu'affirme le prestataire [Source commerciale]

Selon Appstronaute :

- le smartphone devient une clé de cabine en **Bluetooth Low Energy**, présentée comme « une première dans le transport maritime français » ;
- l'app dialogue avec les serrures par des ponts natifs BLE (SDK Swift et Kotlin) ;
- la cabine digitale aurait un taux d'adoption de 68 % ;
- la page ne nomme **pas** le fabricant des serrures.

Ces chiffres ne sont pas vérifiables. ([Appstronaute](https://appstronaute.com/projects/corsica-ferries))

### Ce qu'on ne sait pas

- **Fabricant des serrures** : rien de public. Nous avons cherché « Corsica Ferries » avec Vingcard / Assa Abloy, Salto et dormakaba, sans résultat. Ces trois fabricants proposent des clés mobiles pour navires ; par exemple, Assa Abloy présente l'Aurora Botnia comme le premier ferry au monde à utiliser l'accès mobile. Mais aucun ne cite Corsica Ferries. ([Assa Abloy, ferries](https://www.assaabloy.com/uk/en/solutions/industries/marine/ferries), [Salto, marine](https://saltosystems.com/ja-jp/industries/marine/))
- **Navires équipés** : non publié.
- **Conditions d'activation** : non publiées. On ignore à partir de quel moment la clé est active (enregistrement fait ? embarquement scanné ?), si elle peut être partagée entre les occupants de la cabine, et ce qui est prévu en cas d'échec (retour à la carte de la réception ?).

---

## 3. Fonctionnalités, versions, notes et avis

### Fiches

| | App Store (France) | Google Play |
|---|---|---|
| Lien | [id1072157006](https://apps.apple.com/fr/app/corsica-ferries/id1072157006) | [fr.corsicaweb.corsicaferries](https://play.google.com/store/apps/details?id=fr.corsicaweb.corsicaferries&hl=fr) |
| Éditeur | Corsica Ferries France | Corsica Ferries (Bastia) |
| Note | 2,8/5 (291 notes, API iTunes au 09/12/2026) | 2,5/5 (957 avis) |
| Téléchargements | non publié | plus de 500 000 |
| Dernière version | 3.4.12, 21/09/2026 | 3.4.12, 21/09/2026 |
| Prérequis | iOS 16.4, 80,7 Mo | n.c. |

### Fonctionnalités (descriptions des stores et notes de version) [Vérifié]

- Consultation des réservations, des informations de voyage et des points de fidélité.
- Réservation, billets électroniques sans impression, modification de réservation.
- Enregistrement en ligne et choix de cabine, carte d'embarquement avec QR code.
- Programme Corsica Club : frais de dossier offerts, points, réductions, avantages à bord.
- Notifications sur l'état du voyage et l'ouverture de l'enregistrement (depuis 2022, [Corse Net Infos, 17/08/2022](https://www.corsenetinfos.corsica/La-nouvelle-application-mobile-de-Corsica-Ferries_a66364.html)).
- Coupons et avoirs (3.0.3, mars 2025).
- Double authentification et code à usage unique (3.0.0, décembre 2024).
- Refonte de l'application (3.0.2, février 2025).
- Taille de police accessible (3.1.0, octobre 2025).
- Déverrouillage de cabine, plan via QR code, **code Wi-Fi et Food pass affichés depuis la carte d'embarquement** (3.2.0, décembre 2025).
- Mode hors ligne (3.3.1, décembre 2025).
- Plaque d'immatriculation pour certains voyages (3.3.3, janvier 2026).
- Plan du Mega Serena (3.4.8, juillet 2026).
- Informations pratiques : promotions, lignes, navires, accès aux ports, actualité, agenda en Corse.
- Presse 2026 : paiement fractionné en 2, 3 ou 4 fois sur les achats en ligne ([TourMaG](https://www.tourmag.com/Corsica-Ferries-renforce-son-offre-estivale-2026-et-accelere-sa-transformation-digitale_a131627.html)).
- La rubrique « Autres articles » de TourMaG cite aussi une IA nommée « Serena » qui accompagne les clients jusqu'à la réservation. Nous n'avons pas lu cet article.

**Non trouvé** : menus du restaurant dans l'app, achat de Wi-Fi dans l'app, billets dans Apple Wallet. Un avis de 2021 réclamait le Wallet.

### Avis qui touchent l'orientation à bord ou la clé de cabine

Tous ces avis viennent de Google Play, page lue le 9 décembre 2026. Ils sont paraphrasés ici et datés d'après les métadonnées de la page :

- **12/09/2026** : seule la carte d'embarquement a fonctionné ; « ouverture de cabine, plan… » impossibles.
- **07/09/2026** : cartes d'embarquement inaccessibles, pas de choix de cabine, et l'app « n'a pas fonctionné pour ouvrir la cabine ».
- **26/05/2026** : « L'ouverture de porte ne fonctionne pas ». Sans Wi-Fi ni données à bord, l'app ne sert plus à rien car les informations ne sont pas stockées en local.
- **20/01/2026** : plus d'accès au QR code ni aux informations, message « pas de connexion au réseau ».
- **14/07/2026** : erreur après le choix des dates et de la cabine pendant une réservation.

Les rares avis visibles sur l'App Store ne parlent ni du plan ni de la clé. L'un d'eux (août 2026) se plaint de notifications introuvables et du nom du navire communiqué tard.

---

## 4. Le parcours de réservation de cabine sur le site

Le site corsica-ferries.fr renvoie une erreur 403 aux robots. Nous avons donc lu le site britannique officiel, corsica-ferries.co.uk, qui appartient à la même compagnie.

### Types de cabines [Vérifié]

D'après les pages [cabins](https://www.corsica-ferries.co.uk/cheap-fare/cabins.html) et [crossing](https://www.corsica-ferries.co.uk/ferry/crossing.html) :

- **Intérieure (sans hublot)** : 2 ou 4 lits simples, douche et WC.
- **Extérieure (avec hublot)** : 2 ou 4 lits simples, ou un lit double.
- **Luxe** : hublot, lit double (ou double plus simple), coin salon, TV.
- **Cabines pour chiens** (sol en linoléum) et **cabines adaptées PMR**.
- **Cabines de jour** : à partir de 30 €. Pour celles-ci, une cabine intérieure ou extérieure est **attribuée** par la compagnie. Elles sont accessibles environ 30 minutes après le départ et doivent être libérées 30 minutes avant l'arrivée.
- **Cabines de nuit** : à partir de 56 €. Elles doivent être libérées 45 minutes ou 1 heure avant l'arrivée ; les deux pages donnent un délai différent.
- Le site précise que les types de cabines ne sont pas identiques sur tous les navires.

### Choix de l'emplacement [Vérifié]

- *« When checking in (7 days before departure) passengers may choose their cabin location. »* ([crossing](https://www.corsica-ferries.co.uk/ferry/crossing.html))
- La page [check-in](https://www.corsica-ferries.co.uk/checkin.html) précise :
  - l'enregistrement en ligne ouvre 7 jours avant le départ ;
  - on peut choisir sa cabine et surclasser son hébergement ;
  - on peut ajouter des options comme le *late check-in* ou le petit-déjeuner en cabine ;
  - la carte d'embarquement indique le numéro de cabine et le pont.

### Y a-t-il un plan ?

- **Non trouvé.** Aucune page consultée ne parle d'un plan des ponts pendant le choix de la cabine, et nous n'avons pas pu voir l'écran réel, qui est derrière une réservation. Il faudra le vérifier avec une vraie réservation à J-7.
- Un article de TourMaG de 2010 indiquait que la première app iPhone permettait de consulter le plan des bateaux ou des cabines ([TourMaG, 2010](https://www.tourmag.com/Corsica-Ferries-lance-son-appli-iPhone_a39469.html)). Cela ne dit rien du parcours actuel.
- Un avis Google Play de septembre 2026 dit « pas eu le choix de la cabine », ce qui laisse penser que le choix n'est pas toujours proposé.

---

## 5. Ce que font les concurrents

| Compagnie | Plan de bord dans l'app | Clé numérique | Source |
|---|---|---|---|
| **Corsica Linea** | Non trouvé | Non trouvé. Carte magnétique remise à la réception. | [Services à bord](https://www.corsicalinea.com/eng/life-on-board/services-on-board), [Plaquette régie 2026](https://www.corsicalinea.com/app/uploads/2026/06/PLAQUETTE-LA-REGIE-CORSICA-LINEA_compressed.pdf) (e-mails « Bienvenue à bord », écrans en cabine) |
| **La Méridionale** | Non trouvé. Aucune app passagers trouvée sur l'App Store FR. | Non trouvé | Recherche API iTunes |
| **Moby** | Non trouvé. L'app « Moby Ferries » (iOS, v1.0.4, novembre 2026) sert à réserver, gérer, recevoir des alertes et utiliser le Moby Club. | Non. En haute saison, la cabine est attribuée au check-in et la clé se retire à l'info point du navire. | [Moby, cabines](https://www.moby.it/servizio-clienti/informazioni-viaggio/cabine/), [Moby, app](https://www.moby.it/la-compagnia/news/app-moby-ios-android/) |
| **GNV** | Non trouvé | Non trouvé | [GNV, Cabin Plus](https://www.gnv.it/en/ferry-offers/italy/sistemazioni-plus-italia) |
| **Baleària** (ferries espagnols, pour comparaison) | Non mentionné | **Oui** : QR code reçu par SMS 24 h avant, présenté près de la porte de la cabine. Navires « smart » : Ramon Llull, Jaume III, Cecilia Payne, Nápoles, Hypatia de Alejandría, Marie Curie, Abel Matutes. | [Ferryhopper, 26/01/2026](https://www.ferryhopper.com/fr/blog/ferry-news/balearia-smart-ship-ferries-services) |
| **Celebrity Cruises** | **Oui** : plan de chaque pont (ascenseurs, escaliers, lieux moins connus) ; le programme du jour indique le pont et le lieu de chaque activité. | **Oui** : déverrouillage de la cabine en faisant glisser le doigt sur le téléphone, sur les navires de la classe Edge, le Celebrity Constellation et les navires rénovés. | [Celebrity, 24/03/2025](https://celebritycruises.com/blog/celebrity-cruises-app) |
| **Royal Caribbean** | **Oui** : *« detailed deck maps »* | Clé numérique annoncée sur certains navires et cabines | [App Store](https://apps.apple.com/fr/app/id1260728016), [Cruise Critic](https://www.cruisecritic.com/news/e-muster-keyless-cabin-check-in-and-more-royal-caribbean-group-announces-smartphone-app-improvements) (page non lue, 403) |
| **MSC Croisières** | Carte interactive annoncée selon un résumé de recherche (page officielle non lue, erreur 401). La description App Store ne la mentionne pas. | Ouverture de cabine selon le même résumé. La description App Store cite la carte de croisière numérique pour payer. | [App Store MSC for Me](https://apps.apple.com/fr/app/id1221939391) |

En résumé, parmi les ferries vers la Corse, **Corsica Ferries semble la seule compagnie à proposer à la fois une clé numérique et un plan dans son app**. C'est ce que nous avons pu vérifier, sans garantie que la recherche soit exhaustive. Le niveau de référence pour le repérage à bord reste celui des croisiéristes, avec des plans de ponts détaillés et des lieux reliés au programme du jour.

---

## Ce que ça change pour notre projet

- **Les briques de base existent déjà chez Corsica Ferries** : plan par QR code, clé BLE, choix de cabine à J-7. Refaire la même chose n'apporterait rien. Notre valeur ajoutée peut porter sur trois points :
  - le **choix de cabine sur un plan visuel** au moment de la réservation ou de l'enregistrement, avec des critères comme le calme, la proximité d'un ascenseur, le centre du navire contre le mal de mer, ou une cabine PMR ou pour chien ;
  - le **guidage pas à pas** du parking ou de la passerelle jusqu'à la cabine ;
  - une **fiabilité hors ligne** réelle.
- **Le hors-ligne est indispensable.** À bord, les passagers n'ont souvent ni réseau ni Wi-Fi, et c'est la plainte n° 1 dans les avis. Il faut embarquer le plan, la carte d'embarquement et le numéro de cabine dans l'app, et ne dépendre que du QR code ou du BLE local.
- **Le QR code est une bonne solution pour se repérer à bord** : il ne coûte presque rien, fonctionne sans réseau, et le GPS ne fonctionne pas dans un navire en acier. Nous pouvons garder le principe en ajoutant un itinéraire, des repères visuels (couleurs de ponts, avant et arrière du navire) et un mode accessible.
- **Le plan doit être modélisé par navire.** Le Mega Serena est arrivé en mai 2026 et son plan n'a été intégré qu'en juillet. Un format de plan simple à produire (SVG ou graphe de nœuds) est un argument à présenter.
- **Questions à poser à Corsica Ferries pendant le hackathon** :
  - Quels navires ont des QR codes et des serrures connectées ?
  - Quel est le fabricant des serrures, et existe-t-il un SDK ?
  - Peut-on accéder aux plans de ponts et à l'inventaire des cabines par numéro ?
  - Quel est le taux d'échec de la clé numérique ?
  - Le plan est-il affiché lors du choix de cabine à J-7 ?

---

## Sources

**Stores**
- App Store France, fiche et historique des versions : https://apps.apple.com/fr/app/corsica-ferries/id1072157006
- App Store, fiche en anglais (notes de version citées) : https://apps.apple.com/lk/app/id1072157006?l=en-gb
- API iTunes (note, nombre de notes, version, date) : https://itunes.apple.com/lookup?id=1072157006&country=fr
- Google Play : https://play.google.com/store/apps/details?id=fr.corsicaweb.corsicaferries&hl=fr
- App Store, Moby Ferries : https://apps.apple.com/fr/app/id6761371845
- App Store, MSC for Me : https://apps.apple.com/fr/app/id1221939391
- App Store, Royal Caribbean : https://apps.apple.com/fr/app/id1260728016

**Corsica Ferries (site officiel britannique)**
- Cabines : https://www.corsica-ferries.co.uk/cheap-fare/cabins.html
- Traversée et cabines (choix de l'emplacement à J-7) : https://www.corsica-ferries.co.uk/ferry/crossing.html
- Enregistrement en ligne : https://www.corsica-ferries.co.uk/checkin.html

**Presse**
- TourMaG, 04/05/2026, offre estivale 2026 et transformation digitale : https://www.tourmag.com/Corsica-Ferries-renforce-son-offre-estivale-2026-et-accelere-sa-transformation-digitale_a131627.html
- Petites Affiches, 04/05/2026 : https://www.petitesaffiches.fr/actualites,069/economie,045/corsica-ferries-muscle-son-offre,42362.html
- La Quotidienne, 06/05/2026 : https://www.laquotidienne.fr/corsica-ferries-2026-une-saison-estivale-sur-le-bout-des-doigts/
- TourMaG, 28/05/2026, première traversée du Mega Serena : https://www.tourmag.com/Corsica-Ferries-le-Mega-Serena-realise-sa-premiere-traversee-_a131997.html
- Corse Net Infos, 17/08/2022, nouvelle application : https://www.corsenetinfos.corsica/La-nouvelle-application-mobile-de-Corsica-Ferries_a66364.html
- TourMaG, 2010, première app iPhone : https://www.tourmag.com/Corsica-Ferries-lance-son-appli-iPhone_a39469.html
- Ferryhopper, 26/01/2026, navires « smart » de Baleària : https://www.ferryhopper.com/fr/blog/ferry-news/balearia-smart-ship-ferries-services

**Prestataire (source commerciale)**
- Appstronaute, projet Corsica Ferries : https://appstronaute.com/projects/corsica-ferries

**Concurrents et fabricants**
- Corsica Linea, services à bord : https://www.corsicalinea.com/eng/life-on-board/services-on-board
- Corsica Linea, plaquette régie 2026 : https://www.corsicalinea.com/app/uploads/2026/06/PLAQUETTE-LA-REGIE-CORSICA-LINEA_compressed.pdf
- Moby, cabines : https://www.moby.it/servizio-clienti/informazioni-viaggio/cabine/
- Moby, application : https://www.moby.it/la-compagnia/news/app-moby-ios-android/
- GNV, Cabin Plus : https://www.gnv.it/en/ferry-offers/italy/sistemazioni-plus-italia
- Celebrity Cruises, application : https://celebritycruises.com/blog/celebrity-cruises-app
- Cruise Critic, Royal Caribbean (non lu, 403) : https://www.cruisecritic.com/news/e-muster-keyless-cabin-check-in-and-more-royal-caribbean-group-announces-smartphone-app-improvements
- Assa Abloy, ferries : https://www.assaabloy.com/uk/en/solutions/industries/marine/ferries
- Salto, marine : https://saltosystems.com/ja-jp/industries/marine/

**Divers**
- Blog Voyager en photos, 2020 (clé magnétique) : https://voyagerenphotos.com/2020/10/avis-corsica-ferries/

**Non accessibles** : corsica-ferries.fr (403 pour les robots), page officielle MSC for Me (401), Cruise Critic (403), Appshunter (403). Aucun post LinkedIn de Corsica Ferries sur ces fonctions n'a été trouvé par la recherche web.
