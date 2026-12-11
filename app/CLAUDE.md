# CLAUDE.md : comment on travaille sur ce dépôt

Projet du hackathon de l'Université de Corse, défi Corsica Ferries : *faciliter la réservation de cabines et leur localisation à bord*. Deux jours, quatre personnes, deux agents de code.

**Avant toute tâche, lis [SPEC.md](SPEC.md).** C'est la seule source de vérité sur le produit : persona, problème, fonctionnalités, scénario de démo, hors périmètre. Si une demande sort de SPEC.md, signale-le avant de coder au lieu d'inventer.

## L'équipe

| Qui | Rôle | Dossier |
|---|---|---|
| Mehdi | Capitaine, mobile, modèle 3D, navires et atelier, intégration, pitch | `mobile/` (app native), `navires/`, `atelier/`, `data/`, `design/modele-3d/`, intégration sur `main` |
| Mélissa, Momo | Web app d'enregistrement (choix de cabine), design | `front/` |
| L3 (AngelFireLA) | Back-end et données | `back/` |
| M1 | Idéation, recherche, parcours utilisateur, préparation du jury | `design/`, `docs/` |
| M2 | Idéation, UX/UI, maquettes, direction visuelle | `design/` |

## Le dépôt

```
navires/  LES navires de la flotte au format cf-navire/1 (profil IMDF) : modèle, catalogue, versions publiées, sources
atelier/  L'outil de gestion de la flotte (back-office) : éditer, contrôler, publier, fermer un ascenseur
back/     API FastAPI : /flotte (navires publiés, plans, itinéraires, paquet hors ligne), /atelier, /reservation
front/    LA web app : enregistrement en ligne, choix de cabine (mail → réservation → plan 2D/3D + conseiller → validation)
mobile/   L'app : Corsica Ferries native (Expo), carte d'embarquement, À bord, explorer en 3D, guidage, AR
data/     Relevé et modèle 3D de la fac, modèle 3D allégé du navire, outils de conversion
design/   Modèle Blender, plan vectoriel, maquettes, tableau blanc
docs/     Défi, contrats, recherches, bilan
```

Un seul front, un seul mobile. Les anciennes versions (`front-3d/`, `vitrine-3d/`, prototype historique du front) sont retirées : elles restent dans l'historique git.

## Règles pour les agents

1. **Reste dans ton dossier.** Chaque agent touche le dossier de sa personne (tableau ci-dessus). Personne ne modifie le dossier de l'autre. Les fichiers partagés (`SPEC.md`, `docs/contrat-api.md`) se changent seulement après accord des deux.
2. **Le contrat d'API d'abord.** Le front et le back communiquent uniquement par ce qui est écrit dans [docs/contrat-api.md](docs/contrat-api.md). On l'écrit ensemble avant de coder. Tant que le back n'est pas prêt, le front lit des données factices au même format.
3. **Tranche verticale avant tout.** Un parcours complet qui marche, même moche, avant d'embellir quoi que ce soit.
4. **Fonctionne hors-ligne.** On ne compte pas sur le réseau à bord : les données du navire et de l'itinéraire sont téléchargées avant l'embarquement.
5. **Pas de faux.** Ce qui est simulé dans la démo est marqué comme tel dans le code et dans `SPEC.md`. Aucun chiffre inventé dans l'interface ni dans les textes.
6. **Charte graphique Corsica Ferries.** Couleurs, polices et ton : voir [docs/recherche/entreprise-et-charte.md](docs/recherche/entreprise-et-charte.md). L'app mobile s'appelle « Corsica Ferries » et porte le logo officiel (`mobile/assets/marque/`), comme l'app que la compagnie intégrerait. On n'écrit plus « prototype » dans l'interface (décision du capitaine, 10/12/2026). Elle n'est publiée sur aucun store.
7. **Petits commits, souvent** (au moins un par heure), message en français qui dit ce qui change.
8. **Aucun secret dans le dépôt** (clés, mots de passe, `.env`).

## Git

- `main` : ce qui marche. Seul Mehdi y intègre.
- Une branche par sujet (`front-…`, `back-…`, `mobile-…`), fusionnée dans `main` puis supprimée.
- Avant d'intégrer : le parcours de démo complet est testé à la main.

## Langue et style

- Interface, documentation et messages de commit en français, avec les accents.
- Textes de l'interface courts, clairs, sans jargon technique, vouvoiement (comme Corsica Ferries).

## Stack

- **back** : Python 3, FastAPI, SQLite, uv.
- **front** : React 19, TypeScript strict, Vite, Three.js, Zustand, Tailwind (préfixé), Vitest, Playwright.
- **mobile** : Expo SDK 58 (React Native 0.88), Expo Router, expo-sqlite, Three.js (WebGPU), module natif Swift (ARKit, CoreMotion, Vision).

## Ressources

- Produit : [SPEC.md](SPEC.md)
- Lancer et héberger : [../README.md](../README.md)
- Bilan de fin de journée (fait, à faire) : [docs/bilan-10-decembre.md](docs/bilan-10-decembre.md)
- Repérage AR et test à la fac : [docs/reperage-ar.md](docs/reperage-ar.md)
- Format des QR codes et des messages capteurs : [docs/contrat-pont-natif.md](docs/contrat-pont-natif.md)
- Les navires (format, workflow) : [navires/README.md](navires/README.md) et [docs/architecture-flotte.md](docs/architecture-flotte.md)
- Recherches : [docs/recherche/](docs/recherche/)
- Guide de l'équipe (méthode, pitch, jury) : [docs/guide-hackathon.md](docs/guide-hackathon.md)
- Plans de ponts, photos, modèles 3D : `../references/README.md`
