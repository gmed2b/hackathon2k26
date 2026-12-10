# Le défi : texte officiel

> Transcription à l'identique du dossier remis le 10/12/2026 (5 pages, OCR Apple Vision relu à la main).

---

## LE NAVIRE INTERACTIF
### Aider les passagers à choisir leur cabine et à se repérer à bord

## PROBLÉMATIQUE – DÉFI

### Le problème

Aujourd'hui, deux difficultés se posent aux passagers :

1. **Au moment du check-in**, ils choisissent leur cabine sur un plan du navire en 2D, pont par pont, sans vraiment se représenter où elle se situe dans le navire (près des escaliers ? loin du bruit ? proche du restaurant ?).
2. **Une fois à bord**, ils ont du mal à s'orienter pour trouver leur cabine, les boutiques et restaurants, la zone réservée aux chiens ou les différents services.

### Votre mission

Concevoir et développer une **application web** qui permet au passager :

- de **visualiser le navire** pour choisir sa cabine en connaissance de cause ;
- de **se repérer et se déplacer** facilement à bord.

Vous partirez des plans du navire pour construire une base de données exploitable, puis vous développerez l'application complète : de l'API (le « back ») jusqu'à l'interface utilisateur (le « front »). L'application devra pouvoir s'intégrer aux outils existants de l'entreprise.

Le choix de la représentation vous appartient (plan 2D interactif ou modèle 3D) : retenez celle qui sera la plus utile au passager, et sachez la justifier.

### Ce qui vous est fourni

- Les **plans de chaque pont** du navire, au format CSV.
- Une **vidéo** montrant comment se déroule aujourd'hui le choix de cabine au check-in.
- Des **coaches** disponibles pendant les deux jours, en informatique et en exploitation des navires, pour répondre à vos questions sur le métier.

### La démarche attendue

1. **Comprendre** : analysez le parcours actuel du passager. Qui sont les différents types de passagers (familles, personnes avec un chien, personnes à mobilité réduite…) ? Où se situent leurs difficultés ?
2. **Imaginer** : proposez plusieurs solutions possibles, puis choisissez-en une et expliquez pourquoi.
3. **Prototyper** : développez la partie essentielle de cette solution. Inutile de tout faire, concentrez-vous sur ce qui apporte le plus de valeur.

L'utilisation de l'IA est autorisée, mais vous devrez être capables d'expliquer et de défendre chacun de vos choix lors de la présentation orale.

### Idées de fonctionnalités

Ces pistes ne sont pas obligatoires et la liste n'est pas exhaustive. C'est à votre équipe de décider des priorités.

- **Structurer les données** : transformer les plans CSV en données claires (cabines, ponts, points d'intérêt, accès) mises à disposition par une API.
- **Visualiser le navire** de façon interactive, avec des filtres (par pont, boutiques, zone chien, etc.).
- **Choisir sa cabine** librement ou avec une aide, dans la limite du nombre de cabines réservées, puis renvoyer les numéros choisis au système de réservation.
- **Se localiser à bord** (par exemple en scannant des QR codes affichés dans le navire) et obtenir un itinéraire vers un service.
- **Pour aller plus loin** : indiquer si la cabine peut s'ouvrir avec le téléphone (système de serrure connectée Salto).

### Les contraintes techniques à respecter

**Le site de réservation existant**
Le moteur de réservation est développé en GWT (du Java transformé en JavaScript, avec un serveur en Java). Le reste du site est en HTML généré côté serveur. Votre solution doit pouvoir s'y intégrer **sans obliger à reconstruire ce moteur.**

**Les données**
Les disponibilités et les réservations restent gérées par les systèmes actuels : votre application les utilise, elle ne les remplace pas. Pour le hackathon, vous créerez une **API simulée (« mock »)** qui :

- fournit la liste des cabines disponibles à la sélection ;
- fournit le nombre de cabines que le passager doit choisir ;
- reçoit en retour les numéros de cabines choisis.

**L'usage à bord**
Le passager doit pouvoir accéder à l'application simplement depuis son téléphone. Elle sera affichée dans l'application mobile existante, via une « webview » (une page web intégrée dans l'application).

---

## MOTS CLÉS

- Développement fullstack (front, API REST, back-end)
- Parcours client & besoins métier
- Visualisation interactive du navire (2D / 3D)
- Intégration (webview, GWT, API REST mock)

## RENDUS ATTENDUS

### Livrables

- Une courte synthèse de la réflexion : besoins identifiés, parcours actuel et points de friction, pistes envisagées et raisons du choix.
- Un prototype fullstack, même partiel, centré sur ce que l'équipe juge prioritaire.
- Une démonstration du parcours client, du choix de cabine à l'orientation à bord.
- Une courte présentation de l'architecture (données, API, front) et de son intégration à l'existant.

### Critères d'évaluation

- Compréhension du besoin et qualité de la démarche (justification des choix).
- Qualité de l'architecture et du code (modèle de données, API, structuration).
- Expérience utilisateur pour le choix de cabine et l'orientation à bord.
- Faisabilité de l'intégration dans l'architecture Corsica Ferries et extension à toute la flotte.
- Qualité de la démonstration. Le rendu graphique du navire n'est pas évalué en soi.

---

## ATTENDUS EN TERMES DE RENDU

| Classement | Points à classer |
|---|---|
| 1 | A. réflexion sur l'application - l'outil, proposition de scénarios d'usage |
| 5 | B. proposition de nouvelles fonctionnalités |
| 2 | C. travail sur l'expérience utilisateur (ergonomie, design, fluidité, originalité, etc.) |
| 4 | D. travail sur la structuration et la clarté du code, par exemple en vue de faciliter sa réutilisation postérieure (utilisation de framework, documentation, commentaire, etc.) |
| 3 | E. travail sur l'intégration dans un écosystème (il faudra dans ce cas fournir un descriptif détaillé de l'écosystème en question) |
| 7 | F. prise en compte de la mobilité (Responsive, disponible hors connexion, etc.) |
| 8 | G. sécurisation de l'application |
| 6 | H. le niveau d'avancement du prototype ou service (démonstration d'un prototype ou service fonctionnel) |
| 9 | I. utilisation et valorisation des données du portail open data corsica et plus généralement de l'open data |
| 10 | J. réponse complète au cahier de charge |

## JURY ET COACHES

| Prénom | Nom | Mail | Téléphone | Coach domaine d'expertise |
|---|---|---|---|---|
| | | | | |
| | | | | |

*(tableau vide sur le document remis)*
