# Contrat d'API front ↔ back

> À écrire ensemble (Mehdi et L3) avant de coder. Toute modification se fait d'un commun accord.
> Mis à jour le 10/12 après le retour du front sur le branchement : véhicule, cabine attribuée par défaut, ponts réellement servis. Les sections 1 à 3 restent celles de l'exemple du mentor ; ce que le back ajoute est marqué **Ajout**, et tout ajout est facultatif à lire.

Pour chaque route : méthode, chemin, paramètres, exemple de réponse JSON. La documentation complète, générée par l'API, est sur `/docs` quand le back tourne ; le détail est dans [back/README.md](../back/README.md).

## Base fournie (exemple API simulée de choix de cabine)

Source complète : [exemple-api-cabines.json](exemple-api-cabines.json) *(données fictives illustrant le format attendu — à valider et compléter ensemble pour le repérage à bord)*. Les cabines de l'exemple (`7023`, `9007`) n'existent pas sur les plans du Mega Serena.

### 1. Consulter les cabines d'une réservation

- **Requête :** `GET /reservation/{reservationId}/cabines`
- **Réponse `200 OK` :**
  - `reservationId` (`string`)
  - `navire` (`string`)
  - `passagers` (`{ adultes, enfants, animaux, mobiliteReduite }`)
  - **Ajout** : `navireCode` (`MSE`, `FAC`…) : le site charge le navire de la réservation depuis `GET /flotte/{navireCode}`
  - `nbCabinesAChoisir` (`number`)
  - `cabinesDisponibles` (`Array<Cabine>`) avec pour chaque cabine :
    - `numero` (`string`, ex. `"7012"`)
    - `pont` (`number` : `7 | 8 | 11`, les ponts qui ont des cabines sur les plans fournis ; l'exemple du mentor disait `7 | 8 | 9`)
    - `type` (`"interieure" | "exterieure" | "suite"`)
    - `capacite` (`number`)
    - `accessiblePMR` (`boolean`)
    - `animauxAcceptes` (`boolean`)
    - `serrureConnectee` (`boolean`)
    - **Ajout** : `source`, `aVerifier`, `champsFictifs` (d'où vient chaque champ), et la position dans le modèle du navire : `x`, `y` (centre, en mètres, x vers l'avant, y vers bâbord), `largeur`, `hauteur` (emprise en mètres), `forme` (`polygone` : la forme exacte est dans `GET /flotte/{code}`), `sectionPlan`
  - `cabinesChoisies` (`Array<Cabine>`) : les cabines de la réservation. Comme sur le site réel, une cabine est **attribuée par défaut** : elle est là avant tout choix du passager, et elle fait partie des `cabinesDisponibles` de sa réservation (il peut la garder).
  - **Ajouts** :
    - `statut` : `"ATTRIBUEE_PAR_DEFAUT"` (cabine attribuée d'office, à afficher par exemple « 8466 attribuée par défaut » pour FAMILLE-001), `"CONFIRMEE"` (choix validé par le passager) ou `"A_CHOISIR"` (aucune cabine) ;
    - `vehicule` (`string | null`) : `"voiture"`, ou `null` sans véhicule ;
    - `categorie` (type de cabine payé), `placesParCabine`, `traversee` (`{ id, depart, arrivee, dateDepart, dateArrivee }`), `source` (`"fictif"` : réservation simulée).

### 2. Envoyer le choix de cabines

- **Requête :** `POST /reservation/{reservationId}/cabines`
- **Corps JSON :**
  ```json
  {
    "cabinesChoisies": ["7023", "9007"]
  }
  ```
- **Réponse `200 OK` :**
  - `reservationId` (`string`)
  - `statut` (`"CONFIRMEE"`)
  - `cabinesChoisies` (`Array<Cabine>`)
- Un choix remplace le précédent, y compris la cabine attribuée par défaut.

### 3. Erreurs normalisées

Format : `{ "erreur": { "code": "...", "message": "...", "details": { ... } } }`

| Code HTTP | Code erreur | Signification |
|---|---|---|
| `400` | `NOMBRE_CABINES_INCORRECT` | Le nombre de cabines envoyées ne correspond pas à `nbCabinesAChoisir` |
| `400` | `CABINE_EN_DOUBLE` | Une même cabine est sélectionnée plusieurs fois |
| `404` | `RESERVATION_INCONNUE` | Identifiant de réservation introuvable |
| `409` | `CABINE_INDISPONIBLE` | Au moins une cabine demandée n'est plus disponible (ex. `details.cabines: ["7015"]`) |
| `400` | `REQUETE_INVALIDE` | **Ajout** : corps JSON mal formé |
| `409` | `CABINES_NON_CHOISIES` | **Ajout** : paquet hors ligne demandé pour une réservation sans aucune cabine |

## Ajouts du back

### 4. Paquets hors ligne

- `GET /reservation/{reservationId}/paquet` (`paquet-passager/2`) : dès qu'une cabine est attribuée. Contient `reservation` (comme la section 1, avec `statut`, `vehicule` et `cabines`), `navire` (`code`, `version`, `empreinte`, adresse du paquet du navire) et `itineraires` calculés d'avance entre la zone de garage et chaque cabine, dans les deux sens, avec et sans escalier (même forme que `GET /flotte/{code}/itineraire`).
- `GET /flotte/{code}/paquet` (`paquet-navire/2`) : le modèle publié du navire (cf-navire/1), son catalogue, le graphe de navigation calculé (`cf-graphe/1`) et les fermetures du jour. Partagé par tous les passagers.
- Mise à jour : en-tête `ETag` ; le renvoyer dans `If-None-Match` donne `304` si rien n'a changé.

### 5. Les navires (format cf-navire/1)

Format et workflow : [../navires/README.md](../navires/README.md). Les passagers ne voient que la dernière version publiée.

- `GET /flotte` : navires publiés, avec leurs ponts.
- `GET /flotte/{code}` : modèle complet et catalogue des cabines.
- `GET /flotte/{code}/plans/{pont}` : plan SVG d'un pont, généré depuis le modèle, compatible avec le moteur GWT (`<g data-name="7457">` par cabine).
- `GET /flotte/{code}/itineraire?de=…&a=…&pmr=false` : départ et arrivée en identifiant du modèle (`MSE:section:garage-5C-5D`, `MSE:occupant:dolce-vita`), numéro de cabine (`7457`), code ou contenu de QR (`7A`, `cfnav://MSE/repere/7A`) ou position touchée (`pos:<pont>:<x>:<y>`). Réponse : `etapes` (départ, marche avec `trace` en mètres et manœuvres, escalier ou ascenseur avec couleur et pictogramme, arrivée), `longueur_m`, `duree_s` (estimée).
- `GET /flotte/{code}/cabines/{numero}`, `GET /flotte/{code}/reperes/{code}`.
- `/atelier/...` : l'outil de gestion (brouillon, contrôles, publication, fermetures, export IMDF). Voir `/docs`.

### 6. Pas encore fourni

Les prix, le modèle du véhicule et les noms des passagers, que montrent la vidéo d'enregistrement et les maquettes. Dans le vrai système, ils sont dans le moteur de réservation, et la page hôte les affiche déjà. **À décider ensemble** : les inventer pour la démo (étiquetés « Donnée fictive »), ou laisser la page hôte les afficher.
