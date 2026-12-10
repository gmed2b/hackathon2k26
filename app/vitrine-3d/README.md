# Vitrine 3D du Mega Serena

Le Mega Serena en mer, en 3D : ciel, mer animée qui reflète le navire, léger roulis, écume à l'étrave, sillage, fumée à la cheminée, quatre vues prédéfinies et une ambiance « coucher de soleil ».

Three.js avec Vite, en modules ES, sans framework.

> Maquette non officielle. Le navire est la maquette 3D de l'équipe (`app/data/navire/mega-serena-accueil.glb`), reconstituée d'après le plan général. L'inscription « corsica ferries · sardinia ferries » et la tête de Maure sont ajoutées avec l'accord de l'équipe : la tête est un dessin simplifié, pas le fichier officiel du logo, et la police est une serif du système.

## Installation et lancement

```bash
cd app/vitrine-3d
npm install
npm run dev       # http://localhost:5183 (aussi accessible sur le réseau local)
npm run build     # version de production dans dist/
npm run preview   # sert dist/ sur http://localhost:4183
```

Node 20 ou plus récent.

## Fichiers

| Fichier | Rôle |
|---|---|
| `index.html` | Page : titre, fiche du navire, boutons, écran de chargement |
| `style.css` | Interface : panneaux translucides, version mobile, focus visible |
| `main.js` | Point d'entrée : rendu, boucle d'animation, redimensionnement, libération des ressources |
| `parametres.js` | **Tous les réglages faciles à modifier** (voir plus bas) |
| `scene/environnement.js` | Ciel, soleil avec ombres douces, lumière d'ambiance, carte d'environnement, transition jour ↔ coucher |
| `scene/mer.js` | Mer animée (objet `Water` de three) avec une texture de vagues générée dans le code |
| `scene/navire.js` | Chargement du GLB, centrage et mise à l'échelle automatiques, correction des matériaux |
| `scene/effets.js` | Écume, sillage et fumée (particules) |
| `scene/camera.js` | OrbitControls bornés et vues prédéfinies avec transitions |
| `scene/interface.js` | Fiche du navire, boutons, plein écran, chargement et erreurs |

## D'où viennent les données

