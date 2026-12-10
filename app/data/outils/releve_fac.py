"""Relevé du bâtiment de la fac à partir des photos des plans d'évacuation.

Chaque étage est relevé en pixels sur SA photo, puis ramené dans le repère du
RDC grâce à l'ascenseur (même position à tous les étages) et à un facteur
d'échelle par photo. On convertit ensuite en mètres.

Sorties :
  ../fac/batiment.json            le plan au format cf-plan/1 (le même que pour un navire)
  ../fac/plan-<niveau>.svg        un SVG par étage, chaque élément identifié par data-id
  ../../docs/fournis/fac/apercu-<niveau>.png   le relevé superposé à la photo (contrôle)

Précision : relevé approximatif. L'échelle (M_PAR_PX) est estimée d'après la
taille des tables (4 places ≈ 2,4 m) ; elle doit être recalée sur place en
mesurant un couloir. Lancer : .venv/bin/python releve_fac.py
"""

from __future__ import annotations

import json
import math
from pathlib import Path

ICI = Path(__file__).resolve().parent
SORTIE = ICI.parent / "fac"
PHOTOS = ICI.parent.parent / "docs" / "fournis" / "fac"

M_PAR_PX = 0.025           # mètres par pixel sur la photo du RDC (à recaler)
ORIGINE_PX = (100, 560)    # coin du repère, en pixels du RDC
HAUTEUR_ETAGE = 3.6        # m, estimation (à mesurer avec le baromètre)

# Ascenseur = point d'ancrage commun ; k = échelle de la photo par rapport au RDC
NIVEAUX = {
    "RDC": {"nom": "Rez-de-chaussée", "ordre": 0, "photo": "plan-rdc.jpg", "ancre": (1092, 920), "k": 1.0},
    "R1": {"nom": "1er étage", "ordre": 1, "photo": "plan-r1.jpg", "ancre": (1082, 852), "k": 0.92},
    "R2": {"nom": "2e étage", "ordre": 2, "photo": "plan-r2.jpg", "ancre": (1115, 888), "k": 0.94},
}


def rect(x0, y0, x1, y1):
    return [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]


# --- Espaces : (id, type, nom, polygone en pixels de la photo de l'étage) ---
ESPACES = {
    "RDC": [
        ("rdc-salle-1", "salle", "Salle de cours RDC", rect(125, 590, 1000, 955)),
        ("rdc-hall", "hall", "Hall d'accueil", rect(1000, 590, 1215, 1530)),
        ("rdc-amphi", "amphi", "Amphithéâtre", rect(135, 975, 610, 1530)),
        ("rdc-circulation", "couloir", "Circulation amphi", rect(610, 960, 655, 1530)),
        ("rdc-couloir-nord", "couloir", "Couloir nord", rect(655, 960, 1000, 1045)),
        ("rdc-sanitaires", "sanitaires", "Toilettes", rect(655, 1045, 880, 1445)),
        ("rdc-escalier-b", "escalier", "Escalier B", rect(885, 1175, 1000, 1445)),
        ("rdc-couloir-sud", "couloir", "Couloir sud", rect(655, 1445, 1000, 1530)),
        ("rdc-ascenseur", "ascenseur", "Ascenseur", rect(1045, 880, 1140, 960)),
    ],
    "R1": [
        ("r1-wc-ouest", "sanitaires", "Toilettes ouest", rect(70, 515, 185, 890)),
        ("r1-salle-1", "salle", "Salle de cours R+1", rect(185, 515, 685, 760)),
        ("r1-salle-nord", "salle", "Salle nord R+1", rect(685, 515, 990, 810)),
        ("r1-escalier-a", "escalier", "Escalier A", rect(345, 760, 620, 895)),
        ("r1-couloir", "couloir", "Couloir R+1", rect(620, 810, 1035, 895)),
        ("r1-ascenseur", "ascenseur", "Ascenseur", rect(1035, 815, 1130, 890)),
        ("r1-couloir-est", "couloir", "Couloir est", rect(990, 890, 1160, 1500)),
        ("r1-degagement", "couloir", "Dégagement", rect(865, 900, 990, 1270)),
        ("r1-escalier-b", "escalier", "Escalier B", rect(865, 1270, 990, 1410)),
        ("r1-amphi-haut", "amphi", "Amphithéâtre (haut)", rect(290, 900, 860, 1500)),
        ("r1-passage-ouest", "couloir", "Passage ouest", rect(60, 900, 290, 1510)),
        ("r1-salle-conseil", "salle", "Salle du conseil", rect(1160, 890, 1385, 1495)),
    ],
    "R2": [
        ("r2-salle-1", "salle", "Salle de cours R+2", rect(225, 585, 605, 1200)),
        ("r2-escalier-a", "escalier", "Escalier A", rect(465, 810, 570, 920)),
        ("r2-salle-sud", "salle", "Salle sud R+2", rect(220, 1205, 605, 1465)),
        ("r2-bureau-1", "salle", "Bureau 1", rect(610, 585, 765, 850)),
        ("r2-bureau-2", "salle", "Bureau 2", rect(770, 585, 1020, 850)),
        ("r2-couloir", "couloir", "Couloir R+2", rect(605, 850, 1070, 930)),
        ("r2-ascenseur", "ascenseur", "Ascenseur", rect(1070, 845, 1160, 930)),
        ("r2-grande-salle", "salle", "Grande salle R+2", rect(615, 930, 1375, 1455)),
    ],
}

