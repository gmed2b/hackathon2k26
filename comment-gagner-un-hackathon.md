# Hackathon Corsica Ferries : le guide de l'équipe

> Hackathon de l'Université de Corse · défi Corsica Ferries : *concevoir une application pour faciliter la réservation de cabines et leur localisation*.
> 4 étudiants, outillés en agents IA. Mis à jour le 09/12/2026, avant le reveal des défis de ce soir.

## Sommaire

1. [La méthode en 6 règles](#1-la-méthode-en-6-règles)
2. [L'équipe et les rôles](#2-léquipe-et-les-rôles)
3. [Comprendre le problème](#3-comprendre-le-problème)
4. [Le produit](#4-le-produit)
5. [Le pitch](#5-le-pitch)
6. [Les questions du jury](#6-les-questions-du-jury)
7. [Déroulé et checklists](#7-déroulé-et-checklists)
8. [Références](#8-références)

---

## 1. La méthode en 6 règles

1. **On gagne sur les décisions produit, pas sur le code.** Avec l'IA, toutes les équipes vont coder vite. Ce qui départage : le bon problème, un utilisateur précis, une démo claire, un récit qui tient en 5 minutes.
2. **L'IA cherche, l'équipe décide.** On ne demande jamais « quelle app faire pour Corsica Ferries ? » (toutes les équipes auront la même réponse). On s'en sert pour creuser le problème : fréquence, coût, temps perdu, solutions existantes. Toute affirmation chiffrée est vérifiée avant d'aller sur une slide.
3. **Un utilisateur précis, jamais « tout le monde ».** On choisit un persona principal et on suit son parcours réel, minute par minute, pour trouver la friction et la supprimer à la racine.
4. **Trois fonctionnalités qui résolvent le problème, pas quinze.** Pour chacune : qui l'utilise ? Est-ce qu'elle résout le problème central ou c'est un bonus ? Les bonus attendent que le cœur soit fini.
5. **Le pitch se construit en même temps que le produit.** Quelqu'un se demande en permanence « comment on montre ça au jury ? ». La démo suit le parcours de l'utilisateur, fonctionnalité principale en premier.
6. **Ne jamais mentir au jury.** Ce qui est simulé, on le dit. Ce qui n'est pas fait : « en 24 h, voici ce qui marche, voici la suite ».

Ce qui change chez nous par rapport à un hackathon classique : **le client est dans la salle.** Corsica Ferries pose le défi et juge. La question n'est pas « quel problème du transport maritime ? » mais « quel problème de Corsica Ferries, et qu'est-ce qu'ils peuvent vraiment brancher sur ce qu'ils ont déjà ? ».

---

## 2. L'équipe et les rôles

Deux jours, c'est court : quatre personnes qui codent en même temps se marcheraient dessus, même avec l'IA. Deux personnes codent, chacune avec son agent Claude, et deux personnes portent l'idéation, les maquettes et le pitch. Les deux moitiés comptent autant : le code sans le bon problème et la bonne démo ne gagne pas.

| Qui | Rôle pendant le hackathon | Livrables |
|---|---|---|
| **Mehdi** | **Capitaine, front-end, intégration et pitch.** Tient `SPEC.md`, arbitre les fonctionnalités, code le front avec son agent, intègre le back, porte le pitch | Application de démo, deck (ArtCraft), vidéo de secours |
| **L3** | **Back-end et données**, avec son agent Claude. Modèle navire / ponts / cabines / lieux à bord, calcul d'itinéraire (vers la cabine, retour à la voiture), données hors-ligne | API conforme au contrat, jeu de données du navire de démo |
| **M2** | **UX, UI et direction visuelle.** Parcours utilisateur, maquettes des écrans, vue isométrique des ponts, pictogrammes, cohérence avec l'univers Corsica Ferries (jaune, garages par animaux) | Maquettes que le front reprend, visuels du deck |
| **M1** | **Idéation, problème et jury.** Questions aux mentors, recherche (avis, chiffres), inventaire des lieux à bord, test chronométré, préparation des questions du jury. Le jour du pitch : pilote la démo pendant que Mehdi parle | Fiche « problème et preuves », chiffres avant/après, liste de questions et réponses |

Pitcher et piloter la démo à deux évite le moment où l'orateur se bat avec son téléphone.

Le dépôt de code est dans [app/](app/) : `CLAUDE.md` (règles pour les agents), `SPEC.md` (le produit), un dossier par rôle (`front/`, `back/`, `design/`), `docs/contrat-api.md` (le contrat entre le front et le back, à écrire ensemble avant de coder).

### Règles de travail

1. **Un fichier de vérité, `SPEC.md`** : persona, problème, les 3 fonctionnalités, le scénario de démo minute par minute, ce qui est hors périmètre. Chaque agent le lit avant de coder, ce qui l'empêche d'inventer des fonctionnalités.
2. **Un dossier par personne**, jamais deux agents sur les mêmes fichiers. Le front et le back ne se parlent que par le contrat d'API. Un commit Git par heure au moins.
3. **La tranche verticale d'abord** : à H+6, le parcours complet marche même s'il est moche. On embellit ensuite.
4. **Les textes du pitch sont écrits par un humain**, l'IA sert à couper et à simplifier. Le jury reconnaît le jargon généré.
5. **Vérifier le règlement ce soir** : usage de l'IA, code préparé à l'avance, propriété du code. On repart de zéro sur le code.

---

## 3. Comprendre le problème

### 3.1 Le parcours réel du passager (c'est aussi l'accroche du pitch)

1. Il arrive au port, impatient, il part en vacances.
2. Il entre dans le garage. Il ne sait pas s'il doit monter ou descendre.
3. Il se gare, il voit « Poisson 4 ». Il ne sait pas à quoi ça correspond. (Sur le panneau 2023 du Mega Victoria, les garages sont bien codés par **couleur et animal** : hippocampe au pont 5, crabe et pieuvre au pont 4, étoile de mer et poisson au pont 3.)
4. Il monte au pont 7, à l'information. Devant lui, le plan de tous les ponts. Il ne sait pas où aller, ni même ce qu'il y a à bord.
5. Il cherche sa cabine, avec les sacs et les enfants, parfois à 23 h.
6. À l'arrivée, il doit retrouver sa voiture. Corsica Ferries le sait : ses brochures portent un autocollant rouge « Rappelez-vous de l'emplacement de votre voiture ».

Deux problèmes se mélangent : **trouver sa cabine** (et sa voiture au retour) et **ne pas savoir ce que propose le navire** (restaurants, bar, boutique, pont extérieur, espace enfants, chenil, infirmerie).

### 3.2 Ce qu'on sait déjà

- **Flotte** : 10 navires fin 2026 (Mega Express, Two, Three, Four, Mega Smeralda, Mega Andrea, Pascal Lota, Mega Regina, Mega Victoria, Mega Serena arrivé en mai 2026), **chacun avec un plan différent**. Corsica Ferries ne publie aucun plan de pont sur son site.
- **L'entreprise** : SAS basée à Bastia (groupe Lota Maritime), environ 66 % des passagers maritimes vers la Corse en 2025, 384 M€ de chiffre d'affaires en 2024. Détail : [app/docs/recherche/entreprise-et-charte.md](app/docs/recherche/entreprise-et-charte.md).
- **Choix de cabine** : il existe déjà. « Lors du check-in, soit 7 jours avant le départ, vous pouvez choisir l'emplacement de votre cabine » (page officielle Cabines). Mais sans plan visuel.
- **Numérotation exploitable** : le premier chiffre est le pont (6420 → pont 6), les numéros pairs et impairs correspondent souvent aux deux bords. On peut calculer un itinéraire à partir du seul numéro.
- **À bord, les panneaux affichent déjà « Vous êtes ici »**. Un QR code au palier reprend ce principe en numérique.
- **Volume** : environ 662 000 passagers cumulés sur Toulon-Ajaccio à fin octobre 2025 (CCI de Corse), environ 183 000 passagers Corsica Ferries à Bastia en septembre 2025. À recouper.
- **Irritants publics** (avis clients) : cabine « Luxury » qui s'avère basique, cabine réservée à l'aller mais oubliée au retour, cabine PMR introuvable.

### 3.3 L'application Corsica Ferries existe : ce qu'elle fait et ce qui manque

Détail et sources : [app/docs/recherche/app-corsica-ferries.md](app/docs/recherche/app-corsica-ferries.md).

**Ce qu'elle fait déjà** (iOS et Android, version 3.4.12 de septembre 2026, développée par le studio Appstronaute d'après sa propre page) :
- réservation, e-billet, enregistrement en ligne avec **choix de la cabine 7 jours avant le départ**, carte d'embarquement avec numéro de cabine et pont, Corsica Club, notifications, code Wi-Fi et Food pass ;
- **« Me repérer à bord »** (depuis décembre 2025) : on scanne un QR code affiché à bord et l'app montre le plan du pont. Un plan par navire (celui du Mega Serena ajouté en juillet 2026) ;
- **« Ouvrir ma cabine »** (depuis décembre 2025) : le téléphone sert de clé de cabine, en Bluetooth d'après le studio ;
- un mode hors ligne (décembre 2025).

**Ce qui ne marche pas bien, d'après les avis 2026** : clé et plan qui échouent, application inutilisable sans réseau à bord. Notes : 2,8/5 sur l'App Store, 2,5/5 sur Google Play (plus de 500 000 téléchargements).

**Ce qu'on n'a trouvé nulle part** :
- un **itinéraire** jusqu'à la cabine (l'app montre un plan avec « vous êtes ici », rien n'indique qu'elle trace un chemin) ;
- un **parcours relié** voiture → cabine → voiture. Le retour à la voiture existe en partie : depuis 2023, le Mega Victoria a un « Parking Memo », des QR codes au garage pour retrouver son véhicule (presse de mai 2023). Mais c'est au passager de penser à scanner, et rien ne relie sa place de garage à sa cabine ;
- un **plan visuel au moment de choisir sa cabine** ;
- une **vue de tous les lieux à bord** reliée à sa cabine.

**Ce que ça change pour nous** : on ne présente ni « un plan à bord » ni « retrouver sa voiture » comme des idées neuves, Corsica Ferries a déjà commencé les deux. C'est même une preuve que le problème est réel pour eux. On part de leurs briques (QR codes à bord, Parking Memo, plans par navire, clé, choix de cabine à J-7) et on apporte ce qui manque : le chemin, le retour à la voiture, le choix visuel, et un fonctionnement hors ligne fiable. Au pitch, montrer qu'on connaît leur app est un point fort. Chez les autres compagnies vers la Corse (Corsica Linea, La Méridionale, Moby), on n'a trouvé ni plan ni clé dans l'app : seuls les croisiéristes font mieux.

### 3.4 Personas (en retenir un seul pour la démo)

1. **La famille en voiture, traversée de nuit Toulon → Ajaccio** (persona principal conseillé). Deux adultes, deux enfants, embarquement tardif, sacs à la main. Veut trouver sa cabine sans passer par l'information, savoir où dîner, retrouver sa voiture le matin.
2. Le passager à mobilité réduite : itinéraire sans marches, cabine adaptée.
3. Le passager avec un chien : cabine *dog friendly*, chenil, zone animaux.
4. **L'équipage de l'information** (côté entreprise) : moins de « où est la cabine 6420 ? » aux heures de pointe. C'est l'argument qui parle à Corsica Ferries.

### 3.5 Questions aux mentors, dès le reveal

- Combien de passagers passent à l'information pour demander leur chemin ? Aux heures de pointe, combien de membres d'équipage sont mobilisés ?
- Y a-t-il du réseau à bord (Wi-Fi, 4G près des côtes) ? Si non, tout doit marcher hors-ligne.
- Avez-vous des plans de ponts exploitables (PDF, DWG) ? Une signalétique commune à la flotte ?
- Que fait aujourd'hui « Me repérer à bord » ? Sur quels navires ? Est-ce que les passagers l'utilisent, et qu'est-ce qui ne marche pas ?
- Qui développe l'app actuelle (interne, prestataire) ? Une nouvelle fonctionnalité doit-elle s'y intégrer ?
- Quelles sont vos réclamations les plus fréquentes liées aux cabines et à l'orientation ?
- Le jury : qui est-il exactement (métier, tech, direction) ? C'est pour eux qu'on écrit le pitch.

---

## 4. Le produit

### 4.1 L'USP

*« Choisissez votre cabine en la voyant sur le plan, laissez-vous guider de votre voiture jusqu'à sa porte, découvrez tout ce qu'il y a à bord, et le matin retrouvez votre voiture, même sans réseau. »*

Version courte pour le pitch : **« De la voiture à la cabine, et retour, sans demander son chemin. »**

Positionnement : on **enrichit l'onglet « À bord » qui existe déjà**, on ne refait pas une app. On s'appuie sur ce qu'ils ont (e-billet, choix de cabine au check-in, « Me repérer à bord », « Ouvrir ma cabine ») et on ajoute ce qui manque : le chemin, le retour à la voiture, le choix visuel de la cabine.

### 4.2 Les 3 fonctionnalités

1. **Le chemin du garage à la cabine, et de la cabine à la voiture.** L'app connaît la cabine (réservation) et la zone de garage (le passager scanne le panneau « Poisson 4 » ou la choisit). Elle trace le chemin : « escalier bleu, pont 6, à droite, 5e porte ». Les QR codes déjà installés à bord servent à se recaler en route. Mode PMR (ascenseurs uniquement). Le matin, elle ramène à la voiture sans rien demander. **Fonctionnalité principale, montrée en premier.**
2. **Le navire en vue isométrique, pont par pont, avec tous les lieux à bord.** Cabines, restaurants, bar, boutique, pont extérieur, espace enfants, chenil, information. On touche un lieu : horaires et chemin depuis sa cabine. Ça répond au moment « devant le plan de tous les ponts, je ne sais même pas ce qu'il y a à bord ».
3. **Choisir sa cabine sur le plan**, à l'enregistrement (J-7), là où le choix existe déjà mais sans visuel : où est la cabine, près de quoi, loin des moteurs, proche de l'escalier de son garage, cabines PMR et pour chien. C'est le volet « réservation » du défi.

*Bonus, seulement si les trois sont finies* : vue depuis le hublot, tableau de bord de l'équipage, alerte « cabine à l'aller mais pas au retour », menus et horaires des restaurants.

### 4.3 Pensé pour être intégré demain

On construit comme si Corsica Ferries devait intégrer la solution dans son application la semaine suivante. Concrètement :

- **Tout part des données du passager, sans saisie.** La réservation donne le navire et le numéro de cabine. Au garage, le passager scanne le panneau de sa zone (ou la choisit en un geste) : l'app connaît alors son point de départ (« Poisson 4 ») et son arrivée (cabine 6420), et calcule le chemin. Le même parcours s'adapte à chaque passager, à chaque navire, à chaque place de parking.
- **Le retour à la voiture est automatique.** La zone de garage est gardée en mémoire, et le matin l'app propose d'elle-même « Retour à votre voiture : Poisson 4, pont 3 ».
- **Un navire = un fichier de données.** Ponts, cabines, escaliers, zones de garage, lieux à bord : décrits une fois par navire, au même format pour toute la flotte. Ajouter un navire, c'est remplir ce fichier, pas recoder l'app.
- **Ça s'insère dans leur onglet « À bord »**, avec leurs couleurs, leurs polices et leur ton.
- **Fonctionnel avant d'être spectaculaire.** Pas de survol cinématique ni de visite automatique : chaque écran sert à une action du passager.

### 4.4 La vue isométrique : la faire sans se piéger

- **Charte Corsica Ferries** (relevée dans le CSS de leur site) : jaune `#FFED00`, bleu marine `#252B6A`, police Montserrat (libre), boutons jaunes à texte marine, vouvoiement. Variables CSS prêtes dans [app/docs/recherche/entreprise-et-charte.md](app/docs/recherche/entreprise-et-charte.md). Les panneaux de bord suivent le même code : fond marine, cartouches jaunes, garages en aplats de couleur avec un animal par pont.
- **Direction artistique** : isométrie 2D/3D minimaliste (ponts empilés et écartés, volumes simples, aplats de couleur, pictogrammes), proche de l'univers visuel Corsica Ferries. Version hackathon simple ; plus tard, une scène 3D plus fidèle recréée dans Blender d'après des photos réelles des navires, puis affichée en Three.js.
- **Générée depuis les plans 2D**, pas modélisée à la main : chaque nouveau navire demande un plan, pas un graphiste 3D. C'est la réponse à « combien ça coûte pour toute la flotte ? ».
- Isométrique simple (ponts empilés et écartés, couleurs par type d'espace, pictogrammes) plutôt que 3D réaliste : plus lisible, plus rapide sur le téléphone du juge.
- La 3D sert le guidage, elle n'est pas le produit. Si elle rame sur un téléphone d'entrée de gamme, on perd des points.

### 4.5 L'avant/après, à mesurer pour de vrai

- **Test à l'université** : un bâtiment à plusieurs étages joue le navire, une salle joue la cabine. 5 personnes cherchent avec un simple numéro (« avant »), 5 autres avec l'app (« après »). On chronomètre et on compte les demandes d'aide.
- Au pitch : « Avant : X min et Y demandes d'aide. Après : Z min, aucune demande d'aide (test sur 10 personnes) ».
- Si les mentors donnent le nombre de questions reçues à l'information, on le convertit en heures d'équipage économisées.

---

## 5. Le pitch

Mehdi pitche, M1 (ou M2) pilote la démo. 5 minutes.

### 5.1 L'accroche (brouillon à dire à voix haute, puis à couper)

> « Vous avez tous déjà pris le bateau. Vous partez en vacances, vous êtes impatients. Vous entrez dans le garage… et là : je monte ? Je descends ? Vous vous garez, vous voyez écrit *Poisson 4*. Super. Mais ça veut dire quoi, *Poisson 4* ?
>
> Vous montez au pont 7, à l'information. Devant vous, le plan de tous les ponts du navire. Vous ne savez pas où aller. Vous ne savez même pas ce qu'il y a à bord.
>
> Alors, qui ici s'est déjà perdu sur un ferry ? »
>
> *(pause, mains levées)*
>
> « Et le lendemain matin, il faut retrouver sa voiture. Qui n'a jamais pris en photo le panneau *Poisson 4*, ou sa voiture, pour être sûr de s'en souvenir ? Ou entendu ses parents dire : "prends une photo du panneau" ? »
>
> *(pause, sourires)*
>
> « Et le matin, à l'annonce de l'arrivée, tout le monde descend en même temps. On ne retrouve plus la photo, on se trompe d'étage, on fait demi-tour avec les valises et les enfants, et derrière, les voitures attendent pour débarquer. »

Ce qui marche dans cette accroche : tout le monde dans la salle l'a vécu, surtout en Corse ; « Poisson 4 » est un détail vrai qui fait sourire et prouve qu'on connaît le terrain ; la photo du panneau est un réflexe que tout le monde reconnaît, et elle montre que les passagers bricolent déjà leur propre solution. La question fait lever des mains. Garder les phrases courtes, ne pas la lire.

Elle prépare aussi la démo : « cette photo du panneau, l'app la remplace. Elle sait déjà où vous êtes garé, et le matin elle vous ramène à votre voiture. »

### 5.2 Slide par slide

| # | Slide | Contenu | Durée |
|---|---|---|---|
| 1 | Accroche | Le parcours garage → Poisson 4 → pont 7 → plan illisible, question à la salle, la photo du panneau, la panique du matin | 0:50 |
| 2 | Preuves | La photo du panneau prise par les passagers, le Parking Memo du Mega Victoria, l'autocollant « Rappelez-vous de l'emplacement de votre voiture », avis clients cités, réponses des mentors, trafic CCI | 0:25 |
| 3 | Coût | Passagers × minutes perdues, temps de l'équipage de l'information aux heures de pointe | 0:15 |
| 4 | Ce qui existe | Votre app montre déjà le plan du pont par QR code et ouvre la cabine. Il manque le chemin, le retour à la voiture et le choix visuel de la cabine | 0:15 |
| 5 | Solution | « De la voiture à la cabine, et retour, sans demander son chemin. » Un écran | 0:15 |
| 6 | Démo | Choix de la cabine sur le plan (J-7) → garage, scan de « Poisson 4 » → chemin jusqu'à la cabine → vue isométrique et restaurants → le matin, retour à la voiture. En mode avion | 2:00 |
| 7 | Avant / après | Résultats du test chronométré | 0:20 |
| 8 | Comment c'est fait | Plan 2D → navire automatique, coût par navire, module intégrable dans l'app actuelle | 0:20 |
| 9 | Équipe | 4 profils complémentaires, étudiants de l'université, on prend ces bateaux | 0:10 |

**Vidéo de secours** de la démo, enregistrée avant le pitch (Wi-Fi, téléphone, tout peut planter).

---

## 6. Les questions du jury

Écouter chaque question jusqu'au bout, ne pas argumenter, répondre court.

| Question probable | Réponse à préparer |
|---|---|
| Comment ça s'intègre à notre app ? | Dans l'onglet « À bord » existant ; ce qui est simulé dans la démo, on le dit |
| Combien coûte la mise en place sur toute la flotte ? | Généré depuis les plans 2D : temps de saisie d'un pont à estimer |
| Comment vous localisez sans GPS ? | QR codes aux paliers + itinéraire pas à pas ; les balises sont une suite possible, pas la V1 |
| Et sans réseau à bord ? | Tout est téléchargé avec l'e-billet, fonctionne en mode avion (on le montre) |
| Accessibilité ? | Mode PMR, contrastes, guidage texte sans 3D |
| Données personnelles ? | Rien de plus que l'e-billet, aucune position envoyée au serveur |
| Pourquoi pas juste un plan PDF ? | Le test chronométré |
| Qu'est-ce qui n'est pas fait ? | Le dire franchement, avec la suite |
| Vous avez déjà « Me repérer à bord » et le Parking Memo, qu'apportez-vous ? | Question la plus probable. Vos outils montrent où l'on est, séparément. Nous relions tout en un seul parcours calculé pour chaque passager : sa place de garage, le chemin jusqu'à sa cabine, le retour le matin, sans qu'il pense à scanner. Et on réutilise vos QR codes et vos plans |
| Qui fait déjà ça ? | Apps de croisière (plans de ponts), guidage dans les aéroports ; Corsica Linea et La Méridionale à vérifier |

---

## 7. Déroulé et checklists

### 7.1 Ce soir, au reveal

- [x] Lire le défi exact (recopié dans `app/SPEC.md`) et le règlement : aucune contrainte, on fait ce qu'on veut
- [ ] Savoir qui est dans le jury (pas encore connu)
- [ ] Récupérer auprès du mentor les plans du navire et la stack technique imposée
- [ ] Poser les questions de la section 3.5
- [x] Installer l'app Corsica Ferries (onglet « À bord » trouvé)
- [x] Comprendre « Me repérer à bord » et « Ouvrir ma cabine » (recherche faite, à confirmer avec les mentors)

### 7.2 Pendant (modèle sur 24 h, à caler sur la durée réelle)

| Créneau | Objectif |
|---|---|
| H0 à H2 | Mentors, persona et problème figés dans `SPEC.md` |
| H2 à H3 | Les 3 fonctionnalités et le scénario de démo |
| H3 à H8 | Tranche verticale : garage → cabine de bout en bout |
| H8 à H14 | Vue isométrique et points d'intérêt, données réalistes ; le deck avance |
| H14 à H16 | Test chronométré, chiffres avant/après |
| H16 à H20 | Finitions, bonus seulement si le cœur est fini ; **gel des fonctionnalités à H20** |
| H20 à H22 | Vidéo de secours, déploiement, test sur plusieurs téléphones |
| H22 à H24 | 3 répétitions chronométrées, questions du jury |

### 7.3 Sur scène

- [ ] Accroche sans lire, question à la salle, pause
- [ ] Fonctionnalité principale montrée en premier
- [ ] Démo en mode avion
- [ ] Chiffres avant/après réels
- [ ] Zéro jargon, rien d'inventé

---

## 8. Références

**Corsica Ferries**
- Application officielle (App Store) : <https://apps.apple.com/app/id1072157006>
- Lancement de l'application de relation client (Tourmag) : <https://www.tourmag.com/Corsica-Ferries-lance-sa-nouvelle-application-de-relation-client_a115012.html>
- Nouvelle application mobile (Corse Net Infos) : <https://www.corsenetinfos.corsica/La-nouvelle-application-mobile-de-Corsica-Ferries_a66364.html>
- Première app iPhone, 2010 (Tourmag) : <https://www.tourmag.com/Corsica-Ferries-lance-son-appli-iPhone_a39469.html>
- Fiche détaillée (tiers) : <https://mwm.ai/apps/corsica-ferries/1072157006>
- Avis clients : [eBuyClub](https://www.ebuyclub.com/avis/corsica-ferries-1024), [Custplace](https://fr.custplace.com/corsica-ferries), [iGraal](https://fr.igraal.com/avis/corsica-ferries)
- Trafic CCI de Corse : [synthèse octobre 2025](https://www.cci.corsica/wp-content/uploads/2025/11/10-2025_passagers_synthese_ok.pdf), [Bastia septembre 2025](https://bastia-port.cci.corsica/wp-content/uploads/sites/6/2025/10/bia_sept_25.pdf)
- Ferryscanner, choisir sa cabine de nuit : <https://www.ferryscanner.com/fr/blog/corsica-ferries-cabine-de-nuit>

**Dans le dépôt**
- Plans de ponts, photos, modèles 3D de la flotte : [references/README.md](references/README.md)
- Inspirations visuelles 3D et ancienne version de ce guide (avec les notes sur la vidéo) : [sources/video/ancien-guide-avec-notes-video.md](sources/video/ancien-guide-avec-notes-video.md)
