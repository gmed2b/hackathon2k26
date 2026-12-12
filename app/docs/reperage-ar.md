# Se repérer en réalité augmentée (v2)

Comment l'écran de réalité augmentée sait-il où dessiner les flèches ? Cette page décrit ce qui est codé, ce qui est une hypothèse de réglage et ce qui reste à mesurer à la fac. **Aucune précision n'a été mesurée avec un téléphone.** Les seuls chiffres viennent de trajets simulés (`mobile/modules/capteurs-bord/ios/Localisation/README.md`). Ils ne se citent pas comme des résultats.

L'écran a tourné sur un iPhone à la fac (courte vidéo du pitch, `design/pitch/README.md`). Aucune marche réelle n'a été enregistrée ni rejouée.

## Où ça tourne

L'app est entièrement native (React Native, Expo Router). Il n'y a ni module web ni WebView.

| Quoi | Où |
|---|---|
| Écran AR (vue native `GuidageARView`) | `mobile/modules/capteurs-bord/ios/VueGuidageAR.swift` (scène, textes), `GuidageAR.swift` (enveloppe Expo) |
| Localisateur (filtre à particules sur le plan) | `ios/Localisation/` (Swift pur, testé sur le Mac par `tests-localisation/`) |
| Branchement capteurs → localisateur | `ios/LocalisationAR.swift` (ARKit, QR, pas, baromètre, numéros de porte, enregistrement) |
| Lecture des QR et calcul de leur pose | `ios/VisionAR.swift`, `ios/PoseQr.swift` |
| Lecture des numéros de porte | `ios/LecturePortes.swift` |
| Route | `mobile/src/app/(onglets)/a-bord/guidage-ar.tsx`, `?vers=<destination>&depuis=<départ>&pmr=1` |
| Itinéraire et consignes d'étape | `mobile/src/navigation/` (`calculerItineraire`, `genererConsignes`, `suivre`) |
| Plan envoyé au localisateur | `exporterPlanLocalisation` (`mobile/src/navigation/adaptateur.ts`) |

On y arrive par le bouton « Réalité augmentée » de l'écran Naviguer. Sur un vrai navire (Mega Serena), ce bouton propose de passer en démo fac : l'AR ne s'ouvre que sur un plan de démonstration.

## Le principe

ARKit suit très bien la caméra **dans son propre repère**, qui ne sait rien du bâtiment. Le localisateur estime la **transformation** de ce repère vers le plan (rotation, échelle, décalage, étage) avec un filtre à particules. Une trajectoire ARKit ne doit jamais traverser un mur : peu de transformations restent possibles. Les flèches sont dessinées avec la transformation du groupe d'hypothèses dominant, lissée sur 0,3 s.

Le plan vient du modèle du navire de la réservation, exporté par `exporterPlanLocalisation` au format `cf-plan/2`. Cet export n'a **pas de murs** : le localisateur déduit les cloisons des bords des espaces et ouvre les portes et les liaisons.

Ce qui alimente le localisateur :

1. **Poses ARKit** (`observerPose`), avec l'état du suivi, à chaque image.
2. **QR code « Vous êtes ici »** lu en passant (voir « QR codes de bord » plus bas).
3. **Pas et baromètre** (CoreMotion) : repli quand ARKit perd le suivi plus d'une seconde, et détection d'étage (`DetecteurEtage`), acceptée seulement près d'un escalier ou d'un ascenseur.
4. **Numéros de porte** lus par Vision (mode `.fast`, deux lectures identiques à moins de 1 s, raycast ARKit à moins de 6 m). La lecture est **active** dès que le plan donne des `portes[].numero`. C'est le cas à la fac : 7213 et 8014, à imprimer et coller à l'entrée des salles (`data/fac/a-imprimer-fac.pdf`). Elle n'a jamais été vérifiée sur place.
5. **Redémarrage d'ARKit** (relocalisation de plus de 3 s) : nouveau repère, puis `reancrer`.

Ce qui n'est pas utilisé :

