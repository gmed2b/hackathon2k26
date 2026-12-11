# Scénario de démonstration (jury, 6 à 7 minutes)

Préparation : `npm run build && npm run preview`, ouvrir http://localhost:4173/module/ (ou le serveur de développement). Prévoir un téléphone ou l'émulation mobile 390 × 844. Tout est simulé et affiché comme tel : aucune réservation réelle.

## 1. Le problème (30 s)

> « Aujourd'hui, au check-in, on choisit sa cabine sur un tiers de pont, en couleur seulement, sans savoir où l'on est dans le navire. Puis, à bord, on cherche son chemin. »

Montrer l'accueil : la vue 3D éclatée du Mega Serena (ponts tirés du modèle du navire).

## 2. Choisir ses cabines en connaissance de cause (2 min 30)

Un parcours en trois étapes, annoncé dans la barre du haut (allure de corsica-ferries.fr : logo sur bloc jaune, étapes en capitales) :
**1 Votre cabine** → **2 Récapitulatif** → **3 Confirmation**. On peut revenir en arrière en touchant une étape terminée.

- **Étape 1, « Choisissez votre cabine »** : en-tête photo (photo d'illustration créditée) avec la traversée en pastilles, puis le **plan du navire** (tiré de son modèle) : le navire entier posé sur la mer, sur le pont de la cabine déjà choisie (anneau qui pulse). Les cabines proposées s'allument de la poupe à la proue ; un clic sur l'une d'elles zoome en douceur dessus et ouvre sa fiche, posée du côté opposé. « Tout le pont » revient à la vue d'ensemble. Si la sélection est complète, la fiche propose « Choisir celle-ci à la place de … ». Barre de sélection marine (« Continuer » brille quand le compte est bon).
- **Le conseiller est ouvert d'emblée.** Sur ordinateur et tablette en largeur (dès 1024 px), c'est une colonne à droite du plan, sous le bandeau, aussi haute que le plan et sa barre de sélection : rien ne se superpose, et sa saisie est dans le pied marine, à la hauteur de « Continuer ». « Replier » (dans son en-tête), le bouton rond en bas à droite ou Échap (le focus dans la colonne) la replient en une poignée verticale « Conseiller » au bord droit du plan, qui s'élargit d'autant ; la poignée ou le bouton rond la rouvrent. La conversation est gardée, y compris en changeant de pont. Sur téléphone, le bouton rond ouvre un grand panneau du bas, posé sur la barre de sélection.
- **Ce que la réservation sait n'est pas redemandé** : une mobilité réduite (`PMR-001`) applique d'office « cabine accessible », et l'accueil le dit en une phrase. **La mer prévue compte** : si la prévision Open-Meteo de la traversée annonce une mer au moins peu agitée (Douglas 3) ou un vent moyen d'au moins 29 km/h (force 5 Beaufort), le conseiller commence par elle (« La mer sera peu agitée pendant votre traversée : vagues jusqu'à 1,2 m, vent jusqu'à 20 km/h. ») et demande tout de suite « Êtes-vous sensible au mal de mer ? ». Sinon, ou sans prévision, la question garde sa place.
- **Étape 2, « Votre récapitulatif »** : le choix relu en clair à gauche, la réservation en carte d'embarquement à droite (17:00 Toulon ┄ 16 h ┄ 9:00 Bastia), puis **Valider mes cabines**.
- **Étape 3, « Bon voyage ! »** : la coche se dessine ; le choix est marqué « simulation » tant que le backend n'est pas déclaré réel.

**Point d'entrée : le mail.** Avant la démo, générer le mail d'une réservation du backend (backend et `npm run dev -- --port 5176` lancés) : `npm run email -- FAMILLE-001` (ou `CHIEN-001`, `PMR-001`…). Ouvrir `artifacts/emails/enregistrement-FAMILLE-001.eml` dans Mail : « Votre traversée approche · Choisissez votre cabine », le récapitulatif de la réservation tiré du backend, un bouton **Choisir ma cabine**. Le clic ouvre le choix de cabine de cette réservation, rien à ressaisir. Options : `--site` (adresse du module, par défaut http://localhost:5176), `--api` (backend), `--to` (destinataires, séparés par des virgules), `--from` (expéditeur : votre propre adresse si vous envoyez vraiment le mail). Le mail se dit prototype non officiel, en haut et en bas, et n'utilise aucune adresse de Corsica Ferries.

1. **Choisir ma cabine** (réservation fictive `DEMO-PLAN-001` : 4 adultes, 2 enfants, 1 animal, 2 cabines). Bandeau « API simulée · données fictives ».
2. Le conseiller, déjà ouvert, pose une question à la fois, réponse d'un geste. D'abord le **type de cabine** (sauf si la mer prévue fait passer le mal de mer en premier) : « Avec hublot » (12 disponibles), « Sans hublot » (30), « Peu importe ».
3. **Dès la première réponse, le plan bouge** : il passe sur le bon pont, se centre sur la cabine conseillée (★) et affiche sa fiche posée sur le plan (photo d'illustration, emplacement, équipements, « Choisir cette cabine »). Le conseiller l'annonce : « D'après votre réponse, je vous conseille les cabines … Je vous les montre sur le plan. » La carte « Mon conseil pour l'instant » sous la conversation donne les numéros et l'emplacement.
4. Chaque réponse suivante affine le conseil (cabines côte à côte, animal, mal de mer, une dernière priorité). Mal de mer : milieu du navire dans la longueur (tangage), près de l'axe, loin des bords (roulis), pont bas, et le conseiller le dit en une phrase (« indication générale, pas une mesure du navire ») : « Avec cette réponse, je vous conseille plutôt … », et le plan suit. On peut aussi écrire : « on voyage avec notre chien et j'ai le mal de mer » → il répète ce qu'il a compris.
5. À la fin : « Mon conseil », « Pourquoi ce choix » en clair, les autres possibilités avec les flèches (le plan suit aussi). **Choisir ces cabines** → la fenêtre se replie, **étape 2, récapitulatif** : les cabines relues en clair, « 6 places pour 6 passagers ». **Valider mes cabines** → « Choix enregistré — simulation … Aucune réservation Corsica Ferries n'a été modifiée. »
6. À tout moment, on peut cliquer une autre cabine du plan : sa fiche s'affiche à la place. Recherche, filtres et liste sont rangés sous « Rechercher un numéro, filtrer ou voir la liste des cabines ». « Continuer » dans la barre de sélection mène au même récapitulatif.

## 3. Robustesse (1 min)

- Accueil → « Scénario conflit 409 » : sur le plan, choisir `7140` + une autre, continuer, valider → message clair, cabine retirée, disponibilités actualisées ; « Compléter ma sélection » ramène au plan.
- « Exemple d'API officiel (EXEMPLE-001) » : le module explique que ces 5 cabines ne figurent pas sur les plans fournis, au lieu d'inventer leur position.
- (Option) Couper le réseau : bandeau « Hors connexion », validation désactivée.

## 4. Intégration au site (1 min)

- **Page hôte de démonstration** : l'iframe du module dans une page simulant l'étape GWT ; la colonne de droite reçoit `module:ready`, `selection:changed`, `selection:confirmed` (marqué SIMULATION) ; le bouton « host:set-reservation » charge une autre réservation.
- Montrer le mode intégré (`embedded=true`) : ni en-tête ni pied de page, styles isolés. Renvoyer à `docs/integration-gwt-webview.md` (GWT, serveur Java, WebView Android/iOS).

## 5. À bord (1 min)

- « Me repérer à bord » (mobile) : « Simuler un scan (démo) » positionne le passager près de la cabine 7141 ; destination « Ma cabine … » (cabines validées à l'étape précédente), un numéro, ou un service (ex. Wellness SPA, pont 9).
- Indications factuelles : pont à rejoindre, zone, plage « Cabins » des panneaux. **Pas de tracé** pour l'instant : le back calcule l'itinéraire sur le modèle, le front ne l'affiche pas encore.
- Cocher « Itinéraire sans marche (PMR) » : le module refuse de présenter un trajet comme accessible et indique les toilettes accessibles signalées.

## 6. Conclusion (30 s)

> « Le module lit le modèle de chaque navire de la flotte, respecte la charte Corsica Ferries, s'intègre sans toucher au moteur de réservation, et ne montre jamais une information qu'il n'a pas. Pour aller plus loin : afficher l'itinéraire pas à pas calculé par le back. »

## Questions probables

| Question | Réponse courte |
|---|---|
| Pourquoi pas d'itinéraire ? | Aucune donnée de circulation : un trait à travers les cabines serait faux et dangereux. |
| La 3D est-elle réaliste ? | Les ponts oui (extrudés du modèle du navire) ; la coque est illustrative et annoncée comme telle. |
| Extension à la flotte ? | Le navire est publié par l'atelier ; le front suit le `navireCode` de la réservation, sans code à écrire (`docs/data-pipeline.md`). La fac de démonstration (`DEMO-FAC-001`) le montre. |
| Sécurité de l'intégration ? | Origines en liste blanche, messages validés, jamais `'*'`, confirmation revérifiée côté serveur. |
| Accessibilité ? | Clavier, lecteur d'écran, contrastes AA, états jamais portés par la seule couleur, alternative textuelle à la 3D. |
