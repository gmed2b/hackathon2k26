# SPEC.md : le produit

> Source de vérité du projet. À remplir après le reveal des consignes, puis à tenir à jour. Les agents de code le lisent avant chaque tâche.
> État : **défi reçu le 10/12/2026**, le reste est à figer. Ce qui est marqué *(à confirmer)* peut changer.

## 1. Le défi

> **Le navire interactif, aider les passagers à choisir leur cabine et à se repérer à bord**
>
> Concevoir et développer une application web qui permet au passager de :
> - visualiser le navire pour choisir sa cabine lors de la réservation ;
> - se repérer et se déplacer facilement à bord.
>
> Les plans du navire vous seront donnés. L'application web devra pouvoir s'intégrer aux outils existants de l'entreprise.
> Le choix de la représentation vous appartient (plan 2D interactif ou modèle 3D).

Ce que ça impose :
- **Une application web**, pas une app native. Elle doit pouvoir s'intégrer à leur site de réservation et à leur app mobile (affichage dans une vue web), donc un module autonome qu'on peut brancher sur leurs données.
- **Deux volets notés** : le choix de la cabine pendant la réservation, et l'orientation à bord.
- **Les plans sont fournis** : on part de ces plans, pas des photos trouvées en ligne. À savoir au plus vite : quel navire, quel format (image, PDF, DWG).
- **2D ou 3D au choix** : c'est à nous de justifier ce choix (lisibilité, performance sur téléphone, coût pour toute la flotte).

Infos reçues le 10/12/2026 :
- **Règlement** : aucune contrainte (IA et code préparé à l'avance autorisés).
- **Jury** : pas encore connu.
- **Le mentor fournit les plans du navire et la stack technique.** On attend ces deux éléments avant de choisir la stack et d'écrire le contrat d'API.

## 2. Le problème

Le passager arrive dans le garage, voit « Poisson 4 » sans savoir ce que ça veut dire, monte à l'information, se retrouve devant le plan de tous les ponts et ne sait ni où aller ni ce qu'il y a à bord. Le lendemain, il doit retrouver sa voiture.

Preuves et chiffres : voir `docs/recherche/`.

## 3. Le persona principal

*(à confirmer)* Une famille en voiture, traversée de nuit Toulon → Ajaccio : deux adultes, deux enfants, embarquement tardif, sacs à la main.

## 4. L'existant

L'app officielle (onglet « À bord ») montre déjà le plan du pont en scannant un QR code à bord, ouvre la cabine avec le téléphone, et permet de choisir sa cabine 7 jours avant le départ, sans plan visuel. Sur le Mega Victoria, un « Parking Memo » (QR codes au garage) aide à retrouver sa voiture. Détail : [docs/recherche/app-corsica-ferries.md](docs/recherche/app-corsica-ferries.md).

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
