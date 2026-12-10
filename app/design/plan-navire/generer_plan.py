"""Génère le plan vectoriel du Mega Serena (profil + ponts 11 à 3) et sa base de données JSON.

Sources :
- cabines des ponts 7, 8 et 11 : géométrie réelle des SVG du check-in (docs/fournis/MSE-DECK-*.svg),
  extraite par extraire_cabines.py dans cabines-brutes.json ;
- tout le reste (coque, services, garages, escaliers, ascenseurs) : relevé à l'œil sur les captures
  de l'onglet « À bord » de l'app officielle. Ces positions sont APPROXIMATIVES (champ "source").

Repère « monde » commun à tout le navire, dans l'unité des SVG du check-in :
- X le long du navire : 0 = arrière des ponts 7-11, croissant vers la proue (≈ 1750 au bout des ponts 7-11) ;
- Y en travers : 0 = bord du haut du plan (bâbord supposé, à vérifier), 330 = bord du bas.
Les captures de l'app sont à l'échelle des SVG : 1 px d'écran ≈ 3,04 unités (575 px pour 1750 unités).

Usage : python3 generer_plan.py   (écrit plan-navire-mse.svg et navire-mse.json à côté du script)
"""
import json
import math
from pathlib import Path

ICI = Path(__file__).parent
BRUT = json.loads((ICI / "cabines-brutes.json").read_text())

# ---------- Charte (docs/recherche/entreprise-et-charte.md) ----------
NAVY = "#252B6A"
YELLOW = "#FFED00"
BLUE_GREY = "#DCE0EC"
BLUE_GREY_50 = "#F1F3F8"
GREY_300 = "#DBDCDD"
GREY_500 = "#8A8D94"
# Couleurs des zones de garage relevées sur les captures (pipette, à confirmer)
VERT, ORANGE, BLEU = "#12A74A", "#F07322", "#00AEDB"
FONT = "Montserrat, 'Helvetica Neue', Arial, sans-serif"

# ---------- Mise en page (unités monde) ----------
L = 1750            # longueur des ponts 7 à 11
W = 330             # largeur d'un pont
PAS = 410           # pas vertical entre deux ponts
X_ICONES = -560     # début de la colonne d'icônes
X_NUM = 2120        # numéros de pont à droite
VB_X0, VB_X1 = -640, 2240
Y_PROFIL = 120      # haut du bloc profil
QUILLE = 700        # ligne de quille du profil
H_NIV = 36          # hauteur d'un niveau de pont sur le profil
Y_PONTS = 900       # haut du premier pont (11)

def px_app(px):
    """Convertit une abscisse mesurée sur la capture 1 (app, x en px) vers X monde."""
    return round((px - 205) * 3.04)

def esc(s):
    return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")

def txt(x, y, s, size=14, weight=600, fill=NAVY, anchor="middle", extra=""):
    return (f'<text x="{x:.1f}" y="{y:.1f}" font-size="{size}" font-weight="{weight}" fill="{fill}" '
            f'text-anchor="{anchor}" font-family="{FONT}" {extra}>{esc(s)}</text>')

