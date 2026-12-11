# SPEC.md : le produit

> Source de vérité du projet. À remplir après le reveal des consignes, puis à tenir à jour. Les agents de code le lisent avant chaque tâche.
> État : **défi reçu le 10/12/2026**, le reste est à figer. Ce qui est marqué *(à confirmer)* peut changer.

## 1. Le défi

Texte officiel complet : [docs/defi.md](docs/defi.md). L'essentiel :

- **Mission** : une application web pour (1) visualiser le navire et choisir sa cabine au check-in en connaissance de cause, (2) se repérer et se déplacer à bord. Fullstack : des plans CSV à une base de données, une API REST, puis le front.
- **Fourni** : les plans de chaque pont en CSV, une vidéo du choix de cabine actuel au check-in, des coaches (informatique et exploitation des navires).
- **Contraintes** :
  - le moteur de réservation est en **GWT** (Java compilé en JavaScript, serveur Java), le reste du site en HTML généré côté serveur : on s'y intègre **sans reconstruire le moteur** ;
  - disponibilités et réservations restent dans leurs systèmes : on fait une **API mock** qui donne les cabines disponibles et le nombre de cabines à choisir, et qui reçoit les numéros choisis ;
  - à bord, l'app s'affiche dans l'**application mobile existante via une webview**.
- **Représentation 2D ou 3D** au choix, à justifier. **Le rendu graphique du navire n'est pas évalué en soi.**
- **Livrables** : synthèse de la réflexion, prototype fullstack (même partiel), démo du parcours du choix de cabine à l'orientation à bord, présentation de l'architecture et de l'intégration.
- **Barème, par ordre d'importance** : 1 réflexion et scénarios d'usage, 2 expérience utilisateur, 3 intégration dans l'écosystème (avec descriptif détaillé), 4 structuration et clarté du code, 5 nouvelles fonctionnalités, 6 avancement du prototype, 7 mobilité (responsive, hors connexion), 8 sécurité, 9 open data, 10 réponse complète au cahier des charges.
- **Règlement** : IA autorisée, mais chaque choix doit pouvoir être expliqué et défendu à l'oral. Jury pas encore connu. Le mentor fournit les plans.

## 2. Le problème

Le passager arrive dans le garage, voit « Poisson 4 » sans savoir ce que ça veut dire, monte à l'information, se retrouve devant le plan de tous les ponts et ne sait ni où aller ni ce qu'il y a à bord. Le lendemain, il doit retrouver sa voiture.

Preuves et chiffres : voir `docs/recherche/`.

## 3. Le persona principal

*(à confirmer)* Une famille en voiture, traversée de nuit Toulon → Ajaccio : deux adultes, deux enfants, embarquement tardif, sacs à la main.

## 4. L'existant

Confirmé par les coaches (10/12/2026) :
- le choix de cabine se fait au check-in dans **l'application web**, sur des **plans SVG 2D** pont par pont. Exemples fournis : `docs/fournis/MSE-DECK-*.svg` (Mega Serena), où chaque cabine est un groupe `<g data-name="1151">` cliquable ;
- à bord, un **QR code** figure sur le plan affiché à chaque pont, en général près des escaliers (« SCAN & GO »), et ouvre l'application mobile ;
- l'application mobile est en **React Native**.

Format de l'API mock : `docs/fournis/exemple-api-cabines.json` (`GET` puis `POST /reservation/{id}/cabines`). Les fichiers de `docs/fournis/` sont versionnés (dépôt privé depuis le 11/12/2026 : versionnés avec l'accord du mentor, à retirer avant toute publication).

L'app officielle (onglet « À bord ») montre aussi le plan du pont après le scan d'un QR code, ouvre la cabine avec le téléphone, et permet de choisir sa cabine 7 jours avant le départ. Sur le Mega Victoria, un « Parking Memo » (QR codes au garage) aide à retrouver sa voiture. Détail : [docs/recherche/app-corsica-ferries.md](docs/recherche/app-corsica-ferries.md).

**On ne refait pas ça.** On réutilise leurs briques (QR codes à bord, Parking Memo, plans par navire) et on les relie en un seul parcours calculé pour chaque passager : voiture → cabine → voiture, plus le choix visuel de la cabine.

## 5. Les 3 fonctionnalités

*(à confirmer après le reveal)*

1. **Le chemin de la voiture à la cabine, et retour.** Entrées : navire et cabine (réservation), zone de garage (scan du panneau ou choix). Sortie : itinéraire pas à pas, recalage par les QR codes de bord, mode PMR. Le matin, retour à la voiture proposé automatiquement. Fonctionnalité principale.
2. **Le navire en vue isométrique, pont par pont**, avec tous les lieux à bord (restaurants, bar, boutique, pont extérieur, espace enfants, chenil, information) et le chemin depuis sa cabine.
3. **Choisir sa cabine sur le plan** à l'enregistrement (J-7) : emplacement, proximité de l'escalier de son garage, calme, cabines PMR et pour chien.

**Principes** : tout est calculé à partir des données du passager (aucune saisie inutile) ; un navire = un fichier de données au même format pour toute la flotte ; hors ligne d'abord ; isométrie 2D/3D minimaliste, fonctionnelle avant d'être spectaculaire.

## 6. Scénario de démo (2 minutes)

*(à écrire minute par minute)*

## 7. Hors périmètre

- Paiement et réservation réels.
- Positionnement par balises.
- *(à compléter)*

## 8. Ce qui est simulé dans la démo

*(à tenir à jour : tout ce qui est factice doit être listé ici et dit au jury)*

- **Le navire est joué par le bâtiment de la fac.** Plan relevé sur les plans d'évacuation (RDC, R+1, R+2), à l'échelle approximative ; les salles jouent les lieux du navire (l'entrée = « Garage 3A », la salle de cours du R+1, au nord-ouest = « Cabine 7213 », celle du R+2 = « Cabine 8014 » (choix du relevé CAO du 10/12), l'amphithéâtre = « Restaurant »). Voir `navires/FAC/` (modèle cf-navire/1, relevé CAO dans `navires/FAC/sources/`).
- **L'app mobile hôte** (`mobile/`) remplace l'app de la compagnie : même architecture (React Native, WebView), mais ce n'est pas leur app.
- **Le bouton « Simuler le parcours »** rejoue des capteurs simulés le long de l'itinéraire. Un bandeau « SIMULATION » l'indique à l'écran. Le vrai repérage ne s'en sert pas.
- **L'affluence** ne compte que les téléphones où le module est ouvert (ceux de l'équipe pendant la démo).
- **Les QR codes** sont imprimés et collés par l'équipe aux paliers de la fac.
