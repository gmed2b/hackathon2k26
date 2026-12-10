# Se repérer en réalité augmentée

Comment l'écran de réalité augmentée sait-il où dessiner les flèches ? Cette page répond, et décrit ce qui est codé, ce qui est une hypothèse de réglage et ce qui reste à mesurer à la fac.

## La bonne vue au bon moment

| Moment | Vue | Où elle tourne |
|---|---|---|
| Ouverture de l'app | Le navire en 3D, ponts écartés : où sont les restaurants, les bars, les garages, sa cabine, et le pont où l'on est | Module web (WebView), Three.js |
| Choix d'une destination | Le plan de l'étage, l'itinéraire, le temps de marche | Module web |
| « Y aller en réalité augmentée » | La caméra, des chevrons jaunes au sol, le panneau de la destination, un mini-plan en bas | **Écran natif de l'app hôte** (ARKit + RealityKit) |
| Retour au plan | Le plan, avec la position précise que l'AR vient de mesurer | Module web |

Le défi demande un module affiché **dans une WebView** de l'app existante (`docs/defi.md`). On le respecte : tout le produit (3D, plan, itinéraire, consignes) reste dans le module web. La réalité augmentée est un écran natif que l'app hôte ouvre à la demande du module, par un message du [pont](contrat-pont-natif.md). Une WebView ne peut pas faire d'AR précise sur iPhone : WebXR n'existe pas dans Safari ni dans WKWebView.

## La réponse courte

ARKit sait très bien où est la caméra **dans son propre repère** : il se déplace de quelques centimètres quand on se déplace de quelques centimètres. Mais ce repère part d'un point quelconque, avec une orientation quelconque : il ne sait rien du navire.

Il faut donc un **calage** : la rotation et la translation qui font passer du repère d'ARKit au plan du navire. Une fois calé, tout se convertit dans les deux sens :

- **plan → AR** : l'itinéraire, qui est en mètres sur le plan, devient des chevrons posés au sol dans la vue caméra ;
- **AR → plan** : la position de la caméra devient un point sur le plan, envoyé au module web dix fois par seconde (message `position-ar`). Le point bouge sur la carte et les consignes (« Dans 5 m, prenez l'ascenseur ») se calculent sur cette position.

Donc oui : **le plan 2D est la référence**, et **on met à jour les coordonnées en continu**, dans les deux sens.

## D'où vient le calage

Trois sources, de la plus sûre à la moins sûre. Chacune arrive avec son incertitude, et on les mélange comme un filtre de Kalman réduit à deux nombres (incertitude de position, incertitude de cap). Code : `mobile/modules/capteurs-bord/ios/GuidageAR.swift` et `Calage.swift`.

1. **Un QR code « Vous êtes ici » vu par la caméra.**
   - Vision lit le QR et ses quatre coins dans l'image.
   - Avec les paramètres internes de la caméra (donnés par ARKit), les coins donnent la **pose** du panneau : où est son centre, dans quelle direction il regarde (`PoseQr.swift`, homographie).
   - Avec la taille imprimée du QR (champ `taille` du repère), on obtient la position au centimètre près.
   - Avec l'orientation du panneau sur le plan (champ `orientation`), on obtient aussi le cap.
   - Pas besoin de viser : la lecture se fait en passant, plusieurs fois par seconde.
   - Chaque nouveau panneau recale tout, ce qui annule la dérive accumulée.
2. **Les murs détectés par ARKit.**
   - Un navire est à angles droits : les coursives suivent l'axe du navire ou le coupent.
   - Le module web calcule l'orientation dominante des murs du plan (`orientationMurs`).
   - Chaque mur vertical qu'ARKit détecte doit donc faire un multiple de 90° avec elle. L'écart mesuré corrige la dérive du cap, sans aucun panneau.
   - Ce recalage ne s'applique que si le cap est déjà connu à 20° près ; sinon il risquerait de se tromper d'un quart de tour.
3. **L'estimation du module web.**
   - Le filtre à particules du module (pas, odométrie, baromètre, murs du plan) continue de tourner pendant l'AR.
   - Il envoie son estimation quatre fois par seconde (message `estimation`).
   - Elle sert à démarrer sans QR code, avec une position approximative, et à corriger en douceur.
   - Juste après un QR code, une estimation trop différente est ignorée : c'est elle qui se trompe.

Le sol détecté par ARKit donne la hauteur du téléphone. La hauteur d'ARKit donne l'étage : un escalier fait monter la caméra de la hauteur d'un étage.

## Ce que voit la personne

- Tant que la position ou le cap sont trop incertains, **pas de flèches** : un message dit quoi faire (« Marchez quelques pas, ou visez un QR code, pour orienter les flèches »). Afficher des flèches fausses serait pire que de ne rien afficher.
- Une fois calé : des **chevrons jaunes cernés de marine** tous les 80 cm au sol. Seuls les 22 prochains mètres sont dessinés, avec une onde lumineuse qui avance dans le sens de la marche (iOS 18 et plus).
- **La destination** : un mât surmonté d'un panneau à son nom, toujours tourné vers la personne.
- **Les passagers** qui passent devant cachent les flèches, comme dans la réalité : c'est l'occlusion des personnes d'ARKit, sur les iPhone qui la permettent.
- **Un mini-plan rond**, orienté dans le sens de la marche, avec le cercle d'incertitude.
- **En haut**, la consigne du module web. **En bas**, ce qu'on sait de sa position, en mots simples (« Position précise grâce au QR code (± 1 m) »).

## Hypothèses de réglage (à mesurer, pas à citer)

Ces valeurs règlent le calcul. Elles ne sont pas mesurées, et aucune ne doit apparaître dans le pitch comme un résultat.

| Réglage | Valeur dans le code | Où |
|---|---|---|
| Dérive de l'odométrie ARKit | 2 cm par mètre parcouru, 0,2° de cap par mètre | `GuidageAR.swift`, `miseAJour` |
| Erreur de position d'un QR vu par la caméra | 5 cm + 4 cm par mètre de distance | `GuidageAR.swift`, `recevoirQr` |
| Erreur de cap d'un panneau d'orientation connue | 3° | idem |
| Distance maximale pour se servir d'un QR | 4 m | idem |
| Hauteur du téléphone avant de voir le sol | 1,35 m | `hauteurYeux` |

Seul fait établi : les QR de la fac font **12,5 cm de côté** sans la marge blanche, à condition d'imprimer à 100 % (calcul dans `data/outils/releve_fac.py`).

## Ce qui reste à faire à la fac

1. **Relever où est vraiment chaque affiche.** Pour une pose au centimètre, `x` et `y` du repère doivent être la position de l'affiche sur le mur, pas celle du palier. Aujourd'hui, ce sont les positions des nœuds du plan.
2. **Relever l'orientation de chaque affiche** : la direction vers laquelle elle regarde, en radians sur le plan (0 = vers l'est, π/2 = vers le sud). Avec elle, le cap est connu dès le premier QR. Sans elle, il faut marcher quelques pas, ou que les murs prennent le relais.
3. **Mesurer** avec le protocole de [prototype-reperage.md](prototype-reperage.md) : écart en mètres à chaque point de passage, avec et sans AR.