- Les **murs vus par ARKit** sont enregistrés pendant un enregistrement de session, mais jamais appliqués (`appliquerMurs = false`, méthode peu testée).
- Le **point touché sur le plan** existe dans la vue native (propriété `depart`), mais `guidage-ar.tsx` ne la passe pas. Seuls un QR ou un numéro de porte donnent la première position.

## QR codes de bord

**Contenu.** Une URL `cfnav://<plan>/repere/<id>`, par exemple `cfnav://fac-demo/repere/QR-R1-ESC-A`. `trouverRepere` (`adaptateur.ts`) retrouve le repère par son contenu complet, son identifiant, ou la fin de l'URL (avec ou sans `QR-`, sans tenir compte de la casse). La fac a 8 affiches QR, sur trois niveaux.

**Deux lecteurs.**

- L'écran **Scanner** (`scanner.tsx`) lit le QR avec expo-camera. Il donne le niveau et l'espace, ou sert de départ au guidage. Il ne calcule pas de pose.
- L'écran **AR** le lit avec Vision sur les images d'ARKit, sans viser (environ 6 fois par seconde), et calcule sa pose.

**Pose d'un QR** (`PoseQr.swift`). Les quatre coins lus par Vision et les paramètres internes de la caméra donnent une homographie (méthode DLT). On en tire le centre du QR et la normale du panneau, pour un QR de 1 m de côté. On multiplie ensuite par la taille imprimée (`taille` du repère, 0,125 m par défaut, celle des affiches de la fac). Pas de pose si le suivi ARKit n'est pas normal, si le QR fait moins de 40 pixels de côté, ou s'il est trop déformé (rapport des côtés de 3 ou plus).

**Usage par le localisateur** (`LocalisationAR.swift`, `Localisateur.observerRepere`) :

- plusieurs poses du même QR sont combinées (3 poses ou 0,8 s ; médiane du centre, normales à moins de 10° de la moyenne) ; le même QR n'est repris qu'après 2 s ;
- un QR vu à plus de 4 m est ignoré ;
- la normale ne sert que si le panneau est vertical **et** si le plan connaît l'orientation de l'affiche. Le cap se déduit alors tout de suite : écart = orientation de l'affiche − cap de la normale vue par ARKit ;
- **sans orientation (cas actuel des 8 affiches de la fac)**, le QR donne la position seule. Le cap se déduit des premiers mètres de marche.

## Ce que voit la personne

- **Flèches seulement si la position est sûre** (`flechesAutorisees`) et le suivi ARKit normal. Sinon, la consigne dit quoi faire :
  - « Scannez le QR code du panneau le plus proche » (position inconnue ou perdue) ;
  - « Position approximative : marchez quelques pas pour que les flèches s'orientent » ;
  - si la caméra est gênée : « Visez le sol ou les murs : la caméra ne voit pas assez de détails », « Bougez plus lentement », « Gardez le téléphone levé, la caméra se repère » ou « Levez le téléphone devant vous et bougez-le doucement ».
