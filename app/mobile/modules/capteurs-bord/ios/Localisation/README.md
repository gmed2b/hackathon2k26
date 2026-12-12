# Localisation : cœur natif du localisateur

Swift pur (Foundation et simd, ni ARKit ni UIKit). Ces fichiers sont compilés dans le pod
`capteurs-bord` (le podspec prend `ios/**/*.swift`) et testés sur le Mac par le paquet
SwiftPM `../../tests-localisation/`. Le contexte et les choix viennent de la veille
`docs/recherche/localisation-etat-de-l-art.md` (§3.2, §4.3, liste « Développeur 1 »).

**Tous les chiffres de ce document viennent de trajets simulés** sur le relevé CAO de la fac
(`navires/FAC/sources/batiment-v2.json`, avec murs ; le plan v1 `batiment.json` est retiré depuis le 11/12).
Aucun n'est mesuré avec un téléphone. Tous les réglages sont des **hypothèses** tant qu'ils n'ont pas été mesurés.

**Attention : l'app n'envoie pas ce plan-là.** L'écran AR passe au localisateur le plan exporté du
paquet navire (`exporterPlanLocalisation`, `src/navigation/adaptateur.ts`) : `cf-plan/2` **sans murs**,
avec espaces, nœuds, liaisons, repères et portes. Les cloisons sont alors déduites des bords des espaces.
Aucun test ne tourne sur ce plan exporté.

## Principe

Un filtre à particules estime la **transformation** du repère ARKit vers le plan
(θ, échelle s, translation, niveau), pas la position directement. ARKit donne le
déplacement local précis ; le plan dit où l'on ne peut pas être.

- **Propagation** : tous les 0,25 m de trajectoire ARKit, chaque particule transforme le
  segment ; s'il traverse un mur, son poids devient 0.
- **Observations absolues** : repère (QR, panneau) avec sa pose, numéro de porte lu,
  point touché sur la carte (cap inconnu, 360°).
- **Observation relative** : mur vertical vu par ARKit (`observerMur`, facultatif).
- **Étage** : un changement est un événement (ARKit y et baromètre), admis seulement près
  d'un escalier ou d'un ascenseur, et seulement vers un niveau relié par une liaison dont
  le dénivelé correspond (±30 %).
- **Repli marche** : si ARKit perd le suivi plus d'une seconde, les pas du podomètre
  (longueur, cap relatif) alimentent le même filtre avec plus de bruit.
- **Ascenseur** : dans la cabine et immobile 2 s, on gèle ARKit (il dérive dans une boîte
  fermée) ; à l'arrivée, toutes les hypothèses sont placées devant la porte du niveau
  d'arrivée, tournées vers la sortie.
- **Sortie sûre** : mode du nuage (cases de 0,5 m × 12 secteurs de cap), groupe dominant,
  second groupe. `converge` seulement si le groupe pèse au moins 2 fois le second, au moins
  50 % du total, rayon ≤ 3 m, et après 8 m de marche si le départ était à cap inconnu.
  La position est **toujours projetée dans le praticable** : jamais dans un mur.

## Fichiers

| Fichier | Rôle |
|---|---|
| `OutilsLocalisation.swift` | `Vecteur2`, `Vecteur3`, `enum Geo` (angles, lacet, polygones), `struct Aleatoire` (SplitMix64, reproductible). |
| `PlanLocalisation.swift` | Lecture tolérante de `cf-plan/1` et `cf-plan/2` : niveaux, espaces, nœuds, liaisons, repères, murs, portes, vides. |
| `CartePraticable.swift` | Grille de 10 cm par niveau : praticable / mur / passage, distance au mur, projection, test de segment (Amanatides–Woo), zones verticales. |
| `Localisateur.swift` | Le filtre et sa sortie (`Estimation`). |
| `DetecteurEtage.swift` | Détecte un palier de hauteur (ARKit y ou altitude baro) et le signe du baromètre. |
| `Session.swift` | Format `cf-session/1`, `EnregistreurSession`, `Rejoueur`. |
| `PiloteLocalisation.swift` | Localisateur + détecteurs d'étage + enregistreur : **la même chaîne en direct (écran AR) et au rejeu**. `traiter(EvenementSession)`. |

## API publique

