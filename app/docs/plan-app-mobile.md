# Plan : l'app mobile « À bord » (v2)

> Décision du capitaine, 10/12/2026. Ce document remplace l'approche « WebView mince » de la v1 (WebView + module web `front-3d/`, retirés du dépôt le 10/12 au soir ; voir l'historique git) pour la partie mobile. Les points marqués *(à confirmer)* attendent la veille [recherche/localisation-etat-de-l-art.md](recherche/localisation-etat-de-l-art.md) ou une mesure à la fac.

## 1. Deux produits, deux moments

| | Partie web (`front/`) | App mobile (`mobile/`) |
|---|---|---|
| Quand | Avant le départ, au check-in (J-7) | Une fois au port, au garage, à bord |
| Quoi | Choisir sa cabine sur le plan | Carte d'embarquement, mémo parking, explorer le navire, se faire guider |
| Où elle vit | Dans le parcours de réservation GWT, par une API REST | Dans l'app React Native de la compagnie : de **vrais écrans natifs** |
| Réseau | En ligne | **Hors ligne d'abord** |

**Pourquoi des écrans natifs et non une WebView.** L'app de Corsica Ferries est en React Native. Livrer des écrans React Native, plus un module natif, c'est livrer du code qu'elle intègre tel quel (même langage, même navigation, même design). Une WebView ne peut pas faire de réalité augmentée sur iPhone : WebXR n'existe pas dans WKWebView. Elle doublerait aussi le rendu 3D, et elle se sentirait étrangère dans l'app. Le texte du défi parle de WebView ([defi.md](defi.md)). À l'oral, on dit pourquoi on va plus loin : *un paquet React Native s'intègre mieux qu'une page web dans une app React Native*.

## 2. L'app : écrans

On reprend l'app officielle, en plus simple (captures : [fournis/app-officielle/](fournis/app-officielle/)) :
- **les 5 onglets** : Ma traversée, Réservation, Mon compte, À bord, Notifications ;
- **l'écran Menu**.

Tout se joue dans **Ma traversée** et **À bord**.

- **Ma traversée** : la carte d'embarquement, disponible sans réseau.
- **À bord**, un hub de gros boutons, avec une carte de contexte en haut (« Votre voiture : pont 3, zone A Poisson · Votre cabine : 7233 ») :
  - **Explorer le navire** : vue éclatée 3D, puis plan pont par pont (§3) ;
  - **Aller à ma cabine**, **Retrouver ma voiture**, **Que faire à bord** (restaurants, bars, boutique, enfants, pont extérieur, toilettes, chenil, information) : chacun ouvre la navigation (§4) ;
  - **Mémo parking** : on choisit son pont et sa zone sur de grosses tuiles qui reprennent la signalétique (couleur et pictogramme), photo et note facultatives. Le matin, une notification : « Débarquement dans 30 min : votre voiture est au pont 3, zone A, escalier bleu » ;
  - **Scanner un QR code** : le panneau « SCAN & GO » situe la personne et ouvre la carte à l'endroit où elle est ;
  - **Ouvrir ma cabine** : l'entrée existe déjà dans l'app officielle, on la garde.

## 3. Explorer le navire : une seule scène, trois façons de la regarder

Un seul modèle 3D, avec la caméra animée entre trois vues, comme le passage plan / satellite / 3D d'Apple Plans :

| Vue | Ce qu'on voit | Geste |
|---|---|---|
| **Éclatée** (accueil) | Les ponts écartés et inclinés, des pictogrammes au-dessus des lieux, « Vous êtes ici », sa cabine, sa voiture | Toucher un pont l'ouvre |
| **Pont** | Le pont choisi vu de dessus (2D), les autres s'effacent ; les étiquettes apparaissent selon le zoom ; sélecteur de pont sur le côté | Glisser d'un pont à l'autre avec le sélecteur |
| **Lieu** | Fiche du lieu en bas d'écran (horaires, pont, distance), bouton « Y aller » | « Y aller » lance §4 |

**Gestes de carte, pas d'orbite centrée** : c'est le défaut de la v1, on ne voyait pas les extrémités du navire.
- **Glisser** déplace la vue partout, jusqu'aux bornes du navire.
- **Pincer** zoome vers les doigts, pas vers le centre.
- **Deux doigts** font tourner et incliner la vue.
- **Double tap** zoome sur l'endroit touché.
- Un bouton **« Recentrer »** ramène sur soi.
- Les étiquettes sont des vues React Native placées par projection des points 3D : elles restent nettes, accessibles à VoiceOver et cliquables.

Technique de rendu, décidée le 10/12 après la veille (§8 de [localisation-etat-de-l-art.md](recherche/localisation-etat-de-l-art.md)) : **three.js sur WebGPU natif** (`react-native-wgpu` + `WebGPURenderer`), sans WebView. Les gestes de carte sont écrits à la main avec react-native-gesture-handler. La veille conseillait de garder la WebView pour le hackathon ; on ne la suit pas, l'app reste native. Écartés :
- Filament : ne compile pas avec React Native 0.88 ;
- React Three Fiber natif : en transition, gestes bogués.

