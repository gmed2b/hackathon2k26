"""Relevé CAO du bâtiment de la fac (rôle du navire dans la démo), d'après les plans d'évacuation.

Chaîne :  photos → redresse_fac.py (images redressées) → CE FICHIER (géométrie relevée en
pixels des images redressées, recalage des étages, échelle) → script CADCraft
(../fac/cao/batiment-fac.scr) → CADCraft → ../fac/cao/batiment-fac.dxf → dxf_vers_plan.py.

Repère du dessin CAO : mètres, x vers l'est, y vers le NORD (convention CAO, y vers le haut),
origine au coin nord-ouest du bâtiment (bord nord de la coursive, façade ouest du R+1).
Le plan cf-plan a y vers le sud : dxf_vers_plan.py fait y_plan = −y_CAO.

Échelle : ESTIMÉE d'après les normes (portes d'ERP, giron d'escalier, tables de cours ; aucune
cote mesurée sur place, voir ../fac/cao/README.md). Un seul paramètre : METRES_PAR_PIXEL, en
mètres par pixel de l'image redressée du RDC. Pour la changer sans retoucher le dessin, utiliser
ECHELLE_CORRECTION dans dxf_vers_plan.py (= nouvelle valeur / 0,0136).

Recalage des étages : chaque étage est relevé sur SA photo redressée, puis ramené dans le
repère pixel du RDC par une similitude sans rotation (facteur, translation) :
  - R+1 : ancré sur le centre de la cabine d'ascenseur (le cercle) ; facteur 1/1,05 trouvé par
    le pas des marches des escaliers extérieurs (21,6 px contre 20,6 px au RDC) et vérifié
    sur la coursive nord, la façade sud, la façade est et la cage de l'escalier B (écarts ≤ 15 px,
    soit ≈ 0,2 m) ;
  - R+2 : facteur 1/0,913 (pas des marches 18,8 px), translation calée sur la coursive nord,
    la façade sud et la façade est ; la gaine d'ascenseur du R+2 tombe à ≈ 15 px (0,2 m) de
    celle du RDC.

Les coordonnées ci-dessous sont en pixels de ../fac/cao/fonds/<niveau>-redresse.jpg,
mesurées sur les traits du dessin (profils de pixels, voir le README) ; elles sont
arrondies à quelques pixels (≈ 5 cm).

Lancer :  python releve_cao_fac.py    (aucune dépendance)
"""

from __future__ import annotations

import json
from pathlib import Path

ICI = Path(__file__).resolve().parent
CAO = ICI.parent / "fac" / "cao"

# ---------------------------------------------------------------- paramètres
METRES_PAR_PIXEL = 0.0136   # ESTIMÉ par les normes (médiane de 6 indices, ±6 %) : m par px de l'image redressée du RDC
ORIGINE_PX = (230.0, 720.0)  # coin nord-ouest (repère pixel du RDC) = origine du dessin

# similitude étage → repère pixel du RDC :  X = k·x + tx ;  Y = k·y + ty
RECALAGE = {
    "RDC": (1.0, 0.0, 0.0),
    "R1": (1 / 1.05, 2205.5 - 2192.5 / 1.05, 1862.5 - 1747.5 / 1.05),
    "R2": (1 / 0.913, -254.0, -132.5),
}

SOURCE = "plan d'évacuation, relevé CAO"


def rect(x0, y0, x1, y1):
    return [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]


# ---------------------------------------------------------------- relevé par étage
# murs : (x1, y1, x2, y2, épaisseur) : axe du mur et épaisseur, en px de l'étage. Les murs
#        sont tracés d'un seul tenant ; les ouvertures sont découpées automatiquement là
#        où une porte est posée sur l'axe du mur.
# obstacles : polygones fermés (gaines, poteaux) dessinés sur le calque MURS.
# portes : (id, x1, y1, x2, y2, fiabilité) : ouverture d'un tableau à l'autre, sur l'axe du mur.
# espaces : (id, type, nom, polygone, fiabilité) : polygone à l'axe des murs (les espaces
#           voisins se touchent : pas de « no man's land » dans l'épaisseur des murs).
# escaliers : (repère, polygone, fiabilité) : emprise des volées ; même repère sur deux étages
#             = escalier qui les relie.
# ascenseur : polygone de la gaine (intérieur).
# reperes : (id, x, y) : emplacement proposé pour un QR code.

