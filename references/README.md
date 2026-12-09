# Références visuelles : flotte Corsica Ferries

Collecte du 29/11/2026 pour le prototype « choisir et trouver sa cabine ». Elle comprend 161 images (85 Mo) et 4 fiches de modèles 3D.

## Ce qu'il faut retenir

1. **Corsica Ferries ne publie aucun plan de pont** sur son site (pages Flotte et Cabines vérifiées). Les plans ci-dessous viennent de brochures scannées, de panneaux photographiés à bord et d'un plan technique de chantier.
2. **Le choix de l'emplacement de la cabine existe déjà** : « Lors du check-in, soit 7 jours avant le départ, vous pouvez choisir l'emplacement de votre cabine » (page officielle Cabines). Notre fonctionnalité 3D s'insère donc dans un parcours qui existe, ce qui est un argument pour le jury.
3. **La compagnie reconnaît elle-même le problème de localisation** : ses brochures portent un autocollant rouge « Rappelez-vous de l'emplacement de votre voiture ». Le panneau 2023 du Mega Victoria code les garages par **couleur et pictogramme d'animal** (crabe, pieuvre, hippocampe, étoile de mer, poisson). Le guidage doit donc fonctionner dans les deux sens : du garage à la cabine, et de la cabine à la voiture à l'arrivée.
4. **La numérotation des cabines suit une logique exploitable** : le premier chiffre est le pont (5xxx sur le pont 5, 6xxx sur le pont 6), et les plages paires et impaires correspondent souvent aux deux bords (exemple Mega Express : 5001-5083 d'un côté, 5002-5084 de l'autre). On peut donc **calculer un itinéraire à partir du seul numéro de cabine**.
5. **Les panneaux à bord affichent déjà « Vous êtes ici »** (point rouge sur les plans du Mega Express Four et du Mega Victoria). Notre QR code de palier reprend ce principe en version numérique.
6. **Hauteurs réelles des ponts** (plan technique Mega Express, 2001, mesurées depuis la ligne de base) : pont 5 à 14,90 m, pont 6 à 17,60 m, pont 7 à 20,40 m, pont 8 à 23,60 m. Cela fait environ 2,7 à 3,2 m par pont, une valeur à utiliser pour l'extrusion 3D.
7. **Deux navires actuels de la flotte existent en 3D sous licence CC BY** (modèles de l'époque Viking Line, livrée rouge à repeindre en jaune) : Mega Regina (ex-Mariella) et Mega Victoria (ex-Amorella).

## Comparatif : quel navire pour le prototype ?

| Navire | Plans | Photos libres | Modèle 3D | Remarque |
|---|---|---|---|---|
| **Mega Victoria** (ex-Amorella, 1988) | Panneau officiel **2023**, 10 ponts, plages de cabines lisibles | 17 intérieures 2023 (coursives des ponts 5 et 6, réception, promenade) | **Oui, CC BY** | Tout est récent et cohérent. Le plan est une photo prise de biais, à redresser. |
| **Mega Express / Mega Express Two** (2001) | Brochures 2007 et 2010 très nettes, **plan technique 2001 avec cotes** | 46 extérieures (profil, proue, poupe, vues aériennes) | Non | Les plans les plus propres, mais anciens (le navire a pu être rénové). |
| Mega Express Three (2001) | Brochure (photo) et plan 2004 | Dans Commons, non téléchargées | Non | Navire jumeau du Moby Tommy |
| Mega Express Four (1995) | Panneau à bord (2 versions) | Non | Non | Panneau « Vous êtes ici » |
| Mega Smeralda (1985) | Plans 2008 et 2018 | 7 intérieures | Non | |
| Pascal Lota (2008) | **Aucun plan trouvé** | 33 photos (cabine extérieure, coursives des ponts 6 et 7, réception, garage) | Non | Meilleures photos de cabine et de coursive |
| Corsica Victoria / Sardinia Regina | Brochure très nette, plan 2004 | Non | Non | Corsica Victoria n'est peut-être plus dans la flotte (à vérifier) |

## Contenu des dossiers

### `01-officiel-cabines/` (© Corsica Ferries, usage interne uniquement)
14 photos officielles de cabines : interne 4 lits (`HO4`), externe 4 lits (`CC4`), luxe (`LUX`). Le fichier `page-cabines-officielle.md` reprend les textes et les points clés de la page Cabines et de la page Flotte.

### `02-plans-ponts/` (© ayants droit, usage interne : référence et calque uniquement, à ne pas republier)
| Fichier | Contenu | Source |
|---|---|---|
| `mega-express-et-two_plan-ponts_nea-40679.jpg` | Brochure Mega Express et Two, 1644×2319 | [Navi e Armatori](https://www.naviearmatori.net/fra/foto-40679-4.html) |
| `mega-express-et-two_general-arrangement-2001_hhv.jpg` | **Plan technique de chantier** avec hauteurs et couples | [hhvferry](https://hhvferry.com/deckplans.htm) |
| `mega-express-et-two_plan-2007_hhv.jpg`, `..._plan-2010_hhv.jpg` | Brochures 2007 et 2010 | hhvferry |
| `mega-express-three_plan-ponts_photo-bord_nea-8662.jpg` | Brochure Mega Express Three (photo) | [NeA](https://www.naviearmatori.net/fra/foto-8662-4.html) |
| `mega-express-three_plan-2004_hhv.jpg`, `mega-express-three_profil_nea-101897.jpg` | Plan 2004, profil | hhvferry, [NeA](https://www.naviearmatori.net/fra/foto-101897-4.html) |
| `mega-express-four_plan-ponts_photo-bord_nea-131372.jpg`, `..._plan-2013_photo_hhv.jpg` | Panneau à bord, « Vous êtes ici » | [NeA](https://www.naviearmatori.net/fra/foto-131372-4.html), hhvferry |
| `mega-express-five_plan-2009_photo_hhv.jpg` | Panneau à bord | hhvferry |
| `mega-victoria_plan-2023_photo_hhv.jpg` | **Panneau officiel 2023**, tous les ponts | hhvferry |
| `mega-andrea_plan-2016_photo_hhv.jpg` | Panneau 2016 | hhvferry |
| `mega-smeralda_plan-2008_photo_hhv.jpg`, `mega-smeralda_plan-2018_hhv.png` | Plans 2008 et 2018 | hhvferry |
| `corsica-victoria-sardinia-regina_plan-ponts_nea-8551.jpg`, `..._plan-2004_hhv.jpg` | Brochure très nette avec plages de cabines | [NeA](https://www.naviearmatori.net/fra/foto-8551-4.html), hhvferry |
| `sardinia-vera_plan-2003_hhv.jpg` | Plan 2003 | hhvferry |
| `corsica-express-three_plan-evacuation-2018_hhv.jpg`, `mega-jet_plan-evacuation-2015_hhv.jpg` | **Plans d'évacuation** : pictogrammes officiels, points de rassemblement, issues | hhvferry |

### `03-photos-commons/` (licences libres, attribution obligatoire, voir `CREDITS.csv`)
103 photos de Wikimedia Commons, en 1600 px de large au maximum, avec auteur et licence pour chacune (CC BY-SA 4.0 en majorité, CC BY 3.0, CC BY 2.0, domaine public).
- `mega-express-ship-2001/`, `mega-express-two-ship-2001/` : extérieurs (profil, proue de trois quarts, poupe avec rampe, vues aériennes de Nice, Toulon et Bastia)
- `pascal-lota-ship-2008/` et `interior-of-pascal-lota-ship-2008/` : cabine extérieure standard du pont 6, coursives des ponts 6 et 7 (plaques de numéros visibles), réception, vue du garage du pont 5, salons
- `interior-of-mega-victoria-ship-1988/` : coursives des ponts 5 et 6 (2023), réception, promenade, restaurants
- `interior-of-mega-smeralda-ship-1985/` : coursive du pont 6, hall principal

Ces quatre photos n'ont pas pu être téléchargées (originaux trop lourds) : Bastia Hafen, Mega Express Two Bastia 2025, Korsika Faehre, Pascal Lota La Spezia.

### `04-modeles-3d/` (aperçus et métadonnées ; les modèles eux-mêmes ne sont pas encore téléchargés)
| Modèle | Navire aujourd'hui | Polygones | Licence | Lien |
|---|---|---|---|---|
| Viking Line M/S Mariella (1985) (2015) | **Mega Regina** | 54 k faces | CC BY (FHA_studios) | <https://sketchfab.com/3d-models/3e81f235774046dabc681122bb24cea2> |
| Viking Line M/S Mariella (1985) (1995) | Mega Regina | 61 k | CC BY | <https://sketchfab.com/3d-models/79d501a62ebc4a8283c20eeccdfcec98> |
| Viking Line M/S Amorella (1988)(2013) | **Mega Victoria** | 78 k | CC BY | <https://sketchfab.com/3d-models/959c91a1c1434d2c9f01c422689d0bd6> |
| Viking Line M/S Amorella (1988) | Mega Victoria | 76 k | CC BY | <https://sketchfab.com/3d-models/ec6d786330374d368cd631aaebd8731e> |

**À faire** : le téléchargement (glTF) nécessite un compte Sketchfab. Il faut se connecter puis cliquer sur « Download 3D Model ». Crédit à mentionner : « FHA_studios, CC BY 4.0 ».

## Pistes non explorées
- Photos TripAdvisor de passagers (panneaux de ponts, cabines) : nombreuses, mais droits réservés.
- Maquette papier 1/1250 du Mega Express ([EcardModels](https://ecardmodels.com/product/1-1250-ferry-mega-express-and-mega-express-ii-paper-model/)) : vues de profil et de dessus à l'échelle, payante.
- Groupe Facebook « Le plan du Mega Serena » : non consulté.
- Plans des navires jumeaux du Mega Express Three (Moby Tommy, Zeus Palace) sur les sites de Moby et de Minoan.
- Plans à jour à demander directement aux mentors de Corsica Ferries le jour J : c'est la meilleure source possible.