# --- Nœuds du graphe de circulation : id -> (x, y, type, espace) ---
NOEUDS = {
    "RDC": {
        "rdc-entree": (1150, 1480, "lieu", "rdc-hall"),
        "rdc-hall-s": (1100, 1440, "passage", "rdc-hall"),
        "rdc-hall-m": (1100, 1220, "passage", "rdc-hall"),
        "rdc-hall-n": (1100, 1020, "passage", "rdc-hall"),
        "rdc-hall-h": (1100, 760, "passage", "rdc-hall"),
        "rdc-asc": (1092, 920, "ascenseur", "rdc-ascenseur"),
        "rdc-porte-salle-1": (1005, 720, "porte", "rdc-hall"),
        "rdc-salle-1": (560, 770, "lieu", "rdc-salle-1"),
        "rdc-vest-b": (1035, 1215, "porte", "rdc-hall"),
        "rdc-palier-b": (940, 1265, "palier", "rdc-escalier-b"),
        "rdc-porte-nord": (995, 1005, "porte", "rdc-couloir-nord"),
        "rdc-couloir-n-e": (930, 1000, "passage", "rdc-couloir-nord"),
        "rdc-couloir-n-o": (700, 1000, "passage", "rdc-couloir-nord"),
        "rdc-circ-h": (632, 1000, "passage", "rdc-circulation"),
        "rdc-porte-amphi-n": (600, 1020, "porte", "rdc-amphi"),
        "rdc-amphi": (400, 1250, "lieu", "rdc-amphi"),
        "rdc-porte-amphi-s": (600, 1480, "porte", "rdc-amphi"),
        "rdc-circ-b": (632, 1490, "passage", "rdc-circulation"),
        "rdc-couloir-s-o": (700, 1490, "passage", "rdc-couloir-sud"),
        "rdc-couloir-s-e": (930, 1490, "passage", "rdc-couloir-sud"),
        "rdc-porte-sud": (1000, 1480, "porte", "rdc-hall"),
        "rdc-porte-sanitaires": (760, 1050, "porte", "rdc-sanitaires"),
        "rdc-sanitaires": (770, 1250, "lieu", "rdc-sanitaires"),
    },
    "R1": {
        "r1-palier-a": (480, 830, "palier", "r1-escalier-a"),
        "r1-couloir-1": (640, 855, "passage", "r1-couloir"),
        "r1-couloir-2": (760, 855, "passage", "r1-couloir"),
        "r1-couloir-3": (960, 855, "passage", "r1-couloir"),
        "r1-asc": (1082, 852, "ascenseur", "r1-ascenseur"),
        "r1-porte-salle-1": (560, 770, "porte", "r1-salle-1"),
        "r1-salle-1": (430, 640, "lieu", "r1-salle-1"),
        "r1-porte-salle-nord": (760, 810, "porte", "r1-salle-nord"),
        "r1-salle-nord": (840, 660, "lieu", "r1-salle-nord"),
        "r1-est-n": (1075, 930, "passage", "r1-couloir-est"),
        "r1-est-m": (1075, 1200, "passage", "r1-couloir-est"),
        "r1-est-s": (1075, 1440, "passage", "r1-couloir-est"),
        "r1-porte-conseil": (1160, 1030, "porte", "r1-salle-conseil"),
        "r1-salle-conseil": (1270, 1190, "lieu", "r1-salle-conseil"),
        "r1-degagement-n": (930, 970, "passage", "r1-degagement"),
        "r1-degagement-s": (930, 1200, "passage", "r1-degagement"),
        "r1-palier-b": (925, 1290, "palier", "r1-escalier-b"),
        "r1-porte-amphi": (865, 970, "porte", "r1-amphi-haut"),
        "r1-amphi-haut": (575, 1200, "lieu", "r1-amphi-haut"),
    },
    "R2": {
        "r2-palier-a": (517, 865, "palier", "r2-escalier-a"),
        "r2-porte-salle-1": (605, 890, "porte", "r2-salle-1"),
        "r2-salle-1": (380, 700, "lieu", "r2-salle-1"),
        "r2-salle-sud": (410, 1330, "lieu", "r2-salle-sud"),
        "r2-couloir-1": (650, 890, "passage", "r2-couloir"),
        "r2-couloir-2": (790, 890, "passage", "r2-couloir"),
        "r2-couloir-3": (950, 890, "passage", "r2-couloir"),
        "r2-couloir-4": (1040, 890, "passage", "r2-couloir"),
        "r2-asc": (1115, 888, "ascenseur", "r2-ascenseur"),
        "r2-bureau-1": (690, 720, "lieu", "r2-bureau-1"),
        "r2-bureau-2": (900, 720, "lieu", "r2-bureau-2"),
        "r2-porte-grande-salle": (990, 930, "porte", "r2-grande-salle"),
        "r2-grande-salle": (990, 1190, "lieu", "r2-grande-salle"),
    },
}

