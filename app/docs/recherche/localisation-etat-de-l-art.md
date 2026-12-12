# Se localiser à bord : état de l'art et architecture v2

Veille du 10 décembre 2026, pour décider de la v2 du repérage. Elle s'appuie sur [capteurs-reperage.md](capteurs-reperage.md) et [techno-ar-ia-integration.md](techno-ar-ia-integration.md), et sur le code de la v1 (`front-3d/src/moteur/filtre.ts`, `reperage.ts`, `etage.ts` ; `mobile/modules/capteurs-bord/ios/GuidageAR.swift`, `Calage.swift`, `PoseQr.swift`, `VisionAR.swift`). Elle ne répète pas ce qui y est déjà : PDR, CoreMotion, iBeacon, IMDF, WebXR, Moving Platform Mode du HoloLens, SafePASS.

**Versions de référence.** iOS 27 est sorti le 14 septembre 2026 ([9to5Mac](https://9to5mac.com/2026/09/09/apple-confirms-ios-27-release-date-september-14/)). iOS 26 avait été présenté à la WWDC 2025 ([Apple](https://www.apple.com/newsroom/2025/06/apple-elevates-the-iphone-experience-with-ios-26/)). Côté app : Expo SDK 58.1.2, React Native 0.88.2, React 19.3 (`mobile/package.json`).

**Conventions.**

- **[Mesuré]** : chiffre mesuré dans la source citée.
- **[Annoncé]** : affirmation d'un éditeur ou d'une documentation, sans mesure publiée.
- **[Forum]** : retour de développeur, non vérifié.
- **[Estimé]** : notre calcul ou notre jugement, à vérifier à la fac.
- **[Non trouvé]** : cherché, pas trouvé.

---

## En bref

1. **Une seule vérité, en Swift.** Le filtre ne suit plus « où est la personne ». Il suit **la transformation entre le repère ARKit et le plan** : (tx, ty, cap), plus le pont, en environ 1 000 particules. Le déplacement vient de la trajectoire ARKit, qui est exacte sur quelques dizaines de mètres.
2. **Les murs sont une contrainte dure.** Une particule dont la trajectoire ARKit transformée traverse un mur meurt (poids 0, pas ÷ 33).
3. **On affiche le mode du nuage, jamais la moyenne.** On prend le groupe dominant, seulement s'il pèse au moins deux fois le suivant, puis on projette dans l'espace praticable. Sinon : « position approximative » et pas de flèches.
4. **Recalages, du plus sûr au moins sûr** : le QR (déjà codé, moyenné sur plusieurs images), le numéro de porte lu par Vision (mode `.fast`), les murs vus par ARKit (cap et position latérale), et le changement d'étage, accepté seulement dans un escalier ou un ascenseur.
5. **Plan A, AR complète :** flèches au sol, position recalée en continu.
6. **Plan B, ARKit perdu ou refusé :** pas à pas sur le plan 2D, avec la marche dans le même filtre et les murs toujours en contrainte dure. Les consignes comptent les portes (« 3e porte à gauche »).
7. **Plan C, position inconnue :** la personne choisit d'où elle part (« Depuis votre cabine 7213 ? », liste des lieux du pont). On guide sur le plan, sans point bleu.
8. **Priorité zéro : un plan juste**, avec les portes, les numéros et la position exacte des affiches. Sans lui, aucun filtre ne marche.

---

## 0. Pourquoi la v1 a échoué : ce que le code montre en plus du diagnostic

Diagnostic déjà établi : la traversée d'un mur ne fait que diviser le poids par 33, la position affichée est la moyenne du nuage, et le plan était faux. Le code montre trois autres causes.

| Cause | Où | Effet |
|---|---|---|
| Une traversée n'est testée qu'au **milieu du pas**, avec une tolérance de **2,5 m** autour d'un passage connu | `geometrie.ts`, `passagePossible(…, tolerance = 2.5)` ; `filtre.ts`, `deplacerParticule` | Une hypothèse passe à travers une cloison si une porte est à moins de 2,5 m. C'est le cas typique d'une coursive de cabines. |
| **Deux estimateurs couplés** : le filtre du module web (marche) corrige le calage de l'écran AR, et inversement par les messages `deplacement` | `GuidageAR.swift`, `fusionnerEstimation` | L'estimation la moins bonne tire la meilleure. Hors de la fenêtre qui suit un QR, l'AR se laisse déplacer par un filtre qui traverse les murs. |
| Le déplacement ARKit est **converti dans le repère CoreMotion**, par un écart de cap lissé (gain 0,05), puis re-tourné par le cap φ de chaque particule | `VisionAR.swift` (`ecart`) ; `filtre.ts` (`deplacement`) | Deux conversions de repère inutiles, chacune avec son erreur de cap. Le gyroscope du téléphone tourne aussi avec le navire, pas la cloison. |

[Estimé] La v2 supprime les trois : un seul filtre natif, un test de traversée sur tout le segment sans tolérance, et un travail direct dans le repère ARKit.

---

## 1. Odométrie : ARKit comme source principale de déplacement

### 1.1 Ce qu'on sait

| Fait | Source |
|---|---|
| Apple : « World tracking works best in a stable, nonmoving environment ». Pour un véhicule, Apple propose le suivi d'images seul (« an advertisement inside a moving subway car »). C'est la seule phrase officielle sur les véhicules. | [Doc ARImageTrackingConfiguration](https://developer.apple.com/documentation/arkit/arimagetrackingconfiguration) |
| Aucun mode « plateforme mobile » ni réglage de l'IMU sur iOS. Le Travel Mode du Vision Pro n'a pas d'API développeur et ne cite pas les bateaux. | [Non trouvé] ; [support Apple](https://support.apple.com/en-us/118510) |
| **Ascenseur fermé** : « none of the systems were capable of reconciling the inertial motion » (ARKit, ARCore, Tango). Ascenseur vitré : tous s'en sortent. | [Mesuré] ADVIO, ECCV 2018, [ar5iv](https://ar5iv.labs.arxiv.org/html/1807.09828) |
| Même étude, séquences intérieures : 95e centile de l'erreur ARKit d'environ 10 m (iPhone 6s, iOS 11). | [Mesuré] même source |
| Dans un véhicule, les éléments visuels intérieurs ne contraignent que le mouvement par rapport au véhicule, ce qui « often results in tracking failures of visual-inertial systems » (casque Aria, pas ARKit). | [Mesuré] [arXiv 2509.26639](https://arxiv.org/pdf/2509.26639) |
| Sans LiDAR, l'échelle ARKit est trop courte de 2 à 3 %, à ±2 % d'une session à l'autre (24 sessions). Avec LiDAR : ±0,8 %. | [Forum] [thread 854079](https://developer.apple.com/forums/thread/854079) |
| Dérive du suivi sur les iPhone **avec LiDAR** depuis iOS 26.4, « known issue » selon un ingénieur Apple. Corrigée en 26.6.1 d'après un rapport cité sur le forum. | [Forum] [thread 827240](https://developer.apple.com/forums/thread/827240), [thread 833040](https://developer.apple.com/forums/thread/833040) |
| Une ancre revisitée après un aller-retour se décale de 25,1 cm en moyenne (iPhone 11, ARKit 4). | [Mesuré] [arXiv 2109.14757](https://arxiv.org/pdf/2109.14757) |
| `sessionShouldAttemptRelocalization` : sans implémentation, ARKit essaie « a few seconds » puis redémarre. Avec `true`, la session peut rester en `relocalizing` indéfiniment. | [Doc](https://developer.apple.com/documentation/arkit/arsessionobserver/sessionshouldattemptrelocalization(_:)) |
| `ARCamera.TrackingState.Reason` : `initializing`, `relocalizing`, `excessiveMotion`, `insufficientFeatures`. En état `limited`, plus de détection de plans ni de raycast. | [Doc](https://developer.apple.com/documentation/arkit/arcamera/trackingstate-swift.enum/reason) |
| Mesure d'ARKit sur un navire en mer. | [Non trouvé] |

### 1.2 Ce que ça veut dire pour un ferry [Estimé]

- **À quai et par mer calme**, ARKit devrait se comporter comme dans un bâtiment. La v1 en tient déjà compte.
- **Roulis, tangage, pilonnement** : l'IMU ressent un mouvement que la caméra ne voit pas dans une coursive fermée. On peut s'attendre à des sauts, à une dérive de la verticale et à des passages en `limited`.
- **L'ascenseur fermé est le cas d'échec mesuré** (ADVIO). Il existe à la fac : c'est notre meilleur banc d'essai pour le « navire qui bouge ».
- **Erreur d'échelle sans LiDAR** : 2 à 3 % donnent 0,6 à 0,9 m sur 30 m. C'est assez pour viser la mauvaise porte de cabine.

### 1.3 Parades (à coder)

1. **Surveiller `trackingState` à chaque image.**
   - `limited` plus de 1 s : on cesse de consommer ARKit et on passe aux pas.
   - `relocalizing` plus de 3 s : `run(config, options: [.resetTracking])`.
   - Après un redémarrage, on **réancre** : la transformation est recalculée pour que la pose ARKit courante tombe sur la dernière position sûre du plan, avec une incertitude élargie (§3).
2. **Test de cohérence ARKit ↔ podomètre.** [Estimé]
   - ARKit dit 0 m pendant que le podomètre compte 8 pas : ARKit est figé ou relocalisé.
   - ARKit avance de plus de 1,5 m sans aucun pas : le mouvement vient du navire, pas de la personne.
   - Dans les deux cas, le segment ARKit est rejeté.
3. **Garder l'échelle dans le filtre** : un facteur s compris entre 0,95 et 1,03 par particule, vu le biais de 2 à 3 % sans LiDAR. Un QR suivant de 20 m le premier le fixe.
4. **Dans un ascenseur** (polygone `ascenseur` du plan), on gèle ARKit (§4).
5. **En dernier recours**, le mode « panneau seul » (`ARImageTrackingConfiguration`) reste stable en véhicule selon Apple. Mais il n'y a alors de flèches que quand le panneau est dans le champ.

**Recommandation.** ARKit en source principale ; la marche en repli de premier rang, pas en cas rare. Le mode « mer formée » n'est pas démontrable à la fac : on le dit au jury, et on montre l'ascenseur fermé comme preuve que le repli fonctionne.

---

## 2. Ancrage absolu

### Synthèse

| Technique | Précision attendue | Coût de mise en place | Effort d'intégration | Risque |
|---|---|---|---|---|
| **a. QR « Vous êtes ici », pose par homographie** (déjà codé) | Quelques cm et 1 à 3° à 1–2 m, moins bonne au-delà de 3 m [Estimé, à partir des marqueurs §2a] | Aucun : les QR existent à bord | Fait ; 2 h pour moyenner sur plusieurs images et valider | Faible |
| **a'. Panneau entier comme `ARReferenceImage`** | Non publiée [Non trouvé] ; meilleure à distance qu'un QR de 12,5 cm [Estimé] | Une photo de chaque panneau à sa taille réelle | 2 à 3 h | Panneaux semblables confondus |
| **a''. AprilTag à côté du QR** | Environ 0,1° d'erreur angulaire sur marqueur de 5 cm à 0,5–1,5 m [Mesuré, synthèse] | Imprimer et coller une étiquette par panneau | 0,5 jour (bibliothèque C) | Faible, mais nouveau support à bord |
| **b. `ARWorldMap` par zone** | Non publiée ; relocalisation ratée en zone répétitive [Forum] | Un relevé par zone et par navire, à refaire après travaux | 1 jour | Élevé (coursives) |
| **c. Reconnaissance visuelle de lieu (VPR) + PnP** | Zone juste dans 50 à 70 % des cas en intérieur répétitif [Estimé à partir de §2c] ; pose précise : hors de portée | Photos de référence par zone | 0,5 jour (zone) ; plus d'une semaine (pose) | Élevé |
| **d. Lecture des numéros de porte** | 0,2 à 0,4 m après convergence, sur robot [Mesuré] ; 1 à 2 m pour nous [Estimé] | Numéros et portes dans le plan | 0,5 jour | Moyen (lumière, angle, régression iOS 27) |
| **e. Murs vus par ARKit** | Cap à 1–2° sur plan à angles droits [Estimé] ; latéral à 0,2–0,5 m avec un mur vu de près [Estimé] | Aucun | Cap : fait ; latéral : 3 h | Moyen (murs blancs sans LiDAR) |
| **f. Balises BLE / UWB** | UWB « sous le mètre » [Annoncé] | Milliers de balises par navire | Hors démo | — |

### 2a. Le panneau « Vous êtes ici » : image de référence, QR ou AprilTag

**Ce qu'Apple documente sur les images de référence.**

- `maximumNumberOfTrackedImages` vaut 0 par défaut en world tracking : la pose n'est alors mise à jour qu'« once every couple of seconds ». Au plus 4 images suivies en continu. Environ 100 images détectables à la fois ([doc](https://developer.apple.com/documentation/arkit/arworldtrackingconfiguration/maximumnumberoftrackedimages), [doc detectionImages](https://developer.apple.com/documentation/arkit/arworldtrackingconfiguration/detectionimages)).
- Une taille physique fausse place l'ancre à la mauvaise distance ([doc](https://developer.apple.com/documentation/arkit/detecting-images-in-an-ar-experience)).
- `automaticImageScaleEstimationEnabled` corrige l'échelle par `estimatedScaleFactor` ([doc](https://developer.apple.com/documentation/arkit/arimageanchor/estimatedscalefactor)).
- Une image peut être créée à l'exécution, avec `ARReferenceImage(cgImage, orientation:, physicalWidth:)`, puis vérifiée par `validate` ([doc](https://developer.apple.com/documentation/arkit/arreferenceimage/validate(completionhandler:))).
- Xcode signale les images trop semblables entre elles (« Ambiguous Content ») ([Forum](https://developer.apple.com/forums/thread/97541)).
- Aucune nouveauté iOS 26 ou 27 sur les images ([nouveautés ARKit](https://developer.apple.com/documentation/updates/arkit)).

**Précision de pose d'`ARImageAnchor` : [Non trouvé].**

**QR, ArUco et AprilTag.**

- Dans une comparaison de marqueurs plans, **le QR a l'erreur la plus forte** (0,357 px contre 0,020 px pour ArUco3), et seuls ArUco et ArUco3 sont détectés au-delà de 4 m. [Mesuré, d'après le résumé] ([Jurado-Rodríguez et al., Virtual Reality 2023](https://www.researchgate.net/publication/368687738_Planar_fiducial_markers_a_comparative_study))
- Banc synthétique 2026, marqueurs de 50 mm à 0,5–1,5 m. [Mesuré] ([arXiv 2601.07723](https://arxiv.org/html/2601.07723v1))
  - AprilTag : environ 0,1° d'erreur angulaire, la meilleure du lot.
  - ArUco : profondeur surestimée de 24,2 mm.
- Pour AprilTag, le lacet est la principale source d'erreur. [Mesuré] ([Abbas et al., Sensors 2019](https://pubmed.ncbi.nlm.nih.gov/31842400/))
- Bibliothèque AprilTag 3 en C, licence BSD-2, avec `estimate_tag_pose` ([GitHub](https://github.com/AprilRobotics/apriltag)). Un projet l'utilise dans le repère ARKit, avec une enveloppe Swift, à environ 15 i/s ([GalaxiaXR](https://github.com/DavidMasin/GalaxiaXR)).
- Les coins d'un QR renvoyés par Vision sont déduits de ses motifs d'angle, sans précision documentée ([forum Apple, sans réponse](https://developer.apple.com/forums/thread/773735)).

**Ce que ça donne pour nous.** [Estimé]

1. **Garder le QR** (`PoseQr.swift`). Il existe à bord, porte l'identifiant et donne déjà une pose. Deux améliorations, environ 2 h :
   - **Moyenner 5 à 10 images**, en suivi `normal` et à moins de 2,5 m. Rejeter les poses dont la normale s'écarte de plus de 10° de la médiane.
   - **Recouper la distance** avec un raycast ARKit sur le plan vertical du mur, au centre du QR. On contrôle ainsi l'échelle, qui dépend de la taille imprimée de 12,5 cm.
2. **Tester l'image de référence** du panneau A4 entier, en parallèle (2 à 3 h).
   - Le panneau est 2 à 3 fois plus grand que le QR, donc plus précis à distance.
   - Un plan de pont différent sur chaque affiche les rend distinctes. C'est à vérifier avec l'avertissement de similarité de Xcode.
   - L'identifiant vient du QR lu dans la même image.
   - C'est aussi le seul mode qui reste stable dans un véhicule (§1.1).
3. **AprilTag seulement si la mesure à la fac montre une pose QR insuffisante**, par exemple un cap à plus de 3°. À bord, c'est une étiquette de plus à coller ; à la fac, c'est gratuit.

### 2b. `ARWorldMap` et les ancres persistantes

- **Ce qu'Apple documente.** [Doc]
  - Une carte se sauvegarde par `NSKeyedArchiver` et se recharge par `initialWorldMap`.
  - La session démarre alors en `relocalizing` et passe en `normal` « after a short time », ou reste bloquée si le lieu diffère.
  - `worldMappingStatus` indique la qualité de la carte.
  - Aucune taille, surface ou durée de vie publiée.
  - Sources : [ARWorldMap](https://developer.apple.com/documentation/arkit/arworldmap), [Saving and loading](https://developer.apple.com/documentation/arkit/saving-and-loading-world-data).
- **Retours de développeurs.** [Forum]
  - Les points du début du scan disparaissent entre 100 et 200 m² ([thread 723947](https://developer.apple.com/forums/thread/723947)).
  - Dans quatre appartements identiques, la relocalisation dépend de toute l'image : un meuble déplacé la fait échouer ([thread 782664](https://developer.apple.com/forums/thread/782664)).
- **Nouveautés récentes : rien pour iOS.**
  - `SharedCoordinateSpaceProvider` et le partage de `WorldAnchor` ne sont que sur visionOS 26 ([doc](https://developer.apple.com/documentation/arkit/sharedcoordinatespaceprovider)). `WorldTrackingProvider` est sur visionOS et macOS 26, pas sur iOS.
  - Sur iOS, RealityKit 26 ajoute `AnchorStateEvents` ([doc](https://developer.apple.com/documentation/realitykit/anchorstateevents)), et iOS 27 le suivi d'objets 3D `trackingObjects` ([doc](https://developer.apple.com/documentation/arkit/arworldtrackingconfiguration/trackingobjects)).
  - Aucune ancre persistante nouvelle : **`ARWorldMap` reste le seul mécanisme sur iPhone.**
- **Verdict.** [Estimé]
  - Pas pour la démo.
  - En production, ce serait au mieux une carte par palier d'escalier (les zones les plus distinctes), choisie par le QR. Pas de carte de coursive : c'est exactement le cas répétitif qui échoue.
  - Les cartes vieillissent avec l'aménagement, l'éclairage et les affiches.

### 2c. Reconnaissance visuelle de lieu hors ligne

**État des modèles** (Recall@1 : part des requêtes dont la première image retrouvée est la bonne) :

| Méthode | Baidu Mall (intérieur) | Pitts30k | Taille | Core ML prêt ? |
|---|---|---|---|---|
| MegaLoc (DINOv2 + SALAD) | 87,7 | 94,1 | 228 M paramètres, descripteur de 8 448 | Non |
| SALAD | 72,7 | 92,3 | DINOv2-B | Non |
| MixVPR | 71,9 | 91,6 | ResNet-50 | Non |
| EigenPlaces | 69,1 | 92,5 | ResNet-18 à 101, descripteur de 128 à 2 048 | Non |
| CosPlace | 52,0 | 90,9 | ResNet-18 possible (11 M) | Non |
| AnyLoc | 75,6 | 86,3 | DINOv2 ViT-G | Non |

Chiffres [Mesuré] tirés du tableau du [papier MegaLoc](https://arxiv.org/html/2502.17237v3). Les auteurs eux-mêmes conseillent CosPlace ResNet-18 pour l'embarqué ([GitHub](https://github.com/gmberton/MegaLoc)). Conversion Core ML publiée : [Non trouvé] pour tous.

**Les autres pistes.**

- **Intérieur répétitif.** [Mesuré] ([TextInPlace, arXiv 2503.06501](https://arxiv.org/html/2503.06501v2))
  - Les meilleurs modèles plafonnent à 58–68 de Recall@1 (BoQ 67,5, SALAD 61,6).
  - Le reclassement par points locaux échoue, parce que les éléments se ressemblent trop.
  - **Ajouter le texte lu fait passer BoQ de 67,5 à 85,4.**
- **MobileCLIP2 (Apple).** [Annoncé] ([GitHub](https://github.com/apple/ml-mobileclip))
  - Encodeur d'images S0 de 11,4 M paramètres, 1,5 ms sur iPhone 12 Pro Max, avec une app iOS de démonstration.
  - Comme descripteur de lieu, CLIP fait 56,0 de Recall@1 sur Baidu Mall, loin des modèles spécialisés ([AnyLoc](https://arxiv.org/html/2308.00688v2)).
- **Vision `GenerateImageFeaturePrintRequest`.**
  - Vecteur de 768 flottants normalisé en révision 2. [Mesuré par la veille sur un Mac, macOS 27]
  - `distance(to:)` : plus courte = plus semblable ([doc](https://developer.apple.com/documentation/vision/featureprintobservation/distance(to:))).
  - Aucun banc d'essai de reconnaissance de lieu publié. [Non trouvé]
- **Correspondance locale et pose.**
  - XFeat tourne à 27 i/s sur un processeur de portable i5, contre 3 pour SuperPoint. [Mesuré] ([arXiv 2404.19174](https://arxiv.org/html/2404.19174v1))
  - LightGlue s'exporte en ONNX, sans Core ML ([LightGlue-ONNX](https://github.com/fabio-sim/LightGlue-ONNX)). La licence de SuperPoint est restrictive ([cvg/LightGlue](https://github.com/cvg/LightGlue)).
  - Démo iOS ou latence sur iPhone de ces modèles : [Non trouvé].
  - hloc (recherche d'images, puis appariement, puis PnP) est un outil de bureau ([GitHub](https://github.com/cvg/Hierarchical-Localization)).
- **Référence haute.** [Mesuré] ([LaMAR, arXiv 2210.10770](https://ar5iv.labs.arxiv.org/html/2210.10770))
  - Avec carte 3D, une image seule de téléphone est localisée à 1 m et 5° dans 65,9 à 74,7 % des cas en intérieur.
  - Les séquences d'images ajoutent environ 20 points.
- **Solutions commerciales.**
  - MultiSet annonce une localisation sur l'appareil iOS à moins de 5 cm. C'est réservé à l'offre Enterprise, passe par Unity, avec des cartes de plusieurs centaines de Mo ([MultiSet](https://multiset.ai/post/multiset-v1-10-on-device-vps-for-ios-multi-object-model-tracking-and-expanded-scan-support)). [Annoncé]

**Réaliste en un jour, sur l'appareil, hors ligne.** [Estimé]

- **Seulement une reconnaissance de zone**, pour suggérer un point de départ (§6) :
  - Feature Print de Vision sur 20 à 40 photos de référence par étage, à la fac ;
  - plus proche voisin, limité à l'étage connu ;
  - environ 2 h.
- C'est un indice pour initialiser le filtre, jamais une position.
- La pose 6DoF par VPR + LightGlue + PnP n'est pas faisable en 1 à 2 jours : conversions Core ML, carte 3D à construire, licences.

### 2d. Lire les numéros de cabine et les panneaux

**Ce qui est publié.**

- **Robot, couloirs.** Injecter des hypothèses de position là où un numéro de salle est lisible donne une erreur de **0,18 à 0,37 m** après convergence, alors que les méthodes sans texte échouent souvent. La lecture prend 167 ms sur un mini-PC. [Mesuré] ([Zimmerman et al., arXiv 2203.12647](https://arxiv.org/pdf/2203.12647))
- **Intérieur répétitif.** Le texte ajoute environ 18 points de Recall@1 à la reconnaissance de lieu (§2c). [Mesuré] ([TextInPlace](https://arxiv.org/html/2503.06501v2))

**L'API Vision.** `RecognizeTextRequest` (iOS 18 et plus) ([doc](https://developer.apple.com/documentation/vision/recognizetextrequest)) :

- Réglages : `recognitionLevel` (`.fast` ou `.accurate`), `customWords`, `usesLanguageCorrection`, `minimumTextHeightFraction` (1/32 par défaut), `regionOfInterest`.
- Apple conseille au plus environ 10 requêtes Vision par seconde, en série, pendant une session ARKit ([doc](https://developer.apple.com/documentation/arkit/tracking-and-altering-images)).

**Risque iOS 27.** Un développeur mesure une régression du mode `.accurate` sur iPad réel : 99,7 % de lectures justes sous iOS 26 contre 65 % sous iOS 27, sur 26 500 images. Le mode `.fast` est inchangé, sans réponse d'Apple. [Forum] ([thread 851862](https://developer.apple.com/forums/thread/851862))

**Ce qu'on code.** [Estimé]

1. Utiliser **`.fast`**, avec `customWords` = la liste des numéros du pont et `usesLanguageCorrection = true` (sans elle, `customWords` est ignoré).
2. Lancer la lecture 2 à 3 fois par seconde, sur une région centrale.
3. Filtrer avec une expression régulière (`^\d{4}$` sur le navire, les numéros de salle à la fac).
4. Exiger **deux lectures identiques à moins de 1 s**.
5. Placer le texte : raycast ARKit au centre du cadre du texte, sur un plan vertical ou les points caractéristiques. On obtient le point 3D du numéro dans le repère ARKit.
6. Observation du filtre : « ce point ARKit doit tomber sur la porte n° X du plan, à 0,5 m près ». C'est une contrainte forte sur (tx, ty), et sur le cap si la normale du mur est connue.
7. Sans raycast, se contenter de « la caméra est à moins de 4 m de la porte X, du côté de la coursive ».

C'est le recalage qui **lève l'ambiguïté des coursives répétitives**, gratuitement : chaque porte de cabine porte un numéro unique. Il faut ajouter au plan les portes et leurs numéros. À la fac, les numéros de salle jouent ce rôle.

### 2e. Les murs vus par ARKit

**Ce qui est disponible.**

- **Sans LiDAR.** [Doc]
  - `planeDetection = .vertical` marche à partir des points caractéristiques, donc mal sur un mur blanc.
  - `ARPlaneAnchor.Classification` distingue `wall`, `door`, `window` ([doc](https://developer.apple.com/documentation/arkit/arplaneanchor/classification-swift.enum)).
  - La seule profondeur estimée est celle des personnes (`estimatedDepthData`).
- **Avec LiDAR.** [Doc]
  - `sceneReconstruction` (`.mesh`, `.meshWithClassification`) et `sceneDepth` ([doc](https://developer.apple.com/documentation/arkit/arworldtrackingconfiguration/supportsscenereconstruction(_:))).
  - Apple met en avant la détection instantanée des plans, « without scanning » ([Apple](https://developer.apple.com/augmented-reality/arkit/)).

**Ce que mesurent les papiers.**

- **PALMS (2024).** On compare les murs vus (LiDAR) au plan, puis un filtre à particules suit la position. L'initialisation par les murs fait passer l'erreur de 31,5 m (départ uniforme) à 4,7 m, avec 78 % des points à moins de 1 m. Il faut 59 s et 110 m de marche. [Mesuré] ([arXiv 2410.15694](https://arxiv.org/html/2410.15694v1))
- **PALMS+ (novembre 2025).** Même principe sans LiDAR : la profondeur vient d'un modèle monoculaire (Depth Pro). Sur 33 trajets, erreur quadratique médiane de 2,2 m, contre 4,1 m pour PALMS et 17,6 m pour F3Loc. [Mesuré] ([arXiv 2511.09724](https://arxiv.org/html/2511.09724v1), [code](https://github.com/Head-inthe-Cloud/PALMS-Plane-based-Accessible-Indoor-Localization-Using-Mobile-Smartphones))

**Comment l'utiliser.** [Estimé]

1. **Cap** : déjà codé (`lirePlans`, hypothèse de murs à angles droits). On le garde.
2. **Position latérale** : un plan vertical ARKit de plus de 0,8 m, transformé par une particule, doit coïncider avec un mur du plan.
   - Les critères : angle à moins de 8°, distance à moins de 0,3 m.
   - Vraisemblance = exp(−d²/2σ²) avec σ = 0,15 m, sur le segment de mur le plus proche.
   - C'est un « ICP à un point », suffisant dans une coursive : le mur de gauche fixe la position latérale.
3. **Avec LiDAR**, on peut faire mieux en 0,5 jour de plus :
   - couper le maillage `sceneReconstruction` à 1 m du sol ;
   - obtenir un « scan 2D » de points de murs ;
   - le corréler à la grille de distance aux murs du plan, sur chaque particule.
   - Le LiDAR change surtout trois choses : les murs blancs sont vus, ils le sont tout de suite, et l'échelle passe à ±0,8 %.

### 2f. Balises BLE et UWB, hors démo

- **Ocean Medallion (Carnival, Princess)** : près de 7 000 capteurs et 650 serveurs embarqués par navire ([Carnival](https://www.carnivalcorp.com/news-releases/news-release-details/carnival-corporations-princess-cruises-add-guest-experience)). [Annoncé]
- **MSC for Me** : 11 000 balises et 2 600 contrôleurs sur 5 navires en 2018 ([Maritime Executive](https://maritime-executive.com/corporate/five-ships-11-000-beacons-and-unique-expert-knowledge)). [Annoncé] Précision publiée : [Non trouvé].
- **UWB DL-TDOA sur iPhone.** [Annoncé] ([doc Apple](https://developer.apple.com/documentation/nearbyinteraction/dl-tdoa-ranging))
  - Apple annonce une position « sub-meter » avec des ancres IEEE 802.15.4z installées. L'app calcule elle-même sa position à partir des temps d'arrivée.
  - Plus d'entitlement depuis iOS 27 (détail dans [capteurs-reperage.md §8](capteurs-reperage.md#8-uwb--nearbyinteraction)).
- **Ce qu'on dit au jury.** [Estimé] « Hors démo, une balise BLE par escalier et par coursive donnerait une observation de plus au même filtre : “à moins de 3 m de la balise X”. Elle sert à démarrer sans QR et à recaler en poche. L'UWB donnerait le sous-mètre, mais au prix d'une installation par l'armateur. »

---

## 3. Fusion

### 3.1 Les quatre options

| Option | Ce qu'on estime | Murs | Plusieurs hypothèses (coursive A ou B) | Retours publiés | Effort en Swift | Verdict |
|---|---|---|---|---|---|---|
| **(i) Filtre à particules sur la position** (v1) | (x, y, cap, étage) à chaque pas | Contrainte dure possible | Oui | Erreur d'environ 3 m au 90e centile avec la marche seule [Mesuré] ([Sensors 2022](https://pmc.ncbi.nlm.nih.gov/articles/PMC9105771/)) | 1 jour | Bon en repli, avec la marche |
| **(ii) Filtre sur la transformation ARKit → plan** | (tx, ty, cap, [échelle], pont) : presque constants | Contrainte dure sur toute la trajectoire ARKit | Oui | Une particule = (x, y, θ), translation ARKit tournée par particule, mur traversé = probabilité nulle. Environ 1 m d'erreur après convergence. 1,6 m de marche pour converger avec un départ à 1 m près et des repères, 9,5 m sans repères [Mesuré] ([Crabb, Cheraghi, Coughlan, Sensors 2023](https://www.mdpi.com/1424-8220/23/5/2701)) | **1 jour** | **Recommandé** |
| **(iii) Graphe de poses sur fenêtre glissante** | Toutes les poses récentes | Difficile (contrainte non lisse) | Non (une seule solution) | Ceres a un guide iOS ([Ceres](http://ceres-solver.org/installation.html)). GTSAM compile pour iOS depuis mai 2026, sans paquet ([PR 2547](https://github.com/borglab/gtsam/pull/2547)). SwiftFusion est archivé ([GitHub](https://github.com/borglab/SwiftFusion)) | 2 jours et plus | Pas maintenant |
| **(iv) EKF / UKF** | Moyenne et covariance | Non | Non | Fusionne ARKit et GNSS ou Bluetooth, sans plan ([Sensors 2023](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC9965418/)) | 0,5 jour | Seulement pour lisser l'affichage (c'est `Calage.swift`) |
| *Variante de (i) : CRF + Viterbi sur grille* | Cellule praticable la plus probable | Par construction | Oui | Moins de 10 ms sur Android. Erreur quadratique moyenne 1,69 m, sortie toujours dans une cellule praticable [Mesuré] ([MapCraft, IPSN 2014](https://www.cs.ox.ac.uk/files/6677/MapCraftPublishedIPSN14.pdf)) | 1,5 jour | Intéressant, plus long à écrire |

### 3.2 L'architecture recommandée : filtre sur la transformation, en Swift

**Pourquoi la transformation et pas la position.**

- ARKit dit très bien comment la caméra a bougé sur 20 à 50 m. Ce qu'il ne sait pas, c'est où son repère est posé sur le plan.
- Ce placement est presque constant : il ne change qu'avec la dérive, de l'ordre du centimètre par mètre.
- Une hypothèse de placement est donc testée sur **toute la trajectoire récente** à la fois. Une trajectoire de 30 m qui longe un couloir puis tourne dans une porte n'admet que très peu de placements sans traverser de mur.
- C'est la contrainte que la v1 n'exploitait pas.

**Composants** (un nouveau fichier `Localisateur.swift`, plus `Calage.swift` réutilisé pour l'affichage) :

1. **Carte praticable par pont.**
   - Une grille à 10 cm, calculée à partir de `espaces` (polygones) et des **portes**, à ajouter aux données envoyées par le module web.
   - Une cellule vaut « praticable » si elle est dans un polygone non fermé au public.
   - Un mur est la frontière entre deux espaces, sauf sur la largeur d'une porte.
   - Une carte de distance au praticable le plus proche (distance transform) sert à la projection de l'affichage.
   - Taille : 100 × 40 m = 400 000 cellules d'un octet. [Estimé]
2. **Particules** : N = 1 000.
   - État : (tx, ty, θ, s, pont).
   - Initialisation au QR : σ de 5 cm + 4 cm/m de distance, cap à 3° (valeurs de la v1, à mesurer).
3. **Propagation par segments ARKit.**
   - Tous les 0,25 m de déplacement horizontal de la caméra, en suivi `normal` et cohérent avec le podomètre (§1.3), on prend le segment [p(k−1), p(k)].
   - Chaque particule le transforme dans le plan.
   - **Si le segment coupe une cellule non praticable** (tracé de Bresenham sur la grille) : **poids = 0**.
   - Marche aléatoire sur l'état : 1 cm par mètre sur (tx, ty), 0,2° par mètre sur θ.
4. **Observations** (poids × vraisemblance) :
   - QR : gaussienne serrée sur la position et le cap.
   - Numéro de porte : §2d.
   - Mur ARKit : §2e.
   - Changement de pont : §4.
   - Les hypothèses de mur et de cap Manhattan restent celles de la v1.
5. **Rééchantillonnage** quand le nombre effectif de particules passe sous N/2.
6. **Si toutes les particules meurent** :
   - on les réinjecte autour de la dernière position sûre (σ = 2 m, cap ± 15°) ;
   - au deuxième échec en 10 s : état « perdu », plan B.
7. **Repli sur la marche** quand ARKit est `limited` ou incohérent.
   - Chaque pas devient un segment synthétique dans le **repère ARKit gelé** : cap = dernier lacet ARKit + rotation du gyroscope depuis, longueur = foulée.
   - Le même filtre le consomme, avec plus de bruit : 7 % sur la longueur, 4° sur le cap.
   - Quand ARKit repart après un `resetTracking`, on **réancre** : chaque particule reçoit une nouvelle transformation telle que la pose ARKit courante tombe sur la position qu'elle avait. Aucune hypothèse n'est perdue.

**Coût de calcul.** [Estimé] 1 000 particules × un segment de 0,25 m, soit environ 3 cellules à tester, 4 fois par seconde à la marche : quelques dizaines de milliers d'accès mémoire par seconde. C'est négligeable.

### 3.3 Garantir qu'on n'affiche jamais une position dans un mur

Chaque règle est appliquée par les systèmes cités.

1. **Contrainte dure dans le filtre** : traverser un mur met le poids à 0.
   - C'est ce que font Crabb et al. (lancer de rayon sur un plan binaire), PALMS (particule rééchantillonnée) et le filtre « avec retour arrière » ([Sensors 2022](https://pmc.ncbi.nlm.nih.gov/articles/PMC9105771/)).
   - La v1 divisait par 33.
2. **Le mode, pas la moyenne.**
   - On regroupe les positions de caméra des particules sur une grille de 0,5 m, par pont, et on prend le pic.
   - On publie la moyenne **des seules particules de ce groupe**, à moins de 1 m du pic.
   - Crabb et al. ne publient que si le pic vaut au moins 2 fois le suivant. PALMS publie la moyenne du groupe dominant obtenu par mean-shift.
3. **Critère de convergence avant d'afficher un point** : pic ≥ 2 × second pic, et au moins 50 % du poids dans le groupe.
   - Sinon, on affiche une zone (le polygone de l'espace le plus probable), on ne montre pas de flèches au sol et on dit « Position approximative ».
4. **Projection finale** : si le point publié tombe hors du praticable (cas rare après les règles 1 à 3), on le déplace vers la cellule praticable la plus proche (carte de distance).
5. **Accrochage à l'itinéraire, pour l'affichage seulement** :
   - pendant un guidage, si le point est à moins de 2,5 m de l'itinéraire et dans le même espace, on dessine le point sur l'itinéraire ;
   - le filtre, lui, garde la vraie estimation.
   - Esri le fait (`IsPathSnappingEnabled`, [Esri](https://developers.arcgis.com/swift/device-location/indoor-positioning)), Juniper Mist aussi, avec un décrochage quand on s'éloigne ([Mist](https://networkingdocs.hpe.com/documentation/us/en/software/mist/location-services/topics/task/add-wayfinding-paths.html)).
6. **Les flèches AR utilisent la transformation moyenne du groupe dominant**, pas celle de tout le nuage. Sinon deux hypothèses à 90° l'une de l'autre donnent une flèche à 45°, qui ne pointe vers rien.

**Et `Calage.swift` ?** On le garde comme couche d'affichage. Il interpole doucement vers la transformation du groupe dominant (constante 0,3 s), pour que les chevrons ne sautent pas.

**Ce qu'on retire.** Le filtre du module web ne corrige plus l'AR (`fusionnerEstimation`). Le module web reçoit la position du localisateur natif et ne garde son filtre que pour le navigateur sans capteurs.

---

## 4. Étage

### 4.1 Faits

- **Baromètre de smartphone.** [Mesuré] ([Muralidharan et al., HotMobile 2014](https://www.microsoft.com/en-us/research/wp-content/uploads/2016/02/hotmobile14b.pdf))
  - Écart absolu entre deux téléphones du même modèle : 1,2 hPa, environ 10 m.
  - Dérive d'un téléphone immobile : 1,4 m en 15 min.
  - La différence de pression entre deux étages varie d'au plus 0,2 hPa d'un jour à l'autre.
  - Un changement d'étage et son mode (escalier, ascenseur, escalator) se détectent dans 99,5 à 100 % des cas par la pente de la pression.
  - Conclusion des auteurs : on ne peut pas déduire l'étage de la pression seule.
- **`CMAbsoluteAltitudeData`.** Le forum signale plus de 15 pieds d'écart entre deux iPhone côte à côte ([thread 779192](https://developer.apple.com/forums/thread/779192)). [Forum] En mer, l'altitude absolue n'a pas de sens. On garde `CMAltimeter` en relatif.
- **Pression des locaux d'un navire.**
  - La norme ISO 8861 limite la surpression de la salle des machines à 50 Pa ([mémoire, Université de Vaasa](https://osuva.uwasa.fi/server/api/core/bitstreams/6d215566-0cc7-41f9-87b7-c9e5dc5d028c/content)). [Annoncé]
  - Les essais de pressurisation des emménagements se font à 50 ou 75 Pa ([Heinen & Hopman](https://heinenhopman.com/products/accommodation-pressure-test)). [Annoncé]
  - Pression mesurée dans les coursives ou les ascenseurs d'un navire : [Non trouvé].
- **Hauteur entre ponts.**
  - Environ 2,9 m pour les cabines et 4,3 à 4,9 m pour les espaces publics, d'après un forum de croisiéristes ([Cruise Critic](https://boards.cruisecritic.com/topic/1235313-ship-deck-height-in-relation-to-building-floor-height/)). [Forum, peu fiable]
  - À lire sur le plan d'ensemble du navire.
- **Ascenseur fermé** : ARKit ne réconcilie pas l'inertiel et l'image ([ADVIO](https://ar5iv.labs.arxiv.org/html/1807.09828)). [Mesuré]

### 4.2 Ordres de grandeur [Estimé]

- Le gradient de pression vaut environ 12 Pa par mètre : un pont de 2,9 m fait environ 35 Pa.
- C'est **le même ordre** que les surpressions de ventilation (50 à 75 Pa aux essais) et qu'une porte qui s'ouvre.
- Un pilonnement de ±1 m fait ±12 Pa.
- Donc **jamais de niveau absolu**, seulement des sauts relatifs courts, encadrés par le plan.

### 4.3 Recommandation : un changement d'étage est un événement, pas une mesure

1. **Admissible** seulement si le groupe dominant du filtre est dans un polygone `escalier` ou `ascenseur`, ou à moins de 3 m d'un nœud vertical (`liaisons` en mode `escalier` ou `ascenseur`).
2. **Escalier** : ARKit voit la montée.
   - On compte un pont quand le Δy ARKit est à ±30 % de la hauteur du pont, **et** que le Δp baromètre a le bon signe sur la même fenêtre.
   - Le baromètre seul ne décide pas.
3. **Ascenseur** : à l'entrée dans le polygone `ascenseur`, on **gèle ARKit**, à cause de l'échec d'ADVIO.
   - Le nombre de ponts vient du Δp total, de la porte qui se ferme à la porte qui s'ouvre, arrondi à la hauteur de pont la plus proche.
   - À la sortie, on réancre toutes les particules **devant la porte d'ascenseur du pont d'arrivée**, avec le cap de sortie de la cabine (perpendiculaire à la porte, à ±20°). Cet a priori est très fort et gratuit.
4. **Confirmation par le premier QR ou le premier numéro de porte du nouveau pont** : il annule toute erreur d'étage.
5. Le code de la v1 à conserver : la médiane glissante et l'hystérésis de `etage.ts`, à porter en Swift.

**À mesurer à la fac** : le Δp et le Δy ARKit par étage, et le comportement d'ARKit dans l'ascenseur. Ce dernier test est notre meilleure image du « navire qui bouge ».

---

## 5. Arrivée et consignes

**Ce que font les systèmes publiés.**

- **NavCog3** (Sato et al., ASSETS 2017). [Mesuré] ([PDF](https://www.ri.cmu.edu/app/uploads/2018/01/p270-sato.pdf))
  - Annonce « Approaching » avant chaque virage, puis la distance restante tous les 15 m.
  - Virages classés en léger (22,5–60°), normal (60–120°) et grand (plus de 120°).
  - Hors itinéraire au-delà de 6 m ; mauvaise direction au-delà de 120°, avec la consigne « Turn around ».
  - Erreur moyenne de 1,65 m ; 93,8 % des 260 virages réussis, mais seulement 78 % des virages légers.
- **Erreur de position et virages.** 2 à 3 m d'erreur suffisent à faire tourner trop tard. [Mesuré] ([Guerreiro, Ahmetovic et al.](https://par.nsf.gov/servlets/purl/10077495))
- **Mapbox, ancienne version iOS.** [Annoncé] ([doc](https://docs.mapbox.com/ios/api/navigation/0.12.2/Configuration.html))
  - Étape terminée si l'on est à moins de 40 m **et** que le cap est à moins de 30° du cap final.
  - Recalcul de l'itinéraire au-delà de 50 m d'écart.
  - Ce sont des seuils d'extérieur.
- **Seuils d'arrivée de Google et d'Apple** : [Non trouvé]. Le problème des « derniers mètres » est reconnu ([Microsoft Research, ASSETS 2019](https://www.microsoft.com/en-us/research/uploads/prod/2019/07/LandmarkAIASSETS.pdf)).

**Règles recommandées.** [Estimé, à régler à la fac]

| Décision | Règle |
|---|---|
| **Progression** | L'abscisse curviligne de la position projetée sur l'itinéraire, jamais la distance à vol d'oiseau. La v1 le fait déjà (`majChevrons`), avec un recul limité à 4 m. |
| **« La porte est à votre gauche »** | Le signe du produit vectoriel entre la tangente de l'itinéraire et le vecteur vers la porte. On l'annonce quand l'abscisse de la porte moins la nôtre est entre 3 et 5 m, **et seulement si la position a convergé**. |
| **Repère compté, contre les coursives répétitives** | « Après l'escalier, 4e porte à gauche » : on compte les portes du plan entre le dernier repère sûr et la cible. Cette consigne reste juste même si la position est à ±2 m. |
| **« Vous êtes arrivé »** | (a) abscisse ≥ longueur − max(1,5 m ; 2σ), et caméra tournée vers la porte (normale de la porte à ±45°) ; **ou** (b) numéro de la porte cible lu par Vision. (b) donne la certitude, (a) une arrivée « probable ». |
| **« Vous l'avez dépassée »** | Abscisse > abscisse de la porte + 2 m pendant au moins 2 s, puis « Faites demi-tour, la cabine 7213 est 3 m derrière vous ». |
| **Hors itinéraire** | Plus de 4 m de l'itinéraire pendant au moins 3 s (NavCog : 6 m) ; on recalcule. Pas de recalcul tant que la position n'a pas convergé. |
| **Mauvaise direction** | Cap à plus de 120° de la tangente pendant 3 pas : « Faites demi-tour » (NavCog). |

---

## 6. Démarrer sans QR

**Ce qui est publié.**

- **Point de départ approximatif.** Avec un départ connu à 1 m près, la convergence demande 9,5 m de marche sans repère, et 1,6 m avec des repères lus. Sans aucune information, il en faut 26 m. [Mesuré] ([Crabb et al. 2023](https://www.mdpi.com/1424-8220/23/5/2701))
- **Départ uniforme.** PALMS demande 110 à 130 m de marche. C'est trop long pour un passager. [Mesuré] ([PALMS](https://arxiv.org/html/2410.15694v1))
- **Numéros de salle.**
  - OCRAPOSE II ne s'appuie que sur des numéros stables (salles, portes d'embarquement) placés sur le plan ([arXiv 1704.05591](https://arxiv.org/pdf/1704.05591)).
  - Le robot de Zimmerman et al. injecte des particules là où un numéro est lisible (§2d).
- **Choix manuel.** L'app intérieure de ServiceNow propose « Choose start location » quand la position manque ([ServiceNow](https://www.servicenow.com/docs/r/mobile/find-resource-indoor-posit-end-user.html)). [Annoncé]
- **Ordre de repli normalisé** : [Non trouvé].

**Ordre de repli recommandé.** [Estimé]

1. **QR à portée** : pose 6DoF, départ immédiat.
2. **Numéro de porte lu** : la position est connue à la porte près. Le cap se lève en marchant 2 à 3 m, ou par le mur de la porte s'il est détecté.
3. **Un choix pré-rempli par le contexte du passager.** C'est le cas fréquent sur un ferry :
   - « Depuis votre cabine 7213 ? », puisque la cabine est connue par la réservation ;
   - « Depuis votre voiture, garage pont 3 ? », grâce au Parking Memo.
   - Un toucher suffit. On initialise alors à la porte de la cabine, côté coursive, cap inconnu.
4. **Liste des lieux proches du pont détecté** : escalier, restaurant, numéros de cabine. On peut l'ordonner par la reconnaissance de zone de Vision (§2c) si elle est faite.
5. **Convergence passive** : on marche, le plan élimine les hypothèses. L'écran affiche « Position en cours de détermination » et un plan sans point, avec l'itinéraire depuis le choix le plus probable.

---

## 7. Relever le lieu avec RoomPlan

| Point | Ce qu'on sait |
|---|---|
| Matériel | **LiDAR obligatoire** : `RoomCaptureSession.isSupported` est faux sans LiDAR ([doc](https://developer.apple.com/documentation/roomplan/roomcapturesession/issupported)). Donc iPhone Pro ou iPad Pro. |
| Plusieurs pièces | iOS 17 : `StructureBuilder` fusionne plusieurs `CapturedRoom` en une `CapturedStructure`, sur plusieurs étages ([doc](https://developer.apple.com/documentation/roomplan/structurebuilder)). Il faut un repère commun : une `ARSession` continue entre les pièces, ou une relocalisation par `ARWorldMap` ([doc](https://developer.apple.com/documentation/roomplan/scanning-the-rooms-of-a-single-structure)). |
| Nouveautés iOS 18, 26, 27 | Aucune nouvelle API trouvée ([Forum](https://developer.apple.com/forums/thread/788885)). [Non trouvé] |
| Taille | « maximum room size of 30 feet by 30 feet » (environ 9 × 9 m), au moins 50 lux, scans de moins de 5 min ([WWDC22](https://developer.apple.com/videos/play/wwdc2022/10127/)). Conçu jusqu'à 15 × 15 m ([Apple ML Research](https://machinelearning.apple.com/research/roomplan)). Erreurs `exceedSceneSizeLimit` signalées sur de petites pièces ([Forum](https://developer.apple.com/forums/thread/775853)). |
| Ce qui est détecté | Murs, portes (ouvertes ou fermées), fenêtres, ouvertures, sols, et 15 catégories d'objets dont `stairs` ([doc](https://developer.apple.com/documentation/roomplan/capturedroom/object/category-swift.enum)). |
| Précision | Ce sont des taux de détection, pas des centimètres : murs et fenêtres à 95 %, portes à 90 %, contre un laser Faro ([Apple ML Research](https://machinelearning.apple.com/research/roomplan)). [Mesuré par Apple] Recouvrement 3D de 0,93 face à un laser terrestre (UCL, ISARC 2026, [dépôt](https://discovery.ucl.ac.uk/id/eprint/10230882/)), d'après un extrait, page non lue. Erreur en cm contre un relevé laser : [Non trouvé]. |
| Export | USDZ, avec `exportOptions` `.parametric`, `.mesh` ou `.model` ([doc](https://developer.apple.com/documentation/roomplan/capturedroom/usdexportoptions)). Les murs sont aussi accessibles en Swift : dimensions et `transform` de chaque surface. On les exporte en segments 2D en JSON, sans passer par USDZ. |

**Pour nous.** [Estimé]

- **Un fond de carte aligné au plan, c'est faisable** :
  1. on projette les murs de `CapturedStructure` au sol (segments 2D) ;
  2. on les aligne au plan par un ICP 2D, avec rotation et translation, initialisé par deux points connus, par exemple deux affiches QR ;
  3. on compare : un écart de plus de 0,5 m signale une erreur du plan.
- C'est **le meilleur moyen de corriger le plan faux de la fac**, si l'équipe a un iPhone Pro : environ 1 h par étage pour les halls et les salles.
- **Limite pour un navire** : une coursive de cabines fait bien plus de 9 m de long, au-delà de la taille de pièce prévue.
  - L'argument « un membre d'équipage relève un pont en 10 minutes » **n'est pas démontré** : aucun chiffre trouvé, et les longues coursives sortent du cadre de RoomPlan.
  - Formulation honnête : « Un membre d'équipage avec un iPhone Pro relève une salle en quelques minutes et vérifie le plan. Un pont entier demande plusieurs relevés assemblés : à mesurer. »
- Sans LiDAR, PALMS+ montre qu'un modèle de profondeur monoculaire permet d'apparier des murs au plan ([arXiv 2511.09724](https://arxiv.org/html/2511.09724v1)). C'est une piste de recherche, pas pour cette semaine.

---

## 8. Rendu 3D dans React Native

**Rappel de l'existant.** La vue 3D est aujourd'hui du three.js (r187) dans la WebView du module web (`front-3d/src/carte/accueil3d.ts`, `OrbitControls`). C'est ce que demande le défi : un module affiché dans une WebView ([reperage-ar.md](../reperage-ar.md)).

**Versions embarquées par Expo 58.1.2** (`bundledNativeModules.json`) : expo-gl ~58.0.4, @shopify/react-native-skia 2.14.0, react-native-reanimated 4.7.1, react-native-gesture-handler ~3.3.0. Rien pour WebGPU, Filament ou MapLibre. [npm, relevé le 10/12/2026]

| Option | Dernière version | Compatible SDK 58 / RN 0.88 / nouvelle architecture ? | GLB | Gestes de carte | Android | Verdict |
|---|---|---|---|---|---|---|
| **three.js dans la WebView** (existant) | three 0.187.0 | Oui : c'est du web | Oui (`GLTFLoader`) | `OrbitControls` a `zoomToCursor` ([doc](https://threejs.org/docs/pages/OrbitControls.html)). `MapControls` : un doigt déplace, deux doigts zooment et tournent ([doc](https://threejs.org/docs/pages/MapControls.html)). Torsion et inclinaison à deux doigts : à écrire | WebGL2 dans la WebView | **Recommandé pour le hackathon** |
| **@react-three/fiber/native + expo-gl** | fiber 9.8.2 ; v10 bêta sans entrée `native` | Les peers acceptent React 19.3 et RN 0.88. Le support natif part dans `@react-three/native`, non publié : « DO NOT USE YET », « SIGNIFICANT performance issues with ExpoGL » ([pmndrs/native](https://github.com/pmndrs/native)) | `useGLTF` de `drei/native` cassé depuis SDK 53, contourné ([drei#2493](https://github.com/pmndrs/drei/issues/2493)) | Le pincement « gets stuck or jumps » : un seul toucher transmis par image ([pmndrs/native#15](https://github.com/pmndrs/native/issues/15), ouvert le 06/12/2026) | OpenGL ES | Plan B natif, en déclin |
| **react-native-filament** | 1.11.0 (27/05/2026) | **Non** : « React Native 0.88: iOS doesn't compile (RCTCxxBridge removed) » ([#362](https://github.com/margelo/react-native-filament/issues/362), ouvert le 07/12/2026) | Oui, natif | Seul un manipulateur d'orbite est exposé | Crashs ouverts (#360, #358) | À écarter |
| **react-native-webgpu + three `WebGPURenderer`** | 0.27.1 (02/12/2026), ancien nom `react-native-wgpu` | Oui : RN ≥ 0.81, nouvelle architecture, plugin Expo, dev build ([doc](https://wcandillon.github.io/react-native-webgpu/docs/getting-started/installation)) | Oui, via `three/webgpu`, avec un polyfill `TextDecoder` sous Hermes ([doc three.js](https://wcandillon.github.io/react-native-webgpu/docs/integrations/three-js)) | À écrire (gesture-handler + Reanimated). R3F seulement en patchant fiber ([doc](https://wcandillon.github.io/react-native-webgpu/docs/integrations/react-three-fiber)) | Pas d'adaptateur sur certains appareils sans Vulkan (« 10% of our users », [#204](https://github.com/wcandillon/react-native-webgpu/issues/204)) | **Meilleure voie native**, avec un repli 2D |
| **Vue RealityKit dans un module Expo** | `RealityView` iOS 18+, `realityViewCameraControls` (.pan, .orbit, .tilt, .dolly) ([doc](https://developer.apple.com/documentation/realitykit/realityview)) | Oui, via l'Expo Modules API. `@expo/ui` 58.1.1 n'a pas de RealityView [npm] | Non : USDZ, conversion à prévoir | Contrôles de caméra natifs, mais pas de « zoom vers les doigts » documenté | Il faut un second moteur (SceneView). `@sceneview-sdk/react-native` 4.68.0 est la dernière version ([SceneView](https://github.com/sceneview/sceneview)) | Trop coûteux : deux moteurs |
| **Skia (plan 2D)** | `@shopify/react-native-skia` 2.14.0 (livrée par Expo) ; le paquet devient `react-native-skia` 3.14.0, rendu Graphite sur Dawn ([migration](https://wcandillon.github.io/react-native-skia/docs/getting-started/migration/)) | v2 : oui. v3 : dev build, Android API 26 et Vulkan obligatoires, canvas vide sans Vulkan | Non (2D) | gesture-handler + Reanimated, à écrire | v3 sans Vulkan : rien | Bon pour un plan 2D natif, en v2 |
| *MapLibre RN* | 11.5.2 (01/12/2026), nouvelle architecture seule | Oui | Non (pas de GLB) | **Natifs** : déplacement, pincement, rotation, inclinaison ([v11](https://maplibre.org/maplibre-react-native/docs/setup/migrations/v11)). Ponts empilés en `fill-extrusion` ([doc](https://maplibre.org/maplibre-react-native/docs/components/layers/fill-extrusion-layer)) | Oui. Le contenu des marqueurs est invisible pour TalkBack ([#1617](https://github.com/maplibre/maplibre-react-native/issues/1617)) | Intéressant pour le plan 2D, mais faux géoréférencement |

Performances annoncées par l'auteur de Skia v3, 24 000 rectangles : 119,8 i/s en Graphite contre 9,2 en v2 sur iPhone 14 Pro ([article](https://wcandillon.dev/article/hello-graphite-performance)). [Annoncé]

WebGPU est actif par défaut dans Safari 26 ([notes de version Safari 26](https://developer.apple.com/documentation/safari-release-notes/safari-26-release-notes)). Son comportement dans une WKWebView n'est pas confirmé : un forum signale des plantages du processus GPU d'une WKWebView sous iOS 26.4 ([forum](https://developer.apple.com/forums/thread/822200)). On reste donc en WebGL2 dans la WebView. [Forum]

**Recommandation.** [Estimé]

1. **Pour le hackathon : rester sur three.js dans la WebView.** C'est déjà fait, c'est exigé par le défi, et c'est le même code pour le web au check-in et pour iOS et Android.
2. **Remplacer `OrbitControls` par des gestes de carte écrits** (environ 0,5 jour) :
   - événements de pointeur ;
   - un doigt déplace dans le plan du pont ;
   - pincement vers le milieu des doigts, avec un raycast sur le plan du pont ;
   - torsion à deux doigts pour la rotation, glissé vertical à deux doigts pour l'inclinaison ;
   - double tap pour centrer.
3. **Étiquettes et pictogrammes en HTML par-dessus le canvas**, positionnés par projection, comme dans le code actuel. Ils restent lisibles par VoiceOver dans la WKWebView.
4. **Si un jour il faut une vue native** (hors WebView) : **react-native-webgpu + three `WebGPURenderer`**. On réutilise le code three.js, avec un repli 2D en Skia 2.x pour les appareils Android sans Vulkan.
5. **À écarter** : Filament (ne compile pas avec RN 0.88), R3F natif (en transition, gestes bogués), RealityKit (deux moteurs à maintenir).

---

## 9. Accessibilité de la navigation

### 9.1 Exemples réels

| Système | Comment il guide | Précision | Source |
|---|---|---|---|
| **NavCog3** (CMU, IBM) | Voix : « Approaching », distance tous les 15 m, virages classés par angle, « Turn around ». Balises BLE et pas | 1,65 m en moyenne ; 93,8 % de virages réussis [Mesuré] | [ASSETS 2017](https://www.ri.cmu.edu/app/uploads/2018/01/p270-sato.pdf) |
| **Google Maps** | Guidage vocal détaillé à pied : distance au prochain virage, carrefours, sortie d'itinéraire. Étendu au monde entier en 2024 | — | [Google 2019](https://blog.google/products/maps/better-maps-for-people-with-vision-impairments), [Google 2024](https://blog.google/company-news/outreach-and-initiatives/accessibility/ai-accessibility-update-gaad-2024/) |
| **Apple Watch, Plans** | Motifs haptiques distincts selon le sens : « tock tick » à droite, « tick tock » à gauche | — | [Apple](https://support.apple.com/en-gb/guide/watch/apdea7480950) |
| **Loupe d'iPhone, détection de portes** | Distance de la porte annoncée, alertes de plus en plus rapprochées (LiDAR). Apple déconseille de s'en servir pour naviguer | — | [Apple](https://support.apple.com/en-lamr/guide/iphone/iph35c335575/16/ios) |
| **GoodMaps Explore** | Positionnement par caméra, sans rien installer. 36 aéroports au 30/09/2025 | 2 à 3 pieds [Annoncé] | [APH](https://aph.org/how-goodmaps-is-revolutionizing-accessible-independent-travel), [FTE](https://futuretravelexperience.com/2025/10/nashville-international-airport-launches-goodmaps-to-elevate-accessibility-and-airport-navigation/) |
| **Waymap** | Navigation à l'estime seule, sans GPS, Wi-Fi ni Bluetooth. Tout le métro de Washington (98 stations) | « up to three feet » [Annoncé] | [GovTech](https://www.govtech.com/transportation/visually-impaired-washington-d-c-metro-riders-can-now-use-waymap) |
| **Soundscape → VoiceVista** | Balises audio spatialisées. Microsoft a arrêté l'app en 2023 et ouvert le code | — | [TechCrunch](https://techcrunch.com/2022/12/13/microsoft-sunsets-soundscape-3d-audio-app-but-will-open-source-the-code), [Guide Dogs](https://www.guidedogs.org.uk/getting-support/information-and-advice/how-can-technology-help-me/apps/soundscape/voicevista/) |
| **BlindSquare, Lazarillo** | Intérieur par balises iBeacon (centres commerciaux, métro, musée) | — | [AFB](https://afb.org/aw/16/7/15437) |

### 9.2 Bonnes pratiques

**Norme ITU-T F.921 (Wayfindr).** [Doc] ([ITU](https://www.itu.int/rec/T-REC-F.921-201808-I), [recommandations archivées](https://web.archive.org/web/2024/https://www.wayfindr.net/open-standard/guidelines/mobile-app-development/guidelines-for-mobile-app-functionality))

- Laisser choisir la façon d'indiquer les directions : horloge, degrés, « légèrement à gauche ».
- Permettre de prévisualiser l'itinéraire.
- Proposer l'itinéraire le plus sûr plutôt que le plus court.
- En essais, les utilisateurs distinguaient mal 1 h de 2 h, ou 45° de 60°. Les pas parlent plus que les mètres, mais varient d'une personne à l'autre ([principes](https://web.archive.org/web/2024/https://www.wayfindr.net/open-standard/designing-for-vision-impaired-people/design-principles)).

**Voix ou haptique.** [Mesuré]

- Une ceinture vibrante donne un suivi plus précis mais plus lent que la voix ([Flores et al. 2015](https://pubmed.ncbi.nlm.nih.gov/25781953)).
- En silence, la vibration est plus lente et fait plus d'erreurs que la voix. L'écart se réduit dans le bruit ([Bharadwaj et al. 2019](https://pubmed.ncbi.nlm.nih.gov/31920601)).
- La parole spatialisée donne les temps les plus courts ([Loomis et al. 2005](https://pubmed.ncbi.nlm.nih.gov/20054426)).

**WCAG 2.2.** [Doc]

- 2.5.1 : le pincement exige une alternative à un seul doigt, par exemple des boutons + et − ([W3C](https://www.w3.org/WAI/WCAG22/Understanding/pointer-gestures.html)).
- 2.5.7 : le glisser exige des boutons de direction ([W3C](https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements.html)).

**PMR à bord.** [Doc] La circulaire OMI MSC/Circ.735, rendue applicable par la directive 2009/45/CE (annexe III), demande ([texte](https://www.legislation.gov.uk/eudr/2009/45/annex/III/data.htm)) :

- au moins une entrée sans marche ;
- des rampes à 1:20 au plus ;
- des cheminements sans obstacle ;
- une signalétique adaptée aux déficiences sensorielles.

**API des lecteurs d'écran.** [Doc]

- **iOS** : `UIAccessibility.post(notification: .announcement, argument:)` ([doc](https://developer.apple.com/documentation/uikit/uiaccessibility/post(notification:argument:))). En SwiftUI : `AccessibilityNotification.Announcement` ([doc](https://developer.apple.com/documentation/accessibility/accessibilitynotification)).
- **React Native** : `AccessibilityInfo.announceForAccessibilityWithOptions`, avec file d'attente et priorité sur iOS seulement ([doc](https://reactnative.dev/docs/accessibilityinfo)).
- **Android 16** déprécie `announceForAccessibility` au profit des live regions ([Android](https://developer.android.com/about/versions/16/behavior-changes-all)).

### 9.3 Ce qu'on fait [Estimé]

1. **La voix est le canal principal**, avec `expo-speech`, déjà installé.
   - Consignes courtes, toujours dans le même ordre : action, repère, distance. Par exemple « À gauche après l'escalier, puis 4e porte à droite ».
   - « Gauche/droite » par défaut ; horloge et pas en option (F.921).
   - Une consigne n'est donnée que si la position a convergé (§3.3). Sinon : « Je cherche votre position, continuez tout droit dans la coursive. »
2. **Haptique pour confirmer**, avec `expo-haptics`, déjà installé :
   - un motif à l'approche d'un virage ;
   - un motif distinct pour gauche et pour droite (comme l'Apple Watch) ;
   - une notification de succès à l'arrivée.
   - Utile dans le bruit d'un navire.
3. **VoiceOver dans l'écran AR natif.**
   - La vue AR ne donne rien à VoiceOver : il faut annoncer chaque consigne par `UIAccessibility.post(.announcement)`.
   - Un élément accessible résume l'état (« Cabine 7213, 12 mètres, tout droit »).
   - Les flèches sont doublées par la voix.
4. **Arrivée confirmée par la lecture du numéro** (§2d), annoncée : « Cabine 7213 devant vous. » C'est précieux pour une personne malvoyante, qui ne peut pas vérifier la porte.
5. **Mode PMR** : un itinéraire sans marches (ascenseurs seulement), déjà prévu dans le graphe. On annonce le pont de destination à l'entrée dans l'ascenseur.
6. **Carte** : des boutons +, −, rotation et « centrer sur moi » en plus des gestes (WCAG 2.5.1 et 2.5.7). Les étiquettes HTML ont un rôle et un libellé.

---

## Ce qu'on code en premier

Un jour et demi, deux développeurs avec leurs agents. Dans l'ordre, chaque étape doit être démontrable seule.

**Développeur 1 : localisateur natif (Swift, `mobile/modules/capteurs-bord/ios/`)**

1. **Carte praticable** (2 h) : une grille à 10 cm par étage, construite à partir des `espaces` et des **portes** reçus du module web, avec la carte de distance. Test unitaire : un segment qui traverse une cloison est refusé.
2. **Filtre sur la transformation** (3 h) : `Localisateur.swift`.
   - Particules (tx, ty, θ, s), initialisées par le QR.
   - Propagation par segments ARKit de 0,25 m, mur traversé = poids 0.
   - Rééchantillonnage, réinjection si toutes les particules meurent.
3. **Sortie sûre** (2 h) : groupe dominant, critère « 2 fois le second », projection dans le praticable, flèches seulement si la position a convergé. On coupe `fusionnerEstimation` (le module web ne corrige plus l'AR).
4. **Robustesse ARKit** (2 h) :
   - surveillance de `trackingState` ;
   - test de cohérence avec le podomètre ;
   - `resetTracking` puis réancrage ;
   - pas synthétiques en repli dans le même filtre.
5. **Numéros de porte** (3 h) : `RecognizeTextRequest` en `.fast`, `customWords`, expression régulière, double lecture, raycast, puis observation dans le filtre.
6. **Étage en Swift** (2 h) : admissible seulement dans un escalier ou un ascenseur ; Δy ARKit avec le signe du baromètre ; ARKit gelé dans l'ascenseur ; réancrage à la porte d'arrivée.
7. Si le temps le permet : moyenne de la pose du QR sur plusieurs images, et vraisemblance « mur latéral » (§2e).

**Développeur 2 : plan, données, consignes, mesure**

1. **Plan juste, à la fac** (demi-journée, en premier).
   - Remesurer au télémètre ou au mètre les couloirs et les halls du parcours de démo.
   - Ajouter **les portes** (position, largeur), **les numéros de salle** et **la position et l'orientation de chaque affiche**.
   - RoomPlan pour vérifier, si un iPhone Pro est disponible.
2. **Format `cf-plan/1`** : ajouter `portes` (avec `numero`) et les transmettre à l'écran AR (`DonneesGuidage`). C'est un changement de contrat, à écrire dans l’ancien contrat du pont natif (retiré depuis) après accord.
3. **Enregistreur de session** (2 h) :
   - écrire en JSON les poses ARKit, les QR, les textes lus, le baromètre et les pas ;
   - ajouter une vue de débogage qui dessine le nuage et le groupe dominant sur le plan.
   - Sans ça, on règle à l'aveugle. Les enregistrements se rejouent dans les tests.
4. **Consignes et arrivée** (§5) : portes comptées, « à gauche ou à droite », arrivée et dépassement, avec annonces VoiceOver et retour haptique (§9).
5. **Protocole de mesure** (v1, `prototype-reperage.md`, retiré du dépôt ; le protocole à jour est dans [reperage-ar.md](../reperage-ar.md)) :
   - parcours de démo avec et sans AR ;
   - **test de l'ascenseur fermé** ;
   - Δp et Δy par étage ;
   - écart de la pose QR à 1, 2 et 3 m.
   - Seuls ces chiffres iront dans le pitch.

**On ne fait pas cette semaine** : la reconnaissance visuelle de lieu au-delà d'un essai de 2 h, `ARWorldMap`, l'AprilTag (sauf si la pose QR mesurée est mauvaise), le graphe de poses et SuperPoint ou LightGlue.
