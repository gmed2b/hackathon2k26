# Qui voyage, quelles données ouvertes, quelles fonctions : recherche pour le pitch

Recherche du 10 décembre 2026, pour le défi Corsica Ferries « Le navire interactif ».

Ce document complète les autres recherches sans les refaire :

- l'app Corsica Ferries et les concurrents directs : [app-corsica-ferries.md](app-corsica-ferries.md) ;
- les plans 3D, choix de place et repérage (CruiseDeckPlans, VV Insider, Mappedin, seats.io…) : [references-visuelles.md](references-visuelles.md) ;
- l'entreprise, la flotte, le trafic 2025 (4,1 millions de passagers, 66 % pour Corsica Ferries) : [entreprise-et-charte.md](entreprise-et-charte.md), partie A.

Conventions :

- **[Vérifié]** : lu dans la source citée (page, PDF ou fichier de données).
- **[Vérifié, extrait]** : lu seulement dans l'extrait du moteur de recherche, la page n'ayant pas pu être ouverte (erreur 403 ou 503). À relire avant de le mettre sur une diapositive.
- **[Déduit]** : notre calcul ou notre raisonnement à partir d'une source.
- **[Non trouvé]** : cherché, rien de fiable.

---

## Résumé en 8 points

1. **Le passager type vient en voiture et en famille.** En 2017, 55 % des touristes arrivent en bateau, et 80 % de ceux-là avec leur propre voiture. Les familles font 41 % des touristes, et 58 % pendant les vacances scolaires. Hors saison, ce sont surtout des couples et des amis de plus de 50 ans. **[Vérifié]** (Insee et Agence du tourisme de la Corse, enquête 2017, la plus récente publiée en détail.)
2. **Depuis le continent français, on traverse surtout la nuit.** Dans le programme 2026 publié par Corsica Ferries en open data, 74 % des départs entre la France et la Corse font passer la nuit à bord, pour une durée médiane de 11 h. Depuis l'Italie, c'est 26 %, pour 4 h 30. Toulon → Ajaccio : 77 % de nuit. **[Déduit]** (notre calcul sur le GTFS officiel.)
3. **Un public large, donc une interface pour tous les âges.** 22 % des habitants ont 65 ans ou plus (Insee, 2026). 28 % des 15 ans ou plus déclarent au moins une limitation fonctionnelle sévère (DREES, 2022). 70 % des 70 ans ou plus ont un smartphone, contre 98 % des 18-39 ans (Crédoc, 2024). **[Vérifié]** et **[Vérifié, extrait]** pour la DREES.
4. **29 % des Français ont un chien** (FACCO-Odoxa, 2025). Aucune donnée publiée sur les chiens à bord vers la Corse. **[Vérifié]**, **[Non trouvé]**.
5. **Corsica Ferries publie elle-même ses rotations en open data** (GTFS 2026 sur data.gouv.fr, repris par le portail de la Collectivité, data.corsica). Avec l'API Open-Meteo Marine, on peut afficher l'état de la mer prévu le long de la route, aux heures de la traversée. Testé le 10/12/2026. **[Vérifié]**
6. **Contre le mal de mer, les sources médicales et les compagnies disent la même chose** : le centre du navire bouge moins, l'avant bouge plus, regarder l'horizon aide. « Pont bas » vient surtout des guides de croisière ; les études relient le mal de mer à l'accélération verticale. **[Vérifié]**
7. **Les avis publics sur Corsica Ferries visent les cabines et les garages.** Trustpilot : 2,7/5 sur 560 avis. On y lit propreté, odeurs, cabines exiguës, photos jugées trompeuses, garages serrés et mal signalés, longue attente au débarquement sans annonce. **[Vérifié]**
8. **Ce que personne ne fait, d'après nos recherches** : prévenir le passager dans l'app que son pont garage est appelé, dire combien de temps et de marches séparent sa cabine de sa voiture, et noter chaque cabine sur le mouvement ressenti. **[Non trouvé]** chez les ferries et croisiéristes étudiés.

---

## 1. Qui voyage

### 1.1 Les visiteurs de la Corse

Source : Insee, *Dossier Corse n° 10*, juillet 2018, à partir de l'enquête « Flux touristiques » de l'Agence du tourisme de la Corse (ATC). Champ : personnes qui quittent l'île après au moins une nuit, du 1er mai au 5 novembre 2017. C'est la dernière enquête détaillée publiée. Une « enquête visiteurs 2023 » de l'ATC est citée dans un rapport de la Collectivité, mais ses résultats ne sont pas en ligne. **[Non trouvé]** pour 2023.

| Indicateur | Valeur | Statut |
|---|---|---|
| Touristes sur la saison | 2,6 millions, 30 millions de nuitées, 900 000 séjours | [Vérifié] |
| Poids de l'été (juillet-août) | 52 % des touristes, 57 % des nuitées | [Vérifié] |
| Motif | Agrément 73 %, visite à la famille ou résidence secondaire 21 %, travail 6 % | [Vérifié] |
| Familles | 41 % des touristes ; 58 % des touristes d'agrément et de visite pendant les vacances scolaires | [Vérifié] |
| Hors saison | Les groupes d'adultes (amis, couples) dominent, surtout des plus de 50 ans | [Vérifié] |
| Âge détaillé | Pas de tranche d'âge chiffrée dans la synthèse | [Non trouvé] |
| Arrivée en bateau | 55 % sur la saison, 60 % l'été ; 68 % des étrangers, 1 Français sur 2 | [Vérifié] |
| Port | Bastia concentre une traversée maritime sur deux | [Vérifié] |
| Voiture | 51 % ont leur voiture, 28 % en louent une, 4 % un camping-car. **80 % des arrivants en bateau viennent avec leur propre voiture** | [Vérifié] |
| Origine | 7 visiteurs sur 10 habitent en France ; la moitié d'Île-de-France, de PACA ou d'Auvergne-Rhône-Alpes. Étrangers : 34 % des touristes d'agrément, surtout Italiens et Allemands | [Vérifié] |
| Fidélité | 58 % sont déjà venus au moins une fois en cinq ans | [Vérifié] |
| Durée du séjour | 9 nuits en moyenne avant la saison, 13 nuits l'été et après | [Vérifié] |