## Ce qui peut mal tourner à bord

- **Le navire bouge.** ARKit fusionne la caméra (qui voit un décor immobile par rapport au navire) et l'accéléromètre (qui sent la houle). Quand les deux ne sont pas d'accord, le suivi peut dériver ou se perdre. Microsoft a dû créer un mode spécial « plateforme mobile » pour HoloLens sur les navires (voir [recherche/techno-ar-ia-integration.md](recherche/techno-ar-ia-integration.md)).
  - Parade 1 : recaler à chaque QR et à chaque mur.
  - Parade 2 : quand le suivi est limité, l'écran le dit et cache les flèches. Le module web continue avec les pas et le baromètre.
  - **À tester sur un vrai navire avant de promettre quoi que ce soit.**
- **Peu de détails visibles** (couloir uniforme, lumière faible) : ARKit le signale, l'écran demande de viser le sol ou les murs.
- **La batterie** : caméra et AR consomment. L'AR ne s'ouvre que pour aller quelque part, puis on revient au plan.

## L'accueil 3D et la démonstration à la fac

L'accueil montre le vrai Mega Serena (`data/navire/mega-serena-accueil.glb`, tiré du modèle de `design/modele-3d`) et ses 28 lieux relevés sur les captures de l'app officielle, convertis en mètres. Ces emplacements sont approximatifs (écart de l'ordre de 2 à 3 m entre les sources) : l'épingle et la mention en bas de l'écran le disent.

On ne peut marcher qu'à la fac. Chaque lieu du navire qui a une doublure à la fac y mène (`front-3d/src/plan/demo-navire.ts`, marqué « démonstration ») : Dolce Vita → amphithéâtre, Lido Beach Bar → grande salle R+2, toilettes → toilettes du RDC, garage Hippocampe → entrée, cabine 7213 → salle du conseil. L'étage de la fac où l'on est s'affiche comme un pont (RDC → pont 3, R+1 → pont 7, R+2 → pont 8), avec la mention « démonstration ». Un lieu sans doublure s'affiche sans bouton de guidage.

Toucher « Y aller en réalité augmentée » avant d'être situé lance d'abord le scan d'un QR code ; l'écran AR s'ouvre dès que l'itinéraire est calculé. Si l'itinéraire est recalculé pendant l'AR (nouveau QR code, détour), le module renvoie le tracé et l'écran AR le remplace sans se fermer.

## Tester sans iPhone

`front-3d/outils/hote-simule.html` joue l'app hôte autour du module web dans un navigateur (`npm run dev`, puis `http://localhost:5180/outils/hote-simule.html`). Il montre les messages échangés et peut envoyer une position AR **simulée** : on vérifie le contrat sans caméra. Le simulateur iOS ne fait pas d'ARKit : l'écran AR y affiche « La réalité augmentée n'est pas disponible ».