```swift
let plan = try PlanLocalisation.charger(url: urlDuPlan)     // ou PlanLocalisation(json: data)
let carte = CartePraticable(plan: plan)                     // ≈ 85 ms en release sur le Mac (plan v2)
let loc = Localisateur(plan: plan, carte: carte)            // reglages:, graine: facultatifs

// Initialisation (l'une ou l'autre)
loc.observerRepere("QR-RDC-ENTREE", centre: c, normale: n, temps: t)   // pose ARKit du QR
loc.initialiserParPointTouche(Vecteur2(x, y), niveau: "RDC", rayon: 1.5)

// À chaque image ARKit (30 Hz suffit)
loc.observerPose(temps: t, position: cameraXYZ, lacet: Geo.lacetCamera(colonne2: c2), suivi: .normal)

// Capteurs
loc.pas(longueur: 0.68, cap: capRelatif, temps: t)                    // podomètre
loc.observerNumeroPorte("7213", point: pointARKit, temps: t)            // Vision (texte)
loc.observerMur(centre: c, normale: n, etendue: 1.2, temps: t)          // ARPlaneAnchor vertical
let r = loc.observerEtage(deltaY: 3.6, signeBarometre: +1, temps: t)    // .accepte(niveau:) / .refuse(raison)
loc.reancrer(capDansAncienRepere: a, position: p, lacet: l, temps: t)   // après resetTracking

// Sortie
let e = loc.estimation
e.etat            // .converge / .ambigu / .perdu
e.position        // Vecteur2 sur le plan, toujours praticable
e.niveau, e.cap, e.rayon, e.espace, e.repliMarche
e.transformation  // TransformationPlan du groupe dominant : versPlan(_:), capPlan(lacet:)
e.flechesAutorisees   // == (etat == .converge)
```

Conventions (celles de l'ancien `Calage.swift` de la v1, retiré) : plan = t + s·R(θ)·(x_ARKit, z_ARKit) ;
lacet = atan2(z, x) dans le plan horizontal ARKit ; cap plan = lacet + θ. L'orientation d'un
repère sur le plan est le cap de la normale de son panneau (vers la personne qui le lit).

Détection d'étage : `DetecteurEtage(plan:)` reçoit la hauteur ARKit (`ajouterAltitude`) et
la pression (`ajouterPression`), et rend un `Evenement` (deltaY, signe du baromètre) à
passer à `observerEtage`. Seuil = max(1,2 m ; 0,6 × plus petit dénivelé vertical du plan).

### Plans `cf-plan/1` et `cf-plan/2`

- v1 (`batiment.json`) : pas de murs ; on les déduit des frontières entre espaces, et on
  ouvre les passages aux liaisons de même niveau.
- v2 (`batiment-v2.json`) : murs (segments ou polygones), portes (`milieu`, `axe`,
  `largeur`), vides. Si `portes` manque, les liaisons ouvrent les passages comme en v1.
- Espaces non praticables : `ferme`, `public: false`, `prive`, `praticable: false`, et les
  types `local`, `technique`, `local-technique`, `equipage` (hypothèse : à revoir avec le
  plan du navire).
- Plan envoyé par l'app : `cf-plan/2` sans `murs`, portes données par leur `axe` (voir plus haut).
- **Manque partout** : l'orientation des QR (relevé CAO et plan exporté ; aucune des 8 affiches de
  la fac n'en a). Les tests l'injectent (hypothèse : le panneau d'entrée fait face au couloir de
  départ). Il faut la relever sur place et l'ajouter au plan (`orientation` en radians,
  `orientation_deg`, ou `normale`) ; l'écran AR accepte aussi un tableau de surcharge, vide
  aujourd'hui (`ORIENTATIONS_RELEVEES` dans `guidage-ar.tsx`).
