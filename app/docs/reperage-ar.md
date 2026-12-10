# Se repérer en réalité augmentée (v2)

Comment l'écran de réalité augmentée sait-il où dessiner les flèches ? Cette page décrit la v2 : ce qui est codé, ce qui est une hypothèse de réglage et ce qui reste à mesurer à la fac. **Aucune précision n'est encore mesurée avec un téléphone** : les seuls chiffres disponibles viennent de trajets simulés (`mobile/modules/capteurs-bord/ios/Localisation/README.md`) et ne se citent pas comme des résultats.

## Où ça tourne

L'app est une vraie app React Native (Expo Router). Il n'y a plus de module web ni de WebView.

| Quoi | Où |
|---|---|
| Écran AR (vue native `GuidageARView`) | `mobile/modules/capteurs-bord/ios/VueGuidageAR.swift` (scène, textes), `GuidageAR.swift` (enveloppe Expo) |
| Localisateur (filtre à particules sur le plan) | `ios/Localisation/` (Swift pur, testé sur le Mac par `tests-localisation/`) |
| Branchement capteurs → localisateur | `ios/LocalisationAR.swift` (ARKit, QR, pas, baromètre, numéros de porte, enregistrement) |
| Route | `mobile/src/app/(onglets)/a-bord/guidage-ar.tsx`, `?vers=<destination>&depuis=<départ>` ; bouton « Réalité augmentée » de l'écran Naviguer (plan de la fac) |
| Itinéraire et consignes d'étape | `mobile/src/navigation/` (`calculerItineraire`, `genererConsignes`, `suivre`) |

## Le principe

ARKit suit très bien la caméra **dans son propre repère**, qui ne sait rien du bâtiment. Le localisateur estime la **transformation** de ce repère vers le plan (rotation, échelle, décalage, étage) avec un filtre à particules : une trajectoire ARKit qui ne doit jamais traverser un mur ne laisse que peu de transformations possibles. Les flèches sont dessinées avec la transformation du groupe d'hypothèses dominant, lissée sur 0,3 s pour éviter les sauts.

Ce qui l'alimente, à chaque image ou à chaque mesure :

1. **Poses ARKit** (`observerPose`), avec l'état du suivi.
2. **QR code « Vous êtes ici »** lu en passant : plusieurs poses du même QR sont moyennées, puis `observerRepere`. Avec l'orientation de l'affiche dans le plan, le cap est connu tout de suite ; **sans elle (cas actuel des plans de la fac), le QR donne la position seule et le cap se déduit des premiers mètres de marche**, comme après un point touché.
3. **Pas et baromètre** (CoreMotion) : repli quand ARKit perd le suivi, et détection d'étage (`DetecteurEtage`), acceptée seulement près d'un escalier ou d'un ascenseur.
4. **Numéros de porte** lus par Vision (mode `.fast`, deux lectures concordantes, raycast ARKit) : **prêt mais désactivé**, car le plan de la fac n'a aucun numéro de porte. Il s'active seul dès que `portes[].numero` est renseigné dans le plan.
5. **Redémarrage d'ARKit** (relocalisation de plus de 3 s) : nouveau repère, puis `reancrer`.

Les murs détectés par ARKit sont enregistrés pour le rejeu mais pas appliqués (méthode encore peu testée).

## Ce que voit la personne

- **Flèches seulement si la position est sûre** (`flechesAutorisees`) et le suivi ARKit normal. Sinon, la consigne dit quoi faire : « Scannez le QR code du panneau le plus proche » (position inconnue ou perdue), « Position approximative : marchez quelques pas pour que les flèches s'orientent ».
- Chevrons jaunes cernés de marine au sol, tous les 80 cm, sur les 20 prochains mètres de l'itinéraire, avec une onde lumineuse (iOS 18 et plus).
- Mât de la destination, avec son nom toujours tourné vers la personne ; les passants cachent les flèches (occlusion des personnes d'ARKit).
- Mini-plan rond, orienté dans le sens de la marche, avec le cercle d'incertitude du localisateur.
- En haut : l'étape (« Tournez à droite », « Montez l'escalier… », calculée par `src/navigation`), puis près de la porte « Cabine 7213 : la porte est à votre gauche, à 3 m », et à l'arrivée « Vous êtes arrivé » avec une vibration.
- En bas : l'état de la position en mots simples (« Position inconnue », « Position approximative », « Position trouvée », « Position recalée sur le panneau », « Caméra perdue : position estimée avec vos pas »).

L'itinéraire part par défaut du hall d'entrée (le « garage » de la démo) ; dès que la position est sûre, il est recalculé depuis la position réelle, puis à chaque écart de plus de 5 m.

## Hypothèses de réglage (à mesurer, pas à citer)

Tous les réglages du localisateur sont dans `Localisation/README.md` (tableau « Réglages »), tous marqués « hypothèse ». S'y ajoutent pour l'écran : hauteur du téléphone de 1,35 m tant qu'ARKit n'a pas vu le sol, arrivée à moins de 1,5 m de la porte, côté de la porte annoncé à moins de 5 m.

**Limite constatée en simulation** : avec un QR sans orientation, le colimaçon de la fac peut faire converger un moment sur une hypothèse décalée avant que le filtre se corrige (test `testQrSansOrientation`). Le remède est de relever l'orientation des affiches.

## Enregistrer de vraies marches

Cinq touchers rapides sur le titre (« Vers Cabine 7213 ») lancent l'enregistrement : une pastille rouge « ● Enregistrement » s'affiche. Cinq touchers de plus l'arrêtent : le fichier `cf-session/1` est écrit dans `Documents/sessions/` et la feuille de partage iOS s'ouvre (AirDrop vers le Mac). Fermer l'écran pendant l'enregistrement écrit aussi le fichier.

Le fichier contient exactement ce que le localisateur a reçu (poses, QR, pas, baromètre, numéros de porte, murs). Sur le Mac, `Rejoueur` le rejoue dans le même code (`PiloteLocalisation`) que l'iPhone : on peut changer un réglage et comparer.

## Ce qui reste à faire à la fac

1. **Relever l'orientation de chaque affiche QR** (direction vers laquelle elle regarde, sur le plan) et la saisir dans `ORIENTATIONS_RELEVEES` de `guidage-ar.tsx`, en degrés (0 = vers l'est du plan, 90 = vers le sud du plan).
2. **Vérifier la position des affiches** : `x`, `y` des repères sont aujourd'hui ceux des nœuds du plan, pas ceux des affiches.
3. **Enregistrer des marches** (garage → cabine 7213 → restaurant) et les rejouer sur le Mac.
4. Si les salles portent un numéro lisible, l'ajouter aux portes du plan (`numero`) : la lecture des numéros s'active.

## Ce qui peut mal tourner à bord

- **Le navire bouge** : ARKit peut dériver ou perdre le suivi. L'écran le dit, cache les flèches, et le localisateur continue avec les pas. À tester sur un vrai navire avant de promettre quoi que ce soit.
- **Peu de détails visibles** (couloir uniforme, lumière faible) : l'écran demande de viser le sol ou les murs.
- **La batterie** : caméra et AR consomment ; l'écran ne s'ouvre que pour aller quelque part.

## Tester sans iPhone

Le simulateur iOS ne fait pas d'ARKit : l'écran s'ouvre et affiche « La réalité augmentée n'est pas disponible sur cet appareil » et « Position inconnue ». Le localisateur se teste sur le Mac : `cd mobile/modules/capteurs-bord/tests-localisation && swift test`.
