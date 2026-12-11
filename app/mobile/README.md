# mobile/ : l'app React Native

App mobile « Corsica Ferries » (Expo SDK 58, Expo Router, version 3.5.0). Elle reproduit de façon simplifiée l'app de Corsica Ferries, en écrans natifs, et son onglet **À bord** accueille nos nouveautés : retrouver sa voiture, aller à sa cabine, que faire à bord.

**Marque.** Sur décision du capitaine (10/12/2026), l'app s'appelle « Corsica Ferries » et porte le logo officiel, comme l'app que la compagnie intégrerait ; elle n'est publiée sur aucun store et l'interface n'écrit plus « prototype ». Les fichiers viennent du site officiel et sont rangés dans `assets/marque/` (ne pas les régénérer) :

| Fichier | Usage |
|---|---|
| `icone.png` (1024 × 1024) | Icône iOS et Android (`adaptiveIcon` sur fond `#F6E300`) |
| `ecran-lancement.png` (1024 × 1024, transparent) | Écran de lancement (`expo-splash-screen`) : tête de Maure de 180 pt sur jaune `#F6E300`. L'app est forcée en clair (`userInterfaceStyle: light`), donc le même écran sert en mode sombre |
| `logotype.png` (237 × 83) | En-tête de la carte d'embarquement, à 110 pt de large (basse définition) |
| `tete-maure-512.png`, `tete-maure-silhouette.svg` | Variantes, non utilisées pour l'instant |

Police : Montserrat (`@expo-google-fonts/montserrat`, licence SIL OFL), graisses 400 à 800 intégrées au binaire par le plugin `expo-font` ; tous les styles de texte utilisent `police` de `src/theme.ts`. Le badge Corsica Club n'est pas repris (pastille générique dans « Mon compte »). Les pictogrammes des zones de garage sont dessinés pour l'app. Les anciennes images génériques (`assets/icon.png`, `assets/android-icon-*.png`, `assets/splash-icon.png`) ne servent plus.

Projet iOS généré : `ios/CorsicaFerries.xcworkspace` ; schéma d'URL `corsica-ferries://` ; identifiant `com.hackathon2k26.corsicaferries` inchangé.

## Lancer

```sh
npm install
npx expo run:ios                     # première fois, ou après l'ajout d'un module natif (construit l'app de développement)
npx expo start --dev-client          # ensuite : Metro seul, l'app installée se recharge
```

Pour que l'app vérifie les mises à jour auprès du back, donnez son adresse au démarrage de Metro :

```sh
EXPO_PUBLIC_API_URL=http://127.0.0.1:8000 npx expo start --dev-client      # simulateur sur le même Mac
EXPO_PUBLIC_API_URL=http://<ip-du-mac>:8000 npx expo start --dev-client    # iPhone sur le même Wi-Fi
```

Synchronisation, quand l'adresse est donnée : au lancement, au retour au premier plan, puis toutes les 10 s tant que l'app est ouverte, l'app demande `GET /reservation/{id}/paquet` puis `GET /flotte/{code}/paquet` avec l'ETag de ce qu'elle a déjà. Sans changement, le back répond `304` sans corps. Un choix de cabine validé sur le site arrive donc sur le téléphone en moins de 10 s, avec une notification « Votre cabine a changé ». Tirer vers le bas « Ma traversée » ou « À bord » force la vérification. Sans réseau, l'app garde ce qu'elle a.

Metro doit tourner sans `CI=1` : en mode CI, il ne surveille pas les fichiers et l'app garde l'ancien code.

Sans cette variable, l'app tourne avec son paquet embarqué, sans jamais appeler le réseau.

Sur un iPhone, sans Mac ni réseau (version Release) : `EQUIPE_APPLE=XXXXXXXXXX outils/installer-iphone.sh`.

Vérifications : `npx tsc --noEmit`, `npx expo lint`, `npx expo-doctor`.

## Architecture

