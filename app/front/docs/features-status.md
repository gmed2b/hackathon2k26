# État des fonctionnalités

Légende : ✅ réalisé et couvert par un test exécuté · 🟡 réalisé, simulé ou non testé automatiquement · ⛔ bloqué par des données manquantes · ➖ non réalisé.

Tests : `tests/unit/*.test.ts` (Vitest) et `tests/e2e/*.spec.ts` (Playwright Chromium, build de production). Les résultats de la dernière exécution sont rapportés dans le compte rendu de livraison ; relancer `npm run test` et `npm run test:e2e` pour les vérifier.

## Choix de cabine

| Fonction | État | Test |
|---|---|---|
| Navire de la réservation (`navireCode`) : plan tiré du modèle cf-navire/1 (`GET /flotte/{code}`, cache IndexedDB + ETag) ; Mega Serena ponts 7, 8, 11 (218 / 172 / 42 cabines), fac de démonstration (étages) | ✅ | e2e `booking` « plan… », « …le navire vient de la réservation », unit `planData` |
| Plan 2D composé depuis le modèle : orientation adaptative, cadrage de lecture, mini-carte, zoom/déplacement | ✅ | e2e « zoom du plan 2D », unit `geometry` |
| Recherche par numéro (proposée, présente seulement sur le plan, introuvable) | ✅ | e2e « recherche, sélection sur le plan et détail » |
| Sélection multiple limitée au nombre de la réservation, message de limite | ✅ | e2e « limite de sélection », unit `selection`, `bookingStore` |
| Filtres (type, capacité, PMR, animaux, serrure), estompage des non proposées | ✅ | e2e « filtres… », unit `filters` |
| Capacité vs passagers, alertes animal / PMR | ✅ | unit `selection` |
| Validation (règles du contrat, dans l'ordre du serveur) et confirmation **simulée** | ✅ | e2e « confirmation simulée… », unit `api`, `bookingStore` |
| Erreurs 400 (nombre, doublon), 404, 409 avec actualisation, réseau, format | ✅ | unit `api`, e2e « conflit HTTP 409 » |
| Cabines de l'API absentes des plans signalées (EXEMPLE-001) | ✅ | e2e « réservation dont les cabines ne figurent pas… », unit `planData` |
| Assistant explicable, critères non évaluables sans points | ✅ | unit `recommendation` |
| Un seul écran : plan et conseiller côte à côte dès l'arrivée, puis validation | ✅ | unit `advisor` (parcours) · e2e « dès l’arrivée… » |
| Conseiller conversationnel local : type de cabine en premier (avec / sans hublot, suite), questions utiles seulement, réponses suggérées, phrases libres par mots-clés (négations comprises) | ✅ | unit `advisor` · e2e « conseiller… » (écrits, à exécuter) |
| Conseil en direct : proposition recalculée à chaque réponse, annoncée par le conseiller ; le plan change de pont, se centre sur la cabine conseillée (★) et affiche sa fiche ; raisons en clair, autres possibilités | ✅ | unit `advisor` · e2e « conseiller : le plan suit chaque réponse… » · vérifié dans le navigateur (1440 × 900, 375 × 812) |
| Propositions de combinaisons de cabines (capacité, type, animal, PMR sur l'ensemble ; exigence impossible signalée) | ✅ | unit `advisor` |
| Choix libre sur le plan : ponts proposés seulement, fiche posée sur le plan (panneau du bas sur mobile), recherche / filtres / liste repliés | ✅ | e2e « plan… », « recherche… », « filtres… » |
| Écran de validation (relecture en clair, capacité, alertes, hors connexion) | ✅ | e2e « confirmation », « conflit », hors connexion (écrits, à exécuter) |
| Mobile : panneau du bas, barre « Continuer » | ✅ | e2e « fiche en panneau… » (390 × 844, écrit, à exécuter) · vérifié dans le navigateur |
| Clavier : lien d'évitement, cabines du plan, boutons | ✅ | e2e « navigation au clavier… » |
| Sélection d'une cabine en cliquant dans la 3D | 🟡 | vérifiée manuellement, pas de test automatique |
| Prévision de mer de la traversée (Open-Meteo, sans clé) : pastille « Mer peu agitée · vagues 1,2 m · vent 20 km/h » dans le billet et le bandeau, détail par point et par heure, source et heure de récupération ; échelle de Douglas (OMM) ; « hors horizon » et « non disponible » sans aucune valeur ; mer agitée ou pire → le conseiller le dit et propose « Privilégier le milieu du navire » (critère `motion`) | ✅ | unit `meteoMarine` (réponse Open-Meteo enregistrée) · `npm run meteo` (appel réel) · vérifié dans le navigateur (1440 × 900, 768 × 1024, 375 × 812) |

## Visualisation 3D

| Fonction | État | Test |
|---|---|---|
| Maquette 3D au choix de cabine, cabines et lieux épinglés depuis le modèle (Mega Serena) ; pas de 3D pour un navire sans maquette (fac : 2D seule) | ✅ | e2e `viewer3d`, « réservation sur la fac… », unit `shipModelPins` |
| Exploration : ponts du modèle extrudés à leur altitude, empilés / éclatés / pont seul, transparence des ponts supérieurs | ✅ | e2e `viewer3d` |
| Rotation, zoom, recentrage, caméras perspective / dessus / profil | ✅ (rotation, zoom, recentrage) · 🟡 (dessus / profil) | e2e `viewer3d` |
| Repli 2D sans WebGL (`?webgl=off`, perte de contexte) | ✅ | e2e « repli 2D forcé » |
| Coque | 🟡 illustrative (contour du navire dans le modèle), annoncée comme telle | — |

## Exploration et repérage

| Fonction | État | Test |
|---|---|---|
| Lieux du modèle du navire par pont (restaurants, bars, toilettes, garages…) | ✅ | e2e « exploration… », unit `planData` |
| Emplacement des lieux sur le pont | 🟡 tiré du modèle, non vérifié : affiché « position approximative » | e2e « exploration… », unit `planData` |
| Position par QR (format court ou URL), saisie, appui sur le plan | ✅ lecture du code · 🟡 caméra (`BarcodeDetector`, non testée) | unit `positioning` |
| Indications factuelles (pont, zone, côté, plage de numéros) | ✅ | e2e « repérage… », unit `positioning` |
| Itinéraire pas à pas | ➖ calculé par le back (`/flotte/{code}/itineraire`), pas encore affiché par le front | — |
| Mode PMR : aucun trajet présenté comme accessible | ✅ | e2e « mode PMR… » |
| Serrure connectée (Salto) | 🟡 information affichée ; **aucune ouverture tentée** | — |

## Intégration, hors connexion, sécurité

| Fonction | État | Test |
|---|---|---|
| Mode intégré sans en-tête ni pied de page, CSS isolé | ✅ | e2e « mode intégré… » |
| `postMessage` validé dans les deux sens (page hôte simulée) | ✅ | e2e « page hôte simulée… », unit `bridge` |
| Ponts natifs Android / iOS | 🟡 code présent, non testé sur appareil | — |
| Adaptateur HTTP (`VITE_API_URL`) | ✅ avec `fetch` simulé · 🟡 jamais branché sur un vrai backend | unit `api` |
| Service worker, application disponible hors ligne, confirmation désactivée | ✅ | e2e « hors connexion… » |
| Disponibilités enregistrées (IndexedDB, 24 h) marquées obsolètes | 🟡 | non couvert par un test automatique |
| Routes et paramètres d'intégration conservés | ✅ | unit `runtime` |

## Qualité

| Sujet | État |
|---|---|
| Captures 375 × 812, 390 × 844, 768 × 1024, 1440 × 900, 1920 × 1080 | ✅ `npm run screenshots` → `artifacts/screenshots/` |
| Navigateurs | 🟡 Chromium seulement (Firefox, Safari, WebView non testés) |
| Lecteur d'écran | 🟡 sémantique et attributs ARIA en place ; pas de test manuel NVDA / VoiceOver |
| Audit automatique (axe, Lighthouse) | ➖ non exécuté |
| Performance sur téléphone d'entrée de gamme | ➖ non mesurée |

## Hors périmètre ou non réalisé

- Données open data de Corsica (critère du cahier des charges) : ➖ non utilisées.
- Prix, prestations, paiement : hors périmètre (le moteur existant les gère).
- Authentification et session Corsica Ferries : ➖ à définir avec leurs équipes.