# ---------- Pictogrammes (cercle r=26, trait 3, construits sur une grille de 4) ----------
def glyph(kind):
    s = f'fill="none" stroke="{NAVY}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"'
    f = f'fill="{NAVY}"'
    g = {
        "voiture": f'<path {s} d="M-13 4 h26 v6 h-26 z M-10 4 l4 -8 h12 l4 8"/><circle {f} cx="-7" cy="11" r="2.6"/><circle {f} cx="7" cy="11" r="2.6"/>',
        "cabine": f'<path {s} d="M-14 10 v-16 M-14 2 h28 v8 M-14 -2 h28"/><rect {f} x="-11" y="-6" width="7" height="4" rx="1.5"/>',
        "cafe": f'<path {s} d="M-10 -6 h16 v8 a8 8 0 0 1 -16 0 z M6 -3 a4 4 0 0 1 0 8 M-13 13 h22"/>',
        "restaurant": f'<path {s} d="M-6 -13 v26 M-10 -13 v7 a4 4 0 0 0 8 0 v-7 M7 13 v-26 c5 4 5 12 0 14"/>',
        "bar": f'<path {s} d="M-9 -12 h18 l-9 12 z M0 0 v11 M-6 12 h12"/>',
        "self": f'<path {s} d="M-12 6 a12 12 0 0 1 24 0 z M-15 10 h30 M0 -6 v-3"/>',
        "toilettes": f'<circle {f} cx="-6" cy="-10" r="3"/><circle {f} cx="6" cy="-10" r="3"/><path {s} d="M-6 -5 v17 M6 -5 v17 M2 -4 h8 l-1 9 h-6 z"/>',
        "pmr": f'<circle {f} cx="-2" cy="-12" r="3"/><path {s} d="M-2 -7 v9 h9 l3 8 M-6 -2 a9 9 0 1 0 12 9"/>',
        "chien": f'<path {f} d="M-14 -2 l5 -8 l3 3 h10 l3 -5 l3 1 l-1 7 l3 3 l-3 2 l-3 -1 v13 h-4 v-8 h-8 v8 h-4 v-12 l-4 -1 z"/>',
        "info": f'<circle {f} cx="0" cy="-10" r="3"/><path {s} d="M0 -3 v15 M-4 12 h8 M-4 -3 h4"/>',
        "boutique": f'<path {s} d="M-11 -5 h22 l-2 17 h-18 z M-5 -5 v-3 a5 5 0 0 1 10 0 v3"/>',
        "jeux": f'<path {s} d="M-14 -5 h28 a4 4 0 0 1 4 4 l-2 9 a3 3 0 0 1 -5 1 l-3 -4 h-16 l-3 4 a3 3 0 0 1 -5 -1 l-2 -9 a4 4 0 0 1 4 -4 z M-8 -2 v6 M-11 1 h6"/><circle {f} cx="7" cy="0" r="1.8"/><circle {f} cx="11" cy="3" r="1.8"/>',
        "enfants": f'<path {s} d="M-14 10 q14 8 28 0 M-8 9 l3 -9 h11 l3 9 M-5 0 l-3 -7 l4 -5 l4 3 M6 0 l4 -5"/>',
        "spa": f'<path {s} d="M0 10 c-6 -6 -6 -14 0 -20 c6 6 6 14 0 20 z M0 10 c-10 0 -14 -6 -14 -12 c6 0 11 3 14 12 M0 10 c10 0 14 -6 14 -12 c-6 0 -11 3 -14 12"/>',
        "fauteuil": f'<path {s} d="M-9 -12 l5 16 h12 l3 9 M-4 4 l-3 9 M-1 -2 h8"/><circle {f} cx="-9" cy="-14" r="2.5"/>',
        "transat": f'<path {s} d="M-14 8 h22 l6 -14 M-10 8 v5 M6 8 v5"/><path {s} d="M-6 -8 a6 6 0 0 1 12 0 z M0 -8 v16"/>',
    }[kind]
    return g

def icone(kind, cx, cy, r=26):
    return (f'<g class="picto" data-service="{kind}" transform="translate({cx:.1f},{cy:.1f})">'
            f'<circle r="{r}" fill="#fff" stroke="{NAVY}" stroke-width="3"/>{glyph(kind)}</g>')

# ---------- Symboles des zones de garage ----------
def sym_garage(kind, x, y, s=1.0):
    t = f'transform="translate({x:.1f},{y:.1f}) scale({s})"'
    if kind == "poisson":
        return f'<path {t} fill="#fff" d="M-14 0 c6 -10 18 -10 24 0 c-6 10 -18 10 -24 0 z M10 0 l9 -8 v16 z"/><circle {t} cx="-7" cy="-2" r="1.6" fill="{VERT}"/>'
    if kind == "etoile":
        pts = []
        for i in range(10):
            a = -math.pi / 2 + i * math.pi / 5
            rr = 13 if i % 2 == 0 else 5.5
            pts.append(f"{rr*math.cos(a):.1f},{rr*math.sin(a):.1f}")
        return f'<polygon {t} fill="#fff" points="{" ".join(pts)}"/>'
    # hippocampe stylisé
    return (f'<path {t} fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" '
            f'd="M-2 -12 c8 -4 12 4 4 7 c-8 3 -9 10 -2 12 c6 2 5 8 -2 7"/><circle {t} cx="-1" cy="-12" r="4" fill="#fff"/>')

# ---------- Données des ponts ----------
def cabines_monde(deck):
    """Cabines d'un pont SVG (x en travers, y de la proue vers l'arrière) vers le repère monde."""
    res = []
    for num, (x0, y0, x1, y1) in BRUT[deck]["cabines"].items():
        res.append({"numero": num, "pont": int(deck),
                    "x": round(L - y1, 1), "y": round(x0, 1),
                    "l": round(y1 - y0, 1), "h": round(x1 - x0, 1)})
    return res

