# CLAUDE.md : comment on travaille sur ce dépôt

Projet du hackathon de l'Université de Corse, défi Corsica Ferries : *faciliter la réservation de cabines et leur localisation à bord*. Deux jours, quatre personnes, deux agents de code.

**Avant toute tâche, lis [SPEC.md](SPEC.md).** C'est la seule source de vérité sur le produit : persona, problème, fonctionnalités, scénario de démo, hors périmètre. Si une demande sort de SPEC.md, signale-le avant de coder au lieu d'inventer.

## L'équipe

| Qui | Rôle | Dossier |
|---|---|---|
| Mehdi | Capitaine, front-end, mobile, intégration, pitch | `front-3d/` (module web three.js ; `front/` = front React de l’équipe), `mobile/` (app hôte iOS), `data/` (plans), intégration sur `main` |
| L3 | Back-end et données | `back/` |
| M1 | Idéation, recherche, parcours utilisateur, préparation du jury | `design/`, `docs/` |
| M2 | Idéation, UX/UI, maquettes, direction visuelle | `design/` |

Seuls Mehdi et le L3 codent, chacun avec son agent Claude. M1 et M2 produisent les idées, les maquettes et les contenus qui alimentent le code et le pitch.

## Règles pour les agents

1. **Reste dans ton dossier.** L'agent de Mehdi touche `front-3d/`, l'agent du L3 touche `back/`. Personne ne modifie le dossier de l'autre. Les fichiers partagés (`SPEC.md`, `docs/contrat-api.md`) se changent seulement après accord des deux.
2. **Le contrat d'API d'abord.** Le front et le back communiquent uniquement par ce qui est écrit dans [docs/contrat-api.md](docs/contrat-api.md). On l'écrit ensemble avant de coder. Tant que le back n'est pas prêt, le front lit des données factices au même format.
3. **Tranche verticale avant tout.** Un parcours complet qui marche, même moche, avant d'embellir quoi que ce soit.
4. **Fonctionne hors-ligne.** On ne compte pas sur le réseau à bord : les données du navire et de l'itinéraire sont téléchargées avant l'embarquement.
5. **Pas de faux.** Ce qui est simulé dans la démo est marqué comme tel dans le code et dans `SPEC.md`. Aucun chiffre inventé dans l'interface ni dans les textes.
6. **Charte graphique Corsica Ferries.** Couleurs, polices et ton : voir [docs/recherche/entreprise-et-charte.md](docs/recherche/entreprise-et-charte.md). L'app mobile s'appelle « Corsica Ferries » et porte le logo officiel (`mobile/assets/marque/`), comme l'app que la compagnie intégrerait. On n'écrit plus « prototype » dans l'interface (décision du capitaine, 10/12/2026). Elle n'est publiée sur aucun store.
7. **Petits commits, souvent** (au moins un par heure), message en français qui dit ce qui change.
8. **Aucun secret dans le dépôt** (clés, mots de passe, `.env`).

## Git

- `main` : ce qui marche. Seul Mehdi y intègre.
- `front` : branche de Mehdi. `back` : branche du L3.
- Avant d'intégrer : le parcours de démo complet est testé à la main.

## Langue et style

- Interface, documentation et messages de commit en français, avec les accents.
- Textes de l'interface courts, clairs, sans jargon technique, vouvoiement (comme Corsica Ferries).

## Stack

**Fournie par le mentor de Corsica Ferries** (en attente) : à noter ici dès réception, elle prime sur la proposition ci-dessous. Proposition de départ : front web installable (PWA), vue isométrique en Three.js ou SVG, back en Python (FastAPI) côté L3. On repart de zéro, sans reprendre d’ancien prototype.

## Ressources

- Produit : [SPEC.md](SPEC.md)
- Prototype de repérage (architecture, lancement, test à la fac) : [docs/prototype-reperage.md](docs/prototype-reperage.md)
- Contrat app mobile ↔ module web : [docs/contrat-pont-natif.md](docs/contrat-pont-natif.md)
- Recherches : [docs/recherche/](docs/recherche/)
- Guide de l'équipe (méthode, pitch, jury) : `../comment-gagner-un-hackathon.md`
- Plans de ponts, photos, modèles 3D : `../references/README.md`
