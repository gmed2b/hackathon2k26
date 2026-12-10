# Prototype de repérage à bord

Le prototype guide un passager pas à pas, d'un étage à l'autre, sans GPS, avec seulement les capteurs de son téléphone et des QR codes collés aux escaliers. On le teste dans le bâtiment de la fac, qui joue le rôle du navire (voir la liste du simulé dans [SPEC.md](../SPEC.md), section 8).

## Ce qui tourne où

```
mobile/  App hôte iOS (React Native, Expo)   ← joue le rôle de l'app de la compagnie
  ├─ WebView ─────────────► front-3d/          Module web : plan 3D, itinéraire, repérage
  └─ modules/capteurs-bord  Module natif Swift : capteurs du téléphone
data/fac/batiment.json      Plan du bâtiment (format cf-plan/1, le même que pour un navire)
```

- **`front-3d/`** contient toute l'intelligence : le plan en 3D (Three.js), le calcul d'itinéraire, le filtre de repérage et les consignes. Il marche aussi seul dans un navigateur, avec moins de capteurs.
- **`mobile/`** est volontairement mince : une WebView, le module natif et le relais entre les deux. C'est ce qu'une app React Native existante aurait à ajouter pour accueillir le module ([contrat du pont](contrat-pont-natif.md)).
- Le module web est **embarqué dans l'app** (un seul fichier HTML) : rien ne passe par le réseau à bord.

## Les capteurs utilisés

| Capteur (API Apple) | Ce qu'il apporte | Pourquoi ce choix |
|---|---|---|
| Gyroscope et accéléromètre (CoreMotion, 100 Hz) | Le cap et les pas | Cap calculé **sans boussole** : l'acier d'un navire fausse le magnétomètre. |
| Podomètre (CMPedometer) | La longueur de foulée de la personne | Étalonne la longueur de chaque pas. |
| Baromètre (CMAltimeter) | Les changements d'étage | Un étage fait environ 0,4 hPa : la marche ne le fait pas varier, l'escalier ou l'ascenseur oui. |
| Caméra et ARKit (odométrie visuelle-inertielle) | Le déplacement au centimètre près | En option dans l'app : sur un navire qui bouge, la caméra peut se tromper, et les pas prennent le relais. |
| Vision (lecture de codes) | Les QR codes, même sans viser | Chaque QR code recale la position et l'étage. |
| Bluetooth basse consommation (CoreBluetooth) | L'affluence par zone | Seuls les téléphones où le module est ouvert y participent, de façon anonyme, sans rien stocker. |
| Balises iBeacon (CoreLocation) | Des points fixes en plus des QR codes | Prévu dans le module natif, pas utilisé dans la démo. |

La veille complète (API, précision attendue, cadre CNIL) est dans [recherche/capteurs-reperage.md](recherche/capteurs-reperage.md).

## Comment la position est calculée

1. **Un QR code donne le point de départ** : position, étage, et l'orientation du plan au bout de quelques pas.
2. **Un filtre à particules** suit 800 hypothèses de position. À chaque pas, chacune avance selon le cap et la foulée mesurés, avec un peu de bruit.
3. **Le plan corrige les hypothèses** : celles qui traversent un mur ou sortent du bâtiment sont écartées, et celles qui restent près des couloirs sont favorisées.
4. **Le baromètre décide de l'étage.** Quand il change, les hypothèses sont replacées au pied de l'escalier ou de l'ascenseur le plus proche : le filtre sait ainsi lequel a été pris.
5. **ARKit, s'il est actif et fiable, remplace les pas** : il mesure le déplacement directement.

6. **Le guidage en réalité augmentée** prend le relais quand la personne le demande. Un écran natif dessine l'itinéraire au sol. Il se cale sur les QR codes vus par la caméra, sur les murs et sur l'estimation du filtre. Puis il renvoie au module une position précise, dix fois par seconde. Détails : [reperage-ar.md](reperage-ar.md).

Code : `front-3d/src/moteur/` (`filtre.ts`, `etage.ts`, `reperage.ts`, `itineraire.ts`, `guidage-ar.ts`). Tests : `front-3d/test/reperage.test.ts`, `front-3d/test/guidage-ar.test.ts`.

### Précision : ce qu'on sait et ce qu'on ne sait pas encore

Sur des parcours **simulés** (`npm test`), l'écart médian entre la position calculée et la vraie est de 0,6 à 2 m selon le parcours, et l'étage est juste à chaque essai. Le marcheur simulé suit les couloirs : ces chiffres sont donc optimistes. **La vraie précision se mesure à la fac** (protocole ci-dessous). Seuls les chiffres mesurés là-bas peuvent apparaître dans le pitch.

## Lancer

### Le module web seul (navigateur)

```bash
cd app/front && npm install && npm run dev -- --port 5180
```

