# CLAUDE.md : comment on travaille sur ce dépôt

Projet du hackathon de l'Université de Corse (10 et 11/12/2026), défi Corsica Ferries : aider les passagers à choisir leur cabine et à se repérer à bord. Le hackathon est terminé : le dépôt garde le prototype rendu.

**Avant toute tâche, lis le [README racine](../README.md)** : le défi, ce qu'on a produit, l'architecture, le format des navires et les limites. Le texte officiel du défi est dans [docs/defi.md](docs/defi.md).

## L'équipe

| Qui | Rôle | Dossier |
|---|---|---|
| Mehdi | Capitaine : mobile, modèle 3D, navires et atelier, intégration, pitch | `mobile/`, `navires/`, `atelier/`, `data/`, `design/`, intégration sur `main` |
| Mélissa, Momo | Web app de choix de cabine, design | `front/` |
| L3 (AngelFireLA) | Back-end et données | `back/` |
| M1 | Idéation, recherche, parcours utilisateur, préparation du jury | `docs/` |
| M2 | Idéation, UX/UI, maquettes, direction visuelle | `design/` |

## Le dépôt

```
navires/  Les navires au format cf-navire/1 (profil IMDF) : modèle, catalogue, versions publiées, sources
atelier/  Le back-office de la flotte : éditer, contrôler, publier, fermer un ascenseur
back/     L'API FastAPI : /flotte (navires publiés, plans, itinéraires, paquets hors ligne), /atelier, /reservation
front/    La web app de choix de cabine (mail → réservation → plan 2D/3D et conseiller → validation)
mobile/   L'app native Corsica Ferries (Expo) : carte d'embarquement, À bord, explorer en 3D, guidage, AR
data/     Le relevé et le modèle 3D de la fac, le modèle 3D allégé du navire, les outils de conversion
design/   Le modèle Blender, le plan vectoriel, les maquettes, le pitch
docs/     Le défi, le briefing du mentor, les contrats, les études et les veilles
```

Chaque appli a son README. Il dit comment la lancer, comment elle marche et ce qu'elle ne fait pas.

## Règles

1. **Pas de faux.** Ce qui est simulé est marqué comme tel dans le code, dans l'interface et dans les README. Aucun chiffre inventé. Une limite connue s'écrit dans la section « Limites » du README concerné.
2. **Une information, un seul endroit.** Le README racine donne la vue d'ensemble, le README d'une appli donne son détail. On ne recopie pas un document dans un autre, on renvoie vers lui.
3. **Le contrat d'API d'abord.** Le front et le back ne communiquent que par [docs/contrat-api.md](docs/contrat-api.md). Si on change une route, on change le contrat.
4. **Hors ligne.** On ne compte pas sur le réseau à bord : les données du navire et les itinéraires sont téléchargés avant l'embarquement.
5. **Charte Corsica Ferries.** Couleurs, polices et ton : [docs/recherche/entreprise-et-charte.md](docs/recherche/entreprise-et-charte.md). L'app mobile s'appelle « Corsica Ferries » et porte le logo officiel. Elle n'est publiée sur aucun store.
6. **Aucun secret dans le dépôt** (clés, mots de passe, `.env`).
7. **Fichiers de Corsica Ferries.** `docs/fournis/`, les plans du Mega Serena et leurs dérivés sont versionnés avec l'accord du mentor parce que le dépôt est privé. Il faut les retirer avant toute publication.

## Git

- `main` : ce qui marche. Seul Mehdi y intègre.
- Une branche par sujet (`front-…`, `back-…`, `mobile-…`), fusionnée dans `main` puis supprimée.
- Petits commits, message en français qui dit ce qui change.

## Langue et style

- Interface, documentation et messages de commit en français, avec les accents.
- Textes de l'interface courts et clairs, sans jargon, au vouvoiement (comme Corsica Ferries).

## Stack

- **back** : Python 3, FastAPI, SQLModel/SQLite, networkx, shapely, uv.
- **front** : React 19, TypeScript strict, Vite, Three.js, Zustand, Tailwind (préfixé), Vitest, Playwright.
- **atelier** : React, TypeScript, Vite, Vitest.
- **mobile** : Expo SDK 58 (React Native 0.88), Expo Router, expo-sqlite, Three.js (WebGPU), module natif Swift `capteurs-bord` (ARKit, RealityKit, Vision, CoreMotion).

## Ressources

- Vue d'ensemble, architecture, limites : [../README.md](../README.md)
- Les navires (format, workflow) : [navires/README.md](navires/README.md)
- L'API : [back/README.md](back/README.md) et [docs/contrat-api.md](docs/contrat-api.md)
- L'intégration GWT et WebView : [docs/integration.md](docs/integration.md)
- Le repérage AR et le format des QR codes : [docs/reperage-ar.md](docs/reperage-ar.md)
- Les veilles : [docs/recherche/](docs/recherche/)