cab = {d: cabines_monde(d) for d in ("7", "8", "11")}
# Pont 11 : le SVG du check-in place les cabines vers l'arrière, l'app les montre au milieu
# (capture 1 : 500 à 610 px). On garde leur disposition relative et on recale le bloc sur l'app.
xs = [c["x"] for c in cab["11"]] + [c["x"] + c["l"] for c in cab["11"]]
decal = (px_app(500) + px_app(610)) / 2 - (min(xs) + max(xs)) / 2
for c in cab["11"]:
    c["x"] = round(c["x"] + decal, 1)

def zone_long(x):
    return "arriere" if x < L / 3 else ("centre" if x < 2 * L / 3 else "avant")

for d in cab.values():
    for c in d:
        cx, cy = c["x"] + c["l"] / 2, c["y"] + c["h"] / 2
        c["cote"] = "haut-babord?" if cy < W / 2 else "bas-tribord?"
        c["zone"] = zone_long(cx)
        c["exterieure"] = cy < 45 or cy > W - 45  # contre le bordé : hublot probable, à vérifier
        c["source"] = "SVG check-in" + (" (bloc recalé sur l'app)" if c["pont"] == 11 else "")

A = "capture app, approx."
SERVICES = [
    # pont, type, nom, X, Y
    (11, "bar", "Lido Beach Bar", px_app(262), 165),
    (11, "transat", "Pont soleil et piscines", px_app(400), 165),
    (10, "bar", "Palace (dancing bar)", px_app(275), 165),
    (10, "toilettes", "Toilettes", px_app(362), 120),
    (10, "chien", "Pet toilet (zone chiens)", px_app(485), 40),
    (9, "bar", "Yellow's", px_app(255), 165),
    (9, "bar", "Riviera Lounge", px_app(410), 70),
    (9, "toilettes", "Toilettes", px_app(455), 140),
    (9, "cafe", "Sweet Café", px_app(527), 115),
    (9, "self", "Main Street", px_app(598), 70),
    (9, "restaurant", "Dolce Vita", px_app(570), 265),
    (9, "jeux", "Game room", px_app(650), 45),
    (9, "enfants", "Kids room / Play room", px_app(700), 70),
    (9, "cafe", "Sweet Café", px_app(690), 250),
    (9, "spa", "Wellness spa", px_app(752), 285),
    (9, "fauteuil", "Fauteuils Pullman 901-930", px_app(765), 130, (px_app(778), 175, "end")),
    (8, "boutique", "Boutique shop / Promenade", px_app(425), 165),
    (7, "info", "Information", px_app(484), 165),
    (7, "chien", "Pet toilet", 22, 312, (0, W + 34, "start")),
]

ICONES_PONT = {  # colonne de gauche, telle que dans l'app
    11: ["transat", "cafe"],
    10: ["toilettes", "pmr", "bar", "chien"],
    9: ["restaurant", "cafe", "bar", "self", "jeux", "enfants", "spa", "fauteuil", "toilettes", "pmr"],
    8: ["cabine", "boutique"],
    7: ["info", "cabine", "toilettes", "pmr", "chien"],
    6: ["voiture"], 5: ["voiture"], 3: ["voiture"],
}

GARAGES = {  # pont : [(symbole, couleur, lettres, x0, x1)]
    6: [("poisson", VERT, "EF", px_app(302), px_app(462)), ("etoile", ORANGE, "CD", px_app(462), px_app(606)),
        ("hippocampe", BLEU, "AB", px_app(606), px_app(700))],
    5: [("poisson", VERT, "EF", px_app(240), px_app(440)), ("etoile", ORANGE, "CD", px_app(440), px_app(590)),
        ("hippocampe", BLEU, "AB", px_app(590), px_app(765))],
    3: [("poisson", VERT, "EF", px_app(228), px_app(380)), ("etoile", ORANGE, "CD", px_app(380), px_app(590)),
        ("hippocampe", BLEU, "AB", px_app(590), px_app(800))],
}
ESCALIERS = [px_app(x) for x in (213, 323, 620, 635, 735)]
ASCENSEURS = [px_app(x) for x in (349, 509, 655)]
PROUE = 1990  # pointe d'étrave des ponts 3 et 5

ORDRE = [11, 10, 9, 8, 7, 6, 5, 3]

def y_pont(d):
    return Y_PONTS + ORDRE.index(d) * PAS

# ---------- Dessin ----------
out = []
def add(s):
    out.append(s)

