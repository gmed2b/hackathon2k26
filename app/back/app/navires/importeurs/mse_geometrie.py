"""Géométrie saisie pour l'import du Mega Serena (MSE), dans le repère du plan général.

Repère : x en mètres depuis le couple 0 (perpendiculaire arrière), positif vers l'avant ; y vers bâbord ;
z vers le haut. C'est le repère de `design/modele-3d/donnees/*.json` (plan général découpé à 18,93 px/m,
« y vers bâbord (haut du plan) »).

Tout ce qui est ici a été posé à la main en lisant le plan général (Forship / Tekno Consulting, plan 26-000-001,
rév. 1 du 11/12/2025) superposé aux calques `design/modele-3d/textures/plan-pont-N.jpg`, avec une grille en
mètres. Précision visée : ±0,3 m sur les coursives, ±1 m sur les espaces publics. Chaque élément porte donc
`source.methode = "saisie"` (relevé sur le plan) ou `"estimee"` (rien sur le plan : ponts garage, noyaux
supposés verticaux) et `verifie: false`.

Un rectangle s'écrit (x0, x1, y0, y1).
"""

from __future__ import annotations

# --------------------------------------------------------------------------------------------------
# Ponts modélisés. Les ponts 1, 2 et 4 n'ont ni plan ni accès passagers connu (le 4 n'est desservi par
# aucun escalier de couleur), le 12 est une aire de treuillage : ils ne sont pas modélisés.
PONTS = [3, 5, 6, 7, 8, 9, 10, 11]
PONTS_GA = [6, 7, 8, 9, 10, 11]            # ponts dessinés sur le plan général
PONTS_GARAGE = [3, 5, 6]

# Altitudes des ponts 3 et 5 : absentes de ponts.json (non cotées sur le plan). Valeurs lues sur les
# étiquettes du profil par le modèle 3D (design/modele-3d/README.md, « Ce qui est reconstruit »).
ALTITUDES_ESTIMEES = {3: 8.8, 5: 14.0}

# Emprise des garages des ponts 3 et 5 (non dessinés) : celle du garage du pont 6 lue sur le plan
# général (semantique-pont-6.json, « Garage pont 6 »), prolongée vers l'arrière. Estimation.
GARAGE_ESTIME = {3: (-6.0, 148.0, -13.5, 13.5), 5: (-6.0, 148.0, -13.5, 13.5), 6: (-0.7, 146.7, -13.5, 13.5)}

# --------------------------------------------------------------------------------------------------
# Noyaux verticaux (un par couleur de signalétique, liaisons.json). Boîtes relevées au pont 7 (cage
# d'escalier et gaine d'ascenseur du plan général) et supposées identiques aux autres ponts : la gaine
# est verticale (vérifié aux ponts 7, 8 et 11 pour celle du milieu, liaisons.json), l'escalier peut
# varier d'un pont à l'autre. SURCHARGES : ponts où le plan montre l'escalier ailleurs.
NOYAUX = {
    "vert": {"zone": "arriere", "escalier": "escalier-vert", "ascenseur": "ascenseur-arriere",
             "boites": {"escalier": (21.0, 24.1, 4.65, 8.2), "ascenseur": (27.35, 30.05, -1.55, 1.65)}},
    "rouge": {"zone": "milieu", "escalier": "escalier-rouge", "ascenseur": "ascenseur-milieu",
              "boites": {"escalier": (72.6, 75.6, -1.55, 1.6), "ascenseur": (70.0, 72.6, -1.55, 1.6)}},
    "bleu": {"zone": "avant", "escalier": "escalier-bleu", "ascenseur": "ascenseur-avant",
             "boites": {"escalier": (104.3, 107.3, -1.5, 1.6), "ascenseur": (110.1, 114.6, -1.52, 1.58)}},
}
SURCHARGES_NOYAUX = {
    (11, "rouge", "escalier"): (63.6, 66.6, 2.0, 6.2),   # pont 11 : volées à bâbord de la gaine
}

