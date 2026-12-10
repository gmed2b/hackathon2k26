"""Plans d'évacuation annotés pour le relevé sur place : cotes (C), photos (P), panneaux (V), questions (?).
Coordonnées dans l'image redimensionnée à 1500 px de large (photo tournée selon l'EXIF).
Usage : uv run --with pillow python data/outils/annoter_releve.py"""
import math
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageOps

RACINE = Path(__file__).resolve().parents[1] / "fac"
POLICE = "/System/Library/Fonts/Supplemental/Arial Bold.ttf"
ROUGE, BLEU, VERT, ORANGE = (220, 30, 40), (20, 90, 220), (0, 140, 70), (235, 120, 0)

# cote : (nom, (x1, y1), (x2, y2), décalage de l'étiquette)
# photo : (nom, (x, y), direction en degrés : 0 = vers la droite, 90 = vers le bas)
ETAGES = {
    "rdc": {
        "cotes": [
            ("C1", (128, 640), (995, 640)),
            ("C2", (150, 595), (150, 955)),
            ("C3", (1005, 1150), (1212, 1150)),
            ("C4", (1110, 965), (1110, 1520)),
            ("C5", (655, 1022), (1000, 1022)),
            ("C6", (135, 1470), (645, 1470)),
        ],
        "photos": [("P1", (1235, 1250), 180), ("P2", (1110, 1060), 270), ("P3", (1060, 1340), 180),
                   ("P4", (985, 1022), 180), ("P5", (690, 1022), 180), ("P6", (1060, 725), 180), ("P7", (1270, 880), 270)],
        "panneaux": [("V1", (1140, 1520))],
        "questions": [("?1", (1095, 915)), ("?2", (945, 1345)), ("?3", (1270, 650))],
    },
    "r1": {
        "cotes": [
            ("C7", (1160, 1110), (1380, 1110)),
            ("C8", (1270, 1000), (1270, 1415)),
            ("C9", (1100, 905), (1100, 1490)),
            ("C10", (200, 600), (690, 600)),
        ],
        "photos": [("P8", (930, 1240), 270), ("P9", (1000, 870), 0), ("P10", (1100, 960), 90), ("P11", (1100, 1045), 0)],
        "panneaux": [],
        "questions": [("?4", (1085, 855)), ("?5", (930, 1310)), ("?6", (420, 860))],
    },
    "r2": {
        "cotes": [
            ("C11", (300, 595), (300, 1195)),
            ("C12", (610, 890), (1070, 890)),
        ],
        "photos": [("P12", (1060, 890), 180)],
        "panneaux": [],
        "questions": [("?7", (1115, 890)), ("?8", (515, 860))],
    },
}


def fleche(d, a, b, couleur, largeur=5):
    d.line([a, b], fill=couleur, width=largeur)
    for p, q in ((a, b), (b, a)):
        ang = math.atan2(q[1] - p[1], q[0] - p[0])
        for s in (-0.45, 0.45):
            d.line([q, (q[0] - 22 * math.cos(ang + s), q[1] - 22 * math.sin(ang + s))], fill=couleur, width=largeur)


def etiquette(d, xy, texte, couleur, police):
    x, y = xy
    l, h, r, b = d.textbbox((0, 0), texte, font=police)
    w, hh = r - l + 14, b - h + 10
    d.rounded_rectangle([x - w / 2, y - hh / 2, x + w / 2, y + hh / 2], radius=8, fill=couleur, outline="white", width=3)
    d.text((x - (r - l) / 2 - l, y - (b - h) / 2 - h), texte, fill="white", font=police)


for etage, a in ETAGES.items():
    im = ImageOps.exif_transpose(Image.open(RACINE / "photos-plans" / f"plan-{etage}.jpg")).convert("RGB")
    im = im.resize((1500, round(im.size[1] * 1500 / im.size[0])))
    voile = Image.new("RGB", im.size, (255, 255, 255))
    im = Image.blend(im, voile, 0.25)
    d = ImageDraw.Draw(im)
    p = ImageFont.truetype(POLICE, 30)
    for nom, u, v in a["cotes"]:
        fleche(d, u, v, ROUGE)
        etiquette(d, ((u[0] + v[0]) / 2, (u[1] + v[1]) / 2), nom, ROUGE, p)
    for nom, (x, y), ang in a["photos"]:
        r = math.radians(ang)
        d.line([(x, y), (x + 70 * math.cos(r), y + 70 * math.sin(r))], fill=BLEU, width=7)
        q = (x + 70 * math.cos(r), y + 70 * math.sin(r))
        for s in (-0.5, 0.5):
            d.line([q, (q[0] - 24 * math.cos(r + s), q[1] - 24 * math.sin(r + s))], fill=BLEU, width=7)
        etiquette(d, (x, y), nom, BLEU, p)
    for nom, xy in a["panneaux"]:
        etiquette(d, xy, nom, VERT, p)
    for nom, xy in a["questions"]:
        etiquette(d, xy, nom, ORANGE, p)
    sortie = RACINE / "releve" / f"releve-{etage}.jpg"
    im.save(sortie, quality=82)
    print(sortie)