def contour_pont(d):
    if d in (5, 3):
        bow = (f"M0 0 H1600 C{PROUE-120} 0 {PROUE} 90 {PROUE} {W/2} C{PROUE} {W-90} {PROUE-120} {W} 1600 {W} H0 Z")
        extra = ""
        if d == 3:  # rampes arrière
            extra = (f'<rect x="-48" y="40" width="48" height="90" fill="#fff" stroke="{NAVY}" stroke-width="2"/>'
                     f'<rect x="-48" y="200" width="48" height="90" fill="#fff" stroke="{NAVY}" stroke-width="2"/>')
        return extra + f'<path d="{bow}" fill="#fff" stroke="{NAVY}" stroke-width="4"/>'
    return f'<rect x="0" y="0" width="{L}" height="{W}" rx="10" fill="#fff" stroke="{NAVY}" stroke-width="4"/>'

def dessin_garage(d):
    s = []
    zones = GARAGES[d]
    for sym, col, lettres, x0, x1 in zones:
        if d in (5, 3) and sym == "hippocampe":
            # la zone bleue suit l'étrave : biseau à l'avant
            p = f"M{x0} 14 H{x1-70} L{x1} 90 V{W-90} L{x1-70} {W-14} H{x0} Z"
            s.append(f'<path d="{p}" fill="{col}"/>')
        else:
            s.append(f'<rect x="{x0}" y="14" width="{x1-x0}" height="{W-28}" fill="{col}"/>')
        cx = (x0 + x1) / 2
        for k, yy in ((0, 70), (1, W - 70)):
            s.append(sym_garage(sym, cx - 36, yy, 1.4))
            s.append(txt(cx + 8, yy + 10, f"{d}{lettres[k]}", 30, 700, "#fff", "start"))
    # allée centrale
    x_a = zones[0][3] - 20
    s.append(f'<rect x="{x_a}" y="{W/2-14}" width="{zones[-1][4]-x_a-30}" height="28" fill="#fff" stroke="{NAVY}" stroke-width="1.5"/>')
    return "".join(s)

def dessin_cabines(d):
    s = []
    for c in cab[str(d)]:
        s.append(f'<g class="cabine" data-cabine="{c["numero"]}" data-pont="{d}">'
                 f'<rect x="{c["x"]}" y="{c["y"]}" width="{c["l"]}" height="{c["h"]}" fill="#fff" stroke="{NAVY}" stroke-width="1.3"/>'
                 + txt(c["x"] + c["l"] / 2, c["y"] + c["h"] / 2 + 3, c["numero"], 7.5, 600)
                 + "</g>")
    return "".join(s)

def dessin_services(d):
    s = []
    for p, kind, nom, x, y, *lab in SERVICES:
        if p != d:
            continue
        lx, ly, ancre = lab[0] if lab else (x, y + 42 if y < W - 60 else y - 32, "middle")
        s.append(f'<g class="service" data-service="{kind}" data-nom="{esc(nom)}">'
                 + icone(kind, x, y, 22 if not lab or ancre != "start" else 16)
                 + txt(lx, ly, nom, 15, 700, NAVY, ancre)
                 + "</g>")
    return "".join(s)

def dessin_superstructure(d):
    """Repères neutres des ponts sans cabines numérotées (approx. d'après captures)."""
    s = []
    if d == 11:
        for x in (px_app(392), px_app(443), px_app(667)):
            for y in (36, W - 36):
                s.append(f'<ellipse cx="{x}" cy="{y}" rx="66" ry="20" fill="{BLUE_GREY_50}" stroke="{NAVY}" stroke-width="1.5"/>')
    if d == 10:
        s.append(f'<rect x="{px_app(222)}" y="40" width="{px_app(345)-px_app(222)}" height="250" fill="none" stroke="{NAVY}" stroke-width="1.5"/>')
        for i in range(10):  # rangées de fauteuils
            x = px_app(515) + i * 30
            s.append(f'<rect x="{x}" y="70" width="22" height="80" fill="none" stroke="{NAVY}" stroke-width="1.2"/>')
            s.append(f'<rect x="{x}" y="180" width="22" height="80" fill="none" stroke="{NAVY}" stroke-width="1.2"/>')
    if d == 9:
        for x in (px_app(372), px_app(510), px_app(620)):
            s.append(f'<line x1="{x}" y1="0" x2="{x}" y2="{W}" stroke="{NAVY}" stroke-width="1.5"/>')
    return "".join(s)

