# Le site corsica-ferries.fr : tunnel de réservation, pages d'information et interface

Analyse du 10 décembre 2026, pour le défi Corsica Ferries « Le navire interactif ». Le site a été parcouru dans un vrai navigateur (navigateur intégré de l'application Claude), en bureau (fenêtre de 1366 × 900, puis environ 950 px de large) et en mobile (375 × 812).

**Méthode et limites**

- `www.corsica-ferries.fr` répond normalement dans un vrai navigateur (les recherches précédentes avaient reçu une erreur 403 avec des outils automatiques). Tout ce document porte sur le site français, sauf mention contraire.
- Bandeau cookies refusé avec le lien « Continuer sans accepter ». Aucune donnée personnelle saisie, aucun compte créé ni ouvert, aucune connexion. La fenêtre de connexion qui s'ouvre dans le tunnel a été fermée.
- Recherche fictive : Continent → Corse, aller vendredi 11 juin 2027 (Toulon → Bastia, 19 h), retour samedi 26 juin 2027 (Bastia → Toulon), 2 adultes, 2 enfants, 1 chien, 1 voiture. Les dimensions de la voiture ont été choisies parmi les tranches proposées, sans marque ni modèle.
- **Arrêt avant l'étape « DONNÉES PASSAGERS »**, qui demande des données personnelles. Les étapes Données passagers, Paiement et Confirmation n'ont pas été ouvertes. L'écran de choix d'emplacement de cabine au check-in demande une vraie réservation : il n'a pas été vu (il est décrit dans `parcours-checkin-actuel.md` à partir de la vidéo fournie).
- Certaines pages d'information ont été lues en récupérant leur HTML depuis le site lui-même (même domaine), ce qui donne le texte servi par le serveur.
- Non visité : `https://ferries.corsica` (lien « Rechercher mon ferry avec l'IA »), refusé par la politique du navigateur.

**Conventions** (celles du dossier)

- **[Observé]** : vu à l'écran ou lu dans le code de la page. Les textes de l'interface sont cités entre guillemets tels qu'ils s'affichent, fautes, majuscules et espaces compris.
- **[Déduit]** : notre interprétation, à vérifier auprès des coaches de Corsica Ferries.

Les prix cités sont ceux affichés le 10 décembre 2026 pour la recherche fictive ci-dessus. Ils ne valent que pour cet exemple.

---

## Résumé en 8 points

1. **À la réservation, on choisit un type de cabine, jamais un emplacement.** L'étape « PRESTATIONS » propose une liste de cases à cocher (« Cabine privative avec hublot », « … sans hublot », « … luxe », « … dog friendly », « … accessible PMR », « Fauteuil ») avec un prix « À partir de ». Le numéro et le pont arrivent au check-in, 7 jours avant le départ. **[Observé]**
2. **Aucun plan du navire nulle part sur le site public.** Pas de page par navire (le Mega Serena n'apparaît que dans les données structurées de la page flotte), pas de plan de ponts, pas de localisation des restaurants ou des services. Le plan de 200 URL du site ne contient aucune page de navire. **[Observé]**
3. **Le chien change l'offre de cabines, sans prévenir.** Avec un chien déclaré, seules les cabines « dog friendly », PMR et le fauteuil sont proposés (plus de cabine luxe). Ajouter le chien après avoir choisi une cabine **efface la cabine choisie sans message**. Le récapitulatif affiche ensuite « 1 Cabine avec hublot pour 4 passagers », sans la mention « dog friendly ». **[Observé]**
4. **La mobilité réduite n'est demandée nulle part dans les deux premières étapes.** Ni dans le formulaire de recherche, ni dans les passagers. Seul le type de cabine « accessible PMR » existe. Les pages d'aide demandent pourtant de « signaler » la mobilité réduite à la réservation. **[Observé]**
5. **Le site donne des repères utiles pour s'orienter, mais en texte seulement.** La FAQ explique : noter l'emplacement au garage (« étoile de mer, poisson, hippocampe... »), aller au pont indiqué sur la carte d'embarquement, « Les ponts sont organisés en côté pair et côté impair », un steward ouvre la cabine. **[Observé]**
6. **Huit lieux de restauration nommés, sans pont ni horaire.** « Yellow's », « Dolce Vita », « Sweet Café », « Gusto », « Veranda », « Lido Beach Bar », « Riviera Lounge », « Main Street », plus la boutique, la piscine, les salles de jeux. Aucune page ne dit sur quel navire ni à quel pont ils se trouvent. **[Observé]**
7. **Aucun avis client affiché.** Ni Trustpilot, ni Avis Vérifiés, ni note globale, ni avis sur les cabines, sur le site français comme sur le site anglais. Seule la FAQ demande « Cette réponse vous a-t-elle été utile ? Oui Non ». **[Observé]**
8. **Une option payante accompagne déjà le passager jusqu'à sa cabine.** « Accueil Privilège » (170,00 €), proposée seulement après le choix d'une cabine, comprend un « Accueil personnalisé et accompagnement jusqu'à votre cabine ». **[Observé]** C'est le besoin de repérage, résolu aujourd'hui par du personnel et pour une minorité. **[Déduit]**

---

## 1. Le tunnel de réservation, étape par étape

Barre d'étapes affichée en haut des pages du tunnel en bureau : « TRAVERSÉES › PRESTATIONS › DONNÉES PASSAGERS › PAIEMENT › CONFIRMATION ». **[Observé]** Elle n'apparaît plus à 950 px de large ni en mobile : l'en-tête se réduit au logo et au bouton de menu. **[Observé]**

Le moteur de réservation est chargé par le script `gwtresa/gwtresa.nocache.js` (GWT). **[Observé]**

### Étape 0. Formulaire « RÉSERVER MON FERRY » (page d'accueil)

URL : https://www.corsica-ferries.fr/

**[Observé]**

- **Bandeau cookies** à l'arrivée : titre « UTILISATION DES COOKIES », « Avec votre accord, Corsica Ferries et ses 8 partenaires utilisent des cookies et traceurs pour : » (« Mesure d'audience », « Site et contenus personnalisés », « Publicité personnalisée et réseaux sociaux »). Deux gros boutons, « PARAMÉTRER » et « ACCEPTER ET FERMER ». Le refus est un petit lien en haut à droite, « Continuer sans accepter ».
- **Traversée** : liste déroulante de zones, pas de ports. 16 choix : « Continent ➔ Corse », « Continent ➔ Sardaigne », « Continent ➔ Île d'Elbe », « Continent ➔ Baléares », les 4 inverses, « Corse ➔ Sardaigne », « Sardaigne ➔ Corse », « Minorque ➔ Majorque », « Majorque ➔ Minorque », « Corse ➔ Baléares », « Baléares ➔ Corse », « Sardaigne ➔ Baléares », « Baléares ➔ Sardaigne ». Un bouton rond « Inverser les lieux de départ et d'arrivée ».
- **Aller / Retour** : calendrier sur deux mois, flèches de mois, case « Aller simple ». Aucun prix dans ce calendrier.
- **Prestations** : trois pictogrammes avec un compteur (passager, véhicule, cabine). Un clic ouvre le panneau « Choisir mes prestations » :
  - « Passager » : « Adultes (+ 12ans) », « Enfants (4-12 ans) », « Bébés (1-4 ans) », « Nourrissons (-1 an) », « Chiens », « Autres animaux de compagnie », chacun avec des boutons « - » et « + ». Le résumé devient « 2 adultes, 2 enfants, 1 chien ».
  - « Véhicule » : boutons radio « voiture », « camping-car, fourgon », « moto », « bicyclette », « aucun ».
  - « Cabine » : « Sans cabine » ou « Avec cabine ».
  - Bouton « APPLIQUER », qui lance directement la recherche.
- Bouton jaune « RECHERCHER » et bouton « Rechercher mon ferry avec l'IA » (lien vers `https://ferries.corsica`).
- Aucune question sur la mobilité réduite.

### Étape 1. « TRAVERSÉES » (liste des départs)

URL : `https://www.corsica-ferries.fr/resa/traversees/1/cont-cors@2027-06-11/cors-cont@2027-06-26/?prest=…` (la recherche se lit dans l'URL ; la même adresse sans `?prest=` affiche aussi les départs). Titre de l'onglet : « Continent ➔ Corse 11/06/2027, Corse ➔ Continent 26/06/2027 - Réserver un ferry : horaires et prix - Corsica Ferries ».

**[Observé]**

- Rappel de la recherche dans un bandeau bleu marine, lien « Vous avez un code avantage ? ».
- **Filtres** : « Type de traversée » (« Traversée de jour », « Traversée de nuit »), « Prestations » (« Cabine luxe », « Cabine adaptée chien », « Vehicule hors gabarit », « Top Position »), « Port de départ », « Port d'arrivée ». Tri : « Heure de départ ».
- Encadré : « Attention ! En fonction de la date sélectionnée, les horaires définitifs de certaines traversées vous seront communiqués au plus tard 4 semaines avant le départ. »
- Pour chaque sens : un ruban de 7 jours avec « À partir de » et un prix par jour, flèches, lien « Vue calendrier ».
- **Une ligne par départ** : ports (« TOULON → BASTIA »), « Départ 19h », « Arrivée 8h le lendemain », pastilles « Meilleur prix du jour » ou « Prix en baisse », pastille « Tarif Standard », prix total. Exemple du 11 juin 2027 : Livourne → Bastia 8h30 (223,00 €), Toulon → Porto-Vecchio 18h (321,00 €), Toulon → Bastia 19h (348,00 €), Toulon → Ajaccio 20h (271,00 €), Savone → Bastia 21h (402,00 €).
- Certains horaires restent flous : « Départ à partir de 19h », « Arrivée avant 8h » (Bastia → Toulon du 26 juin).
- **Le nom du navire n'est affiché nulle part.**
- Sous chaque liste : « Prix TTC pour 2 adultes, 2 enfants, 1 chien, 1 voiture B, 4-5m, cabine ». La catégorie de voiture « B, 4-5m » est supposée par défaut, alors qu'aucune dimension n'a été demandée.
- La ligne choisie passe en **fond jaune**.
- **Frictions** : le premier clic sur une ligne ouvre une fenêtre de connexion (« Profitez du meilleur tarif garanti », « 10€ OFFERTS en créant votre compte tout de suite * », « Déjà inscrit ? », identifiant, mot de passe, « S'identifier avec Facebook », « S'identifier avec Google »). Après fermeture, la liste reste floue environ 2 s et la ligne n'est pas sélectionnée : il faut cliquer une deuxième fois.
- Boutons « RETOUR » et « ETAPE SUIVANTE ».

### Étape 2. « PRESTATIONS »

URL : `https://www.corsica-ferries.fr/resa/prestations/?c=…`. Titre de l'onglet : « [435,00 €] Toulon/Bastia 11/06/2027 19:00, Bastia/Toulon 26/06/2027 19:00 - … » (le prix est dans le titre).

Titre de la page : « SÉLECTIONNEZ ET PERSONNALISEZ VOS PRESTATIONS ». Bandeau « Mon compte Corsica Club » avec « JE ME CONNECTE » et « Je crée mon compte ». À 950 px de large, ce bandeau reste collé en haut pendant le défilement et masque une partie du contenu. **[Observé]**

#### Passagers **[Observé]**

- « Adultes (à partir de 12 ans) », « Enfants (de 4 à 12 ans non révolus) », « Bébés (de 1 à 4 ans non révolus) », « Nourrissons (moins de 1 an) », « Chiens (à bord du navire) », « Autres animaux de compagnie ». Option « Identique sur le voyage de retour » OUI / NON.
- **Sur les animaux, seul le nombre est demandé** : ni taille, ni race, ni nom.
- Fenêtre d'information (ⓘ) : « Les animaux sont acceptés à bord de nos ferries et leur passage est payant. Les chats et autres petits animaux doivent être tenus en cage durant la traversée. Pour les chiens, la laisse et la muselière sont obligatoires. » … « A bord, du ferry, les animaux peuvent accéder aux espaces publics et restaurants où des zones sont aménagées. Une zone hygiénique leur est réservée sur le pont. Si vous voyagez en cabine avec votre chien, une cabine spécifique vous sera attribuée. » et « ATTENTION ! Il est strictement interdit de laisser les animaux à l'intérieur du véhicule durant la traversée. » La même fenêtre traite des enfants et des femmes enceintes.
- **Aucune question sur la mobilité réduite.**
- Dans notre exemple, le chien représente 62,00 € sur l'aller-retour (435,00 € avec, 373,00 € sans, avant cabine).

#### Véhicule **[Observé]**

- « Un seul véhicule peut être réservé par billet. »
- Alerte orange : « Attention ! Il n'y a plus de disponibilité pour les véhicules hors-gabarit (hauteur supérieure à 2,41m, largeur supérieure à 2,01m). »
- Choix « Voiture » (avec « Modifier »), « Camping-car, fourgon », « Moto » (barré, « Nombre de passagers trop important pour cette prestation. »), « Bicyclette », « Pas de véhicule ».
- Alerte rouge sous la voiture : « Attention ! Veuillez compléter les dimensions du véhicule ».
- Fenêtre « Voiture » (bouton « Modifier ») : « Marque et modèle (facultatif) » (liste « Choisissez... ») ; « LONGUEUR » : « jusqu'à 4.00m », « de 4.01m à 5.00m », « supérieure à 5.01m » ; « HAUTEUR » : « jusqu'à 1.90m », « de 1.91m à 2.40m », « supérieure à 2.41m » (barré) ; « LARGEUR » : « jusqu'à 2.00m », « supérieure à 2.01m » (barré) ; « Vous embarquez un élément tracté. » Oui / Non ; bouton « VALIDER ». L'immatriculation n'est pas demandée à cette étape.
- Fenêtre d'information : types « Auto », « Camping-car », « Moto », « Elément tracté » ; « Catégorie A : jusqu'à 4 m de long, 2 m de large et 1,90 m de haut. » ; « Catégorie B : de 4,01 à 5 m de long, 2 m de large et 1,90 m de haut. » ; l'encombrement « hors-tout » (porte-vélo, coffre de toit) compte.

#### Services à l'embarquement **[Observé]**

- « Top Position » 30,00 € : « Au débarquement, votre véhicule est positionné juste devant la sortie du navire pour débarquer dans les premiers ! »
- « ExpressBoarding » « 2,00 € par passager et par traversée ».

#### Installations (le choix de cabine) **[Observé]**

Liste de cases à cocher, en deux colonnes « ALLER » et « RETOUR », chacune avec un ⓘ et « À partir de … € ». Aucune photo dans le tunnel.

| Proposé… | Sans chien (aller / retour) | Avec 1 chien (aller / retour) |
|---|---|---|
| « Cabine privative avec hublot » | 153,00 € / 120,00 € | non proposée |
| « Cabine privative sans hublot » | 122,00 € / 97,00 € | non proposée |
| « Cabine privative luxe » | 213,00 € / 158,00 € | **non proposée** |
| « Cabine privative avec hublot - dog friendly » | non visible | 153,00 € / 120,00 € |
| « Cabine privative sans hublot - dog friendly » | non visible | 122,00 € / 97,00 € |
| « Cabine privative avec hublot accessible PMR » | 153,00 € / 120,00 € | 153,00 € / 120,00 € |
| « Cabine privative sans hublot accessible PMR » | 122,00 € / absente au retour | 122,00 € / absente au retour |
| « Fauteuil » | 11,00 € / absent au retour | 11,00 € / absent au retour |
| « Aucune installation » | oui | oui |

Fenêtres ⓘ, pictogramme et libellé par équipement, sans photo ni capacité :

- Sans hublot : « Douche et WC », « Distributeur savon », « Prise Electrique », « Linge de lit et serviettes de toilette », « Rangement ».
- Avec hublot dog friendly : « Hublot » en plus, et « Revêtement de sol adapté pour les chiens ».
- Avec hublot PMR : « Hublot » en plus, et « Equipements adaptés ».
- Luxe : « Hublot », « Grand lit », « TV » en plus.
- Fauteuil : « Fauteuil réservé dans l'espace salon fauteuil », « TV ».
- ⓘ du titre « Installations » : « Toutes nos cabines disposent de douches et wc, et sont en utilisation exclusive. Le prix de la cabine est forfaitaire pour le nombre de passagers réservés sur le billet. » ; « Cabine de jour » : « accessibles 1/2 heure après le départ. Elles devront être libérées 1 heure avant l'arrivée. La réservation d'une cabine de jour n'implique pas obligatoirement l'attribution d'une cabine externe. » ; « Si vous voyagez avec votre chien » : « Une cabine spécialement aménagée vous sera attribuée : le sol de la cabine est en linoleum… » ; « Cabine pour personnes handicapées » : « Sur la plupart de nos navires, des cabines spécifiques sont adaptées pour les personnes handicapées. »

Cocher une case ouvre une fenêtre de quantité : « - 1 + Cabines », puis un choix de répartition, par exemple « 1 Cabine avec hublot pour 4 passagers (153,00 €) ». À 2 cabines : « 2 Cabines avec hublot pour 2 passagers » ou « 1 Cabine avec hublot pour 2 passagers, 1 Cabine avec hublot pour 3 passagers » (sans prix). Bouton « VALIDER ». La case passe en coché, avec un crayon pour modifier. **La capacité n'apparaît que dans cette fenêtre.** **[Observé]**

#### Ce qui apparaît après le choix d'une cabine **[Observé]**

- **« Accueil Privilège »**, 170,00 € par trajet : « Accueil personnalisé et accompagnement jusqu'à votre cabine », « Installation facilitée avec prise en charge de vos bagages », « Apéritif de bienvenue et table réservée au restaurant Dolce Vita », « Eau minérale et assiette de fruits frais en cabine », « Petit déjeuner servi en cabine », « Libération tardive de votre cabine », « Débarquement prioritaire avec le service Top Position », « Un pack wifi Star Plus ».
- **« Service en cabine »** : eaux (« Eau minérale plate Corse 1L », « Eau miné. gazeuse Orezza 1L », 5,50 €), snacks (« Biscuits Canistrelli Corses 300gr », « Planche apéritive à partager », « Assiette de fruits frais », « Chips Pringles »), vins et champagnes (de 23,00 € à 290,00 €).

#### Services à bord, assurance, tarifs **[Observé]**

- « Faites des économies » : « économisez 10% dès 2 services achetés simultanément et 15% pour 3 services ou plus ».
- Restauration : « Formule petit déjeuner continental » 8,50 €, « Formule Navy Bag » 9,99 € (« au lieu de 10,90 € à bord »), « Formule Yellow's Self Gourmand » 20,50 € (« au lieu de 26,70 € à bord »), « Food Pass (valeur 30€) » 25,00 €.
- Wifi : « Wifi pack Digital Plus » 14,99 €, « Wifi pack Star Plus » 30,00 €.
- « Assurance Voyage » : oui (« 36 € (soit 9 € par passager) » sans cabine, puis « 40 € (soit 10 € par passager) » après l'ajout des cabines) ou non ; « Passée cette étape, vous ne pourrez plus ajouter l'assurance à votre séjour. »
- « Tarifs » par trajet : « Tarif Standard » (« Modifiable », « Non remboursable ») ou « Tarif Flex » (« Modifiable », « Remboursable »).
- Paiement en 2, 3 ou 4 fois annoncé ; option « Time to think » 5,00 € (« remboursable pendant 48h ») ; « Contribution Forêts » ; lien « Mémoriser ma recherche ».
- Boutons « ETAPE PRÉCÉDENTE » et « CONTINUER VERS LES DONNÉES PASSAGERS ».

#### Récapitulatif « Votre réservation » **[Observé]**

- En bureau : colonne de droite qui suit le défilement. Pour chaque trajet : ports, date, « Départ 19h », « Arrivée 8h le lendemain », « Tarif Standard », passagers, voiture et dimensions, « Installations » (« 1 Cabine avec hublot pour 4 passagers » 153,00 €, ou « Pas d'installation » en orange), « Frais et taxes » dépliables (« Taxes Aller », « Taxe de Sureté », « Compensation carbone »), « Sous-total », puis « Prix total (TTC) ». Phrase « Vos émissions de CO2 pour ce voyage s'élèvent à 244 Kg. »
- À 950 px et en mobile : barre bleue en bas de l'écran « Votre réservation 708,00 € », qui se déplie en plein écran.
- La cabine dog friendly est récapitulée « 1 Cabine avec hublot pour 4 passagers », sans « dog friendly ».

#### Total de l'exemple **[Observé]**

435,00 € sans cabine, puis 708,00 € avec une cabine avec hublot dog friendly à l'aller (153,00 €) et au retour (120,00 €), en Tarif Standard, sans option.

### Étapes 3 à 5 (non ouvertes)

- « DONNÉES PASSAGERS » : `https://www.corsica-ferries.fr/resa/infos-personnelles/?c=…` (adresse lue dans la déclaration d'accessibilité du site). Non ouverte : données personnelles.
- « PAIEMENT » : `https://www.corsica-ferries.fr/resa/paiement/?c=…` (même source). Non ouverte.
- « CONFIRMATION » : non ouverte.
- [Déduit] La page « Infos utiles » demande de signaler la mobilité réduite « Lors de votre réservation ». Si un champ existe, il se trouve dans ces étapes, que nous n'avons pas vues.

### Le check-in (J-7), hors tunnel de réservation

URL : https://www.corsica-ferries.fr/checkin.html

**[Observé]**

- Formulaire : « Numéro de réservation », « Nom du titulaire du billet », bouton « Valider ». Non rempli.
- Texte : « 7 jours avant votre départ, obtenez votre carte d'embarquement ! », « Choisissez votre emplacement cabine. », « Envie d'une cabine plus confortable ? Optez pour une catégorie supérieure ! », option « "late check-in" » et « "Petit-déjeuner cabine" » « Pour certaines catégories de cabines », « Votre numéro de cabine et numéro de pont y sont indiqués, de même que vos prestations repas si vous en avez réservé. »
- FAQ embarquement : « l'enregistrement en ligne n'est pas obligatoire » ; sinon « Le numéro de cabine vous sera remis par nos agents avec vos cartes d'embarquement. »
- [Déduit] La barre d'étapes de la vidéo de check-in (« VOTRE RÉSERVATION », « VÉRIFICATION », « INSTALLATIONS »…) est différente de celle du tunnel de réservation : ce sont deux tunnels distincts.

Gestion des billets : https://www.corsica-ferries.fr/resa/ticket/ (« RAPPELER MA RÉSERVATION » : « Numéro de réservation », « Nom du titulaire du billet », « VALIDER » ; « MES BILLETS RÉCENTS » ; « JE ME CONNECTE »). **[Observé]**

---

## 2. Les pages d'information

### Les cabines

URL : https://www.corsica-ferries.fr/ferries/traversee-ferry.html

**[Observé]**

- « Sur la plupart de nos ferry, faites votre choix parmi les cabines ou fauteuils que nous vous proposons. »
- Jour : « SALON FAUTEUIL À PARTIR DE 8€ » (« À bord des Mega Express vous pouvez réserver des fauteuils (pullman seats) ») ; « FORFAIT CABINE DE JOUR À PARTIR DE 30€ », « accessibles 1/2 heure après le départ et devront être libérées 1/2 heure avant l'arrivée ».
- Nuit : « CABINE PRIVATIVE À PARTIR DE 56€ », « tous les types de cabines ne sont pas identiques ou disponibles sur tous les ferries », « Une annonce pour le réveil des passagers est diffusée une heure avant l'arrivée et les cabines doivent être libérées 45 minutes avant l'arrivée. »
- « Si vous êtes un passager à mobilité réduite, vous pouvez réserver une cabine adaptée. » ; « Si vous voyagez avec un chien, il vous faut réserver une cabine spécifique (sol en linoléum). » ; « Lors du check-in, soit 7 jours avant le départ, vous pouvez choisir l'emplacement de votre cabine. »
- « LITS BÉBÉ 7€ », à demander à la réception (« dans certaines cabines, les lits bébé ne peuvent pas être installés par manque de place »).
- Trois fiches avec carrousel de photos et pictogrammes :
  - « CABINE INTERNE » : « Cabine sans hublot de 2 ou 4 lits simples, équipée de douche et WC. Située au pont supérieur. »
  - « CABINE EXTERNE » : « Cabine avec hublot de 2 ou 4 lits simples ou lit double… »
  - « CABINE LUXE » : « Cabine spacieuse avec hublot composée 2 ou 3 couchages (1 lit double ou bien 1 lit double + 1 lit simple) équipée de couettes, TV, douche et WC. »
  - Mention sous chaque fiche : « Photo non contractuelles, tous les types de cabines ne sont pas identiques sur tous les ferries ».
- Les photos portent un texte alternatif identique par type (« cabine interne » 5 fois, « cabine externe » 7 fois, « Cabine Luxe » 7 fois).
- Pas de fiche dog friendly ni PMR sur cette page.

Page promotionnelle : https://www.corsica-ferries.fr/promo/cabines-corse.html (« à partir de 30€ la cabine interne » de jour, « à partir de 56€ la cabine interne 4 lits » de nuit, « 3 types de cabines : sans hublot, avec hublot et luxe avec hublot disposant d'un lit double et tv »). **[Observé]**

**Incohérences [Observé]** : cabine de jour à libérer « 1/2 heure avant l'arrivée » (pages cabines) contre « 1 heure avant l'arrivée » (fenêtre ⓘ du tunnel).

### Voyager avec un chien

URLs : https://www.corsica-ferries.fr/ferries/animaux.html, https://www.corsica-ferries.fr/promo/offres-chiens.html, https://www.corsica-ferries.fr/faq/animaux-a-bord.html

**[Observé]**

- « A bord des ferries votre chien peut vous accompagner dans les cabines spécifiques et dans les zones des espaces publics et restaurants qui lui sont réservées. »
- Ton à la première personne du chien (« MON MAÎTRE ET MOI ») : « A bord du navire la signalétique "Zone Hygiène Animaux" est bien visible, mais toi seul peux la reconnaître. » ; « Ne me laisse jamais seul dans la cabine. » ; « Dans les espaces communs, je dois toujours rester en laisse et porter une muselière. »
- Accès listés : « une cabine spécifique équipée d'un sol en linoleum », « une zone hygiénique située en extérieur », « aux espaces publics et ponts extérieurs », « au restaurant dans certaines zones réservées ».
- FAQ : « Un espace pour les besoins est prévu pour les animaux à bord de chaque navire, renseignez-vous à la réception dès votre arrivée à bord. »
- Tarif : « À PARTIR DE 17€ LA TRAVERSÉE POUR VOTRE CHIEN », « 9,90€ » pour les autres animaux. Partenaire « Farmina Pet Foods » (« acceuil gourmand », sur demande à la réception, l'été).
- Formalités : carnet de santé ou passeport européen pour Continent-Corse ; identification, passeport et vaccin antirabique pour l'Italie et les Baléares.
- **Aucune mention de chenil** sur ces pages.

### Mobilité réduite (PMR)

Pas de page dédiée. Les informations sont dispersées. **[Observé]**

- https://www.corsica-ferries.fr/voyage/infos-ferry-corse.html : « Lors de votre réservation, veuillez nous signaler que vous êtes un passager à mobilité réduite : des cabines adaptées existent sur la plupart de nos ferries. De même, afin de vous faciliter l'accès à bord (accès à l'ascenseur...), nous vous invitons à vous présenter auprès du Responsable d'Escale bien avant le début des opérations d'embarquement soit au moins une heure avant le départ). »
- https://www.corsica-ferries.fr/faq/embarquement.html : « Le jour du départ, il faut vous signaler au responsable de l'embarquement. Ce dernier vous demandera d'actionner les 'warnings' de votre véhicule… une procédure spécifique pour l'embarquement a été mise en place optimisant le stationnement des véhicules près des ascenseurs. »
- FAQ (bateau, véhicule, embarquement) : « Nos navires possèdent des cabines spécialement réservées aux personnes à mobilité réduite facilitant l'évolution d'un fauteuil roulant, avec une salle de bain adaptée. A bord du navire, des ascenseurs permettant d'accéder aux ponts supérieurs et aux cabines. »
- Le centre d'aide liste « Réservation PMR » et « Embarquement des PMR ».

### Services à bord

**[Observé]**

- Restauration, https://www.corsica-ferries.fr/ferries/restaurant.html, et une page par lieu (`/ferries/restaurant/yellow.html`, `dolceVita.html`, `sweetCafe.html`, `gusto.html`, `veranda.html`, `lidoBeachBar.html`, `rivieraLounge.html`, `mainStreet.html`) :

  | Nom affiché | Type annoncé | Détail utile |
  |---|---|---|
  | « Yellow's » | « HAPPY SELF RESTAURANT », « Restaurant self-service » | Plats sans gluten Schär, menu enfant « Navy Bag » |
  | « Dolce Vita » | « RESTAURANT BRASSERIE » | « élaborée par un chef étoilé » ; table réservée dans l'Accueil Privilège |
  | « Sweet Café » | « Coffee shop » | Boissons, viennoiseries, sandwichs |
  | « Gusto » | « Restaurant de pâtes et pizzas » | Pizzas napolitaines |
  | « Veranda » | « Buffet à volonté » | « 24€90 par adulte et 12€50 par enfant (hors boissons) » |
  | « Lido Beach Bar » | « Bar snack extérieur » | « au bord de la piscine » |
  | « Riviera Lounge » | « Bar » | Cocktails, planches apéro |
  | « Main Street » | « Burger Fast-food » | Burgers, spécialités US |

  Aucune page ne donne le navire, le pont ni les horaires d'ouverture. La FAQ dit seulement : « Restaurant, Caféteria, Self-service sont à votre disposition dès votre arrivée à bord du ferry et pendant toute la traversée ».
- Boutique, https://www.corsica-ferries.fr/ferries/boutique.html : « produits de terroir Corse », parfumerie (« 20% de réduction dès 100 € d'achat sur les parfums et cosmétiques »), « Acqua Di Sardegna » sur les lignes de Sardaigne.
- Espace détente, https://www.corsica-ferries.fr/ferries/espace.html : « Sur les ponts, des transats sont disponibles... », « la piscine », « Des espaces jeux et des services adaptés sont prévus pour les plus petits ».
- Enfants, https://www.corsica-ferries.fr/promo/offres-enfants.html : « des aires de jeux sont spécialement aménagées pour les plus petits », « la salle de jeux vidéos », « la piscine sur le pont extérieur du navire » (« à la belle saison »), « des réhausseurs et des chauffe-biberon sont disponibles dans les espaces restauration ».
- Autres services (FAQ bateau) : « bagageries, boutiques, d'espaces pour les animaux de compagnie et de lits parapluie pour bébés, des salles de jeux pour les enfants; de même une infirmerie et un médecin sont disponibles à bord. » La bagagerie est « obligatoire, sauf si vous disposez d'une cabine » et « n'est pas accessible pendant la traversée ». Les parties communes sont accessibles aux passagers sans installation, « sous réserve de fermeture de certaines d'entre elles passé minuit » (FAQ véhicule et prestations).

### Se repérer à bord (FAQ)

URL : https://www.corsica-ferries.fr/faq/bateau-corse.html

**[Observé]**, citation complète de la réponse « Une fois à bord du bateau, comment trouver ma cabine ? » : « En quittant le garage, nous vous invitons à noter le lieu de votre emplacement (numérotation ou bien sigles : étoile de mer, poisson, hippocampe...) ainsi que la zone. Ceci vous permettra de rejoindre votre véhicule sans difficultés. Vous vous rendrez ensuite directement au pont indiqué sur votre carte d'embarquement, à la cabine qui vous a été attribuée. Les ponts sont organisés en côté pair et côté impair. Un steward vous ouvrira votre cabine après avoir vérifié votre carte d'embarquement. »

Aussi : « Les cabines "Luxe", que l'on retrouve sur les Mega et sur le Pascal Lota possèdent des télévisions. » ; pour les traversées de nuit, « les premières annonces du matin… s'effectuent une heure environ avant l'arrivée ».

### Les navires

URL : https://www.corsica-ferries.fr/ferries/corse.html

**[Observé]**

- Une seule catégorie, « LES MEGAS », présentée en tableau : « 10 » navires, « DE 1756 À 2500 » passagers, « DE 550 À 700 » véhicules, « CABINES OU FAUTEUILS », et une ligne de services (restaurant à la carte, self-service, coffee shop, bars, « SALLE DE JEUX ENFANTS, VIDÉOS GAMES », boutique, piscine).
- Texte : « plus de 500 cabines, Restaurant à la carte, Coffee Shop, Self-service, Piscine, Bars, Salles de conférence, Salle de jeux enfants, Jeux vidéo, Boutiques. »
- Une galerie de photos dont les textes alternatifs nomment des navires (« Mega Express », « Pascal Lota », « Mega Smeralda », « Mega Express Three », « Mega Express Four »).
- **Mega Serena** : cité uniquement dans les données structurées (JSON-LD, « mentions » de type « Ship »), avec Pascal Lota, Mega Express, Mega Andrea, Mega Victoria, Mega Regina. Aucune page, aucune photo nommée, aucun plan.
- Le plan du site (`/sitemap.xml`, 200 URL) ne contient **aucune page de navire ni plan de pont**.
- Les pages de ligne (par exemple https://www.corsica-ferries.fr/traversees/corse-ferry/toulon-bastia.html) donnent un tableau « ♿ Cabine PMR Oui », « 🐕 Animaux Oui », la durée (« Environ 12 h » de nuit) et la distance, mais pas le navire.

### Application mobile

URL : https://www.corsica-ferries.fr/voyage/iphone-corsica-ferries.html

**[Observé]** « Géolocalisez-vous à bord du bateau », « Retrouvez facilement votre véhicule en flashant le QR code du garage », « Repérez votre cabine et accédez-y facilement », « Repérez-vous à tout moment dans le bateau grâce aux QR codes disponibles », « Obtenez votre carte d'embarquement numérique ». Rien sur l'ouverture de cabine par téléphone sur cette page. Le lien vers cette page est en pied de page (« Découvrez notre application mobile »), il n'est pas dans la rubrique « À BORD DU FERRY » du menu.

### Wi-Fi

URL : https://www.corsica-ferries.fr/ferries/wifi.html

**[Observé]** Partenaire « Seafy », « connexion satellite ». « 4 formules » : « Pack Easy 4,99 € », « Pack Digital 8,99 € », « Pack DigitalPlus 14,99 € », « Pack Star Plus 30 € ». Roaming disponible à bord, avec tarifs majorés. La page « Infos utiles » parle de « 3 packs wifi », et le tunnel n'en propose que 2 (incohérence).

### FAQ

URL : https://www.corsica-ferries.fr/faq/corse-sardaigne.html

**[Observé]** Titre « COMMENT POUVONS-NOUS VOUS AIDER ? », champ « Rechercher dans les questions fréquentes », thèmes en accordéon. Dans « À bord du navire » : « Équipement cabine », « Lits bébé », « Heure ouverture restaurants », « Services à bord (nurserie, médecin, wifi…) », « Bagagerie ». Chaque réponse se termine par « Cette réponse vous a-t-elle été utile ? Oui Non ».

### Corsica Club

URLs : https://www.corsica-ferries.fr/corsica-club/, https://www.corsica-ferries.fr/corsica-club/avantages/

**[Observé]**

- Points « CorsicaNautics » (« 1 CorsicaNautic = 1 € en valeur »).
- Statuts : « yellow » (« Dès votre inscription »), « silver » (« 150 CorsicaNautics cumulés »), « gold » (« 300 CorsicaNautics cumulés »).
- Avantages gold liés à la cabine : « Eau + friandises en cabine de nuit », « Cabine de jour offerte lors du check-in uniquement** », « Express Boarding offert, ou remise de 25% sur Top Position lors du check-in uniquement*** ».
- Rappel : « La directive Européenne (98/41/CE art. 5) impose la saisie obligatoire des noms, prénoms, sexe, âge des passagers lors de la réservation ».

### Accessibilité déclarée

URL : https://www.corsica-ferries.fr/declaration-accessibilite.html

**[Observé]** « partiellement conforme aux WCAG 2.2 niveau AA ». Audit FACIL'iti de mars 2026 : « 54,84 % des critères de niveau A », « 83,33 % des critères du niveau AA », « Le taux de conformité moyen du site est de 67.27% ». Non-conformités citées : alternatives textuelles (1.1.1), contraste (1.4.3), libellés de formulaire (1.3.1), clavier (2.1.1), liens sans texte (2.4.4), noms et rôles ARIA (4.1.2). Les pages auditées incluent les étapes du tunnel (Traversées, Prestations, Données passagers, Paiement).

---

## 3. Les avis clients

**[Observé]**

- **Aucun avis affiché.** Recherche dans le code de 10 pages du site français (accueil, pages de lignes dont Toulon-Bastia, carte des traversées, comparateur, offre Corse, compagnie, cabines, réservation, plan du site) et de la page d'accueil du site anglais : aucune trace de Trustpilot, Avis Vérifiés / NetReviews / Skeepers, Feefo, Reviews.io, TripAdvisor, ni de note (`aggregateRating`, `ratingValue`, étoiles).
- Aucun avis dans le tunnel de réservation, ni sur les cabines, ni sur les restaurants.
- Les données structurées de la page d'accueil (`Organization`, `WebSite`) ne contiennent pas de note.
- Le seul retour d'usager visible est le « Cette réponse vous a-t-elle été utile ? Oui Non » de la FAQ.
- [Déduit] Les seules notes publiques restent celles des magasins d'applications (voir `app-corsica-ferries.md` : 2,8/5 sur l'App Store, 2,5/5 sur Google Play).

---

## 4. Interface et direction artistique observées

### Composants **[Observé]**

- **Couleurs** : en-tête jaune (logo), bandeaux et récapitulatif bleu marine, boutons d'action jaunes à texte marine (« RECHERCHER », « ETAPE SUIVANTE », « VALIDER », « JE ME CONNECTE »), boutons secondaires gris-bleu (« RETOUR », « ETAPE PRÉCÉDENTE »). Ligne sélectionnée en fond jaune. Alertes en orange (« Pas d'installation », hors-gabarit) et en rouge (dimensions du véhicule). Contrastes mesurés dans la page des traversées : texte marine sur blanc 12,87:1, texte marine sur jaune 10,64:1.
- **Typographie** : texte de base à 14 px, horaires et « À partir de » à 12 px, titres en majuscules grasses.
- **Pictogrammes** : au trait, marine, un par équipement de cabine (hublot, douche, linge, savon, prise, rangement, grand lit, TV, sol pour chien, fauteuil roulant) et par rubrique (lit pour « Installations », voiture, silhouette, clé pour Top Position).
- **Fenêtres modales** blanches à croix, sur fond assombri, pour toutes les informations (ⓘ) et pour les quantités.
- **Formulaire de recherche** sur un panneau marine translucide posé sur une grande photo de vacances, à côté d'un carrousel d'offres (cartes blanches, prix en gros, bouton jaune « J'EN PROFITE ! »).
- **Avatar illustré** (un visage) fixé en bas à droite dans le tunnel. Sa fonction n'a pas été testée.
- **Menu mobile** plein écran marine : « RÉSERVER MON FERRY », « COMPARER LES DESTINATIONS », tuiles « M'ENREGISTRER », « MES BILLETS », « MES RECHERCHES », « MON COMPTE », rubriques « OFFRES ET PROMOS », « TRAVERSÉES EN FERRY », « PRÉPARER VOTRE VOYAGE », « À BORD DU FERRY » (« Les cabines », « Restauration et bars à bord », « Espace détente », « Boutiques à bord », « Wifi et téléphonie »).

### Responsive **[Observé]**

- En mobile (375 px), les blocs s'empilent en cartes pleine largeur. Le récapitulatif devient une barre fixe en bas, et l'avatar illustré recouvre une partie du prix total.
- La barre d'étapes du tunnel disparaît à 950 px et en mobile : rien n'indique où l'on en est.
- Sur la page d'accueil en mobile, le bloc « RÉSERVER MON FERRY » est vide à la première capture, et le formulaire n'apparaît qu'à la capture suivante, environ 3 s plus tard.
- Les boutons « - » et « + » des compteurs (passagers, services) mesurent 20 × 20 px.

### Accessibilité visible **[Observé]**

- Le bouton « mois suivant » du calendrier est un `div` avec le seul caractère « › », sans nom accessible.
- Les boutons « - » et « + » n'ont pas d'étiquette (`aria-label` absent).
- Les fenêtres d'information ne se ferment pas avec la touche Échap. Après la fermeture d'une fenêtre, le clic suivant est perdu (constaté trois fois).
- Page d'accueil : 65 images dont 18 avec un texte alternatif vide, 4 boutons et 4 liens sans nom.
- Les photos de cabines ont des textes alternatifs génériques et répétés.

### Lenteurs et frictions **[Observé]**

1. Fenêtre de connexion imposée au premier clic sur un départ, puis clic à refaire.
2. Liste floutée pendant le rechargement (environ 2 s lors de notre essai).
3. Dimensions du véhicule : catégorie « B, 4-5m » supposée dans les prix avant toute question, puis alerte rouge à l'étape suivante.
4. Changer le nombre de chiens efface la cabine choisie, sans message.
5. Prix de l'assurance qui change (36 € puis 40 €) quand on ajoute une cabine, sans explication.
6. Informations éclatées : capacité de la cabine visible seulement dans la fenêtre de quantité, équipements seulement dans la fenêtre ⓘ, photos seulement sur une page hors tunnel.
7. Bandeau Corsica Club collé en haut de l'écran pendant le défilement (à 950 px), qui masque le contenu.

---

## 5. Données réutilisables pour une application de choix de cabine et de repérage

| Donnée | Valeur publiée | Source | Ce qui manque |
|---|---|---|---|
| Types de cabine du tunnel | 7 libellés exacts (voir section 1), plus « Fauteuil » | Étape Prestations | Correspondance type ↔ numéros de cabine |
| Équipements par type | Listes de pictogrammes (voir section 1) | Fenêtres ⓘ du tunnel | Capacité, surface |
| Capacité | « pour 4 passagers », « pour 2 passagers », « pour 3 passagers » | Fenêtre de quantité | Nombre de lits par numéro |
| Règles horaires cabine | Nuit : libérer 45 min avant l'arrivée, réveil 1 h avant. Jour : accès 30 min après le départ, libération 30 min ou 1 h avant (selon la page) | Pages cabines, tunnel, FAQ | Une valeur unique |
| Lieux de restauration | 8 noms et types (voir section 2) | Pages restaurant | Navire, pont, horaires |
| Autres lieux | Boutique, piscine (pont extérieur), transats, aires de jeux, salle de jeux vidéo, salon fauteuils, réception, bagagerie, infirmerie, ascenseurs, « Zone Hygiène Animaux » (extérieur), zones chiens dans les restaurants | Pages espace, enfants, chiens, FAQ | Emplacements |
| Garage | Sigles « étoile de mer, poisson, hippocampe... » et zone | FAQ bateau | Liste complète, lien avec les escaliers |
| Organisation des ponts | « côté pair et côté impair » | FAQ bateau | Quel côté est bâbord ou tribord |
| Accès à la cabine | « Un steward vous ouvrira votre cabine » | FAQ bateau | Navires avec clé numérique |
| Navires | Noms cités ; Mega Serena dans les données structurées | Page flotte | Fiches et plans |

[Déduit] Tout ce qui est « où » (pont, côté, avant ou arrière) doit venir des plans CSV fournis et des coaches : le site n'en publie aucun.

---

## Ce que ça change pour notre projet

**Frictions à corriger**

1. **On achète un type de cabine à l'aveugle.** Au moment de payer, le passager ne sait ni où sera sa cabine, ni ce qu'il y a autour. Notre module peut montrer, dès l'étape Installations, **où se trouvent les cabines du type choisi** (zones du pont, proximité des ascenseurs, de la zone chiens), en précisant que l'emplacement exact se choisit au check-in. Cela s'insère dans l'étape existante sans reconstruire le moteur GWT.
2. **Le chien et la mobilité réduite sont traités comme de simples cases.** Le site ne demande pas la mobilité réduite et efface la cabine quand on ajoute un chien. Notre parcours doit partir du profil (famille, chien, PMR) et proposer les cabines compatibles, avec un message clair quand un choix devient impossible.
3. **L'information arrive par morceaux.** Photos sur une page, équipements dans une fenêtre, capacité dans une autre. Notre fiche cabine doit tout réunir avant le clic : photo (marquée « non contractuelle » comme sur le site), pictogrammes, capacité, position, et ce qu'il y a à côté.
4. **Le mobile est le parent pauvre.** Barre d'étapes absente, compteurs de 20 px, prix masqué. Concevoir notre module pour le téléphone d'abord : cibles tactiles d'au moins 44 px, étape en cours toujours visible, fenêtres fermables avec Échap et sans clic perdu.
5. **Les textes officiels se contredisent** (délai de libération, nombre de packs wifi). Notre base de données doit avoir une seule valeur par règle, validée par les coaches, plutôt que de recopier le site.

**Opportunités**

1. **Réutiliser le vocabulaire du bord** : sigles du garage (étoile de mer, poisson, hippocampe), « côté pair / côté impair », « Zone Hygiène Animaux », noms des 8 restaurants. Le passager les reverra sur les panneaux, donc l'itinéraire doit les citer tels quels.
2. **Le guidage jusqu'à la cabine existe déjà, mais en payant** (« Accueil Privilège », 170 €, « accompagnement jusqu'à votre cabine »). Un itinéraire garage → cabine dans l'application offre le même service à tous. C'est un argument pour le jury, à formuler sans dénigrer l'offre.
3. **Les données « où » manquent partout sur le site** : ni pont, ni horaires, ni navire pour les services. Les plans CSV fournis sont la seule source. Il faut les structurer (lieux, ponts, accès) et ne rien inventer qui n'y figure pas.
4. **Pas d'avis à afficher.** Ne pas inventer de notes de cabine. Si l'on veut un retour d'usager, s'inspirer du « Cette réponse vous a-t-elle été utile ? » déjà présent, et le présenter comme une idée hors prototype.
5. **Copier les composants existants** pour que l'intégration paraisse naturelle : liste à cases avec ⓘ, fenêtre blanche à croix, bouton jaune « VALIDER », sélection en fond jaune, récapitulatif « Votre réservation » mis à jour tout de suite, pictogrammes au trait marine.
6. **Les URL du tunnel décrivent la recherche** (`/resa/traversees/1/cont-cors@2027-06-11/cors-cont@2027-06-26/`). [Déduit] C'est un bon point d'entrée pour une démo et pour simuler l'intégration, sans toucher au moteur.

**Questions à poser aux coaches**

- Le champ « mobilité réduite » existe-t-il à l'étape « Données passagers » ?
- Quels navires ont des cabines « dog friendly », PMR, luxe ? Les « zones chiens » des restaurants et la « Zone Hygiène Animaux » figurent-elles dans les plans CSV ?
- Quel côté (bâbord ou tribord) correspond aux numéros pairs ?
- La liste des sigles de garage est-elle la même sur tous les navires ?
- Quel est le délai officiel de libération d'une cabine de jour : 30 minutes ou 1 heure ?

---

## Sources

Toutes les pages ont été consultées le 10 décembre 2026.

**Tunnel de réservation**
- Accueil et formulaire : https://www.corsica-ferries.fr/
- Traversées : https://www.corsica-ferries.fr/resa/traversees/1/cont-cors@2027-06-11/cors-cont@2027-06-26/
- Prestations : https://www.corsica-ferries.fr/resa/prestations/ (paramètre de session non reproduit)
- Gestion des billets : https://www.corsica-ferries.fr/resa/ticket/
- Check-in : https://www.corsica-ferries.fr/checkin.html

**Informations**
- Cabines : https://www.corsica-ferries.fr/ferries/traversee-ferry.html
- Forfaits cabines : https://www.corsica-ferries.fr/promo/cabines-corse.html
- Chiens à bord : https://www.corsica-ferries.fr/ferries/animaux.html
- Offre chiens : https://www.corsica-ferries.fr/promo/offres-chiens.html
- FAQ animaux : https://www.corsica-ferries.fr/faq/animaux-a-bord.html
- Infos utiles (PMR, bagages, objets trouvés) : https://www.corsica-ferries.fr/voyage/infos-ferry-corse.html
- FAQ à bord : https://www.corsica-ferries.fr/faq/bateau-corse.html
- FAQ embarquement : https://www.corsica-ferries.fr/faq/embarquement.html
- FAQ véhicule et prestations : https://www.corsica-ferries.fr/faq/reservation-vehicule.html
- FAQ réservations spécifiques : https://www.corsica-ferries.fr/faq/reservation-specifique.html
- Centre d'aide : https://www.corsica-ferries.fr/faq/corse-sardaigne.html
- Restauration : https://www.corsica-ferries.fr/ferries/restaurant.html et les 8 pages `https://www.corsica-ferries.fr/ferries/restaurant/{yellow,dolceVita,sweetCafe,gusto,veranda,lidoBeachBar,rivieraLounge,mainStreet}.html`
- Offres restauration : https://www.corsica-ferries.fr/promo/offres-restauration.html
- Boutique : https://www.corsica-ferries.fr/ferries/boutique.html
- Espace détente : https://www.corsica-ferries.fr/ferries/espace.html
- Enfants : https://www.corsica-ferries.fr/promo/offres-enfants.html
- Wi-Fi : https://www.corsica-ferries.fr/ferries/wifi.html
- Flotte : https://www.corsica-ferries.fr/ferries/corse.html
- Ligne Toulon-Bastia : https://www.corsica-ferries.fr/traversees/corse-ferry/toulon-bastia.html
- Application : https://www.corsica-ferries.fr/voyage/iphone-corsica-ferries.html
- Corsica Club : https://www.corsica-ferries.fr/corsica-club/ et https://www.corsica-ferries.fr/corsica-club/avantages/
- Déclaration d'accessibilité : https://www.corsica-ferries.fr/declaration-accessibilite.html
- Plan du site XML : https://www.corsica-ferries.fr/sitemap.xml
- Site anglais (recherche d'avis) : https://www.corsica-ferries.co.uk/

**Non consultés** : étapes « Données passagers », « Paiement », « Confirmation » (données personnelles) ; écran de choix d'emplacement au check-in (réservation réelle nécessaire) ; https://ferries.corsica (refusé par le navigateur).