Repli : une vue 2D pure (react-native-svg ou Skia) si WebGPU échoue sur l'appareil.

## 4. Se faire guider : plan A, B, C

Le même itinéraire (graphe de circulation, mode PMR = ascenseurs seulement) alimente trois modes. L'app passe d'un mode à l'autre toute seule quand elle détecte une panne, et le dit.

| Mode | Quand | Ce que voit la personne |
|---|---|---|
| **A. Réalité augmentée** | iPhone compatible, caméra autorisée, suivi ARKit « normal » | Chevrons au sol, panneau de destination, mini-plan, consigne en haut ; « La 7233 est la 3e porte à gauche » |
| **B. Plan qui suit** | Pas d'AR, suivi perdu, ou la personne baisse le téléphone | Plan du pont orienté dans le sens de la marche, point bleu **accroché aux couloirs**, consigne et distance |
| **C. Pas à pas** | Pas de capteurs fiables, ou par choix (accessibilité, batterie) | Une étape par écran : photo du repère, pictogramme, couleur de l'escalier, texte court. « Prenez l'escalier bleu », « Montez au pont 7 », « Tournez à droite », « Longez le couloir 20 m ». Bouton « Étape suivante » ; un QR scanné au palier valide l'étape tout seul |

Pour l'accessibilité :
- guidage vocal (expo-speech) et vibration à chaque virage ;
- VoiceOver sur chaque étape ;
- itinéraire PMR ;
- textes agrandissables ;
- une seule consigne à la fois ;
- aucune information portée par la seule couleur : on écrit « bleu (hippocampe) ».

## 5. Se localiser : la v2

### Pourquoi la v1 échouait (constaté dans `front-3d/src/moteur/filtre.ts`)
1. **Traverser un mur était seulement pénalisé** : le poids était divisé par 33, l'hypothèse n'était pas éliminée.
2. **La position affichée était la moyenne du nuage.** Quand le nuage hésite entre deux couloirs, la moyenne tombe dans le mur qui les sépare.
3. **Le moteur principal était la marche** (pas et cap gyroscope), qui dérive de plusieurs mètres en quelques dizaines de pas.
4. **Le plan de la fac était faux** : un mur mal placé élimine la bonne hypothèse.

### Le principe v2 *(détails à confirmer par la veille)*
- **ARKit mesure le déplacement au centimètre** (odométrie visuelle et inertielle) : c'est la source principale. La marche ne sert plus que de secours.
- **Le problème devient « où est le repère d'ARKit sur le plan ? »** : un décalage x, y, une rotation et un étage. On l'estime au lieu d'estimer la position point par point. Une trajectoire ARKit de 20 m, qui tourne dans des couloirs et ne doit **jamais** traverser un mur, ne laisse presque qu'un seul calage possible. C'est du *map matching*, comme le GPS d'une voiture accroché aux routes.
- **Les recalages absolus** l'affinent :
  - le panneau « Vous êtes ici » détecté comme image connue, ce qui donne une pose complète d'un coup ;
  - le QR code ;
  - **le numéro de cabine lu sur la porte** : il lève l'ambiguïté des coursives identiques ;
  - les murs vus par ARKit, comparés aux murs du plan ;
  - piste « IA » : la reconnaissance visuelle du lieu sur l'appareil, sans réseau. C'est le principe de Google Live View.
- **L'étage** vient du baromètre et de la hauteur d'ARKit. Il ne peut changer qu'à un escalier ou à un ascenseur.
- **Affichage** :
  - le point est **accroché au praticable**, jamais dans un mur ;
  - un cercle d'incertitude l'entoure ;
  - si l'incertitude est trop grande, on n'affiche pas de flèches en AR, on dit quoi faire.
- **Point de départ** :
  - au garage, la zone choisie dans le mémo parking, ou le QR du pilier ;
  - ailleurs, le premier panneau ou numéro de porte vu ;
  - en dernier recours, « Touchez l'endroit où vous êtes ».
- **Arrivée et dépassement** :
  - on mesure la progression le long de l'itinéraire ;
  - « Arrivé » quand on est à moins de 1,5 m de la porte, avec une incertitude assez faible ;
  - le côté de la porte (gauche ou droite) se calcule à partir du cap ;
  - « Vous avez dépassé la 7233, faites demi-tour » quand on la passe de plus de 3 m ;
  - la lecture du numéro sur la porte confirme l'arrivée.

## 6. Hors ligne et données

```
Plan général / CAO / relevé RoomPlan
        │  (outil d'ingestion, une fois par navire)
        ▼
 cf-plan/2 (JSON) : niveaux, espaces (polygones), murs, portes, graphe, repères (QR, panneaux : position + orientation + image), lieux
        │  back (FastAPI) : /reservation/{id}/paquet, ETag
        ▼
 Téléphone : SQLite (expo-sqlite) pour les données + fichiers (GLB, images des panneaux, photos des étapes)
```