- **QR sans orientation** : accepté. Le QR donne la position seule (incertitude au moins
  `sigmaRepereSansOrientation`, car sa position est celle du nœud, pas de l'affiche), le cap
  est tiré sur 360° et se déduit de la marche (`distanceMinSansCap`), comme après un point
  touché. Les hypothèses initiales restent dans l'espace du repère. Test : `testQrSansOrientation`.

### Session enregistrée (`cf-session/1`)

JSON : `{ "format": "cf-session/1", "plan": "...", "note": "...", "evenements": [...] }`, chaque
événement a `t` et `type` parmi `pose`, `repere`, `porte`, `mur`, `pas`, `barometre`,
`toucher`, `reancrage`, `verite` (position réelle, seulement en simulation ou relevé à la
main). `EnregistreurSession` écrit ; `Rejoueur(plan:carte:).rejouer(session)` rejoue dans un
localisateur neuf et rend erreurs, temps de calcul, événements d'étage et compteurs.

## Réglages (tous « hypothèse »)

| Réglage | Valeur | Statut |
|---|---|---|
| Particules | 1000 | hypothèse (0,1 ms par mise à jour en release sur le Mac : marge large) |
| Longueur de segment | 0,25 m | hypothèse |
| Bruit de la transformation | 0,02 m, 0,5°, 0,2 % d'échelle par √m | hypothèse |
| Échelle ARKit → plan | 0,95 à 1,05, σ initial 1,5 % | hypothèse (veille : ARKit sans LiDAR court de 2 à 3 %) |
| Repère : σ position | 0,05 m + 0,04 m par mètre de distance, + 0,10 m de relevé | hypothèse |
| Repère : σ cap | 3° + 2° de relevé | hypothèse |
| Repère : distance maximale | 4 m (au-delà, le QR est ignoré) | hypothèse |
| Numéro de porte : σ | 0,5 m | hypothèse |
| Mur ARKit | ±8°, 0,3 m, σ 0,15 m, étendue ≥ 0,8 m | hypothèse, peu testé |
| Étage | tolérance ±30 % du dénivelé, baromètre exigé | hypothèse |
| Cap inconnu | 8 m de marche avant `converge` | hypothèse (veille : ≈ 9,5 m sans repère) |
| Repère sans orientation relevée : σ position minimal | 0,3 m | hypothèse (1 m et 2 m font pire en simulation) |
| Sortie sûre | groupe ≥ 2 × second, ≥ 50 %, rayon ≤ 3 m | hypothèse |
| Repli marche | après 1 s sans suivi ; σ longueur 7 %, cap 4° par pas | hypothèse |
| Cohérence avec le podomètre | ARKit qui avance de plus de 1,5 m sans aucun pas est rejeté | hypothèse |
| Réinjection | σ 2 m, ±15° ; deux extinctions en 10 s → `perdu` | hypothèse |
| Ascenseur | gel si immobile 2 s (< 0,3 m) dans la cabine ; dégel au-delà de 1 m | hypothèse |
| Grille | 10 cm ; passage de porte 0,45 m de rayon ; mur ≤ 1 m d'épaisseur | hypothèse |
| Escalier en colimaçon RDC → R+1 | 5 m | hypothèse du plan v2 |

## Résultats des tests (SIMULÉS)

Lancer : `cd ../../tests-localisation && swift test` (debug) ou `swift test -c release`.
`PLAN_FAC=<chemin depuis app/>` force un autre plan. 23 tests, tous verts sur le plan v2 le 12/12,
dont 5 sautés exprès : 3 tests écrits pour les coordonnées du plan v1 (retiré) et 2 diagnostics
(`DIAGNOSTIC=1`).

Bruit simulé : ARKit court de 1,5 %, cap qui dérive (0,04°/m + marche aléatoire), bruit de
pose 4 mm, QR vu à 1,2 m avec 4 cm et 2° d'erreur. Chiffres en release, plan v2 :

| Scénario | Résultat simulé |
|---|---|
| a. Garage (hall RDC) → escalier en colimaçon → R+1 → salle nord-ouest (« Cabine 7213 »), départ QR, 58 m | médiane 0,30 m, 95e centile 0,45 m, max 0,75 m ; odométrie seule 0,77 m à l'arrivée ; 100 % du temps `converge` |
| a'. Même trajet, 8 tirages | médianes 0,16 à 0,34 m ; 95e centiles 0,43 à 0,70 m ; arrivée 0,22 à 0,78 m |
| a''. Même trajet par l'ascenseur | médiane 0,48 m, 95e centile 0,73 m, max 3,08 m (sortie de cabine) ; étage accepté par le baromètre |
| a'''. Odométrie dégradée (ARKit court de 2,5 %, 0,08°/m), 5 tirages | médianes 0,17 à 0,28 m ; 95e centiles 0,44 à 0,69 m |
| b. Jamais dans un mur | 0 position hors praticable sur tous les scénarios ; 20 000 segments aléatoires acceptés ne touchent aucune case non praticable |
| c. Départ sans QR (point touché, cap inconnu), 12 tirages | 12/12 convergent après 9 à 9,3 m ; 0 échantillon `converge` à plus de 2,5 m ; erreur finale 0,25 à 0,83 m |
| d. Faux saut d'étage loin d'un escalier | refusé (appel direct et par le détecteur) ; baromètre contraire refusé |
| e. Rejeu de la fixture JSON | médiane 0,26 m, 95e centile 0,50 m |
| Repli marche (ARKit perdu 6 m) | médiane 0,27 m, 95e centile 0,41 m, max 1,11 m |
| Temps par mise à jour, 1000 particules | release : médiane 0,09 à 0,11 ms, 95e centile ≤ 0,14 ms ; debug : ≈ 1 ms (Mac, pas encore mesuré sur iPhone) |
| f. QR d'entrée **sans orientation** dans le plan (v2), 6 tirages | 6/6 convergés et justes à l'arrivée au R+1 ; première convergence après 10,8 à 15,3 m ; **limite** : dans 5 tirages sur 6, 2 à 11 échantillons « converge » à plus de 2,5 m dans le colimaçon avant correction |
| g. Pilote : enregistrement puis rejeu du fichier | même état et même niveau ; position à moins de 0,3 m (arrondis du fichier) |

Avant son retrait, sur le plan v1 (sans murs, comme le plan exporté par l'app), le départ sans QR
convergeait plus lentement (2 tirages sur 12 restaient `ambigu`, sans flèches). Ce résultat ne peut
plus être rejoué.

## Branchement dans l'écran AR (fait le 10/12)

L'écran a tourné sur un iPhone à la fac, mais aucune session réelle n'a été enregistrée ni rejouée :
les deux fixtures `cf-session/1` des tests sont simulées.

`../LocalisationAR.swift` transforme les mesures en `EvenementSession` et les passe à un
`PiloteLocalisation` sur une file à part (`cf.localisation`) ; `../VueGuidageAR.swift` affiche.

1. **Création** : `charger(json:)` construit plan, carte et pilote hors du fil principal.
2. **Poses** : chaque image ARKit (≈ 30 Hz, crochet `VisionAR.surImage`) → `.pose`, suivi
   `.normal` / `.limite` / `.indisponible`.
3. **QR** : poses du même QR moyennées (≥ 3 poses ou 0,8 s ; médiane du centre, normales à
   moins de 10° de la moyenne) → `.repere` ; le même QR n'est repris qu'après 2 s. Sans pose,
   rien.
4. **Pas** (`Mouvement.surPas`) → `.pas`, cap converti dans le repère ARKit par l'écart
   ARKit ↔ CoreMotion (figé quand le suivi est perdu) ; **baromètre** → `.barometre`.
5. **Numéros de porte** (`../LecturePortes.swift`) → `.porte` : actif dès que le plan a des
   `portes[].numero` (numéro de la cabine sur sa porte côté circulation, `numerosDesPortes`).
   C'est le cas à la fac (7213 et 8014) et sur le Mega Serena. **Murs** ARKit → `.mur`, lus
   seulement pendant un enregistrement, jamais appliqués (`appliquerMurs = false`).
   **Point touché** : propriété `depart` de la vue → `.toucher` ; l'app ne la passe pas.
6. Relocalisation de plus de 3 s → `resetTracking`, puis `.reancrage` (cap ancien = écart
   figé − cap CoreMotion) avant la première pose du nouveau repère.
7. `fusionnerEstimation` et le module web : supprimés (VisionAR prépare encore des messages pour
   l'ancien pont ; personne ne les lit). L'affichage glisse vers
   `estimation.transformation` (échelle comprise) en 0,3 s, et saute après un réancrage.
8. Flèches seulement si `flechesAutorisees` et suivi normal ; sinon « Position
   approximative » ou « Scannez le QR code du panneau le plus proche ».
9. **Enregistrement** : 5 touchers sur le titre ; `Documents/sessions/cf-session-….json`,
   feuille de partage iOS.

## Pas encore fait

- Aucune mesure réelle : tout est simulé. La première chose à faire à la fac est
  d'enregistrer des sessions et de les rejouer.
- Aucun test sur le plan que l'app envoie vraiment (exporté du paquet, sans murs).
- Lecture des numéros de porte : active à la fac, jamais vérifiée sur place ni testée en
  simulation avec Vision (seul `observerNumeroPorte` est testé). LiDAR : non branché.
- Orientation des QR absente des plans.
- `observerMur` peu testé ; l'ascenseur testé dans un seul scénario simulé.