# --- Liaisons à plat (même étage) ---
LIAISONS = {
    "RDC": [
        ("rdc-entree", "rdc-hall-s"), ("rdc-hall-s", "rdc-hall-m"), ("rdc-hall-m", "rdc-hall-n"),
        ("rdc-hall-n", "rdc-hall-h"), ("rdc-hall-n", "rdc-asc"), ("rdc-hall-h", "rdc-porte-salle-1"),
        ("rdc-porte-salle-1", "rdc-salle-1"), ("rdc-hall-m", "rdc-vest-b"), ("rdc-vest-b", "rdc-palier-b"),
        ("rdc-hall-n", "rdc-porte-nord"), ("rdc-porte-nord", "rdc-couloir-n-e"),
        ("rdc-couloir-n-e", "rdc-couloir-n-o"), ("rdc-couloir-n-o", "rdc-circ-h"),
        ("rdc-circ-h", "rdc-porte-amphi-n"), ("rdc-porte-amphi-n", "rdc-amphi"),
        ("rdc-amphi", "rdc-porte-amphi-s"), ("rdc-porte-amphi-s", "rdc-circ-b"), ("rdc-circ-h", "rdc-circ-b"),
        ("rdc-circ-b", "rdc-couloir-s-o"), ("rdc-couloir-s-o", "rdc-couloir-s-e"),
        ("rdc-couloir-s-e", "rdc-porte-sud"), ("rdc-porte-sud", "rdc-hall-s"),
        ("rdc-couloir-n-o", "rdc-porte-sanitaires"), ("rdc-porte-sanitaires", "rdc-sanitaires"),
    ],
    "R1": [
        ("r1-palier-a", "r1-couloir-1"), ("r1-couloir-1", "r1-couloir-2"), ("r1-couloir-2", "r1-couloir-3"),
        ("r1-couloir-3", "r1-asc"), ("r1-couloir-1", "r1-porte-salle-1"), ("r1-porte-salle-1", "r1-salle-1"),
        ("r1-couloir-2", "r1-porte-salle-nord"), ("r1-porte-salle-nord", "r1-salle-nord"),
        ("r1-asc", "r1-est-n"), ("r1-couloir-3", "r1-degagement-n"), ("r1-degagement-n", "r1-est-n"),
        ("r1-est-n", "r1-est-m"), ("r1-est-m", "r1-est-s"), ("r1-est-n", "r1-porte-conseil"),
        ("r1-porte-conseil", "r1-salle-conseil"), ("r1-degagement-n", "r1-degagement-s"),
        ("r1-degagement-s", "r1-est-m"), ("r1-degagement-s", "r1-palier-b"),
        ("r1-degagement-n", "r1-porte-amphi"), ("r1-porte-amphi", "r1-amphi-haut"),
    ],
    "R2": [
        ("r2-palier-a", "r2-porte-salle-1"), ("r2-palier-a", "r2-salle-1"), ("r2-salle-1", "r2-salle-sud"),
        ("r2-porte-salle-1", "r2-couloir-1"), ("r2-couloir-1", "r2-couloir-2"), ("r2-couloir-2", "r2-couloir-3"),
        ("r2-couloir-3", "r2-couloir-4"), ("r2-couloir-4", "r2-asc"), ("r2-couloir-1", "r2-bureau-1"),
        ("r2-couloir-3", "r2-bureau-2"), ("r2-couloir-3", "r2-porte-grande-salle"),
        ("r2-porte-grande-salle", "r2-grande-salle"),
    ],
}