# --------------------------------------------------------------------------------------------------
# Halls d'escalier : régions orange vectorisées du plan général (plan-pont-N.json, id de région), plus
# des boîtes saisies quand la région ne couvre pas tout le hall (coupée par une cloison vitrée, un
# escalier dessiné en noir…). Clé : (pont, noyau).
HALLS = {
    (7, "vert"): {"regions": [49], "boites": []},
    (7, "rouge"): {"regions": [8], "boites": []},
    (7, "bleu"): {"regions": [62, 170], "boites": []},
    (8, "vert"): {"regions": [7], "boites": [(24.2, 32.4, 4.4, 9.0)]},
    (8, "rouge"): {"regions": [8], "boites": []},
    # La région 90 englobe aussi les cabines 8115-8118 et 8256-8258 : on saisit le hall (teinte orange du plan).
    (8, "bleu"): {"regions": [], "boites": [(106.3, 110.5, 4.0, 8.3), (104.2, 110.3, -4.4, 4.0), (105.8, 108.4, -8.3, -4.4)]},
    (9, "vert"): {"regions": [12], "boites": []},
    (9, "rouge"): {"regions": [8], "boites": []},
    (9, "bleu"): {"regions": [31, 30], "boites": []},
    (10, "vert"): {"regions": [20], "boites": []},
    (10, "rouge"): {"regions": [29], "boites": []},
    (10, "bleu"): {"regions": [28], "boites": []},
    (11, "rouge"): {"regions": [50], "boites": [(63.0, 73.4, -1.3, 8.6)]},
}

# --------------------------------------------------------------------------------------------------
# Coursives (rectangles saisis sur le plan général). Les tronçons qui se recouvrent sont découpés à
# l'import ; deux tronçons qui se touchent sont reliés par un passage.
COURSIVES = {
    7: [
        ("babord-arriere", (-6.6, 62.3, 8.35, 9.6)),
        ("axiale-arriere", (-6.6, 23.4, -0.6, 0.6)),
        ("tribord-arriere", (-6.6, 62.3, -9.65, -8.4)),
        ("transversale-hall-arriere", (24.6, 26.0, -8.4, -0.5)),
        ("passage-service-30", (29.7, 30.9, -8.4, -1.55)),
        ("babord-centrale-arriere", (36.0, 62.3, 1.8, 4.45)),
        ("transversale-44", (44.2, 45.3, -8.4, 1.8)),
        ("babord-avant", (75.0, 139.0, 8.3, 9.6)),
        ("babord-centrale-avant", (77.6, 104.3, 2.0, 4.5)),
        ("tribord-avant", (77.6, 139.0, -9.65, -8.3)),
        ("transversale-83", (83.0, 84.2, -8.3, 2.0)),
        ("transversale-91", (90.5, 91.7, -8.3, 2.0)),
        ("transversale-100", (99.3, 100.3, -8.3, 2.0)),
        ("degagement-ascenseurs-avant", (112.6, 116.0, 1.65, 2.95)),
        ("degagement-avant", (116.0, 118.5, -4.6, 2.8)),
        ("axiale-avant", (118.5, 137.7, -0.7, 0.7)),
        ("transversale-avant", (137.7, 138.9, -9.65, 9.6)),
    ],
    8: [
        ("babord-arriere", (-5.85, 20.65, 8.4, 9.6)),
        ("axiale-arriere", (-6.65, 24.66, -0.65, 0.65)),
        ("tribord-arriere", (-5.85, 24.66, -9.6, -8.4)),
        ("transversale-hall-arriere", (24.66, 27.45, -9.6, 4.62)),
        ("allee-boutique", (32.4, 58.5, 10.1, 13.7)),
        ("babord", (70.7, 137.7, 8.2, 9.65)),
        ("babord-centrale", (72.1, 104.2, 2.0, 4.5)),
        ("tribord", (62.4, 137.7, -9.65, -8.27)),
        ("sas-tribord-hall-milieu", (63.6, 67.1, -8.27, -4.4)),
        ("transversale-82", (82.2, 83.0, -8.27, 2.0)),
        ("transversale-91", (90.72, 91.63, -8.27, 2.0)),
        ("transversale-100", (99.3, 100.28, -8.27, 2.0)),
        ("degagement-ascenseurs-avant", (113.6, 118.6, -0.8, 2.9)),
        ("axiale-avant", (118.55, 137.7, -0.74, 0.72)),
        ("transversale-avant", (137.7, 138.9, -9.65, 9.65)),
    ],
    11: [
        ("babord", (69.0, 98.4, 7.2, 8.5)),
        # coursives relevées sur le plan (régions blanches 118-120 et 162 de plan-pont-11.json)
        ("axiale", (73.4, 90.0, -2.6, -1.3)),
        ("tribord", (70.0, 98.6, -7.9, -6.2)),
        ("transversale-hall", (72.2, 73.4, -6.2, -1.3)),
    ],
}

