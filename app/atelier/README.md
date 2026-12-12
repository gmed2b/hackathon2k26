# Atelier des plans

L'outil où l'équipe Corsica Ferries tient à jour les navires de la flotte (format `cf-navire/1`, profil IMDF) : corriger le plan d'un pont, lancer les contrôles, tester un itinéraire, publier une version, fermer un ascenseur pour la journée, imprimer les affiches QR. Les passagers (front, mobile) ne voient que la dernière version publiée.

Vite, React 19, TypeScript strict. Le plan est dessiné en SVG à partir du GeoJSON (mètres, proue à droite, bâbord en haut), sans bibliothèque de carte.

## Lancer

Le back doit tourner (`http://127.0.0.1:8000`, configuration « back » de `.claude/launch.json`).

```bash
cd app/atelier
npm install
npm run dev        # http://localhost:5180 (configuration « atelier » de .claude/launch.json)
npm test           # Vitest : géométrie, identifiants, tri des ponts, adresses
npm run build      # tsc strict + vite
```

- Autre adresse d'API : `VITE_API_URL=https://… npm run dev`.
- En haut à droite : « Votre nom » (envoyé en `X-Auteur`, inscrit dans l'historique) et « Jeton » (envoyé en `Authorization: Bearer`, gardé pour la session). Sans `ATELIER_JETON` côté serveur, l'atelier n'accepte que les appels locaux.
- L'adresse garde l'écran ouvert : `#/navires/MSE/plan?pont=MSE:level:pont-7&sel=MSE:unit:cabine-7457`.

## Écrans

| Écran | Ce qu'on y fait |
|---|---|
| Flotte | Une carte par navire : ponts, cabines, espaces, contrôles, dernière version, modifications non publiées, fermetures. « Nouveau navire » (vide ou copie d'un navire jumeau). |
| Plan | Choisir un pont, chercher (cabine, repère, lieu), cliquer un élément pour l'éditer (nom, type, catégorie IMDF, numéro, accessibilité, provenance…), le supprimer. Créer un espace (glisser un rectangle), une porte (deux espaces), un repère QR, un lieu (occupant et ancre), un équipement. Glisser un repère ou un lieu pour le déplacer. Calques : numéros, portes, zones, repères, lieux, plan général en fond, couleurs par provenance. |
| Contrôles | Problèmes du brouillon par gravité puis par règle ; un clic ouvre le pont et sélectionne l'élément. |
| Itinéraire de test | Départ et arrivée tapés (cabine, repère `7A`, nom de lieu) ou cliqués sur le plan ; PMR ; brouillon ou version publiée ; tracé sur chaque pont et consignes ; comparaison avec et sans les fermetures du jour. |
| Exploitation | Fermetures du jour (ascenseur, escalier, porte, espace) avec motif ; les éléments fermés sont hachurés ; rouvrir. |
| Publier | Différences avec la dernière version, note, publication (refusée tant qu'il reste une erreur, la liste s'affiche), historique. |
| Catalogue des cabines | Catégorie, capacité, PMR, animaux, serrure connectée, provenance ; filtre par pont ; cabines absentes du plan ou du catalogue. Les valeurs du Mega Serena sont fictives et le bandeau le dit. |
| Affiches QR | Une affiche par repère (QR, code en gros, pont, lieu), impression A4 deux par page ; export IMDF (zip). |

Pas de faux : tout élément porte sa provenance (`source.methode`, `verifie`) ; un badge discret (« Vérifié », « À vérifier », « Estimé », « Fictif ») l'affiche dans le panneau, et le calque « Colorer par provenance » la montre sur le plan. Ce que l'atelier crée est marqué « saisie, non vérifiée ».

Identifiants des nouveaux éléments : `CODE:type:clé`, clé en minuscules avec tirets (`TST:unit:rdc-salle-de-reunion`) ; un repère garde son code (`MSE:repere:7A`, contenu `cfnav://MSE/repere/7A`).

## API utilisée (`/atelier`, voir `app/back/app/routes/atelier.py`)

`GET|POST /navires`, `GET …/brouillon`, `PUT …/manifest`, `PUT|DELETE …/features/{id}`, `PUT …/catalogue/cabines/{numero}`, `GET …/controles`, `GET …/differences`, `POST …/publier`, `GET …/versions`, `GET …/itineraire`, `GET …/fonds/{pont}` (plan général en fond, `cf.plan_fond`), `GET …/affiches`, `GET …/export/imdf`, `GET|POST|DELETE …/fermetures`.

L'API a aussi `DELETE /atelier/navires/{code}` (seulement pour un navire jamais publié, sinon `409 NAVIRE_PUBLIE`), `GET …/empreinte`, `GET …/plans/{pont}` et `GET …/graphe`. L'atelier ne s'en sert pas.

## Limites connues

- **Pas de bouton pour supprimer un navire.** L'API sait supprimer un navire jamais publié, et `api.ts` a la fonction (`supprimerNavire`), mais aucun écran ne l'appelle. Un navire publié ne se supprime pas.
- **Pas de travail à plusieurs** : si quelqu'un d'autre modifie le même brouillon, rien ne vous prévient et la dernière écriture gagne. Rechargez la page avant de modifier.
- **Pas d'édition de forme libre** (polygones) : un espace se crée en rectangle, puis se corrige en JSON (« Modifier en JSON »). Les ponts desservis par un escalier se changent aussi en JSON.
- **Pas de comptes** : un seul jeton partagé, et « Votre nom » est déclaratif.
- **Plan général en fond** : seulement sur les ponts 7 à 11 du Mega Serena (images de `design/modele-3d/textures/`). Les ponts 3, 5 et 6 et la fac n'en ont pas.

## Organisation du code

```
src/
  api.ts          appels à l'API, jeton, auteur, nouvelles tentatives
  geo.ts          mètres ↔ SVG, cadrage, zoom, portes sur mur commun (testé)
  modele.ts       index du modèle, identifiants, recherche, provenance (testé)
  route.ts        adresse (#/navires/CODE/onglet?pont=&sel=)
  commun.tsx      messages, navigation, chargement
  composants/     Plan (SVG), Proprietes (panneau d'édition), Champs
  ecrans/         Flotte, EspaceNavire et ses onglets
tests/            Vitest
captures/         captures d'écran de vérification
```
