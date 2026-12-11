# Contrat du pont entre l'app mobile et le module web

> **État au 10/12 au soir.** La WebView et le module web `front-3d/` sont retirés : l'app mobile est entièrement native (voir [plan-app-mobile.md](plan-app-mobile.md) et [reperage-ar.md](reperage-ar.md)). Ce document reste la référence pour **le format des QR codes de bord** (`cfnav://…`) et **les messages du module natif `capteurs-bord`**, que le code mobile cite encore. Les mentions de la WebView sont historiques.

Le module web (`front-3d/`) s'affiche dans la WebView de l'app mobile. L'app mobile lit les capteurs du téléphone et les lui transmet. C'est le contrat qu'une app React Native existante devrait respecter pour accueillir le module : une WebView, un module natif de capteurs et une trentaine de lignes de relais (voir `mobile/App.tsx`).

Source de vérité côté code : [`front-3d/src/pont/messages.ts`](../front-3d/src/pont/messages.ts). Toute modification se fait des deux côtés.

## Transport

- **App vers web** : `webView.injectJavaScript("window.cfNavPont.recevoir(<JSON>);true;")`. Le JSON est un message ou un tableau de messages. Le module natif regroupe les mesures par lots, 20 fois par seconde au plus.
- **Web vers app** : `window.ReactNativeWebView.postMessage(<JSON>)`, reçu par `onMessage` de la WebView.
- Dans un navigateur ordinaire, il n'y a pas d'hôte : le module utilise les capteurs du navigateur (pas et cap seulement) ou une position placée à la main.

## Repères et unités

- **Temps** (`ts`) : millisecondes depuis le démarrage du téléphone (même horloge pour tous les capteurs).
- **Repère « capteurs »** : plan horizontal, angles en radians dans le sens trigonométrique vu de dessus. Son orientation est arbitraire, fixée au démarrage des capteurs (pas de boussole : l'acier d'un navire la fausse). Le module web calcule lui-même l'orientation par rapport au plan.
- **Plan** : mètres, x vers l'est (ou l'avant du navire), y vers le sud (ou tribord), format `cf-plan/2`, que l'app tire du modèle `cf-navire/1` du navire (`mobile/src/navigation/adaptateur.ts`) ; exemple de plan : le relevé de la fac, `navires/FAC/sources/batiment-v2.json`.

## Messages de l'app vers le web

| `t` | Champs | Fréquence | Source iOS |
|---|---|---|---|
| `bonjour` | `hote`, `version`, `capacites[]` | à l'ouverture | |
| `pas` | `ts`, `cap` (rad), `longueur` (m) | à chaque pas | CoreMotion 100 Hz, détection de pics, foulée de Weinberg étalonnée par CMPedometer |
| `cap` | `ts`, `cap` (rad) | 15 Hz | CoreMotion `xArbitraryCorrectedZVertical` |
| `deplacement` | `ts`, `du`, `dv`, `dz` (m) | ≈ 10 Hz | ARKit (odométrie visuelle-inertielle), ramenée dans le repère capteurs |
| `altitude` | `ts`, `relative` (m), `source` (`barometre` ou `ar`), `pression` (hPa) | ≈ 1 Hz (baromètre), 2 Hz (ARKit) | CMAltimeter, ARKit |
| `qr` | `ts`, `contenu`, `pose` (facultatif) | à la lecture (le même QR au plus toutes les 5 s) | Vision sur les images d'ARKit, lu en passant ou en visant ; `pose` : voir « QR codes » |
| `suivi-ar` | `etat` (`normal`, `limite`, `indisponible`), `raison` | au changement | ARKit |
| `foulee` | `longueur` (m) | au fil de la marche | CMPedometer (foulée apprise par le système) |
| `foule` | `ts`, `appareils[{id, rssi, zone}]` | 0,5 Hz | CoreBluetooth (voir « Affluence ») |
| `balises` | `ts`, `balises[{major, minor, rssi, distance}]` | 1 Hz | CoreLocation (iBeacon) |
| `position-ar` | `x`, `y` (m, plan), `niveau`, `cap` (rad, facultatif), `precision` (m), `precisionCap` (degrés), `source` (`qr`, `estime`, `aucun`), `fleches` (booléen), `repere` (facultatif) | 10 Hz, écran AR ouvert | Écran de guidage AR (ARKit + RealityKit) |
| `ar-ferme` | | à la fermeture de l'écran AR | |
| `erreur` | `message` | | |