- **Téléchargement** :
  - à la réservation et au check-in ;
  - à nouveau la veille (tâche de fond) ;
  - une dernière fois sur le Wi-Fi du port ou du navire s'il y en a un.
  - L'`ETag` évite de retélécharger ce qui n'a pas changé.
  - Un paquet de démonstration est aussi embarqué dans l'app.
- **Sur le téléphone** :
  - la carte d'embarquement, la réservation, le mémo parking et le paquet du navire sont dans SQLite ;
  - « Dans quel espace suis-je ? » se résout par un point-dans-polygone, après un filtre par boîte englobante ;
  - les itinéraires se calculent sur l'appareil (Dijkstra/A* sur le graphe).
- **Un navire = un paquet** au même format pour toute la flotte. Le bâtiment de la fac est un « navire » comme un autre.
- **Ajouts au contrat d'API** à proposer au L3 (on ne touche pas `back/`) : les champs `murs`, `portes`, `reperes[].orientation` et `reperes[].image` dans le paquet.

## 7. Le bâtiment de la fac (le « navire » de la démo)

Il est refait proprement :
- les photos des plans d'évacuation sont redressées ;
- les murs, portes, pièces et escaliers sont redessinés dans CADCraft, exportés en DXF puis convertis par script en `cf-plan/2` ;
- le graphe est généré automatiquement et vérifié : aucune liaison ne traverse un mur ;
- le 3D est extrudé depuis ce plan, et non modélisé à la main.

Fichiers : `data/fac/cao/`, `navires/FAC/sources/batiment-v2.json`.

**Échelle : approximation, sans relevé sur place** (décision du 10/12). Elle se déduit des largeurs normalisées des portes d'ERP :
- 0,90 m pour une porte simple, 1,40 m pour une double porte, 1,80 m pour trois unités de passage ;
- recoupées par le giron des escaliers, environ 28 cm.

Un seul paramètre la porte (`METRES_PAR_PIXEL`). Les cotes estimées sont dessinées dans CADCraft.

**Parcours de démo** :
- **garage** : le hall d'entrée du RDC, près du panneau « Vous êtes ici » ;
- **cabine** : la salle nord-ouest du R+1, celle avec les tables ;
- **restaurant** : l'amphithéâtre du RDC.

Tout sera ouvert, l'ascenseur aussi.

Ce qu'on sait du bâtiment :
- l'escalier en colimaçon près des toilettes monte toute la hauteur de l'amphi jusqu'au R+1 ;
- le grand escalier est extérieur, hors parcours ;
- l'escalier nord relie le R+1 au R+2, un étage à plusieurs niveaux.

## 8. Rétroplanning

Les lots d'une même vague se font en parallèle (un agent par lot, chacun dans son dossier).

| Vague | Lot | Dossier | Dépend de |
|---|---|---|---|
| **1 (en cours)** | L1. App native : onglets, carte d'embarquement, hub À bord, mémo parking, SQLite + paquet hors ligne | `mobile/` | — |
| | L2. Veille localisation et rendu 3D React Native | `docs/recherche/` | — |
| | L3. Relevé CAO de la fac → `cf-plan/2` + GLB | `data/` | cotes sur place (échelle) |
| **2** | L4. Explorer le navire : vue éclatée / pont / lieu, gestes de carte | `mobile/src/explorer/` | L1, L2 |
| | L5. Itinéraire et consignes (A*, PMR, texte des étapes, arrivée et dépassement) en TypeScript partagé | `mobile/src/navigation/` | L1, L3 |
| | L6. Moteur de localisation v2 en Swift (calage ARKit → plan, contraintes de murs, recalages) | `mobile/modules/capteurs-bord/` | L2, L3 |
| **3** | L7. Écran AR (chevrons, panneau, mini-plan) branché sur L5 et L6 ; modes B et C | `mobile/` | L4, L5, L6 |
| | L8. Mesures à la fac : protocole, chiffres réels | `docs/` | L7 sur un iPhone |
| **4** | L9. Vidéo de démo garage → cabine → restaurant → voiture, filmée à la fac ; pitch | — | L8 |

Gel des fonctionnalités : *(heure à fixer avec le capitaine)*. Après ce gel, on ne fait plus que des corrections et la vidéo.

## 9. Risques et parades

| Risque | Parade |
|---|---|
| ARKit décroche (mouvement du navire, couloir sans texture) | Passage automatique au mode B puis C ; recalage au prochain QR ou numéro de porte |
| Coursives identiques : mauvais calage | Lecture des numéros de cabine ; contrainte des murs sur toute la trajectoire, pas sur un seul point |
| 3D trop lourde sur un vieux téléphone | Vue 2D pure de repli, modèle allégé |
| Construction iOS longue ou cassée la veille de la démo | Build de démo figé tôt sur l'iPhone ; vidéo enregistrée en secours |
| Cotes de la fac fausses | Échelle isolée dans un seul paramètre ; vérification par RoomPlan ou au mètre |
