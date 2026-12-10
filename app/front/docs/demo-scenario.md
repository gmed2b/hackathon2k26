# Scénario de démonstration (jury, 6 à 7 minutes)

Préparation : `npm run build && npm run preview:module`, ouvrir http://localhost:4173/module/ (ou le serveur de développement). Prévoir un téléphone ou l'émulation mobile 390 × 844. Tout est simulé et affiché comme tel : aucune réservation réelle.

## 1. Le problème (30 s)

> « Aujourd'hui, au check-in, on choisit sa cabine sur un tiers de pont, en couleur seulement, sans savoir où l'on est dans le navire. Puis, à bord, on cherche son chemin. »

Montrer l'accueil : la vue 3D éclatée du Mega Serena (ponts 7, 8 et 11 issus des plans officiels, autres ponts signalés « plan non fourni »).

## 2. Choisir ses cabines en connaissance de cause (2 min 30)

1. **Choisir ma cabine** (réservation fictive `DEMO-PLAN-001` : 4 adultes, 2 enfants, 1 animal, 2 cabines). Bandeau « API simulée · données fictives ».
2. Le plan du pont 7 s'ouvre sur les cabines proposées, numéros lisibles ; mini-carte pour la vue d'ensemble ; onglets de ponts avec le nombre de cabines proposées.
3. **Assistant** : préférences pré-cochées depuis la réservation (famille, animal). Ouvrir une recommandation : chaque critère est justifié ; « calme » et « proche des ascenseurs » sont **non évaluables** — on ne les invente pas.
4. Filtrer « Animaux acceptés », rechercher `7141` → la cabine est centrée et détaillée (« vers l'avant du navire, dans l'axe du navire »).
5. Choisir deux cabines ; tenter une troisième → message de limite. Basculer en **Vue 3D** : la sélection apparaît en jaune dans la maquette ; rotation, « Éclatés », « Pont seul ».
6. **Valider** → « Choix enregistré — simulation … Aucune réservation Corsica Ferries n'a été modifiée. »

## 3. Robustesse (1 min)

- Accueil → « Scénario conflit 409 » : choisir `7140` + une autre, valider → message clair, cabine retirée, disponibilités actualisées.
- « Exemple d'API officiel (EXEMPLE-001) » : le module explique que ces 5 cabines ne figurent pas sur les plans fournis, au lieu d'inventer leur position.
- (Option) Couper le réseau : bandeau « Hors connexion », validation désactivée.

## 4. Intégration au site (1 min)

- **Page hôte de démonstration** : l'iframe du module dans une page simulant l'étape GWT ; la colonne de droite reçoit `module:ready`, `selection:changed`, `selection:confirmed` (marqué SIMULATION) ; le bouton « host:set-reservation » charge une autre réservation.
- Montrer le mode intégré (`embedded=true`) : ni en-tête ni pied de page, styles isolés. Renvoyer à `docs/integration-gwt-webview.md` (GWT, serveur Java, WebView Android/iOS).

## 5. À bord (1 min)

- « Me repérer à bord » (mobile) : « Simuler un scan (démo) » positionne le passager près de la cabine 7141 ; destination « Ma cabine … » (cabines validées à l'étape précédente), un numéro, ou un service (ex. Wellness SPA, pont 9).
- Indications factuelles : pont à rejoindre, zone, plage « Cabins » des panneaux. **Pas de tracé** : le graphe de circulation n'est pas fourni ; l'algorithme A* est prêt et testé.
- Cocher « Itinéraire sans marche (PMR) » : le module refuse de présenter un trajet comme accessible et indique les toilettes accessibles signalées.

## 6. Conclusion (30 s)

> « Le module réutilise les plans officiels, respecte la charte Corsica Ferries, s'intègre sans toucher au moteur de réservation, et ne montre jamais une information qu'il n'a pas. Pour aller plus loin : les plans des autres ponts et le relevé des circulations. »

## Questions probables

| Question | Réponse courte |
|---|---|
| Pourquoi pas d'itinéraire ? | Aucune donnée de circulation : un trait à travers les cabines serait faux et dangereux. |
| La 3D est-elle réaliste ? | Les ponts oui (extrudés des plans officiels) ; la coque est illustrative et annoncée comme telle. |
| Extension à la flotte ? | Un manifeste + `npm run import:ship` ; aucun code de rendu à écrire (`docs/data-pipeline.md`). |
| Sécurité de l'intégration ? | Origines en liste blanche, messages validés, jamais `'*'`, confirmation revérifiée côté serveur. |
| Accessibilité ? | Clavier, lecteur d'écran, contrastes AA, états jamais portés par la seule couleur, alternative textuelle à la 3D. |