ETAGES: dict[str, dict] = {
    "RDC": {
        "murs": [
            (268, 1200, 268, 3095, 22),      # façade ouest
            (258, 1208, 2030, 1208, 18),     # façade nord de la salle de cours
            (2016, 1200, 2016, 3095, 26),    # mur est salle de cours / ouest du hall
            (268, 1955, 2016, 1955, 50),     # salle de cours / amphi et couloir nord (double trait)
            (1311, 1955, 1311, 3090, 30),    # amphi / sanitaires et couloirs
            (1311, 2133, 2016, 2133, 26),    # couloir nord / sanitaires, local
            (1774, 2133, 1774, 2928, 23),    # sanitaires / local, palier, escalier B
            (1774, 2370, 2016, 2370, 25),    # local / palier B
            (1311, 2531, 1774, 2531, 40),    # gaine centrale des sanitaires
            (1311, 2928, 2016, 2928, 30),    # sanitaires, escalier / couloir sud
            (258, 3090, 2460, 3090, 30),     # façade sud
            (2445, 1935, 2445, 3100, 36),    # façade est du hall (vitrée)
            (2296, 1940, 2460, 1940, 16),    # nord du hall, à l'est de l'ascenseur
            (2016, 1786, 2312, 1786, 34),    # nord du dégagement et de la gaine d'ascenseur
            (2117, 1786, 2117, 1948, 30),    # gaine d'ascenseur, ouest
            (2296, 1786, 2296, 1948, 32),    # gaine d'ascenseur, est
            (2102, 1942, 2312, 1942, 14),    # gaine d'ascenseur, sud (porte palière)
        ],
        "obstacles": [
            rect(336, 1923, 357, 2130),      # poteau / refend nord-ouest de l'amphi
        ],
        "portes": [
            ("rdc-p-salle-ext", 2016, 1411, 2016, 1538, "sûr"),
            ("rdc-p-salle-hall", 2016, 1830, 2016, 1925, "sûr"),
            ("rdc-p-couloir-n", 2016, 1995, 2016, 2120, "sûr"),
            ("rdc-p-local", 2016, 2155, 2016, 2240, "déduit"),
            ("rdc-p-palier-b", 2016, 2395, 2016, 2490, "déduit"),
            ("rdc-p-couloir-s", 2016, 2955, 2016, 3070, "sûr"),
            ("rdc-p-amphi-n", 1311, 1995, 1311, 2115, "sûr"),
            ("rdc-p-amphi-s", 1311, 2950, 1311, 3070, "sûr"),
            ("rdc-p-wc-n", 1500, 2133, 1560, 2133, "incertain"),
            ("rdc-p-wc-s", 1500, 2928, 1560, 2928, "incertain"),
            ("rdc-p-hall-est", 2445, 2190, 2445, 2318, "sûr"),
            ("rdc-p-entree", 2445, 2745, 2445, 2873, "sûr"),
            ("rdc-p-asc", 2160, 1942, 2265, 1942, "sûr"),
            ("rdc-o-escalier-b", 1785, 2655, 2005, 2655, "déduit"),
        ],
        "espaces": [
            ("rdc-salle-1", "salle", "Salle de cours RDC", rect(268, 1208, 2016, 1955), "sûr"),
            ("rdc-amphi", "amphi", "Amphithéâtre", rect(268, 1955, 1311, 3090), "sûr"),
            ("rdc-couloir-nord", "couloir", "Couloir nord", rect(1311, 1955, 2016, 2133), "sûr"),
            ("rdc-sanitaires", "sanitaires", "Toilettes RDC (nord)", rect(1311, 2133, 1774, 2531), "sûr"),
            ("rdc-sanitaires-sud", "sanitaires", "Toilettes RDC (sud)", rect(1311, 2531, 1774, 2928), "sûr"),
            ("rdc-local", "local", "Local", rect(1774, 2133, 2016, 2370), "incertain"),
            ("rdc-palier-b", "palier", "Palier de l'escalier B", rect(1774, 2370, 2016, 2655), "déduit"),
            ("rdc-escalier-b", "escalier", "Escalier B", rect(1774, 2655, 2016, 2928), "sûr"),
            ("rdc-couloir-sud", "couloir", "Couloir sud", rect(1311, 2928, 2016, 3090), "sûr"),
            ("rdc-hall", "hall", "Hall d'accueil",
             [(2016, 1786), (2117, 1786), (2117, 1942), (2296, 1942), (2296, 1940), (2445, 1940), (2445, 3090), (2016, 3090)], "sûr"),
            ("rdc-ascenseur", "ascenseur", "Ascenseur", rect(2117, 1786, 2296, 1942), "sûr"),
        ],
        "escaliers": [
            ("ESC-B", rect(1785, 2659, 2000, 2925), "sûr"),
            ("ESC-EXT-NE", rect(2442, 948, 2706, 1710), "sûr"),   # escalier extérieur → coursive du R+1
        ],
        "ascenseur": rect(2132, 1803, 2281, 1925),
        "reperes": [("QR-RDC-ENTREE", 2290, 3040), ("QR-RDC-ESC-B", 1895, 2440), ("QR-RDC-ASC", 2212, 2000)],
    },
    "R1": {
        "murs": [
            (132, 1030, 132, 3055, 25),      # façade ouest
            (120, 1042, 1405, 1042, 40),     # façade nord
            (301, 1042, 301, 1847, 17),      # sanitaires ouest / passage
            (132, 1472, 301, 1472, 11),      # sanitaires / local ouest
            (392, 1042, 392, 1847, 40),      # passage / salle de cours
            (1398, 1042, 1398, 1675, 40),    # salle de cours / salle nord (double mur)
            (1398, 1051, 1990, 1051, 10),    # salle nord, nord
            (1985, 1048, 1985, 1687, 12),    # salle nord, est
            (1398, 1610, 1990, 1610, 25),    # salle nord, sud
            (701, 1675, 2100, 1675, 18),     # couloir, nord
            (701, 1675, 701, 1847, 14),      # escalier A, ouest
            (1036, 1675, 1036, 1847, 10),    # escalier A / couloir
            (132, 1847, 1743, 1847, 57),     # mur nord de l'amphithéâtre (trait plein épais)
            (2087, 1666, 2294, 1666, 30),    # gaine d'ascenseur, nord
            (2100, 1651, 2100, 1828, 26),    # gaine d'ascenseur, ouest
            (2281, 1651, 2281, 1828, 27),    # gaine d'ascenseur, est
            (2087, 1822, 2294, 1822, 11),    # gaine d'ascenseur, sud (porte palière)
            (1743, 1847, 1743, 2025, 26),    # amphi, est (nord du palier haut)
            (1743, 2272, 1743, 3045, 26),    # amphi, est (sud du palier haut)
            (1743, 2025, 2000, 2025, 12),    # palier haut de l'amphi, nord (porte)
            (1743, 2272, 2000, 2272, 13),    # palier haut de l'amphi, sud
            (2000, 1866, 2000, 3045, 22),    # file de locaux, ouest
            (1743, 2470, 2000, 2470, 23),    # local / palier B
            (2000, 2470, 2144, 2470, 10),    # sas B, nord
            (2000, 2590, 2144, 2590, 10),    # sas B, sud
            (2000, 2300, 2144, 2300, 8),     # locaux
            (2000, 2412, 2144, 2412, 8),     # locaux
            (1743, 2750, 2000, 2750, 12),    # escalier B / local
            (2000, 2866, 2144, 2866, 20),    # locaux / bout du couloir
            (2144, 1866, 2144, 2866, 13),    # couloir est, ouest
            (2339, 1866, 2339, 3045, 20),    # salle du conseil et sanitaires, ouest
            (2339, 1866, 2785, 1866, 16),    # bloc est, nord
            (2339, 2025, 2785, 2025, 14),    # sanitaires, EAS / salle du conseil
            (2339, 2868, 2785, 2868, 16),    # salle du conseil / sanitaires, EAS
            (2556, 1866, 2556, 2025, 8),     # sanitaires / EAS (nord)
            (2556, 2868, 2556, 3045, 8),     # sanitaires / EAS (sud)
            (2777, 1818, 2777, 3055, 25),    # façade est
            (120, 3045, 2790, 3045, 25),     # façade sud
        ],
        "obstacles": [
            rect(1265, 1555, 1386, 1668),    # gaine (croix) au sud-est de la salle de cours
            rect(146, 1747, 301, 1819),      # gaine (croix) au sud du local ouest
        ],
        "portes": [
            ("r1-p-wc-ouest", 301, 1272, 301, 1337, "déduit"),
            ("r1-p-local-ouest", 301, 1690, 301, 1745, "incertain"),
            ("r1-p-salle-nord", 1398, 1330, 1398, 1420, "sûr"),
            ("r1-p-salle-1", 1085, 1675, 1228, 1675, "déduit"),
            ("r1-p-escalier-a", 1036, 1690, 1036, 1790, "déduit"),
            ("r1-p-asc", 2140, 1822, 2235, 1822, "sûr"),
            ("r1-p-amphi", 1770, 2025, 1870, 2025, "sûr"),
            ("r1-p-sas-b", 2144, 2490, 2144, 2580, "déduit"),
            ("r1-p-palier-b", 2000, 2490, 2000, 2580, "déduit"),
            ("r1-p-local-b", 2000, 2912, 2000, 2987, "sûr"),
            ("r1-p-conseil-n", 2339, 2040, 2339, 2210, "sûr"),
            ("r1-p-conseil-s", 2339, 2690, 2339, 2855, "sûr"),
            ("r1-p-wc-ne", 2339, 1880, 2339, 1960, "sûr"),
            ("r1-p-wc-se", 2339, 2905, 2339, 2990, "sûr"),
            ("r1-o-escalier-b", 1756, 2590, 2000, 2590, "déduit"),
        ],
        "espaces": [
            ("r1-wc-ouest", "sanitaires", "Toilettes ouest R+1", rect(132, 1042, 301, 1472), "sûr"),
            ("r1-local-ouest", "local", "Local ouest", rect(132, 1472, 301, 1847), "incertain"),
            ("r1-passage-ouest", "couloir", "Passage ouest", rect(301, 1042, 392, 1847), "incertain"),
            ("r1-salle-1", "salle", "Salle de cours R+1",
             [(392, 1042), (1398, 1042), (1398, 1675), (701, 1675), (701, 1847), (392, 1847)], "sûr"),
            ("r1-salle-nord", "salle", "Salle nord R+1", rect(1398, 1051, 1985, 1610), "sûr"),
            ("r1-escalier-a", "escalier", "Escalier A", rect(701, 1675, 1036, 1847), "déduit"),
            ("r1-couloir", "couloir", "Couloir R+1",
             [(1036, 1675), (2100, 1675), (2100, 1822), (2281, 1822), (2281, 1866), (2339, 1866), (2339, 3045),
              (2000, 3045), (2000, 2866), (2144, 2866), (2144, 1866), (2000, 1866), (2000, 2025), (1743, 2025),
              (1743, 1847), (1036, 1847)], "déduit"),
            ("r1-amphi-haut", "amphi", "Amphithéâtre (haut)",
             [(132, 1847), (1743, 1847), (1743, 2025), (2000, 2025), (2000, 2272), (1743, 2272), (1743, 3045), (132, 3045)], "sûr"),
            ("r1-local-amphi", "local", "Local", rect(1743, 2272, 2000, 2470), "incertain"),
            ("r1-palier-b", "palier", "Palier de l'escalier B", rect(1743, 2470, 2000, 2590), "déduit"),
            ("r1-sas-b", "couloir", "Sas de l'escalier B", rect(2000, 2470, 2144, 2590), "déduit"),
            ("r1-escalier-b", "escalier", "Escalier B", rect(1743, 2590, 2000, 2750), "sûr"),
            ("r1-local-b", "local", "Local", rect(1743, 2750, 2000, 3045), "incertain"),
            ("r1-local-1", "local", "Local", rect(2000, 1866, 2144, 2300), "incertain"),
            ("r1-local-2", "local", "Local", rect(2000, 2300, 2144, 2412), "incertain"),
            ("r1-local-3", "local", "Local", rect(2000, 2412, 2144, 2470), "incertain"),
            ("r1-local-4", "local", "Local", rect(2000, 2590, 2144, 2866), "incertain"),
            ("r1-wc-ne", "sanitaires", "Toilettes nord-est R+1", rect(2339, 1866, 2556, 2025), "sûr"),
            ("r1-eas-ne", "eas", "Espace d'attente sécurisé (nord-est)", rect(2556, 1866, 2777, 2025), "sûr"),
            ("r1-salle-conseil", "salle", "Salle du conseil", rect(2339, 2025, 2777, 2868), "sûr"),
            ("r1-wc-se", "sanitaires", "Toilettes sud-est R+1", rect(2339, 2868, 2556, 3045), "sûr"),
            ("r1-eas-se", "eas", "Espace d'attente sécurisé (sud-est)", rect(2556, 2868, 2777, 3045), "sûr"),
            ("r1-ascenseur", "ascenseur", "Ascenseur", rect(2100, 1666, 2281, 1822), "sûr"),
        ],
        "escaliers": [
            ("ESC-A", rect(703, 1676, 1031, 1819), "déduit"),
            ("ESC-B", rect(1756, 2590, 1994, 2750), "sûr"),
            ("MARCHES-SALLE-R1", rect(985, 1547, 1265, 1662), "incertain"),  # volée sans suite visible aux autres étages
        ],
        "ascenseur": rect(2113, 1681, 2267, 1817),
        "reperes": [("QR-R1-ESC-B", 1870, 2530), ("QR-R1-ASC", 2190, 1846), ("QR-R1-ESC-A", 1080, 1760)],
    },
    "R2": {
        "murs": [
            (446, 1190, 446, 2990, 14),      # façade ouest (la coursive ouest est à l'extérieur)
            (440, 1200, 2090, 1200, 27),     # façade nord
            (1222, 1200, 1222, 2985, 16),    # bloc ouest / reste de l'étage (porte du couloir sur le palier)
            # Bloc ouest retracé sur la photo (11/12) : deux salles de cours à deux niveaux, reliées par
            # l'escalier A en U. Petite volée (7 marches) : palier de la porte du couloir → pied de la salle
            # nord ; grande volée : salle nord → R+1, vue à travers la verrière du palier.
            (446, 1321, 1063, 1321, 10),     # bord de l'estrade de la salle nord (7 marches, non modélisée)
            (446, 1733, 864, 1733, 12),      # salle nord / salle sud
            (864, 1733, 864, 1893, 12),      # salle nord (pied de l'escalier A) / salle sud
            (864, 1893, 1150, 1893, 10),     # grande volée de l'escalier A / salle sud
            (995, 1664, 1222, 1664, 10),     # salle nord / petite volée et palier
            (1150, 1762, 1150, 1893, 6),     # verrière : palier / grande volée (vue, pas d'accès)
            (446, 2470, 1222, 2470, 30),     # salle sud / salle du fond (aucune porte sur le plan)
            (1550, 1200, 1550, 1750, 25),    # entre les deux salles nord-est
            (2080, 1200, 2080, 1750, 30),    # salle nord-est 2, est
            (1222, 1750, 2349, 1750, 24),    # couloir, nord
            (1222, 1915, 2349, 1915, 30),    # couloir, sud (vitré sur le vide)
            (2170, 1750, 2170, 1915, 16),    # gaine d'ascenseur, ouest (porte palière)
            (2335, 1750, 2335, 1925, 28),    # gaine d'ascenseur, est
            (2335, 1925, 2790, 1925, 12),    # vide, nord (à l'est de l'ascenseur)
            (446, 2978, 2790, 2978, 32),     # façade sud
            (2777, 1915, 2777, 2990, 31),    # façade est
        ],
        "obstacles": [],
        "portes": [
            ("r2-p-palier-couloir", 1222, 1785, 1222, 1860, "sûr"),   # on sort sur le palier, face à la verrière
            ("r2-p-asc", 2170, 1785, 2170, 1890, "déduit"),
            ("r2-o-palier-salle", 1155, 1893, 1212, 1893, "sûr"),     # à gauche du palier : vers la salle sud
            ("r2-o-escalier-a", 945, 1770, 945, 1885, "déduit"),       # haut de la grande volée → salle nord
            ("r2-o-escalier-a-petite", 995, 1670, 995, 1756, "déduit"),  # pied de la petite volée → salle nord
            ("r2-p-sortie-ouest", 446, 2300, 446, 2380, "déduit"),
            ("r2-p-fond-ouest", 446, 2490, 446, 2560, "incertain"),   # sortie de secours de la salle du fond
            ("r2-p-fond-est", 1222, 2490, 1222, 2552, "sûr"),         # vers la terrasse, après quelques marches
            ("r2-p-sortie-nord", 1110, 1200, 1180, 1200, "sûr"),
        ],
        "espaces": [
            ("r2-salle-nord", "salle", "Salle de cours R+2 nord",
             [(446, 1321), (1063, 1321), (1063, 1200), (1222, 1200), (1222, 1664), (995, 1664), (995, 1762),
              (945, 1762), (945, 1893), (864, 1893), (864, 1733), (446, 1733)], "sûr"),
            ("r2-escalier-a", "escalier", "Escalier A",
             [(995, 1664), (1115, 1664), (1115, 1762), (1150, 1762), (1150, 1893), (945, 1893), (945, 1762),
              (995, 1762)], "sûr"),
            ("r2-palier-a", "palier", "Palier de l'escalier A",
             [(1115, 1664), (1222, 1664), (1222, 1893), (1150, 1893), (1150, 1762), (1115, 1762)], "sûr"),
            ("r2-salle-1", "salle", "Salle de cours R+2 sud",
             [(446, 1733), (864, 1733), (864, 1893), (1222, 1893), (1222, 2470), (446, 2470)], "sûr"),
            ("r2-couloir", "couloir", "Couloir R+2", rect(1222, 1750, 2170, 1915), "sûr"),
            ("r2-ascenseur", "ascenseur", "Ascenseur", rect(2170, 1750, 2335, 1925), "déduit"),
            ("r2-bureau-1", "salle", "Salle nord-est 1", rect(1222, 1200, 1550, 1750), "sûr"),
            ("r2-bureau-2", "salle", "Salle nord-est 2", rect(1550, 1200, 2080, 1750), "sûr"),
            ("r2-salle-sud", "salle", "Salle du fond R+2", rect(446, 2470, 1222, 2978), "sûr"),
            ("r2-vide", "vide", "Vide sur les étages inférieurs",
             [(1222, 1915), (2335, 1915), (2335, 1925), (2777, 1925), (2777, 2978), (1222, 2978)], "incertain"),
        ],
        "escaliers": [
            ("ESC-A", rect(945, 1762, 1150, 1893), "sûr"),            # grande volée, vers le R+1
            ("ESC-A-PETITE", rect(995, 1664, 1115, 1762), "sûr"),     # petite volée, vers le palier du couloir
            ("ESC-NORD-R2", rect(950, 1225, 1063, 1316), "incertain"),  # 7 marches vers l'estrade
            ("MARCHES-FOND-R2", rect(1000, 2480, 1150, 2556), "incertain"),  # entrée est de la salle du fond
        ],
        "ascenseur": rect(2178, 1767, 2321, 1905),
        "reperes": [("QR-R2-ESC-A", 1190, 1800), ("QR-R2-ASC", 2120, 1832)],
    },
}

