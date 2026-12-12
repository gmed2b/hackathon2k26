# Contrat d'API front ↔ back

Ce que le back sert aujourd'hui au front (web app de choix de cabine) et au mobile. Les sections 1 à 3 reprennent l'exemple d'API simulée du mentor ; ce que le back ajoute est marqué **Ajout**, et tout ajout est facultatif à lire.

La documentation complète, générée par l'API, est sur `/docs` quand le back tourne. Le détail des routes et des données est dans [back/README.md](../back/README.md).

## Base fournie (exemple d'API simulée de choix de cabine)

Source : [fournis/exemple-api-cabines.json](fournis/exemple-api-cabines.json) (données fictives qui illustrent le format). Les cabines de l'exemple (`7023`, `9007`) n'existent pas sur le Mega Serena : le back répond `409 CABINE_INDISPONIBLE` si on les envoie.

### 1. Consulter les cabines d'une réservation

- **Requête :** `GET /reservation/{reservationId}/cabines`
- **Réponse `200 OK` :**
  - `reservationId` (`string`)
  - `navire` (`string`, nom du navire)
  - **Ajout** : `navireCode` (`MSE`, `FAC`) : le front charge le navire de la réservation depuis `GET /flotte/{navireCode}`
  - `passagers` (`{ adultes, enfants, animaux, mobiliteReduite }`)
  - `nbCabinesAChoisir` (`number`)
  - `cabinesDisponibles` (`Array<Cabine>`) avec pour chaque cabine :
    - `numero` (`string`, ex. `"7012"`)
    - `pont` (`number`) : numéro du pont. Sur le Mega Serena, `7 | 8 | 11` (les ponts qui ont des cabines passagers dans le modèle ; l'exemple du mentor disait `7 | 8 | 9`). Sur la fac, `1` (le R+1)
    - `type` (`"interieure" | "exterieure" | "suite"`)
    - `capacite` (`number`)
    - `accessiblePMR` (`boolean`)
    - `animauxAcceptes` (`boolean`)
    - `serrureConnectee` (`boolean`)
    - **Ajout** : `source`, `aVerifier`, `champsFictifs` (d'où vient chaque champ : voir [back/README.md](../back/README.md#doù-viennent-les-données)). Aujourd'hui, `type`, `capacite`, `accessiblePMR`, `animauxAcceptes` et `serrureConnectee` sont **tous fictifs**
    - **Ajout** : la position dans le modèle du navire : `x`, `y` (centre, en mètres, x vers l'avant, y vers bâbord), `largeur`, `hauteur` (emprise en mètres), `forme` (toujours `"polygone"` : la forme exacte est dans `GET /flotte/{code}`), `sectionPlan` (`avant`, `centre`, `arriere` ou `null`)
  - `cabinesChoisies` (`Array<Cabine>`) : les cabines de la réservation. Comme sur le site réel, une cabine est **attribuée par défaut** : elle est là avant tout choix du passager, et elle fait partie des `cabinesDisponibles` de sa réservation (il peut la garder).
  - **Ajouts** :
    - `statut` : `"ATTRIBUEE_PAR_DEFAUT"` (cabine attribuée d'office), `"CONFIRMEE"` (choix validé par le passager) ou `"A_CHOISIR"` (aucune cabine ; aucune réservation de démo n'est dans ce cas) ;
    - `vehicule` (`string | null`) : `"voiture"`, ou `null` sans véhicule ;
    - `categorie` (type de cabine payé), `placesParCabine`, `traversee` (`{ id, navireCode, depart, arrivee, dateDepart, dateArrivee, source, aVerifier, champsFictifs }`), `source` (`"fictif"` : réservation simulée).

### 2. Envoyer le choix de cabines

- **Requête :** `POST /reservation/{reservationId}/cabines`
- **Corps JSON :**
  ```json
  {
    "cabinesChoisies": ["7434", "8423"]
  }
  ```
- **Réponse `200 OK` :**
  - `reservationId` (`string`)
  - `statut` (`"CONFIRMEE"`)
  - `cabinesChoisies` (`Array<Cabine>`)
- Un choix remplace le précédent, y compris la cabine attribuée par défaut. Il est gardé dans la base jusqu'au prochain import.

### 3. Erreurs normalisées

Format : `{ "erreur": { "code": "...", "message": "...", "details": { ... } } }`

| Code HTTP | Code erreur | Signification |
|---|---|---|
| `400` | `NOMBRE_CABINES_INCORRECT` | Le nombre de cabines envoyées ne correspond pas à `nbCabinesAChoisir` |
| `400` | `CABINE_EN_DOUBLE` | Une même cabine est sélectionnée plusieurs fois |
| `404` | `RESERVATION_INCONNUE` | Identifiant de réservation introuvable |
| `409` | `CABINE_INDISPONIBLE` | Au moins une cabine demandée n'est pas proposée à cette réservation : déjà prise, hors de la catégorie payée ou inexistante (ex. `details.cabines: ["7015"]`) |
| `400` | `REQUETE_INVALIDE` | **Ajout** : corps JSON ou paramètres mal formés (`details.problemes`) |
| `409` | `CABINES_NON_CHOISIES` | **Ajout** : paquet hors ligne demandé pour une réservation sans aucune cabine |

Les routes `/flotte` et `/cale` ont leurs propres codes, au même format (`NAVIRE_INCONNU`, `PONT_INCONNU`, `POINT_INCONNU`, `CABINE_INCONNUE`, `REPERE_INCONNU`…) : voir `/docs`.

## Ajouts du back

### 4. Paquets hors ligne

- `GET /reservation/{reservationId}/paquet` (`paquet-passager/2`) : dès qu'une cabine est attribuée. Contient `reservation` (comme la section 1, avec `statut`, `vehicule` et `cabines`, sans aucun nom), `navire` (`code`, `nom`, `version`, `empreinte`, adresse du paquet du navire) et `itineraires` calculés d'avance entre **chaque** zone de garage du navire et chaque cabine, dans les deux sens, avec et sans escalier (même forme que `GET /flotte/{code}/itineraire`). Sans véhicule, la liste est vide.
- `GET /flotte/{code}/paquet` (`paquet-navire/2`) : le modèle publié du navire (`cf-navire/1`), son catalogue, le graphe de navigation (`cf-graphe/1`) et les fermetures en cours. Partagé par tous les passagers.
- Mise à jour : en-tête `ETag` ; le renvoyer dans `If-None-Match` donne `304` si rien n'a changé.

### 5. Les navires (format cf-navire/1)

Format et workflow : [../navires/README.md](../navires/README.md). Les passagers ne voient que la dernière version publiée.

- `GET /flotte` : navires publiés, avec leurs ponts.
- `GET /flotte/{code}` : `{ version, empreinte, modele, catalogue }`, avec `ETag`.
- `GET /flotte/{code}/plans/{pont}` : plan SVG d'un pont, généré depuis le modèle, compatible avec le moteur GWT (`<g data-name="7457">` par cabine). `{pont}` est l'identifiant du pont (`MSE:level:pont-7`) ou sa fin (`pont-7`).
- `GET /flotte/{code}/itineraire?de=…&a=…&pmr=false` : départ et arrivée en identifiant du modèle (`MSE:section:garage-5C-5D`, `MSE:occupant:dolce-vita`), numéro de cabine (`7457`), code ou contenu de QR (`7A`, `cfnav://MSE/repere/7A`) ou position touchée (`pos:<id du pont>:<x>:<y>`). Réponse : `etapes` (départ, marche avec `trace` en mètres et manœuvres, escalier ou ascenseur avec couleur et pictogramme, arrivée), `longueur_m`, `duree_s` (estimée, `duree_estimee: true`).
- `GET /flotte/{code}/cabines/{numero}`, `GET /flotte/{code}/reperes/{cle}`.
- `/cale/...` : l'outil de gestion (brouillon, contrôles, publication, fermetures, export IMDF). Voir `/docs` et [../cale/README.md](../cale/README.md).

### 6. Ce que l'API ne fournit pas

Les prix, le modèle du véhicule et les noms des passagers, que montrent la vidéo d'enregistrement et les maquettes. Dans le vrai système, ils sont dans le moteur de réservation, et la page hôte les affiche déjà. Décision prise : on ne les invente pas. Le front ne les affiche pas.