Liens : [synthèse PDF](https://insee.fr/fr/statistiques/fichier/3587313/co_ind_10_synthese.pdf), [page de la publication](https://insee.fr/fr/statistiques/3587358).

### 1.2 Le trafic maritime en 2025

Le total (4,1 millions de passagers, 66 % pour Corsica Ferries) est déjà dans [entreprise-et-charte.md](entreprise-et-charte.md). Ce qui s'y ajoute, d'après le bilan annuel de l'Observatoire régional des transports de la Corse (ORTC, DREAL) repris par Corse Net Infos le 30 mai 2026 **[Vérifié]** :

- Bastia : plus de 2,1 millions de passagers. Ajaccio : 977 000 (+7,3 %).
- **Près de 132 000 véhicules de tourisme débarqués en août.** Trafic de voitures par la mer : +2 % sur l'année.
- Pic de présence le 12 août : 364 500 personnes de plus que la population habituelle.

Le PDF de l'ORTC renvoie une erreur 403 aux robots. Lien : [Corse Net Infos](https://www.corsenetinfos.corsica/Transports-plus-de-85-millions-de-passagers-ont-transite-par-la-Corse-en-2025_a90890.html).

### 1.3 Jour ou nuit : le programme 2026 de Corsica Ferries

Corsica Ferries publie sur data.gouv.fr un GTFS de ses rotations 2026, sous Licence Ouverte 2.0 (mis à jour le 26/12/2025). Nous l'avons téléchargé et analysé. **[Déduit]**

Méthode : on compte chaque départ daté. « Traversée de nuit » veut dire que le navire est en mer à 3 h du matin. Le fichier couvre du 1er janvier au 11 octobre 2026. 758 trajets sans horaire sont exclus.

| Liaisons avec la Corse | Départs | De nuit | Durée médiane |
|---|---|---|---|
| Continent français (Toulon, Nice, Sète) | 1 913 | **74 %** | 11 h |
| Italie (Livourne, Savone, Piombino) | 1 112 | 26 % | 4 h 30 |
| Sardaigne | 134 | 0 % | 4 h 30 |
| **Total Corse** | **3 159** | **54 %** | |
| Dont Toulon → Ajaccio | 367 | 77 % | 10 h 30 |
| Dont Toulon → Bastia | 288 | 94 % | 11 h 48 |
| Dont juillet-août (toutes liaisons Corse) | 1 069 | 42 % | |

Autres constats sur le fichier **[Vérifié]** :

- Le champ `wheelchair_accessible` vaut 1 (accessible) pour tous les trajets.
- Le fichier ne donne pas le nom du navire.

Ce que ça veut dire pour nous **[Déduit]** : le persona de [SPEC.md](../../SPEC.md) (famille en voiture, nuit Toulon → Ajaccio) correspond au cas le plus courant depuis la France. La cabine est un vrai sujet sur ces lignes, alors qu'elle l'est moins sur les traversées de jour depuis l'Italie.

### 1.4 Les animaux

- **Ménages** : 60 % des Français ont au moins un animal ; **29 % ont un chien**, 39 % un chat (baromètre FACCO-Odoxa, juin 2025). **[Vérifié]** ([PDF](https://www.facco.fr/wp-content/uploads/2025/06/2025-06-facco-chiffres-odoxa.pdf))
- **À bord de Corsica Ferries** : aucun chiffre publié sur le nombre d'animaux transportés. **[Non trouvé]**
- **Règles à bord** (presse, mai 2024) : chiens en laisse et muselés dans les espaces publics, y compris les restaurants. Chats en caisse. Cabines dédiées au sol en linoléum. Une « Zone Hygiène Animaux » sur chaque navire. Pas de chenil : la compagnie veut éviter que l'animal voyage séparé de son maître. Interdiction de laisser l'animal dans le véhicule au garage. **[Vérifié]** ([InfoTravel, 14/05/2024](https://www.infotravel.fr/?p=62911), [PresseAgence, 16/05/2024](https://presseagence.fr/paris-jamais-sans-mon-chien-avec-corsica-ferries/))
- **Mega Serena** : sous Stena Line, le navire aurait eu 42 cabines pour animaux. Rien n'est publié après sa refonte de 2026. **[Vérifié, extrait]** sur un forum, à ne pas citer comme un fait actuel.

### 1.5 Handicap et mobilité réduite

| Indicateur | Valeur | Source et année | Statut |
|---|---|---|---|
| 15 ans ou plus avec au moins une limitation fonctionnelle sévère (voir, entendre, monter un escalier…) | 14,5 millions, soit 28 % | DREES, *Le handicap en chiffres*, édition 2024, enquête Autonomie 2022, France métropolitaine, à domicile | [Vérifié, extrait] (site DREES en 503 le 10/12) |
| 15-64 ans avec une limitation fonctionnelle sévère | 22 % ; 6 % avec de fortes restrictions d'activité | DREES, fiche 3.1, 2022 | [Vérifié, extrait] |
| 65 ans ou plus déclarant des limitations motrices | 29 %, le type de limitation le plus fréquent | DREES, fiche 3.3, 2022 | [Vérifié, extrait] |
| Part des 65 ans ou plus dans la population | 22,2 % au 1er janvier 2026 | Insee Première n° 2087, 13/01/2026 | [Vérifié] |
| Passagers PMR à bord des ferries corses | — | — | [Non trouvé] |

La DREES précise qu'il n'existe pas de définition unique du handicap : le chiffre dépend de l'approche retenue. Il faut le dire si on cite le 28 %.

**Droits des passagers PMR** (Port de commerce de Bastia, document de juillet 2026, d'après le règlement UE n° 1177/2010) **[Vérifié]** :

- assistance gratuite dans le port : point d'accueil, accompagnement jusqu'au navire, aide au débarquement ;
- besoins à signaler à la réservation, au plus tard **48 h avant le départ** ;
- point d'assistance : Terminal Maritime Nord, Point I ;
- fauteuil roulant, navettes adaptées, bandes de guidage, annonces en français, anglais et italien.

Lien : [PDF du port de Bastia](https://bastia-port.cci.corsica/wp-content/uploads/sites/6/2026/07/droits-des-passagers-handicapes-ou-a-mobilite-reduite.pdf).

### 1.6 Âge et smartphone

**Baromètre du numérique, édition 2025** (Crédoc pour l'Arcep, l'Arcom, le CGE et l'ANCT ; 4 066 personnes de 12 ans ou plus interrogées du 5 juillet au 6 août 2024) **[Vérifié]** :

| Âge | Possède un smartphone |
|---|---|
| Ensemble (12 ans et plus) | 91 % |
| 12-17 ans | 96 % |
| 18-39 ans | 98 % |
| 40-59 ans | 95 % |
| 60-69 ans | 90 % (+10 points en un an) |
| 70 ans et plus | **70 %** (+8 points en un an) |

- Usage quotidien du mobile : 89 % des 12-17 ans, **65 % des 70 ans et plus**.

**Édition 2026** (4 145 personnes, du 5 au 21 juin 2025) **[Vérifié]** :

- 91 % ont un smartphone, stable.
- 4 Français sur 10 évoquent des freins dans leurs usages numériques, surtout un manque de maîtrise.
- 29 % des utilisateurs se disent compétents dans les quatre domaines testés ; **8 % des 70 ans et plus**.
- En cas de difficulté, les Français préfèrent un contact humain (téléphone, accueil).

Liens : [rapport 2025, PDF de 330 pages](https://www.vie-publique.fr/files/rapport/pdf/302006.pdf), [infographie 2026](https://www.arcep.fr/uploads/tx_gspublication/barometre-du-numerique-edition-2026_INFOGRAPHIE.pdf), [communiqué Arcep 2026](https://www.arcep.fr/actualites/actualites-et-communiques/detail/n/equipements-et-usages-du-numerique-090226.html).

**Ce qu'on en tire [Déduit]** : 3 personnes de 70 ans ou plus sur 10 n'ont pas de smartphone, et peu se sentent à l'aise. Il faut un parcours qui marche aussi sur ordinateur au check-in, des textes courts et gros, et toujours une porte vers un humain (réception, équipage).

### 1.7 Ce qui manque

- Âge, composition des groupes et taux de voiture **des passagers de Corsica Ferries** : rien de publié par la compagnie. **[Non trouvé]**
- Rapport d'activité ou RSE de Corsica Ferries avec un profil client : **[Non trouvé]**.
- Données de la CCI sur le profil des passagers des ferries : seule une étude sur les croisiéristes d'Ajaccio (2023) existe. **[Non trouvé]** pour les ferries.

À demander aux coaches : la part des réservations avec cabine, avec animal et avec demande PMR.

---

## 2. Open data

### 2.1 Le portail de la Collectivité : data.corsica

Le portail tourne sur Data Fair (Koumoul). On l'interroge par `https://data.corsica/data-fair/api/v1/datasets?q=...`. Jeux utiles, vérifiés le 10/12/2026 **[Vérifié]** :

| Jeu de données | Contenu | Usage pour nous |
|---|---|---|
| [GTFS - Programme des rotations Corsica Ferries](https://data.corsica/datasets/0g1384b0lewer8zg85dprj2c) | 60 lignes avec leur tracé (rotations 2025). Licence Ouverte 2.0. Source : le jeu publié par Corsica Ferries sur data.gouv.fr | Tracé de la route en mer, pour y placer les points de prévision météo |
| [Lignes maritimes](https://data.corsica/datasets/jxaqgvnwwwiq701ejiedo7zc) | 40 lignes entre la Corse et le continent, ports de départ et d'arrivée, géométrie (mot-clé ORTC) | Carte de la traversée |
| [Ports](https://data.corsica/datasets/a3x9s20j19q99emavmnxsa07) | 7 infrastructures portuaires | Points de départ et d'arrivée |
| [Météo Vigilance départementale Corse](https://data.corsica/datasets/2b3iovunxim64d7x7c0h-568) | Vigilance Météo-France du jour et du lendemain, départements et littoraux | Bandeau d'alerte (vent, vagues-submersion) |
| [Public events - OpenAgenda - Corse](https://data.corsica/datasets/vbaa25h7sfs56fvx4xvr6z8w) | 2 466 événements, avec un champ accessibilité | « Ce qui se passe à votre arrivée » |
| GTFS chemins de fer de Corse, navette Bastia-aéroport, cars Via Strada, cars en temps réel | Horaires des transports sur l'île | « Après le débarquement » pour les piétons |
| [Points d'intérêt touristiques 2A et 2B](https://data.corsica/datasets/3c2d52zb8b5brd3pt-7el2cu) | DATAtourisme, seulement 22 lignes | Peu utile |

Le jeu « Transport Maritime » (passagers par port) date de 2014 et ses métadonnées sont incomplètes. **[Vérifié]** ([data.gouv.fr](https://data.gouv.fr/en/datasets/transport-maritime-cors))

### 2.2 data.gouv.fr et transport.data.gouv.fr

- **[Programme des rotations Corsica Ferries](https://www.data.gouv.fr/datasets/programme-des-rotations-corsica-ferries/)** : publié par l'organisation Corsica Ferries, GTFS 2026, Licence Ouverte 2.0, mise à jour annuelle. Contient les ports, les horaires de départ et d'arrivée et les dates. **[Vérifié]** C'est notre meilleur argument open data : **la donnée vient de l'entreprise elle-même**, donc l'intégration est crédible.
- **[Via Mare](https://transport.data.gouv.fr/datasets/lignes-maritimes-de-corse-du-sud-de-la-collectivite-de-corse)** : lignes maritimes locales de Corse-du-Sud, GTFS, Licence Ouverte 2.0, ressource marquée périmée. **[Vérifié]**
- **Météo-France** : une « API modèle de vague et surcote » est référencée sur data.gouv.fr, ainsi qu'un jeu annuel des bulletins météo spéciaux (BMS, avis de grand frais). **[Vérifié, extrait]** ([API vagues](https://www.data.gouv.fr/dataservices/api-modele-de-vague-et-surcote), [BMS](https://www.data.gouv.fr/datasets/bulletin-meteorologique-special-annuel))

### 2.3 Météo marine

**Open-Meteo Marine API** **[Vérifié]** ([documentation](https://open-meteo.com/en/docs/marine-weather-api), [licence](https://open-meteo.com/en/licence), [tarifs](https://open-meteo.com/en/pricing))

- **Modèles** : Météo-France MFWAM (≈ 8 km, mondial, 10 jours), ECMWF WAM (9 km, 15 jours), DWD EWAM (≈ 5 km, Europe, 78 h), NCEP GFS Wave, et la réanalyse **ERA5-Ocean depuis 1940**. La Méditerranée est couverte par les modèles mondiaux et européens.
- **Variables horaires** : hauteur, direction et période des vagues ; mer du vent et houle séparées ; température de surface ; courants ; niveau de la mer.
- **Licence des données** : CC BY 4.0. Il faut afficher « Weather data by Open-Meteo.com » avec un lien, et citer les modèles.
- **Conditions** : l'accès gratuit est réservé à un **usage non commercial**, limité à 10 000 appels par jour, sans garantie de service. Un usage par Corsica Ferries demanderait une clé payante. Pour le hackathon, l'accès gratuit suffit.
- **Avertissement de l'éditeur** : pas adapté à la navigation côtière.
- **Test du 10/12/2026** au milieu de Toulon-Bastia (42,6° N, 7,6° E) : 1,8 m de vagues à 18 h, 3,9 m prévus à 3 h le 11 décembre. La requête historique (ERA5) fonctionne aussi.

Exemple de requête :

```
https://marine-api.open-meteo.com/v1/marine?latitude=42.6&longitude=7.6&hourly=wave_height,wave_period,swell_wave_height&timezone=Europe%2FParis&forecast_days=2
```

**Copernicus Marine, vagues en Méditerranée** (MEDSEA_ANALYSISFORECAST_WAV_006_017) : grille de 1/24° (≈ 4 km), horaire, prévision à 10 jours, NetCDF, deux mises à jour par jour. Inscription nécessaire ; licence à vérifier. **[Vérifié, extrait]** ([fiche produit](https://data.marine.copernicus.eu/product/MEDSEA_ANALYSISFORECAST_WAV_006_017/description)) Trop lourd pour deux jours.

**Échelle pour traduire la hauteur des vagues en mots** (code OMM 3700) : calme jusqu'à 0,1 m, belle 0,1 à 0,5 m, peu agitée 0,5 à 1,25 m, agitée 1,25 à 2,5 m, forte 2,5 à 4 m, très forte 4 à 6 m. L'OMM recommande plutôt d'afficher la hauteur en mètres. **[Vérifié, extrait]** ([NOAA NCEI](https://www.ncei.noaa.gov/access/world-ocean-database/CODES/s_17_wave_height.html))

### 2.4 Ce qu'on peut en tirer dans l'app **[Déduit]**

1. **« La mer pendant votre traversée »**. On prend la route dans le GTFS de Corsica Ferries, on place 3 à 5 points sur le tracé, et on récupère la hauteur des vagues à l'heure où le navire y passe. Affichage : « Mer agitée vers 2 h du matin, 1,8 m ». Le résultat est stocké avant l'embarquement, donc il marche hors ligne.
2. **À J-7, la prévision est peu fiable.** On affiche plutôt « la mer habituelle à cette date » avec ERA5 : par exemple, sur les 10 dernières années, la part des nuits de décembre avec plus de 2,5 m sur la route. La vraie prévision s'affiche à partir de J-3 dans l'app mobile.
3. **Lien avec le choix de cabine.** Si la mer prévue ou habituelle est agitée, on met en avant les cabines au centre du navire (section 3).
4. **Bandeau de vigilance** à partir du jeu Météo-France de data.corsica.
5. **Après le débarquement**, pour les piétons : le prochain train, car ou navette depuis le port d'arrivée (GTFS de data.corsica).

Chaque écran qui utilise une donnée ouverte affiche sa source. Cela coche le critère 9 du barème sans gadget.

---

## 3. Mal de mer et emplacement de la cabine

### 3.1 Ce que disent les sources

| Source | Ce qu'elle dit | Statut |
|---|---|---|
| **NHS** (service de santé britannique), page revue le 19/06/2023 | S'asseoir au milieu du bateau ; fixer un point stable comme l'horizon ; ne pas lire ni regarder d'écran | [Vérifié] ([lien](https://www.nhs.uk/conditions/motion-sickness/)) |
| **CDC Yellow Book 2026**, chapitre 7.6 (J. F. Golding), page du 23/04/2025 | Éviter les zones de mouvement maximal comme l'avant du navire. L'horizon protège un peu. S'allonger aide surtout parce qu'on bouge moins la tête. Rien sur la cabine | [Vérifié] ([lien](https://cdc.gov/yellow-book/hcp/travel-air-sea/motion-sickness.html)) |
| **CDC Yellow Book 2026**, sensibilité | Rare avant 2 ans ; **pic entre 7 et 12 ans** ; femmes un peu plus sensibles ; migraineux plus sensibles | [Vérifié] |
| **Vidal** (France), mis à jour le 24/11/2023 | Se placer au centre ; éviter de rester à l'intérieur, les espaces fermés favorisent les symptômes ; regarder au loin ; pas d'alcool | [Vérifié] ([lien](https://www.vidal.fr/maladies/estomac-intestins/mal-transports-cinetose/prevention.html)) |
| **CalMac** (compagnie de ferries écossaise) | Le centre du navire est plus confortable pour qui a le mal de mer | [Vérifié] ([lien](https://calmac.co.uk/faqs/on-the-ferry/seasick-on-board)) |
| **Lawther et Griffin**, *Ergonomics*, 1988 | 20 029 passagers de ferries, 114 traversées, 370 h de mesures : les vomissements augmentent avec l'**accélération verticale** | [Vérifié, extrait] ([lien](https://eprints.soton.ac.uk/410882/)) |
| **Lawther et Griffin**, *Aviation, Space and Environmental Medicine*, 1988 | Environ 7 % des passagers de ferries interrogés ont vomi | [Vérifié, extrait] ([lien](https://eprints.soton.ac.uk/413243/)) |
| **Guides de croisière** (Cruise Critic, Royal Caribbean Blog, site indépendant) | Cabine au centre et sur un pont bas pour les personnes sensibles. Les ponts hauts et l'arrière bougent ou vibrent plus | [Vérifié, extrait] |

### 3.2 Ce qu'on peut affirmer, et ce qu'on ne peut pas

- **Solide** : le centre du navire (dans la longueur) bouge moins que l'avant. Sources médicales et compagnie d'accord.
- **Raisonnable, mais pas dans les sources médicales** : un pont bas bouge moins qu'un pont haut. Cela vient des guides de croisière. La physique va dans ce sens : le roulis déplace davantage ce qui est loin de l'axe de rotation **[Déduit]**. Formulation prudente.
- **Contradiction à gérer** : une cabine basse et intérieure n'a pas d'horizon, et Vidal conseille de ne pas rester enfermé. Notre conseil sera donc double : dormir au centre (allongé, on bouge moins la tête), et la journée, aller sur le pont extérieur au centre, face à l'horizon.
- **Interdit** : promettre « pas de mal de mer ». Pas de conseil sur les médicaments : on renvoie vers un pharmacien.

### 3.3 Traduction en règles pour l'app **[Déduit]**

- Pastille « Mouvement ressenti : faible, moyen, plus fort », calculée à partir de la position de la cabine dans le plan :
  - tiers central de la longueur : faible ;
  - tiers avant : plus fort (cité par le CDC) ;
  - pont bas ou intermédiaire : un cran en dessous d'un pont haut.
- Texte sous la pastille : « Au centre du navire, on sent généralement moins les mouvements. » avec un lien « Pourquoi ? » vers les sources.
- Si une famille a des enfants de 7 à 12 ans, ou si la mer prévue est agitée, on met ce critère en tête.
- Le matin ou la nuit en mer : « Vous vous sentez mal ? Le pont extérieur le plus proche est à 1 min, au centre du navire. »

---

## 4. Les avis

### 4.1 Comment les sites spécialisés présentent les avis par cabine

VV Insider (avantages et inconvénients par cabine) et CruiseDeckPlans (ce qu'il y a au-dessus et en dessous) sont décrits dans [references-visuelles.md](references-visuelles.md), n° 13 et 14. En plus :

| Site | Présentation | Statut |
|---|---|---|
| **SeatGuru** (avions) | Chaque siège a une couleur : vert (bon), jaune (mitigé), rouge (à éviter). Au survol, la raison s'affiche (« plus de place pour les jambes »). Des avis et photos de voyageurs complètent. Données peu mises à jour depuis 2020 environ | [Vérifié, extrait] |
| **Cruise Critic** | Les avis sont classés par catégorie de cabine depuis l'onglet des plans de ponts. Des fils du forum listent les avis par numéro de cabine. Les avis de navire ont des notes par rubrique, dont la cabine | [Vérifié, extrait] |
| **CruiseMapper** | Avis de cabines pour 967 navires et 6 022 plans de cabines | [Vérifié, extrait] |
| **AeroLOPA** | Pas de couleur bon ou mauvais, mais un plan exact avec la position des hublots | [Vérifié, extrait] |

**Leçon [Déduit]** : la couleur avec sa raison en une ligne (modèle SeatGuru) est la présentation la plus rapide à lire. Nous n'avons pas d'avis par cabine : nos raisons seront **factuelles, tirées du plan** (près d'un escalier, sous le bar, à l'arrière, hublot). C'est plus honnête que des notes inventées.

### 4.2 Les avis publics sur Corsica Ferries

| Plateforme | Ce qu'on trouve | Statut |
|---|---|---|
| **Trustpilot** ([lien](https://fr.trustpilot.com/review/www.corsica-ferries.fr)) | **2,7/5, 560 avis**, dont 342 sur les 12 derniers mois. 47 % d'une étoile, 19 % de cinq étoiles. L'entreprise répond à environ 2 % des avis négatifs. Lu le 10/12/2026 | [Vérifié] |
| **Avis Vérifiés** | La page de corsica-ferries.fr est archivée (redirection vers l'annuaire). Les pages actives concernent Corsica Linea | [Déduit] |
| **eBuyClub** | 4/5 sur 179 avis | [Vérifié, extrait] |
| **Google** | Non consulté (pas d'accès automatique) | [Non trouvé] |
| **App Store et Google Play** | 2,8/5 et 2,5/5. Voir [app-corsica-ferries.md](app-corsica-ferries.md) | [Vérifié] |

**Ce que les avis Trustpilot reprochent** (avis publiés en 2026, paraphrasés) **[Vérifié]** :

- **Cabines** : propreté (poussière, salle de bain, lits mal faits), forte odeur dans la douche, cabine sans hublot très vieille, cabine très exiguë, cabine « luxe » décevante avec des photos jugées trompeuses.
- **Animaux** : poils de chien dans les couloirs et les espaces communs, plaintes de passagers sans animal.
- **Garages** : voitures garées si serrées qu'on sort mal de son véhicule ; garages mal signalés ; une personne se demande comment font les passagers à mobilité réduite.
- **Débarquement** : une heure d'attente dans le garage sans annonce ; trois heures d'attente au port sans information.
- **Orientation** : un avis d'octobre 2026 parle d'un manque d'information et de signalisation pour savoir où aller.

**Autres avis** (Direct Ferries, Custplace, de 2019 à 2026) **[Vérifié, extrait]** :

- une cabine à l'arrière du Pascal Lota avec vibrations et bruit d'hélice ;
- une ventilation plus bruyante que le moteur ;
- sur le Mega Smeralda, une signalétique « à améliorer ».

### 4.3 Ce que ça change **[Déduit]**

- Les plaintes portent sur la **qualité réelle** de la cabine (propreté, odeur) : notre app ne peut pas la régler. Mais elle peut **éviter les mauvaises surprises prévisibles** : bruit (arrière, sous un bar), absence de hublot, taille, voisinage des cabines chiens pour les personnes allergiques.
- Montrer **la vraie photo et la vraie surface par catégorie** répond à la plainte « photos trompeuses ».
- Le garage et le débarquement reviennent souvent : c'est le moment où le passager est perdu. Cela confirme la fonction principale de [SPEC.md](../../SPEC.md) (de la voiture à la cabine, et retour).

---

## 5. Les fonctions des autres : veille

Classées par thème. « Qui » est la compagnie ou le lieu. Les fonctions déjà décrites dans [references-visuelles.md](references-visuelles.md) et [app-corsica-ferries.md](app-corsica-ferries.md) ne sont pas répétées.

### 5.1 Choix de la place ou de la cabine

| Qui | Quoi | Source | Statut |
|---|---|---|---|
| Virgin Voyages | Pour les réservations depuis octobre 2025, on choisit sa **zone** de cabine sur le site. Pour une cabine précise, on passe par le service client | [FAQ](https://www.virginvoyages.com/faq/before-you-sail/choosing-your-cabin) | [Vérifié, extrait] |
| SeatGuru | Couleur et raison par siège, avis des voyageurs | [Wikipédia](https://en.wikipedia.org/wiki/SeatGuru) | [Vérifié, extrait] |
| Royal Caribbean, Celebrity, MSC | Plans de ponts dans l'app | [app-corsica-ferries.md](app-corsica-ferries.md) | [Vérifié] |

### 5.2 Repérage à bord

| Qui | Quoi | Source | Statut |
|---|---|---|---|
| Princess Cruises (OceanMedallion) | Plan interactif et itinéraire vers un lieu. **Retrouver ses proches sur le plan** (fonction « Shipmates », avec un médaillon porté). **Livraison là où l'on se trouve** (OceanNow) | [Princess](https://www.princess.com/ships-and-experience/princess-medallionclass), [Cruise Critic](https://www.cruisecritic.com/articles/princess-cruises-medallion) | [Vérifié, extrait] |
| MSC for Me | Plan interactif des ponts. D'après un avis, « Take Me There » guide à pied vers une activité réservée. Fonctionne sur le Wi-Fi du navire **sans forfait internet** | [App Store](https://apps.apple.com/app/id1221939391), [MSC](https://www.msccruisesusa.com/en-us/Discover-MSC/MSC-for-Me.aspx) | [Vérifié, extrait] |
| Royal Caribbean | App gratuite sur le Wi-Fi du bord, sans forfait. Aide au repérage | [Royal Caribbean](https://www.royalcaribbean.com/blog/5-ways-royal-caribbeans-app-changes-cruising) | [Vérifié, extrait] |
| Disney Cruise Line (Navigator) | Plan complet des ponts, programme du jour, réservation d'activités, **messagerie à bord** entre proches | [FAQ Disney](https://disneycruise.disney.go.com/faq/navigator-app/features/) | [Vérifié] |
| Aéroport de Schiphol | **Temps de marche jusqu'à la porte**, attente prévue au contrôle de sûreté, réservation d'un créneau de passage | [Schiphol](https://www.schiphol.nl/en/blog/when-do-i-need-to-be-where-at-schiphol), [prévision d'attente](https://schiphol.nl/en/innovation/blog/predicting-waiting-times-at-security) | [Vérifié, extrait] |
| Levi's Stadium | Itinéraire pas à pas jusqu'au siège, attente aux toilettes et aux buvettes, commande livrée au siège | [Ticketmaster](https://blog.ticketmaster.com/?p=38119) | [Vérifié, extrait] |
| NaviLens (métro de Barcelone, MTA de New York) | Codes couleur lisibles de loin et en biais (jusqu'à 160°), avec guidage sonore pour les personnes aveugles. Plus de 5 000 codes à New York. Le « 12 fois plus loin qu'un QR code » vient du fabricant | [MTA](https://www.mta.info/press-release/mta-pilots-smartphone-app-to-help-blind-and-low-vision-bus-riders), [Commission européenne](https://accessible-eu-centre.ec.europa.eu/navilens-smart-signage-system-inclusive-way-finding-spain_en) | [Vérifié, extrait] |

### 5.3 Embarquement et débarquement

| Qui | Quoi | Source | Statut |
|---|---|---|---|
| Virgin Voyages | **Choix d'une heure d'arrivée au terminal** dans l'app ; choix d'un **créneau de débarquement** ; itinéraire vers son point de rassemblement de sécurité dans l'app | [Embarquement](https://virginvoyages.com/embarkation-guide), [Débarquement](https://www.virginvoyages.com/faq/back-on-dry-land/disembarkation) | [Vérifié, extrait] |
| Royal Caribbean | Choix de l'heure d'arrivée à l'enregistrement. Suivi des bagages le jour de l'embarquement (annoncé en 2017) | [Royal Caribbean Blog](https://royalcaribbeanblog.com/2017/11/17/6-cool-features-coming-royal-caribbeans-new-smartphone-app) | [Vérifié, extrait] |
| Tallink (port de Tallinn) | « Smart Lane » : la caméra lit la plaque, la barrière s'ouvre pour les voitures déjà enregistrées (pilote en 2019). Enregistrement dans l'app de 24 h à 30 min avant | [Shippax](https://www.shippax.com/en/press-releases/tallink-pilots-smart-lane-for-passenger-vehicles-at-port-of-tallinn.aspx), [Tallink](https://en.tallink.com/self-check-in) | [Vérifié, extrait] |
| Baleària | Carte d'embarquement reçue 24 h avant ; le QR code ouvre la cabine ; WhatsApp gratuit à bord, même sans réseau mobile ; bornes de commande dans deux restaurants | [Ferryhopper, 26/01/2026](https://www.ferryhopper.com/fr/blog/ferry-news/balearia-smart-ship-ferries-services) | [Vérifié] |
| Viking Line | Téléphone comme clé de cabine sur le Viking Glory et le Viking XPRS ; cartes d'embarquement numériques ; connexion automatique au Wi-Fi du bord | [App Store](https://apps.apple.com/us/app/id954827314), [Cision](https://news.cision.com/viking-line-abp/r/viking-line-launches-digital-keys-for-cabin-doors,c3041136) | [Vérifié, extrait] |
| Hurtigruten | Annonce des aurores boréales dans la cabine, de jour comme de nuit ; le passager peut la couper | [Hurtigruten](https://www.hurtigruten.com/en/deals/northern-lights-promise) | [Vérifié, extrait] |
| Wightlink | Avant l'arrivée, le commandant demande à l'oral de rejoindre les véhicules ; l'équipage aide à retrouver sa voiture | [Wightlink](https://wightlink.co.uk/travel-advice/travelling-by-car) | [Vérifié, extrait] |
| Stena Line | Nouvelle app « My Trips » (annoncée pour décembre 2025) : suivi du ferry, heure d'arrivée estimée, **navigation dans le port**, horaires des services à bord | [Stena Line](https://www.stenaline.co.uk/stena-line-app), [Shippax](https://www.shippax.com/en/news/stena-line-launches-new-booking-app-to-improve-customer-experience.aspx) | [Vérifié] et [Vérifié, extrait] |

### 5.4 Le véhicule au garage

| Qui | Quoi | Statut |
|---|---|---|
| Corsica Ferries | « Parking Memo », QR codes au garage (voir [entreprise-et-charte.md](entreprise-et-charte.md)) | [Vérifié] |
| DFDS | Pas de fonction « retrouver ma voiture » dans l'app ; ce sont les agents de chargement qui guident ([DFDS](https://www.dfds.com/en-gb/dfds-passenger-app)) | [Vérifié, extrait] |
| Toutes compagnies étudiées | **Une notification dans l'app quand son pont garage est appelé** | [Non trouvé] |
| Toutes compagnies étudiées | Le temps de marche entre la cabine et la voiture | [Non trouvé] |

### 5.5 Animaux

| Qui | Quoi | Source | Statut |
|---|---|---|---|
| Stena Line (Stena Superfast, Belfast-Cairnryan) | **Salon pour animaux** au pont 7 : code d'accès donné à l'enregistrement, 30 places assises pour les maîtres, eau, zone extérieure pour promener les chiens. 10 animaux au plus, 2 par réservation | [Stena Line](https://www.stenaline.co.uk/guides/superfast-pet-lounge) | [Vérifié] |
| P&O Ferries (Douvres-Calais) | Salon pour animaux, réservé aux passagers avec chien et véhicule | [P&O](https://poferries.com/en/routes/dover-to-calais/onboard/pet-lounge) | [Vérifié, extrait] |
| Baleària | **Surveiller son animal au chenil depuis son smartphone** par vidéo | [Ferryhopper](https://www.ferryhopper.com/fr/blog/ferry-news/balearia-smart-ship-ferries-services) | [Vérifié] |
| GNV | Cabines pour animaux en nombre limité, 2 animaux au plus. Depuis l'été 2026, animaux admis dans des zones des restaurants et des boutiques | [GNV](https://www.gnv.it/en/on-board/accomodations/cabine-amici-a-4-zampe) | [Vérifié, extrait] |
| DFDS | Cabines pour animaux, jusqu'à 2 chiens moyens sur Newcastle-Amsterdam | [DFDS](https://www.dfds.com/en-gb/passenger-ferries/onboard/newcastle-amsterdam/sleeping/pet-friendly-cabins) | [Vérifié, extrait] |
| Brittany Ferries | Selon le navire : cabine pour animaux, chenil ou véhicule ; zones de promenade, animal en laisse et muselé. Sources divergentes sur les navires équipés | [PetTravel](https://www.pettravel.com/information/pet-travel-by-sea/brittany-ferries-pet-policy/) | [Vérifié, extrait] |

### 5.6 Familles

| Qui | Quoi | Source | Statut |
|---|---|---|---|
| Royal Caribbean | « Find My Kid » : localiser son enfant de 3 à 12 ans inscrit au club enfants, avec un bracelet payant ; partage possible avec un autre parent | [AOL, reprise de presse](https://www.aol.com/royal-caribbean-gives-parents-peace-162600122.html) | [Vérifié, extrait] |
| Disney Cruise Line | Inscription des enfants aux clubs lors de l'enregistrement en ligne. Messagerie à bord encadrée pour les enfants | [App Store](https://apps.apple.com/app/id671153791) | [Vérifié, extrait] |
| Princess Cruises | Retrouver ses proches sur le plan du navire | Voir 5.2 | [Vérifié, extrait] |

### 5.7 Accessibilité

| Qui | Quoi | Source | Statut |
|---|---|---|---|
| Irish Ferries, P&O, Stena Line, DFDS | **Cordon tournesol** (handicaps invisibles) : l'équipage repère discrètement qui peut avoir besoin d'aide. Irish Ferries : toute la flotte ; Stena : certaines lignes | [Irish Ferries](https://www.irishferries.com/sunflowerlanyard), [DFDS](https://www.dfds.com/en-gb/passenger-ferries/passenger-information/sunflower-scheme), [Stena](https://www.stenaline.co.uk/guides/accessible-travel/planning-your-journey) | [Vérifié, extrait] |
| Port de Bastia | Point d'assistance PMR, demande 48 h avant, bandes podotactiles, annonces en trois langues | Section 1.5 | [Vérifié] |
| NaviLens | Codes lisibles de loin, guidage sonore | Section 5.2 | [Vérifié, extrait] |

### 5.8 Chez qui nous n'avons rien trouvé d'original

- **Grimaldi** : app de réservation (« My Grimaldi ») ; sur certaines lignes, clé de cabine à retirer à bord ou à une borne. Pas de plan dans l'app. **[Non trouvé]**
- **Color Line** : commande de boissons dans l'app ; pas de clé numérique trouvée. **[Non trouvé]**
- **Irish Ferries** : réservation, informations en temps réel. Pas de plan ni de carte d'embarquement trouvés dans l'app actuelle. **[Non trouvé]**
- **P&O Ferries** : seule l'app fret est apparue. **[Non trouvé]**
- **Celebrity, Tallink Silja** : rien de neuf par rapport à [app-corsica-ferries.md](app-corsica-ferries.md).

---

## Idées pour notre projet

Classées d'abord par valeur pour le passager, puis par faisabilité en deux jours. ★★★ = forte. Toutes s'appuient sur les plans du navire, déjà au cœur du projet. **[Déduit]**

| # | Idée | Pour qui | Inspiration | Valeur | Faisable en 2 j | Données |
|---|---|---|---|---|---|---|
| 1 | **Pastille « Mouvement ressenti »** sur chaque cabine (centre ou avant, pont bas ou haut) avec la raison en une ligne et les sources | Personnes sensibles, familles avec des enfants de 7 à 12 ans | NHS, CDC, Vidal, CalMac, Lawther et Griffin ; présentation à la SeatGuru | ★★★ | ★★★ | Position des cabines dans le plan |
| 2 | **Fiche cabine « plus et moins » factuelle** : près de l'escalier de votre garage, sous le bar, à l'arrière (vibrations), sans hublot, loin des cabines chiens (allergies). Code vert, orange, rouge | Tous | SeatGuru, VV Insider ; plaintes Trustpilot | ★★★ | ★★★ | Plan, lieux à bord |
| 3 | **Temps de marche et nombre d'étages** entre la cabine, la voiture, le restaurant et le pont extérieur (« 2 min, 1 étage, ascenseur possible ») | Familles chargées, seniors, PMR | Schiphol (temps jusqu'à la porte) | ★★★ | ★★★ | Graphe du navire, déjà prévu pour l'itinéraire |
| 4 | **Itinéraire sans marches** et rappel de l'assistance PMR (à demander 48 h avant, point d'accueil du port) | PMR, poussettes | Port de Bastia, règlement UE 1177/2010, cordon tournesol | ★★★ | ★★ | Ascenseurs et rampes dans le graphe |
| 5 | **Mode lisible** : gros texte, fort contraste, un seul choix par écran, et un bouton « Où trouver l'équipage ? » qui montre la réception sur le plan | 70 ans et plus (70 % ont un smartphone, 8 % se disent à l'aise partout) | Baromètre du numérique 2025 et 2026 | ★★★ | ★★★ | Aucune nouvelle donnée |
| 6 | **« Votre pont garage est appelé »** : notification et chemin cabine → voiture le matin, avec l'heure à laquelle libérer la cabine | Les 80 % qui viennent en voiture | Annonce orale de Wightlink, annonce en cabine d'Hurtigruten. Aucune app de ferry trouvée ne le fait | ★★★ | ★★ (notification simulée par l'app hôte) | Pont garage du passager, heure d'arrivée du GTFS |
| 7 | **« La mer pendant votre traversée »** : mer habituelle à cette date au check-in (ERA5), prévision le long de la route à bord (Open-Meteo), en lien avec la pastille n° 1 | Tous, surtout les personnes sensibles | Open-Meteo Marine et GTFS de Corsica Ferries (open data) | ★★ | ★★★ | API testée le 10/12/2026 ; mise en cache avant le départ |
| 8 | **Mode chien** : cabines chien, chemin vers la Zone Hygiène Animaux, règles en trois lignes (laisse, muselière, pas d'animal dans la voiture) | 29 % des Français ont un chien | Salon pour animaux de Stena, règles Corsica Ferries | ★★ | ★★★ | Plan (cabines chien, zone hygiène) |
| 9 | **Cabines voisines** : si la réservation compte deux cabines ou plus, proposer des cabines côte à côte ou face à face | Familles (41 % des touristes) | Aucune source vérifiée, notre idée | ★★ | ★★★ | Plan, API mock (nombre de cabines) |
| 10 | **Point de rendez-vous partagé** : « Retrouvons-nous au bar, pont 8 » envoyé par lien ou QR code, ouvert sur le plan embarqué | Familles, groupes d'amis | Messagerie de Disney, « Shipmates » de Princess, sans localisation continue | ★★ | ★★ | Plan ; lien profond dans l'app hôte |
| 11 | **Point de rassemblement de sécurité** affiché depuis sa cabine | Tous | Virgin Voyages | ★★ | ★★ si le plan le contient | Plan (à vérifier dans le CSV) |
| 12 | **Après le débarquement** : prochain train, car ou navette depuis le port d'arrivée | Passagers à pied | GTFS de data.corsica | ★ | ★★ | Open data |

**À garder pour le pitch, sans les coder** :

- **Localiser ses enfants à bord** (Royal Caribbean, Princess) : il faut un bracelet ou des balises, ce qui est hors périmètre de [SPEC.md](../../SPEC.md). La question du RGPD se pose aussi.
- **Créneau d'arrivée au port et lecture des plaques** (Virgin Voyages, Schiphol, Tallink) : cela touche à l'organisation du port. C'est une extension possible, à présenter comme telle.
- **Codes NaviLens à côté des QR codes « SCAN & GO »** : solution propriétaire. On peut la recommander pour l'accessibilité.
- **Livraison là où l'on se trouve** (Princess) : demande une organisation de l'équipage.
- **Vidéo de son animal au chenil** (Baleària) : sans objet, Corsica Ferries n'a pas de chenil.

**Phrases chiffrées pour le pitch** (chacune sourcée plus haut) :

- « 8 passagers sur 10 qui arrivent en bateau viennent avec leur voiture. » (Insee et ATC, 2017)
- « Depuis le continent français, 3 traversées sur 4 se font de nuit. » (notre calcul sur le GTFS 2026 de Corsica Ferries)
- « 4 touristes sur 10 voyagent en famille, 6 sur 10 pendant les vacances scolaires. » (Insee et ATC, 2017)
- « Plus d’un Français sur cinq a 65 ans ou plus, et 3 personnes de 70 ans ou plus sur 10 n'ont pas de smartphone. » (Insee 2026, Crédoc 2024)
- « Les sources médicales disent la même chose : le centre du navire bouge moins. » (NHS, CDC, Vidal)

---

## Sources

**Statistiques**
- Insee, *Dossier Corse n° 10*, juillet 2018, enquête Flux touristiques 2017 de l'ATC : https://insee.fr/fr/statistiques/3587358 et https://insee.fr/fr/statistiques/fichier/3587313/co_ind_10_synthese.pdf
- Corse Net Infos, 30/05/2026, bilan ORTC 2025 : https://www.corsenetinfos.corsica/Transports-plus-de-85-millions-de-passagers-ont-transite-par-la-Corse-en-2025_a90890.html
- Insee Première n° 2087, bilan démographique 2025 : https://www.insee.fr/fr/statistiques/8719824
- DREES, *Le handicap en chiffres*, édition 2024 (site en 503 le 10/12/2026) : https://drees.solidarites-sante.gouv.fr/publications-communique-de-presse-documents-de-reference/panoramas-de-la-drees/241128_Panorama_Handicap2024
- DREES, fiches 3.1 et 3.3 : https://www.drees.solidarites-sante.gouv.fr/sites/default/files/2025-01/Fiche%203.1%20-%20Limitations%20et%20handicap.pdf et https://drees.solidarites-sante.gouv.fr/sites/default/files/2025-01/Fiche%203.3%20-%20Personnes%20%C3%A2g%C3%A9es%20et%20handicap.pdf
- Crédoc, Baromètre du numérique 2025, rapport : https://www.vie-publique.fr/files/rapport/pdf/302006.pdf
- Arcep, Baromètre du numérique 2026, infographie : https://www.arcep.fr/uploads/tx_gspublication/barometre-du-numerique-edition-2026_INFOGRAPHIE.pdf
- FACCO-Odoxa 2025 : https://www.facco.fr/wp-content/uploads/2025/06/2025-06-facco-chiffres-odoxa.pdf
- Port de Bastia, droits des passagers PMR : https://bastia-port.cci.corsica/wp-content/uploads/sites/6/2026/07/droits-des-passagers-handicapes-ou-a-mobilite-reduite.pdf

**Open data**
- Corsica Ferries, programme des rotations (GTFS) : https://www.data.gouv.fr/datasets/programme-des-rotations-corsica-ferries/
- data.corsica (API Data Fair) : https://data.corsica/data-fair/api/v1/datasets
- Via Mare : https://transport.data.gouv.fr/datasets/lignes-maritimes-de-corse-du-sud-de-la-collectivite-de-corse
- Open-Meteo Marine : https://open-meteo.com/en/docs/marine-weather-api, https://open-meteo.com/en/licence, https://open-meteo.com/en/pricing
- Copernicus Marine, vagues en Méditerranée : https://data.marine.copernicus.eu/product/MEDSEA_ANALYSISFORECAST_WAV_006_017/description
- Météo-France, API vagues : https://www.data.gouv.fr/dataservices/api-modele-de-vague-et-surcote

**Mal de mer**
- NHS : https://www.nhs.uk/conditions/motion-sickness/
- CDC Yellow Book 2026 : https://cdc.gov/yellow-book/hcp/travel-air-sea/motion-sickness.html
- Vidal : https://www.vidal.fr/maladies/estomac-intestins/mal-transports-cinetose/prevention.html
- CalMac : https://calmac.co.uk/faqs/on-the-ferry/seasick-on-board
- Lawther et Griffin, 1988 : https://eprints.soton.ac.uk/410882/ et https://eprints.soton.ac.uk/413243/

**Avis**
- Trustpilot, Corsica Ferries : https://fr.trustpilot.com/review/www.corsica-ferries.fr
- eBuyClub : https://www.ebuyclub.com/avis/corsica-ferries-1024
- Direct Ferries, Mega Smeralda : https://www.directferries.fr/corsica_ferries_mega_smeralda.htm

**Fonctions** : liens dans les tableaux de la section 5.

**Non accessibles** : PDF de l'ORTC (403), site de la DREES (503), Cruise Critic (403), pages Southampton (403), site Baleària (403).