# --------------------------------------------------------------------------------------------------
# Espaces publics : (clé, type, nom, rectangle, libellé lu sur le plan général). Les noms propres viennent
# de lieux.json (légende du panneau de bord) quand le lieu y figure, sinon du libellé du plan.
ESPACES = {
    7: [
        ("pont-exterieur-arriere", "pont-exterieur", "Pont extérieur arrière", (-10.6, -6.6, -14.0, 14.0), "pont découvert en U à la poupe"),
    ],
    8: [
        ("pont-exterieur-arriere", "pont-exterieur", "Pont extérieur arrière", (-11.25, -5.85, -14.2, 14.2), "pont découvert à la poupe"),
        ("boutique", "boutique", "Boutique", (37.4, 58.5, 2.0, 10.1), "SHOP"),
    ],
    9: [
        ("pont-exterieur-arriere", "pont-exterieur", "Pont extérieur arrière", (-10.6, -4.6, -13.8, 13.8), "pont découvert à la poupe"),
        ("yellows", "self", "Yellow's", (-4.6, 21.0, -13.6, 13.8), "YELLOW'S"),
        ("riviera-lounge", "bar", "Riviera Lounge", (31.0, 60.0, 9.2, 13.8), "RIVIERA LOUNGE BAR"),
        ("main-street-burger", "restaurant", "Main Street Burger", (70.6, 99.5, 0.0, 13.6), "GUESTS MAIN STREET"),
        ("dolce-vita", "restaurant", "Dolce Vita", (70.6, 99.8, -13.5, 0.0), "DOLCE VITA À LA CARTE RESTAURANT"),
        ("dolce-vita-lounge", "salon", "Dolce Vita Lounge", (99.8, 113.0, -13.5, -5.8), "DOLCE VITA LOUNGE"),
        ("sweet-cafe", "bar", "Sweet Café", (112.4, 137.4, 0.2, 7.7), "SWEET CAFÉ & LOUNGE"),
        ("kids-room", "espace-enfants", "Salle de jeux vidéo", (112.4, 121.0, 7.7, 13.7), "KIDS ROOM"),
        ("family-room", "espace-enfants", "Salle de jeux enfants", (121.0, 129.4, 7.7, 13.7), "FAMILY ROOM"),
        ("fauteuils-pullman", "salon", "Fauteuils Pullman", (137.4, 142.3, 0.3, 13.5), "PULLMAN SEATS"),
        ("wellness-spa", "salon", "Wellness Spa", (134.5, 142.3, -13.5, 0.2), "RELAX ROOM"),
    ],
    10: [
        ("pont-exterieur-arriere", "pont-exterieur", "Pont extérieur arrière", (-10.0, -6.5, -13.5, 13.5), "pont découvert à la poupe"),
        ("palace-dancing-bar", "bar", "Palace Dancing Bar", (-6.5, 21.4, -10.3, 10.0), "espace public (teinte verte), sans libellé lisible"),
        ("pont-exterieur-babord", "pont-exterieur", "Pont extérieur bâbord", (20.0, 66.0, 10.2, 14.2), "pont découvert bâbord"),
        ("pont-exterieur-tribord", "pont-exterieur", "Pont extérieur tribord", (-6.5, 38.0, -14.0, -10.3), "pont découvert tribord"),
    ],
    11: [
        ("lido-beach-bar", "bar", "Lido Beach Bar", (4.6, 12.4, -3.6, 3.8), "CHIOSCO BAR"),
        ("pont-exterieur-arriere", "pont-exterieur", "Pont extérieur abrité", (-10.0, 14.0, -11.0, 11.2), "SIDE SHELTERED"),
        # de part et d'autre du rouf arrière (kiosque, magasins, local de climatisation, non modélisés)
        ("passavant-rouf-babord", "pont-exterieur", "Pont extérieur bâbord", (14.0, 28.0, 6.0, 11.2), "passage le long du rouf"),
        ("passavant-rouf-tribord", "pont-exterieur", "Pont extérieur tribord", (14.0, 28.0, -11.0, -6.0), "passage le long du rouf"),
        ("pont-exterieur-babord", "pont-exterieur", "Pont extérieur bâbord", (28.0, 66.6, 6.3, 9.0), "passavant bâbord, entre les embarcations"),
        ("pont-exterieur-tribord", "pont-exterieur", "Pont extérieur tribord", (28.0, 66.6, -9.0, -6.0), "passavant tribord, entre les embarcations"),
    ],
}

