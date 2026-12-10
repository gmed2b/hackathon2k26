# Capteurs et repérage à bord : veille technique

Veille du 10 décembre 2026, pour le défi Corsica Ferries. Cible : iPhone 15 Pro sous iOS 27, Xcode 27.2, Node 24. Architecture visée : une app React Native « hôte » (Expo, avec un module natif Swift si besoin) lit les capteurs et transmet le résultat à notre module web affiché dans une WebView, comme le fera l'app mobile de Corsica Ferries.

**Méthode.** Les versions viennent du registre npm (`npm view`, le 10/12/2026) et du fichier `bundledNativeModules.json` du paquet `expo`. La documentation Apple a été lue dans sa version structurée (le JSON qui alimente developer.apple.com). Celle d'Expo a été lue en Markdown (docs.expo.dev, suffixe `.md`). Le code source d'Expo a été lu sur la branche `sdk-58` du dépôt `expo/expo`. Rien n'a été installé ni exécuté sur le Mac.

**Conventions.**

- **[Doc]** : écrit dans la documentation officielle (lien donné).
- **[Source]** : lu dans le code source publié (lien donné). Utile quand la doc ne dit rien.
- **[Observé]** : rapporté par des développeurs (forums, Stack Overflow) ou mesuré dans des études tierces. Ce n'est pas une garantie.
- **[Déduit]** : notre raisonnement, à vérifier sur l'iPhone.
- « **non documenté** » : nous avons cherché et la doc ne le dit pas.

---

## Tableau de synthèse