CALQUES = ["MURS", "PORTES", "ESPACES", "ESCALIERS", "ASCENSEUR", "REPERES", "COTES"]
COULEURS = {"MURS": 7, "PORTES": 2, "ESPACES": 3, "ESCALIERS": 5, "ASCENSEUR": 6, "REPERES": 1, "COTES": 4}


# ---------------------------------------------------------------- conversions
def vers_rdc(niv: str, x: float, y: float) -> tuple[float, float]:
    k, tx, ty = RECALAGE[niv]
    return k * x + tx, k * y + ty


def vers_m(niv: str, x: float, y: float) -> tuple[float, float]:
    """Pixel de l'étage → mètres du dessin CAO (y vers le nord)."""
    X, Y = vers_rdc(niv, x, y)
    return round((X - ORIGINE_PX[0]) * METRES_PAR_PIXEL, 3), round(-(Y - ORIGINE_PX[1]) * METRES_PAR_PIXEL, 3)


def pas_m(niv: str, d: float) -> float:
    return d * RECALAGE[niv][0] * METRES_PAR_PIXEL


def troncons_mur(mur, portes):
    """Découpe l'axe d'un mur (horizontal ou vertical) aux portes posées dessus."""
    x1, y1, x2, y2, t = mur
    horiz = abs(y2 - y1) < abs(x2 - x1)
    a, b = (min(x1, x2), max(x1, x2)) if horiz else (min(y1, y2), max(y1, y2))
    c = y1 if horiz else x1
    trous = []
    for p in portes:
        _, px1, py1, px2, py2, _f = p
        if horiz and abs(py1 - py2) < 1 and abs(py1 - c) <= t / 2 + 2:
            trous.append((min(px1, px2), max(px1, px2)))
        elif not horiz and abs(px1 - px2) < 1 and abs(px1 - c) <= t / 2 + 2:
            trous.append((min(py1, py2), max(py1, py2)))
    morceaux, debut = [], a
    for u, v in sorted(trous):
        if v <= a or u >= b:
            continue
        if u > debut:
            morceaux.append((debut, u))
        debut = max(debut, v)
    if debut < b:
        morceaux.append((debut, b))
    out = []
    for u, v in morceaux:
        # Prolonge les extrémités libres d'une demi-épaisseur pour fermer les angles,
        # sauf du côté d'une ouverture (le tableau de la porte reste net).
        u2 = u - t / 2 if u == a else u
        v2 = v + t / 2 if v == b else v
        if horiz:
            out.append(rect(u2, c - t / 2, v2, c + t / 2))
        else:
            out.append(rect(c - t / 2, u2, c + t / 2, v2))
    return out


