# front/ : la web app d'enregistrement (choix de cabine)

Reprise du parcours d'enregistrement en ligne de corsica-ferries.fr, à l'étape où l'on choisit **l'emplacement** de sa cabine, comme on choisit son siège en avion. React 19, TypeScript strict, Vite, Three.js, Zustand. Node 22.16 ou ultérieur.

## Le parcours

1. **Le mail** (`npm run email -- FAMILLE-001`) : « Votre traversée approche · Choisissez votre cabine », récapitulatif tiré du back, bouton **Choisir ma cabine**.
2. **La réservation déjà chargée** (`/module/booking?reservationId=FAMILLE-001`) : bandeau en carte d'embarquement (horaires, ports, passagers, catégorie payée).
3. **Étape 1, Votre cabine** : plan 2D du navire de la réservation, tiré de son modèle (`GET /flotte/{code}`), ou maquette 3D du Mega Serena (livrée réelle) ; la fac de démonstration (`DEMO-FAC-001`) s'affiche en 2D, ouvert sur la cabine attribuée ; le **conseiller** (« Besoin d'aide ? ») pose une question à la fois et fait suivre le plan. Seules les cabines proposées par le back pour cette réservation sont sélectionnables.
4. **Étape 2, Récapitulatif**, puis **étape 3, Confirmation** : `POST /reservation/{id}/cabines`, confirmation affichée comme une simulation.

## Lancer

```bash
npm install
npm run dev            # http://localhost:5173/ → /module/booking ; le back doit tourner sur :8000
```

Sans back : ajouter `?mock` à l'adresse (API simulée, données fictives affichées comme telles). Production : `VITE_API_URL=https://… npm run build`, puis servir `dist/` (fichiers statiques). Voir `.env.example`.

| Page | Adresse |
|---|---|
| Choix de cabine | `/module/booking?reservationId=FAMILLE-001` |
| Accueil des scénarios de démo | `/module/` |
| Explorer le navire, me repérer (web) | `/module/explore`, `/module/navigation` |
| Page hôte GWT simulée (intégration en iframe) | `/module/host-demo.html` |

## Documentation

Tout est dans [docs/](docs/README.md) : architecture, intégration GWT et WebView, audit du design Corsica Ferries, choix techniques, scénario de démo, état des fonctionnalités.