```
src/
  app/                      routes Expo Router (un fichier = un écran)
    _layout.tsx             base SQLite, données, pile racine, ouverture des notifications touchées
    (onglets)/_layout.tsx   les 5 onglets, barre flottante en pilule
    (onglets)/index.tsx     Ma traversée : carte d'embarquement (QR code), hors ligne
    (onglets)/reservation.tsx, compte.tsx, notifications.tsx
    (onglets)/a-bord/       pile de l'onglet À bord
      index.tsx             accueil sans défilement : « Où êtes-vous garé ? », « Aller à ma cabine » (numéro en grand), gros boutons
      voiture.tsx           Retrouver ma voiture (parking mémo)
      que-faire.tsx         lieux par catégorie, le plus proche de la cabine d'abord
      scanner.tsx           QR codes des panneaux (expo-camera) ; sans caméra : /a-bord/scanner?contenu=cfnav://…
      ouvrir-cabine.tsx     démonstration
      explorer.tsx          explorer le navire en 3D native (src/explorer/) : /a-bord/explorer?pont=8
      naviguer.tsx          guidage façon GPS (src/navigation/) : /a-bord/naviguer?vers=cabine:7243
      guidage-ar.tsx        réalité augmentée (vue native Swift), voix et retour au plan : /a-bord/guidage-ar?vers=…&depuis=…&pmr=1
    menu/index.tsx, menu/[page].tsx
  composants/               en-tête, barre d'onglets, boutons, QR code, pictogrammes…
  donnees/                  couche hors ligne (voir ci-dessous)
  theme.ts                  couleurs, tailles, espacements : le seul endroit où elles sont définies
  garages.ts, lieux.ts      règles de présentation des zones de garage et des catégories de lieux
  notifications.ts          notification locale de démonstration
  outils/format.ts          dates et libellés en français
modules/capteurs-bord/      module natif Swift (ARKit, QR, pas, baromètre, localisateur v2) : branché sur l'écran AR
```

### Un seul modèle par navire (`src/navigation/`)

L'app ne lit qu'un format de navire : le paquet `paquet-navire/2` publié par le back (`GET /flotte/{code}/paquet`), qui porte le modèle `cf-navire/1` (profil IMDF), son catalogue et son graphe de circulation (voir `../navires/README.md`). `adaptateur.ts` le traduit, une seule fois par version, en modèle de guidage :

- ponts (niveaux), espaces (polygones du plan, avec leurs trous), portes, cabines par numéro, lieux (occupants par leur ancre, aménités, zones de garage avec couleur et pictogramme, ponts extérieurs) ;
- repères QR : `cfnav://CODE/repere/ID` donne la position et le pont (`trouverRepere`) ;
- graphe : les nœuds `passage=false` (centres de cabine, lieux, repères) ne sont jamais traversés, sauf au départ et à l'arrivée ; les liaisons fermées (`fermetures`) sont retirées ; en mode sans marches, seules les arêtes `sans_marche` ; hors PMR, chaque ascenseur compte 20 m d'attente (même règle que le back, testée à 0,2 m près sur ses itinéraires) ;
- `exporterPlanLocalisation` produit le JSON lu par le localisateur natif (cloisons déduites des espaces).

### Le guidage (`naviguer.tsx`, `src/navigation/ui/`)

Comme un GPS, à une main, sans barre d'onglets :