- **Le navire** : `app/data/navire/mega-serena-accueil.glb`, la maquette de l'équipe (≈ 745 Ko, compressée meshopt), lue sur place, sans copie.
- **La fiche** (longueur, largeur, passagers, véhicules, cabines, lignes, histoire) : `app/back/data/reel/navire.json`, les données sourcées de l'équipe back. Rien n'est recopié à la main.
- **Les couleurs et les marquages** : mesurés sur deux photos du navire (coque, bandes, cheminée, emplacement de chaque mot de l'inscription, mer, ciel), puis éclaircis pour compenser l'ombre des photos. Les photos ne sont pas dans le dépôt.
- **Les hauteurs des bandes de la coque** (jaune jusqu'à 10,4 m au-dessus de la flottaison, filet bleu marine, bande rouge) : mesurées sur la photo, à environ 10 pixels par mètre.

## Écarts avec la demande initiale

- **Pas de fichier HDRI** : la carte d'environnement est calculée à partir du ciel de three. Elle suit le passage au coucher de soleil, sans fichier à télécharger. Pour un HDRI, chargez-le avec `HDRLoader` et affectez-le à `scene.environment` dans `scene/environnement.js`.
- **Draco** : la maquette de l'équipe est compressée en meshopt, et non en Draco. Les deux sont gérés : le décodeur Draco de three est inclus au build et téléchargé seulement si un fichier en a besoin.
- **Inscription et tête de Maure** : dessinées dans le code (`app/front/src/three/marquages.ts`, partagé avec le choix de cabine) et placées d'après les photos. Elles sont peintes directement sur la coque et sur la cheminée, sans décalque qui flotterait. Pour utiliser le fichier officiel du logo, remplacez `dessinerTeteDeMaure`.
- **Mouvement du navire** : le navire reste en place ; l'eau, l'écume et la fumée filent vers l'arrière à environ 8 nœuds. C'est un réglage d'ambiance, pas une donnée réelle.
- **60 images/s sur mobile** : la version mobile est allégée (ombres 1024, reflet 512, moins de particules, densité de pixels ≤ 2). Ce n'est pas encore mesuré sur un vrai téléphone.

## Autre modèle

Déposez le fichier dans `public/models/` (par exemple `public/models/mega_serena.glb`), puis dans `parametres.js` :

```js
modele: { url: '/models/mega_serena.glb', rotationDeg: 0, ... }
```

Le modèle est centré et ramené à la longueur réelle du navire. Si sa proue ne pointe pas vers +X, réglez `rotationDeg`. Les corrections de couleur de la coque et de la cheminée utilisent le repère de la maquette de l'équipe : mettez `coque.corriger` et `cheminee.corriger` à `false` pour un autre modèle.

## Accessibilité et confort

- Tous les contrôles sont des boutons utilisables au clavier, avec un focus visible et un état `aria-pressed`.
- La barre de chargement est annoncée (`role="progressbar"`).
- Avec « Réduire les animations » activé dans le système, il n'y a ni roulis, ni tangage, ni transition de caméra.
- L'animation s'arrête quand l'onglet est masqué.

## Paramètres faciles à modifier (`parametres.js`)

| Paramètre | Effet | Valeur |
|---|---|---|
| `modele.url` | Fichier du modèle (`null` = maquette de l'équipe) | `null` |
| `modele.rotationDeg` | Rotation si la proue ne pointe pas vers +X | `0` |
| `modele.masquerInterieurs` | Cache les cabines, invisibles de l'extérieur | `true` |
| `modele.marquages` | Inscription de la coque et tête de Maure | `true` |
| `navire.echelle` | Multiplicateur après la mise à l'échelle automatique | `1` |
| `couleurs.jaune` / `blanc` / `marine` / `noir` / `carene` / `canot` / `vitrage` | Couleurs du navire | d'après la photo |
| `coque.hautJauneM`, `coque.filetMarineM`, `coque.finCareneM` | Hauteur des bandes de la coque (m depuis la quille) | `17.2`, `[8.0, 8.9]`, `7.3` |
| `cheminee.bandes` | Limites marine / jaune / noir de la cheminée | `[0.17, 0.63]` |
| `mer.vitesseVagues` | Vitesse des vagues (`0` = mer figée) | `1` |
| `mer.tailleVagues` | Plus grand = vagues plus fines | `4` |
| `mer.distorsion` | Déformation du reflet du navire | `0.9` |
| `mouvement.roulisDeg`, `tangageDeg`, `pilonnementM` | Amplitude du balancement | `0.6`, `0.22`, `0.15` |
| `mouvement.periodeRoulis`, `periodeTangage` | Durée d'une oscillation (s) | `11`, `7.5` |
| `effets.vitesseEauMs` | Vitesse apparente de l'eau, de l'écume et de la fumée | `4` (≈ 8 nœuds) |
| `camera.fov`, `distanceMin`, `distanceMax` | Champ de vision et limites du zoom | `32`, `60`, `1400` |
| `camera.dureeTransition` | Durée des transitions entre vues (s) | `1.6` |
| `rendu.pixelRatioMax` | Densité de pixels maximale | `2` |
| `rendu.intensiteEnvironnement` | Reflets du ciel sur le navire | `0.6` |
| `qualite.ordinateur` / `qualite.mobile` | Taille des ombres et du reflet, nombre de particules | voir le fichier |
| `ambiances.jour` / `ambiances.coucher` | Soleil (hauteur, direction, couleur), ciel, exposition, couleurs de la mer, de l'écume et de la fumée | voir le fichier |

En développement (`npm run dev`), la console donne accès à `window.vitrine` (scène, caméra, ambiance, mer, navire) pour essayer des réglages à chaud.