Le module s'ouvre sur le navire en 3D ; `?plan` ouvre directement sur le plan de la fac. La page `/accueil.html` montre le composant 3D seul, avec des boutons de test. Le bouton « Simuler le parcours (démo) » rejoue des capteurs simulés le long de l'itinéraire, avec un bandeau « SIMULATION ».

### L'app dans le simulateur iOS

```bash
cd app/front && npm run embarquer
```

```bash
cd app/mobile && npx expo prebuild -p ios && npx expo run:ios
```

Le simulateur n'a ni capteurs de mouvement, ni caméra, ni Bluetooth : on y vérifie l'affichage, le pont et la simulation, pas le repérage.

### L'app sur un iPhone (Release, sans Mac ni réseau ensuite)

Branchez l'iPhone, activez le mode développeur (Réglages > Confidentialité et sécurité), puis :

```bash
EQUIPE_APPLE=XXXXXXXXXX app/mobile/outils/installer-iphone.sh
```

`EQUIPE_APPLE` est l'identifiant de votre équipe Apple (10 caractères, visible dans Xcode > Settings > Accounts). Il n'est pas écrit dans le dépôt.

## Tester à la fac

### Avant

1. Imprimez `data/fac/qr-codes-a-imprimer.pdf` **à 100 %, sans « ajuster à la page »** (A4, une affiche par repère) : la réalité augmentée compte sur des QR de 12,5 cm de côté. Collez chaque affiche à hauteur d'yeux, à l'endroit indiqué :

   | Affiche | Étage | Où la coller |
   |---|---|---|
   | QR-RDC-ENTREE | RDC | Hall d'accueil, face à l'entrée |
   | QR-RDC-ESC-B | RDC | Pied de l'escalier B |
   | QR-RDC-ASC | RDC | À côté de la porte de l'ascenseur |
   | QR-R1-ESC-B | 1er | Palier de l'escalier B |
   | QR-R1-ESC-A | 1er | Palier de l'escalier A |
   | QR-R1-ASC | 1er | À côté de la porte de l'ascenseur |
   | QR-R2-ESC-A | 2e | Palier de l'escalier A |
   | QR-R2-ASC | 2e | À côté de la porte de l'ascenseur |

2. Pour la réalité augmentée, relevez pour chaque affiche sa position exacte sur le mur et la direction vers laquelle elle regarde. Reportez-les dans `x`, `y` et `orientation` du repère, en radians sur le plan : 0 = vers l'est, π/2 = vers le sud. Le pourquoi est dans [reperage-ar.md](reperage-ar.md).
3. Vérifiez sur place que les plans d'évacuation correspondent au relevé (`data/fac/plan-*.svg`). Les dimensions viennent de photos : une salle peut être décalée d'un mètre ou deux. Corrigez `data/outils/releve_fac.py` si besoin, puis relancez-le.

### Pendant : mesurer la précision

1. Choisissez un parcours (par exemple, entrée → salle du conseil au 1er étage), lancez le guidage et marchez normalement, téléphone en main.
2. À chaque point de passage reconnaissable (porte, palier, angle de couloir), une deuxième personne note l'heure et l'endroit réel. Une capture d'écran prise au même moment donne la position calculée.
3. Recommencez trois fois avec la caméra (option « Caméra pour plus de précision »), trois fois sans, et trois fois en réalité augmentée (bouton « Y aller en réalité augmentée »).
4. Notez pour chaque essai : l'écart en mètres à chaque point, l'étage affiché, et si la personne est arrivée sans aide.

### Ce qu'on montre au jury

L'app s'ouvre sur le Mega Serena en 3D, ponts écartés. On touche un lieu (Dolce Vita, pont 9), puis « Y aller en réalité augmentée » : la fac joue le navire, et l'écran le dit (« démonstration : amphithéâtre de la fac »). Ensuite le parcours réel à la fac, avec les chiffres mesurés. La simulation ne sert qu'en secours, et le bandeau « SIMULATION » le dit à l'écran.

## Régénérer les données

| Fichier | Commande (depuis `app/data/outils/`) |
|---|---|
| `batiment.json` et `plan-*.svg` | `.venv/bin/python releve_fac.py` |
| `batiment.glb`, `batiment.blend`, `rendu-isometrique.png` | `/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P blender_fac.py` |
| `qr-codes-a-imprimer.pdf` | `.venv/bin/python qr_fac.py` |
| `navire/mega-serena-accueil.glb` (accueil 3D, 745 Ko) | `node app/data/outils/alleger_navire.mjs`, depuis la racine du dépôt |
| `front-3d/src/plan/navire-mse.ts` (lieux du navire en mètres) | `node app/data/outils/lieux_navire_mse.mjs`, depuis la racine du dépôt |
| Module web embarqué dans l'app | `cd app/front && npm run embarquer` |