# --- Liaisons entre étages ---
VERTICALES = [
    ("rdc-asc", "r1-asc", "ascenseur"), ("r1-asc", "r2-asc", "ascenseur"),
    ("rdc-palier-b", "r1-palier-b", "escalier"),
    ("r1-palier-a", "r2-palier-a", "escalier"),
]

# --- QR codes à coller (aux paliers et devant l'ascenseur) ---
QR = [
    ("QR-RDC-ENTREE", "rdc-entree"), ("QR-RDC-ESC-B", "rdc-palier-b"), ("QR-RDC-ASC", "rdc-asc"),
    ("QR-R1-ESC-B", "r1-palier-b"), ("QR-R1-ESC-A", "r1-palier-a"), ("QR-R1-ASC", "r1-asc"),
    ("QR-R2-ESC-A", "r2-palier-a"), ("QR-R2-ASC", "r2-asc"),
]

# --- Lieux et rôle qu'ils jouent dans la démo « navire » (à valider sur place) ---
LIEUX = [
    ("rdc-entree", "Entrée principale", "garage", "Garage 3A (départ du passager)"),
    ("rdc-sanitaires", "Toilettes RDC", "sanitaires", "Toilettes"),
    ("rdc-amphi", "Amphithéâtre", "restaurant", "Restaurant Dolce Vita"),
    ("rdc-salle-1", "Salle de cours RDC", "salle", None),
    ("r1-salle-conseil", "Salle du conseil", "cabine", "Cabine 7213"),
    ("r1-amphi-haut", "Amphithéâtre (haut)", "salle", None),
    ("r1-salle-1", "Salle de cours R+1", "salle", None),
    ("r1-salle-nord", "Salle nord R+1", "salle", None),
    ("r2-grande-salle", "Grande salle R+2", "pont-exterieur", "Lido Beach Bar"),
    ("r2-salle-1", "Salle de cours R+2", "cabine", "Cabine 8014"),
    ("r2-bureau-1", "Bureau 1", "salle", None),
    ("r2-bureau-2", "Bureau 2", "salle", None),
    ("r2-salle-sud", "Salle sud R+2", "salle", None),
]


def vers_metres(niveau: str, p):
    """Pixels de la photo de l'étage -> mètres dans le repère commun."""
    cfg = NIVEAUX[niveau]
    (ax, ay), k = cfg["ancre"], cfg["k"]
    rx, ry = NIVEAUX["RDC"]["ancre"]
    x_rdc = rx + (p[0] - ax) * k
    y_rdc = ry + (p[1] - ay) * k
    return (round((x_rdc - ORIGINE_PX[0]) * M_PAR_PX, 2), round((y_rdc - ORIGINE_PX[1]) * M_PAR_PX, 2))


