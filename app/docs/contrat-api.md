# Contrat d'API front ↔ back

> À écrire ensemble (Mehdi et L3) avant de coder. Toute modification se fait d'un commun accord.

Pour chaque route : méthode, chemin, paramètres, exemple de réponse JSON.

## Base fournie (exemple API simulée de choix de cabine)

Source complète : [exemple-api-cabines.json](exemple-api-cabines.json) *(données fictives illustrant le format attendu — à valider et compléter ensemble pour le repérage à bord)*.

### 1. Consulter les cabines d'une réservation

- **Requête :** `GET /reservation/{reservationId}/cabines`
- **Réponse `200 OK` :**
  - `reservationId` (`string`)
  - `navire` (`string`)
  - `passagers` (`{ adultes, enfants, animaux, mobiliteReduite }`)
  - `nbCabinesAChoisir` (`number`)
  - `cabinesDisponibles` (`Array<Cabine>`) avec pour chaque cabine :
    - `numero` (`string`, ex. `"7012"`)
    - `pont` (`number` : `7 | 8 | 9`)
    - `type` (`"interieure" | "exterieure" | "suite"`)
    - `capacite` (`number`)
    - `accessiblePMR` (`boolean`)
    - `animauxAcceptes` (`boolean`)
    - `serrureConnectee` (`boolean`)
  - `cabinesChoisies` (`Array<Cabine>`)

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

### 3. Erreurs normalisées

Format : `{ "erreur": { "code": "...", "message": "...", "details": { ... } } }`

| Code HTTP | Code erreur | Signification |
|---|---|---|
| `400` | `NOMBRE_CABINES_INCORRECT` | Le nombre de cabines envoyées ne correspond pas à `nbCabinesAChoisir` |
| `400` | `CABINE_EN_DOUBLE` | Une même cabine est sélectionnée plusieurs fois |
| `404` | `RESERVATION_INCONNUE` | Identifiant de réservation introuvable |
| `409` | `CABINE_INDISPONIBLE` | Au moins une cabine demandée n'est plus disponible (ex. `details.cabines: ["7015"]`) |

