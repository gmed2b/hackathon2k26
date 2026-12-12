# Corsica Linea : ce qu'on peut en tirer

> Recherche du 10/12/2026 sur le concurrent direct de Corsica Ferries vers la Corse (départs de Marseille). But : repérer ce qu'ils font, ou font autrement, et en tirer des idées pour notre projet. Sources en fin de document.

## En bref

- **Pas d'application mobile.** Une recherche « corsica linea » sur l'App Store français renvoie 8 applications : la première est celle de Corsica Ferries, aucune n'est de Corsica Linea. Tout passe par des e-mails (billet, puis « Embarquement » la veille avec l'heure de convocation et l'accès au port) et par des SMS le jour du départ. Corsica Ferries a déjà une application : notre projet s'y ajoute là où le concurrent n'a rien.
- **Pas de choix visuel de cabine trouvé.** Le billet peut porter un **code d'accès cabine** ; sinon, on retire sa carte au point information.
- **Un portail sur le serveur du navire depuis 2019.** Avec la société Moment, sur toute la flotte : films, jeux, espace enfants et catalogue de la boutique, consultés depuis le téléphone du passager, sans internet. Brittany Ferries utilise le même système.
- **Animaux : chenil obligatoire.** Depuis le 6 novembre 2018, les animaux n'entrent plus dans les espaces passagers. Ils voyagent en box individuel, réservé avec supplément, **sans accès pendant la traversée**. Corsica Ferries fait l'inverse : cabines pour chiens et zones réservées, le chien reste avec son maître.

## Ce qu'ils font, comparé à Corsica Ferries

| Thème | Corsica Linea | Corsica Ferries |
|---|---|---|
| Application | Aucune sur l'App Store français ; e-mails et SMS | Application avec plan du navire par QR code, carte d'embarquement, ouverture de cabine |
| Choix de cabine | Non trouvé | Au check-in, 7 jours avant, sans plan visuel |
| Accès à la cabine | Code d'accès sur le billet, ou carte au point information | Serrure connectée ouverte par l'app, sinon passage à la réception |
| Animaux | Chenil réservé, inaccessible en mer ; chiens d'assistance partout | Cabines pour chiens, zones réservées, « Zone Hygiène Animaux » |
| Enfants | Couchettes hautes interdites aux moins de 6 ans ; matelas bébé et barrières de lit gratuits au point information ; label « Approuvé par les familles » (500 familles testeuses) | Lit bébé payant, à demander à la réception |
| PMR | Places de parking dédiées, ascenseurs, cabines avec alarme et téléphone, places réservées au bar et au restaurant, signalétique en braille, demande d'assistance au moins 48 h avant | Cabines PMR réservables (détails non trouvés) |
| À bord, sans internet | Portail sur serveur du navire (Moment) ; TV dans toutes les cabines, dont des chaînes Canal+ gratuites | Plan du navire dans l'app, à charger avant l'embarquement |
| Présentation des navires | Une page par navire : histoire du nom, services, nombre de cabines par type, fiche technique | Pas de page par navire trouvée |
| Accès au port | Une page par port : porte d'embarquement selon la destination et le mode (piéton ou véhicule), coordonnées GPS, itinéraire Google Maps | Non étudié |

**Un repère utile pour le pitch** : sur l'A Galeotta (Corsica Linea), tous les services passagers sont au **pont 5**. Sur le Mega Serena, ils sont répartis sur les ponts 7 à 11, avec trois ponts de garage. Le besoin d'orientation y est bien plus fort.

## Idées pour notre projet

Classées de la plus utile à la moins utile. Décisions de l'équipe du 10/12/2026 : **retenu**, **écarté** ou **à décider**.