def fmt(p):
    return f"{p[0]:.3f},{p[1]:.3f}"


def script_cadcraft() -> str:
    lignes = []
    for niv in ETAGES:
        for c in CALQUES:
            lignes += ["-layer", "n", f"{niv}-{c}", "c", str(COULEURS[c]), f"{niv}-{c}", ""]

    def calque(nom):
        lignes.extend(["-layer", "s", nom, ""])

    def pline(niv, poly):
        pts = " ".join(fmt(vers_m(niv, x, y)) for x, y in poly)
        lignes.append(f"pline {pts} c")

    def texte(niv, x, y, h, s):
        lignes.extend([f"text {fmt(vers_m(niv, x, y))} {h} 0 {s}", ""])

    for niv, e in ETAGES.items():
        calque(f"{niv}-MURS")
        for m in e["murs"]:
            for poly in troncons_mur(m, e["portes"]):
                pline(niv, poly)
        for poly in e["obstacles"]:
            pline(niv, poly)
        calque(f"{niv}-PORTES")
        for pid, x1, y1, x2, y2, fiab in e["portes"]:
            lignes.extend([f"line {fmt(vers_m(niv, x1, y1))} {fmt(vers_m(niv, x2, y2))}", ""])
            texte(niv, (x1 + x2) / 2 + 8, (y1 + y2) / 2 - 8, 0.12, f"{pid}|{fiab}")
        calque(f"{niv}-ESPACES")
        for eid, typ, nom, poly, fiab in e["espaces"]:
            pline(niv, poly)
            # étiquette à un point intérieur : milieu de la plus grande diagonale « dedans » ≈ centre de la boîte
            xs = [p[0] for p in poly]
            ys = [p[1] for p in poly]
            cx, cy = (min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2
            if eid == "r1-couloir":
                cx, cy = 1500, 1760
            elif eid == "r1-amphi-haut":
                cx, cy = 900, 2500
            elif eid == "rdc-hall":
                cx, cy = 2230, 2500
            elif eid == "r2-palier-a":
                cx, cy = 1185, 1700
            elif eid == "r2-escalier-a":
                cx, cy = 1050, 1830
            # point d'insertion toujours dans le polygone : dxf_vers_plan.py rattache l'étiquette au plus
            # petit espace qui le contient
            texte(niv, cx - min(60, (max(xs) - min(xs)) / 2 - 8), cy, 0.25, f"{eid}|{typ}|{nom}|{fiab}")
        calque(f"{niv}-ESCALIERS")
        for rep, poly, fiab in e["escaliers"]:
            pline(niv, poly)
            xs = [p[0] for p in poly]
            ys = [p[1] for p in poly]
            texte(niv, min(xs) + 5, (min(ys) + max(ys)) / 2, 0.2, f"{rep}|{fiab}")
        calque(f"{niv}-ASCENSEUR")
        pline(niv, e["ascenseur"])
        xs = [p[0] for p in e["ascenseur"]]
        ys = [p[1] for p in e["ascenseur"]]
        texte(niv, min(xs) + 5, (min(ys) + max(ys)) / 2, 0.2, "ASC")
        calque(f"{niv}-REPERES")
        for rid, x, y in e["reperes"]:
            X, Y = vers_m(niv, x, y)
            lignes.extend([f"circle {X:.3f},{Y:.3f} 0.2", f"text {X + 0.25:.3f},{Y + 0.05:.3f} 0.2 0 {rid}", ""])
    for niv, e in ETAGES.items():
        calque(f"{niv}-COTES")
        lignes.extend(cotes(niv, e))
    lignes.append("zoom e")
    return "\n".join(lignes) + "\n"


TYPES_COTES = {"salle", "amphi", "couloir", "hall", "sanitaires", "palier", "local", "eas", "escalier"}


def demi_ep(e, axe: str, val: float, a: float, b: float) -> float:
    """Demi-épaisseur du mur dont l'axe passe par val (x si axe='x') et recouvre [a, b]."""
    for x1, y1, x2, y2, t in e["murs"]:
        if axe == "x" and abs(x1 - x2) < 1 and abs(x1 - val) <= 3 and min(y1, y2) < b and max(y1, y2) > a:
            return t / 2
        if axe == "y" and abs(y1 - y2) < 1 and abs(y1 - val) <= 3 and min(x1, x2) < b and max(x1, x2) > a:
            return t / 2
    return 0.0


# Cotes d'espaces en L ou en U (hall, couloirs) : (axe, de, à, position de la ligne de cote), px de l'étage.
COTES_SUPP = {
    "RDC": [("x", 2016, 2445, 2600), ("y", 1940, 3090, 2380), ("x", 2016, 2445, 3030)],
    "R1": [("y", 1675, 1847, 1400), ("x", 1036, 2100, 1700), ("x", 2144, 2339, 2400), ("y", 1866, 3045, 2240)],
    "R2": [],
}


def cotes(niv: str, e: dict) -> list[str]:
    """Cotes estimées : longueur et largeur libres (entre faces des murs) de chaque espace, largeur des portes."""
    out = []
    for eid, typ, nom, poly, fiab in e["espaces"]:
        if typ not in TYPES_COTES or len(poly) != 4:
            continue  # pas de cote d'encombrement trompeuse pour les espaces en L ou en U
        xs = [p[0] for p in poly]
        ys = [p[1] for p in poly]
        x0, x1, y0, y1 = min(xs), max(xs), min(ys), max(ys)
        xi0 = x0 + demi_ep(e, "x", x0, y0, y1)
        xi1 = x1 - demi_ep(e, "x", x1, y0, y1)
        yi0 = y0 + demi_ep(e, "y", y0, x0, x1)
        yi1 = y1 - demi_ep(e, "y", y1, x0, x1)
        if (x1 - x0) * (y1 - y0) * (METRES_PAR_PIXEL * RECALAGE[niv][0]) ** 2 < 3:
            continue
        # longueur (est-ouest) près du bord nord, largeur (nord-sud) près du bord ouest
        dy = min(45, (yi1 - yi0) / 3)
        dx = min(45, (xi1 - xi0) / 3)
        out.append(f"dimlinear {fmt(vers_m(niv, xi0, yi0))} {fmt(vers_m(niv, xi1, yi0))} {fmt(vers_m(niv, (xi0 + xi1) / 2, yi0 + dy))}")
        out.append(f"dimlinear {fmt(vers_m(niv, xi0, yi0))} {fmt(vers_m(niv, xi0, yi1))} {fmt(vers_m(niv, xi0 + dx, (yi0 + yi1) / 2))}")
    for axe, a, b, pos in COTES_SUPP[niv]:
        if axe == "x":
            a2, b2 = a + demi_ep(e, "x", a, pos - 5, pos + 5), b - demi_ep(e, "x", b, pos - 5, pos + 5)
            out.append(f"dimlinear {fmt(vers_m(niv, a2, pos))} {fmt(vers_m(niv, b2, pos))} {fmt(vers_m(niv, (a2 + b2) / 2, pos - 15))}")
        else:
            a2, b2 = a + demi_ep(e, "y", a, pos - 5, pos + 5), b - demi_ep(e, "y", b, pos - 5, pos + 5)
            out.append(f"dimlinear {fmt(vers_m(niv, pos, a2))} {fmt(vers_m(niv, pos, b2))} {fmt(vers_m(niv, pos + 15, (a2 + b2) / 2))}")
    for pid, x1, y1, x2, y2, fiab in e["portes"]:
        if pid.split("-")[1] == "o":
            continue  # ouvertures sans porte (palier → volée)
        horiz = abs(y1 - y2) < 1
        mx, my = (x1 + x2) / 2, (y1 + y2) / 2
        at = (mx, my - 30) if horiz else (mx + 30, my)
        out.append(f"dimaligned {fmt(vers_m(niv, x1, y1))} {fmt(vers_m(niv, x2, y2))} {fmt(vers_m(niv, *at))}")
    return out


def fonds() -> list[dict]:
    """Paramètres d'insertion des photos redressées comme fond (imageattach de CADCraft)."""
    homos = json.loads((CAO / "fonds" / "homographies.json").read_text())
    out = []
    for niv in ETAGES:
        W, H = homos[niv]["taille"]
        k = RECALAGE[niv][0]
        x0, y0 = vers_m(niv, 0, H)   # coin bas-gauche de l'image
        out.append({"niveau": niv, "path": f"fonds/{niv}-redresse.jpg", "at": [x0, y0], "width": round(W * k * METRES_PAR_PIXEL, 4)})
    return out


def main() -> None:
    (CAO / "batiment-fac.scr").write_text(script_cadcraft())
    (CAO / "fonds" / "insertion-fonds.json").write_text(json.dumps(fonds(), indent=1, ensure_ascii=False))
    n = sum(len(e["murs"]) for e in ETAGES.values())
    print(f"batiment-fac.scr écrit ({n} murs). Échelle : {METRES_PAR_PIXEL} m/px (estimée).")


if __name__ == "__main__":
    main()
