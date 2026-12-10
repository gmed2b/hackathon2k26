# CorsicaFerries

Prototype de compagnon de traversée en français pour le Mega Serena, réalisé pour le hackathon Corsica Ferries. Node 22.16 ou ultérieur.

## Démarrage

- `npm ci` installe les dépendances.
- `npm run dev` lance Vite.
- `npm test` vérifie la sélection et les règles de recommandation.
- `npm run build` vérifie TypeScript strict et construit l’application.
- `npm run preview` sert la version de production. Le service worker nécessite localhost ou HTTPS. Après son activation, couper la connexion et recharger pour vérifier les plans, la scène et la réservation de démonstration.

## Données et représentation

Les quatre SVG fournis sont conservés dans `public/ships`. Les ponts 7, 8 et 11 partagent un viewBox de 330 × 1750. Ils contiennent respectivement 218, 172 et 42 groupes de cabine, indexés lorsqu’un `data-name` numérique correspond exactement au texte enfant. Les tracés de cabine comprennent notamment des rectangles et des chemins courbes, placés sous des groupes translatés. Le calque `Layer_9` porte les démarcations, avec des matrices qui diffèrent selon les ponts.

Le moteur SVGLoader applique les transformations imbriquées. `src/plan3d.ts` convertit les contours et les formes de cabine en géométries Three.js dans un repère commun. La coque est une extrusion illustrative du chemin `path6378-7` de `MSE-Background.svg`. L’extrusion et la constante `DECK_GAP` sont des choix d’affichage sans dimension réelle. Le pont 9 est signalé sans plan. Aucun autre plan n’est déduit.

Les numéros fictifs 7012, 7023, 8014, 9003 et 9007 n’ont aucune correspondance exacte avec les plans des ponts déclarés. La liste permet de les choisir en simulation et indique que leur emplacement manque. Les plans ne présentent comme disponibles que les cabines retournées pour la réservation et associées par pont et numéro exacts.

## Réservation et recommandations

L’adaptateur local utilise le JSON fourni. Pour connecter une API, définir `VITE_API_URL` dans `.env.local` et ajouter `?reservationId=…` à l’URL. Les opérations existantes sont GET et POST sur `/reservation/:id/cabines`. Le serveur reste responsable de l’authentification, des validations et des disponibilités. L’intégration CORS, WebView ou iframe reste à valider avec le backend.

L’assistant classe selon les critères connus satisfaits. Si le passager demande l’accessibilité PMR ou l’acceptation d’un animal, les cabines incompatibles sont écartées des recommandations. Le critère famille utilise une capacité d’au moins trois places comme seuil de recommandation. Les données disponibles couvrent aussi le type extérieur. Calme, proximité entre cabines, ascenseurs, restaurants et mouvements nécessitent des données validées.

## Navigation et limites

La recherche par numéro localise les cabines présentes dans les SVG. Aucun CSV, panneau photographié ni vidéo de check-in n’était présent dans le dossier et les pièces jointes examinés. Les emplacements des services et le graphe de circulation validé sont nécessaires pour afficher les points d’intérêt et calculer un trajet, notamment PMR.

Le service worker précharge la page, ses ressources compilées et les quatre SVG. Les données privées de réservation ne sont pas mises en cache et une confirmation réelle requiert une connexion. La simulation reste utilisable hors ligne. La touche Tab, les boutons et le plan SVG permettent l’usage au clavier. Le navigateur propose la vue 2D lorsque la 3D échoue. La compatibilité avec les WebView de Corsica Ferries et l’audit d’accessibilité complet restent à vérifier.

## Intégration dans l’enregistrement en ligne

Lancer npm run dev:module, puis ouvrir /integration.html sur l’adresse locale affichée. La page hôte de démonstration charge /module/?embedded=true&reservationId=DEMO-PLAN-001#/booking dans une iframe. Elle illustre la reprise du check-in après validation en simulation et le retour après annulation.

En production, la page hôte fournit l’identifiant d’une réservation authentifiée. Elle vérifie l’origine et la fenêtre émettrice des événements du protocole corsicaferries version 1. selection:confirmed déclenche la reprise du parcours et selection:cancelled le retour. Le champ payload.simulation distingue les données de démonstration. La validation métier reste côté serveur. Si l’hôte et le module sont servis sur des origines distinctes, ajouter l’origine exacte de l’hôte à VITE_HOST_ORIGINS et configurer l’hébergement et l’API en conséquence.

Le point d’insertion proposé est le choix d’emplacement présenté dans la page publique [Enregistrement en ligne](https://www.corsica-ferries.fr/checkin.html). La page [Gérer mes billets](https://www.corsica-ferries.fr/corsica-club/resa/) sert d’entrée à la gestion de la réservation.
