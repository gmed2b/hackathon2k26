# Gagner le hackathon Corsica Ferries : notes, méthode et références

> Hackathon de l'Université de Corse · défi Corsica Ferries : *concevoir une application pour faciliter la réservation de cabines et leur localisation*.
> Équipe : 4 étudiants, qui travaillent avec des agents IA.
> Document préparé le 28/11/2026.

## Sommaire

1. [La vidéo source](#1-la-vidéo-source)
2. [L'essentiel en 10 points](#2-lessentiel-en-10-points)
3. [Notes détaillées, étape par étape](#3-notes-détaillées-étape-par-étape)
4. [Ce que la vidéo ne dit pas](#4-ce-que-la-vidéo-ne-dit-pas)
5. [Transposition : 4 étudiants + IA](#5-transposition--4-étudiants--ia)
6. [Application au défi Corsica Ferries](#6-application-au-défi-corsica-ferries)
7. [Le pitch, slide par slide](#7-le-pitch-slide-par-slide)
8. [Préparer les questions du jury](#8-préparer-les-questions-du-jury)
9. [Checklists](#9-checklists)
10. [Références](#10-références)
11. [Transcript complet (anglais)](#11-transcript-complet-anglais)

---

## 1. La vidéo source

| | |
|---|---|
| Titre | *How I Won 11 Hackathons, Complete Guide* |
| Chaîne | Scaler School of Technology |
| Lien | <https://www.youtube.com/watch?v=YwANe-1W8iU> |
| Durée | 13 min 53 s, publiée le 10/10/2026 |
| Intervenant | Zahur, étudiant à la Scaler School of Technology (Inde) : 11 hackathons gagnés sur 15, alors qu'il avait fini 53e sur 100 à son premier. Aujourd'hui *founding AI engineer* dans une startup de santé américaine, il organise aussi des hackathons. |

Chapitres : 0:00 Intro · 3:24 Étape 0 · 3:41 Étape 1 · 4:47 Étape 2 · 6:29 Étape 3 · 8:09 Étape 4 · 11:51 Questions du jury · 12:44 Conseil final.

Méthode : audio téléchargé avec `yt-dlp`, transcrit en local avec `whisper-cli` (whisper.cpp, modèle `large-v3-turbo`). Les fichiers bruts sont dans [sources/video/](sources/video/) : `transcript-en.txt`, `transcript-en.srt` (sous-titres horodatés), `transcript-en.md`, `video.wav`, `video.info.json`, `video.description`.

---

## 2. L'essentiel en 10 points

1. **Un hackathon n'est pas un concours de code.** C'est un concours de décisions produit : des hypothèses claires sur l'utilisateur et sur une métrique, qu'on peut expliquer et montrer vite.
2. **Le projet le plus technique gagne rarement.** Sa première équipe avait entraîné un modèle de ML maison et a fini 53e.
3. **Étape 0 : choisir son hackathon** (thème, stack, jury, cohérence avec son parcours). Pour vous c'est déjà fait ; en revanche, étudier le jury reste valable.
4. **Étape 1 : ne jamais demander l'idée à ChatGPT ou Claude.** Utiliser l'IA pour **rechercher le problème** : taille, fréquence, coût, solutions existantes.
5. **Étape 2 : un persona précis**, jamais « tout le monde ». Puis supprimer la friction à la racine, quitte à changer de support (exemple : l'agriculteur à qui on donne un numéro de téléphone avec une IA plutôt qu'une app).
6. **Étape 3 : trois fonctionnalités qui résolvent le problème suffisent**, pas quinze. Optimiser l'USP. Pour chaque fonctionnalité, se demander : qui l'utilise ? Résout-elle le problème central, ou est-ce un *nice to have* ?
7. **Zéro friction de bout en bout** : la solution doit s'insérer dans les outils que l'utilisateur a déjà (import et export, par exemple).
8. **Étape 4 : vendre au pitch.** Une personne de l'équipe pense la démo pendant que les autres construisent, et le deck avance en parallèle du produit.
9. **Déroulé du deck** : problème + question à la salle → preuves → coût du problème → solution (en langage simple) → démo selon le parcours réel de l'utilisateur → avant/après chiffré → (archi) → équipe.
10. **Questions du jury** : écouter jusqu'au bout, ne pas argumenter, connaître ses concurrents, **ne jamais mentir** sur ce qui est construit (« pas fait en 24 h, voici la suite »).

---

## 3. Notes détaillées, étape par étape

### Intro (0:00 à 3:24) : l'échec fondateur

- Premier hackathon (*Buildverse*, national) : une idée autour du soin de la peau, un modèle de ML maison sur photos, beaucoup de fonctionnalités, une démo qui marchait, un pitch préparé. Résultat : 53e sur 100.
- Ses fausses explications : « pas assez technique », « les gagnants sont en dernière année ». Il a ensuite gagné 10 hackathons en 2e année.
- Le déclic : il ne gagne pas parce qu'il code plus pendant 24 ou 36 h, il gagne grâce à des **décisions produit** (utilisateur, métrique) **explicables et démontrables vite**.

### Étape 0 (3:24) : choisir ses hackathons

Se renseigner sur la stack, les sujets, le thème et **les juges**, et ne s'engager que si cela sert son parcours.
→ Pour vous : le défi est choisi. Il reste à savoir qui juge (des gens de Corsica Ferries ? des enseignants ? des profils tech ou métier ?), car c'est pour eux que le pitch doit être écrit.

### Étape 1 (3:41) : comprendre le problème

- L'erreur classique : coller le thème dans ChatGPT ou Claude et demander « que dois-je construire ? ». On obtient une idée « optimisée pour les mots-clés », la même que celle des autres équipes.
- La bonne méthode : identifier le secteur, puis utiliser l'IA **pour la recherche** sur les problèmes actuels de ce secteur.
- Ce qu'il faut chercher : **métriques, taille du problème, fréquence, argent ou temps perdu, solutions existantes**.
- Y passer beaucoup de temps : l'idée vient d'elle-même ensuite.

### Étape 2 (4:47) : un produit orienté utilisateur

- Question clé : *quel est précisément le persona ?* « Les étudiants », c'est encore trop large : il faut préciser lesquels (filière scientifique, gestion, commerce…).
- Le parcours utilisateur est décisif. Exemple : pour des agriculteurs peu à l'aise avec le numérique, une app mobile ne marchera pas, alors qu'un **numéro de téléphone** avec une IA (touches ou voix naturelle) marchera.
- Repérer la friction que l'utilisateur subit et **l'éliminer à la racine** : c'est ce qui sépare un produit ordinaire d'un produit gagnant.

### Étape 3 (6:29) : une solution unique

- Pas besoin de 15 fonctionnalités, **3 qui résolvent le problème suffisent**.
- Définir l'**USP** (*unique selling proposition*) et optimiser pour elle, pas pour la techno (« IA + blockchain »), la latence ou le nombre de modèles.
- **Éliminer la friction** du début à la fin. Si l'outil vient se greffer sur un logiciel existant, prévoir l'import et l'export.
- Le filtre à appliquer à chaque fonctionnalité : *Qui l'utilisera ? Résout-elle le problème central, ou est-ce un « good-to-have » ?* Les extras ne viennent qu'une fois l'USP terminée.

### Étape 4 (8:09) : vendre au pitch

- Même avec la meilleure solution, si on ne la montre pas en 5 minutes, c'est perdu.
- **Une personne dédiée** se demande en continu comment montrer chaque fonctionnalité en démo et au pitch. Le deck se construit **en parallèle** du produit.
- Structure du deck :
  1. **Problème** et utilisateur concerné, avec une **question à la salle** qui fait lever des mains et brise la glace.
  2. **Preuves** : enquêtes, rapports, articles de presse. Le problème est réel, ressenti, signalé et mesuré.
  3. **Coût du problème** : argent, temps.
  4. **Solution** : écran d'accueil et description **compréhensible par quelqu'un qui n'a aucune connaissance technique**. Pas de jargon généré par une IA (« big data, blockchain, AIML »).
  5. **Démo** : le parcours exact de l'utilisateur idéal. Expliquer pourquoi tel support a été choisi, montrer d'abord la fonctionnalité principale et ne pas la noyer dans les extras.
  6. **Avant / après** : « avant, 13 h ; maintenant, 3 h », « avant 20 000, maintenant 3 000 ».
  7. *(optionnel)* Architecture, technologies, répartition du travail.
  8. **Équipe** : pourquoi vous êtes les bonnes personnes.

### Questions du jury (11:51)

- Écouter chaque question jusqu'au bout, calmement, sans argumenter.
- Connaître par cœur son USP, ses fonctionnalités et ses **concurrents**.
- Ce qui n'est pas fait, le dire : « contrainte de 24 h, voici ce qui est construit, voici la suite ». **Les juges détestent les mensonges** : un juge qui flaire du faux, c'est fini.

### Conseil final (12:44)

Un hackathon est une **simulation de construction de produit**. Pas besoin d'être le meilleur programmeur de la salle : il faut un cadre clair, l'esprit ouvert, et se voir comme *un ingénieur qui résout un problème, pas qui code*.

---

## 4. Ce que la vidéo ne dit pas

Son cadre est solide, mais il vient de hackathons généralistes en Inde, avec 100 équipes et des sponsors tech. Votre contexte est différent :

- **Le client est dans la salle.** Corsica Ferries a posé le défi et va juger. La bonne question n'est donc plus « quel problème du secteur ? » mais **« quel problème de Corsica Ferries, et qu'est-ce qu'ils peuvent réellement intégrer ? »**. Il faut parler leur langage : flotte, saisonnalité, réception à bord, coûts d'exploitation.
- **L'IA a changé la donne depuis 2024.** Toutes les équipes vont produire du code vite. Le code devient donc encore moins différenciant et l'avantage se déplace vers ce que la vidéo met en avant : le choix du problème, le persona, la démo, le récit. Les équipes qui délèguent l'idée à l'IA auront toutes la même.
- **La 3D attire, mais elle peut piéger.** Vos recherches (Three.js, survols de drone, visites d'hôtels) montrent ce qui épate en vidéo. La règle de l'étape 3 s'applique : **la 3D doit servir l'USP** (choisir et trouver sa cabine), elle n'est pas l'USP. Une 3D qui rame sur le téléphone du juge vous coûte des points.
- **La vidéo ne parle pas de la robustesse de la démo.** Une démo en direct plante facilement (Wi-Fi, téléphone, API). Il faut une vidéo de secours.
- **Elle ne parle pas non plus de mesurer l'avant/après.** Elle donne des chiffres, mais pas la façon de les obtenir : voir la section 6.6.

---

## 5. Transposition : 4 étudiants + IA

### 5.1 Les rôles

Chaque rôle a un humain responsable et des agents IA qui travaillent pour lui. Personne ne code « en vrac ».

| Rôle | Responsable de | Ce que l'IA fait pour lui |
|---|---|---|
| **A. Produit & pitch** (le « démo-man » de l'étape 4) | Le problème, le persona, le scénario de démo, le deck, le chronométrage, les questions du jury | Recherche documentaire (avis clients, chiffres de trafic, concurrents), simulation de jury qui pose des questions difficiles, relecture du deck en « zéro jargon » |
| **B. Front & 3D** | L'écran que le jury voit : choix de cabine en 3D, parcours de guidage | Génération de la scène Three.js à partir d'un plan de pont, itérations visuelles, réglage des performances mobiles |
| **C. Données & back** | Modèle de données (navires, ponts, cabines, points de repère), réservation simulée, mode hors-ligne | Schéma, API, jeu de données de démonstration, tests |
| **D. Design & terrain** | Interface, accessibilité, signalétique (QR codes), test utilisateur chronométré, vidéo de secours | Maquettes, textes de l'interface, montage de la vidéo de démo |

Le rôle A n'est pas un rôle « en moins » : la vidéo le dit explicitement, c'est souvent lui qui fait gagner.

### 5.2 Règles de travail avec l'IA

1. **L'IA cherche, l'équipe décide.** Interdit : « donne-nous une idée d'app pour Corsica Ferries ». Autorisé : « quels sont les irritants des passagers de ferries de nuit d'après les avis publics ? Cite les sources. »
2. **Un fichier de vérité partagé** (`SPEC.md` à la racine du dépôt) : persona, problème, les 3 fonctionnalités, le scénario de démo minute par minute, ce qui est hors périmètre. Chaque agent de code le lit avant de travailler, ce qui l'empêche d'inventer des fonctionnalités.
3. **Des agents en parallèle, sur des fichiers séparés.** B, C et D ont chacun leur agent sur leur dossier (`/app-3d`, `/api`, `/design`), sans que deux agents touchent les mêmes fichiers. Un commit Git toutes les heures au moins.
4. **La démo d'abord, en « tranche verticale ».** À H+6, un parcours complet doit marcher même s'il est moche : réserver → voir sa cabine → être guidé. On embellit ensuite.
5. **Tout ce que l'IA affirme comme un fait est vérifié** (chiffres, citations) avant d'aller sur une slide : un juge de Corsica Ferries connaît ses chiffres.
6. **Les textes du pitch sont écrits par un humain**, puis l'IA sert à couper et à simplifier, pas l'inverse. Le jury reconnaît le jargon généré.
7. **Une répétition avec un jury simulé** : on donne le deck à l'IA en lui demandant de jouer un directeur des opérations de Corsica Ferries sceptique, et on note ses 15 questions.
8. **Vérifier le règlement** : usage de l'IA, code écrit avant l'événement, propriété du code.

### 5.3 Déroulé type (à caler sur la durée réelle du hackathon)

**Avant l'événement (dès maintenant)**
- A : dossier de recherche (section 6.1) et liste de questions à poser aux mentors de Corsica Ferries.
- B : un prototype Three.js jetable « pont de navire extrudé depuis un plan 2D », pour connaître les pièges à l'avance (pas pour le réutiliser tel quel si le règlement l'interdit).
- C : modèle de données navire / pont / cabine / repère.
- D : benchmark des apps concurrentes (voir section 6.4) et premiers croquis.

**Pendant (exemple sur 24 h)**

| Créneau | Objectif |
|---|---|
| H0 à H2 | Écouter la présentation du défi, **interroger les mentors**, figer le persona et le problème dans `SPEC.md` |
| H2 à H3 | Choisir les 3 fonctionnalités et écrire le scénario de démo |
| H3 à H8 | Tranche verticale fonctionnelle, de bout en bout |
| H8 à H14 | Qualité de la fonctionnalité principale, 3D, données réalistes. Le deck avance (A) |
| H14 à H16 | **Test utilisateur chronométré** (section 6.6), chiffres avant/après |
| H16 à H20 | Finitions, *good-to-have* seulement si l'USP est terminée, **gel des fonctionnalités à H20** |
| H20 à H22 | Enregistrement de la vidéo de secours, déploiement, tests sur plusieurs téléphones |
| H22 à H24 | 3 répétitions chronométrées, préparation des questions du jury, sommeil si possible |

---

## 6. Application au défi Corsica Ferries

### 6.1 Étape 1 : ce qu'on sait déjà (à vérifier et compléter)

- **Flotte** : une douzaine de navires jaunes (les chiffres varient selon les sources, de 12 à 14), dont les Mega Express, Mega Smeralda, Mega Andrea, Mega Regina, Pascal Lota. Point important : **chaque navire a un plan différent**.
- **Cabines** : intérieures, extérieures, Luxury, *dog friendly*, adaptées PMR sur certains navires. Toutes avec salle d'eau privative.
- **Réservation actuelle** : trajet → dates → passagers et véhicule → type de cabine → paiement → e-billet. Les sources consultées ne parlent pas de choix d'une cabine précise sur un plan.
- **App actuelle** (d'après un guide tiers) : e-billets, notifications d'embarquement et de perturbations, suivi des navires en temps réel. **Ce qu'on ne trouve pas : rien sur la localisation de la cabine à bord.** C'est précisément le trou que le défi pointe.
- **Volume** : Toulon-Ajaccio, environ 662 000 passagers cumulés à fin octobre 2025 (CCI de Corse) ; environ 183 000 passagers Corsica Ferries à Bastia en septembre 2025. À recouper dans les PDF de la CCI.
- **Irritants publics** (avis clients) : cabine payée « Luxury » qui s'avère basique, cabine réservée à l'aller mais oubliée au retour, cabine PMR impossible à obtenir. Tous relèvent de la **réservation de cabine**, c'est le premier volet du défi.

**Questions à poser aux mentors de Corsica Ferries dès H0**
- Combien de temps l'équipage de réception passe-t-il à orienter les passagers à l'embarquement ? Y a-t-il des pics (traversées de nuit, départs en été) ?
- Le passager peut-il aujourd'hui choisir sa cabine précise ou seulement une catégorie ? Pourquoi ?
- Avez-vous des plans de ponts exploitables (PDF, DWG) ? Une signalétique standard sur la flotte ?
- Y a-t-il du réseau à bord (Wi-Fi, 4G près des côtes) ? *Si la réponse est non, l'app doit fonctionner hors-ligne.*
- Comment l'app actuelle est-elle développée (interne, prestataire) ? Une fonctionnalité doit-elle s'intégrer dans cette app ou peut-elle être autonome ?
- Quelles sont vos réclamations les plus fréquentes liées aux cabines ?

### 6.2 Étape 2 : personas précis (en retenir **un** principal)

1. **La famille en voiture, traversée de nuit Toulon → Ajaccio** (persona principal conseillé). Deux adultes, deux enfants, embarquement tardif, montée depuis le garage avec les sacs. Ses besoins : savoir **avant** de réserver si la cabine est calme, loin des moteurs, proche de l'escalier du garage ; puis **trouver la cabine en moins de 3 minutes** sans demander à la réception.
2. **Le passager à mobilité réduite** : il lui faut une cabine adaptée garantie à la réservation, et un itinéraire sans marches (ascenseurs).
3. **Le passager avec chien** : cabine *dog friendly* et accès au chenil ou à la zone animaux.
4. **L'équipage de réception (côté B2B)** : moins de questions « où est la cabine 7214 ? », un tableau de bord des arrivées en cabine. C'est un argument pour Corsica Ferries.

Exemple de friction éliminée à la racine, dans l'esprit de l'agriculteur au téléphone : **pas d'app à installer ni de réseau à bord nécessaire**. Le guidage tient dans l'e-billet (lien ou QR code), il est téléchargé avant l'embarquement et fonctionne ensuite hors-ligne. Les repères physiques sont des **QR codes ou des numéros aux paliers d'escalier**, car le GPS ne fonctionne pas dans un navire en acier.

### 6.3 Étape 3 : USP et 3 fonctionnalités

**USP proposée** : *« Voyez votre cabine avant de la réserver, puis laissez-vous guider jusqu'à sa porte, même sans réseau. »*

1. **Choisir sa cabine sur le plan 3D du navire.** Vue en coupe du pont, cabine mise en évidence, vue depuis le hublot (cabine extérieure ou intérieure), distance jusqu'au garage, à l'ascenseur et au restaurant, indicateur de bruit. Cette fonctionnalité répond aux irritants « Luxury qui n'en était pas une » et « PMR introuvable ».
2. **Le guidage du garage à la cabine.** Un itinéraire pas à pas (« pont 5, escalier B, à droite, 3e porte »), recalé en scannant les QR codes des paliers, avec mode PMR (ascenseurs uniquement). Il fonctionne hors-ligne.
3. **La carte de cabine dans l'e-billet** : numéro, pont, plan miniature, rappel avant l'arrivée au port. On peut y ajouter un contrôle (« vous avez une cabine à l'aller mais pas au retour ») qui répond directement à un avis client.

*Good-to-have, seulement si les trois premières sont terminées* : vue jour/nuit et coucher de soleil depuis le hublot, survol cinématique du navire en introduction, tableau de bord de l'équipage.

**L'argument technique qui rassure le jury** : la 3D n'est pas modélisée à la main navire par navire. Elle est **générée à partir du plan de pont 2D** (des données JSON : murs, portes, numéros de cabine) et extrudée en Three.js, à la manière procédurale de *Rhumb Line* ou *Hotel Komaiha* (voir les références). Chaque nouveau navire demande donc un plan, pas un graphiste 3D. C'est la réponse à la question « combien ça coûte sur 12 navires ? ».

### 6.4 Concurrents et inspirations à connaître pour le jury

- Les apps des compagnies de croisière, qui proposent plans de ponts et choix de cabine en ligne (à vérifier en détail avant l'événement : leurs apps de bord, leurs plans de ponts sur le web).
- Les autres compagnies de ferries vers la Corse (Corsica Linea, La Méridionale) : comment présentent-elles les cabines ?
- Le guidage intérieur dans les aéroports et centres commerciaux (plans, *wayfinding*).
- Vos références 3D (section 10.3) pour le niveau visuel.

### 6.5 Où mettre la 3D « wow » sans se piéger

| Effet vu dans les références | Usage dans le projet | Risque |
|---|---|---|
| Arrivée en drone sur l'immeuble (whizz_xD, Cinematic Zoom) | Ouverture du pitch : de la mer au navire, puis au pont, puis à la cabine (10 secondes) | Faible si c'est une vidéo pré-enregistrée |
| Vue en coupe ou maquette (techartist_, Underwater hotel) | **Le cœur de la fonctionnalité 1** : le pont en coupe, cabine en surbrillance | À tester sur un téléphone d'entrée de gamme |
| Vue depuis le hublot et océan procédural (ABYSSAL, Rhumb Line) | Aperçu « cabine extérieure » | Coûteux en GPU, prévoir une version simplifiée |
| Mode jour/nuit (Luxora, techartist_) | *Good-to-have* | Ne pas y passer de temps avant H16 |
| FPV ou splats gaussiens (SplatFPV, Spark) | À éviter pour la démo : il faudrait des scans réels des navires | Élevé |

### 6.6 L'avant/après, à mesurer pour de vrai

La vidéo insiste sur l'avant/après chiffré. Ne l'inventez pas : **mesurez-le**.

- **Test proxy à l'université** : un bâtiment à plusieurs étages joue le navire, une salle joue la cabine. 5 personnes cherchent la salle avec un simple numéro (« avant »), 5 autres avec votre guidage (« après »). On chronomètre et on compte les erreurs.
- Au pitch : « Avant : X min et Y demandes d'aide. Après : Z min, zéro demande d'aide (test sur 10 personnes, bâtiment de 4 étages) ». C'est honnête, vérifiable et marquant.
- Côté entreprise : si les mentors donnent le nombre de questions reçues à la réception, convertissez-le en heures d'équipage économisées.

---

## 7. Le pitch, slide par slide

Pitch de 5 minutes, adapté de la structure de la vidéo :

| # | Slide | Contenu proposé | Durée |
|---|---|---|---|
| 0 | Ouverture | Survol de 10 secondes : la mer, le navire jaune, plongée jusqu'à une porte de cabine | 0:10 |
| 1 | Problème + question | *« Qui s'est déjà retrouvé dans une coursive de ferry à 23 h, une valise dans une main et un enfant dans l'autre, à chercher sa cabine ? »* (attendre les mains levées) | 0:30 |
| 2 | Preuves | Avis clients cités (cabine non conforme, oubli au retour, PMR), chiffres de trafic CCI, réponses des mentors | 0:30 |
| 3 | Coût | Volume de passagers en cabine × minutes perdues + temps de l'équipage de réception + réclamations | 0:20 |
| 4 | Solution | Une phrase en langage courant, l'écran d'accueil | 0:20 |
| 5 | Démo | Parcours réel : choisir sa cabine en 3D → e-billet → à bord, hors-ligne, guidage du garage à la cabine (fonctionnalité principale en premier) | 2:00 |
| 6 | Avant / après | Résultats du test chronométré | 0:20 |
| 7 | Comment c'est construit | Plan 2D → 3D automatique, coût par navire, intégration possible dans l'app existante | 0:20 |
| 8 | Équipe | Les 4 rôles, et pourquoi vous (étudiants corses qui prennent ces bateaux ?) | 0:10 |

Le lien local, si vous l'avez (vous prenez ces ferries), est un argument d'équipe très fort devant un jury corse.

---

## 8. Préparer les questions du jury

| Question probable | Réponse à préparer |
|---|---|
| Comment s'intègre-t-on à notre système de réservation ? | API ou module de l'app existante. Ce qui est simulé dans la démo, le dire clairement. |
| Combien coûte la 3D pour toute la flotte ? | Générée depuis les plans 2D : estimer le temps de saisie d'un pont. |
| Comment localisez-vous sans GPS ? | Recalage par QR codes aux paliers, itinéraire pas à pas ; le positionnement par balises est une suite possible, pas la V1. |
| Et sans réseau à bord ? | Données téléchargées avec l'e-billet, fonctionnement hors-ligne. |
| Accessibilité ? | Mode PMR, contrastes, textes lisibles, guidage sans 3D possible. |
| Données personnelles ? | Rien de plus que l'e-billet actuel, pas de suivi de position envoyé au serveur. |
| Qu'est-ce qui n'est pas fait ? | Le dire franchement, avec la suite prévue (règle de la vidéo : ne jamais mentir). |
| Pourquoi pas juste un plan PDF ? | Résultat du test chronométré. |

---

## 9. Checklists

**Avant le jour J**
- [ ] Règlement lu (IA autorisée ? code préparé à l'avance autorisé ?)
- [ ] Dossier de recherche (section 6.1) vérifié, sources notées
- [ ] Questions aux mentors imprimées
- [ ] Prototype 3D jetable testé sur 2 téléphones
- [ ] Dépôt Git, `SPEC.md` vide prêt, hébergement de démo prêt (déploiement en 1 commande)
- [ ] Rôles A, B, C, D attribués

**Pendant**
- [ ] Persona et problème figés à H2
- [ ] Tranche verticale à H8
- [ ] Test chronométré fait
- [ ] Gel des fonctionnalités à H20
- [ ] Vidéo de secours enregistrée
- [ ] 3 répétitions chronométrées, 5 minutes au maximum

**Sur scène**
- [ ] Question à la salle, pause, mains levées
- [ ] Fonctionnalité principale montrée en premier
- [ ] Chiffres avant/après réels
- [ ] Zéro jargon
- [ ] Rien d'inventé

---

## 10. Références

### 10.1 Vidéo et méthode
- *How I Won 11 Hackathons, Complete Guide*, Scaler School of Technology : <https://www.youtube.com/watch?v=YwANe-1W8iU>

### 10.2 Corsica Ferries (recherche du 28/11/2026, à recouper avec le site officiel)
- Ferryhopper, fiche Corsica Ferries : <https://www.ferryhopper.com/fr/ferry-operators/corsica-ferries>
- Ferryhopper, flotte : <https://www.ferryhopper.com/it/ferry-operators/corsica-ferries/vessels/corsica-ferries>
- Ferryscanner, quelle cabine choisir pour une traversée de nuit : <https://www.ferryscanner.com/fr/blog/corsica-ferries-cabine-de-nuit>
- Omio, Corsica Ferries : <https://www.omio.fr/compagnies/ferries/corsica-ferries-h2tqa>
- Présentation et application (guide tiers) : <https://informations-pratiques.org/articles/mon-compte-corsica-ferries.html>
- Actualités Tourmag : <https://www.tourmag.com/Corsica-Ferries-toutes-les-dernieres-actualites-a114759>
- Fiches navires Direct Ferries : [Mega Express Four](https://www.directferries.fr/corsica_ferries_mega_express_four.htm), [Mega Express Five](https://www.directferries.fr/corsica_ferries_mega_express_five.htm), [Corsica Victoria](https://www.directferries.fr/corsica_ferries_corsica_victoria.htm), [Sardinia Regina](https://www.directferries.fr/corsica_ferries_sardinia_regina.htm)
- Avis clients : [eBuyClub](https://www.ebuyclub.com/avis/corsica-ferries-1024), [Custplace](https://fr.custplace.com/corsica-ferries), [iGraal](https://fr.igraal.com/avis/corsica-ferries), [Avis Vérifiés, Corsica Linea](https://www.avis-verifies.com/avis-clients/corsicalinea.com?p=376rm)
- Trafic passagers CCI de Corse : [synthèse octobre 2025](https://www.cci.corsica/wp-content/uploads/2025/11/10-2025_passagers_synthese_ok.pdf), [détail octobre 2025](https://www.cci.corsica/wp-content/uploads/2025/11/10-2025_passagers_detailles_ok.pdf), [synthèse juin 2026](https://www.cci.corsica/wp-content/uploads/2026/07/06-2026_passagers_synthese_.pdf)
- Port de Bastia : [septembre 2025](https://bastia-port.cci.corsica/wp-content/uploads/sites/6/2025/10/bia_sept_25.pdf), [novembre 2025](https://bastia-port.cci.corsica/wp-content/uploads/sites/6/2025/12/bia_nov_25.pdf)
- Bilan annuel 2025, DREAL Corse : <https://www.corse.developpement-durable.gouv.fr/IMG/pdf/p_scil_does_ot_bilan_annuel_2025.pdf>

### 10.2 bis Plans de ponts, photos et modèles 3D de la flotte
Collecte du 29/11/2026 (19 plans de ponts, 103 photos sous licence libre, 14 photos officielles de cabines, 2 navires de la flotte disponibles en 3D sous licence CC BY) : voir [references/README.md](references/README.md).

### 10.3 Références 3D (recherche précédente)

*Seule la démo Luxora Hotel avait été ouverte ; les autres démos n'ont pas été testées. Les nombres de likes sont arrondis.*

**Les plus proches de l'idée**
- Luxora Hotel, hôtel 3D avec lumière, météo, éclairage des chambres, orbite automatique : <https://3d-hotel-booking.vercel.app/> · post de l'auteur : <https://x.com/faruq_so/status/2087198336411435199>
- First Page 3D Showroom, traversée d'appartement au scroll, puis visite à pied, lumières précalculées pour le mobile : <https://firstpage3d.com/en/>
- Rhumb Line, cabine de navire 3D en pur code, hublot avec tempête, navigation de port en port : <https://shockingmike.github.io/rhumb-line/>
- Hotel Komaiha, hôtel art déco 100 % procédural, étage par étage : <https://hotel-komaiha.vercel.app/>
- Luxury Property Showcase, caméra au scroll avec GSAP, points cliquables : <https://zenith-xi-lilac.vercel.app/>

**Tendance sur X (novembre 2026) : du plan 2D à la visite 3D par IA**
- everestchris6, blueprints 2D vers visite 3D (Fable 5.2), prompt dans le post : <https://x.com/everestchris6/status/2120175941616128277>
- whizz_xD, arrivée aérienne, entrée dans l'appartement, balcon : <https://x.com/whizz_xD/status/2121343193396412573>
- Meng To, son appartement en Three.js (Opus 5.5) : <https://x.com/MengTo/status/2119746949121495303>
- techartist_, micro-appartement en maquette qui change selon l'heure : <https://x.com/techartist_/status/2102813614797472162>
- lukasersil, plan vers visite filmée (Claude Code + Blender), minimap : <https://x.com/lukasersil/status/2111009775425139067>
- noisyb0y1, liste des dépôts du pipeline (Blender MCP, Hunyuan3D-2, TRELLIS, TripoSG, three.js) : <https://x.com/noisyb0y1/status/2122081824159547833>

**Caméra FPV, drone, cinématique**
- SplatFPV : <https://roufox.dev/splatfpv/> · dépôt : <https://github.com/Rouf0x/splatfpv>
- ShramkoGSFPV (MIT) : <https://gsfpv.flyreelstudio.eu/en/> · dépôt : <https://github.com/AndriiShramko/ShramkoGSFPV>
- Cinematic Zoom, de l'orbite au lieu : <https://cinematic-zoom.vercel.app/> · dépôt : <https://github.com/Makio64/threejs-cinematic-world-zoom>
- Canopy Passage, marche FPV en un seul fichier HTML : <https://github.com/shubhu121/canopy-passage>
- Tutoriel Codrops, caméra au scroll avec Theatre.js et React Three Fiber : <https://tympanus.net/codrops/2023/02/14/animate-a-camera-fly-through-on-scroll-using-theatre-js-and-react-three-fiber/> · dépôt : <https://github.com/AndrewPrifer/CodropsCameraFlyThroughTutorial>

**Scans réels (gaussian splats)**
- Spark (World Labs, MIT), rendu de splats pour Three.js : <https://github.com/sparkjsdev/spark>
- Studio sur SuperSplat : <https://superspl.at/scene/c37cb759> · post : <https://x.com/willeastcott/status/2079943966816866417>
- Musée du Monde, portails entre mondes : <https://www.worldlabs.ai/labs/showcase/musee-du-monde>

**Bateaux et océan**
- ABYSSAL, océan et météo procéduraux : <https://github.com/Token-Gremlin/natural-disasters>
- Yacht simulator (vidéo) : <https://x.com/maxt3chno/status/2121296570872107145>
- Superyacht en code pur (vidéo) : <https://x.com/whoisnilo/status/2122684101563994186>
- Underwater hotel, coupe avec trois suites : <https://x.com/vib3coded/status/2101916836648632408>

**Design et UI**
- Explore Primland : <https://explore.ownprimland.com/>
- ERA Residence : <https://www.awwwards.com/sites/era-residence>
- Silver Pinewood Residences : <https://www.awwwards.com/sites/silver-pinewood-residences>
- Sélection Utsubo 2026 : <https://www.utsubo.com/blog/best-threejs-websites-2026>
- Dribbble : [cruise cabin booking](https://dribbble.com/search/cruise-cabin-booking), [3D hotel room website](https://dribbble.com/search/3d-hotel-room-website), [yacht 3D configurator](https://dribbble.com/search/yacht-3d-configurator)

**Attention licence**
- img2interior, une image vers un intérieur Three.js éditable : <https://github.com/img2threejs/img2interior> · démo : <https://img2threejs.io/living-room/>. Présenté comme open source, mais la licence est « source-available » avec des restrictions commerciales.

---

## 11. Transcript complet (anglais)

Transcription automatique (whisper.cpp, `large-v3-turbo`), regroupée par chapitres et horodatée. Corrections appliquées aux erreurs évidentes de reconnaissance : « cloud » → Claude, « ChatGepity » → ChatGPT, « Scalar » → Scaler, « good two halves » → good-to-haves, « Geeks4Geeks » → GeeksforGeeks. Restent incertains : le nom de l'intervenant (« Sayyid Zaur » à l'audio, « Zahur » dans la description), « Reinforce the AML Club » et « meta open ENV hackathon ». La version brute non corrigée est dans [sources/video/transcript-en.txt](sources/video/transcript-en.txt).


### 00:00 · Intro

**[00:00]** I've won 11 hackathons out of the 15 I've participated in. But in my first hackathon, I came 53rd out of the 100. I had no idea what I was doing wrong. We took hours to build, we thought our idea was great, we had a working demo, and we prepared the presentation. Eventually, when the results came, we came 53rd out of the 100 teams there. So, the bigger question here is, how did I go from 53rd out of 100 in my first hackathon to winning 11 in the next 14 hackathons I participated in? To put it quite frankly, I didn't suddenly become some insane programmer or Steve Jobs and started coming up with crazy ideas. I just started approaching hackathons in a different angle. Hi, I'm Sayyid Zaur, a student at Scaler School of Technology, and over the last 1.5 years, I participated in roughly 15 hackathons and won 11 of them.

**[00:49]** That sounds cool, right? But I'll tell you, I've worked on projects surrounding AIML, mobile development, blockchain, reinforcement learning, and a lot of tech stacks that are there in the industry right now. What I've learned through these hackathons shaped my way to think about products and startup today. By the end of this video, you'll have the exact four-step process I use in my hackathon now. And you'll understand why the best project in the room, or I would say, why the best technical project in the room usually don't win the hackathons. So, before we get into the story, here are the four things that I do in every hackathon. So, before we get into the step-by-step framework on how to win hackathons, let me give you a walkthrough of how my first hackathon went. My first ever hackathon was Buildverse.

**[01:34]** It was a national competition, and it was organized by hack club, Devnovate, and it has a lot of tech companies like GeeksforGeeks, and other tech startups coming in as sponsors. While entering into this, me and my team was a simple idea, and we thought that we need to have good coding skills, and we need to code a big project, which has a lot of features, and that can solve everything, like every problem in that particular space, and if we show that, we'll win. And this is exactly what me and my team tried to do. We built an idea around skincare. We worked very hard on actually building the tech side of the product. We made a custom ML model, which can take your photos and do stuff on that for the solutions. And we also went on working on the pitch and the presentation. What we thought that we are doing a very good job, and we can win.

**[02:19]** But the result came out, and unfortunately, we were placed 53 out of the 100 teams. And of course, I was not happy about that. And I also didn't know precisely what placed us too low in the leaderboard. So we thought that we were not simply that technical enough, and our model was not that good. So maybe the winning teams have better technology and more innovative ideas than us. One of the assumptions that I took in my mind, or you can say bias, that all of the winners were from the final year, or one of them was from the pre-final year. So we thought that winning a hackathon in the first or second year is not too much possible because a lot of expertise is needed, and that comes when you are in the final year. I was very wrong about that concept because just in my second year, I ended up winning 10 hackathons. So the turning point for me for these hackathons were, earlier I thought that the hackathons are a contest where someone who can code the most for the 36 hours or 24 hours will win.

**[03:09]** But these are a competition of product decisions taken with clear assumptions and decisions of the metric and of the users that can be explained and demoed fast. So now let's start with the step-by-step framework on how to win hackathons. But before going into that, step zero before starting any hackathon is


### 03:24 · Step 0 — Choose your hackathons

**[03:26]** choose your hackathons. You should choose the hackathon, research about it, see if it is relevant to you, the tech stack, the problem statements, the theme of a building and the judges. If everything aligns on how your career path is going, you should hop into that.


### 03:41 · Step 1 — Understand the problem statement

**[03:41]** Step one is understand the problem statement. I'll tell you what most of the people do wrong. Whenever they start in a hackathon, they get the problem statement or get the theme of the hackathon. Just go into ChatGPT or Claude and then add their theme and ask them, hey Chat, can you tell me what should I build? This is the worst way to start a hackathon. And if you'll be using this, you'll not go beyond that. So here's what you should do. You get a problem statement. You get a theme to build upon. You go in and understand what specific sector is the theme aligned. Use ChatGPT and Claude to actually research about the problems currently the industry is facing. Never ask ChatGPT for an idea or a solution. Ask and research about the problem that the industry is currently facing.

**[04:25]** Understand the metrics, understand how much big is the problem, how frequent it is, what money or cost is lost into that because of that and what are the available solutions. Spend a lot of time understanding and researching about the problem statement and now you will be ready with an actual idea not just optimized on keywords by ChatGPT or Claude to start in a hackathon. Step two is


### 04:47 · Step 2 — Make your product user-oriented

**[04:47]** make your product user-oriented. After researching about the problem, after understanding how much frequent that is, you should ask a very, very important question that who is the customer persona or the user I am building this product and the answer should not be generic or the answer should not be this is a problem that is felt by everyone so everyone will use it. That's the worst approach that you can start with. The answer to this will be very specific. So let's suppose if you are building for students, you should also define is it for STEM students, is it for management students, is it for commerce students, if you are working for professionals, you should define will an IT professional use it, will a finance professional use it so that your problem is clearly visual that, okay, these people spend this much time into this problem, that's why we are building it.

**[05:31]** And after that, user experience and user flow, the journey of a user is very, very important. Let me give you an example. So let's suppose you are building a solution for farmers and farmers are, as a persona, they are low-code or no-code people. They don't understand tech that much. So if you are building an application, a mobile application that a farmer can open on their phone and use their services, is that going to work? No. Because a farmer is not that much technical efficient that they can use a mobile application. Now, let's shape that same problem into something useful. If you are building the same application into a phone number that a farmer can dial and an AI is sitting on the other side and they can use all the features of the application by typing dial codes or speaking in natural language to the phone number, will that work?

**[06:13]** 100% yes. So you need to understand about the person who is using that and you need to solve what friction they are getting into using the solution and you need to eradicate that at the root level and that's the difference between a normal product and the product that actually wins.


### 06:29 · Step 3 — Build a unique solution

**[06:29]** Step 3. Build a unique solution. We have thought that hackathons are not a contest where you need to code the most and build the most amount of features. You don't need 15 features to win. You can actually win three features that can solve the solution and you will still win. You need to do this, you need to understand what is the USP, unique selling proposition of your product. You need to optimize for that. So let's suppose if the main problem is that farmers are spending a lot of time finding vendors, the solution is to make a no friction interface that farmers can actually find vendors. You don't need a lot of features that it will have AI into that, it will have blockchain into this.

**[07:10]** You don't need to optimize for the big technologies. you don't need to optimize for a lot of tech stack, models, latency. You need to solve the problem. If you are solving the problem in the correct way, you will win. Second, very most important thing is eradicate the friction. Make your solution useful from start to beginning. If there is a problem, so let's suppose if you are building a solution that is built for finance professionals and that is on the top of any existing software they use, build the import and export that they can actually fit in. So while building any feature into a product, ask some questions. Who will use this? Is this solving my main core problem or is this just a good to have feature?

**[07:51]** If you have done with the USP and if your problem is getting solved by your one feature and you have still time left for adding the features and improving your project, go ahead, add that good to haves. But the major focus of us is the problem getting solved in the least amount of friction. If that's the answer, you are good to go. Step four,


### 08:09 · Step 4 — Sell your product in the pitch

**[08:09]** sell your product in the pitch. It doesn't matter that whatever you have built in the 24 hours, either you have implemented the best solution, you have made the benchmarks, but if you are not able to demo that in a five-minute presentation in front of judge, that's terrible and you will not get anything. And here's one thing, a person, while you are building the product, someone from the team should actually look at the features and the products and think it, okay, how will I show it in the demo? And how will I show it in the presentation? So alongside the product, you should also work on your pitch deck. Here's the exact walkthrough of a winning presentation pitch in a hackathon. So the pitch deck should be like this. Page one should be your problem. So the problem should be very clear that this is the problem we are going to solve and this is the user that is facing that problem.

**[08:51]** And here, the important part is you should figure out questions that you can ask the audience. Figure out a relevant question that you think the audience will relate to and ask it. because when you will ask the question and the audience will raise hands or relate to it, it is the icebreaker moment that will work for you and everyone will pay attention to you. So that's the very important thing they should do. On the page two, you should show evidence to that problem. And here's what I do on top of anything else. So I go and figure out actual surveys reports, actual articles, news articles, news cutouts and Forbes magazines and a lot of that and show the evidence. Okay, this is the problem because these people have felt it, these people have reported it and these people have measured it.

**[09:35]** So that whenever a judge or a person who is seeing that, it can visualize, okay, this is a real problem in the real world and someone actually need to solve for that. Now, the page three should be cost of that problem. So in that page, you need to show, okay, this much big is the problem and this is the amount of money or the time or any other thing that is lost because of this. Now, coming to the step four, the solution and here, you should keep it your web page, home screen or anything else and a clear description of what you have built. What people do here is they go into ChatGPT or Claude and they ask, okay, I have built this, can you give me a description? And they add a very keyword optimized, very technical jargon and complicated description that says, we have used big data, blockchain, latency, AIML and a lot of that.

**[10:19]** No one can understand that in one reading. Your description should be very clear that someone which has zero technical knowledge can also understand what they have built. Now, on the next thing, a pitch deck alone can't win you hackathons. The most important thing is your working prototype. So, let's start with that. You need to start with the demo in the exact way your ideal user will use your application. So, go into your home screen, tell the judges why you built it that way. So, if you have built it because you see farmers are not being able to use the application and if you have built a phone number, tell it. If you have made a web page or an extension because of this reason, tell it. After that, walk into the exact journey how a user will go and prioritize the feature that you want to show because every presentation in all hackathons are time constrained.

**[11:01]** It should not happen that your main feature was hidden and you were explaining the good-to-haves. Show your important feature and tell why we built that. And after the demo is done, the next page is so much important. So, the next page should be before and after of your solution. And here you should say before the same problem took 13 hours. Now it's taking 3 hours. Before it took 20,000 rupees. Now it's taking 3,000 rupees. So, a judge or anyone seeing the problem should easily visualize, okay, this is an actual solution that they can use and actually reducing the time, money and other constraints that were there. Now you can take in some time and this is optional. So, now you can take in some time into explaining the architecture, technology and how you built it and what was the team split. And the last page should be your team and you can show your team and your experience you are the best people to build the solution.

**[11:47]** And that's it. This is the winning criteria for all the hackathons. After that, open the floor for Q&A.


### 11:51 · Q&A round

**[11:52]** Here, the judges will be asking you questions about the product. No specific framework for that but here's 2-3 things that you can keep in mind. First of all, listen every question completely and calmly. Don't argue with the judges. Secondly, your USP, your features and your competitors, you should know that exactly before stepping onto the stage. So, prepare that. Third, if you don't have any feature implemented, don't lie and don't overshoot about that. Just tell that we had a time constraint on a 24 hackathon. Here's what we have built and here's what we will build next. So, tell anything that you have not built, tell we didn't have built right now but we will be taking this product forward after the hackathon and we will be implementing that. Please, speak truth. Don't overshoot.

**[12:34]** Judges hate lies. And if any judge can just think that okay, this is something that you are faking, you are done. These are some points that you can keep in mind. So, Zahur,


### 12:44 · Final advice

**[12:44]** what are you doing right now? So, currently, I'm working as a founding AI engineer at Healthway AI. It's a US-based company and we are working into the US healthcare. There, I am working with founders who were previously Senior Director of Engineering and VP of Engineering at UiPath and I'm also Vice President of Reinforce the AML Club at Scaler School of Technology. Apart from participating and winning into hackathons, I also organize a lot of hackathons and to be honest, I've organized the world's biggest meta open ENV hackathon and I was the event lead there. So, you should understand a hackathon to a simulation of building a product and if you are entering your first hackathon and if you are watching this because you have your first hackathon coming up, don't worry too much.

**[13:26]** I would not judge whether you are good or not good enough. You don't need to know everything. You don't need to be the best programmer in the room. You should start with a clear framework, open mind and a mindset that you are solving a problem. So, you should enter the hackathon with this intuition in mind that you are an engineer not to code but you are an engineer to solve a problem.