1. **Écarté : le détour par la réception dans l'itinéraire**, jugé hors périmètre. Corsica Linea évite le passage au point information en imprimant le code d'accès sur le billet ; l'idée était de faire passer l'itinéraire par la réception quand la cabine n'a pas de serrure connectée. **Retenu : la version légère.** Sur la fiche de la cabine, une ligne « s'ouvre avec votre téléphone » ou « clé à retirer à la réception », tirée du champ `serrureConnectee` du contrat. C'est la piste « pour aller plus loin » du défi lui-même.
2. **L'intranet du bord est réaliste.** Le portail Moment prouve qu'un serveur à bord, consulté depuis les téléphones sans internet, fonctionne en exploitation depuis 2019 sur des ferries de Méditerranée. C'est notre argument pour l'idée « Intranet du bateau avec le portail » et pour les fonctions en direct (affluence, présence à bord). Notre API FastAPI + SQLite peut tourner sur ce type de serveur.
3. **Un mode « avec mon chien » qui valorise l'avantage de Corsica Ferries.** Le concurrent enferme les animaux. Chez Corsica Ferries, le chien reste avec son maître. Le mode montre les cabines pour chiens, les zones hygiène animaux (ponts 7 et 10) et les espaces autorisés. C'est aussi la bonne version de l'idée « localiser le chenil » : il n'y a pas de chenil sur le Mega Serena.
4. **Écarté (hors périmètre) : tenir compte de l'âge des enfants dans la recommandation de cabine.** Chez Corsica Linea, les couchettes hautes sont interdites aux moins de 6 ans. Une famille avec deux jeunes enfants a donc besoin de couchettes basses en nombre suffisant. La règle de Corsica Ferries est à demander au mentor avant de l'appliquer.
5. **Un itinéraire PMR de bout en bout** (fait ensuite : l'itinéraire PMR du back n'emprunte que des passages sans marche). PMR veut dire « personne à mobilité réduite » : fauteuil roulant, béquilles, poussette, grand âge. L'itinéraire va du parking PMR du garage à l'ascenseur, puis à la cabine adaptée, sans escalier, avec un rappel : demander l'assistance au moins 48 h avant (délai de Corsica Linea, à vérifier chez Corsica Ferries). Les places réservées au bar et au restaurant peuvent apparaître sur le plan.
6. **Retenu : une page « Votre navire » et ses cabines.** Sur le modèle des pages navire de Corsica Linea : histoire du nom (le Mega Serena est l'ancien Stena Vision), chiffres clés, contenu de chaque pont. Les données réelles sont déjà dans `app/back/data/reel/`.
7. **Retenu, avec la page navire : des cartes de cabine à pictogrammes.** Corsica Linea résume chaque type en une ligne (« 4 couchettes | Sanitaires privés »). Pour nous, la ligne d'icônes reprend les champs du contrat : couchettes, hublot, PMR, chien, serrure connectée.
8. **Commencer le parcours avant le navire.** Corsica Linea donne, pour chaque port, la porte à prendre selon la destination et le mode de voyage. Le paquet hors ligne pourrait inclure la porte d'embarquement et l'heure de convocation, et le parcours devenir « porte du port → garage → cabine ». C'est une extension, pas le cœur du projet.
9. **Mesurer l'effet de l'application.** Corsica Linea affiche « 90 % de clients satisfaits » (Avis Vérifiés 2025). Une question d'un tap à l'arrivée en cabine (« Avez-vous trouvé facilement ? ») donnerait à Corsica Ferries un chiffre pour juger notre outil.

## Ce qu'on ne reprend pas

- **Abonnements, fidélité, offre bateau + avion « Aria e Mare », tarif résident** : commercial, hors de notre périmètre.
- **Le chenil obligatoire** : Corsica Ferries a fait le choix inverse, à mettre en avant.
- **Les TV en cabine** : aucune information sur un équivalent chez Corsica Ferries.

## Sources

Consultées le 10/12/2026.

- Accueil Corsica Linea : https://www.corsicalinea.com/
- L'expérience à bord : https://www.corsicalinea.com/corse/experience-a-bord/
- Détente et divertissement : https://www.corsicalinea.com/corse/experience-a-bord/divertissement/
- Cabines et installations : https://www.corsicalinea.com/a-bord/prestations/cabines/
- Navire A Galeotta : https://www.corsicalinea.com/a-bord/nos-ferries/a-galeotta/
- Embarquement : https://www.corsicalinea.com/informations/embarquement/
- Accès au port de Marseille : https://www.corsicalinea.com/informations/embarquement/itineraire-port-marseille/
- Voyager avec son animal : https://www.corsicalinea.com/informations/voyage-avec-des-animaux/
- Voyager avec des enfants : https://www.corsicalinea.com/informations/voyager-avec-des-enfants/
- Personnes à mobilité réduite : https://www.corsicalinea.com/informations/personnes-a-mobilite-reduite/
- Satisfaction client : https://www.corsicalinea.com/nos-engagements/satisfaction-client/
- Moment, partenariat avec Corsica Linea (11/12/2019) : https://www.moment.tech/news/corsica-linea-partners-with-moment
- Recherche App Store France « corsica linea » (API de recherche iTunes, 8 résultats, aucun de Corsica Linea)
- Comparaison avec Corsica Ferries : [app-corsica-ferries.md](app-corsica-ferries.md) et `app/back/data/reel/`