# En-tête
add(txt(VB_X0 + 40, 70, "Mega Serena", 56, 700, NAVY, "start"))
add(txt(VB_X0 + 40, 108, "Plan du navire · reconstruction vectorielle pour le hackathon (document de travail, non officiel)", 18, 500, GREY_500, "start"))

# ---------- Profil ----------
def y_niv(k):
    return QUILLE - 30 - H_NIV * (k - 1)

prof = []
# coque basse (jusqu'au pont 6) avec étrave
coque = (f"M-30 {y_niv(6)} L-30 {QUILLE-60} Q-10 {QUILLE} 120 {QUILLE} L1780 {QUILLE} "
         f"Q1840 {QUILLE+8} 1880 {QUILLE-10} Q1915 {QUILLE-40} 1880 {QUILLE-70} L{PROUE} {y_niv(6)} Z")
prof.append(f'<path d="{coque}" fill="{BLUE_GREY}" stroke="{NAVY}" stroke-width="3"/>')
# superstructure ponts 7 à 12
sup = (f"M-10 {y_niv(6)} L-10 {y_niv(12)} L1680 {y_niv(12)} L1700 {y_niv(11)} L1840 {y_niv(10)} "
       f"L1900 {y_niv(8)} L{PROUE-40} {y_niv(6)} Z")
prof.append(f'<path d="{sup}" fill="{BLUE_GREY}" stroke="{NAVY}" stroke-width="3"/>')
# cheminée et mât
prof.append(f'<path d="M{px_app(395)} {y_niv(12)} L{px_app(410)} {y_niv(12)-110} L{px_app(470)} {y_niv(12)-110} L{px_app(480)} {y_niv(12)} Z" fill="{BLUE_GREY}" stroke="{NAVY}" stroke-width="3"/>')
prof.append(f'<rect x="{px_app(400)}" y="{y_niv(12)-120}" width="{px_app(475)-px_app(400)}" height="14" fill="{NAVY}"/>')
prof.append(f'<path d="M{px_app(700)} {y_niv(12)} L{px_app(705)} {y_niv(12)-100} M{px_app(690)} {y_niv(12)-70} H{px_app(730)}" stroke="{NAVY}" stroke-width="4" fill="none"/>')
# lignes de pont et numéros
for k in range(1, 13):
    y = y_niv(k)
    prof.append(f'<line x1="0" y1="{y}" x2="1880" y2="{y}" stroke="{GREY_500}" stroke-width="1" opacity="0.5"/>')
    prof.append(f'<line x1="1900" y1="{y}" x2="{X_NUM-20}" y2="{y}" stroke="{NAVY}" stroke-width="1.2" stroke-dasharray="4 4"/>')
    prof.append(txt(X_NUM, y + 5, str(k), 15, 700, NAVY, "start"))
# zones de garage sur le profil (ponts 3, 5, 6)
for d in (3, 5, 6):
    for sym, col, _, x0, x1 in GARAGES[d]:
        prof.append(f'<rect x="{x0}" y="{y_niv(d+1)+6}" width="{x1-x0}" height="{H_NIV-12}" fill="{col}" opacity="0.85"/>')
# plages de cabines calculées depuis les données
for d in (7, 8, 11):
    groupes = {}
    for c in cab[str(d)]:
        groupes.setdefault(c["numero"][:-2], []).append(c)
    for g in groupes.values():
        nums = sorted(int(c["numero"]) for c in g)
        xm = sum(c["x"] + c["l"] / 2 for c in g) / len(g)
        prof.append(txt(xm, y_niv(d + 1) + 24, f"{nums[0]} – {nums[-1]}", 15, 600))
# escaliers (au-dessus) et ascenseurs (en dessous)
for x in ESCALIERS:
    prof.append(f'<line x1="{x}" y1="{y_niv(12)-60}" x2="{x}" y2="{y_niv(3)}" stroke="{NAVY}" stroke-width="2"/>')
    prof.append(f'<g transform="translate({x},{y_niv(12)-82})"><circle r="20" fill="#fff" stroke="{NAVY}" stroke-width="3"/>'
                f'<path d="M-10 8 h6 v-6 h6 v-6 h6 v-6" fill="none" stroke="{NAVY}" stroke-width="3" stroke-linejoin="round"/></g>')
