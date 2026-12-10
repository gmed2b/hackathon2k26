# Hackathon 2026 · Défi Corsica Ferries : Corsica Ferries

Projet de l'équipe pour le hackathon de l'Université de Corse : **choisir sa cabine en connaissance de cause à l'enregistrement, puis se repérer à bord** du Mega Serena. Projet étudiant, pas une application officielle de Corsica Ferries.

Deux produits, deux moments, un seul back :

| | Quand | Quoi | Dossier |
|---|---|---|---|
| **Web app d'enregistrement** | Avant le départ (J-7), depuis le mail | Le mail → la réservation déjà chargée → plan 2D / maquette 3D + conseiller → validation du choix de cabine | [`app/front/`](app/front/README.md) |
| **App mobile Corsica Ferries** | Au port, au garage, à bord | Carte d'embarquement hors ligne, mémo parking, explorer le navire en 3D, guidage pas à pas, réalité augmentée, scan des QR de bord | [`app/mobile/`](app/mobile/README.md) |
| **API** | Toujours | Contrat du choix de cabine, paquet hors ligne du passager, itinéraires calculés d'avance | [`app/back/`](app/back/README.md) |

Bilan complet de la journée (fait, à faire, risques) : **[app/docs/bilan-10-decembre.md](app/docs/bilan-10-decembre.md)**.

## Le dépôt

```
app/
  SPEC.md      le produit (source de vérité)       CLAUDE.md   les règles de l'équipe et des agents
  back/        FastAPI + SQLite (uv)
  front/       React + Vite + Three.js : la web app d'enregistrement
  mobile/      Expo (React Native) + module natif Swift : l'app
  data/        plans de la fac (le « navire » de la démo), GLB allégé du navire, outils de conversion
  design/      modèle Blender du Mega Serena, plan vectoriel, maquettes, tableau blanc
  docs/        défi, contrats, recherches, bilan
references/    plans, photos et modèles 3D publics de la flotte (sources)
sources/       vidéo du check-in actuel et transcriptions
```

## Lancer en local (Mac)

Prérequis : Node 22+, [uv](https://docs.astral.sh/uv/), Xcode pour l'app iOS.

```sh
# 1. Le back (http://127.0.0.1:8000, documentation sur /docs)
cd app/back && uv sync && uv run python -m app.importation && uv run fastapi dev app/main.py

# 2. La web app (http://localhost:5173 → choix de cabine)
cd app/front && npm install && npm run dev
#    ouvrir http://localhost:5173/module/booking?reservationId=FAMILLE-001
#    sans back : http://localhost:5173/module/booking?mock

# 3. Le mail d'enregistrement (point d'entrée de la démo)
cd app/front && npm run email -- FAMILLE-001 --site http://localhost:5173
#    ouvrir app/front/artifacts/emails/enregistrement-FAMILLE-001.eml dans Mail

# 4. L'app mobile
cd app/mobile && npm install && npx expo run:ios
```

> **Après chaque `git pull` qui touche `app/back/`** : relancer `uv run python -m app.importation`. La base `navire.db` n'est pas versionnée ; si elle date d'avant un changement de schéma, l'API répond 500 (`no such column`).

Réservations de démo : `FAMILLE-001`, `CHIEN-001`, `PMR-001` (back), `DEMO-PLAN-001`, `EXEMPLE-001` (API simulée du front).

## Test en réel dans le bâtiment de la fac

L'app mobile **n'a besoin d'aucun réseau** : le paquet de la réservation `FAMILLE-001` est embarqué, et le plan de la fac aussi. C'est le plus sûr pour la simulation.

1. **Installer l'app en version Release sur l'iPhone** (aucun Mac ni réseau ensuite) : `cd app/mobile && EQUIPE_APPLE=XXXXXXXXXX outils/installer-iphone.sh`.
2. **Imprimer les affiches QR** : `app/data/fac/qr-codes-a-imprimer.pdf` (A4, une par repère ; à régénérer avec `data/outils/qr_fac.py` si le plan change, il faut Pillow et qrcode), les coller aux paliers.
3. **Suivre le protocole** de [app/docs/reperage-ar.md](app/docs/reperage-ar.md#ce-qui-reste-à-faire-à-la-fac) : orientation des affiches, marches enregistrées, mesures.

Pour montrer aussi la web app et la synchro du mobile **depuis le Mac, sur le même Wi-Fi** (attention : les Wi-Fi d'université isolent souvent les appareils entre eux ; le partage de connexion de l'iPhone ou d'un autre téléphone évite le problème) :

```sh
IP=$(ipconfig getifaddr en0)
# back ouvert au réseau local, origines du réseau local autorisées
cd app/back && ORIGINES_AUTORISEES="http://(localhost|127\.0\.0\.1|$IP)(:\d+)?" uv run fastapi run app/main.py --host 0.0.0.0 --port 8000
# web app construite pour ce back, servie au réseau local
cd app/front && VITE_API_URL=http://$IP:8000 npm run build && npm run preview     # http://$IP:4173
# mail dont le bouton ouvre la web app du Mac
cd app/front && npm run email -- FAMILLE-001 --site http://$IP:4173 --api http://$IP:8000
# mobile en développement, synchronisé avec le back du Mac
cd app/mobile && EXPO_PUBLIC_API_URL=http://$IP:8000 npx expo start --dev-client
```

## Héberger (si on veut une adresse publique)

- **Web app** : fichiers statiques (`app/front/dist/` après `VITE_API_URL=https://<back> npm run build`), sur n'importe quel hébergeur statique (Cloudflare Pages, Netlify, GitHub Pages…).
- **Back** : un conteneur Python avec un disque (SQLite) : Fly.io, Render, Railway… Commande : `uv run python -m app.importation && uv run fastapi run app/main.py --host 0.0.0.0 --port $PORT`, avec `ORIGINES_AUTORISEES` réglée sur l'adresse de la web app.
- **Mobile** : pas d'hébergement, l'app est installée sur l'iPhone ; `EXPO_PUBLIC_API_URL` pointe vers le back public si on veut la synchro.

Rien n'est hébergé pour l'instant.
