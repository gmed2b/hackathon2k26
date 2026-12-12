# Audit visuel de corsica-ferries.fr et design system du module

## Méthode

- Pages publiques consultées le 10/12/2026 dans un navigateur, sans authentification, en nombre limité (accueil et pages de contenu), sans aucune réservation, aucun paiement ni saisie de données personnelles. Le moteur de réservation n'a pas été copié.
- Valeurs **mesurées** avec `getComputedStyle` (couleurs, polices, tailles, rayons, ombres, hauteurs, transitions) et comptage des occurrences ; points de rupture relevés dans les feuilles de style.
- Écran de choix de cabine existant (GWT) : vidéo fournie pour le hackathon.
- Logo : à la demande de l'équipe, pour la cohérence avec le site, le module affiche le logo PNG officiel (`corsica-logo_fr.png`, 237 × 83, servi par `co.corsicaferries.com`, copié dans `src/assets/brand/corsica-ferries-logo.png`) sur le bloc jaune, **toujours accompagné de la mention « Prototype hackathon · non officiel »**. Son usage hors du hackathon reste à valider avec Corsica Ferries. Les photos de cabines sont celles du site, présentées comme « photos d'illustration ». Les feuilles de style ne sont pas redistribuées, et aucune capture du site n'est stockée dans le dépôt ; la comparaison ci-dessous s'appuie sur les mesures.

Résultat : `src/styles/tokens.css`. Les valeurs non mesurées sont marquées `[décision]` dans le fichier.

## Tokens relevés

| Catégorie | Valeurs | Usage observé |
|---|---|---|
| Bleu marine | `#252b6a` (2 076 occurrences) | texte, liens, en-tête, bandeaux |
| Bleu profond | `#00206e` | titres et bordures du bandeau cookies, anneau de focus |
| Jaune | `#ffed00`, survol `#e6d400` | bouton principal `.btn-primary`, bloc logo de l'en-tête |
| Fonds | `#f1f3f8`, `#dce0ec` (lavande), `#eef1f8` | sections, bouton secondaire (« Étape précédente ») |
| Bordures | `#dbdcdd`, `#bec1d4`, champs `#767676` | cartes, champs du check-in |
| Police | Montserrat 400/500/600/700, **capitales** pour titres et boutons | toute l'interface |
| Tailles | 12 · **14** (la plus fréquente) · 16 · 20 · 22 · 26 · 30,8 px | libellés → H1 |
| Rayons | 0 (cookies), 2 px, **3 px** (boutons, sélecteurs), 8 px (carte cookies), 50 % | |
| Ombres | `0 2px 8px rgb(99 99 99/.2)`, `3px 2px 10px #dce0ec` (cartes) … | |
| Composants | bouton 44,67 px de haut, champs 48 px, en-tête 98 px (60 px mobile), focus `3px solid #00206e` | |
| Points de rupture | 480, 600, **768** (303 règles), **960** (163 règles), 1150, 1280 px | |

## Motifs repris