for x in ASCENSEURS:
    prof.append(f'<line x1="{x}" y1="{y_niv(3)}" x2="{x}" y2="{QUILLE+40}" stroke="{NAVY}" stroke-width="2"/>')
    prof.append(f'<g transform="translate({x},{QUILLE+62})"><circle r="20" fill="#fff" stroke="{NAVY}" stroke-width="3"/>'
                f'<rect x="-8" y="-11" width="16" height="22" rx="2" fill="none" stroke="{NAVY}" stroke-width="2.4"/>'
                f'<path d="M-4 -3 l4 -5 l4 5 M-4 3 l4 5 l4 -5" fill="none" stroke="{NAVY}" stroke-width="2"/></g>')
add(f'<g id="profil">{"".join(prof)}</g>')

# ---------- Ponts ----------
for d in ORDRE:
    y0 = y_pont(d)
    corps = [contour_pont(d)]
    if d in GARAGES:
        corps.append(dessin_garage(d))
    corps.append(dessin_superstructure(d))
    if str(d) in cab:
        corps.append(dessin_cabines(d))
    corps.append(dessin_services(d))
    add(f'<g id="pont-{d}" class="pont" data-pont="{d}" transform="translate(0,{y0})">{"".join(corps)}</g>')
    # numéro de pont
    add(txt(X_NUM + 10, y0 + W / 2 + 28, str(d), 80, 800, NAVY, "middle"))
    # colonne d'icônes, en grille de 4 par ligne
    ics = ICONES_PONT[d]
    lignes = math.ceil(len(ics) / 4)
    for i, k in enumerate(ics):
        r, col = divmod(i, 4)
        cy = y0 + W / 2 - (lignes - 1) * 34 + r * 68
        add(icone(k, X_ICONES + col * 68, cy))

# ---------- Légende ----------
yl = Y_PONTS + len(ORDRE) * PAS + 20
leg = [
    (VERT, "Garage poisson (E / F)"), (ORANGE, "Garage étoile (C / D)"), (BLEU, "Garage hippocampe (A / B)"),
]
for i, (c, t) in enumerate(leg):
    add(f'<rect x="{VB_X0 + 40 + i*520}" y="{yl}" width="40" height="28" fill="{c}"/>')
    add(txt(VB_X0 + 95 + i*520, yl + 21, t, 18, 600, NAVY, "start"))
add(txt(VB_X0 + 40, yl + 75,
        "Cabines des ponts 7, 8 et 11 : géométrie des SVG du check-in. Services, garages, escaliers et ascenseurs : "
        "positions relevées sur l'app (approximatives).", 16, 500, GREY_500, "start"))
H_TOTAL = yl + 110

svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{VB_X0} 0 {VB_X1-VB_X0} {H_TOTAL}" '
       f'width="{(VB_X1-VB_X0)/2:.0f}" height="{H_TOTAL/2:.0f}" data-navire="MSE">'
       f'<title>Mega Serena · plan du navire (reconstruction)</title>'
       f'<rect x="{VB_X0}" y="0" width="{VB_X1-VB_X0}" height="{H_TOTAL}" fill="#fff"/>'
       + "".join(out) + "</svg>")
(ICI / "plan-navire-mse.svg").write_text(svg)

# ---------- Base de données ----------
data = {
    "navire": {"code": "MSE", "nom": "Mega Serena"},
    "repere": {"unite": "unité des SVG du check-in (≈ px)", "x": "0 = arrière des ponts 7-11, vers la proue",
               "y": "0 = bord haut du plan (bâbord supposé, à vérifier), 330 = bord bas", "longueur_ponts_7_11": L, "largeur": W},
    "ponts": [{"numero": d, "contour": "proue" if d in (3, 5) else "rectangle",
               "pictos_app": ICONES_PONT[d]} for d in ORDRE],
    "cabines": [c for d in ("11", "8", "7") for c in cab[d]],
    "services": [{"pont": p, "type": k, "nom": n, "x": x, "y": y, "source": A} for p, k, n, x, y, *_ in SERVICES],
    "garages": [{"pont": d, "symbole": s, "zones": [f"{d}{l}" for l in lettres], "x0": x0, "x1": x1, "source": A}
                for d, zs in GARAGES.items() for s, _, lettres, x0, x1 in zs],
    "escaliers": [{"x": x, "ponts": "3 à 12", "source": A} for x in ESCALIERS],
    "ascenseurs": [{"x": x, "ponts": "3 à 12", "source": A} for x in ASCENSEURS],
}
(ICI / "navire-mse.json").write_text(json.dumps(data, ensure_ascii=False, indent=1))
print(f"{len(data['cabines'])} cabines, {len(SERVICES)} services, SVG {H_TOTAL:.0f} unités de haut")
