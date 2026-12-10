# Réalité augmentée, IA et intégration : veille technique

Veille du 10 décembre 2026 pour le défi Corsica Ferries. Elle complète [capteurs-reperage.md](capteurs-reperage.md) (PDR, baromètre, balises, UWB, ARKit sans affichage, IMDF) et [references-visuelles.md](references-visuelles.md). Elle ne refait pas ce qui y est déjà.

**Conventions.**

- **[Vérifié]** : lu dans une source primaire (documentation officielle, article scientifique, annonce de l'éditeur, ticket de bogue, registre npm ou Maven). Quand la source est un forum de développeurs, c'est écrit.
- **[Source commerciale]** : affirmation d'un éditeur sur son propre produit, sans vérification indépendante.
- **[Déduit]** : notre raisonnement, à tester.
- **[Non trouvé]** : cherché, pas trouvé dans une source fiable.

---

## En bref

1. **L'AR « flèches au sol » à bord n'existe en production chez aucun armateur trouvé.** Le seul essai publié sur un paquebot (SafePASS, 2022) s'est fait navire à quai. Son principal problème : des coursives qui se ressemblent toutes.
2. **Un navire qui bouge est le cas d'échec documenté du suivi visuel et inertiel.** Microsoft a dû créer un mode spécial pour le HoloLens 2 sur les grands navires. Apple ne documente rien pour ARKit sur un navire.
3. **La piste réaliste : scanner le QR « SCAN & GO », puis afficher une flèche sur quelques dizaines de mètres.** Elle demande une vue AR native dans l'app hôte. WebXR n'existe pas sur iOS, ni dans les WebView.
4. **Pour l'agent IA :** le modèle traduit la demande en critères, le code choisit les cabines dans l'API, l'interface affiche des composants. A2UI 1.0 (Google, novembre 2026) formalise ce principe et a un rendu en web components (Lit).
5. **Hors ligne :** pas de service worker fiable dans une WKWebView. L'app native doit télécharger un « paquet navire » et le servir à la WebView.
6. **GWT :** un custom element chargé par un `<script>`, monté par JsInterop et Elemental2, qui émet un `CustomEvent`. Une iframe avec `postMessage` en repli. GWT 2.13.1 est sorti en juin 2026.

---

## 1. Réalité augmentée pour se guider à bord

### 1.1 Comment ça marche

- ARKit suit le téléphone par **odométrie visuelle et inertielle** : il croise les points remarquables de l'image et les capteurs de mouvement ([Apple](https://developer.apple.com/documentation/arkit/understanding-world-tracking)). [Vérifié] Le détail (session sans affichage, dérive mesurée) est dans [capteurs-reperage.md §7](capteurs-reperage.md#7-arkit-sans-affichage).
- Apple prévient : la qualité baisse face à un mur uni, dans le noir ou en mouvement trop rapide ([Apple](https://developer.apple.com/documentation/arkit/understanding-world-tracking)). [Vérifié]
- Une **ancre** est un point fixé dans le repère du monde AR. Le contenu virtuel (une flèche) est accroché à une ancre. [Vérifié, même page]
- **Se relocaliser** veut dire retrouver un repère connu d'une session à l'autre. Quatre familles existent (tableau 1.2).

### 1.2 Se relocaliser : faut-il une carte préenregistrée ?

| Technique | Carte préenregistrée ? | Hors ligne ? | Taille de la carte | État en décembre 2026 |
|---|---|---|---|---|
| **`ARWorldMap` (ARKit)** | Oui : on parcourt la zone, on sauvegarde, on recharge ([Apple](https://developer.apple.com/documentation/arkit/saving-and-loading-world-data)) | Oui : l'exemple Apple écrit la carte sur le stockage local | **Non documentée** par Apple. Un développeur constate que des points disparaissent au-delà de 100 à 200 m² scannés ([forum Apple](https://developer.apple.com/forums/thread/723947), sans réponse d'Apple) | Disponible dans ARKit [Vérifié] |
| **Image connue (`detectionImages`)** | Non : une image de référence par panneau | Oui | Une image par panneau. Apple conseille **environ 100 images au plus**, et suit en continu **4 images au plus** ([Apple](https://developer.apple.com/documentation/arkit/arworldtrackingconfiguration/detectionimages)) | Disponible dans ARKit [Vérifié] |
| **Ancres dans le nuage** (ARCore Cloud Anchors) | Oui, stockée chez Google | **Non** : « This requires a working Internet connection » ([Google](https://developers.google.com/ar/develop/cloud-anchors)) | Non documentée | Android et iOS [Vérifié] |
| **Azure Spatial Anchors** | Oui, chez Microsoft | Non | – | **Service retiré en novembre 2024** (fin de support le 21/11/2024, heure du Pacifique) ([Microsoft](https://learn.microsoft.com/en-us/lifecycle/products/azure-spatial-anchors)) [Vérifié] |
| **Google Geospatial (VPS)** | Oui : la carte vient des images Street View ([Google](https://developers.google.com/ar/develop/geospatial)) | La page ne le dit pas | – | En intérieur, la doc dit qu'il dépend de la couverture VPS ([Google](https://developers.google.com/ar/develop/unity-arf/geospatial/check-vps-availability)). [Déduit] L'intérieur d'un navire n'a pas d'images Street View : inutilisable |
| **Niantic Spatial (Lightship VPS, « Vega »)** | Oui : scan avec l'app Scaniverse | La doc SDK décrit l'envoi des images au nuage ([Niantic](https://nianticspatial.com/docs/nsdk/features/lightship_vps/)). La page produit annonce aussi « on device, edge container or cloud, online or offline », sur configuration ([Niantic](https://www.nianticspatial.com/products/localize)) | Non publiée | Vega en accès anticipé [Source commerciale] |
| **MultiSet** | Oui | Oui, avec un paquet hors ligne | Une carte embarquée de **50 000 pieds carrés au plus** (≈ 4 645 m², notre conversion). Paquets hors ligne de **plusieurs centaines de Mo**. Paquet intégré à l'app ou téléchargé au premier lancement, qui demande alors une connexion. Fonction réservée à l'offre Enterprise ([MultiSet](https://docs.multiset.ai/unity-sdk/on-device-localization), doc derrière identifiant, lue par extraits de moteur de recherche) | [Source commerciale] |
| **Immersal (groupe Hexagon)** | Oui | Non documenté sur le site | Non publiée | Annonce une navigation WebAR dans le centre commercial Mall of Tripla (Helsinki, 85 000 m²) ([Immersal](https://immersal.com/)) [Source commerciale] |

**Temps de relevé d'un navire : [Non trouvé].** Aucun éditeur ne publie de durée de relevé pour un bâtiment ou un navire. Seule indication : MultiSet annonce 5 à 15 minutes de **compilation** d'un paquet hors ligne, une fois le scan fait ([MultiSet](https://docs.multiset.ai/unity-sdk/on-device-localization)). [Source commerciale] La surface des ponts du Mega Serena n'est pas dans nos fichiers.

**Réponse courte.** Pour une flèche qui part d'un QR code, **pas besoin de carte visuelle** : notre plan en mètres et la position connue du panneau suffisent. Une carte visuelle (VPS) n'est utile que pour se relocaliser n'importe où, sans QR. Elle coûte alors un relevé par navire, un paquet de plusieurs centaines de Mo d'après MultiSet, et une remise à jour à chaque réaménagement. [Déduit]

### 1.3 Le navire bouge : ce qu'on sait

- **Microsoft explique la panne** dans la doc du HoloLens 2 ([Microsoft Learn](https://learn.microsoft.com/en-us/hololens/hololens2-moving-platform)) [Vérifié] :
  - les caméras suivent la pièce, la centrale inertielle mesure le mouvement par rapport à la Terre ;
  - le suivi suppose que la pièce est immobile par rapport à la Terre. « like on a boat in the water », les deux sources se contredisent : hologrammes qui flottent ou perte du suivi ;
  - le **Moving Platform Mode** (Windows Holographic 21H2) corrige cela, mais seulement sur les « large marine vessels experiencing low-dynamic motion ». Petits bateaux, trains et ascenseurs ne sont pas pris en charge ;
  - Microsoft prévient : les hologrammes peuvent trembler « especially when on choppy water » ;
  - le « bas » est recalculé en moyennant la gravité, qui oscille quand le navire roule.
- **Apple Vision Pro, mode Voyage** : il adapte l'appareil aux trajets en avion, train, voiture ou bus ([Apple](https://support.apple.com/en-us/118510)). Les bateaux ne sont pas cités. [Vérifié]
- **ARKit sur iPhone : rien.** La page « Understanding World Tracking » ne parle ni de véhicule ni de plateforme mobile. [Vérifié, par absence] Aucun mode équivalent trouvé. [Non trouvé]
- **SafePASS (projet européen)** : Sampson et al., Université technique nationale d'Athènes, IEEE 2022 ([PDF Zenodo](https://zenodo.org/records/6884862)). [Vérifié]
  - Deux apps AR (équipage et passagers) en Unity, avec des ancres Azure Spatial Anchors et des balises BLE.
  - Un QR code par local sert de point de départ, « in place of the usual plane tracking ».
  - Essai en février 2022 à bord d'un navire du groupe Royal Caribbean, **au chantier** des Chantiers de l'Atlantique.
  - Principal problème : dans les coursives, « the visual pattern is repeating without notably distinct feature points ».
  - [Déduit] Navire à quai : l'essai ne dit rien de la houle. Et le service d'ancres utilisé a fermé depuis.
- **Études en mer** : un article de l'Université de Hambourg sur l'AR pour un skipper signalerait des hologrammes instables et des pertes de suivi ([PDF](https://www.edit.fis.uni-hamburg.de/ws/files/47953737/Paper.pdf)). **Non lu** : le serveur n'a pas répondu. Aucune étude ne mesure ARKit ou ARCore sur un ferry. [Non trouvé]
- [Déduit] À vitesse constante, la centrale ne ressent rien : pas de conflit. Le roulis et le tangage sont des rotations : le gyroscope les mesure alors que l'image montre une coursive immobile. Le conflit est donc probable par mer formée, faible par mer calme. À mesurer à bord, ce qui est impossible avant la démo.

### 1.4 Qui guide en AR en production ?

| Lieu | Ce qui existe | Statut |
|---|---|---|
| Croisière et ferry | Aucune app de flèches AR en production trouvée. Royal Caribbean guide par des bornes aux ascenseurs ([references-visuelles.md](references-visuelles.md), n°15). L'AR d'Ambassador sert à découvrir le navire avant le départ (n°21) | [Non trouvé] |
| Paquebot, recherche | SafePASS, prototype pour l'évacuation (1.3) | [Vérifié] |
| Aéroports | Google Maps « Indoor Live View » : « arrows, directions, and distance markers superimposed on your camera view », à l'aéroport de Sydney le 13 novembre 2023 ([Google](https://blog.google/intl/en-au/products/explore-get-answers/indoor-live-view-sydney-airport/)). Extension annoncée à plus de 1 000 aéroports, gares et centres commerciaux le 8 février 2023 ([TechCrunch](https://techcrunch.com/?p=2481849)) | [Vérifié] ; disponibilité actuelle lieu par lieu [Non trouvé] |
| Aéroport de Gatwick | 2 000 balises posées en 2017, avec une app AR annoncée ([TechCrunch](https://techcrunch.com/2017/05/25/gatwick-airport-now-has-2000-beacons-for-indoor-navigation/)) | [Source presse] ; mise en service de l'AR [Non trouvé] |
| Centre commercial | Immersal, Mall of Tripla (Helsinki), navigation WebAR ([Immersal](https://immersal.com/)) | [Source commerciale] |

[Déduit] Toutes les références en production sont des bâtiments fixes, souvent équipés (balises, images de référence).

### 1.5 La piste réaliste : QR code comme ancre, flèche sur quelques dizaines de mètres

**Principe.** [Déduit]

1. Le passager scanne le QR « SCAN & GO » du palier. On connaît alors la position et l'orientation du panneau dans le plan du navire (en mètres).
2. On en tire la pose du téléphone dans le repère du plan.
3. On place des flèches AR le long de l'itinéraire, sur les prochains mètres.
4. On recale à chaque nouveau QR. Au-delà, on revient au plan 2D ou 3D.

**Deux façons d'obtenir la pose du panneau** [Déduit] :

- **Image de référence ARKit** : ARKit renvoie directement la position et l'orientation du panneau (`ARImageAnchor`). Limite : environ 100 images, et deux panneaux identiques ne se distinguent pas. On les distingue en lisant le QR dans la même image (Vision).
- **QR seul** : on suppose que le passager se tient face au panneau. C'est plus simple, mais moins précis.

**L'erreur d'angle compte plus que l'erreur de position.** [Déduit, calcul] L'écart latéral vaut d × tan(θ). Avec 5° d'erreur sur 30 m : 30 × tan(5°) ≈ 2,6 m. Avec 2° : environ 1,05 m. Il faut donc des flèches courtes et un recalage fréquent.

**Mise en œuvre dans notre architecture.** L'app hôte React Native lance déjà une session ARKit et lit les QR avec Vision ([contrat-pont-natif.md](../contrat-pont-natif.md)).

| Option | Comment | Ce qu'on sait |
|---|---|---|
| **A. Vue AR native dans l'app hôte** | Module Swift local : une vue RealityKit ou SceneKit qui dessine les flèches. Le module web envoie l'itinéraire en mètres par le pont natif | [Déduit] Continuité directe du module actuel. Le plus fiable, mais c'est du natif |
| **B. ViroReact** | `@reactvision/react-viro` 3.4.0, publié le 3 décembre 2026, « New Architecture (Fabric) required » ([npm](https://www.npmjs.com/package/@reactvision/react-viro)). Composant `ViroARImageMarker` pour accrocher du contenu à une image ([doc](https://viro-community.readme.io/docs/viroarimagemarker)) | [Vérifié] Compatibilité Expo SDK 58 déjà relevée dans [capteurs-reperage.md](capteurs-reperage.md). Ajoute une dépendance lourde et une télémétrie par défaut |
| **C. « AR légère » dans la WebView** | Flux caméra (`getUserMedia`) en fond, flèche dessinée par-dessus et orientée par le gyroscope depuis le scan du QR. Rien n'est accroché au sol | [Déduit] Marche dans la WebView et le navigateur, sans natif. C'est une boussole sur fond de caméra, pas de l'AR au sens strict |
| **D. WebXR** | – | **Impossible sur iOS.** Un contributeur WebKit, le 11 mars 2026 : « WebXR isn't supported on iOS devices » ([WebKit 309550](https://bugs.webkit.org/show_bug.cgi?id=309550)). Les données MDN ne le donnent ni dans Safari ni dans Android WebView ([MDN BCD](https://github.com/mdn/browser-compat-data/blob/main/api/XRSystem.json), [crbug 40652382](https://crbug.com/40652382)). Le mode `immersive-ar` n'est pas non plus pris en charge sur visionOS (ingénieur Apple, juin 2026, [forum](https://developer.apple.com/forums/thread/826845)) [Vérifié] |

### 1.6 Verdict AR

- **Faisable en démo, sous une forme bornée** : après un scan de QR, des flèches sur un segment de 20 à 30 m, à la fac. On garde le plan comme référence. [Déduit]
- **Pas comme cœur du repérage à bord** : aucune preuve que le suivi tienne en mer, coursives répétitives, aucun armateur ne le fait. [Déduit à partir de 1.3 et 1.4]
- **À dire au jury** : « L'AR est une option qui se recale sur les QR existants. Le guidage principal reste le plan, qui marche sans caméra et sans réseau. »

---

## 2. Reconnaissance de lieux par la caméra, hors ligne

### 2.1 Lire plutôt que reconnaître

Les panneaux d'un navire portent du texte : numéro de pont, « Restaurant », flèches de cabines. Lire ce texte est plus sûr que reconnaître une scène. [Déduit]

| Outil | Sur l'appareil ? | Taille | Ce qu'on sait |
|---|---|---|---|
| **Vision `RecognizeTextRequest`** (iOS 18 et plus) | Oui, dans le système | Rien à embarquer | Choix des langues, mots personnalisés (`customWords`), niveau rapide ou précis ([Apple](https://developer.apple.com/documentation/vision/recognizetextrequest)). Latence : non documentée [Vérifié] |
| **ML Kit Text Recognition v2** (Android) | Oui | Modèle intégré : « About 4 MB » par script et par architecture. Non intégré (Play Services) : environ 260 Ko | « Real-time on most devices for Latin script ». Des caractères de 16 × 16 pixels au moins ([Google](https://developers.google.com/ml-kit/vision/text-recognition/v2/android)) [Vérifié] |

[Déduit] Les mots attendus sont connus d'avance (noms des services, numéros de ponts) : `customWords` et un dictionnaire de correspondance suffisent.

### 2.2 Classer une photo de lieu

| Outil | Taille | Ce qu'on sait |
|---|---|---|
| **Classifieur d'images Apple (Turi Create, Create ML)** | Petite : l'extracteur de caractéristiques `VisionFeaturePrint_Scene` est dans le système. Avec Turi Create, les modèles Core ML exportés font « about 40KB » ([Apple, Turi Create](https://apple.github.io/turicreate/docs/userguide/image_classifier/how-it-works.html)) [Vérifié] | Apprentissage par transfert : seule la dernière couche est entraînée (même source). Taille d'un export Create ML : [Non trouvé] |
| **Vision `GenerateImageFeaturePrintRequest`** (iOS 18 et plus) | Rien à embarquer, sauf les photos de référence | Calcule une « empreinte » d'image. On compare la photo du passager aux photos de chaque palier ([Apple](https://developer.apple.com/documentation/vision/generateimagefeatureprintrequest)) [Vérifié]. Pas d'entraînement [Déduit] |
| **ML Kit, modèle personnalisé** (Android) | Pipeline intégré : « About 3.8 MB ». Avec Play Services : environ 200 Ko | Modèle intégré : « available immediately, even when the Android device is offline » ([Google](https://developers.google.com/ml-kit/vision/image-labeling/custom-models/android)) [Vérifié] |

**Limite propre au navire.** SafePASS a buté sur des coursives qui se ressemblent (1.3). [Déduit] Les paliers de ponts différents se ressemblent aussi. Un classifieur confondra le pont 8 et le pont 9. Le numéro écrit sur le panneau, ou le QR, les distingue.

### 2.3 Petits modèles vision-langage sur l'appareil en 2026

| Modèle | Plateformes | Ce qu'on sait |
|---|---|---|
| **Apple Foundation Models** (framework) | iPhone compatible Apple Intelligence : « iPhone Duo, iPhone 16 models or later, iPhone 15 Pro, iPhone 15 Pro Max, iPhone Air », iOS 27, français inclus. Jusqu'à 8 ou 14 Go de stockage selon l'appareil ([Apple](https://support.apple.com/en-us/121115)) | Accepte texte **et images** ([Apple](https://developer.apple.com/documentation/foundationmodels/analyzing-images-with-multimodal-prompting)). Sortie contrainte par `@Generable`, par exemple une énumération de lieux, avec un échantillonnage `.greedy`. Outils Vision intégrés : `OCRTool` et `BarcodeReaderTool`. Modèle d'environ 3 milliards de paramètres ([rapport technique Apple 2025](https://machinelearning.apple.com/research/apple-foundation-models-tech-report-2025)). « work without internet connectivity » ([Apple](https://developer.apple.com/foundation-models-framework/)) [Vérifié] |
| **Gemini Nano** (ML Kit GenAI, Prompt API) | Android, liste d'appareils limitée (Pixel 10, Galaxy S25 et S26, entre autres) ([Google](https://developers.google.com/ml-kit/genai)) | Entrée texte, ou image et texte. Via le service système AICore. « Functionality remains the same without reliable internet connection » [Vérifié] |
| **FastVLM** (Apple, CVPR 2025) | Démo iOS fournie | Tailles 0,5, 1,5 et 7 milliards de paramètres. La plus petite variante a un premier jeton « 85x » plus rapide que LLaVA-OneVision-0.5B ([GitHub](https://github.com/apple/ml-fastvlm)) [Vérifié] |

**Latence en millisecondes sur iPhone : [Non trouvé]** dans une source primaire. Les éditeurs ne donnent que des comparaisons relatives.

### 2.4 Verdict caméra

- **À faire :** lire le QR (c'est déjà fait), et éventuellement lire le texte du panneau en secours (Vision ou ML Kit). Coût faible, hors ligne. [Déduit]
- **À ne pas faire en deux jours :** un classifieur de lieux. Il faut des photos prises à bord, et les paliers se ressemblent. [Déduit]
- **Pour le pitch :** sur un iPhone récent, le modèle d'Apple peut répondre « où suis-je ? » à partir d'une photo, hors ligne, en choisissant dans une liste fermée de lieux. Option, pas cœur. [Déduit à partir de la doc Apple]

---

## 3. Réseau à bord et préchargement

### 3.1 Comment fonctionnent les réseaux des navires à passagers

- **Portail captif** : on se connecte au Wi-Fi du navire, puis on active un forfait sur une page web. [Vérifié pour Corsica Ferries, 3.2]
- **Accès satellite et terrestre** : près des côtes, un réseau terrestre ; au large, le satellite. Le réseau terrestre de Nowhere Networks est « the primary bearer », « complemented by satellite technologies to ensure full route coverage ». Seafy fournit « internet access, portal and user experience » ([Shippax, 19 mai 2026](https://www.shippax.com/en/news/hybrid-connectivity-scales-across-10-corsica-ferries-vessels.aspx)). [Vérifié]
- **Contenus gratuits sur le Wi-Fi du bord** : chez Royal Caribbean, « No, you do not need an internet package to use the app onboard » : l'app marche sur le Wi-Fi invité, sans forfait ([Royal Caribbean](https://www.royalcaribbean.com/faq/questions/do-i-need-an-internet-package-to-use-the-app)). [Vérifié] MSC fait de même avec MSC for Me ([references-visuelles.md](references-visuelles.md), n°16).
- **Serveur de contenu embarqué** : [Déduit] c'est ce que suppose une app utilisable sans forfait. Le détail technique n'est pas publié. [Non trouvé]

### 3.2 Corsica Ferries

- **Fournisseur : Seafy**. Wi-Fi « powered by Starlink », « available in cabins and public areas » sur Corsica Ferries et Grimaldi Lines ([Seafy, 10 juin 2025](https://seafy.com/en/blog/tech-wifi/wi-fi-onboard-how-seafy-works-on-corsica-ferries-grimaldi-lines-)). [Vérifié, mais c'est la page du fournisseur]
- **Payant** : forfaits à partir de 4,99 €, en quatre formules (Easy, Digital, Digital Plus, Star Plus), valables 24 h. Trois appareils enregistrés, un seul connecté à la fois. Achat sur seafy.com avant le départ, sur le portail Wi-Fi du navire, ou avec l'aide du personnel de bord (même source). [Vérifié] « During peak hours the bandwidth is shared among passengers » (même source).
- **Activation** : réseau « Seafy », puis `portal.seafy.com` ([Seafy](https://seafy.com/fr/companies/corsica-ferries)). [Vérifié]
- **Réseau hybride sur 10 navires** (Nowhere Networks et Seafy, mai 2026, 3.1). [Vérifié] La part du satellite et du terrestre n'est pas publiée.
- L'app Corsica Ferries affiche un **code Wi-Fi** depuis la carte d'embarquement (version 3.2.0) ([app-corsica-ferries.md](app-corsica-ferries.md)). [Vérifié] À quoi donne-t-il accès ? [Non trouvé]
- **Accès gratuit à des contenus locaux, sans forfait : [Non trouvé].** Les pages Seafy n'en parlent pas.
- [Déduit] On ne peut pas compter sur le réseau à bord : c'est payant, partagé, et la première plainte des avis sur l'app actuelle ([app-corsica-ferries.md](app-corsica-ferries.md)).

### 3.3 Précharger les plans dans une WebView

**Service worker dans WKWebView (iOS) : trop fragile.** [Vérifié]

- Le ticket « WKWebView support for Service Workers » est toujours **NEW**, ouvert depuis janvier 2020, modifié en août 2026 ([WebKit 206741](https://bugs.webkit.org/show_bug.cgi?id=206741)).
- D'après ce ticket, le service worker n'apparaît qu'avec les **App-Bound Domains**. Il ne se charge pas depuis un schéma d'URL personnalisé : « workers can only be loaded via HTTP or HTTPS protocols ».
- Les App-Bound Domains imposent une liste de **10 domaines au plus** dans l'Info.plist ([WebKit, 26 juin 2020](https://webkit.org/blog/10882/app-bound-domains/)).
- Dès que la clé est présente, l'injection de JavaScript et les gestionnaires de messages sont refusés aux WebView qui ne se limitent pas à ces domaines (`limitsNavigationsToAppBoundDomains`) ([WebKit 227589](https://bugs.webkit.org/show_bug.cgi?id=227589) : « This is expected »).
- [Déduit] Or notre pont natif repose justement sur `injectJavaScript` et `postMessage`. L'app de Corsica Ferries devrait restreindre toute sa WebView pour nous : c'est trop intrusif.

**Service worker dans Android WebView : pris en charge.** La classe `ServiceWorkerController` « Manages Service Workers used by WebView » ([Android](https://developer.android.com/reference/android/webkit/ServiceWorkerController)). [Vérifié]

**Stockage web dans une app (iOS 17 et plus)** ([WebKit, « Updates to Storage Policy »](https://webkit.org/blog/14403/updates-to-storage-policy/), [MDN](https://developer.mozilla.org/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria)) [Vérifié] :

- jusqu'à 15 % du disque par origine, 20 % pour toutes les origines ;
- quand il faut faire de la place, WebKit efface une origine entière, la moins récemment utilisée d'abord.
- [Déduit] Les données ne sont pas garanties : il ne faut pas y garder la seule copie du plan.

**L'alternative : l'app native télécharge un paquet et le sert à la WebView.**

| Plateforme | Comment | Source |
|---|---|---|
| iOS (react-native-webview) | `source={{ uri: 'file://…' }}` et `allowingReadAccessToURL` pour autoriser le dossier du paquet | [Référence react-native-webview](https://github.com/react-native-webview/react-native-webview/blob/master/docs/Reference.md) [Vérifié] |
| iOS (natif) | Un schéma personnalisé servi par `WKURLSchemeHandler` | [Déduit] Pas de service worker dans ce cas (ticket 206741) |
| Android | `WebViewAssetLoader` sert les fichiers sous `https://appassets.androidplatform.net`. Google déconseille `file://`, une « opaque origin » qui bloque `fetch()` | [Android](https://developer.android.com/develop/ui/views/layout/webapps/load-local-content) [Vérifié] |

Notre prototype embarque déjà le module web dans l'app, en un seul fichier HTML (v1, `prototype-reperage.md`, retiré du dépôt : voir l'historique git). [Vérifié dans le dépôt]

### 3.4 Recommandation réseau

[Déduit]

1. Un **paquet navire** versionné : plan (JSON en mètres), SVG des ponts, module web, avec une somme de contrôle.
2. L'app hôte le télécharge **à l'enregistrement** ou à l'affichage de la carte d'embarquement, quand le passager a encore du réseau à terre.
3. Elle le sert à la WebView en local (tableau 3.3). Aucune requête réseau à bord.
4. En option, pour Corsica Ferries : demander à Seafy de laisser passer gratuitement le domaine du paquet sur le portail. Nous ne savons pas si c'est possible. [Non trouvé]

---

## 4. Agent IA de recommandation

### 4.1 A2UI (Agent-to-User Interface), de Google

**Ce que c'est.** Un format où l'agent **décrit** l'interface en JSON, et où l'application la dessine avec **ses propres composants**. [Vérifié]

| Date | Version | Source |
|---|---|---|
| 15 décembre 2025 | v0.8, annonce, licence Apache 2.0 | [Google Developers Blog](https://developers.googleblog.com/en/introducing-a2ui-an-open-project-for-agent-driven-interfaces/) |
| 17 avril 2026 | v0.9 | [Google Developers Blog](https://developers.googleblog.com/a2ui-v0-9-generative-ui/) |
| 11 novembre 2026 | **v1.0**, première version stable | [Google Developers Blog](https://developers.googleblog.com/a2ui-10-build-delightful-fast-reliable-agentic-experiences/) |

- Le fichier `versions.json` du dépôt classe v1.0 en « current », v0.9.1 et v0.9 en « previous », v0.8 en « deprecated » ([GitHub](https://github.com/google/A2UI/blob/main/specification/versions.json)). [Vérifié]
- **Sécurité par conception** : « declarative data format, not executable code ». Le client tient un **catalogue** de composants approuvés, et l'agent ne peut demander que ceux-là (annonce de 2025). En v1.0, l'agent ne place que « the components you register », et les données peuvent être liées côté serveur, « so sensitive values never reach the model » (annonce de 2026). [Vérifié]
- **Messages v1.0** : `createSurface`, `updateComponents`, `updateDataModel`, `deleteSurface`, plus des appels de fonctions dans les deux sens (`callRendererFunction`, `callAgentFunction`) ([spécification v1.0](https://github.com/google/A2UI/blob/main/specification/v1_0/docs/a2ui_protocol.md)). Les composants forment une liste plate reliée par des identifiants. Les données sont liées par des chemins `{"@path": "/…"}`. [Vérifié]
- **Rendus disponibles** : React, Angular, **Lit (web components)**, Flutter, SwiftUI. Jetpack Compose encore en v0.9.1. [Vérifié] Paquets npm `@a2ui/lit` et `@a2ui/react` en version 0.17.0, publiés le 1er décembre 2026. [Vérifié sur npm]
- **Transports** : A2A, AG-UI, et une extension MCP (spécification v1.0). [Vérifié]

**Exemple adapté à notre cas** (illustration, non testée ; `CarteCabine` et le catalogue sont les nôtres) [Déduit] :

```json
{
  "version": "1.0",
  "createSurface": {
    "surfaceId": "propositions-cabines",
    "catalogId": "https://cf-nav.example/catalogue/v1",
    "components": [
      { "id": "root", "component": "ListeCabines", "children": ["c1", "c2"] },
      { "id": "c1", "component": "CarteCabine", "numero": { "@path": "/cabines/0/numero" } },
      { "id": "c2", "component": "CarteCabine", "numero": { "@path": "/cabines/1/numero" } }
    ],
    "dataModel": { "cabines": [ { "numero": "8124" }, { "numero": "8126" } ] }
  }
}
```

Le `dataModel` est rempli par **notre serveur** à partir de l'API des cabines, pas par le modèle.

### 4.2 Les alternatives

| Techno | Rôle | État | Pour nous |
|---|---|---|---|
| **AG-UI** (CopilotKit) | Protocole de **transport** : un flux ordonné d'événements typés (texte, appels d'outils, état) entre l'agent et le front ([docs](https://docs.ag-ui.com/)) | `@ag-ui/core` 1.0.5 sur npm (17 novembre 2026) [Vérifié] | Complémentaire d'A2UI, pas concurrent. Inutile pour une démo à une seule requête [Déduit] |
| **MCP Apps** | Un outil MCP renvoie une interface (`ui://`), affichée dans une **iframe isolée**, qui parle à l'hôte en JSON-RPC sur `postMessage` | Extension officielle de MCP depuis le 26 janvier 2026, « ready for production ». Clients : Claude, ChatGPT, VS Code Insiders, Goose ([blog MCP](https://blog.modelcontextprotocol.io/posts/2026-01-26-mcp-apps/)). SDK `@modelcontextprotocol/ext-apps` 2.0.4 [Vérifié] | Pour afficher notre plan **dans un assistant IA** (Claude, ChatGPT), pas dans le moteur GWT. Bonne idée « pour aller plus loin » [Déduit] |
| **Vercel AI SDK** | Les résultats d'outils sont rendus par des composants React (`parts` de type `tool-<nom>`) ([docs](https://ai-sdk.dev/docs/ai-sdk-ui/generative-user-interfaces)) | Paquet `ai` 7.1.4 (9 décembre 2026) [Vérifié] | Lié à React. Notre module est un web component inséré dans GWT [Déduit] |

### 4.3 Garder l'agent fiable

**Principe : le modèle traduit, le code décide.** [Déduit]

1. Le passager écrit ou dit : « calme, près de l'ascenseur, avec mon chien ».
2. Le modèle ne renvoie **que des critères** en JSON : `{"calme": true, "pres_de": ["ascenseur"], "animaux": true}`.
3. Notre code filtre et classe les cabines **de l'API** (disponibles, dans la limite du nombre à choisir), avec des règles visibles.
4. L'interface affiche des composants (cartes de cabines) remplis avec les données de l'API.
5. Le passager choisit en touchant le plan. L'agent ne valide jamais une réservation.
6. Le serveur revérifie chaque numéro à l'enregistrement.

**Outils côté modèle** :

- L'API Claude garantit qu'une sortie respecte un schéma JSON : `output_config.format`, ou `strict: true` sur un outil. Les schémas acceptent `enum`. Un nouveau schéma est compilé à sa première utilisation, puis gardé en cache 24 h (référence interne de l'API Claude, voir [la doc Structured outputs](https://platform.claude.com/docs/en/build-with-claude/structured-outputs)). [Vérifié]
- [Déduit] Conséquence : une énumération des numéros de cabines par traversée est stable et profite du cache. Une énumération recalculée à chaque requête paie la compilation à chaque fois. Le plus simple reste de ne pas laisser le modèle produire de numéros du tout (étape 2).
- Sur `claude-opus-5-5`, le modèle par défaut actuel, `tool_choice` forcé (`any` ou `tool`) renvoie une erreur 400. Il faut `auto` avec `strict: true`, ou `output_config.format`. [Vérifié, référence API Claude]
- Côté Apple, `@Generable` contraint la sortie à un type Swift, par exemple une énumération (4.5). [Vérifié]

**À ne pas faire** : laisser le modèle écrire « la cabine 8124 est calme ». Ce texte peut citer une cabine qui n'existe pas ou qui n'est plus libre. [Déduit]

### 4.4 Mode vocal

| Voie | Disponibilité | Hors ligne ? |
|---|---|---|
| **Web Speech API dans WKWebView** | Fonctionne si l'app hôte déclare `NSSpeechRecognitionUsageDescription`. Ingénieur WebKit (Sihui Liu) : « The API should work in WebKit app » ([WebKit 239816](https://bugs.webkit.org/show_bug.cgi?id=239816), clos WORKSFORME en 2022) [Vérifié] | Non documenté [Non trouvé] |
| **Web Speech API dans Android WebView** | Ticket Chromium : l'API n'est volontairement pas exposée dans WebView ([crbug 41172064](https://issues.chromium.org/41172064)). Les données MDN la déclarent pourtant, par recopie de Chrome ([MDN BCD](https://github.com/mdn/browser-compat-data/blob/main/api/SpeechRecognition.json)). Sources contradictoires : à tester [Vérifié] | – |
| **Reconnaissance locale dans le navigateur** | `processLocally`, `available()` et `install()` : Chrome 139 sur ordinateur et Firefox 160 seulement. Ni Chrome Android, ni Safari, ni les WebView (MDN BCD) [Vérifié] | Oui, là où c'est pris en charge |
| **iOS natif** | `SpeechAnalyzer` et `SpeechTranscriber`, iOS 26 et plus. On vérifie `supportedLocales` et `installedLocales`, car les langues se téléchargent ([Apple](https://developer.apple.com/documentation/speech/speechtranscriber)) [Vérifié] | Oui, une fois la langue installée [Déduit de la doc] |
| **React Native** | `expo-speech-recognition` 58.2.0 (6 décembre 2026), option `requiresOnDeviceRecognition`. Reconnaissance locale : iOS 17 et plus, Android 13 et plus, avec un modèle de langue à télécharger sur Android ([README](https://github.com/jamsch/expo-speech-recognition)) [Vérifié] | Oui, sous ces conditions |

[Déduit] À bord, la voix passe par le natif et le pont : message `ecouter` du web vers l'app, réponse `transcription`. Au check-in sur le web, Web Speech API quand le navigateur l'a, et un champ texte toujours visible.

### 4.5 Un modèle de langage sur l'appareil, hors ligne, en 2026 ?

| Voie | Ce qu'on sait | Pour nous |
|---|---|---|
| **Apple Foundation Models** | Hors ligne, environ 3 milliards de paramètres, sortie guidée, appels d'outils, images (2.3). Seulement sur les iPhone compatibles Apple Intelligence (iPhone 15 Pro et plus récents, iPhone Air, iPhone Duo), iOS 27 [Vérifié] | Notre iPhone 15 Pro de démo est compatible. Une partie seulement des passagers l'a [Déduit] |
| **Gemini Nano** (ML Kit GenAI) | Hors ligne, liste d'appareils Android restreinte (2.3) [Vérifié] | Même limite [Déduit] |
| **WebLLM dans la WebView** | `@mlc-ai/web-llm` 0.2.89. Mémoire graphique annoncée : 376 Mo pour SmolLM2-360M, 879 Mo pour Llama-3.2-1B, 1 403 Mo pour Qwen3-0.6B ([config.ts](https://github.com/mlc-ai/web-llm/blob/main/src/config.ts)). WebGPU est livré dans Safari 26 sur iOS 26 ([WebKit](https://webkit.org/blog/17333/webkit-features-in-safari-26-0/)). Dans WKWebView, seule une réponse d'ingénieur WebKit sur forum l'indique ([forum Apple](https://developer.apple.com/forums/thread/770862)) [Vérifié] | Plusieurs centaines de Mo à télécharger, à faire tenir dans une WebView. Déconseillé [Déduit] |

### 4.6 Recommandation pour l'agent

[Déduit]

- **Au check-in (web, GWT) : en ligne.** Le passager est forcément connecté. Un modèle dans le nuage (par exemple Claude via l'API, `claude-opus-5-5`), appelé **par notre serveur**, qui renvoie des critères structurés. On ne lui envoie aucune donnée personnelle : seulement les préférences.
- **Rendu** : composants A2UI via le rendu Lit, à l'intérieur de notre custom element. Ou, plus simple pour deux jours, notre propre petit format « critères → cartes ». On cite A2UI au jury comme cible.
- **À bord : pas de modèle de langage nécessaire.** Recherche par mots-clés et filtres, hors ligne. Sur un iPhone compatible, Apple Foundation Models peut comprendre une phrase libre, en option.
- **Repli** : si le modèle est indisponible, les filtres classiques marchent seuls. L'agent n'est jamais un point de passage obligé.

---

## 5. Intégration dans GWT

### 5.1 L'état de GWT

- **Dernière version : GWT 2.13.1, du 19 juin 2026.** La 2.13.0 date du 11 février 2026. Les notes de version de la 2.13 préviennent : « 2.13 is likely to be the last release where the compiler and dev tools run on Java 11 » ([notes de version](https://www.gwtproject.org/release-notes.html)). [Vérifié]
- **JsInterop** : le pont officiel entre Java et JavaScript. `@JsType(isNative=true)` importe un type JavaScript existant, `@JsFunction` décrit un rappel. La doc le présente comme l'alternative à JSNI ([GWT](https://www.gwtproject.org/doc/latest/DevGuideCodingBasicsJsInterop.html)). [Vérifié] La doc ne qualifie pas JSNI d'obsolète.
- **Elemental2** : les API du navigateur typées pour JsInterop. `elemental2-dom` 1.2.3 est la dernière version sur Maven Central (octobre 2024). [Vérifié sur Maven]
- **Les web components dans GWT sont documentés** : le site officiel a un tutoriel « Building a modern GWT app using Polymer Elements », avec une couche JsInterop ([GWT](https://www.gwtproject.org/doc/latest/polymer-tutorial/introduction.html)). [Vérifié]

### 5.2 Trois façons de s'insérer sans reconstruire le moteur

| Façon | Comment | Avantages | Limites |
|---|---|---|---|
| **1. Custom element + `<script>`** (recommandé) | La page charge `cf-ship-view.js`. GWT crée `<cf-ship-view>` dans un `<div>` et écoute `cabines-choisies` | Même DOM, événements natifs, styles isolés par le Shadow DOM. Le même fichier sert aussi les pages HTML générées côté serveur | Notre script tourne dans la page de Corsica Ferries : il doit être relu et autorisé par leur CSP [Déduit] |
| **2. Iframe + `postMessage`** | GWT insère une iframe vers notre origine. Les messages passent par `postMessage` | Isolation forte : origine séparée, attribut `sandbox` | Hauteur à gérer, poignée de main à écrire [Déduit] |
| **3. Lien vers une page dédiée** | Le moteur ouvre une page, qui revient avec les numéros choisis | Aucun code dans GWT | Rupture du parcours [Déduit] |

**Esquisse côté GWT (Java, Elemental2), non compilée** [Déduit] :

```java
HTMLElement vue = Js.uncheckedCast(DomGlobal.document.createElement("cf-ship-view"));
vue.setAttribute("navire", "MSE");
vue.setAttribute("nombre-cabines", String.valueOf(nombreACabines));
vue.setAttribute("jeton", jetonReservation);            // jeton court, signé par le serveur Java
vue.addEventListener("cabines-choisies", evt -> {
  CustomEvent<?> e = Js.uncheckedCast(evt);             // un cast Java direct peut échouer
  JsPropertyMap<?> detail = Js.asPropertyMap(e.detail);
  String[] numeros = Js.uncheckedCast(detail.get("numeros"));
  reservationService.enregistrerCabines(numeros, rappel); // l'appel serveur existant du moteur
});
DomGlobal.document.getElementById("zone-plan").appendChild(vue);
```

- `Js.uncheckedCast` : un développeur a obtenu une `ClassCastException` en convertissant l'événement en `CustomEvent` ([réponse rapportée](https://coderapp.vercel.app/answer/75515417)). [Vérifié, source communautaire]
- **Point à vérifier** [Déduit] : GWT charge souvent son code compilé dans une iframe cachée (linker `xsiframe`). Le custom element doit être défini et créé dans **le document de la page**, pas dans celui de l'iframe de GWT. Elemental2 vise normalement la fenêtre principale : à tester dès le premier jour.

**Côté module (JavaScript)** [Déduit] :

```js
this.dispatchEvent(new CustomEvent('cabines-choisies', {
  detail: { numeros: ['8124', '8126'] },
  bubbles: true,
  composed: true, // traverse le Shadow DOM
}));
```

### 5.3 Exemples réels de plans tiers intégrés dans un parcours de réservation

| Produit | Intégration | Ce qu'on en retient | Source |
|---|---|---|---|
| **seats.io** (billetterie) | Un `<script>`, un `<div>`, `new seatsio.SeatingChart({...}).render()`, avec une clé publique | Une **session** identifiée par un `holdToken` bloque les places, 15 min par défaut | [Intégration](https://docs.seats.io/docs/renderer/embed-a-floor-plan), [sessions](https://docs.seats.io/docs/renderer/config-session) [Vérifié] |
| **Headout** (billetterie) | Une **iframe**, puis une poignée de main par `postMessage` (`init`, `initPlugin`). Événements `onSeatSelectionChanged` et `onSeatSelectionSubmitted` | Domaines du site hôte sur liste blanche, contrôlés par l'en-tête `Referer`. `Content-Security-Policy: frame-ancestors` limité à ces domaines. Le code d'exemple vérifie `event.origin` et refuse `*` comme destination | [Headout](https://partner.headout.com/docs/api-partner/v2/seatmap/iframe.md) [Vérifié] |
| **SeatMaps.com** (avions) | API JSON, iframe « two-line embed », bibliothèques React et Angular | Plusieurs modes d'intégration pour un même plan | [SeatMaps.com](https://seatmaps.com/for-developers/) [Source commerciale] ; `@seatmaps.com/react-lib` 3.1.2 sur npm [Vérifié] |
| **Alaska Airlines** | Paquet `@alaskaairseats/seats-seatmap` : « Seatmap HTML custom element », licence Apache 2.0 (2022) | Une compagnie aérienne publie son plan de sièges **sous forme de custom element** | [npm](https://www.npmjs.com/package/@alaskaairseats/seats-seatmap) [Vérifié] |

[Non trouvé] : un cas public de plan de cabines de ferry intégré dans un moteur GWT, ou dans un moteur de réservation de ferry existant.

### 5.4 Sécurité

**CSP.** [Déduit, à partir des sources citées]

- Custom element : si le fichier est servi par le domaine de Corsica Ferries, la CSP existante suffit. S'il vient d'ailleurs, ajouter notre origine à `script-src` et poser un attribut `integrity` (SRI) sur la balise `<script>`.
- Iframe : la page hôte ajoute notre origine à `frame-src`. Notre serveur envoie `Content-Security-Policy: frame-ancestors` avec les seuls domaines de Corsica Ferries, comme Headout.

**`postMessage`** ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/Window/postMessage)) [Vérifié] :

- « Always specify an exact target origin, not `*` ».
- Vérifier l'expéditeur avec `origin`, et éventuellement `source`.
- Puis vérifier la forme du message reçu.

**Jeton de réservation.** [Déduit]

- Le serveur Java de Corsica Ferries émet un jeton court et signé. Il contient la réservation, la traversée, le nombre de cabines à choisir et une expiration.
- Il passe par un attribut ou par `postMessage` après la poignée de main, **jamais dans l'URL**.
- Notre API ne renvoie que les cabines de cette traversée.
- À la validation, le serveur Java revérifie les numéros reçus : disponibles, en bon nombre, compatibles avec le tarif. Le navigateur n'est jamais cru sur parole.

---

## 6. Synthèse

| Piste | Faisable en 2 jours ? | Ce qu'on montre en démo | Ce qu'on dit au jury |
|---|---|---|---|
| QR « SCAN & GO » + plan + itinéraire (existant) | **Oui**, c'est déjà le cœur du prototype | Scan d'un QR, itinéraire sur plusieurs ponts, hors ligne | « Ça marche sans réseau, avec les QR déjà posés à bord. » |
| Flèche AR native après un scan de QR (ARKit) | **Possible, risqué.** Une vue AR à ajouter au module Swift | 20 à 30 m de flèches dans un couloir de la fac, puis retour au plan | « L'AR est une option. En mer, le roulis gêne le suivi : Microsoft a dû créer un mode spécial pour le HoloLens. Notre AR se recale sur les QR. » |
| « AR légère » dans la WebView (caméra + flèche) | **Oui** | Flux caméra et flèche de direction après le scan | « Aucun natif nécessaire : ça marche dans la WebView de l'app actuelle. » |
| VPS (Immersal, MultiSet, Niantic) | **Non** : comptes, relevé à bord, paquets de plusieurs centaines de Mo | Rien | « Il faudrait scanner chaque navire et rescanner à chaque réaménagement. Les QR coûtent presque rien. » |
| WebXR | **Non** : absent d'iOS et des WebView | Rien | « WebKit le confirme en mars 2026 : pas de WebXR sur iOS. » |
| Lecture du texte des panneaux (Vision, ML Kit) | **Possible** en natif | Option : viser le panneau du pont 8, la position se recale | « Hors ligne, quelques Mo au plus. » |
| Classifieur de lieux par photo | **Non** : il faut des photos du navire | Rien | « Les paliers se ressemblent : le QR et le numéro de pont sont plus sûrs. » |
| Agent IA au check-in (en ligne) | **Oui**, si l'appel au modèle est prêt tôt | « Calme, près de l'ascenseur, avec mon chien » → cartes de cabines tirées de l'API | « Le modèle traduit la demande en critères. Notre code choisit parmi les cabines de l'API. Aucune cabine inventée. » |
| Rendu A2UI (Lit) | **Possible**, version simplifiée | Cartes de cabines rendues par nos composants | « Même principe qu'A2UI 1.0 de Google : l'agent n'utilise que nos composants approuvés. » |
| Modèle sur l'appareil à bord (Apple Foundation Models) | **Bonus**, sur notre iPhone 15 Pro | Une question libre en mode avion | « Possible sur les iPhone récents, pas sur tous : les filtres restent la base. » |
| Voix | **Possible** | Dicter sa demande | « En natif, la reconnaissance peut se faire sur le téléphone. Un champ texte reste toujours là. » |
| Paquet navire téléchargé par l'app | **Oui**, c'est déjà le cas pour la démo | Mode avion, tout marche | « Pas de service worker fiable dans WKWebView : l'app télécharge le plan avant l'embarquement. » |
| Custom element dans une page GWT | **Oui** | Une page de test qui imite le moteur, avec `<cf-ship-view>` et l'événement `cabines-choisies` | « Une balise et un écouteur d'événement : le moteur GWT n'est pas reconstruit. Alaska Airlines publie déjà son plan de sièges ainsi. » |
| Iframe + `postMessage` | **Oui**, en repli | La même vue dans une iframe | « Pour une isolation maximale : vérification d'origine et `frame-ancestors`, comme Headout. » |
| MCP Apps | **Non** (hors périmètre) | Rien | « Le même plan pourrait s'afficher dans Claude ou ChatGPT. » |

---

## 7. Recommandation d'architecture

[Déduit]

```
                         ┌──────────────────────────────┐
  Site web (GWT)         │  Page du moteur de réservation│
  au check-in            │   <div id="zone-plan">        │
                         │     <cf-ship-view jeton=…>    │──── événement « cabines-choisies »
                         │   </div>                      │     → appel serveur existant du moteur
                         └──────────────┬───────────────┘
                                        │ fetch (jeton)
                         ┌──────────────▼───────────────┐
                         │ API mock : cabines, nombre,   │
                         │ retour des numéros            │
                         │ + service agent :             │
                         │   modèle → critères JSON      │
                         │   code → cabines de l'API     │
                         └──────────────────────────────┘

  App mobile (React Native) à bord
  ┌───────────────────────────────────────────────────────┐
  │ Télécharge le « paquet navire » à l'enregistrement     │
  │ WebView ← paquet local (file:// iOS, WebViewAssetLoader)│
  │   même <cf-ship-view>, mode « à bord »                 │
  │ Module natif : capteurs, QR, ARKit, voix, (Apple FM)   │
  │   ↔ pont natif (injectJavaScript / postMessage)        │
  │ Option : vue AR native, flèches après un scan de QR    │
  └───────────────────────────────────────────────────────┘
```

1. **Un seul bundle web**, un custom element `<cf-ship-view>`, avec deux modes : « check-in » et « à bord ». Il est déjà proposé dans [references-visuelles.md](references-visuelles.md).
2. **Au check-in** : monté dans GWT par JsInterop et Elemental2, ou dans une iframe en repli. Il remonte `cabines-choisies`. Le serveur Java revérifie.
3. **Agent** : derrière notre API, jamais dans le navigateur. Sortie structurée (critères), choix des cabines par le code, rendu par nos composants (le principe d'A2UI). Repli sans agent toujours disponible.
4. **À bord** : le paquet navire est servi en local. Pas de service worker ni de réseau. Le repérage reste celui du prototype : QR, capteurs, plan.
5. **AR** : en bonus, en vue native, déclenchée par le web (`guider-ar`), bornée à un segment après un QR. Ce message et `ecouter` / `transcription` pour la voix seraient à ajouter au [contrat du pont natif](../contrat-pont-natif.md), après accord, ce document ne le modifie pas.

### Les trois risques principaux

1. **La démo AR casse devant le jury** : suivi perdu, lumière, couloir uniforme. Parade : une vidéo de secours, et le plan toujours affiché. [Déduit]
2. **L'intégration GWT bute sur un détail** : iframe cachée du linker GWT, CSP du site. Parade : tester une page GWT minimale dès le premier jour, iframe en repli. [Déduit]
3. **L'agent IA dépend du réseau et d'une clé d'API** le jour de la démo, ou sort une réponse imprévue. Parade : sortie structurée, cabines toujours tirées de l'API, filtres classiques en repli, réponses de démo enregistrées et marquées comme telles. [Déduit]