- **Plan plein écran** (`VuePlan.tsx`) : dessiné à partir du modèle du navire (espaces colorés par type, portes, numéros de cabine, noms des lieux), comme le plan du site. L'itinéraire est tracé sur le graphe (jaune devant, gris derrière), la destination en jaune. En suivi, la flèche est en bas et le plan tourne pour que la marche aille vers le haut ; un doigt déplace, deux doigts zooment, « Recentrer » et « Vue d'ensemble » reviennent sans geste. Sans capteur, la flèche marque le début de l'étape en cours.
- **En haut** (`BarreConsigne`) : la consigne en grand avec son pictogramme et la signalétique ; « Dans 12 m » / « Ensuite » ; toucher la barre redit la consigne.
- **En bas**, un panneau qui se tire vers le haut : replié, la destination, le temps et la distance restants (`restant()` de `progression.ts`, mêmes vitesses que l'itinéraire), « Quitter », ‹ et « Étape suivante » ; déplié, toutes les étapes (`ListeEtapes`), « Sans marches », le départ, « J'y suis », « Rejouer le parcours » (simulation).
- **Boutons flottants** : voix et QR à droite, « Réalité augmentée » à gauche.
- **Voix** (`voix.ts`) : expo-speech en français, un seul réglage gardé sur le téléphone pour le plan et la réalité augmentée ; avec VoiceOver, c'est VoiceOver qui annonce.
- **Consignes** (`consignes.ts`) : elles parlent des lieux (« Traversez le hall jusqu'à l'ascenseur », « Cabine 8014 : au bout du couloir, à gauche »), fusionnent les tronçons d'un même espace, ignorent les virages de moins de 40°, et ne donnent les mètres qu'à partir de 20 m. Les tests vérifient le nombre d'étapes des trajets types.

Le navire suit la réservation (`traversee.navireCode`) : `MSE` (Mega Serena) pour `FAMILLE-001`, `FAC` (le bâtiment de la fac qui joue le navire) pour `DEMO-FAC-001`.

### Données hors ligne (`src/donnees/`)

Base locale expo-sqlite (`navire.db`, schéma 2) : `reservation`, `reservation_cabine`, `carte_embarquement`, `paquet_navire` (paquet reçu du serveur, tel quel), `parking_memo`, `notifications`, `meta` (réservation active, ETag, dates de vérification).

1. **Paquets embarqués** (`src/donnees/embarque/`) : navires `FAC` (version publiée 5) et `MSE` (version publiée 2) et réservations `FAMILLE-001` et `DEMO-FAC-001`, copiés tels que le back les sert, avec leur ETag (`embarque/index.ts`). Au premier lancement, les réservations entrent dans la base ; le navire est lu dans l'app tant que le serveur n'en a pas envoyé de copie. Tout s'affiche sans jamais avoir eu de réseau.
2. **Ensuite** : en arrière-plan, et en tirant l'écran Ma traversée vers le bas, l'app appelle `GET {EXPO_PUBLIC_API_URL}/reservation/{id}/paquet` (`paquet-passager/2`) puis `GET /flotte/{code}/paquet`, chacun avec `If-None-Match`. `304` : rien ne change. `200` : la réservation est remplacée en une transaction, le paquet navire gardé dans `paquet_navire`. Pas de réseau : on garde les données locales.
3. **Réglage « Démo dans le bâtiment de la fac »** (Menu) : l'app affiche la réservation `DEMO-FAC-001` ; plan, guidage, QR et explorateur passent sur le bâtiment de la fac.
4. Le parking mémo, sa photo (copiée dans le dossier de l'app) et les notifications ne quittent jamais le téléphone.

Pour régénérer les paquets embarqués (back lancé, voir `../back/README.md`, depuis `app/mobile`) :

```sh
for c in FAC MSE; do curl -sD - http://127.0.0.1:8000/flotte/$c/paquet -o src/donnees/embarque/navire-$c.json | grep -i etag; done
for r in FAMILLE-001 DEMO-FAC-001; do curl -sD - http://127.0.0.1:8000/reservation/$r/paquet -o src/donnees/embarque/reservation-$r.json | grep -i etag; done
```

puis reporter les ETag, empreintes et versions dans `src/donnees/embarque/index.ts`, et relancer les tests (`npx tsx --test src/navigation/tests/*.test.ts`). Les copies embarquées doivent être prises sans fermeture en cours (champ `fermetures` vide).

## Ce qui est simulé

| Quoi | Pourquoi |
|---|---|
| Réservation `FAMILLE-001` (2 adultes, 2 enfants, une voiture, cabine extérieure 7243) | Réservation de démonstration du back. La cabine 7243 a été choisie pour la démo : 7233 est une cabine intérieure de 2 places, hors de la catégorie payée par cette réservation |
| Navire affecté à la traversée | Fictif dans le back (`champsFictifs: ["navire"]`), affiché « Donnée de démonstration » |
| Code d'embarquement (QR), immatriculation `AA-123-AA`, heure limite d'enregistrement (2 h avant le départ) | Absents du paquet : fabriqués par `src/donnees/carte-demo.ts` et affichés « Donnée de démonstration » |
| Compte « Mon compte » | Recopié de la capture de l'app officielle avec l'accord de son titulaire ; aucune rubrique ne fonctionne |
| Réservation | Formulaire inerte : la réservation se fait sur le site de la compagnie |
| Ouvrir ma cabine | Aucune serrure n'est contactée |
| Notification « Débarquement dans 30 min » | Déclenchée à la demande (5 s) depuis l'écran Notifications |
| Positions des escaliers, ascenseurs et zones de garage, distances | Modèle reconstitué d'après les plans (avertissement du paquet navire, affiché sous le plan) ; distances dites indicatives |
| Réservation `DEMO-FAC-001`, bâtiment de la fac | Le bâtiment joue le navire, et la démo se fait au R+1 seul : la sortie de l'ascenseur = Garage 3A (départ), la porte de l'escalier A sur le couloir = cabine 8014 (cabine de la réservation par défaut), la salle de cours voisine = cabine 7213 ; toujours marqué « démonstration » |

Les couleurs des zones de garage suivent les données du back : bleu (hippocampe) pour A-B, rouge (étoile de mer) pour C-D, vert (poisson) pour E-F. Les zones C-D sont orange sur le plan de l'app officielle et rouges sur le panneau du bord.

## Accessibilité

Libellés et rôles sur tous les éléments touchables, cibles d'au moins 44 points, tailles de texte qui suivent le réglage du téléphone (seuls l'en-tête et la barre d'onglets sont plafonnés pour rester utilisables), contrastes AA (texte blanc sur les couleurs de zone assombries, marine sur jaune).

## Reste à faire

- Mesures réelles à la fac : orientation des affiches QR, marches enregistrées, précision du localisateur (voir `../docs/reperage-ar.md`).
- Réalité augmentée sur le navire : l'AR se teste dans le bâtiment de la fac ; sur le Mega Serena, le bouton propose la démo fac.
- Traductions (le menu « Changer la langue » le dit).
- Rappel de débarquement programmé sur l'heure d'arrivée réelle de la traversée.
