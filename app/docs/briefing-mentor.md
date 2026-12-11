# Briefing oral du mentor Corsica Ferries (10/12/2026)

> Notes transcrites depuis l'enregistrement audio du briefing d'ouverture sur place.

## 1. Périmètre et objectifs

Le projet porte sur deux volets complémentaires :

### A. Simplification de l'enregistrement et choix de cabine
- Améliorer le parcours d'**enregistrement** (*check-in*) pour permettre au client ayant réservé une cabine de choisir son numéro de cabine.
- **Distinction réservation / enregistrement :**
  - Le projet ne couvre **pas** la phase de réservation : lors de la réservation sur le site, le client choisit et paie uniquement une **catégorie de cabine** (ex. sans hublot, avec hublot, etc.).
  - L'enregistrement a lieu plus tard (en principe **3 jours à 1 semaine avant le départ**).
  - À l'enregistrement, le client ne peut sélectionner une cabine précise **que parmi la catégorie / le type de cabine déjà payé**.
- **Caractéristiques des cabines :**
  - Réparties sur **différents étages (ponts)**.
  - Différents types / attributs possibles :
    - Avec hublot
    - Cabine matrimoniale / double
    - Accès PMR
    - Animaux acceptés
    - Serrure connectée (ouverture via l'application mobile)
- **Disponibilité :** Les cabines déjà réservées ne doivent pas pouvoir être sélectionnées (ne pas les afficher comme disponibles ou les griser).

### B. Repérage à bord
- Actuellement, de petits **QR codes** sont disposés un peu partout à bord pour s'orienter et redirigent vers l'application mobile, qui affiche le même **plan SVG 2D**, peu intuitif pour les passagers.
- Besoins principaux d'orientation cités :
  - Accès aux **garages**
  - Accès aux **différents points de vente**
  - Retrouver sa **cabine**

---

## 2. Navire ciblé et contraintes techniques

- **Navire ciblé :** Les données ne concernent qu'**un seul navire**, le dernier entré en production : le **Mega Serena** (mentionné à l'oral et recoupé avec [references/README.md](../../references/README.md)). La solution n'a pas besoin d'être généralisée à toute la flotte pour ce projet.
- **Application mobile existante :** Développée en **React Native (JavaScript)**.
- **Fonctionnement hors ligne / données locales :**
  - La connexion internet à bord n'est pas garantie (dépend des clients, généralement pas de réseau).
  - L'application repose principalement sur des **données locales**.
  - Le client se connecte **avant l'embarquement**, alors que son billet est déjà émis ; l'application conserve en local :
    - Les informations du voyage
    - Le billet
    - Le numéro de la cabine
  - **Point important :** À bord, sans présentation du numéro de cabine (sur document d'embarquement, application mobile ou Wallet), le personnel ne donne pas accès à la cabine ; si c'est une cabine à serrure connectée, elle s'ouvre via l'application mobile.

---

## 3. Ressources du mentor et fichiers intégrés

1. **Plan SVG du navire** — reçu le 10/12/2026, intégré dans [app/navires/MSE/sources/svg-checkin/](../navires/MSE/sources/svg-checkin/) :
   - **Annoncé à l'oral** : le fond (*background*) représentant le navire, et les différents étages et zones (avant, milieu, proue et poupe) avec tous les **numéros de cabine et leur type**.
   - **Reçu** : 4 fichiers dessinés sous Inkscape, tous marqués `navire="MSE"` (Mega Serena, ce qui confirme le navire ciblé) :
     - `MSE-Background.svg` : la coque, la proue, la poupe et les canots de sauvetage ;
     - `MSE-DECK-7.svg` : 218 cabines, de 7101 à 7466 ;
     - `MSE-DECK-8.svg` : 172 cabines, de 8101 à 8466 ;
     - `MSE-DECK-11.svg` : 42 cabines, de 1151 à 1192 (le pont montré dans la vidéo d'enregistrement).
   - **Écarts avec l'annonce** :
     - **pas de type de cabine** : toutes les cabines ont la même classe `cls-1`. Les cabines le long de la coque ont une encoche sur la paroi extérieure, peut-être un hublot : à confirmer avec le mentor ;
     - **escaliers et ascenseurs en commentaire**, aux mêmes coordonnées sur les trois ponts : positions à vérifier ;
     - **aucun lieu** (restaurants, boutiques, zones pour les chiens, information) ni **garage**. Une partie a été retrouvée depuis sur le panneau de bord du Mega Serena : voir [app/back/data/reel/](../back/data/reel/README.md) ;
     - **seuls les ponts 7, 8 et 11** sont fournis ;
     - une cabine « 6328 » en commentaire, hors du plan, sur le pont 8 : un reste d'un autre fichier.
   - Analyse détaillée : [app/back/CHOIX-TECHNIQUES.md](../back/CHOIX-TECHNIQUES.md), section 4.
   - **À demander au mentor** : le type de chaque cabine, la position réelle des escaliers et ascenseurs, les plans des garages et des ponts publics.
2. **Vidéo d'enregistrement** — intégrée dans [checkin_cabine.mp4](../../sources/checkin-cabine/checkin_cabine.mp4) :
   - Capture web (`Booking Web`, *INSTALLATIONS — Choix cabine en cours de modification*) illustrant le parcours actuel sur **Pont 11** :
     - **Panneau de droite (*Votre réservation*)** : trajet, passagers, véhicule, type d'installation payé (`1 Cabine sans hublot pour 3 passagers`).
     - **Légende (5 états/types)** : *Cabine en cours de sélection* (jaune), *Cabine indisponible ou attribuée* (gris), *Cabine standard (sans hublot)* (beige), *Cabine avec hublot* (vert), *Cabine avec hublot de luxe* (violet).
     - **Navigation cloisonnée** : mini-plan vertical en bas à gauche découpé en **Avant**, **Centre**, **Arrière** et sélecteur de pont (**Pont 11**), avec flèches `^` / `v` ne montrant qu'une portion étroite du pont à la fois et de grandes zones vides à l'avant.
     - **Sélection** : une cabine est attribuée par défaut (infobulle *"Cabine actuellement attribuée par défaut selon la visualisation de votre réservation"*). Cliquer une cabine disponible affiche sa photo, son type, son numéro et le bouton **VALIDER VOTRE CABINE** (tout en désactivant *ÉTAPE SUIVANTE* jusqu'à validation).
3. **Exemple JSON de l'API simulée** — intégré dans [exemple-api-cabines.json](exemple-api-cabines.json) et synthétisé dans [contrat-api.md](contrat-api.md) :
   - Définit les routes `GET /reservation/{reservationId}/cabines` et `POST /reservation/{reservationId}/cabines`, les champs de chaque cabine (`numero`, `pont`, `type`, `capacite`, `accessiblePMR`, `animauxAcceptes`, `serrureConnectee`) ainsi que les codes d'erreur HTTP (`400`, `404`, `409`).
   - *Note :* Ce format concerne la sélection de cabine côté API d'enregistrement. L'intervenant a indiqué pouvoir vérifier pour fournir également le format des données stockées en local dans l'app si les équipes en ont besoin.