Valeurs de `capacites` : `pas`, `cap`, `altimetre`, `ar`, `qr`, `ar-guidage`, `foule`, `balises`, `haptique`, `voix`. `ar-guidage` : l'hôte sait ouvrir l'écran de guidage en réalité augmentée.

## Messages du web vers l'app

| `t` | Champs | Effet |
|---|---|---|
| `pret` | `version` | le module est chargé ; l'app répond `bonjour` |
| `demarrer` | `ar`, `foule`, `balises` | démarre les capteurs (ARKit seulement si `ar`) |
| `arreter` | | coupe tous les capteurs |
| `scanner-qr` | | ouvre la caméra pour viser un QR code |
| `zone` | `zone` (identifiant d'espace) | zone annoncée par Bluetooth pour l'affluence |
| `haptique` | `style` (`virage`, `arrivee`, `etage`, `qr`) | vibration |
| `parler` | `texte` | consigne vocale (fr-FR) |
| `ouvrir-ar` | `donnees` : `destination`, `trace[{niveau, points}]`, `reperes[]`, `niveaux[]`, `espaces[]`, `manhattan` | ouvre l'écran de guidage en réalité augmentée (capacité `ar-guidage`) ; s'il est déjà ouvert, remplace seulement le tracé (itinéraire recalculé) |
| `estimation` | `x`, `y`, `niveau`, `rayon` (m), `phi`, `dispersionPhi` (rad ou null), `certitudeNiveau` | estimation du filtre, 4 Hz pendant l'AR : sert de départ et de correction douce |
| `consigne` | `type`, `distance`, `texte`, `meta` | consigne affichée en haut de l'écran AR |
| `fermer-ar` | | ferme l'écran AR |

Le fonctionnement de l'écran AR (calage, recalage par QR, murs et estimation) est décrit dans [reperage-ar.md](reperage-ar.md).

## QR codes

Le contenu d'un QR code est une URL `cfnav://<plan>/repere/<id>` (exemple : `cfnav://fac-demo/repere/QR-R1-ESC-A`). Le module retrouve le repère dans le plan par son contenu ou par son identifiant. À bord, les QR codes « SCAN & GO » existants pourraient porter cette information.

**Pose.** Quand la caméra voit le QR assez net, l'hôte calcule où elle se trouve par rapport au panneau et l'envoie dans `pose`, pour un QR de 1 m de côté : `devant` (distance le long de la normale du panneau), `lateral` (vers la droite d'une personne qui regarde le panneau), `hauteur` (du centre du QR au-dessus de la caméra), `angle` (cap de la caméra moins le cap « face au panneau », rad, positif vers la droite). Le module multiplie les longueurs par la taille imprimée du repère (`taille`, m) ; avec l'orientation du panneau (`orientation`), il en déduit la position et le cap de la caméra sur le plan (`front-3d/src/moteur/guidage-ar.ts`).

## Affluence (Bluetooth)

Seuls les téléphones où le module est ouvert y participent. Chacun annonce un service commun et la zone où il se trouve, sans aucune donnée personnelle. iOS ne donne ni adresse MAC ni identifiant stable, rien n'est stocké, et seuls des comptes par zone sont affichés. Le cadre CNIL sur le comptage par Bluetooth est résumé dans [recherche/capteurs-reperage.md](recherche/capteurs-reperage.md).