- Chevrons jaunes cernés de marine au sol, tous les 80 cm, du mètre passé aux 20 prochains mètres de l'itinéraire. Ils s'effacent après 13 m. Une onde lumineuse les parcourt (iOS 18 et plus). Pas de chevrons dans un escalier ou un ascenseur.
- Mât de la destination, avec son nom toujours tourné vers la personne. Les passants cachent les flèches (occlusion des personnes d'ARKit, sur les iPhone qui la permettent).
- Mini-plan rond, orienté dans le sens de la marche, avec le cercle d'incertitude du localisateur.
- En haut : l'étape calculée par `src/navigation` (par exemple « Suivez le couloir »), sinon « Suivez les flèches jaunes ». À moins de 5 m de la porte : « Cabine 7213 : la porte est à votre gauche, à 3 m ». À moins de 1,5 m, avec une incertitude de 2 m au plus : « Vous êtes arrivé : la porte de Cabine 7213 est devant vous », avec une vibration.
- En bas, l'état de la position : « Position inconnue », « Position perdue », « Position approximative », « Position trouvée », « Position recalée sur le panneau », « Position recalée sur la porte 7213 », « Caméra perdue : position estimée avec vos pas », « Caméra gênée : position en attente ».
- Une bande en bas : « Voix activée / coupée » et « Plan » (retour à l'écran Naviguer).

**Départ.** Par défaut, l'itinéraire part de « votre voiture ». À la fac, c'est le Garage 3A, à la sortie de l'ascenseur du R+1. L'écran Naviguer passe son propre départ (`depuis`). À la première position sûre à plus de 3 m de l'itinéraire, il est recalculé depuis la position réelle. Ensuite, à chaque écart de plus de 5 m, au plus une fois toutes les 4 s.

## Hypothèses de réglage (à mesurer, pas à citer)

Les réglages du localisateur sont dans `Localisation/README.md` (tableau « Réglages »), tous marqués « hypothèse ». S'y ajoutent pour l'écran : téléphone à 1,35 m du sol tant qu'ARKit n'a pas vu le sol, arrivée à moins de 1,5 m de la porte, côté de la porte annoncé à moins de 5 m.

**Limite constatée en simulation** : avec un QR sans orientation, l'escalier en colimaçon de la fac peut faire converger un moment sur une hypothèse décalée avant que le filtre se corrige (test `testQrSansOrientation`). Le remède est de relever l'orientation des affiches.

**Autre plan que celui des tests** : les simulations tournent sur le relevé CAO de la fac (`navires/FAC/sources/batiment-v2.json`, avec murs). L'app envoie le plan exporté du paquet navire, sans murs. Aucun test ne tourne sur ce plan-là.

## Enregistrer de vraies marches

Cinq touchers rapides sur le titre (« Vers Cabine 7213 »), en moins de 2,5 s, lancent l'enregistrement : une pastille rouge « ● Enregistrement » s'affiche. Cinq touchers de plus l'arrêtent : le fichier `cf-session/1` est écrit dans `Documents/sessions/` et la feuille de partage iOS s'ouvre (AirDrop vers le Mac). Fermer l'écran pendant l'enregistrement écrit aussi le fichier, sans feuille de partage.

Le fichier contient ce que le localisateur a reçu (poses, QR, pas, baromètre, numéros de porte, murs). Sur le Mac, `Rejoueur` le rejoue dans le même code (`PiloteLocalisation`) que l'iPhone : on peut changer un réglage et comparer.

## Ce qui reste à faire à la fac

1. **Relever l'orientation de chaque affiche QR** (direction vers laquelle elle regarde, sur le plan) et la saisir dans `ORIENTATIONS_RELEVEES` de `guidage-ar.tsx`, en degrés : 0 = vers +x (l'est du plan), 90 = vers +y (le sud), −90 = vers le nord. Clé : l'identifiant du repère, complet ou court (`QR-RDC-ENTREE`).
2. **Vérifier la position des affiches** : `x`, `y` des repères sont ceux des nœuds du plan, pas ceux des affiches.
3. **Enregistrer des marches** (garage → cabine 7213 → cabine 8014) et les rejouer sur le Mac.
4. **Vérifier la lecture des numéros de porte** avec les feuilles imprimées.

## Ce qui peut mal tourner à bord

- **Le navire bouge** : ARKit peut dériver ou perdre le suivi. L'écran le dit, cache les flèches, et le localisateur continue avec les pas. Rien n'a été essayé sur un navire.
- **Peu de détails visibles** (couloir uniforme, lumière faible) : l'écran demande de viser le sol ou les murs.
- **La batterie** : caméra et AR consomment. L'écran ne s'ouvre que pour aller quelque part ; il garde l'écran allumé.

## Tester sans iPhone

Le simulateur iOS ne fait pas d'ARKit : l'écran affiche « La réalité augmentée n'est pas disponible sur cet appareil » et « Position inconnue ». Le localisateur se teste sur le Mac : `cd mobile/modules/capteurs-bord/tests-localisation && swift test`.
