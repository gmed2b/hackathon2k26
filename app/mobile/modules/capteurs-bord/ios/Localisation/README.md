# Localisation : cœur natif du localisateur

Swift pur (Foundation et simd, ni ARKit ni UIKit). Ces fichiers sont compilés dans le pod
`capteurs-bord` (le podspec prend `ios/**/*.swift`) et testés sur le Mac par le paquet
SwiftPM `../../tests-localisation/`. Le contexte et les choix viennent de la veille
`docs/recherche/localisation-etat-de-l-art.md` (§3.2, §4.3, liste « Développeur 1 »).

**Tous les chiffres de ce document viennent de trajets simulés** sur le plan de la fac
(`data/fac/batiment-v2.json`, et `batiment.json` pour comparaison). Aucun n'est encore mesuré
avec un téléphone. Tous les réglages sont des **hypothèses** tant qu'ils n'ont pas été mesurés.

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

Conventions (les mêmes que `Calage.swift`) : plan = t + s·R(θ)·(x_ARKit, z_ARKit) ;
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
- **Manque dans les deux plans** : l'orientation des QR. Les tests l'injectent (hypothèse :
  le panneau d'entrée fait face au couloir de départ). Il faut la relever sur place et
  l'ajouter au plan (`orientation` en degrés, ou `normale`).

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
| Numéro de porte : σ | 0,5 m | hypothèse |
| Mur ARKit | ±8°, 0,3 m, σ 0,15 m, étendue ≥ 0,8 m | hypothèse, peu testé |
| Étage | tolérance ±30 % du dénivelé, baromètre exigé | hypothèse |
| Cap inconnu | 8 m de marche avant `converge` | hypothèse (veille : ≈ 9,5 m sans repère) |
| Sortie sûre | groupe ≥ 2 × second, ≥ 50 %, rayon ≤ 3 m | hypothèse |
| Repli marche | après 1 s sans suivi ; σ longueur 7 %, cap 4° par pas | hypothèse |
| Réinjection | σ 2 m, ±15° ; deux extinctions en 10 s → `perdu` | hypothèse |
| Ascenseur | gel si immobile 2 s (< 0,3 m) dans la cabine ; dégel au-delà de 1 m | hypothèse |
| Grille | 10 cm ; passage de porte 0,45 m de rayon ; mur ≤ 1 m d'épaisseur | hypothèse |
| Escalier en colimaçon RDC → R+1 | 5 m | hypothèse du plan v2 |

## Résultats des tests (SIMULÉS)

Lancer : `cd ../../tests-localisation && swift test` (debug) ou `swift test -c release`.
`PLAN_FAC=data/fac/batiment.json` force le plan v1. 21 tests, tous verts sur les deux plans.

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

Sur le plan v1 (moins de murs), le départ sans QR converge plus lentement (2 tirages sur 12
restent `ambigu`, sans flèches) : c'est le comportement voulu quand le plan ne tranche pas.

## Brancher dans `GuidageAR.swift` (étape suivante)

1. **Création** : à `lirePlans`, `PlanLocalisation(json:)` sur le JSON du plan embarqué,
   `CartePraticable(plan:)` hors du fil principal (≈ 0,1 s), puis `Localisateur`.
2. **`miseAJour`** : `observerPose(temps: frame.timestamp, position: colonne 3 de
   camera.transform, lacet: Geo.lacetCamera(colonne2:), suivi:)` avec `.normal`,
   `.limite` (limited) ou `.indisponible` (notAvailable). PoseQr est en `simd_float3` : convertir en `Vecteur3` (Double).
3. **`recevoirQr`** : `observerRepere(contenu, centre: pose.centre(taille:), normale:
   pose.normale, temps:)`. Sans pose (QR mal vu), ne rien envoyer.
4. **Mouvement** (`Mouvement.swift`) : chaque pas CMPedometer → `pas(longueur:cap:temps:)` ;
   CMAltimeter → `DetecteurEtage.ajouterPression`, hauteur ARKit → `ajouterAltitude` ;
   un événement → `observerEtage`.
5. **ARPlaneAnchor vertical** (si activé) → `observerMur`. **Vision** (numéro de cabine
   lu) → `observerNumeroPorte`. **Toucher sur la carte** → `initialiserParPointTouche`.
6. Après `resetTracking` → `reancrer`.
7. **Remplacer `fusionnerEstimation`** : `Calage(theta: e.transformation.theta)` et la
   position `e.position`, interpolés sur 0,3 s pour éviter les sauts à l'écran.
8. **Affichage** : flèches AR seulement si `e.flechesAutorisees` ; sinon « Position
   approximative » avec un cercle de rayon `e.rayon` ou l'espace `e.espace` ; `perdu` →
   demander de scanner un QR.
9. **Debug** : un `EnregistreurSession` qui écrit tous les événements dans le dossier
   Documents ; une session réelle de la fac se rejoue ensuite sur le Mac avec `Rejoueur`.

## Pas encore fait

- Aucune mesure réelle : tout est simulé. La première chose à faire à la fac est
  d'enregistrer des sessions et de les rejouer.
- Lecture du texte des portes (Vision) et LiDAR : non branchés.
- Orientation des QR absente des plans.
- `observerMur` peu testé ; l'ascenseur testé dans un seul scénario simulé.
