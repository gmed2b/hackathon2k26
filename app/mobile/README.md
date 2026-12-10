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
      index.tsx             hub : carte de contexte (voiture, cabine) et gros boutons
      voiture.tsx           Retrouver ma voiture (parking mémo)
      que-faire.tsx         lieux par catégorie, le plus proche de la cabine d'abord
      scanner.tsx           QR codes des panneaux (expo-camera)
      ouvrir-cabine.tsx     démonstration
      explorer.tsx          explorer le navire en 3D native (src/explorer/) : /a-bord/explorer?repere=…
      naviguer.tsx          guidage pas à pas sur le plan (src/navigation/) : /a-bord/naviguer?vers=cabine:7243
      guidage-ar.tsx        réalité augmentée (vue native Swift) : /a-bord/guidage-ar?vers=…&depuis=…
    menu/index.tsx, menu/[page].tsx
  composants/               en-tête, barre d'onglets, boutons, QR code, pictogrammes…
  donnees/                  couche hors ligne (voir ci-dessous)
  theme.ts                  couleurs, tailles, espacements : le seul endroit où elles sont définies
  garages.ts, lieux.ts      règles de présentation des zones de garage et des catégories de lieux
  notifications.ts          notification locale de démonstration
  outils/format.ts          dates et libellés en français
modules/capteurs-bord/      module natif Swift (ARKit, QR, pas, baromètre, localisateur v2) : branché sur l'écran AR
```

### Données hors ligne (`src/donnees/`)

Base locale expo-sqlite (`navire.db`), tables : `reservation`, `reservation_cabine`, `carte_embarquement`, `navire` (avec le graphe de circulation), `ponts`, `cabines`, `lieux`, `garages`, `liaisons`, `itineraires` (calculés d'avance par le back), `plus_proches`, `parking_memo`, `notifications`, `meta`.

1. **Premier lancement** : si la base est vide, l'app charge `paquet-demo.json`, le paquet réel de la réservation `FAMILLE-001` enregistré depuis le back (`GET /reservation/FAMILLE-001/paquet`, environ 700 Ko). La carte d'embarquement s'affiche donc sans jamais avoir eu de réseau.
2. **Ensuite** : en arrière-plan, et en tirant l'écran Ma traversée vers le bas, l'app appelle `GET {EXPO_PUBLIC_API_URL}/reservation/{id}/paquet` avec `If-None-Match`. `304` : rien ne change. `200` : tout est remplacé en une transaction. Pas de réseau : on garde les données locales.
3. Le parking mémo, sa photo (copiée dans le dossier de l'app) et les notifications ne quittent jamais le téléphone.

Pour la phase 2 (plan et guidage) : `lireItineraire(db, reservationId, depart, arrivee, pmr)` et `lireGraphe(db, 'MSE')` dans `src/donnees/requetes.ts`, la base s'obtient avec `useSQLiteContext()`.

Pour régénérer le paquet embarqué : lancer le back (voir `../back/README.md`), choisir la cabine (`POST /reservation/FAMILLE-001/cabines` avec `{"cabinesChoisies": ["7243"]}`), puis `curl http://127.0.0.1:8000/reservation/FAMILLE-001/paquet -o src/donnees/paquet-demo.json`.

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
| Positions des escaliers, ascenseurs et zones de garage, distances | Estimées par le back (`aVerifier`), dites indicatives |

Les couleurs des zones de garage suivent les données du back : bleu (hippocampe) pour A-B, rouge (étoile de mer) pour C-D, vert (poisson) pour E-F. Les zones C-D sont orange sur le plan de l'app officielle et rouges sur le panneau du bord.

## Accessibilité

Libellés et rôles sur tous les éléments touchables, cibles d'au moins 44 points, tailles de texte qui suivent le réglage du téléphone (seuls l'en-tête et la barre d'onglets sont plafonnés pour rester utilisables), contrastes AA (texte blanc sur les couleurs de zone assombries, marine sur jaune).

## Reste à faire

- Mesures réelles à la fac : orientation des affiches QR, marches enregistrées, précision du localisateur (voir `../docs/reperage-ar.md`).
- Réalité augmentée sur le navire : l'AR ne tourne que sur le plan de la fac ; sur le Mega Serena, le bouton propose la démo fac.
- Traductions (le menu « Changer la langue » le dit).
- Rappel de débarquement programmé sur l'heure d'arrivée réelle de la traversée.
