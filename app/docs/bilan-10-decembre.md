# Bilan du 10 décembre au soir

> Fait à la fusion de toutes les branches dans `main` (21 h 30). Tout ce qui est écrit ici a été vérifié dans le dépôt ce soir ; ce qui n'a pas été testé est dit.

## 1. Le dépôt après le rangement

**Fusionné dans `main`** : `origin/main` (back d'AngelFireLA, étape « Installations » de Mélissa), `front-enregistrement` (Mélissa), `front-choix-cabine-3d` (Momo, qui contenait déjà tout `front-enregistrement`), les branches `front` et `back` (déjà intégrées), et le travail local de Mehdi (mobile natif, modèle 3D v2, plan CAO de la fac). Aucun conflit.

**Retiré** (reste dans l'historique git) :

| Retiré | Pourquoi | Où est passé l'utile |
|---|---|---|
| `app/front-3d/` (module web three.js + WebView) | Remplacé par l'app mobile native (décision du 10/12, [plan-app-mobile.md](plan-app-mobile.md)) | La maquette 3D utilisée par le choix de cabine → `front/src/three/maquette/` ; les dépendances des outils → `data/outils/package.json` |
| `app/vitrine-3d/` (Momo, le navire en mer) | Troisième appli, hors des deux produits | Sa livrée réelle est déjà dans le front (`front/src/three/livreeReelle.ts`) ; récupérable au commit `ad993d7` |
| Prototype historique du front (`src/*.ts` à la racine, `legacy/prototype-v1/`, `public/ships`, `public/sw.js`, `integration.html`) | Remplacé par le module `/module/` | — |
| `front/artifacts/` (42 captures et un rapport) | Générés, périmés depuis le nouveau design | `npm run screenshots` les refait (dossier ignoré) |
| `docs/prototype-reperage.md` | Décrivait la v1 WebView | [reperage-ar.md](reperage-ar.md) (v2) |
| `app/README.md` | Doublon | [README racine](../../README.md) |

**Simplifié** : une seule configuration Vite dans le front, `/` redirige vers le choix de cabine, scripts npm réduits (`dev`, `build`, `preview`, `test`, `test:e2e`, `email`). `comment-gagner-un-hackathon.md` → [guide-hackathon.md](guide-hackathon.md). README, CLAUDE.md, `.gitignore` et `.claude/launch.json` à jour.

**Vérifié après le rangement** :

| Partie | Vérification | Résultat |
|---|---|---|
| back | `uv run pytest` | 196 tests réussis |
| back | API lancée, `GET /reservation/FAMILLE-001/cabines` et `/paquet` | 200 (49 cabines proposées, 8466 attribuée par défaut, paquet de 700 Ko) |
| front | `npm run build` | réussi |
| front | `npm test` (Vitest) | 96 tests réussis (après la fusion de Mélissa, 22 h 30) |
| front | `npm run test:e2e` (Playwright, build de production) | 23 tests réussis |
| mobile | `npx tsc --noEmit` | aucune erreur |
| mobile | tests de navigation, lint, build iOS | **non relancés ce soir** |

## 2. Ce qui est fait

### Back (AngelFireLA) : `app/back/`

- Import des 4 SVG du mentor (fond, ponts 7, 8, 11) dans SQLite ; cabines avec leur position sur le plan.
- Données **réelles** du Mega Serena sourcées une par une (navire, ponts, lieux, garages, escaliers et ascenseurs, traversées) et données **fictives** étiquetées et remplaçables domaine par domaine (attributs des cabines, occupation, réservations).
- **Contrat du choix de cabine** : `GET` / `POST /reservation/{id}/cabines`, avec cabine attribuée par défaut, véhicule, catégorie payée, traversée.
- Itinéraires pas à pas voiture → cabine → lieu → voiture, mode PMR, « le plus proche » par type de lieu.
- **Paquet hors ligne** du navire et du passager avec `ETag` / `304`, consommé par le mobile.
- 196 tests.

### Web app d'enregistrement (Mélissa, Momo) : `app/front/`

- **Le mail** « Votre traversée approche · Choisissez votre cabine » (`npm run email`), tiré du back, plusieurs destinataires, lien direct vers le choix.
- **La réservation déjà chargée** : bandeau en carte d'embarquement, rien à ressaisir.
- **Parcours en étapes comme sur corsica-ferries.fr** (page autonome, Mélissa, 22 h 31) : 1 Votre cabine → 2 Récapitulatif → 3 Confirmation « Bon voyage ! ». Le plan s'ouvre sur le navire entier et sur la cabine déjà attribuée, zoome en douceur sur la cabine cliquée, et propose « Choisir celle-ci à la place de … ». En mode intégré, un seul écran.
- **Conseiller** dans un panneau « Besoin d'aide ? » : une question à la fois (type de cabine d'abord, animal, PMR, mal de mer, cabines côte à côte), phrases libres comprises par mots-clés, le plan suit chaque réponse (pont, centrage, fiche ★).
- **Maquette 3D** du Mega Serena (modèle de Mehdi, livrée réelle de Momo), ponts écartés ou assemblés, lieux et cabines proposées épinglés. Repli 2D sans WebGL.
- Fiche de cabine avec photos d'illustration et visite panoramique, recherche, filtres, sélection limitée au nombre de cabines, validation relue en clair, erreurs du contrat (400, 404, 409, réseau).
- **Intégration** : mode `embedded=true` sans en-tête, CSS isolé, `postMessage` à origine contrôlée, page hôte GWT simulée.
- **Hors connexion** : service worker, validation désactivée hors ligne.
- Design moderne aux couleurs Corsica Ferries (page autonome), design mesuré sur corsica-ferries.fr en mode intégré.

### App mobile (Mehdi) : `app/mobile/`

- App native « Corsica Ferries » (Expo Router) : les 5 onglets et le menu de l'app officielle, en plus simple.
- **Ma traversée** : carte d'embarquement avec QR code, **sans réseau** (SQLite + paquet embarqué), synchro en arrière-plan avec le back.
- **À bord** : hub avec la voiture et la cabine, **mémo parking** (pont, zone, photo, note), **que faire à bord** (le plus proche de la cabine d'abord), **scanner** les QR de bord, **ouvrir ma cabine** (démonstration), notification de débarquement.
- **Explorer le navire en 3D native** (Three.js WebGPU), plan du Mega Serena et plan de la fac.
- **Guidage pas à pas** (A*, PMR, consignes en texte) et **réalité augmentée** native (ARKit) branchée sur le **localisateur v2** en Swift (filtre sur la transformation ARKit → plan, recalage par QR, pas, baromètre).

### Données et design (Mehdi) : `app/data/`, `app/design/`

- **Plan de la fac refait en CAO** (`batiment-v2.json` + GLB), au format des plans du navire : c'est le « navire » de la démo. Affiches QR à imprimer.
- **Modèle Blender du Mega Serena** à l'échelle depuis le plan général officiel : coque, ponts, 476 cabines, intérieurs, garages ; version allégée pour le web et le mobile. Travail en cours ce soir (objets meublés, livrée).
- Plan vectoriel pont par pont (432 cabines, services, garages), maquettes, tableau blanc.

### Réflexion et docs

Défi, briefing du mentor, contrat d'API, idées triées, vision de l'enregistrement, plan de l'app mobile, repérage AR, veilles (app et site Corsica Ferries, charte, parcours de check-in actuel, Corsica Linea, capteurs, localisation, AR et IA).

## 3. Face au barème

| Critère (par ordre d'importance) | Où on en est | Ce qui manque |
|---|---|---|
| 1. Réflexion et scénarios d'usage | Riche (docs, veilles, idées) | **SPEC.md n'est pas à jour** : persona, 3 fonctionnalités et scénario de démo encore « à confirmer » ou vides |
| 2. Expérience utilisateur | Parcours mail → choix complet ; app mobile soignée | Un test avec une personne extérieure à l'équipe |
| 3. Intégration dans l'écosystème | Iframe GWT + `postMessage`, contrat d'API, écrans React Native natifs | **Un schéma d'architecture unique** (web, mobile, back, systèmes Corsica Ferries) pour le jury ; justifier « natif plutôt que WebView » (argument écrit dans plan-app-mobile.md) |
| 4. Structuration et clarté du code | Rangé ce soir : 3 applis, tests sur chacune | — |
| 5. Nouvelles fonctionnalités | Conseiller, 3D, mémo parking, guidage, AR | — |
| 6. Avancement du prototype | Les deux parcours tournent | Mesures réelles à la fac |
| 7. Mobilité | Responsive, hors ligne sur web et mobile | — |
| 8. Sécurité | CORS restreint, origines `postMessage` contrôlées, aucune confirmation hors ligne, aucun secret | Une page « sécurité » pour le pitch (authentification de la réservation : à définir avec Corsica Ferries) |
| 9. Open data | Données publiques sourcées sur le navire | **Aucune donnée open data branchée** : la météo marine (Open-Meteo Marine) pour le conseil « mal de mer » serait la plus utile |
| 10. Réponse au cahier des charges | Web + mobile + API mock + plans | Les plans CSV promis n'ont jamais été fournis : le dire |

## 4. Ce qui reste à faire

**Pour le test à la fac (priorité 1)**

1. Installer la version Release sur l'iPhone, imprimer et coller les affiches QR (`data/fac/qr-codes-a-imprimer.pdf`).
2. Relever l'orientation de chaque affiche et la saisir dans `ORIENTATIONS_RELEVEES` (`mobile/src/app/(onglets)/a-bord/guidage-ar.tsx`) ; vérifier la position des affiches.
3. Enregistrer des marches (entrée = garage → salle = cabine → amphi = restaurant → retour) et mesurer la précision. Détail : [reperage-ar.md](reperage-ar.md).
4. Filmer le parcours pour la vidéo de démo.

**Pour la démo et le pitch**

5. Mettre à jour **SPEC.md** : persona, les 3 fonctionnalités, le scénario minute par minute, la liste du simulé.
6. Répéter le parcours complet : mail → choix de cabine (web) → carte d'embarquement → mémo parking → guidage → retour à la voiture (mobile).
7. Schéma d'architecture et page d'intégration pour le jury.
8. Régénérer le paquet embarqué du mobile (`mobile/README.md`) pour que la cabine du mobile soit celle choisie sur le web pendant la démo.

**Fonctionnalités notées mais pas faites**

- Météo et état de la mer le jour de la traversée dans le conseiller (open data).
- Montée en gamme (proposer une autre catégorie que celle payée) : non prévue.
- Affluence par zone (pas de donnée réelle), agent vocal, traductions, rappel de débarquement sur l'heure réelle d'arrivée.
- Le web garde des pages « Explorer » et « Me repérer » qui doublent le mobile : à retirer ou à garder comme aperçu avant le départ (décision à prendre).

## 5. Risques

| Risque | Parade |
|---|---|
| Wi-Fi de la fac qui isole les appareils | L'app mobile tourne sans réseau ; pour le web, partage de connexion d'un téléphone |
| `navire.db` périmée après un pull : API en erreur 500 | `uv run python -m app.importation` après chaque pull qui touche le back |
| ARKit qui dérive (couloir uniforme, lumière) | L'écran cache les flèches, le guidage pas à pas reste disponible |
| Modèle 3D modifié en parallèle ce soir | Le GLB du front (`data/navire/mega-serena-accueil.glb`) se régénère avec `data/outils/alleger_navire.mjs` ; vérifier la vue 3D après |