def construire():
    niveaux, espaces, noeuds, liaisons = [], [], [], []
    altitude = {}
    for nid, cfg in NIVEAUX.items():
        altitude[nid] = round(cfg["ordre"] * HAUTEUR_ETAGE, 2)
        niveaux.append({"id": nid, "nom": cfg["nom"], "ordre": cfg["ordre"], "altitude": altitude[nid]})
        for eid, typ, nom, poly in ESPACES[nid]:
            espaces.append({"id": eid, "niveau": nid, "type": typ, "nom": nom,
                            "polygone": [list(vers_metres(nid, p)) for p in poly]})
        for noid, (x, y, typ, esp) in NOEUDS[nid].items():
            mx, my = vers_metres(nid, (x, y))
            noeuds.append({"id": noid, "niveau": nid, "x": mx, "y": my, "type": typ, "espace": esp})

    index = {n["id"]: n for n in noeuds}

    def distance(a, b):
        return round(math.dist((index[a]["x"], index[a]["y"]), (index[b]["x"], index[b]["y"])), 2)

    for nid in NIVEAUX:
        for a, b in LIAISONS[nid]:
            liaisons.append({"de": a, "a": b, "mode": "marche", "longueur": distance(a, b)})
    for a, b, mode in VERTICALES:
        montee = abs(altitude[index[b]["niveau"]] - altitude[index[a]["niveau"]])
        # Un escalier fait environ 2,5 fois la hauteur en longueur de marche ; l'ascenseur compte comme 15 m.
        longueur = round(distance(a, b) + (montee * 2.5 if mode == "escalier" else 15.0), 2)
        liaisons.append({"de": a, "a": b, "mode": mode, "longueur": longueur, "denivele": montee})

    # Côté du QR imprimé par qr_fac.py, sans la marge blanche : image de 5,6 pouces pour
    # 29 modules (version 3) + 2 × 2 de marge, soit 5,6 × 29 / 33 pouces = 12,5 cm, à condition
    # d'imprimer à 100 %. La caméra s'en sert pour mesurer sa distance au panneau.
    taille_qr = round(5.6 * 0.0254 * 29 / 33, 3)
    reperes = [{"id": qid, "type": "qr", "noeud": n, "niveau": index[n]["niveau"],
                "x": index[n]["x"], "y": index[n]["y"], "contenu": f"cfnav://fac-demo/repere/{qid}",
                "taille": taille_qr}
               for qid, n in QR]
    lieux = [{"id": f"lieu-{n}", "noeud": n, "nom": nom, "categorie": cat, "role_demo": role}
             for n, nom, cat, role in LIEUX]

    return {
        "format": "cf-plan/1",
        "id": "fac-demo",
        "nom": "Bâtiment de la fac (démonstration du repérage)",
        "type": "batiment",
        "unite": "m",
        "repere": "x vers l'est, y vers le sud, origine au coin nord-ouest ; altitude en mètres au-dessus du RDC",
        "precision": f"relevé approximatif sur photos des plans d'évacuation ; échelle estimée {M_PAR_PX} m/px ; hauteur d'étage estimée {HAUTEUR_ETAGE} m ; à recaler sur place",
        "niveaux": niveaux,
        "espaces": espaces,
        "noeuds": noeuds,
        "liaisons": liaisons,
        "reperes": reperes,
        "lieux": lieux,
    }


COULEURS = {"salle": "#DCE0EC", "hall": "#FFF4A3", "amphi": "#C9D3F0", "couloir": "#F1F3F8",
            "sanitaires": "#BFE3F2", "escalier": "#FFED00", "ascenseur": "#FFED00"}