# Lieux de lieux.json → espace qui les contient (clé d'espace ou de hall « hall-<noyau> »).
LIEU_ESPACE = {
    "lido-beach-bar": "lido-beach-bar", "palace-dancing-bar": "palace-dancing-bar", "yellows": "yellows",
    "riviera-lounge": "riviera-lounge", "sweet-cafe": "sweet-cafe", "sweet-cafe-avant": "sweet-cafe",
    "dolce-vita": "dolce-vita", "main-street-burger": "main-street-burger", "salle-jeux-enfants": "family-room",
    "salle-jeux-video": "kids-room", "wellness-spa": "wellness-spa", "fauteuils-pullman": "fauteuils-pullman",
    "boutique": "boutique", "reception": "hall-rouge", "zone-hygiene-animaux-pont-10": "pont-exterieur-babord",
    "zone-hygiene-animaux-pont-7": None,  # pas d'espace extérieur arrière tribord distinct : le plus proche
}


# --------------------------------------------------------------------------------------------------
# Cabines relevées à la main sur le plan général (boîte x0, x1, y0, y1 de la cellule, en m), là où ni l'OCR
# ni la conversion du SVG ne tombent juste. Chaque entrée dit ce qu'on lit sur le plan.
# --------------------------------------------------------------------------------------------------
CABINES_SAISIES: dict[str, tuple[tuple[float, float, float, float], str]] = {
    # Pont 7, rangée bâbord arrière : cellules barrées d'une croix, sans région vectorisée ; l'OCR n'y a rien lu.
    "7466": ((-5.3, -2.65, 10.3, 13.8), "cellule barrée, 1re depuis l'arrière, rangée bâbord"),
    "7465": ((-2.65, 0.0, 10.3, 13.8), "cellule barrée, 2e depuis l'arrière, rangée bâbord (avant le local 755)"),
    "7458": ((17.8, 20.4, 10.3, 13.7), "étiquette « 74?8 » barrée d'un trait, entre 7459 et le local 752"),
    # Pont 7, bloc tribord 731x-732x : le SVG est schématique, les étiquettes se lisent sur le plan.
    "7312": ((26.1, 29.5, -3.9, -1.6), "étiquette « 7312 », colonne le long du passage du hall arrière"),
    "7311": ((26.1, 29.5, -6.2, -3.9), "étiquette « 7311 »"),
    "7310": ((26.1, 29.5, -8.3, -6.2), "étiquette « 7310 »"),
    "7317": ((40.5, 42.3, -8.4, -6.6), "étiquette « 7317 »"),
    "7318": ((42.3, 44.1, -8.4, -6.6), "étiquette « 7318 »"),
    "7320": ((41.5, 44.0, -3.1, -0.9), "étiquette « 7320 »"),
    "7319": ((41.5, 44.0, -5.6, -3.1), "étiquette « 7319 »"),
    "7321": ((45.6, 48.7, -3.8, -1.1), "étiquette « 7321 »"),
    "7322": ((45.6, 48.7, -5.9, -3.8), "étiquette « 7322 »"),
    "7323": ((45.6, 48.7, -8.3, -5.9), "étiquette « 7323 »"),
    # Pont 7, étrave bâbord : l'OCR a lu « 7156 » sur la grande étiquette « 7166 » de la suite d'étrave.
    "7156": ((112.5, 115.0, 10.3, 13.7), "étiquette « 7156 », entre 7155 et 7157"),
    "7165": ((135.4, 137.6, 9.9, 13.8), "cellule barrée entre 7164 et la suite d'étrave"),
    "7166": ((137.6, 142.5, 9.9, 13.9), "grande étiquette « 7166 » de la suite d'étrave bâbord"),
    # Pont 8, étrave bâbord (même disposition qu'au pont 7).
    "8156": ((110.0, 112.6, 10.3, 13.7), "étiquette « 81?6 », entre 8155 et 8157"),
    "8166": ((135.4, 137.6, 9.9, 13.8), "cellule barrée entre 8165 et la suite d'étrave"),
    "8167": ((137.6, 142.5, 9.9, 13.9), "grande étiquette « 8167 » de la suite d'étrave bâbord"),
    # Pont 8, bloc tribord milieu 8220-8239 : 5 colonnes de 4 cabines de part et d'autre de deux allées étroites ;
    # colonnes et rangées lues sur le plan général, numéros lus sur les étiquettes.
    "8223": ((79.0, 82.2, -1.3, 2.1), "étiquette « 8223 », bloc 8220-8239"),
    "8222": ((79.0, 82.2, -3.85, -1.3), "étiquette « 8222 », bloc 8220-8239"),
    "8221": ((79.0, 82.2, -6.2, -3.85), "étiquette « 8221 », bloc 8220-8239"),
    "8220": ((79.0, 82.2, -8.27, -6.2), "étiquette « 8220 », bloc 8220-8239"),
    "8224": ((83.0, 87.2, -1.3, 2.1), "étiquette « 8224 », bloc 8220-8239"),
    "8225": ((83.0, 87.2, -3.85, -1.3), "étiquette « 8225 », bloc 8220-8239"),
    "8226": ((83.0, 87.2, -6.2, -3.85), "étiquette « 8226 », bloc 8220-8239"),
    "8227": ((83.0, 87.2, -8.27, -6.2), "étiquette « 8227 », bloc 8220-8239"),
    "8231": ((87.2, 90.8, -1.3, 2.1), "étiquette « 8231 », bloc 8220-8239"),
    "8230": ((87.2, 90.8, -3.85, -1.3), "étiquette « 8230 », bloc 8220-8239"),
    "8229": ((87.2, 90.8, -6.2, -3.85), "étiquette « 8229 », bloc 8220-8239"),
    "8228": ((87.2, 90.8, -8.27, -6.2), "étiquette « 8228 », bloc 8220-8239"),
    "8232": ((91.6, 95.6, -1.3, 2.1), "étiquette « 8232 », bloc 8220-8239"),
    "8233": ((91.6, 95.6, -3.85, -1.3), "étiquette « 8233 », bloc 8220-8239"),
    "8234": ((91.6, 95.6, -6.2, -3.85), "étiquette « 8234 », bloc 8220-8239"),
    "8235": ((91.6, 95.6, -8.27, -6.2), "étiquette « 8235 », bloc 8220-8239"),
    "8239": ((95.6, 99.2, -1.3, 2.1), "étiquette « 8239 », bloc 8220-8239"),
    "8238": ((95.6, 99.2, -3.85, -1.3), "étiquette « 8238 », bloc 8220-8239"),
    "8237": ((95.6, 99.2, -6.2, -3.85), "étiquette « 8237 », bloc 8220-8239"),
    "8236": ((95.6, 99.2, -8.27, -6.2), "étiquette « 8236 », bloc 8220-8239"),
    # Pont 11 : rangées centrales 1170-1174 et 1175-1180 (portes au sud), fin de la rangée tribord.
    "1170": ((77.3, 79.9, -1.3, 2.6), "étiquette « 1170 », rangée centrale bâbord"),
    "1171": ((79.9, 82.4, -1.3, 2.6), "étiquette « 1171 », rangée centrale bâbord"),
    "1172": ((82.4, 84.85, -1.3, 2.6), "étiquette « 1172 », rangée centrale bâbord"),
    "1173": ((84.85, 87.35, -1.3, 2.6), "étiquette « 1173 », rangée centrale bâbord"),
    "1174": ((87.35, 89.9, -1.3, 2.6), "étiquette « 1174 », rangée centrale bâbord"),
    "1180": ((73.7, 76.3, -6.2, -2.6), "étiquette « 1180 », rangée centrale tribord"),
    "1179": ((76.3, 78.7, -6.2, -2.6), "étiquette « 1179 », rangée centrale tribord"),
    "1178": ((78.7, 81.15, -6.2, -2.6), "étiquette « 1178 », rangée centrale tribord"),
    "1177": ((81.15, 83.55, -6.2, -2.6), "étiquette « 1177 », rangée centrale tribord"),
    "1176": ((83.55, 86.05, -6.2, -2.6), "étiquette « 1176 », rangée centrale tribord"),
    "1175": ((86.05, 88.6, -6.2, -2.6), "étiquette « 1175 », rangée centrale tribord"),
    "1190": ((89.75, 92.3, -12.3, -7.9), "étiquette « 1190 », bout avant de la rangée tribord"),
    "1191": ((93.7, 96.1, -12.3, -7.9), "étiquette « 1191 », bout avant de la rangée tribord"),
    "1192": ((96.1, 98.6, -12.3, -7.9), "étiquette « 1192 », bout avant de la rangée tribord"),
    "1151": ((68.6, 70.9, 8.5, 12.2), "étiquette « 1151 », 1re cellule de la rangée bâbord, contre le hall"),
    "1161": ((93.5, 95.9, 8.5, 12.2), "étiquette « 1161 » (l'OCR avait lu 1151 sur cette cellule)"),
    "1162": ((95.9, 98.4, 8.5, 12.2), "étiquette « 1162 »"),
    # Pont 8, rangée bâbord arrière : l'OCR a lu « 8465 » sur l'étiquette « 8466 ».
    "8466": ((-5.5, -3.1, 10.9, 13.7), "étiquette « 8466 », 1re cellule depuis l'arrière (l'OCR y avait lu 8465)"),
    "8465": ((-3.1, -0.6, 10.9, 13.7), "étiquette « 8465 »"),
    "8464": ((1.1, 3.6, 10.9, 13.7), "étiquette « 8464 », après le local de menuiserie"),
}

# Cabines du SVG qu'on ne retrouve pas sur le plan général (révision 2025) : position estimée, à vérifier à bord.
CABINES_ESTIMEES: dict[str, tuple[tuple[float, float, float, float], str]] = {
    "7351": ((52.2, 55.0, 10.3, 13.8), "le SVG la place juste à l'arrière de 7350 ; à cet endroit le plan général "
             "porte « OFFICE 747 » : cabine supposée à la place de ce local"),
}