- **En-tête** : bloc jaune à gauche avec la marque, navigation en capitales bleu marine, indicateur de page active (soulignement jaune), statut de connexion à droite.
- **Titres** en capitales bleu marine avec barre jaune courte dessous (motif observé, dimension non mesurée → `[décision]` 40 × 3 px).
- **Boutons** : principal jaune / texte bleu marine en capitales ; secondaire lavande ; contour bleu marine pour les actions tertiaires ; mêmes hauteurs et rayons.
- **Bandeau de réservation** bleu marine (repris du récapitulatif de prix de l'écran GWT) pour rappeler la réservation en cours.
- **Fil d'étapes** en capitales dans la barre du haut, en page autonome : Votre cabine · Récapitulatif · Confirmation (`CheckinHeader.tsx`).
- **Plan** : composé depuis le modèle du navire ; coque blanche bordée de jaune (`.fp-plan .fp-hull`, `module.css`), qui rappelle la coque jaune des plans du check-in.

## Décisions (non mesurées) et justification

| Décision | Raison |
|---|---|
| États de cabine : vert `#2e7d32` (proposée), jaune (sélection), bleu `#1f5fbf` pointillé + ★ (recommandée), gris hachuré (non proposée) | Reprend la logique vert/jaune/gris de l'écran GWT, mais **jamais la couleur seule** (WCAG 1.4.1) : motif, pictogramme, libellé vocal |
| Texte secondaire `#4a4f7a` | Bleu marine éclairci, contraste 7,80:1 sur blanc |
| Marqueurs A (bleu profond) / B (rouge `#b3261e`) | Couple départ/arrivée lisible, doublé des lettres |
| Mini-carte, cadrage de lecture | Résout la perte de contexte de l'écran actuel (un tiers de pont) |
| Panneau du bas + barre de validation fixe sur mobile | Le récapitulatif latéral du desktop n'a pas sa place en 375 px |
| Parcours en étapes de la page autonome (`src/styles/parcours.css`) : en-tête comme corsica-ferries.fr (bandeau gris, logo sur bloc jaune, étapes en capitales marine) ; en-tête d'étape photo sous voile bleu nuit `rgb(0 32 110 / 0.75)` avec bloc marine et titre en capitales ; angles droits partout ; barre de sélection marine ; récapitulatif en carte d'embarquement ; conseiller ouvert d'emblée dans une colonne à droite du plan, sous le bandeau (dès 1024 px ; repliée, une poignée verticale « Conseiller »), grand panneau du bas et bouton rond sur téléphone ; plan ouvert sur le navire entier (vue d'ensemble sur grand écran, hauteur de la zone à la mesure du navire), fond de mer, zoom en douceur sur la cabine touchée, mini-carte seulement une fois zoomé | Demande de l'équipe (10/12/2026) : étapes séparées (cabine → récapitulatif → confirmation), conseiller à portée à tout moment (bouton rond), esthétique propre au site. **Seulement en page autonome** (`data-embedded='false'`) : intégré dans le moteur de réservation, le module garde son écran unique (plan et conseiller côte à côte) et les valeurs mesurées ci-dessus. Mouvements (fondus, photo qui avance, vagues, colonne du conseiller qui se replie en douceur, coche dessinée) coupés par `prefers-reduced-motion`. Photo d'en-tête : *Mv Mega Express Bastia* par Lundeux, CC BY-SA 2.5, Wikimedia Commons (`src/assets/photos/bastia-mega-express.jpg`), présentée comme photo d'illustration d'un autre navire de la compagnie et créditée sous la photo |

## Contrastes (WCAG 2.2 AA, calculés avec la formule de luminance relative WCAG)

| Texte / fond | Ratio |
|---|---|
| `#252b6a` sur blanc | 12,87:1 |
| `#252b6a` sur `#ffed00` | 10,64:1 |
| `#252b6a` sur `#f1f3f8` | 11,59:1 |
| blanc sur `#2e7d32` | 5,13:1 |
| blanc sur `#1f5fbf` | 6,09:1 |
| `#4a4f7a` sur blanc | 7,80:1 |
| `#4a4f7a` sur `#d9dbe3` (numéro d'une cabine non proposée) | 5,65:1 |
| `#4a4f7a` sur `#e6e9f2` (cabine neutre, exploration) | 6,43:1 |

## Comparaison avec le site (captures du module dans `artifacts/screenshots/`)

| Élément | corsica-ferries.fr / écran GWT | Module | Écart assumé |
|---|---|---|---|
| En-tête | logo image sur bloc jaune, 98 px | logo image sur bloc jaune (98 px accueil, 64 px choix de cabine) + mention « non officiel » | prototype hackathon |
| Boutons | jaune, capitales, 3 px, 44 px | identiques (tokens) | — |
| Plan de cabines | vertical, un tiers de pont | pont entier, horizontal sur grand écran, mini-carte | choix d'ergonomie |
| États | couleur seule | couleur + motif + pictogramme | accessibilité |
| Récapitulatif | colonne droite, bandeau prix bleu marine | colonne droite « Votre sélection », bandeau réservation bleu marine | pas de prix (hors périmètre) |
| Mobile | en-tête 60 px | en-tête 60 px, navigation en icônes avec libellés accessibles | — |

## Pour Melissa (design)

- Modifier une couleur, une taille ou un rayon : `src/styles/tokens.css` uniquement.
- Modifier l'allure de la page autonome (le site du prototype : barre du haut, en-têtes d'étape, panneau d'aide, récapitulatif) sans toucher au mode intégré : `src/styles/parcours.css`.
- Modifier un composant : `src/styles/module.css` (sections commentées : base, titres, boutons, champs, panneaux, en-tête, accueil, réservation, visualiseur, liste des cabines, mobile, exploration, navigation, responsive).
- Les composants visuels réutilisables sont dans `src/components/` ; la logique est ailleurs.
- Après modification : `npm run screenshots` régénère les captures aux 5 tailles de référence.