def ecrire_svg(plan):
    for niv in plan["niveaux"]:
        esp = [e for e in plan["espaces"] if e["niveau"] == niv["id"]]
        xs = [p[0] for e in esp for p in e["polygone"]]
        ys = [p[1] for e in esp for p in e["polygone"]]
        x0, y0, x1, y1 = min(xs) - 1, min(ys) - 1, max(xs) + 1, max(ys) + 1
        lignes = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{x0} {y0} {x1 - x0:.2f} {y1 - y0:.2f}" '
                  f'data-niveau="{niv["id"]}">',
                  '<style>.esp{stroke:#252B6A;stroke-width:.08}.lbl{font:600 .7px Montserrat,sans-serif;fill:#252B6A}'
                  '.arete{stroke:#252B6A;stroke-width:.06;stroke-dasharray:.3 .2}.qr{fill:#252B6A}</style>']
        for e in sorted(esp, key=lambda e: e["type"] in ("escalier", "ascenseur")):
            pts = " ".join(f"{x},{y}" for x, y in e["polygone"])
            lignes.append(f'<g data-id="{e["id"]}" data-type="{e["type"]}"><polygon class="esp" points="{pts}" '
                          f'fill="{COULEURS.get(e["type"], "#fff")}"/></g>')
        index = {n["id"]: n for n in plan["noeuds"]}
        for l in plan["liaisons"]:
            a, b = index[l["de"]], index[l["a"]]
            if a["niveau"] == b["niveau"] == niv["id"]:
                lignes.append(f'<line class="arete" x1="{a["x"]}" y1="{a["y"]}" x2="{b["x"]}" y2="{b["y"]}"/>')
        for r in plan["reperes"]:
            if r["niveau"] == niv["id"]:
                lignes.append(f'<rect class="qr" data-id="{r["id"]}" x="{r["x"] - .3}" y="{r["y"] - .3}" width=".6" height=".6"/>')
        for e in esp:
            cx = sum(p[0] for p in e["polygone"]) / len(e["polygone"])
            cy = sum(p[1] for p in e["polygone"]) / len(e["polygone"])
            if e["type"] not in ("couloir",):
                lignes.append(f'<text class="lbl" x="{cx:.2f}" y="{cy:.2f}" text-anchor="middle">{e["nom"]}</text>')
        lignes.append("</svg>")
        (SORTIE / f"plan-{niv['id'].lower()}.svg").write_text("\n".join(lignes), encoding="utf-8")


def ecrire_apercus():
    """Superpose le relevé (en pixels d'origine) sur chaque photo pour contrôle visuel."""
    try:
        from PIL import Image, ImageDraw
    except ImportError:
        print("Pillow absent : aperçus non générés")
        return
    for nid, cfg in NIVEAUX.items():
        photo = PHOTOS / cfg["photo"]
        if not photo.exists():
            continue
        img = Image.open(photo).convert("RGB")
        calque = Image.new("RGBA", img.size, (0, 0, 0, 0))
        d = ImageDraw.Draw(calque)
        for eid, typ, nom, poly in ESPACES[nid]:
            coul = {"escalier": (255, 200, 0, 90), "ascenseur": (255, 120, 0, 110), "couloir": (0, 160, 255, 60),
                    "sanitaires": (0, 200, 200, 60), "hall": (255, 255, 0, 50)}.get(typ, (120, 80, 255, 45))
            d.polygon(poly, fill=coul, outline=(37, 43, 106, 255))
            d.text((poly[0][0] + 6, poly[0][1] + 6), eid, fill=(200, 0, 0, 255))
        pts = NOEUDS[nid]
        for a, b in LIAISONS[nid]:
            d.line([pts[a][:2], pts[b][:2]], fill=(220, 0, 80, 255), width=4)
        for noid, (x, y, typ, _) in pts.items():
            r = 9 if typ in ("palier", "ascenseur", "lieu") else 6
            d.ellipse((x - r, y - r, x + r, y + r), fill=(220, 0, 80, 255))
        for qid, n in QR:
            if n in pts:
                x, y = pts[n][:2]
                d.rectangle((x - 14, y - 14, x + 14, y + 14), outline=(0, 140, 0, 255), width=5)
        Image.alpha_composite(img.convert("RGBA"), calque).convert("RGB").save(PHOTOS / f"apercu-{nid.lower()}.jpg", quality=80)


if __name__ == "__main__":
    SORTIE.mkdir(parents=True, exist_ok=True)
    plan = construire()
    (SORTIE / "batiment.json").write_text(json.dumps(plan, ensure_ascii=False, indent=1), encoding="utf-8")
    ecrire_svg(plan)
    ecrire_apercus()
    total = sum(l["longueur"] for l in plan["liaisons"] if l["mode"] == "marche")
    print(f"{len(plan['espaces'])} espaces, {len(plan['noeuds'])} nœuds, {len(plan['liaisons'])} liaisons, "
          f"{len(plan['reperes'])} QR, {total:.0f} m de cheminements")