| Capteur ou API | Ce que ça apporte au repérage | Précision et fréquence | Depuis la WebView ? | Paquet ou framework (version au 10/12/2026) |
|---|---|---|---|---|
| `DeviceOrientationEvent` et `DeviceMotionEvent` (web) | Orientation et accélérations du téléphone, directement dans la page | Non documentées par Apple pour WKWebView. Permission par `requestPermission()` après un geste de l'utilisateur ([MDN](https://developer.mozilla.org/docs/Web/API/DeviceOrientationEvent/requestPermission_static)) | **Oui** | Aucun (API du navigateur) |
| `DeviceMotion` d'expo-sensors (CoreMotion `CMDeviceMotion`) | Attitude, accélération sans gravité, vitesse de rotation : base de la navigation à l'estime | Fréquence maximale « en général au moins 100 Hz » selon le matériel ([Apple](https://developer.apple.com/documentation/coremotion/getting-processed-device-motion-data)). Référentiel imposé : nord magnétique ([Source](https://github.com/expo/expo/blob/sdk-58/packages/expo-sensors/ios/SensorsUtils.swift)) | Non (natif, puis message) | `expo-sensors` 58.0.5 |
| `CMMotionManager` natif avec référentiel au choix | Cap relatif au gyroscope, sans magnétomètre (`xArbitraryZVertical`) | Idem ci-dessus. Dérive du cap : non documentée | Non | Module Swift local (CoreMotion) |
| `Barometer` d'expo-sensors / `CMAltimeter` | Changement de pont par la pression | Altitude relative en m, pression en kPa ([Apple](https://developer.apple.com/documentation/coremotion/cmaltitudedata)). Précision : non documentée. Fréquence : non documentée, environ 1 Hz [Observé] | Non | `expo-sensors` 58.0.5 ou CoreMotion |
| `Pedometer` d'expo-sensors / `CMPedometer` | Nombre de pas (et en natif : distance, cadence, pauses) | Pas cumulés, avec un délai volontaire (Apple, WWDC 2016, [transcription](https://nonstrict.eu/wwdcindex/wwdc2016/713/)). « Toutes les 2,5 s » sur une diapositive Apple de 2014 | Non | `expo-sensors` 58.0.5 ou CoreMotion |
| `Magnetometer` d'expo-sensors | Champ magnétique (perturbations, empreintes) | En µT. Sur iOS, champ calibré du service device-motion ([Source](https://github.com/expo/expo/blob/sdk-58/packages/expo-sensors/ios/MagnetometerModule.swift)) | Non (Safari n'a pas l'API `Magnetometer`, [MDN BCD](https://github.com/mdn/browser-compat-data/blob/main/api/Magnetometer.json)) | `expo-sensors` 58.0.5 |
| `Location.watchHeadingAsync` (CoreLocation `CLHeading`) | Cap boussole (nord magnétique et vrai) | `headingAccuracy` en degrés ; classes 0 à 3 (< 20°, < 35°, < 50°, > 50°) ([Expo](https://docs.expo.dev/versions/latest/sdk/location/)) | Non | `expo-location` 58.0.24 |
| `CameraView` d'expo-camera (scan QR natif) | Recalage absolu : « je suis au panneau du pont 9 » | Latence : non documentée | Non | `expo-camera` 58.0.14 |
| `getUserMedia` dans WKWebView + bibliothèque JS de décodage | Le même scan QR, mais dans la page web | Non documentée. `BarcodeDetector` n'est pas activé par défaut dans Safari ([MDN BCD](https://github.com/mdn/browser-compat-data/blob/main/api/BarcodeDetector.json)) | **Oui** (iOS 14.3 et plus, [WebKit](https://webkit.org/blog/11353/mediarecorder-api/)) | Une bibliothèque JS de décodage QR (non évaluée ici) |
| Réception iBeacon : `CLLocationManager.startRangingBeacons(satisfying:)` | Proximité de balises fixes (zones, escaliers) | `proximity` en 4 classes, `accuracy` en m « à ne pas utiliser pour une position précise » ([Apple](https://developer.apple.com/documentation/corelocation/clbeacon/accuracy)). Environ 1 Hz [Observé] | Non | Module Swift local (CoreLocation) |
| Émission iBeacon : `CBPeripheralManager` + `CLBeaconRegion.peripheralData` | Un iPhone sert de balise de démonstration | **Premier plan seulement** ([Apple](https://developer.apple.com/documentation/corelocation/turning-an-ios-device-into-an-ibeacon-device)) | Non | Module Swift local (CoreBluetooth) |
| Scan Bluetooth LE générique (CoreBluetooth) | Accessoires BLE. Ne voit pas les iBeacons | iBeacons filtrés volontairement (ingénieur Apple, [forum](https://developer.apple.com/forums/thread/797505)) | Non (Safari n'a pas Web Bluetooth, [MDN BCD](https://github.com/mdn/browser-compat-data/blob/main/api/Bluetooth.json)) | `react-native-ble-plx` 3.5.1 |
| ARKit `ARWorldTrackingConfiguration` sans vue | Odométrie visuelle et inertielle : position 3D relative | Dérive non documentée par Apple. Environ 17 m d'erreur pour 120 m parcourus dans un grand hall industriel [Observé, Feigl et al. 2020] | Non | Module Swift local (ARKit) ; `@reactvision/react-viro` 3.4.0 affiche une scène |
| NearbyInteraction, pair à pair (`NINearbyPeerConfiguration`) | Distance et direction entre deux iPhones équipés de la puce UWB | Précision non documentée. Les deux apps au premier plan ([Apple](https://developer.apple.com/documentation/nearbyinteraction)) | Non | Module Swift local |
| NearbyInteraction DL-TDOA (`NIDLTDOAConfiguration`) | Position « sous le mètre » avec des ancres UWB installées | Ancres IEEE 802.15.4z obligatoires ([Apple](https://developer.apple.com/documentation/nearbyinteraction/dl-tdoa-ranging)) | Non | Module Swift local |
| Android : `WifiRttManager` | Distance aux bornes Wi-Fi compatibles | « Typiquement 1 à 2 m » avec 3 bornes ou plus ([Android](https://developer.android.com/develop/connectivity/wifi/wifi-rtt)) | Non | Natif Android |

En résumé : depuis la WebView iOS, on n'a que l'orientation, les accélérations et la caméra. Le baromètre, le podomètre, les balises, l'UWB et ARKit passent obligatoirement par l'app hôte.

---

## 1. Expo

### Version du SDK

- **SDK 58 est la dernière version stable.** Sur npm, `expo` porte l'étiquette `latest` sur la version **58.1.2** ([npm](https://www.npmjs.com/package/expo)). SDK 58 a été annoncé le 15 octobre 2026 ([Expo](https://expo.dev/changelog/sdk-58)). [Doc]
- **SDK 59 n'est pas encore sorti officiellement.** `expo@59.0.0` a été publié sur npm le 9 décembre 2026 avec l'étiquette `next`, pas `latest`. Le journal des versions d'Expo ne contient encore aucun article sur SDK 59 ([Expo](https://expo.dev/changelog)). À éviter pendant le hackathon. [Observé sur npm]
- **SDK 58 embarque React Native 0.88** (0.88.2 dans `bundledNativeModules.json` d'`expo@58.1.2`) et React 19.3.0. Il demande **iOS 16.4 au minimum et Xcode 26.4 au minimum** ([Expo](https://docs.expo.dev/versions/latest/)). Xcode 27.2 convient. [Doc]
- SDK 58 est compilé avec le SDK iOS 27. Les « Expo Modules 2.0 » (classes Swift annotées) y sont en bêta ([Expo](https://expo.dev/changelog/sdk-58)). [Doc]

### Créer le projet

- Commande recommandée : `npx create-expo-app@latest` ([Expo](https://docs.expo.dev/get-started/create-a-project/)). [Doc]
- Le modèle par défaut est `expo-template-default`, en version 58.0.38 sur npm : le projet créé est donc en SDK 58. [Observé sur npm] À sa sortie, l'article SDK 58 indiquait que la commande créait encore des projets SDK 57 en attendant la nouvelle app Expo Go, et proposait `--template default@sdk-58` ([Expo](https://expo.dev/changelog/sdk-58)).
- Autres modèles : `--template blank-typescript`, `tabs`, `bare-minimum`, etc. ([Expo](https://docs.expo.dev/more/create-expo/)). [Doc]
- **À savoir pour notre équipe :** par défaut, la commande crée un fichier `AGENTS.md` et, si Claude Code est installé, un `.claude/settings.json` qui active le plugin de compétences `expo`. L'option `--no-agents-md` l'évite ([Expo](https://docs.expo.dev/more/create-expo/)). [Doc]

### `expo-dev-client`

- Version 58.0.22. Installation : `npx expo install expo-dev-client` ([Expo](https://docs.expo.dev/guides/local-app-development/)). [Doc]
- Avec ce paquet, le build de débogage contient le menu de développement : c'est un « development build ». Il est indispensable, car Expo Go ne contient aucun module natif ajouté par nous. [Doc]
- Après le passage à SDK 58, Expo demande de créer un nouveau development build, car le format de l'URL de lancement change ([Expo](https://expo.dev/changelog/sdk-58)). [Doc]

### Build sur l'iPhone physique

Étapes données par Expo ([Expo](https://docs.expo.dev/get-started/set-up-your-environment/?platform=ios&device=physical&mode=development-build&buildEnv=local)) [Doc] :

1. Installer Xcode et choisir les outils en ligne de commande dans **Xcode > Settings… > Locations**.
2. `npx expo install expo-dev-client`.
3. Brancher l'iPhone en USB, le déverrouiller, toucher **Faire confiance**.
4. Activer le **mode développeur** : **Réglages > Confidentialité et sécurité > Mode développeur**, puis redémarrer et confirmer ([Apple](https://developer.apple.com/documentation/xcode/enabling-developer-mode-on-a-device)). L'option n'apparaît qu'après un premier appairage avec un Mac.
5. Mettre un identifiant unique dans `app.json` : `ios.bundleIdentifier`.
6. `npx expo run:ios --device`, puis choisir l'iPhone dans la liste. La commande lance aussi le serveur Metro.

Avec iOS 27, l'iPhone peut être appairé sans câble depuis **Device Hub**, sur le même Wi-Fi que le Mac ([Apple](https://developer.apple.com/documentation/xcode/managing-your-simulated-and-physical-devices-in-device-hub)). [Doc]

**Signature avec une équipe personnelle gratuite.** La doc Expo n'en parle pas. Voici la procédure Apple pour Xcode 27 ([Apple](https://developer.apple.com/documentation/xcode/running-your-app-on-simulated-or-physical-devices)) [Doc] :

1. **Xcode > Settings > Apple Accounts** : se connecter avec son compte Apple personnel. Sans abonnement payant, Xcode l'affiche comme « Personal Team ».
2. Dans l'onglet **Signing & Capabilities** de la cible, cliquer **Set Up Signing**. Sinon, cocher **Automatically manage signing**, choisir l'équipe et saisir un identifiant de bundle unique.
3. Choisir l'iPhone comme destination. Xcode enregistre l'appareil et crée le profil de développement. Cliquer **Register** si le bouton apparaît.

[Déduit] Avec Expo, cela se fait dans `ios/<app>.xcworkspace`, généré par `npx expo run:ios`, si la première compilation échoue faute d'équipe.

**Limites du compte gratuit** ([Apple](https://developer.apple.com/support/compare-memberships/)) [Doc] :

- 10 identifiants d'app, 3 appareils et 3 apps par appareil.
- Les profils expirent **au bout de 7 jours** : il faut recompiler et réinstaller.
- Capacités disponibles sans abonnement : Background modes, App groups, Maps, Wireless Accessory Configuration.
- Capacités indisponibles : Access WiFi information, lecture de tags NFC, notifications push ([Apple](https://developer.apple.com/help/account/reference/supported-capabilities-ios)).
- Nearby Interaction et iBeacon n'apparaissent pas dans cette liste.

### Module natif Swift local (Expo Modules API)

- Création : `npx create-expo-module@latest --local`, dans le dossier du projet (`create-expo-module` est en version 58.0.5) ([Expo](https://docs.expo.dev/modules/get-started/)). [Doc]
- Structure créée [Doc] :

  ```
  modules/
  └── my-module/
      ├── android/
      ├── ios/            (MyModule.swift)
      ├── src/
      ├── expo-module.config.json
      └── index.ts
  ```

- Lien avec l'app : `npx expo prebuild --clean` s'il n'y a pas encore de dossier `ios`. Ensuite, `npx pod-install` après chaque ajout de fichier natif ou chaque modification de `expo-module.config.json`. L'import se fait par chemin : `import MyModule from '@/modules/my-module'`. [Doc]
- Briques du langage de définition ([Expo](https://docs.expo.dev/modules/module-api/)) [Doc] :
  - `Name("…")` : nom du module.
  - `Function("nom") { … }` : fonction **synchrone**, exécutée sur le fil JavaScript, qui le bloque. Jusqu'à 8 arguments.
  - `AsyncFunction("nom") { … }` : renvoie toujours une `Promise` et s'exécute par défaut sur un autre fil. `.runOnQueue(.main)` la force sur le fil principal. Un dernier argument de type `Promise` permet de répondre plus tard.
  - `Events("onX", …)` déclare les événements. `sendEvent("onX", [...])` les émet depuis Swift. `OnStartObserving` et `OnStopObserving` démarrent et arrêtent le capteur quand le premier écouteur arrive et quand le dernier part.
  - Côté JS : `requireNativeModule('MyModule')`, puis `addListener`, ou les hooks `useEvent` et `useEventListener`.

Exemple réel : le module baromètre d'Expo suit exactement ce schéma ([Source](https://github.com/expo/expo/blob/sdk-58/packages/expo-sensors/ios/BarometerModule.swift)). Notre esquisse ci-dessous en reprend la forme. Elle n'a **pas été testée**.

```swift
import CoreMotion
import ExpoModulesCore

public final class ReperageModule: Module {
  private let motion = CMMotionManager()          // un seul gestionnaire pour toute l'app
  private let altimeter = CMAltimeter()
  private let queue = OperationQueue()

  public func definition() -> ModuleDefinition {
    Name("Reperage")
    Events("onMotion", "onAltitude")

    AsyncFunction("start") { (hz: Double) in
      motion.deviceMotionUpdateInterval = 1.0 / hz
      motion.startDeviceMotionUpdates(using: .xArbitraryZVertical, to: queue) { [weak self] m, _ in
        guard let m else { return }
        self?.sendEvent("onMotion", ["t": m.timestamp, "yaw": m.attitude.yaw,
                                     "ax": m.userAcceleration.x, "ay": m.userAcceleration.y,
                                     "az": m.userAcceleration.z])
      }
      altimeter.startRelativeAltitudeUpdates(to: queue) { [weak self] a, _ in
        guard let a else { return }
        self?.sendEvent("onAltitude", ["t": a.timestamp, "dz": a.relativeAltitude.doubleValue,
                                       "kPa": a.pressure.doubleValue])
      }
    }

    Function("stop") {
      motion.stopDeviceMotionUpdates()
      altimeter.stopRelativeAltitudeUpdates()
    }
  }
}
```

---

## 2. expo-sensors (58.0.5) et `expo-location`

Commun à tous les capteurs ([Expo](https://docs.expo.dev/versions/latest/sdk/sensors/)) [Doc] :

- Clé Info.plist : **`NSMotionUsageDescription`**. Le plugin de configuration la remplit avec l'option `motionPermission`.
- Chaque capteur propose `isAvailableAsync`, `addListener`, `setUpdateInterval(ms)` et les fonctions de permission.

### `Barometer`

- Plateformes : Android, et iOS sur appareil seulement ([Expo](https://docs.expo.dev/versions/latest/sdk/barometer/)). [Doc]
- Champs : `pressure` en hPa, **`relativeAltitude` en m (iOS seulement)**, `timestamp` en secondes. [Doc]
- Fonctionnement sur iOS [Source] ([BarometerModule.swift](https://github.com/expo/expo/blob/sdk-58/packages/expo-sensors/ios/BarometerModule.swift)) :
  - Le module appelle `CMAltimeter.startRelativeAltitudeUpdates` et convertit les kPa en hPa.
  - **`setUpdateInterval` est sans effet** : le code ne fait rien et le commente ainsi (« Nothing we can do »).
  - Le code contourne aussi un bogue d'iOS 17.4 : la demande de permission « mouvement » ne s'affichait pas.
- Fréquence : non documentée. Environ 1 Hz, fixe [Observé] ([forum Apple](https://developer.apple.com/forums/thread/123983)).

### `Pedometer`

- Fonctions ([Expo](https://docs.expo.dev/versions/latest/sdk/pedometer/)) [Doc] :
  - `watchStepCount(cb)` renvoie seulement `{ steps }`, cumulé depuis l'abonnement.
  - `getStepCountAsync(start, end)` fonctionne sur iOS seulement, avec 7 jours d'historique au plus.
  - Pas de mise à jour quand l'app est en arrière-plan.
- Fonctionnement sur iOS [Source] ([PedometerModule.swift](https://github.com/expo/expo/blob/sdk-58/packages/expo-sensors/ios/PedometerModule.swift)) :
  - Le module appelle `CMPedometer.startUpdates(from:)` et ne transmet que `numberOfSteps`.
  - Cadence, distance, pauses et étages ne sont **pas exposés**. Il faut un module natif pour les obtenir.
- Sur Android, le podomètre ne fonctionne pas dans Expo Go : il faut un development build. [Doc]

### `DeviceMotion`

- Champs ([Expo](https://docs.expo.dev/versions/latest/sdk/devicemotion/)) [Doc] :
  - `acceleration` (m/s², sans gravité) et `accelerationIncludingGravity`.
  - `rotation { alpha, beta, gamma }` : rotation autour de Z, X et Y.
  - `rotationRate` en °/s.
  - `orientation` de l'écran (0, 90, 180, -90).
  - `interval`.
- La doc ne donne pas l'unité de `rotation`. Le code iOS envoie `attitude.yaw`, `pitch` et `roll`, donc des **radians** [Source] ([DeviceMotionModule.swift](https://github.com/expo/expo/blob/sdk-58/packages/expo-sensors/ios/DeviceMotionModule.swift)).
- **Référentiel de `rotation.alpha` sur iOS** [Source] ([SensorsUtils.swift](https://github.com/expo/expo/blob/sdk-58/packages/expo-sensors/ios/SensorsUtils.swift)) :
  - Le module prend `xMagneticNorthZVertical` s'il est disponible, sinon `xArbitraryCorrectedZVertical`.
  - Sur un iPhone 15 Pro, qui a un magnétomètre, `alpha` est donc le lacet par rapport au **nord magnétique**. Il vaut 0 quand l'axe X de l'appareil pointe vers le nord magnétique ([Apple](https://developer.apple.com/documentation/coremotion/cmattitudereferenceframe/xmagneticnorthzvertical)).
  - **Ce choix n'est pas configurable** depuis JS.
- Champ `interval` : la doc le dit en millisecondes, mais le code iOS envoie `deviceMotionUpdateInterval`, qui est en **secondes**. [Source]
- Intervalle minimal : non documenté par Expo pour iOS. Apple plafonne la fréquence au maximum du matériel, « en général au moins 100 Hz », soit environ 10 ms ([Apple](https://developer.apple.com/documentation/coremotion/getting-processed-device-motion-data)). Android 12 et plus : 200 Hz au maximum sans la permission `HIGH_SAMPLING_RATE_SENSORS`. [Doc]

### `Magnetometer`, `Gyroscope`, `Accelerometer`

- `Magnetometer` : en µT ([Expo](https://docs.expo.dev/versions/latest/sdk/magnetometer/)). Sur iOS, le module lit `deviceMotion.magneticField`, c'est-à-dire le champ **calibré**, sans le biais de l'appareil. Il démarre pour cela son propre service device-motion ([Source](https://github.com/expo/expo/blob/sdk-58/packages/expo-sensors/ios/MagnetometerModule.swift)). Pour le champ brut, il existe `MagnetometerUncalibrated`.
- `Gyroscope` : en rad/s. `Accelerometer` : en g, où 1 g vaut 9,81 m/s². Les deux sur appareil seulement ([Expo](https://docs.expo.dev/versions/latest/sdk/gyroscope/), [Expo](https://docs.expo.dev/versions/latest/sdk/accelerometer/)). [Doc]
- [Déduit] Chaque module d'expo-sensors crée son propre `CMMotionManager`, or Apple demande d'en créer **un seul par app** : plusieurs instances peuvent dégrader la fréquence de l'accéléromètre et du gyroscope ([Apple](https://developer.apple.com/documentation/coremotion/cmmotionmanager)). Combiner `DeviceMotion`, `Magnetometer`, `Gyroscope` et `Accelerometer` d'Expo va contre cette consigne. [Source + Doc]

### `expo-location` (58.0.24) : `watchHeadingAsync`

- Signature : `Location.watchHeadingAsync(callback, errorHandler?, { headingFilter })`. Le filtre vaut **1° par défaut sur iOS** ([Expo](https://docs.expo.dev/versions/latest/sdk/location/)). [Doc]
- Objet reçu : `magHeading` et `trueHeading` en degrés. `trueHeading` vaut -1 sans permission de localisation. `accuracy` va de 0 à 3 : sur iOS, 3 veut dire moins de 20° d'incertitude, 2 moins de 35°, 1 moins de 50°, 0 plus de 50°. `headingAccuracy` est en degrés (iOS). [Doc]
- Fonctionnement : `CLLocationManager.startUpdatingHeading` ([Source](https://github.com/expo/expo/blob/sdk-58/packages/expo-location/ios/Providers/DeviceHeadingStreamer.swift)). La fonction **exige la permission de localisation au premier plan** (`ensureForegroundLocationPermissions` dans [LocationModule.swift](https://github.com/expo/expo/blob/sdk-58/packages/expo-location/ios/LocationModule.swift)). Clé Info.plist : `NSLocationWhenInUseUsageDescription`. [Source]

---

## 3. CoreMotion en natif

### `CMAltimeter`

- Méthodes : `startRelativeAltitudeUpdates(to:withHandler:)`, `stopRelativeAltitudeUpdates()` et `isRelativeAltitudeAvailable()` ([Apple](https://developer.apple.com/documentation/coremotion/cmaltimeter)). [Doc]
- `CMAltitudeData` ([Apple](https://developer.apple.com/documentation/coremotion/cmaltitudedata/relativealtitude)) [Doc] :
  - `relativeAltitude` : variation en mètres depuis le **premier** événement, qui vaut 0.
  - `pressure` : pression en kPa.
- Les événements arrivent à intervalles réguliers, que la valeur change ou non. [Doc]
- **Fréquence : non documentée.** Environ 1 Hz, non réglable [Observé] ([forum Apple](https://developer.apple.com/forums/thread/123983), message de 2019, sans réponse d'Apple).
- **Précision de l'altitude relative : non documentée.**
- Altitude absolue : `startAbsoluteAltitudeUpdates(to:withHandler:)` ([Apple](https://developer.apple.com/documentation/coremotion/cmaltimeter/startabsolutealtitudeupdates(to:withhandler:))) [Doc] :
  - iOS 15 et plus, **iPhone 12 et plus**.
  - `CMAbsoluteAltitudeData` donne `altitude` (m, par rapport au niveau de la mer), `accuracy` (incertitude en m, à 1 écart-type) et `precision` (résolution conseillée en m) ([Apple](https://developer.apple.com/documentation/coremotion/cmabsolutealtitudedata)).
  - Les valeurs d'`accuracy` ne sont pas chiffrées dans la doc : elles sont fournies à l'exécution.
- Clé Info.plist : **`NSMotionUsageDescription`**. Sans elle, l'app plante à l'appel. [Doc]

### `CMPedometer`

- Mises à jour : `startUpdates(from:withHandler:)` ([Apple](https://developer.apple.com/documentation/coremotion/cmpedometer/startupdates(from:withhandler:))) [Doc] :
  - Les données sont cumulées depuis la date de départ et livrées sur une file série.
  - Elles s'arrêtent quand l'app est suspendue et reprennent au retour.
- `CMPedometerData` donne `numberOfSteps`, `distance` (m), `currentPace` et `averageActivePace` (s/m), `currentCadence` (pas/s), `floorsAscended` et `floorsDescended` ([Apple](https://developer.apple.com/documentation/coremotion/cmpedometerdata)). [Doc]
- **Latence réelle** :
  - Non documentée dans la référence de l'API.
  - Une diapositive Apple de la WWDC 2014 annonce un nouveau nombre de pas et une nouvelle distance « every 2.5s » ([PDF Apple](https://devstreaming-cdn.apple.com/videos/wwdc/2014/612xxnsoq5fis79/612/612_motion_tracking_with_the_core_motion_framework.pdf)). Elle est ancienne.
  - À la WWDC 2016 (session 713, « Health and Fitness with Core Motion »), Apple explique que les pas ont un **délai intégré**, pour éviter les faux positifs ([transcription](https://nonstrict.eu/wwdcindex/wwdc2016/713/), qui signale de possibles erreurs de transcription ; la page vidéo d'Apple n'affiche plus cette session).
- **`CMPedometerEvent`** : `startEventUpdates(handler:)`, iOS 10 et plus ([Apple](https://developer.apple.com/documentation/coremotion/cmpedometerevent)) [Doc].
  - Chaque événement contient `date` et `type`, qui vaut `.pause` ou `.resume`.
  - Apple les présente comme des détections de départ et d'arrêt **à faible latence** (WWDC 2016).
- [Déduit] Pour la navigation à l'estime pas à pas, `CMPedometer` arrive trop tard. Il faut détecter les pas nous-mêmes sur l'accélération à 50–100 Hz, et garder `CMPedometer` pour calibrer la longueur de pas (distance / pas) et les événements pause et reprise.

### `CMMotionManager.startDeviceMotionUpdates(using:to:withHandler:)` et référentiels

- **Un seul `CMMotionManager` par app** ([Apple](https://developer.apple.com/documentation/coremotion/cmmotionmanager)). [Doc]
- `deviceMotionUpdateInterval` est plafonné par le matériel : Apple conseille de lire les `timestamp` pour connaître l'intervalle réel ([Apple](https://developer.apple.com/documentation/coremotion/cmmotionmanager/devicemotionupdateinterval)). Fréquence maximale « en général au moins 100 Hz ». [Doc]
- Les quatre référentiels ([Apple](https://developer.apple.com/documentation/coremotion/cmattitudereferenceframe)) [Doc] :
  - **`xArbitraryZVertical`** : Z vertical, X dans une direction quelconque fixée au démarrage. Utilise **moins de capteurs**, sans magnétomètre, et consomme moins que la version corrigée ([Apple](https://developer.apple.com/documentation/coremotion/cmattitudereferenceframe/xarbitraryzvertical)).
  - **`xArbitraryCorrectedZVertical`** : idem, mais **utilise le magnétomètre** pour améliorer le lacet sur la durée. Le magnétomètre doit être calibré ([Apple](https://developer.apple.com/documentation/coremotion/cmattitudereferenceframe/xarbitrarycorrectedzvertical)).
  - **`xMagneticNorthZVertical`** : X vers le nord magnétique. Core Motion demande à l'utilisateur de bouger l'appareil si le magnétomètre n'est pas calibré.
  - **`xTrueNorthZVertical`** : X vers le nord géographique. Demande en plus les services de localisation.
  - `CMDeviceMotion.heading` (0–360°) n'est valable qu'avec les deux derniers. Il est négatif avec les référentiels arbitraires ([Apple](https://developer.apple.com/documentation/coremotion/cmdevicemotion/heading)).
- **Lequel choisir en intérieur, avec des perturbations magnétiques ?** Apple ne documente pas le comportement des référentiels quand le champ est perturbé : **non documenté**.
- [Déduit] Sur un navire en acier, le champ local est déformé par la structure, et la composante terrestre tourne par rapport au navire à chaque changement de cap. Deux référentiels risquent d'injecter ces erreurs dans le cap : `xMagneticNorthZVertical`, celui imposé par expo-sensors, et `xArbitraryCorrectedZVertical`. Notre choix :
  - **`xArbitraryZVertical`** (gyroscope et accéléromètre seulement) pour le cap relatif.
  - Une dérive lente, corrigée par les recalages : orientation connue des panneaux QR et recalage sur le plan.
  - Le champ calibré (`magneticField`, avec sa qualité de calibration) est enregistré à part, pour détecter les perturbations ou les utiliser comme empreintes.
  - À valider par un essai : même parcours, deux référentiels, comparaison du cap.
- [Déduit] Le gyroscope mesure aussi les virages du navire lui-même. En croisière ils sont lents, mais à l'approche du port ils faussent le cap « par rapport au navire ».

---

## 4. Scan de QR code

### En natif : `expo-camera` (58.0.14)

- Composant `CameraView` ([Expo](https://docs.expo.dev/versions/latest/sdk/camera/)) [Doc] :
  - `barcodeScannerSettings={{ barcodeTypes: ['qr'] }}`.
  - `onBarcodeScanned(result)` reçoit `{ type, data, bounds, cornerPoints }`.
  - Permission par `useCameraPermissions()`. Clé Info.plist **`NSCameraUsageDescription`**, remplie par l'option `cameraPermission` du plugin.
- Variante : `launchScanner()` ouvre le scanner système, qui repose sur `DataScannerViewController` (VisionKit, iOS 16 et plus). [Doc]
- Latence et fréquence d'analyse : non documentées.

```tsx
<CameraView
  style={{ flex: 1 }}
  barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
  onBarcodeScanned={({ data }) => envoyerALaWebView({ type: 'qr', data })}
/>
```

- [Déduit] Si ARKit tourne déjà (section 7), mieux vaut ne pas ouvrir une deuxième session caméra. Deux pistes :
  - décoder le QR dans `ARFrame.capturedImage` avec Vision : `DetectBarcodesRequest` (iOS 18 et plus) ou `VNDetectBarcodesRequest` ([Apple](https://developer.apple.com/documentation/vision/detectbarcodesrequest), [Apple](https://developer.apple.com/documentation/arkit/arframe/capturedimage)) ;
  - déclarer les panneaux comme `detectionImages` d'ARKit, qui renvoie leur **position et leur orientation 3D** (`ARImageAnchor`), jusqu'à environ 100 images ([Apple](https://developer.apple.com/documentation/arkit/arworldtrackingconfiguration/detectionimages)).

  La cohabitation d'ARKit et d'`AVCaptureSession`, que crée expo-camera, n'est **pas documentée**.

### Dans la WebView (WKWebView)

- **`getUserMedia` est disponible** dans WKWebView depuis iOS 14.3. WebKit l'expose automatiquement si l'app hôte sait elle-même capturer la vidéo ([WebKit, 23 novembre 2020](https://webkit.org/blog/11353/mediarecorder-api/)). [Doc]
  - L'app hôte doit donc déclarer `NSCameraUsageDescription`. [Déduit]
  - La décision de permission passe par `WKUIDelegate.webView(_:requestMediaCapturePermissionFor:initiatedByFrame:type:decisionHandler:)` (iOS 15 et plus). Si l'hôte ne l'implémente pas, le système demande à l'utilisateur ([Apple](https://developer.apple.com/documentation/webkit/wkuidelegate/webview(_:requestmediacapturepermissionfor:initiatedbyframe:type:decisionhandler:))). [Doc]
  - Dans react-native-webview, la prop `mediaCapturePermissionGrantType` règle ce comportement (section 5).
- **`BarcodeDetector` n'existe pas par défaut dans WebKit.** Dans Safari 17 et plus, il est derrière le réglage expérimental « Shape Detection API ». L'entrée iOS renvoie à cette même donnée ([MDN BCD](https://github.com/mdn/browser-compat-data/blob/main/api/BarcodeDetector.json)). [Doc] Dans la page web, il faut donc une bibliothèque JS de décodage.
- [Observé] Des bogues ont été signalés après iOS 14.3 : vidéo noire, `NotAllowedError` ([WebKit 220184](https://bugs.webkit.org/show_bug.cgi?id=220184), [WebKit 221031](https://bugs.webkit.org/show_bug.cgi?id=221031)). Ils sont anciens, mais il faut tester tôt.

---

## 5. WebView : `react-native-webview`

### Version

- **14.0.1** porte l'étiquette `latest` sur npm (publiée le 20/06/2026). C'est aussi la version embarquée par Expo SDK 58, et par SDK 59 en préversion (`bundledNativeModules.json`). `npx expo install react-native-webview` installe donc 14.0.1. [Observé sur npm]
- Des versions plus récentes existent avec l'étiquette `next`, jusqu'à **17.1.0** (04/11/2026) ([versions GitHub](https://github.com/react-native-webview/react-native-webview/releases)) :
  - le mainteneur garde 14 comme `latest` depuis la 15.0.0 ;
  - la 16.0.0 retire l'ancienne architecture ;
  - la 17.0.0 exige React Native 0.80.
  - Pour la démo : rester sur 14.0.1.

### Communication

D'après la doc ([guide](https://github.com/react-native-webview/react-native-webview/blob/master/docs/Guide.md#communicating-between-js-and-native), [référence](https://github.com/react-native-webview/react-native-webview/blob/master/docs/Reference.md)) [Doc] :

- **Web → RN** : `window.ReactNativeWebView.postMessage(chaine)`, reçu dans la prop `onMessage` (`event.nativeEvent.data`).
  - Un seul argument, **forcément une chaîne**.
  - `onMessage` doit être défini, sinon `window.ReactNativeWebView` n'est pas injecté.
- **RN → Web** :
  - la méthode `injectJavaScript(str)`, qui appelle `evaluateJavaScript` de WKWebView sur iOS ;
  - les props `injectedJavaScript`, qui s'exécute une fois après le chargement, `injectedJavaScriptBeforeContentLoaded` et `injectedJavaScriptObject` (un objet JSON lisible avant le chargement).
- La référence mentionne aussi une méthode `postMessage(str)`, mais elle ne précise pas comment la page la reçoit. Nous utiliserons `injectJavaScript`, dont le fonctionnement est documenté.

```tsx
// Côté app hôte (React Native)
const ref = useRef<WebView>(null);
// appelé au plus toutes les 50 ms avec l'état fusionné, pas les mesures brutes
const pousser = (etat: object) =>
  ref.current?.injectJavaScript(`window.__reperage && window.__reperage(${JSON.stringify(etat)}); true;`);

<WebView
  ref={ref}
  source={{ uri: URL_DU_MODULE }}
  onMessage={(e) => traiter(JSON.parse(e.nativeEvent.data))}
  allowsInlineMediaPlayback
  mediaCapturePermissionGrantType="grantIfSameHostElsePrompt"
  webviewDebuggingEnabled={__DEV__}
/>
```

```js
// Côté module web
window.__reperage = (etat) => { /* x, y, pont, cap, qualité */ };
window.ReactNativeWebView?.postMessage(JSON.stringify({ type: 'pret' }));
```

### Performances à environ 20 messages par seconde

- **Non documentées**, et aucune mesure publiée trouvée.
- [Déduit] Le coût vient surtout de la sérialisation en chaîne et de l'évaluation JS dans un autre processus. Notre plan :
  - envoyer l'état **fusionné** (position, pont, cap, qualité) à 10–20 Hz, pas les mesures brutes à 100 Hz ;
  - regrouper les messages ;
  - mesurer dans un build *release*, comme le conseille React Native pour toute mesure de performance ([React Native](https://reactnative.dev/docs/performance)).

### Autres props utiles

- **`allowsInlineMediaPlayback`** : `false` par défaut. Il faut le mettre à `true` pour afficher l'aperçu caméra dans la page, et ajouter l'attribut `playsinline` sur la balise vidéo. Apple confirme la valeur par défaut `false` sur iPhone ([Apple](https://developer.apple.com/documentation/webkit/wkwebviewconfiguration/allowsinlinemediaplayback)). [Doc]
- **`mediaCapturePermissionGrantType`** (iOS 15 et plus) : `prompt` par défaut, aussi `grant`, `deny`, `grantIfSameHostElsePrompt`, `grantIfSameHostElseDeny`. [Doc]
- **`webviewDebuggingEnabled`** : permet l'inspection de la page avec l'inspecteur web de Safari. [Doc]

### Capteurs dans la WebView

- **Orientation et mouvement** :
  - `DeviceOrientationEvent.requestPermission()` doit être déclenché par un geste de l'utilisateur, par exemple un clic ([MDN](https://developer.mozilla.org/docs/Web/API/DeviceOrientationEvent/requestPermission_static)). Les données MDN l'indiquent à partir d'iOS 14.5 ([MDN BCD](https://github.com/mdn/browser-compat-data/blob/main/api/DeviceOrientationEvent.json)).
  - Côté app hôte, la décision passe par `WKUIDelegate.webView(_:requestDeviceOrientationAndMotionPermissionFor:…)` (iOS 15 et plus) ; sans implémentation, le système demande à l'utilisateur ([Apple](https://developer.apple.com/documentation/webkit/wkuidelegate/webview(_:requestdeviceorientationandmotionpermissionfor:initiatedbyframe:decisionhandler:))). [Doc]
  - La référence de react-native-webview ne propose aucune prop pour cette décision.
- **Indisponibles dans Safari et WKWebView** : Web Bluetooth, et les API `Magnetometer` et `AbsoluteOrientationSensor` ([MDN BCD](https://github.com/mdn/browser-compat-data/tree/main/api)). Aucune API web ne donne le baromètre, le podomètre, les iBeacons, l'UWB ou ARKit. [Doc]
- Option propre à Expo : les « DOM components » (`'use dom'`) affichent un composant web React dans une WebView avec des props sérialisées ([Expo](https://docs.expo.dev/guides/dom-components/)).
  - [Déduit] Pratique pour un prototype, mais l'app de Corsica Ferries utilise une WebView classique.
  - Notre module doit donc rester une page web autonome qui parle par `postMessage` et `injectJavaScript`.

---

## 6. Bluetooth et balises

### a) Annoncer un iBeacon depuis un iPhone

- Recette Apple ([Apple](https://developer.apple.com/documentation/corelocation/turning-an-ios-device-into-an-ibeacon-device)) [Doc] :
  1. Créer une `CLBeaconRegion` (UUID, major, minor), par exemple avec `CLBeaconIdentityConstraint`.
  2. Appeler `peripheralData(withMeasuredPower: nil)`. `nil` signifie la puissance par défaut mesurée à 1 m.
  3. Passer le dictionnaire à `CBPeripheralManager.startAdvertising(_:)`, après avoir vérifié l'état dans `peripheralManagerDidUpdateState`.
- **Premier plan seulement** : Apple réserve l'usage aux apps qui restent au premier plan. Si l'utilisateur quitte l'app, l'émission s'arrête. [Doc]
- Apple ajoute qu'en arrière-plan, CoreBluetooth n'annonce plus le nom local et range tous les UUID de service dans une zone de débordement ([Apple](https://developer.apple.com/documentation/corebluetooth/cbperipheralmanager/startadvertising(_:))). [Doc]
- Clé Info.plist : `NSBluetoothAlwaysUsageDescription` ([Apple](https://developer.apple.com/documentation/bundleresources/information-property-list/nsbluetoothalwaysusagedescription)). [Doc]
- iOS change régulièrement l'identifiant Bluetooth de l'appareil. Pendant 2 s, le récepteur peut voir deux balises pour le même iPhone ; l'ancienne disparaît en moins de 10 s. [Doc]

```swift
let contrainte = CLBeaconIdentityConstraint(uuid: uuid, major: 9, minor: 1)   // pont 9, point 1
let region = CLBeaconRegion(beaconIdentityConstraint: contrainte, identifier: "balise-demo")
peripheralManager.startAdvertising(region.peripheralData(withMeasuredPower: nil) as? [String: Any])
```

### b) Détecter des iBeacons avec CoreLocation

- Appel : `CLLocationManager.startRangingBeacons(satisfying: CLBeaconIdentityConstraint(uuid:major:minor:))`. Major et minor sont optionnels et servent alors de jokers ([Apple](https://developer.apple.com/documentation/corelocation/clbeaconidentityconstraint)). [Doc]
- Résultats : `locationManager(_:didRange:satisfying:)` ([Apple](https://developer.apple.com/documentation/corelocation/cllocationmanagerdelegate/locationmanager(_:didrange:satisfying:))). [Doc]
- Champs de `CLBeacon` ([Apple](https://developer.apple.com/documentation/corelocation/clbeacon)) [Doc] :
  - `uuid`, `major`, `minor`, `timestamp`.
  - `rssi` : **moyenne** des échantillons reçus depuis le dernier rapport, en dB.
  - `accuracy` : en mètres, sert à **départager** deux balises de même proximité. Apple déconseille de s'en servir pour une position précise : la valeur fluctue avec les interférences, et elle est négative si elle est inconnue.
  - `proximity` : `unknown`, `immediate`, `near` ou `far`.
- Apple prévient aussi : le signal est atténué par les murs, les portes et l'eau, y compris le corps humain. Le guide (archivé) conseille de mesurer la distance aux balises seulement au premier plan ([guide Apple archivé](https://developer.apple.com/library/archive/documentation/UserExperience/Conceptual/LocationAwarenessPG/RegionMonitoring/RegionMonitoring.html)). [Doc]
- **Fréquence** : Apple dit seulement que la méthode est appelée quand une balise apparaît, disparaît ou change de proximité. Le rythme de 1 Hz est [Observé] ([réponse Stack Overflow, copie d'archive](https://kiwix.lema.org/stackoverflow.com_en_all_2023-11/questions/21260955/ranging-beacons-interval)).
- Autorisation : l'exemple d'Apple appelle `requestWhenInUseAuthorization()`, donc il faut la clé `NSLocationWhenInUseUsageDescription` ([Apple](https://developer.apple.com/documentation/corelocation/ranging-for-beacons)). Pour être relancé par la surveillance de région, il faut en plus l'autorisation « Toujours » et le mode d'arrière-plan `location` ([Apple](https://developer.apple.com/documentation/corelocation/determining-the-proximity-to-an-ibeacon-device)). [Doc]
- Depuis iOS 17, `CLMonitor` avec `CLBeaconIdentityCondition` remplace la surveillance de région ([Apple](https://developer.apple.com/documentation/corelocation/clbeaconidentitycondition)). [Doc]

### c) Pourquoi CoreBluetooth ne voit pas les trames iBeacon

- La référence de l'API ne le dit pas.
- Un ingénieur Apple l'a écrit sur les forums officiels (août 2025) : CoreBluetooth **filtre volontairement** les iBeacons ([forum Apple](https://developer.apple.com/forums/thread/797505)). [Doc, réponse d'Apple sur forum]
- Observation de 2013 : CoreBluetooth signale l'appareil, mais sans les données fabricant, donc sans UUID, major ni minor ([Radius Networks](https://developer.radiusnetworks.com/2013/10/21/corebluetooth-doesnt-let-you-see-ibeacons.html)). [Observé]
- Conséquence : les iBeacons se lisent **uniquement via CoreLocation**.

### d) Ce qu'une app iOS voit des autres téléphones

- Un pair Bluetooth est identifié par un **UUID que le système attribue localement** à la première rencontre, pas par son adresse MAC ([Apple](https://developer.apple.com/documentation/corebluetooth/cbpeer/identifier)). iOS change aussi périodiquement l'identifiant Bluetooth pour protéger la vie privée (voir a). [Doc]
- Filtrage des annonces Continuity : **non documenté**. Un ingénieur Apple a répondu en janvier 2025 que le détail des annonces des produits Apple n'est pas documenté ([forum Apple](https://developer.apple.com/forums/thread/772710)).
- Si les autres téléphones ont **notre** app au premier plan, ils peuvent annoncer un UUID de service. En arrière-plan, cet UUID passe dans la zone de débordement, que seul un appareil iOS qui cherche explicitement ce service voit ([Apple](https://developer.apple.com/documentation/corebluetooth/cbperipheralmanager/startadvertising(_:))). [Doc]
- Depuis iOS 26, une app qui lance une Live Activity garde en arrière-plan les privilèges Bluetooth du premier plan, par exemple le scan sans UUID ([Apple](https://developer.apple.com/documentation/corebluetooth)). [Doc]
- [Déduit] Compter les passagers par le Bluetooth de leurs téléphones n'est pas fiable sur iOS : identifiants locaux et changeants, formats Apple non documentés.

### e) Bibliothèques React Native

- **`react-native-ble-plx` 3.5.1** (18/02/2026, [npm](https://www.npmjs.com/package/react-native-ble-plx)) :
  - Plugin Expo séparé `@config-plugins/react-native-ble-plx` 7.0.0, avec les options `isBackgroundEnabled`, `modes` (`peripheral`, `central`) et `bluetoothAlwaysPermission`.
  - Ne fonctionne pas dans Expo Go.
  - Le tableau de compatibilité du README s'arrête à « Expo 51 » : la compatibilité avec SDK 58 est **non documentée**.
  - Elle repose sur CoreBluetooth, donc **elle ne voit pas les iBeacons**.
- **`expo-beacon` 1.1.0** (créé en mars 2026, un seul mainteneur) annonce le scan d'iBeacons sur iOS et Android. Non évalué.
- [Déduit] Pour les iBeacons, un module Swift local d'une cinquantaine de lignes (CoreLocation) est plus sûr qu'une dépendance peu suivie.

### f) Cadre CNIL et RGPD pour compter des appareils

- **Recommandations CNIL du 24 février 2020** sur la mesure d'audience et de fréquentation dans les espaces accessibles au public ([CNIL](https://www.cnil.fr/fr/dispositifs-de-mesure-daudience-et-de-frequentation-dans-des-espaces-accessibles-au-public-la-cnil)). [Doc]
  - Elles visent les dispositifs qui captent des identifiants de terminaux (adresse MAC) pour produire des statistiques agrégées.
  - La page cite les adresses MAC et le Wi-Fi, pas le Bluetooth.
  - Trois cas :
    1. **Anonymisation à bref délai**, au plus 5 minutes : l'intérêt légitime peut suffire, avec un droit d'opposition préalable.
    2. **Pseudonymisation immédiate**, avec sel ou clé, puis anonymisation ou destruction en fin de journée (24 h au plus) : intérêt légitime possible, avec information et opposition avant et après.
    3. **Sinon, consentement** libre, éclairé et spécifique.
  - L'information doit être visible sur place. L'opposition doit être effective : désactiver son Wi-Fi n'est pas une modalité acceptable.
- **Conseil d'État, 8 février 2017, n° 393714** : il rejette le recours de JCDecaux contre le refus de la CNIL. Le projet comptait les piétons par leurs adresses MAC Wi-Fi ; une donnée n'est anonyme que si l'on ne peut plus individualiser une personne ni relier deux enregistrements ([Conseil d'État](https://www.conseil-etat.fr/fr/arianeweb/CE/decision/2017-02-08/393714)). [Doc]
- **Recommandations CNIL sur les applications mobiles** (24 septembre 2024, modifiées le 8 avril 2025) : elles articulent les permissions techniques du système (dont la géolocalisation) et le consentement pour les traitements non nécessaires au service ([CNIL](https://www.cnil.fr/fr/recommandations-applications-mobiles)). [Doc]
- [Déduit] Pour la démo, on ne compte **pas** les téléphones des autres passagers. Le repérage du passager reste sur son téléphone : aucune position n'est envoyée, sauf choix explicite. L'idée « zones où il y a le plus de monde » n'utilise donc pas de scan Bluetooth.

---

## 7. ARKit sans affichage

- **Oui, c'est documenté.** Avec un rendu personnalisé, on crée soi-même la session ([Apple](https://developer.apple.com/documentation/arkit/arsession)) [Doc] :
  - `let session = ARSession(); session.delegate = self`, puis `session.run(ARWorldTrackingConfiguration())`.
  - Le délégué reçoit chaque `ARFrame` dans `session(_:didUpdate:)`. Apple précise que cette méthode sert justement quand on fournit son propre affichage ([Apple](https://developer.apple.com/documentation/arkit/arsessiondelegate/session(_:didupdate:)-9v2kw)).
  - `frame.camera.transform` (`simd_float4x4`) donne la position et l'orientation de la caméra dans le repère du monde ([Apple](https://developer.apple.com/documentation/arkit/arcamera/transform)).
- Le suivi est une **odométrie visuelle et inertielle** qui combine capteurs de mouvement et analyse d'image ([Apple](https://developer.apple.com/documentation/arkit/understanding-world-tracking)). [Doc]
- Il se dégrade face à un mur uni, dans l'obscurité ou en mouvement trop rapide. `ARCamera.TrackingState.Reason` vaut alors `insufficientFeatures`, `excessiveMotion`, etc. ([Apple](https://developer.apple.com/documentation/arkit/arcamera/trackingstate-swift.enum/reason)). [Doc]
- Permission : `NSCameraUsageDescription`. ARKit demande l'accès à la caméra au premier lancement de session ([Apple](https://developer.apple.com/documentation/arkit/verifying-device-support-and-user-permission)). [Doc]
- **Précision et dérive : non documentées par Apple**, qui reste qualitatif.
- Mesure publiée [Observé] : Feigl et al. ont comparé ARKit, ARCore et HoloLens à une référence optique, dans un hall industriel de 1 600 m² avec des trajets de 60 m ([GRAPP 2020, DOI 10.5220/0008989903070318](https://www.scitepress.org/Papers/2020/89899/89899.pdf)).
  - Erreur moyenne d'environ **17 m pour 120 m** parcourus.
  - Erreur d'échelle jusqu'à 14,4 cm par mètre.
- Atouts documentés pour nous :
  - `ARWorldMap` sauvegarde puis recharge une carte de l'espace pour se relocaliser ([Apple](https://developer.apple.com/documentation/arkit/arworldmap)).
  - `detectionImages` reconnaît des images connues, par exemple les panneaux, et donne leur pose (section 4).
- **Sur un navire en mouvement : non documenté.** [Déduit] La centrale inertielle ressent le roulis et le tangage, alors que la caméra voit un intérieur immobile par rapport au navire. À tester avant d'en dépendre.
- **`ARGeoTrackingConfiguration`** : inutilisable à bord. Apple précise que le géosuivi se fait **exclusivement en extérieur**, avec une connexion internet, dans des zones couvertes par l'imagerie Apple prise depuis la rue ([Apple](https://developer.apple.com/documentation/arkit/argeotrackingconfiguration)). [Doc]
- **ViroReact (ReactVision)** : `@reactvision/react-viro` 3.4.0 (03/12/2026). Dépendances attendues : `expo >=58 <59` et `react-native >=0.88 <0.89`, donc compatible avec SDK 58 ; cible iOS 15.1 et plus ; un kit de démarrage Expo existe ([npm](https://www.npmjs.com/package/@reactvision/react-viro)). [Doc]
  - Elle affiche une scène AR : ce n'est pas un suivi sans affichage.
  - Elle envoie par défaut une requête de télémétrie à chaque montage d'un navigateur de scène. L'option de plugin `"telemetry": false` la coupe. [Doc]
  - [Déduit] Pour ne récupérer que `camera.transform`, un module Swift local est plus simple.

---

## 8. UWB : NearbyInteraction

- **Distance et direction entre deux iPhones : oui**, avec `NINearbyPeerConfiguration(peerToken:)` passé à `NISession.run(_:)` ([Apple](https://developer.apple.com/documentation/nearbyinteraction/ninearbypeerconfiguration)). [Doc]
- L'iPhone 15 a la **puce UWB de deuxième génération** ([Apple](https://developer.apple.com/documentation/nearbyinteraction/extending-advanced-direction-finding-and-ranging)). [Doc]
- **Conditions** ([Apple](https://developer.apple.com/documentation/nearbyinteraction/initiating-and-maintaining-a-session)) [Doc] :
  1. **Échange des jetons.** Chaque app envoie le `discoveryToken` de sa session par un canal de notre choix : Multipeer Connectivity, CoreBluetooth ou un serveur. Avec Multipeer, il faut les clés `NSBonjourServices` et `NSLocalNetworkUsageDescription` ([Apple](https://developer.apple.com/documentation/nearbyinteraction/discovering-peers-with-multipeer-connectivity)).
  2. **Permission.** L'utilisateur doit accepter le partage de position avec un pair. Clé `NSNearbyInteractionUsageDescription` ([Apple](https://developer.apple.com/documentation/bundleresources/information-property-list/nsnearbyinteractionusagedescription)).
  3. **Premier plan.** En arrière-plan, la session est suspendue (`sessionWasSuspended`). Exceptions : pair ou accessoire appairé et connecté en Bluetooth LE, ou iOS 18.4 et plus avec une Live Activity et le mode d'arrière-plan `nearby-interaction` ([Apple](https://developer.apple.com/documentation/nearbyinteraction)).
  4. **Vérifier le matériel** avec `NISession.deviceCapabilities.supportsPreciseDistanceMeasurement` et `supportsDirectionMeasurement`.
- **Mesures** ([Apple](https://developer.apple.com/documentation/nearbyinteraction/ninearbyobject)) [Doc] :
  - `distance` en mètres, ou `nil`.
  - `direction` : un vecteur unitaire, ou `nil`.
  - `horizontalAngle` et `verticalDirectionEstimate`.
- **Précision : non documentée.** La portée dépend de l'environnement et de la vue directe ([Apple](https://developer.apple.com/documentation/nearbyinteraction/ninearbyobject/distance-9atp7)). Apple précise que la mesure n'est pas sécurisée. [Doc]
- **Distance étendue (EDM)**, iOS 17 et plus : les deux appareils doivent avoir la puce de deuxième génération, et une seule session de ce type est possible à la fois. [Doc]
- **Assistance caméra** (iOS 16 et plus) : `isCameraAssistanceEnabled` combine ARKit et UWB. [Doc]

```swift
let session = NISession(); session.delegate = self
// envoyer session.discoveryToken au pair, recevoir le sien :
session.run(NINearbyPeerConfiguration(peerToken: jetonDuPair))
// func session(_ s: NISession, didUpdate objets: [NINearbyObject]) { objets.first?.distance }
```

- **Accessoires tiers** : `NINearbyAccessoryConfiguration`, selon la spécification « Nearby Interaction with UWB Interoperability ». Apple ne nomme aucun fabricant de puces et renvoie vers son fournisseur UWB ([Apple](https://developer.apple.com/nearby-interaction/)). [Doc]
- **Channel Sounding Bluetooth** (iOS 27) : distance avec un accessoire Bluetooth 6.0 appairé par AccessorySetupKit. À vérifier sur l'appareil avec `supportsBluetoothChannelSounding` ([Apple](https://developer.apple.com/documentation/nearbyinteraction/nidevicecapability/supportsbluetoothchannelsounding)). [Doc]
- **DL-TDOA** (iOS 26 et plus), le plus intéressant pour un navire équipé ([Apple](https://developer.apple.com/documentation/nearbyinteraction/dl-tdoa-ranging)) [Doc] :
  - Apple annonce une position « sous le mètre ».
  - Il faut des **ancres UWB installées**, conformes à IEEE 802.15.4z.
  - **Plus d'entitlement depuis iOS 27.**
  - Autorisation de localisation obligatoire.
  - Depuis iOS 27.2, la session peut démarrer en arrière-plan pendant 30 s, par exemple à l'entrée dans une région iBeacon.

---

## 9. Android, en bref

- **Wi-Fi RTT** (`WifiRttManager`, Android 9 et plus) ([Android](https://developer.android.com/develop/connectivity/wifi/wifi-rtt)) [Doc] :
  - Mesure la distance aux bornes compatibles IEEE 802.11mc (FTM), et 802.11az depuis Android 15.
  - Avec 3 bornes ou plus, la multilatération donne une position « typiquement à 1–2 m ».
  - Permissions : `NEARBY_WIFI_DEVICES` (cible Android 13 et plus), sinon `ACCESS_FINE_LOCATION`. Localisation et scan Wi-Fi activés.
  - Premier plan ou service de premier plan ; limité en arrière-plan.
  - [Déduit] Dépend entièrement des bornes installées à bord.
- **Baromètre** : `Sensor.TYPE_PRESSURE`, avec `values[0]` en hPa ([Android](https://developer.android.com/develop/sensors-and-location/sensors/sensors_environment)). Expo ne fournit `relativeAltitude` que sur iOS. [Doc]
- **`Sensor.TYPE_STEP_DETECTOR`** ([Android](https://developer.android.com/develop/sensors-and-location/sensors/sensors_motion)) [Doc] :
  - Un événement à chaque pas, avec une latence « attendue sous 2 s ».
  - `TYPE_STEP_COUNTER` est plus précis mais a jusqu'à 10 s de latence.
  - Permission `ACTIVITY_RECOGNITION` depuis Android 10.

---

## 10. État de l'art du repérage intérieur sans infrastructure

Chaîne classique :

1. **Navigation à l'estime** (PDR) : détection des pas, longueur de pas, cap.
2. **Recalage sur le plan** (map matching), souvent par filtre particulaire : les particules qui traversent un mur meurent.
3. **Détection d'étage** par baromètre.
4. **Recalages absolus** quand c'est possible : QR, balises, empreintes magnétiques.

Ordres de grandeur publiés :

1. **Intégrer l'accélération brute est inutilisable.** La dérive d'une centrale inertielle MEMS haut de gamme dépasse typiquement 100 m au bout d'une minute. Cette erreur croît comme le cube du temps (ils citent une source). Détecter les pas la rend linéaire en nombre de pas ([Woodman et Harle, UbiComp 2008](https://www.cl.cam.ac.uk/research/dtg/www/files/publications/public/ojw28/Main-PersonalRedist.pdf)).
2. **Navigation à l'estime seule : erreur médiane d'environ 1 % de la distance parcourue.** C'est la médiane des études revues, avec des extrêmes de 0,07 % et 10,07 %. Les capteurs sont portés sur le corps, souvent au pied, et les métriques ne sont pas homogènes ([Hou et Bergmann, « Pedestrian Dead Reckoning With Wearable Sensors: A Systematic Review », IEEE Sensors Journal 21(1), 2021, DOI 10.1109/JSEN.2020.3014955](https://ora.ox.ac.uk/objects/uuid:73b860e5-6914-4f2f-9293-e14b10752a5d)).
3. **Recalage sur le plan par filtre particulaire** : centrale au pied, modèle du bâtiment et filtre particulaire. Erreur **< 0,5 m 75 % du temps et < 0,73 m 95 % du temps**, dans un bâtiment de 8 725 m² sur 3 étages, sans connaître le point de départ ([Woodman et Harle 2008](https://www.cl.cam.ac.uk/research/dtg/www/files/publications/public/ojw28/Main-PersonalRedist.pdf)). C'est avec une centrale au pied, pas un téléphone tenu en main.
4. **Compétition IPIN.** Le classement se fait sur le 3e quartile de l'erreur, avec une **pénalité de 15 m par étage faux** ([Potortì et al., IEEE Sensors Journal 2021, DOI 10.1109/JSEN.2021.3083149](https://zenodo.org/records/4948278)).
   - Smartphone en temps réel, 2017 : meilleur 3e quartile de 8,8 ([résultats EvAAL](https://evaal.isti.cnr.it/2017/results/detailed-results)). La page ne donne pas l'unité de ce tableau ; le score est en mètres dans les autres éditions.
   - Centre commercial de Nantes, 2018 ([Renaudin et al., IEEE Access 2019, DOI 10.1109/ACCESS.2019.2944389](https://doi.org/10.1109/ACCESS.2019.2944389)) : en temps réel, 11,70 m (piste « caméra ») et 5,50 m (piste « sans caméra ») ; en différé avec données de smartphone, 0,90 m.
   - Différé, 2020 : 1 m pour la piste smartphone ([Potortì et al. 2021](https://zenodo.org/records/4948278)).
   - [Déduit] En conditions réelles et en temps réel avec un téléphone, s'attendre à **plusieurs mètres**. Le sous-mètre ne s'obtient qu'en différé ou avec une centrale au pied.
5. **Détection d'étage par baromètre** ([Xia et al., Sensors 15(4), 2015, DOI 10.3390/s150407857](https://www.mdpi.com/1424-8220/15/4/7857)) :
   - Bruit RMS d'un capteur BMP180 : 0,03 hPa.
   - Sur une courte fenêtre, la pression atmosphérique bouge de moins de 0,1 hPa en 10 min (chiffre tiré d'une étude citée).
   - Les auteurs déploient des baromètres de référence à chaque étage, parce que calculer la hauteur par la formule barométrique n'était pas assez précis sur 20 jours d'essai.
   - [Déduit, calcul] Près du niveau de la mer, Δh ≈ Δp / (ρ·g) ≈ 100 Pa / (1,2 × 9,81) ≈ 8,5 m par hPa. Un étage de 3 m vaut donc environ 0,35 hPa, à peu près 4 fois la variation météo sur 10 min et plus de 10 fois le bruit du capteur. Sur plusieurs heures, la météo fait dériver l'altitude relative : il faut raisonner en **sauts** de pression (escaliers, ascenseurs) et recaler à chaque QR.
   - La hauteur réelle entre deux ponts du Mega Serena n'est pas dans nos fichiers : à mesurer à bord.
   - À bord, la ventilation, les portes étanches et la houle peuvent perturber la pression : **non documenté**, à mesurer.
6. **Empreintes magnétiques (IndoorAtlas)** ([IndoorAtlas](https://indooratlas.freshdesk.com/support/solutions/articles/36000079590-indooratlas-positioning-overview)) [Doc éditeur] :
   - La position est calculée en comparant les capteurs à des « cartes de signaux » : empreintes géomagnétiques, PDR, Wi-Fi, balises BLE, baromètre, et odométrie visuelle en mode AR.
   - Les cartes sont relevées avec l'app Android MapCreator 2.
   - Sur iOS, un positionnement multi-étage précis n'est « en général garanti » qu'avec des balises BLE.
   - Cette page ne donne **aucun chiffre** de précision.
   - [Déduit] Sur un navire, l'empreinte de la coque bouge avec le navire, mais la composante terrestre change à chaque changement de cap. Une carte relevée à quai risque de ne plus correspondre en mer : à tester.

---

## 11. Formats de données de plans d'intérieur

- **Apple IMDF** (Indoor Mapping Data Format), devenu standard communautaire OGC : version 1.0.0, publiée le 18/02/2021 ([OGC 20-094](https://docs.ogc.org/cs/20-094/index.html)). [Doc]
  - Types d'entités : Venue, Building, Footprint, Level, Unit, Fixture, Section, Geofence, Kiosk, Detail, Opening, Amenity, Anchor, Occupant, Address, Relationship.
  - **`level`** : un niveau, c'est-à-dire un plancher. Géométrie polygonale. Propriété `ordinal` : la position dans l'empilement des étages ([OGC](https://docs.ogc.org/cs/20-094/Level/index.html)).
  - **`unit`** : un espace délimité par un mur, une limite physique ou une limite juridique. Polygone, rattaché à `level_id`, avec `category` et `accessibility` ([OGC](https://docs.ogc.org/cs/20-094/Unit/index.html)).
  - **`opening`** : une entrée (porte, portillon, seuil). Ligne, avec `door` et `access_control` ([OGC](https://docs.ogc.org/cs/20-094/Opening/index.html)).
  - **`amenity`** : un service ponctuel. Point, avec `category`, `hours` et `unit_ids` ([OGC](https://docs.ogc.org/cs/20-094/Amenity/index.html)).
  - **`anchor`** : le point d'affichage préféré d'une adresse ou d'un équipement. Point situé dans une `unit` ([OGC](https://docs.ogc.org/cs/20-094/Anchor/index.html)).
  - **Coordonnées** : IMDF « se conforme à RFC 7946 », le standard GeoJSON. RFC 7946 impose **WGS 84 en longitude et latitude** ; un autre système n'est admis que par accord préalable entre les parties ([RFC 7946, §4](https://www.rfc-editor.org/rfc/rfc7946#section-4)).
- **OGC IndoorGML** ([OGC](https://www.ogc.org/standards/indoorgml/)) [Doc] :
  - Versions 1.0 (2015), 1.1 (19-011r4) et **2.0 Partie 1, modèle conceptuel** (22-045r5, publiée le 28/08/2025, [OGC](https://docs.ogc.org/is/22-045r5/22-045r5.html)).
  - Le modèle décrit des **espaces cellulaires** (cellules, frontières) et leur **graphe dual** d'adjacence et de connectivité. Ce graphe sert de réseau de navigation, logique ou géométrique, et un module « Navigation » s'y ajoute.
  - La Partie 2 doit fournir les encodages GML, SQL et JSON. Nous n'avons trouvé aucune version ratifiée de la Partie 2 ni d'IndoorJSON, à vérifier sur le portail OGC.
  - La Partie 1 ne fixe pas de système de coordonnées.

**Lequel pour un navire en coordonnées locales ?** [Déduit]

- IMDF est pensé pour des bâtiments fixes, géoréférencés en longitude et latitude. Un navire bouge : il faudrait inventer un faux géoréférencement, ou invoquer l'« accord préalable » de RFC 7946.
- IndoorGML convient mieux sur le fond (graphe de navigation), mais seule la Partie 1, conceptuelle, est publiée. Trop lourd pour un hackathon.
- **Proposition :**
  - un JSON maison de type GeoJSON, en **mètres dans le repère du navire** (x depuis l'arrière, y depuis l'axe, numéro de pont) ;
  - le **vocabulaire d'IMDF** : `level` = pont, `unit` = cabine ou espace, `opening` = porte, `amenity` = service, `anchor` = panneau QR, avec sa position et son orientation ;
  - un **graphe de navigation** inspiré d'IndoorGML : nœuds aux portes, escaliers et ascenseurs, arêtes le long des coursives. Il sert au calcul d'itinéraire, au mode PMR (arêtes sans marches) et au recalage par filtre particulaire.
- Les plans SVG fournis (`docs/fournis/MSE-DECK-*.svg`) ont un `viewBox` de 330 × 1750. Leur en-tête ne donne pas d'échelle en mètres : il faudra la calibrer, par exemple avec la longueur du navire ou une mesure à bord.

---

## Ce que ça change pour l'architecture

1. **L'app hôte est obligatoire pour le repérage.**
   - Dans la WebView iOS, on n'a que l'orientation, les accélérations et la caméra (`getUserMedia`, sans `BarcodeDetector`).
   - Baromètre, podomètre, balises, UWB et ARKit sont natifs seulement.
   - Le module web reçoit un **état fusionné** (x, y, pont, cap, qualité) à 10–20 Hz par `injectJavaScript`, et répond par `postMessage`.
   - Ce petit protocole est à écrire dans `docs/contrat-api.md`.
2. **Un module Swift local unique plutôt qu'expo-sensors seul.**
   - expo-sensors impose le nord magnétique comme référentiel de `rotation.alpha`.
   - Il crée un `CMMotionManager` par capteur, alors qu'Apple en demande un seul.
   - Il ne règle pas la fréquence du baromètre (environ 1 Hz).
   - Il ne transmet que les pas cumulés, avec du retard.
   - Le module `Reperage` (Expo Modules API) gère CoreMotion en `xArbitraryZVertical`, la détection de pas à 50–100 Hz, `CMAltimeter` et les événements `CMPedometerEvent`.
3. **Le cap dérive et le magnétisme est suspect à bord : les recalages absolus font partie du cœur.**
   - Chaque panneau QR a une position et une orientation connues.
   - Les données de plan doivent contenir un **graphe de navigation en mètres**, pas seulement des SVG, pour le recalage et l'itinéraire.
4. **Le Bluetooth sert à des balises fixes, pas à compter les gens.**
   - Les iBeacons ne se lisent que par CoreLocation : CoreBluetooth les filtre.
   - Un iPhone n'émet un iBeacon qu'au premier plan.
   - Compter les téléphones des autres passagers n'est ni fiable (identifiants locaux, formats Apple non documentés) ni simple au regard de la CNIL (anonymisation en 5 min au plus, sinon consentement).
5. **ARKit et UWB sont des pistes « production », pas la base de la démo.**
   - ARKit marche sans affichage, mais caméra allumée et app au premier plan, avec une dérive de l'ordre de 15 % du trajet dans une étude tierce. Son comportement sur un navire en mouvement n'est pas documenté.
   - L'UWB entre deux iPhones exige les deux apps au premier plan et un échange de jetons.
   - Le positionnement « sous le mètre » (DL-TDOA, sans entitlement depuis iOS 27) suppose d'installer des ancres UWB à bord.
   - Contrainte pratique : avec le compte Apple gratuit, l'app expire au bout de 7 jours et 3 iPhones au plus. Il faut recompiler la veille de la démo.

## Versions relevées le 10 décembre 2026 (npm)

| Paquet | Version | Remarque |
|---|---|---|
| `expo` | 58.1.2 (`latest`) | 59.0.0 publiée le 09/12/2026 avec l'étiquette `next` |
| `react-native` (embarqué par SDK 58) | 0.88.2 | 0.89.0 est sortie le 09/12/2026, embarquée par SDK 59 |
| `react-native-webview` | 14.0.1 (`latest`, embarquée par Expo) | 17.1.0 avec l'étiquette `next` |
| `expo-sensors` | 58.0.5 | |
| `expo-camera` | 58.0.14 | |
| `expo-location` | 58.0.24 | |
| `expo-dev-client` | 58.0.22 | |
| `create-expo-module` | 58.0.5 | |
| `expo-template-default` | 58.0.38 | Modèle de `create-expo-app` |
| `react-native-ble-plx` | 3.5.1 | Plugin `@config-plugins/react-native-ble-plx` 7.0.0 |
| `@reactvision/react-viro` | 3.4.0 | Dépend de `expo >=58 <59` |
| `expo-beacon` | 1.1.0 | Non évalué |
