#!/usr/bin/env python3
"""Génère les maquettes FigCraft du projet « Le navire interactif ».

Sortie : design/maquettes/navire-interactif.figcraft (FigCraft, ouvrable aussi en .fig)
         design/maquettes/rendus/*.png (un PNG par écran, pour la revue et le pitch)

Usage (depuis app/) : python3 design/maquettes/generer_maquettes.py

Pages :
  0 · Ressources        images de référence (photos, rendus, image de la vidéo)
  1 · Enregistrement web  le choix de cabine dans le tunnel GWT (1440 × 900)
  2 · Mobile à bord      le module « À bord » de l'app React Native (402 × 874)

Données : la réservation reprend celle de la vidéo remise par Corsica Ferries
(Toulon → Bastia, 20/11/2026, 3 adultes, Dacia Sandero, cabine sans hublot, 142,34 €).
Les numéros de cabine et les états viennent de la vidéo et de MSE-DECK-11.svg ; les
contenus des ponts viennent du panneau photographié à bord et du plan de l'app.
Tout le reste (raisons des recommandations, état de la mer, point de rassemblement)
est marqué « exemple » dans les écrans.
"""

import hashlib
import json
import random
import re
import subprocess
import sys
import tempfile
from pathlib import Path

ICI = Path(__file__).resolve().parent
APP = ICI.parent.parent
RACINE = APP.parent
SORTIE = ICI / "navire-interactif.figcraft"
RENDUS = ICI / "rendus"
POLICES = ICI / "polices"

# ─────────────────────────── Jetons de design ───────────────────────────
# Couleurs sourcées dans docs/recherche/entreprise-et-charte.md (B.2), plus quelques
# nuances calculées pour les fonds et le texte secondaire (contraste AA sur blanc).
NAVY = "#252B6A"
NAVY_DARK = "#1B2056"
YELLOW = "#FFED00"
YELLOW_SOFT = "#FFF8B8"
BG = "#F4F5FA"
SURFACE = "#FFFFFF"
LINE = "#DCE0EC"
SUBTLE = "#EEF0F7"
MUTED = "#555A7A"
FAINT = "#8A8D94"
SUCCESS = "#1F7A47"
SUCCESS_BG = "#E3F4EA"
WARN_BG = "#FFF4E0"
WARN = "#8A4B00"
SEA = "#2F6FA3"
SEA_BG = "#E4EEF7"
G_GREEN = "#13A04A"  # garages : couleurs du plan de l'app (zones E/F, C/D, A/B)
G_ORANGE = "#F07A21"
G_BLUE = "#2BA6DE"
APP_BG = "#F2F2F5"

FAM = {400: "Montserrat", 500: "Montserrat Medium", 600: "Montserrat SemiBold", 700: "Montserrat", 800: "Montserrat ExtraBold"}

# ─────────────────────────── Icônes (grille 24) ───────────────────────────
ICONS = {
    "check": "M20 6 L9 17 L4 12",
    "x": "M18 6 L6 18 M6 6 L18 18",
    "chev_r": "M9 18 L15 12 L9 6",
    "chev_l": "M15 18 L9 12 L15 6",
    "chev_d": "M6 9 L12 15 L18 9",
    "arrow_r": "M5 12 H19 M12 5 L19 12 L12 19",
    "arrow_up": "M12 19 V5 M5 12 L12 5 L19 12",
    "search": "M19 11 A8 8 0 1 1 3 11 A8 8 0 1 1 19 11 M21 21 L16.7 16.7",
    "mic": "M12 2 A3 3 0 0 0 9 5 V12 A3 3 0 0 0 15 12 V5 A3 3 0 0 0 12 2 Z M19 10 V12 A7 7 0 0 1 5 12 V10 M12 19 V22",
    "send": "M22 2 L11 13 M22 2 L15 22 L11 13 L2 9 Z",
    "pin": "M20 10 C20 16 12 22 12 22 C12 22 4 16 4 10 A8 8 0 0 1 20 10 Z M15 10 A3 3 0 1 1 9 10 A3 3 0 1 1 15 10",
    "bed": "M2 4 V20 M2 8 H20 A2 2 0 0 1 22 10 V20 M2 17 H22 M6 8 V17",
    "car": "M5 17 H3 V12 L5.5 6.5 A2 2 0 0 1 7.3 5.5 H16.7 A2 2 0 0 1 18.5 6.5 L21 12 V17 H19 M9 17 H15 M3 12 H21 M9 17 A2 2 0 1 1 5 17 A2 2 0 1 1 9 17 M19 17 A2 2 0 1 1 15 17 A2 2 0 1 1 19 17",
    "users": "M16 21 V19 A4 4 0 0 0 12 15 H6 A4 4 0 0 0 2 19 V21 M13 7 A4 4 0 1 1 5 7 A4 4 0 1 1 13 7 M22 21 V19 A4 4 0 0 0 19 15.13 M16 3.13 A4 4 0 0 1 16 10.88",
    "paw": "M11 6 A2 2.5 0 1 1 7 6 A2 2.5 0 1 1 11 6 M17 6 A2 2.5 0 1 1 13 6 A2 2.5 0 1 1 17 6 M7 11.5 A2 2.5 0 1 1 3 11.5 A2 2.5 0 1 1 7 11.5 M21 11.5 A2 2.5 0 1 1 17 11.5 A2 2.5 0 1 1 21 11.5 M12 12 C9 12 7 16 7 18 C7 20 9 21 12 20 C15 21 17 20 17 18 C17 16 15 12 12 12 Z",
    "stairs": "M3 20 H8 V15 H13 V10 H18 V5 H21",
    "elevator": "M5 3 H19 V21 H5 Z M9 9.5 L12 6.5 L15 9.5 M9 14.5 L12 17.5 L15 14.5",
    "utensils": "M3 2 V9 A2 2 0 0 0 5 11 H9 A2 2 0 0 0 11 9 V2 M7 2 V22 M21 15 V2 A5 5 0 0 0 16 7 V13 A2 2 0 0 0 18 15 H21 Z M21 15 V22",
    "glass": "M8 22 H16 M12 11 V22 M19 3 L12 11 L5 3 Z",
    "bag": "M6 2 L3 6 V20 A2 2 0 0 0 5 22 H19 A2 2 0 0 0 21 20 V6 L18 2 Z M3 6 H21 M16 10 A4 4 0 0 1 8 10",
    "smile": "M22 12 A10 10 0 1 1 2 12 A10 10 0 1 1 22 12 M8 14 C8 14 9.5 16 12 16 C14.5 16 16 14 16 14 M9 9 H9.01 M15 9 H15.01",
    "info": "M22 12 A10 10 0 1 1 2 12 A10 10 0 1 1 22 12 M12 16 V12 M12 8 H12.01",
    "checkc": "M22 12 A10 10 0 1 1 2 12 A10 10 0 1 1 22 12 M9 12 L11 14 L15 10",
    "lock": "M5 11 H19 V22 H5 Z M7 11 V7 A5 5 0 0 1 17 7 V11",
    "unlock": "M5 11 H19 V22 H5 Z M7 11 V7 A5 5 0 0 1 16.9 6",
    "scan": "M3 7 V5 A2 2 0 0 1 5 3 H7 M17 3 H19 A2 2 0 0 1 21 5 V7 M21 17 V19 A2 2 0 0 1 19 21 H17 M7 21 H5 A2 2 0 0 1 3 19 V17 M7 12 H17",
    "waves": "M2 6 C2.6 6.5 3.2 7 4.5 7 C7 7 7 5 9.5 5 C12.1 5 11.9 7 14.5 7 C17 7 17 5 19.5 5 C20.8 5 21.4 5.5 22 6 M2 12 C2.6 12.5 3.2 13 4.5 13 C7 13 7 11 9.5 11 C12.1 11 11.9 13 14.5 13 C17 13 17 11 19.5 11 C20.8 11 21.4 11.5 22 12 M2 18 C2.6 18.5 3.2 19 4.5 19 C7 19 7 17 9.5 17 C12.1 17 11.9 19 14.5 19 C17 19 17 17 19.5 17 C20.8 17 21.4 17.5 22 18",
    "moon": "M12 3 A6 6 0 0 0 21 12 A9 9 0 1 1 12 3 Z",
    "quiet": "M11 5 L6 9 H2 V15 H6 L11 19 Z M22 9 L16 15 M16 9 L22 15",
    "wheelchair": "M14 4 A2 2 0 1 1 10 4 A2 2 0 1 1 14 4 M12 7 V13 H17 L19 18 M8.5 10.5 A6 6 0 1 0 15 19",
    "sparkles": "M12 3 L13.9 8.1 L19 10 L13.9 11.9 L12 17 L10.1 11.9 L5 10 L10.1 8.1 Z M19 3 V7 M17 5 H21 M5 17 V21 M3 19 H7",
    "nav": "M3 11 L22 2 L13 21 L11 13 Z",
    "menu": "M4 6 H20 M4 12 H20 M4 18 H20",
    "layers": "M12 2 L2 7 L12 12 L22 7 Z M2 17 L12 22 L22 17 M2 12 L12 17 L22 12",
    "cube": "M21 16 V8 L12 3 L3 8 V16 L12 21 Z M3.3 7 L12 12 L20.7 7 M12 22 V12",
    "list": "M8 6 H21 M8 12 H21 M8 18 H21 M3 6 H3.01 M3 12 H3.01 M3 18 H3.01",
    "map": "M3 6 L9 3 L15 6 L21 3 V18 L15 21 L9 18 L3 21 Z M9 3 V18 M15 6 V21",
    "shield": "M12 22 C12 22 20 18 20 12 V5 L12 2 L4 5 V12 C4 18 12 22 12 22 Z",
    "door": "M3 21 H21 M5 21 V3 H19 V21 M15 12 H15.01",
    "sun": "M16 12 A4 4 0 1 1 8 12 A4 4 0 1 1 16 12 M12 2 V4 M12 20 V22 M4.9 4.9 L6.3 6.3 M17.7 17.7 L19.1 19.1 M2 12 H4 M20 12 H22 M6.3 17.7 L4.9 19.1 M19.1 4.9 L17.7 6.3",
    "volume": "M11 5 L6 9 H2 V15 H6 L11 19 Z M15.5 8.5 A5 5 0 0 1 15.5 15.5 M19 5 A10 10 0 0 1 19 19",
    "text": "M4 7 V4 H20 V7 M9 20 H15 M12 4 V20",
    "share": "M4 12 V20 H20 V12 M16 6 L12 2 L8 6 M12 2 V15",
    "ticket": "M2 9 A3 3 0 0 1 2 15 V17 A2 2 0 0 0 4 19 H20 A2 2 0 0 0 22 17 V15 A3 3 0 0 1 22 9 V7 A2 2 0 0 0 20 5 H4 A2 2 0 0 0 2 7 Z M13 5 V7 M13 17 V19 M13 11 V13",
    "user": "M19 21 V19 A4 4 0 0 0 15 15 H9 A4 4 0 0 0 5 19 V21 M16 7 A4 4 0 1 1 8 7 A4 4 0 1 1 16 7",
    "ship": "M2 21 C2.6 21.5 3.2 22 4.5 22 C7 22 7 20 9.5 20 C10.8 20 11.4 20.5 12 21 C12.6 21.5 13.2 22 14.5 22 C17 22 17 20 19.5 20 C20.8 20 21.4 20.5 22 21 M19.4 20 A11.6 11.6 0 0 0 21 14 L12 10 L3 14 C3 16.9 3.9 19.3 5.8 21.8 M19 13 V7 A2 2 0 0 0 17 5 H7 A2 2 0 0 0 5 7 V13 M12 10 V14 M12 2 V5",
    "bell": "M6 8 A6 6 0 0 1 18 8 C18 15 21 17 21 17 H3 C3 17 6 15 6 8 M10.3 21 A1.94 1.94 0 0 0 13.7 21",
    "clock": "M22 12 A10 10 0 1 1 2 12 A10 10 0 1 1 22 12 M12 6 V12 L16 14",
    "star": "M12 2 L15.1 8.3 L22 9.3 L17 14.1 L18.2 21 L12 17.8 L5.8 21 L7 14.1 L2 9.3 L8.9 8.3 Z",
    "phone": "M7 2 H17 A2 2 0 0 1 19 4 V20 A2 2 0 0 1 17 22 H7 A2 2 0 0 1 5 20 V4 A2 2 0 0 1 7 2 Z M12 18 H12.01",
    "wifi_off": "M2 2 L22 22 M8.5 16.5 A5 5 0 0 1 15.5 16.5 M5 12.9 A10 10 0 0 1 9.2 10.3 M19 12.9 A10 10 0 0 0 16.4 11.2 M2 8.8 A15 15 0 0 1 6.5 6 M22 8.8 A15 15 0 0 0 10.7 5.1 M12 20 H12.01",
    "download": "M21 15 V19 A2 2 0 0 1 19 21 H5 A2 2 0 0 1 3 19 V15 M7 10 L12 15 L17 10 M12 15 V3",
    "eye": "M2 12 C2 12 5 5 12 5 C19 5 22 12 22 12 C22 12 19 19 12 19 C5 19 2 12 2 12 Z M15 12 A3 3 0 1 1 9 12 A3 3 0 1 1 15 12",
    "code": "M16 18 L22 12 L16 6 M8 6 L2 12 L8 18",
}

_NUM = re.compile(r"[MmLlHhVvCcSsQqTtAaZz]|-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?")


def scale_path(d, s, dx=0.0, dy=0.0):
    """Met à l'échelle un chemin SVG (commandes absolues ou relatives, arcs compris)."""
    out, cmd, args = [], None, []

    def flush():
        if cmd is None:
            return
        absolu = cmd.isupper()
        if cmd in "Aa":
            for i in range(0, len(args), 7):
                rx, ry, rot, la, sw, x, y = args[i : i + 7]
                ox, oy = (dx, dy) if absolu else (0, 0)
                out.append(f"{cmd} {rx*s:.3f} {ry*s:.3f} {rot:g} {int(la)} {int(sw)} {x*s+ox:.3f} {y*s+oy:.3f}")
        elif cmd in "Zz":
            out.append(cmd)
        else:
            sc = []
            for i, v in enumerate(args):
                if cmd in "Hh":
                    sc.append(v * s + (dx if absolu else 0))
                elif cmd in "Vv":
                    sc.append(v * s + (dy if absolu else 0))
                else:
                    sc.append(v * s + ((dx if i % 2 == 0 else dy) if absolu else 0))
            out.append(cmd + " " + " ".join(f"{v:.3f}" for v in sc))

    for tok in _NUM.findall(d):
        if tok.isalpha():
            flush()
            cmd, args = tok, []
        else:
            args.append(float(tok))
    flush()
    return " ".join(out)


# ─────────────────────────── Fabriques de nœuds ───────────────────────────


def T(s, size=16, w=400, c=NAVY, **kw):
    props = {"fontFamily": "Montserrat", "fontWeight": w, "fontSize": size, "fill": c}
    if "lh" in kw:
        props["lineHeight"] = kw.pop("lh")
    if kw.pop("fill_w", False):
        props["sizingH"] = "fill"
        props["textAutoResize"] = "height"
    props.update(kw)
    return {"type": "text", "text": s, "name": s[:40], "props": props}


def TW(s, size=16, w=400, c=NAVY, **kw):
    """Texte qui remplit la largeur de son parent et passe à la ligne."""
    kw.setdefault("lh", "150%")
    return T(s, size, w, c, fill_w=True, **kw)


def F(*children, name="Bloc", d="vertical", gap=0, pad=0, fill=None, r=0, w=None, h=None, sh=None, sv=None,
      main=None, cross=None, stroke=None, sw=1, fx=None, clip=None, absolute=False, x=None, y=None, wrap=None, dash=None, opacity=None):
    props = {"layout": d, "gap": gap, "padding": pad, "fills": [fill] if fill else []}
    if r:
        props["cornerRadius"] = r
    if sh:
        props["sizingH"] = sh
    elif w is not None:
        props["sizingH"] = "fixed"
    else:
        props["sizingH"] = "hug"
    if sv:
        props["sizingV"] = sv
    elif h is not None:
        props["sizingV"] = "fixed"
    else:
        props["sizingV"] = "hug"
    if main:
        props["mainAlign"] = main
    if cross:
        props["crossAlign"] = cross
    if stroke:
        props["strokes"] = [stroke]
        props["strokeWeight"] = sw
        props["strokeAlign"] = "inside"
    if dash:
        props["dashes"] = dash
    if fx:
        props["effects"] = fx
    if clip is not None:
        props["clip"] = clip
    if absolute:
        props["absolute"] = True
    if wrap:
        props["wrap"] = True
    if opacity is not None:
        props["opacity"] = opacity
    node = {"type": "frame", "name": name, "props": props, "children": [c for c in children if c]}
    if w is not None:
        node["width"] = w
    if h is not None:
        node["height"] = h
    if x is not None:
        node["x"] = x
    if y is not None:
        node["y"] = y
    return node


def BOX(*children, w, h, name="Zone", fill=None, r=0, stroke=None, sw=1, clip=True, x=None, y=None, absolute=False, fx=None):
    """Cadre sans mise en page automatique : les enfants sont placés en x, y."""
    props = {"fills": [fill] if fill else [], "clip": clip}
    if r:
        props["cornerRadius"] = r
    if stroke:
        props["strokes"] = [stroke]
        props["strokeWeight"] = sw
        props["strokeAlign"] = "inside"
    if absolute:
        props["absolute"] = True
    if fx:
        props["effects"] = fx
    node = {"type": "frame", "name": name, "width": w, "height": h, "props": props, "children": [c for c in children if c]}
    if x is not None:
        node["x"] = x
    if y is not None:
        node["y"] = y
    return node


def RECT(w, h, fill=None, r=0, x=None, y=None, stroke=None, sw=1, name="Forme", dash=None, opacity=None, absolute=False, sh=None):
    props = {"fills": [fill] if fill else []}
    if r:
        props["cornerRadius"] = r
    if stroke:
        props["strokes"] = [stroke]
        props["strokeWeight"] = sw
        props["strokeAlign"] = "inside"
    if dash:
        props["dashes"] = dash
    if opacity is not None:
        props["opacity"] = opacity
    if absolute:
        props["absolute"] = True
    if sh:
        props["sizingH"] = sh
    n = {"type": "rectangle", "name": name, "width": w, "height": h, "props": props}
    if x is not None:
        n["x"] = x
    if y is not None:
        n["y"] = y
    return n


def CIRCLE(dia, fill=None, x=None, y=None, stroke=None, sw=1, name="Cercle", absolute=False):
    props = {"fills": [fill] if fill else []}
    if stroke:
        props["strokes"] = [stroke]
        props["strokeWeight"] = sw
    if absolute:
        props["absolute"] = True
    n = {"type": "ellipse", "name": name, "width": dia, "height": dia, "props": props}
    if x is not None:
        n["x"] = x
    if y is not None:
        n["y"] = y
    return n


def VEC(path, fill=None, stroke=None, sw=1.5, x=0, y=0, name="Tracé", dash=None, cap="round", opacity=None):
    props = {"fills": [fill] if fill else [], "strokes": [stroke] if stroke else [], "strokeWeight": sw,
             "strokeCap": cap, "strokeJoin": "round"}
    if dash:
        props["dashes"] = dash
    if opacity is not None:
        props["opacity"] = opacity
    return {"type": "vector", "name": name, "path": path, "x": x, "y": y, "props": props}


def ICON(name, size=20, color=NAVY, sw=None):
    s = size / 24
    weight = sw if sw else max(1.4, 2 * s)
    return BOX(VEC(scale_path(ICONS[name], s), stroke=color, sw=weight, x=0, y=0, name=name),
               w=size, h=size, name=f"icône {name}", clip=False)


IMAGES = {}


def IMG(key, w, h, r=0, name=None, sh=None):
    props = {"cornerRadius": r} if r else {}
    if key in IMAGES:
        props["fills"] = [{"type": "image", "image": IMAGES[key], "scale_mode": "fill"}]
    else:
        props["fills"] = [SUBTLE]
    if sh:
        props["sizingH"] = sh
    return {"type": "rectangle", "name": name or f"photo {key}", "width": w, "height": h, "props": props}


SHADOW = [{"type": "dropShadow", "color": "#1B205614", "offset": [0, 4], "radius": 16, "spread": 0}]
SHADOW_HI = [{"type": "dropShadow", "color": "#1B205629", "offset": [0, 12], "radius": 32, "spread": 0}]

# ─────────────────────────── Composants ───────────────────────────


def chip(label, icon=None, on=False, small=False, color=None, bg=None):
    size = 13 if small else 15
    fg = color or (NAVY if not on else NAVY)
    fill = bg or (YELLOW if on else SURFACE)
    kids = []
    if on and not icon:
        kids.append(ICON("check", 14 if small else 16, NAVY, 2.2))
    if icon:
        kids.append(ICON(icon, 14 if small else 18, fg))
    kids.append(T(label, size, 600 if on else 500, fg))
    return F(*kids, name=f"chip {label}", d="horizontal", gap=6, pad=[6, 12, 6, 12] if small else [10, 16, 10, 16],
             fill=fill, r=999, cross="center", stroke=None if on else LINE, sw=1.5)


def button(label, kind="primary", icon=None, full=False, size="m", icon_right=None, name=None):
    pad = {"s": [10, 16, 10, 16], "m": [14, 22, 14, 22], "l": [18, 28, 18, 28]}[size]
    fs = {"s": 13, "m": 15, "l": 17}[size]
    fill, fg, stroke = {
        "primary": (YELLOW, NAVY, None),
        "navy": (NAVY, SURFACE, None),
        "secondary": (SURFACE, NAVY, NAVY),
        "ghost": (None, NAVY, None),
        "soft": (SUBTLE, NAVY, None),
    }[kind]
    kids = []
    if icon:
        kids.append(ICON(icon, fs + 4, fg))
    kids.append(T(label, fs, 700, fg, letterSpacing="2%"))
    if icon_right:
        kids.append(ICON(icon_right, fs + 4, fg))
    return F(*kids, name=name or f"bouton {label}", d="horizontal", gap=8, pad=pad, fill=fill, r=12, cross="center",
             main="center", stroke=stroke, sw=1.5, sh="fill" if full else None)


def tag(label, fg=NAVY, bg=SUBTLE, icon=None, size=12):
    kids = [ICON(icon, size + 2, fg)] if icon else []
    kids.append(T(label, size, 600, fg))
    return F(*kids, name=f"étiquette {label}", d="horizontal", gap=4, pad=[4, 8, 4, 8], fill=bg, r=6, cross="center")


def card(*children, pad=24, gap=16, w=None, sh="fill", fill=SURFACE, name="Carte", r=16, stroke=None, fx=SHADOW, d="vertical", cross=None, main=None, sv=None, h=None):
    return F(*children, name=name, d=d, gap=gap, pad=pad, fill=fill, r=r, w=w, sh=None if w else sh, fx=fx,
             stroke=stroke, sw=1, cross=cross, main=main, sv=sv, h=h)


def icon_tile(icon, size=40, fg=NAVY, bg=SUBTLE, r=12):
    return F(ICON(icon, int(size * 0.5), fg), name=f"pastille {icon}", w=size, h=size, fill=bg, r=r, main="center", cross="center")


def example_tag():
    return tag("Données d'exemple", WARN, WARN_BG, "info", 11)


# Profil du navire (vue de côté) : bandes de ponts, pont et point mis en évidence.
DECKS_ORDER = [3, 5, 6, 7, 8, 9, 10, 11]


def ship_profile(w, h, deck=None, dot=None, label=None):
    kids = []
    hull_top, hull_bot = 0.56 * h, 0.9 * h
    sup_top = 0.12 * h
    # coque
    hull = f"M {0.02*w:.1f} {hull_top:.1f} L {0.985*w:.1f} {hull_top:.1f} L {0.93*w:.1f} {hull_bot:.1f} L {0.07*w:.1f} {hull_bot:.1f} Z"
    kids.append(VEC(hull, fill=YELLOW, stroke=NAVY, sw=1.5, name="coque"))
    sup = f"M {0.07*w:.1f} {hull_top:.1f} L {0.07*w:.1f} {sup_top+6:.1f} Q {0.07*w:.1f} {sup_top:.1f} {0.09*w:.1f} {sup_top:.1f} L {0.8*w:.1f} {sup_top:.1f} Q {0.9*w:.1f} {sup_top:.1f} {0.92*w:.1f} {hull_top:.1f} Z"
    kids.append(VEC(sup, fill=SURFACE, stroke=NAVY, sw=1.5, name="superstructure"))
    kids.append(RECT(0.06 * w, 0.1 * h, YELLOW, 2, x=0.52 * w, y=sup_top - 0.1 * h, stroke=NAVY, sw=1.2, name="cheminée"))
    # bandes de ponts : 3 dans la coque, 5 dans la superstructure
    bands = {}
    hb = (hull_bot - hull_top) / 3
    for i, dk in enumerate([6, 5, 3]):
        bands[dk] = (hull_top + i * hb, hb, 0.1 * w, 0.82 * w)
    sb = (hull_top - sup_top) / 5
    for i, dk in enumerate([11, 10, 9, 8, 7]):
        bands[dk] = (sup_top + i * sb, sb, 0.08 * w, 0.83 * w)
    for dk, (yy, hh, x0, ww) in bands.items():
        if dk != 3:
            kids.append(VEC(f"M {x0:.1f} {yy+hh:.1f} H {x0+ww:.1f}", stroke=NAVY, sw=0.6, name=f"ligne pont {dk}", opacity=0.35))
    if deck in bands:
        yy, hh, x0, ww = bands[deck]
        kids.append(RECT(ww, hh - 2, NAVY, 2, x=x0, y=yy + 1, name=f"pont {deck} en évidence", opacity=0.85))
        if dot is not None:
            cx = x0 + dot * ww
            kids.append(CIRCLE(14, YELLOW, x=cx - 7, y=yy + hh / 2 - 7, stroke=NAVY, sw=2, name="emplacement"))
    if label:
        kids.append(T(label, 11, 600, MUTED, x=0))
    return BOX(*kids, w=w, h=h, name="profil du navire", clip=False)


# Plan de pont vu de dessus (proue à droite en horizontal, en haut en vertical).
DECK11 = {
    "haut": list(range(1151, 1163)),  # rangée contre la coque (hublot)
    "bas": list(range(1181, 1193)),
    "int1": list(range(1163, 1175)),  # cabines intérieures
    "int2": list(range(1175, 1181)),
}
DISPO = {1164, 1165, 1167, 1168, 1170, 1171, 1172, 1173, 1174}  # vidéo, vue « Arrière »


def deck_plan(w, h, vertical=False, selected=None, recommended=(), default=1169, show_numbers=True, route=None, you=None, pois=None, dim_others=False, zones=None):
    def P(u, v):
        return (v * w, (1 - u) * h) if vertical else (u * w, v * h)

    def R(u0, v0, u1, v1):
        (xa, ya), (xb, yb) = P(u0, v0), P(u1, v1)
        return min(xa, xb), min(ya, yb), abs(xb - xa), abs(yb - ya)

    kids = []
    outline = [(0.0, 0.2), (0.012, 0.12), (0.03, 0.1), (0.76, 0.1), (0.87, 0.14), (0.95, 0.28), (1.0, 0.5),
               (0.95, 0.72), (0.87, 0.86), (0.76, 0.9), (0.03, 0.9), (0.012, 0.88), (0.0, 0.8)]
    pts = [P(u, v) for u, v in outline]
    d = "M " + " L ".join(f"{x:.1f} {y:.1f}" for x, y in pts) + " Z"
    kids.append(VEC(d, fill=SURFACE, stroke=NAVY, sw=2, name="coque"))
    # coursives
    for (u0, v0, u1, v1) in [(0.03, 0.27, 0.74, 0.33), (0.03, 0.67, 0.74, 0.73), (0.03, 0.33, 0.06, 0.67)]:
        x, y, ww, hh = R(u0, v0, u1, v1)
        kids.append(RECT(ww, hh, SUBTLE, 0, x=x, y=y, name="coursive"))
    if zones:
        # pont de services : grandes zones nommées à la place des cabines
        for (u0, v0, u1, v1, lab, ic) in zones:
            x, y, ww, hh = R(u0, v0, u1, v1)
            kids.append(RECT(ww - 4, hh - 4, SEA_BG, 10, x=x + 2, y=y + 2, name=f"zone {lab}"))
            kids.append(F(ICON(ic, 16, SEA), T(lab, 11, 700, SEA), gap=2, cross="center", x=x + ww / 2 - 34, y=y + hh / 2 - 18, w=68, absolute=False, name=f"étiquette {lab}"))
        zones_only = True
    else:
        zones_only = False
        # espace public à l'avant
        x, y, ww, hh = R(0.62, 0.36, 0.86, 0.64)
        kids.append(RECT(ww, hh, SEA_BG, 8, x=x, y=y, name="espace public"))
        cx, cy = P(0.74, 0.5)
        kids.append(T("Espace public", 11, 600, SEA, x=cx - 38, y=cy - 7))

    def cabin(num, u0, v0, u1, v1, kind):
        x, y, ww, hh = R(u0, v0, u1, v1)
        if num == selected:
            fill, st, tc, dash = NAVY, NAVY, SURFACE, None
        elif num in recommended:
            fill, st, tc, dash = YELLOW, NAVY, NAVY, None
        elif kind == "hublot":
            fill, st, tc, dash = "#F7F8FB", "#C5CADB", FAINT, [3, 3]
        elif num == default:
            fill, st, tc, dash = SURFACE, NAVY, NAVY, [4, 3]
        elif num in DISPO:
            fill, st, tc, dash = SURFACE, NAVY, NAVY, None
        else:
            fill, st, tc, dash = "#D5D8E3", None, "#7A7F99", None
        op = 0.45 if dim_others and num != selected and num not in recommended else None
        kids.append(RECT(ww - 2, hh - 2, fill, 3, x=x + 1, y=y + 1, stroke=st, sw=1.4 if num == selected else 1, dash=dash, name=f"cabine {num}", opacity=op))
        if show_numbers:
            fs = 9 if min(ww, hh) < 30 else 10
            kids.append(T(str(num), fs, 700 if num == selected else 600, tc, x=x + ww / 2 - fs * 1.15, y=y + hh / 2 - fs * 0.65))
        if num in recommended and num != selected:
            kids.append(BOX(VEC(scale_path(ICONS["star"], 0.42), fill=NAVY, stroke=None, x=0, y=0), w=10, h=10, x=x + ww - 12, y=y + 2, clip=False, name="étoile"))

    n = len(DECK11["haut"])
    u0, u1 = 0.08, 0.56
    step = (u1 - u0) / n
    for i, num in enumerate([] if zones_only else DECK11["haut"]):
        cabin(num, u0 + i * step, 0.11, u0 + (i + 1) * step, 0.27, "hublot")
    for i, num in enumerate([] if zones_only else DECK11["bas"]):
        cabin(num, u0 + i * step, 0.73, u0 + (i + 1) * step, 0.89, "hublot")
    for i, num in enumerate([] if zones_only else DECK11["int1"]):
        cabin(num, u0 + i * step, 0.34, u0 + (i + 1) * step, 0.5, "int")
    for i, num in enumerate([] if zones_only else DECK11["int2"]):
        cabin(num, u0 + (i + 3) * step, 0.5, u0 + (i + 4) * step, 0.66, "int")
    # points d'intérêt : escaliers et ascenseur (présents dans les SVG, commentés)
    default_pois = [("stairs", 0.065, 0.5, "Escalier arrière"), ("stairs", 0.585, 0.3, "Escalier central"), ("elevator", 0.585, 0.7, "Ascenseur")]
    for ic, u, v, lab in (pois if pois is not None else default_pois):
        px, py = P(u, v)
        kids.append(BOX(CIRCLE(26, NAVY, x=0, y=0), BOX(VEC(scale_path(ICONS[ic], 14 / 24), stroke=SURFACE, sw=1.6), w=14, h=14, x=6, y=6, clip=False),
                        w=26, h=26, x=px - 13, y=py - 13, clip=False, name=lab))
    if route:
        pts = [P(u, v) for u, v in route]
        d = "M " + " L ".join(f"{x:.1f} {y:.1f}" for x, y in pts)
        kids.append(VEC(d, stroke=SURFACE, sw=8, name="itinéraire (halo)"))
        kids.append(VEC(d, stroke=NAVY, sw=4, name="itinéraire", dash=[1, 8]))
        ex, ey = pts[-1]
        kids.append(CIRCLE(16, YELLOW, x=ex - 8, y=ey - 8, stroke=NAVY, sw=3, name="arrivée"))
    if you:
        yx, yy = P(*you)
        kids.append(CIRCLE(34, "#2F6FA333", x=yx - 17, y=yy - 17, name="halo position"))
        kids.append(CIRCLE(16, SEA, x=yx - 8, y=yy - 8, stroke=SURFACE, sw=3, name="vous êtes ici"))
    # repères proue / poupe
    if vertical:
        kids.append(T("AVANT", 10, 700, FAINT, x=w / 2 - 16, y=2))
        kids.append(T("ARRIÈRE", 10, 700, FAINT, x=w / 2 - 22, y=h - 14))
    else:
        kids.append(T("ARRIÈRE", 10, 700, FAINT, x=4, y=h / 2 - 50))
        kids.append(T("AVANT", 10, 700, FAINT, x=w - 46, y=h / 2 - 50))
        kids.append(T("BÂBORD", 10, 700, FAINT, x=w * 0.3, y=0))
        kids.append(T("TRIBORD", 10, 700, FAINT, x=w * 0.3, y=h - 13))
    return BOX(*kids, w=w, h=h, name="plan du pont 11", clip=False)


def legend(items, d="horizontal"):
    kids = []
    for label, fill, stroke, dash in items:
        kids.append(F(RECT(18, 14, fill, 3, stroke=stroke, sw=1.2, dash=dash), T(label, 12, 500, MUTED), d="horizontal", gap=6, cross="center", name=f"légende {label}"))
    return F(*kids, name="légende", d=d, gap=16 if d == "horizontal" else 8, wrap=d == "horizontal")


LEGEND = [
    ("Votre choix", NAVY, NAVY, None),
    ("Recommandée", YELLOW, NAVY, None),
    ("Disponible", SURFACE, NAVY, None),
    ("Attribuée par défaut", SURFACE, NAVY, [4, 3]),
    ("Occupée", "#D5D8E3", None, None),
    ("Autre catégorie (hublot)", "#F7F8FB", "#C5CADB", [3, 3]),
]


# Ponts empilés en isométrique.
DECK_INFO = {
    11: ("Pont 11", "Cabines 1151 à 1192 · Pont soleil"),
    10: ("Pont 10", "Bar · Espace chiens"),
    9: ("Pont 9", "Restaurants, bars, enfants"),
    8: ("Pont 8", "Cabines 8101 à 8466 · Boutique"),
    7: ("Pont 7", "Réception · Cabines 7101 à 7466"),
    6: ("Pont 6", "Garages 6A à 6F"),
    5: ("Pont 5", "Garages 5A à 5F"),
    3: ("Pont 3", "Garages 3A à 3F"),
}


def iso_stack(w, h, highlight=11, route=True, labels=True, gap=None, car_deck=3):
    L = w * (0.62 if labels else 0.86)
    dx, dy = L * 0.16, (h * 0.075)
    ox = w * 0.02
    n = len(DECKS_ORDER)
    gap = gap or (h - dy - 40) / (n + 0.6)
    outline = [(0.0, 0.2), (0.03, 0.1), (0.76, 0.1), (0.9, 0.18), (1.0, 0.5), (0.9, 0.82), (0.76, 0.9), (0.03, 0.9), (0.0, 0.8)]
    kids = []

    def proj(u, v, base):
        return ox + u * L + (1 - v) * dx, base + v * dy

    positions = {}
    for i, dk in enumerate(DECKS_ORDER):
        base = h - 30 - dy - i * gap - (18 if dk == highlight else 0)
        positions[dk] = base
    for i, dk in enumerate(DECKS_ORDER):
        base = positions[dk]
        pts = [proj(u, v, base) for u, v in outline]
        d = "M " + " L ".join(f"{x:.1f} {y:.1f}" for x, y in pts) + " Z"
        hi = dk == highlight
        garage = dk in (3, 5, 6)
        kids.append(VEC(d, fill=(YELLOW_SOFT if hi else (SURFACE if not garage else "#FAFBFD")), stroke=NAVY if hi else "#9AA0BE",
                        sw=2 if hi else 1, name=f"pont {dk}", opacity=1 if hi or garage or dk == car_deck else 0.92))
        if garage:
            for (u0, u1, col) in [(0.06, 0.36, G_GREEN), (0.36, 0.62, G_ORANGE), (0.62, 0.84, G_BLUE)]:
                zp = [proj(u0, 0.22, base), proj(u1, 0.22, base), proj(u1, 0.78, base), proj(u0, 0.78, base)]
                dd = "M " + " L ".join(f"{x:.1f} {y:.1f}" for x, y in zp) + " Z"
                kids.append(VEC(dd, fill=col, stroke=None, name=f"garage {dk} zone", opacity=0.9 if dk == car_deck else 0.55))
        if hi:
            # cabines du pont 11 en miniature
            for k in range(10):
                u = 0.1 + k * 0.045
                for v in (0.32, 0.56):
                    cp = [proj(u, v, base), proj(u + 0.04, v, base), proj(u + 0.04, v + 0.14, base), proj(u, v + 0.14, base)]
                    dd = "M " + " L ".join(f"{x:.1f} {y:.1f}" for x, y in cp) + " Z"
                    kids.append(VEC(dd, fill=NAVY if (k == 4 and v == 0.32) else SURFACE, stroke=NAVY, sw=0.8, name="cabine"))
        if labels:
            lx = ox + L + dx + 24
            ly = base + dy * 0.5 - 16
            title, sub = DECK_INFO[dk]
            kids.append(VEC(f"M {proj(1.0, 0.5, base)[0]+6:.1f} {base+dy*0.5:.1f} H {lx-8:.1f}", stroke="#B9BED3", sw=1, dash=[2, 3]))
            kids.append(T(title, 14, 700, NAVY, x=lx, y=ly))
            kids.append(T(sub, 12, 500, MUTED, x=lx, y=ly + 18))
    if route:
        a = proj(0.2, 0.5, positions[car_deck])
        s0 = proj(0.33, 0.5, positions[car_deck])
        s1 = proj(0.33, 0.5, positions[highlight])
        b = proj(0.28, 0.42, positions[highlight])
        d = f"M {a[0]:.1f} {a[1]:.1f} L {s0[0]:.1f} {s0[1]:.1f} L {s1[0]:.1f} {s1[1]:.1f} L {b[0]:.1f} {b[1]:.1f}"
        kids.append(VEC(d, stroke=SURFACE, sw=9, name="itinéraire (halo)"))
        kids.append(VEC(d, stroke=NAVY, sw=4, name="itinéraire voiture → cabine"))
        kids.append(BOX(CIRCLE(30, NAVY, x=0, y=0), BOX(VEC(scale_path(ICONS["car"], 16 / 24), stroke=SURFACE, sw=1.6), w=16, h=16, x=7, y=7, clip=False), w=30, h=30, x=a[0] - 15, y=a[1] - 15, clip=False, name="votre voiture"))
        kids.append(BOX(CIRCLE(30, YELLOW, x=0, y=0, stroke=NAVY, sw=2), BOX(VEC(scale_path(ICONS["bed"], 16 / 24), stroke=NAVY, sw=1.6), w=16, h=16, x=7, y=7, clip=False), w=30, h=30, x=b[0] - 15, y=b[1] - 15, clip=False, name="votre cabine"))
    return BOX(*kids, w=w, h=h, name="ponts empilés", clip=False)


def qr(size, seed=7):
    rnd = random.Random(seed)
    n = 25
    c = size / n
    parts = []

    def sq(i, j, k=1):
        parts.append(f"M {i*c:.2f} {j*c:.2f} h {k*c:.2f} v {k*c:.2f} h {-k*c:.2f} Z")

    finder = set()
    for (fi, fj) in [(0, 0), (n - 7, 0), (0, n - 7)]:
        for i in range(7):
            for j in range(7):
                finder.add((fi + i, fj + j))
                if i in (0, 6) or j in (0, 6) or (2 <= i <= 4 and 2 <= j <= 4):
                    sq(fi + i, fj + j)
    for i in range(n):
        for j in range(n):
            if (i, j) not in finder and rnd.random() < 0.45:
                sq(i, j)
    return BOX(RECT(size + 16, size + 16, SURFACE, 8, x=0, y=0), BOX(VEC(" ".join(parts), fill=NAVY_DARK, stroke=None), w=size, h=size, x=8, y=8, clip=False),
               w=size + 16, h=size + 16, name="QR code (exemple)", clip=False)


# ─────────────────────────── Gabarits d'écran web ───────────────────────────
STEPS = ["Votre réservation", "Vérification", "Installations", "Prestations", "Paiement", "Confirmation"]


def web_topbar():
    return F(
        F(T("Le navire interactif", 18, 800, SURFACE), tag("Prototype hackathon · non officiel", NAVY, YELLOW, None, 11), d="horizontal", gap=12, cross="center"),
        F(ICON("ship", 18, SURFACE), T("Mega Serena · Toulon → Bastia", 14, 500, SURFACE), T("FR", 14, 700, SURFACE), T("Aide", 14, 500, SURFACE),
          d="horizontal", gap=20, cross="center"),
        name="barre du site", d="horizontal", w=1440, h=64, pad=[0, 64, 0, 64], fill=NAVY, main="spaceBetween", cross="center")


def web_stepper(active=2, done_all=False):
    kids = []
    for i, s in enumerate(STEPS):
        done = i < active or (done_all and i == active)
        on = i == active and not done_all
        dot = F(ICON("check", 14, SURFACE, 2.4) if done else T(str(i + 1), 13, 700, NAVY if on else FAINT),
                w=26, h=26, r=13, fill=NAVY if done else (YELLOW if on else SUBTLE), main="center", cross="center", name="pastille")
        kids.append(F(dot, T(s.upper(), 12, 700 if on else 600, NAVY if (on or done) else FAINT, letterSpacing="4%"), d="horizontal", gap=8, cross="center", name=f"étape {s}"))
        if i < len(STEPS) - 1:
            kids.append(RECT(36, 2, NAVY if i < active else LINE, 1, name="liaison"))
    return F(*kids, name="étapes du tunnel (GWT existant)", d="horizontal", w=1440, h=60, pad=[0, 64, 0, 64], gap=14, fill=SURFACE, cross="center",
             stroke=LINE, sw=1)


def summary(cabin=None, status="auto", extra=None):
    """Récapitulatif de la réservation (colonne de droite, comme dans le tunnel existant)."""
    def line(icon, title, value, sub=None):
        left = F(ICON(icon, 18, NAVY), F(T(title, 14, 600, NAVY), T(sub, 12, 400, MUTED) if sub else None, gap=2), d="horizontal", gap=10)
        return F(left, T(value, 14, 600, NAVY), d="horizontal", sh="fill", main="spaceBetween", name=f"ligne {title}")

    if status == "auto":
        cab = F(F(ICON("bed", 18, NAVY), T("Votre cabine", 14, 600, NAVY), d="horizontal", gap=10),
                F(T("1169 attribuée par défaut", 13, 500, MUTED), T("Vous pouvez la changer jusqu'au départ.", 12, 400, MUTED), gap=2),
                gap=6, sh="fill", pad=12, fill=SUBTLE, r=10, name="cabine (attribuée)")
    elif status == "choisie":
        cab = F(F(ICON("checkc", 18, SUCCESS), T(f"Cabine {cabin} · Pont 11", 14, 700, SUCCESS), d="horizontal", gap=8, cross="center"),
                T("Intérieure, 4 couchettes, pour vos 3 passagers. Partie arrière du pont 11.", 12, 500, SUCCESS, fill_w=True, lineHeight="140%"),
                gap=6, sh="fill", pad=12, fill=SUCCESS_BG, r=10, name="cabine (choisie)")
    else:
        cab = F(F(ICON("bed", 18, NAVY), T(f"Cabine {cabin} · en cours de choix", 14, 700, NAVY), d="horizontal", gap=8, cross="center"),
                T("Validez pour la réserver.", 12, 500, NAVY), gap=6, sh="fill", pad=12, fill=YELLOW_SOFT, r=10, name="cabine (en cours)")
    return card(
        T("Votre réservation", 20, 700, NAVY),
        F(tag("RETOUR", NAVY, SUBTLE), T("Toulon → Bastia", 16, 700, NAVY), d="horizontal", gap=8, cross="center"),
        F(T("Vendredi 20 novembre 2026", 14, 500, NAVY),
          F(T("Départ 19:00", 14, 700, NAVY), T("Arrivée 7:30 le lendemain", 14, 500, MUTED), d="horizontal", sh="fill", main="spaceBetween"),
          gap=4, sh="fill"),
        RECT(10, 1, LINE, sh="fill"),
        line("users", "3 adultes", "20,64 €"),
        line("car", "Voiture (VB)", "15,84 €", "Dacia Sandero · L 4,01 à 5,00 m"),
        line("bed", "Installations", "35,16 €", "1 cabine sans hublot, 4 couchettes"),
        cab,
        extra,
        F(T("Prix total (TTC)", 16, 700, SURFACE), T("142,34 €", 18, 800, SURFACE), d="horizontal", sh="fill", main="spaceBetween", pad=[14, 16, 14, 16], fill=NAVY, r=10, cross="center"),
        w=416, pad=24, gap=14, name="récapitulatif",
    )


def web_screen(name, main_kids, aside=None, active=2, done_all=False, main_gap=20):
    body = F(
        F(*main_kids, name="colonne principale", w=872, gap=main_gap),
        aside or summary(),
        name="contenu", d="horizontal", gap=24, pad=[28, 64, 28, 64], sh="fill",
    )
    return F(web_topbar(), web_stepper(active, done_all), body, name=name, w=1440, h=900, fill=BG, clip=True)


def page_title(eyebrow, title, sub=None):
    return F(T(eyebrow.upper(), 12, 700, MUTED, letterSpacing="8%"), TW(title, 32, 800, NAVY, lh="120%"),
             TW(sub, 16, 400, MUTED) if sub else None, gap=8, sh="fill", name="titre de page")


def view_switch(active="Plan 2D"):
    items = [("list", "Liste"), ("map", "Plan 2D"), ("layers", "Ponts empilés"), ("cube", "3D")]
    kids = []
    for ic, lab in items:
        on = lab == active
        kids.append(F(ICON(ic, 16, SURFACE if on else NAVY), T(lab, 13, 700 if on else 600, SURFACE if on else NAVY), d="horizontal", gap=6,
                      pad=[8, 14, 8, 14], r=8, fill=NAVY if on else None, cross="center", name=f"vue {lab}"))
    return F(*kids, name="sélecteur de vue", d="horizontal", gap=4, pad=4, r=12, fill=SURFACE, stroke=LINE, sw=1)


def deck_selector(active=11, vertical=True, small=False):
    kids = []
    for dk in reversed(DECKS_ORDER):
        on = dk == active
        garage = dk in (3, 5, 6)
        kids.append(F(T(str(dk), 14 if not small else 13, 800 if on else 600, SURFACE if on else NAVY),
                      w=40 if not small else 36, h=36 if not small else 32, r=8, fill=NAVY if on else (SUBTLE if garage else SURFACE),
                      stroke=None if on else LINE, sw=1, main="center", cross="center", name=f"pont {dk}"))
    return F(T("PONT", 10, 700, MUTED, letterSpacing="8%"), *kids, name="choix du pont", d="vertical" if vertical else "horizontal", gap=6, cross="center")


# ─────────────────────────── Écrans web ───────────────────────────


def w00_existant():
    note = card(
        tag("Aujourd'hui", NAVY, YELLOW),
        T("Le choix de cabine actuel", 24, 800, NAVY),
        *[F(icon_tile("x", 28, "#B42318", "#FDECEC", 8), TW(t, 14, 500, NAVY, lh="140%"), d="horizontal", gap=10, sh="fill", cross="min")
          for t in [
              "Un seul pont, très zoomé : environ 15 s de défilement avant de cliquer.",
              "Aucun repère : ni escalier, ni ascenseur, ni restaurant, ni côté du navire.",
              "Les informations n'arrivent qu'après le clic, dans une fiche pauvre.",
              "« Indisponible ou attribuée » : deux cas sous une seule couleur.",
              "Après le clic, le plan repart seul vers l'avant : la cabine sort de l'écran.",
              "Le récapitulatif ne bouge pas (3 passagers d'un côté, 4 de l'autre).",
          ]],
        TW("Source : vidéo remise par Corsica Ferries, analysée image par image (docs/recherche/parcours-checkin-actuel.md).", 12, 400, MUTED),
        w=420, gap=14, name="constats",
    )
    return F(
        F(IMG("existant", 920, 552, 12, "capture de la vidéo actuelle"), T("Image extraite de la vidéo à 9 s : la zone arrière du pont 11, le récapitulatif à droite.", 13, 500, MUTED), gap=10),
        note,
        name="W00 · Aujourd'hui (vidéo existante)", d="horizontal", w=1440, h=900, pad=48, gap=40, fill=BG, cross="center", clip=True,
    )


def w01_accueil():
    known = card(
        F(T("Ce que nous savons déjà", 16, 700, NAVY), tag("Rien à ressaisir", SUCCESS, SUCCESS_BG, "check"), d="horizontal", sh="fill", main="spaceBetween", cross="center"),
        F(chip("3 adultes", "users", small=True), chip("Voiture · Dacia Sandero", "car", small=True), chip("Nuit à bord · 12 h 30", "moon", small=True), chip("Cabine sans hublot · 4 couchettes", "bed", small=True),
          d="horizontal", gap=10, wrap=True, sh="fill", name="infos connues"),
        gap=14, name="infos connues",
    )

    def choice(icon, title, text, cta, primary):
        return card(
            F(icon_tile(icon, 44, NAVY, YELLOW if primary else SUBTLE, 12), T(title, 22, 800, NAVY), d="horizontal", gap=14, cross="center"),
            TW(text, 15, 400, MUTED),
            button(cta, "primary" if primary else "secondary", icon_right="arrow_r"),
            pad=24, gap=14, name=f"choix {title}", stroke=NAVY if primary else None,
        )

    choices = F(
        choice("sparkles", "Laissez-vous guider", "Trois questions et nous vous proposons les cabines qui vous ressemblent, en expliquant pourquoi.", "Trouver ma cabine", True),
        choice("map", "Choisir sur le plan", "Parcourez le navire pont par pont, avec les escaliers, les ascenseurs et les services.", "Ouvrir le plan", False),
        d="horizontal", gap=20, sh="fill", name="deux chemins",
    )
    teaser = card(
        F(T("Les cabines du Mega Serena", 16, 700, NAVY), button("Tout voir", "ghost", icon_right="chev_r", size="s"), d="horizontal", sh="fill", main="spaceBetween", cross="center"),
        F(*[F(IMG(k, 252, 88, 10), F(T(t, 14, 700, NAVY), T(s, 12, 500, MUTED), d="horizontal", gap=8, cross="center"), gap=8, name=f"type {t}") for k, t, s in
            [("ho4", "Intérieure", "Votre catégorie"), ("cc4", "Avec hublot", "Surclassement possible"), ("lux", "Luxe", "Surclassement possible")]],
          d="horizontal", gap=16, name="aperçu des types"),
        gap=12, pad=20, name="aperçu des cabines",
    )
    return web_screen("W01 · Installations : accueil", [
        page_title("Étape 3 · Installations", "Choisissons votre cabine", "Une cabine vous a été attribuée. Vérifions ensemble qu'elle vous convient."),
        known, choices, teaser,
    ])


def w02_types():
    thumbs = []
    for k, t, s, on in [("ho4", "Intérieure 4 couchettes", "Votre catégorie", True), ("cc4", "Avec hublot", "Lumière du jour", False),
                        ("lux", "Luxe", "Lit double, coin salon, TV", False)]:
        thumbs.append(F(IMG(k, 190, 96, 10), T(t, 13, 700, NAVY), T(s, 12, 500, MUTED), gap=4, pad=8, r=14, fill=SURFACE,
                        stroke=NAVY if on else LINE, sw=2 if on else 1, name=f"vignette {t}"))
    for ic, t, s in [("wheelchair", "Adaptée PMR", "Accès sans marches")]:
        thumbs.append(F(F(ICON(ic, 40, NAVY), w=190, h=96, r=10, fill=SUBTLE, main="center", cross="center"), T(t, 13, 700, NAVY), T(s, 12, 500, MUTED),
                        gap=4, pad=8, r=14, fill=SURFACE, stroke=LINE, sw=1, name=f"vignette {t}"))
    hero = BOX(
        IMG("ho4", 872, 340, 0, "grande photo"),
        RECT(872, 140, "#0F133A99", 0, x=0, y=200, name="voile"),
        T("Cabine intérieure, 4 couchettes", 28, 800, SURFACE, x=32, y=232),
        T("2 ou 4 lits simples, douche et WC. Sans hublot. Photo type de la catégorie.", 15, 500, SURFACE, x=32, y=276),
        BOX(CIRCLE(44, SURFACE, x=0, y=0), BOX(VEC(scale_path(ICONS["chev_l"], 1), stroke=NAVY, sw=2), w=24, h=24, x=10, y=10, clip=False), w=44, h=44, x=20, y=148, clip=False, name="précédent"),
        BOX(CIRCLE(44, SURFACE, x=0, y=0), BOX(VEC(scale_path(ICONS["chev_r"], 1), stroke=NAVY, sw=2), w=24, h=24, x=10, y=10, clip=False), w=44, h=44, x=808, y=148, clip=False, name="suivant"),
        F(T("1 / 3", 12, 700, NAVY), pad=[4, 10, 4, 10], r=999, fill=SURFACE, x=800, y=20, absolute=True, name="compteur"),
        w=872, h=340, r=20, name="carrousel plein cadre",
    )
    compare = card(
        T("Ce qui change d'une catégorie à l'autre", 16, 700, NAVY),
        F(*[F(T(a, 13, 700, NAVY), TW(b, 13, 400, MUTED, lh="140%"), gap=4, sh="fill", name=a) for a, b in [
            ("Intérieure", "Le plus calme côté lumière : idéal pour dormir."),
            ("Avec hublot", "La vue sur la mer au réveil."),
            ("Luxe", "Plus d'espace pour une longue traversée."),
            ("PMR · Animaux", "Cabines dédiées selon le navire."),
        ]], d="horizontal", gap=20, sh="fill"),
        TW("Source des descriptions : pages Cabines du site Corsica Ferries. Les types de cabines diffèrent selon les navires.", 12, 400, MUTED),
        gap=12, pad=20, name="comparatif",
    )
    return web_screen("W02 · Les types de cabine en grand", [
        page_title("Avant de choisir", "Voyez votre cabine avant de la choisir"),
        hero, F(*thumbs, d="horizontal", gap=16, name="vignettes"), compare,
    ], main_gap=16)


def bubble_bot(*kids, w=640):
    return F(icon_tile("sparkles", 36, NAVY, YELLOW, 18), F(*kids, gap=12, pad=18, r=16, fill=SURFACE, w=w, fx=SHADOW, name="bulle assistant"),
             d="horizontal", gap=12, name="message assistant")


def bubble_user(text):
    return F(F(T(text, 15, 600, SURFACE), pad=[12, 16, 12, 16], r=16, fill=NAVY, name="bulle passager"), d="horizontal", sh="fill", main="max", name="message passager")


def chat_input(placeholder="Écrivez ou parlez à l'assistant…", w_fill=True):
    return F(
        F(ICON("sparkles", 18, MUTED), T(placeholder, 15, 500, FAINT), d="horizontal", gap=10, cross="center"),
        F(F(ICON("mic", 20, NAVY), w=44, h=44, r=22, fill=SUBTLE, main="center", cross="center", name="micro"),
          F(ICON("send", 18, NAVY), w=44, h=44, r=22, fill=YELLOW, main="center", cross="center", name="envoyer"), d="horizontal", gap=8),
        name="saisie", d="horizontal", sh="fill", pad=[8, 8, 8, 20], r=999, fill=SURFACE, stroke=LINE, sw=1.5, main="spaceBetween", cross="center",
    )


def w03_assistant():
    q1 = bubble_bot(
        T("Bonsoir ! Pour votre nuit Toulon → Bastia, qu'est-ce qui compte le plus pour vous ?", 16, 600, NAVY, fill_w=True, lineHeight="140%"),
        T("Plusieurs choix possibles.", 13, 500, MUTED),
        F(chip("Le calme", "quiet", True), chip("Près de ma voiture", "car", True), chip("Près du restaurant", "utensils"), chip("Près de l'escalier", "stairs"),
          chip("Sans marches", "wheelchair"), chip("J'ai le mal de mer", "waves", True), d="horizontal", gap=8, wrap=True, sh="fill", name="réponses en boutons"),
    )
    a1 = bubble_user("Le calme · Près de ma voiture · J'ai le mal de mer")
    q2 = bubble_bot(
        T("Bien noté. Voici la mer prévue pour votre traversée :", 16, 600, NAVY),
        F(icon_tile("waves", 48, SEA, SEA_BG, 12),
          F(T("Nuit du 20 au 21 novembre · peu agitée", 15, 700, NAVY), T("Prévision Open-Meteo Marine, disponible quelques jours avant le départ.", 12, 500, MUTED), example_tag(), gap=4),
          d="horizontal", gap=12, cross="center", pad=14, r=12, fill=SEA_BG, sh="fill", name="carte mer"),
        TW("Avec le mal de mer, le milieu du navire bouge moins que l'avant et l'arrière. Toutes les cabines libres de votre catégorie sont au pont 11 : je vous montre les meilleurs compromis.", 15, 500, NAVY, lh="145%"),
        F(button("Voir mes propositions", "primary", icon_right="arrow_r", size="s"), button("Une autre question", "soft", size="s"), d="horizontal", gap=8),
    )
    chat = F(q1, a1, q2, name="conversation", gap=18, sh="fill")
    know = card(
        F(T("Ce que l'assistant utilise", 14, 700, NAVY), ICON("info", 16, MUTED), d="horizontal", sh="fill", main="spaceBetween", cross="center"),
        *[F(ICON(i, 16, MUTED), T(t, 13, 500, MUTED), d="horizontal", gap=8, cross="center") for i, t in [
            ("users", "Votre réservation : 3 adultes, 1 voiture"), ("map", "Les plans du navire : ponts, escaliers"),
            ("bed", "Les cabines libres de votre catégorie"), ("waves", "La météo marine (open data)")]],
        TW("Il ne propose que des cabines réellement disponibles.", 12, 600, SUCCESS),
        gap=10, pad=18, name="transparence",
    )
    return web_screen("W03 · Assistant : vos envies", [
        page_title("Assistant", "Dites-nous ce qui compte pour vous"),
        chat, chat_input(),
    ], aside=F(summary(), know, gap=16, w=416, name="colonne droite"), main_gap=18)


def reco_card(num, title, zone, reasons, profile_dot, best=False, badge="Aussi bien"):
    return card(
        BOX(IMG("ho4", 248, 130, 12), F(T(badge, 11, 700, NAVY), pad=[4, 8, 4, 8], r=6, fill=YELLOW if best else SURFACE,
                                         x=10, y=10, absolute=True, name="badge"), w=248, h=130, r=12, name="photo"),
        F(F(T(f"Cabine {num}", 20, 800, NAVY), T(title, 13, 600, MUTED), gap=2), tag("Pont 11", NAVY, SUBTLE), d="horizontal", sh="fill", main="spaceBetween"),
        ship_profile(248, 60, 11, profile_dot),
        T(zone, 12, 600, MUTED),
        F(*[F(ICON(i, 16, SUCCESS if i == "check" else "#B42318"), TW(t, 13, 500, NAVY, lh="140%"), d="horizontal", gap=8, sh="fill") for i, t in reasons], gap=8, sh="fill", name="raisons"),
        F(button("Choisir", "primary" if best else "secondary", full=True, size="s"), button("Voir", "soft", size="s", icon="eye"), d="horizontal", gap=8, sh="fill"),
        w=280, pad=16, gap=12, name=f"proposition {num}", stroke=NAVY if best else None,
    )


def w04_propositions():
    cards = F(
        reco_card(1170, "Intérieure · 4 couchettes", "Partie arrière du pont 11", [("check", "Loin de l'espace public : plus calme"), ("check", "Escalier vers votre garage tout proche"), ("check", "À mi-chemin du centre du navire")], 0.36, True, "Meilleur compromis"),
        reco_card(1174, "Intérieure · 4 couchettes", "Au plus près du centre", [("check", "Le moins de mouvement des cabines libres"), ("x", "Voisine de l'espace public")], 0.52, False, "Moins de mouvement"),
        reco_card(1165, "Intérieure · 4 couchettes", "Tout près de l'escalier arrière", [("check", "La plus proche de votre voiture"), ("x", "Plus à l'arrière : un peu plus de mouvement")], 0.18, False, "Près de la voiture"),
        d="horizontal", gap=16, name="propositions",
    )
    why = card(
        F(icon_tile("info", 32, NAVY, SUBTLE, 8), T("Pourquoi ces cabines ?", 15, 700, NAVY), example_tag(), d="horizontal", gap=10, cross="center"),
        TW("Nous croisons vos envies avec le plan du pont 11 : distance aux escaliers, voisinage des espaces publics, position dans la longueur du navire (le milieu bouge moins, d'après les conseils des services de santé). Chaque avantage et chaque limite est affiché.", 14, 400, MUTED, lh="150%"),
        gap=10, pad=18, name="explication",
    )
    return web_screen("W04 · Assistant : nos propositions", [
        F(page_title("Assistant", "Trois cabines pour vous"), F(button("Modifier mes envies", "soft", icon="sparkles", size="s"), button("Voir sur le plan", "secondary", icon="map", size="s"), d="horizontal", gap=8),
          d="horizontal", sh="fill", main="spaceBetween", cross="max"),
        cards, why,
    ])


def explorer_shell(name, view, center, side_note=None, aside=None):
    toolbar = F(
        view_switch(view),
        F(chip("Recommandées", "star", True, True), chip("PMR", "wheelchair", False, True), chip("Animaux", "paw", False, True), d="horizontal", gap=8),
        d="horizontal", sh="fill", main="spaceBetween", cross="center", name="barre d'outils",
    )
    return web_screen(name, [
        F(page_title("Explorer le navire", "Mega Serena · pont 11"), F(T("9 cabines libres dans votre catégorie", 14, 700, SUCCESS), d="horizontal"),
          d="horizontal", sh="fill", main="spaceBetween", cross="max"),
        toolbar, center, side_note,
    ], aside=aside or summary(1170, "encours"), main_gap=16)


def w05_plan2d():
    tooltip = card(
        F(T("Cabine 1170", 16, 800, NAVY), tag("Recommandée", NAVY, YELLOW, "star"), d="horizontal", gap=8, cross="center"),
        T("Intérieure · 4 couchettes · libre", 13, 500, MUTED),
        F(ICON("stairs", 16, NAVY), T("Escalier arrière à proximité", 13, 600, NAVY), d="horizontal", gap=6, cross="center"),
        F(ICON("quiet", 16, NAVY), T("Loin des espaces publics", 13, 600, NAVY), d="horizontal", gap=6, cross="center"),
        T("Cliquez pour voir la fiche", 12, 600, SEA),
        w=250, pad=14, gap=8, name="infobulle au survol", fx=SHADOW_HI,
    )
    plan = BOX(
        deck_plan(700, 300, selected=None, recommended=(1170, 1174, 1165)),
        F(tooltip, x=355, y=-30, absolute=True, name="infobulle"),
        w=700, h=300, clip=False, name="plan",
    )
    center = card(
        F(deck_selector(11), F(ship_profile(210, 70, 11, 0.3), plan, gap=16, name="plan et profil"), d="horizontal", gap=24),
        legend(LEGEND),
        T("Plan simplifié d'après le plan du pont 11 · disponibilités reprises de la vidéo Corsica Ferries", 12, 500, FAINT),
        pad=20, gap=14, name="vue plan 2D",
    )
    return explorer_shell("W05 · Explorer : plan 2D", "Plan 2D", center)


def w06_iso():
    center = card(
        BOX(iso_stack(820, 460, 11, True, True), w=820, h=460, clip=False, name="isométrie"),
        F(F(ICON("car", 16, NAVY), T("Votre voiture : garage 3E, zone verte (exemple)", 13, 600, NAVY), d="horizontal", gap=6, cross="center"),
          F(ICON("stairs", 16, NAVY), T("Escalier arrière jusqu'au pont 11", 13, 600, NAVY), d="horizontal", gap=6, cross="center"),
          F(ICON("bed", 16, NAVY), T("Cabine 1170", 13, 600, NAVY), d="horizontal", gap=6, cross="center"), d="horizontal", gap=24, name="trajet"),
        pad=20, gap=12, name="vue ponts empilés",
    )
    return explorer_shell("W06 · Explorer : ponts empilés", "Ponts empilés", center)


def w07_3d():
    pins = [(470, 120, "Votre cabine 1170 · pont 11", YELLOW), (560, 205, "Restaurants · pont 9", SURFACE), (360, 300, "Votre voiture · pont 3", SURFACE)]
    pin_nodes = []
    for x, y, t, col in pins:
        pin_nodes.append(F(CIRCLE(10, NAVY), T(t, 12, 700, NAVY), d="horizontal", gap=6, cross="center", pad=[6, 10, 6, 8], r=999, fill=col, fx=SHADOW, x=x, y=y, absolute=True, name=f"repère {t}"))
    view = BOX(IMG("rendu", 832, 468, 14), *pin_nodes,
               F(ICON("info", 14, NAVY), T("Vue 3D chargée à la demande : plus lourde, elle n'est jamais obligatoire.", 12, 600, NAVY), d="horizontal", gap=6, cross="center",
                 pad=[6, 10, 6, 10], r=8, fill="#FFFFFFE6", x=16, y=424, absolute=True, name="note"),
               w=832, h=468, r=14, name="vue 3D")
    center = card(view, pad=20, gap=12, name="vue 3D (option)")
    return explorer_shell("W07 · Explorer : vue 3D (option)", "3D", center)


def w08_fiche():
    plan = card(deck_plan(444, 210, selected=1170, recommended=(1174, 1165), dim_others=True), legend(LEGEND[:3]), pad=20, gap=14, name="plan (cabine choisie)")
    route = card(
        F(T("Depuis votre voiture", 15, 700, NAVY), example_tag(), d="horizontal", sh="fill", main="spaceBetween", cross="center"),
        F(*[F(F(T(str(k), 11, 800, NAVY), w=24, h=24, r=12, fill=YELLOW, main="center", cross="center"), ICON(i, 18, NAVY), T(t, 14, 600, NAVY), d="horizontal", gap=10, cross="center")
            for k, i, t in [(1, "car", "Garage 3E, zone verte (poisson)"), (2, "stairs", "Escalier arrière jusqu'au pont 11"), (3, "bed", "Coursive vers l'avant, cabine 1170")]], gap=12),
        TW("Le même trajet vous attend dans l'app, pas à pas et sans réseau.", 13, 500, MUTED),
        pad=20, gap=14, name="trajet",
    )
    about = [("sun", "Sur le même pont", "Pont soleil et piscines"), ("layers", "Juste en dessous", "Pont 10 : bar, espace chiens"), ("stairs", "Tout près", "Escalier arrière vers les garages")]
    sheet = card(
        BOX(IMG("ho4b", 328, 170, 12), F(T("1 / 4", 11, 700, NAVY), pad=[3, 8, 3, 8], r=999, fill=SURFACE, x=276, y=10, absolute=True, name="compteur"), w=328, h=170, r=12, name="photos"),
        F(F(T("Cabine 1170", 24, 800, NAVY), T("Pont 11 · partie arrière", 13, 600, MUTED), gap=2), tag("Recommandée", NAVY, YELLOW, "star"), d="horizontal", sh="fill", main="spaceBetween"),
        F(tag("4 couchettes", NAVY, SUBTLE, "bed"), tag("Douche et WC", NAVY, SUBTLE), tag("Clé sur téléphone", SUCCESS, SUCCESS_BG, "phone"), d="horizontal", gap=6, wrap=True, sh="fill"),
        RECT(10, 1, LINE, sh="fill"),
        T("Autour de votre cabine", 14, 700, NAVY),
        F(*[F(icon_tile(i, 32, NAVY, SUBTLE, 8), F(T(a, 11, 700, MUTED, textCase="upper"), T(b, 13, 600, NAVY), gap=2), d="horizontal", gap=10, cross="center", sh="fill") for i, a, b in about], gap=10, sh="fill"),
        TW("Repères relevés sur le plan de l'app Corsica Ferries.", 12, 500, FAINT),
        button("Valider la cabine 1170", "primary", icon="check", full=True),
        w=368, pad=20, gap=12, name="fiche cabine", fx=SHADOW_HI,
    )
    return web_screen("W08 · Fiche cabine et validation", [
        page_title("Explorer le navire", "Cabine 1170 : tout savoir avant de valider"),
        F(F(plan, route, gap=20, w=484, name="colonne plan"), sheet, d="horizontal", gap=20, name="plan et fiche"),
    ], aside=summary(1170, "encours"))


def w09_confirmation():
    hero = card(
        F(icon_tile("check", 56, SURFACE, SUCCESS, 28), F(T("C'est noté : cabine 1170, pont 11", 28, 800, NAVY), T("Nous l'avons transmise à votre réservation. Vous pouvez encore la changer jusqu'au départ.", 15, 500, MUTED), gap=6),
          d="horizontal", gap=18, cross="center"),
        pad=28, name="confirmation",
    )
    app = card(
        F(F(T("Dans votre application Corsica Ferries", 18, 800, NAVY), T("Disponible avant d'embarquer, même sans réseau à bord :", 14, 500, MUTED), gap=4,
            ),
          d="horizontal"),
        F(*[F(icon_tile(i, 40, NAVY, SUBTLE, 10), F(T(a, 14, 700, NAVY), T(b, 12, 500, MUTED), gap=2), d="horizontal", gap=12, cross="center", sh="fill") for i, a, b in [
            ("map", "Le plan du Mega Serena", "Tous les ponts, les services, les escaliers"),
            ("nav", "Le chemin voiture → cabine", "Pas à pas, recalé par les QR codes à bord"),
            ("unlock", "La clé de votre cabine", "Sur les navires équipés"),
            ("download", "Téléchargé à l'avance", "Rien à charger une fois à bord")]], gap=12, sh="fill"),
        F(qr(96), F(T("Scannez pour ouvrir l'app", 14, 700, NAVY), T("ou retrouvez tout dans « À bord ».", 13, 500, MUTED), gap=4), d="horizontal", gap=16, cross="center"),
        pad=24, gap=16, name="suite dans l'app",
    )
    nav = F(button("Étape précédente", "soft", icon="chev_l"), button("Étape suivante : prestations", "primary", icon_right="chev_r"), d="horizontal", sh="fill", main="spaceBetween")
    return web_screen("W09 · Confirmation et passage à l'app", [hero, app, nav], aside=summary(1170, "choisie"))


def w10_integration():
    code = "\n".join([
        '<!-- Dans la page « Installations » du tunnel GWT -->',
        '<script type="module" src="/navire/cf-navire.js"></script>',
        '<cf-navire reservation="EXEMPLE-001" navire="MSE"',
        '           langue="fr"></cf-navire>',
        '',
        '// JsInterop : le moteur GWT écoute le module',
        "navire.addEventListener('cabines-choisies', e =>",
        '  moteur.validerCabines(e.detail.numeros));',
    ])
    page = BOX(
        RECT(760, 36, NAVY, 0, x=0, y=0), T("Booking Web · tunnel existant (GWT)", 12, 700, SURFACE, x=16, y=10),
        RECT(760, 30, SURFACE, 0, x=0, y=36, stroke=LINE), T("1 · 2 · INSTALLATIONS · 4 · 5 · 6", 11, 700, MUTED, x=16, y=45),
        RECT(470, 360, YELLOW_SOFT, 12, x=16, y=82, stroke=NAVY, sw=2, dash=[8, 6], name="emplacement du module"),
        T("<cf-navire>", 22, 800, NAVY, x=36, y=104),
        T("Notre module : plan, assistant, fiche, choix.\nUn seul fichier JavaScript, aucun changement\ndu moteur GWT.", 13, 500, NAVY, x=36, y=140, lineHeight="150%"),
        BOX(deck_plan(420, 170, recommended=(1170,), show_numbers=False, pois=[]), w=420, h=170, x=40, y=240, clip=False),
        RECT(240, 360, SURFACE, 12, x=504, y=82, stroke=LINE, name="récap GWT"),
        T("Récapitulatif\n(GWT, inchangé)", 13, 700, NAVY, x=520, y=100, lineHeight="140%"),
        *[RECT(200, 10, SUBTLE, 4, x=520, y=150 + i * 26) for i in range(8)],
        w=760, h=460, r=14, stroke=LINE, fill=BG, name="page GWT",
    )
    api = card(
        T("Échanges avec l'API simulée (mock)", 15, 700, NAVY),
        *[F(tag(m, SURFACE, NAVY), T(p, 13, 600, NAVY), T(s, 12, 500, MUTED), d="horizontal", gap=10, cross="center") for m, p, s in [
            ("GET", "/reservation/{id}/cabines", "cabines libres + nombre à choisir"),
            ("POST", "/reservation/{id}/cabines", "numéros choisis")]],
        TW("Format repris de exemple-api-cabines.json remis par Corsica Ferries. Disponibilités et réservations restent dans leurs systèmes.", 12, 400, MUTED),
        pad=20, gap=12, name="API",
    )
    codecard = card(
        F(ICON("code", 18, YELLOW), T("Intégration en 3 lignes", 15, 700, SURFACE), d="horizontal", gap=8, cross="center"),
        T(code, 13, 400, "#E8EAF6", fontFamily="Menlo", lineHeight="160%"),
        fill=NAVY_DARK, pad=20, gap=12, name="code", fx=None,
    )
    return F(
        F(page_title("Intégration", "Un composant qui se greffe sur le moteur existant", "Le même module s'affiche dans le tunnel GWT et dans l'app mobile (webview). Le moteur de réservation ne change pas."), page,
          gap=24, w=760),
        F(codecard, api, gap=20, w=520),
        name="W10 · Intégration dans le tunnel GWT", d="horizontal", w=1440, h=900, pad=[48, 64, 48, 64], gap=32, fill=BG, clip=True,
    )


# ─────────────────────────── Gabarits mobiles ───────────────────────────
PW, PH = 402, 874
TABS = [("ticket", "Ma traversée"), ("search", "Réservation"), ("user", "Mon compte"), ("ship", "À bord"), ("bell", "Notifications")]


def status_bar(dark=False):
    c = SURFACE if dark else "#111111"
    return F(T("19:42", 16, 700, c), F(RECT(18, 10, c, 2), RECT(16, 10, c, 2), RECT(26, 12, None, 3, stroke=c, sw=1.4), d="horizontal", gap=6, cross="center"),
             d="horizontal", w=PW, h=54, pad=[18, 32, 0, 40], main="spaceBetween", cross="center", name="barre d'état")


def app_header(title, back=None, dark=False, right="menu"):
    fg = SURFACE if dark else "#111111"
    circle_fill = "#FFFFFF26" if dark else SURFACE
    left = F(ICON("chev_l", 22, fg), T(back, 17, 600, fg) if back else None, d="horizontal", gap=4, pad=[10, 14, 10, 10] if back else 0, w=None if back else 48, h=48,
             r=24, fill=circle_fill, cross="center", main="center", fx=None if dark else SHADOW, name="bouton retour") if back is not None else F(w=48, h=48, name="vide")
    rt = F(ICON(right, 22, SURFACE if dark else NAVY), w=48, h=48, r=24, fill=circle_fill, main="center", cross="center", fx=None if dark else SHADOW, name="menu") if right else F(w=48, h=48)
    return F(left, T(title, 19, 700, fg), rt, d="horizontal", w=PW, h=64, pad=[0, 16, 0, 16], main="spaceBetween", cross="center", name="en-tête")


def tab_bar(active="À bord"):
    kids = []
    for ic, lab in TABS:
        on = lab == active
        kids.append(F(ICON(ic, 24, NAVY if on else "#111111"), T(lab, 10, 700 if on else 500, NAVY if on else "#111111"), gap=4, cross="center", pad=[8, 2, 8, 2], r=24,
                      fill=SUBTLE if on else None, w=72, name=f"onglet {lab}"))
    return F(*kids, d="horizontal", w=370, h=76, pad=[0, 4, 0, 4], r=38, fill=SURFACE, fx=SHADOW_HI, main="spaceBetween", cross="center", x=16, y=PH - 100, absolute=True, name="barre d'onglets")


def phone(name, *content, title="À bord", back=None, dark=False, bg=APP_BG, tabbar=True, pad=16, gap=14, header=True, right="menu", overlay=None):
    kids = [status_bar(dark)]
    if header:
        kids.append(app_header(title, back, dark, right))
    kids.append(F(*content, name="contenu", gap=gap, pad=[4, pad, 120 if tabbar else 24, pad], sh="fill", sv="fill", clip=False))
    if tabbar:
        kids.append(tab_bar())
    if overlay:
        kids.extend(overlay)
    return F(*kids, name=name, w=PW, h=PH, fill=bg, clip=True, r=0)


def mcard(*kids, pad=16, gap=10, fill=SURFACE, name="carte", stroke=None, d="vertical", cross=None, main=None):
    return F(*kids, name=name, d=d, gap=gap, pad=pad, fill=fill, r=18, sh="fill", fx=SHADOW, stroke=stroke, sw=1.5, cross=cross, main=main)


def big_action(icon, title, sub, primary=False):
    return F(icon_tile(icon, 48, NAVY, YELLOW if primary else SUBTLE, 14), F(T(title, 17, 700, NAVY), T(sub, 13, 500, MUTED), gap=3, sh="fill"), ICON("chev_r", 20, NAVY),
             d="horizontal", gap=14, pad=14, r=18, fill=SURFACE, sh="fill", cross="center", fx=SHADOW, stroke=NAVY if primary else None, sw=2, name=f"action {title}")


# ─────────────────────────── Écrans mobiles ───────────────────────────


def m01_accueil():
    trip = mcard(
        F(T("CE SOIR", 12, 700, MUTED, letterSpacing="8%"), tag("Prêt hors connexion", SUCCESS, SUCCESS_BG, "checkc"), d="horizontal", sh="fill", main="spaceBetween", cross="center"),
        T("Toulon → Bastia", 24, 800, NAVY),
        T("Mega Serena · départ 19:00", 14, 500, MUTED),
        F(F(T("CABINE", 11, 700, MUTED), T("1170", 22, 800, NAVY), gap=2), F(T("PONT", 11, 700, MUTED), T("11", 22, 800, NAVY), gap=2),
          F(T("VOITURE", 11, 700, MUTED), T("Pont 3 · 3E", 18, 800, G_GREEN), gap=2), d="horizontal", sh="fill", main="spaceBetween", pad=[12, 0, 0, 0]),
        name="ma traversée",
    )
    search = F(ICON("search", 20, MUTED), T("Que cherchez-vous à bord ?", 15, 500, FAINT), d="horizontal", gap=10, pad=[14, 16, 14, 16], r=14, fill=SURFACE, sh="fill", cross="center", stroke=LINE, sw=1, name="recherche")
    chips = F(chip("Restaurants", "utensils", small=True), chip("Bar", "glass", small=True), chip("Boutique", "bag", small=True), chip("Chien", "paw", small=True), chip("Info", "info", small=True),
              d="horizontal", gap=8, wrap=True, sh="fill", name="raccourcis")
    return phone("M01 · À bord : accueil", trip,
                 big_action("nav", "Aller à ma cabine", "Pas à pas depuis votre voiture", True),
                 big_action("car", "Où est ma voiture ?", "Mémorisée au garage 3E"),
                 big_action("unlock", "Ouvrir ma cabine", "Avec votre téléphone"),
                 search, chips, title="À bord")


def m02_scan():
    cam = BOX(
        IMG("panneau", PW, PH, 0, "caméra : panneau du pont"),
        RECT(PW, PH, "#00000059", 0, x=0, y=0, name="voile"),
        RECT(230, 230, None, 24, x=(PW - 230) / 2, y=250, stroke=YELLOW, sw=4, name="cadre de visée"),
        F(T("Visez le QR code « SCAN & GO » du panneau", 14, 700, SURFACE), pad=[8, 14, 8, 14], r=999, fill="#00000080", x=56, y=500, absolute=True, name="consigne"),
        w=PW, h=PH, name="vue caméra", clip=True, absolute=True, x=0, y=0,
    )
    sheet = F(
        RECT(40, 5, LINE, 3, name="poignée"),
        F(icon_tile("check", 44, SURFACE, G_GREEN, 22), F(T("Vous êtes au pont 3, zone 3E", 18, 800, NAVY), T("Poisson vert · près de l'escalier arrière", 13, 500, MUTED), gap=3), d="horizontal", gap=12, cross="center", sh="fill"),
        F(ICON("car", 18, NAVY), T("Mémoriser ma voiture ici", 15, 600, NAVY), F(RECT(44, 26, G_GREEN, 13), w=44, h=26, name="interrupteur activé"), d="horizontal", gap=10, cross="center", sh="fill", main="spaceBetween",
          pad=14, r=14, fill=SUBTLE),
        button("Aller à ma cabine 1170", "primary", icon="nav", full=True),
        name="feuille de résultat", w=PW, pad=[12, 20, 34, 20], gap=14, fill=SURFACE, r=28, cross="center", x=0, y=PH - 300, absolute=True, fx=SHADOW_HI,
    )
    return F(cam, status_bar(True), app_header("Scanner", "", True, None), sheet, name="M02 · Au garage : scan du panneau", w=PW, h=PH, fill="#000000", clip=True)


def m03_itineraire():
    route = [(0.07, 0.5), (0.07, 0.3), (0.38, 0.3), (0.38, 0.38)]
    mp = mcard(BOX(deck_plan(338, 330, vertical=True, selected=1170, route=route, you=(0.07, 0.42), show_numbers=False), w=338, h=330, clip=False, name="carte"), pad=16, name="carte du pont")
    step = mcard(
        F(tag("Étape 2 sur 4", NAVY, YELLOW), tag("Hors connexion", SUCCESS, SUCCESS_BG, "wifi_off"), d="horizontal", gap=8),
        F(icon_tile("stairs", 52, SURFACE, G_GREEN, 14), TW("Montez l'escalier arrière, au poisson vert, jusqu'au pont 11.", 18, 700, NAVY, lh="135%"), d="horizontal", gap=14, cross="center", sh="fill"),
        F(ICON("scan", 16, SEA), TW("Au palier, scannez le QR code pour vérifier où vous êtes.", 13, 600, SEA, lh="140%"), d="horizontal", gap=8, sh="fill"),
        name="consigne",
    )
    prog = F(*[RECT(1, 6, NAVY if i < 2 else LINE, 3, sh="fill") for i in range(4)], d="horizontal", gap=6, sh="fill", name="progression")
    opts = F(chip("Sans marches", "wheelchair", small=True), chip("Lire à voix haute", "volume", small=True), d="horizontal", gap=8)
    return phone("M03 · Itinéraire voiture → cabine", prog, mp, step, opts, title="Vers ma cabine", back="")


def m04_arrivee():
    return phone("M04 · Arrivée : ouvrir ma cabine",
                 mcard(BOX(deck_plan(338, 250, vertical=True, selected=1170, you=(0.38, 0.32), show_numbers=False), w=338, h=250, clip=False), pad=16, name="carte"),
                 mcard(F(icon_tile("checkc", 48, SURFACE, SUCCESS, 24), F(T("Vous êtes arrivé", 20, 800, NAVY), T("Cabine 1170 · pont 11", 14, 500, MUTED), gap=3), d="horizontal", gap=14, cross="center"),
                       name="arrivée"),
                 F(F(ICON("unlock", 34, NAVY), T("OUVRIR MA CABINE", 17, 800, NAVY, letterSpacing="4%"), T("Approchez le téléphone de la serrure", 12, 600, NAVY), gap=8, cross="center"),
                   w=370, h=150, r=24, fill=YELLOW, main="center", cross="center", fx=SHADOW_HI, name="grand bouton clé"),
                 F(ICON("shield", 18, NAVY), T("Mon point de rassemblement", 15, 600, NAVY), ICON("chev_r", 18, NAVY), d="horizontal", gap=10, pad=14, r=14, fill=SURFACE, sh="fill", cross="center", main="spaceBetween", name="sécurité"),
                 title="Cabine 1170", back="")


def m05_plan():
    poi = [("stairs", 0.065, 0.5, "Escalier"), ("stairs", 0.585, 0.3, "Escalier central"), ("elevator", 0.585, 0.7, "Ascenseur")]
    zones = [(0.1, 0.12, 0.38, 0.5, "Restaurant", "utensils"), (0.1, 0.5, 0.38, 0.88, "Self", "utensils"),
             (0.62, 0.15, 0.88, 0.5, "Bar", "glass"), (0.62, 0.5, 0.88, 0.85, "Enfants", "smile"), (0.4, 0.36, 0.56, 0.64, "Café", "glass")]
    mp = BOX(deck_plan(300, 470, vertical=True, show_numbers=False, pois=poi, you=(0.45, 0.25), zones=zones), w=300, h=470, clip=False)
    sheet = F(
        RECT(40, 5, LINE, 3),
        F(T("Sur le pont 9", 18, 800, NAVY), T("Restaurants et bars", 13, 500, MUTED), gap=2, sh="fill"),
        F(*[F(icon_tile(i, 36, NAVY, SUBTLE, 10), F(T(a, 14, 700, NAVY), T(b, 12, 500, MUTED), gap=2, sh="fill"), ICON("chev_r", 18, MUTED), d="horizontal", gap=12, cross="center", sh="fill") for i, a, b in [
            ("utensils", "Restaurant", "Horaires affichés à bord"), ("glass", "Bar", "Ouvert pendant la traversée (exemple)")]], gap=12, sh="fill"),
        name="feuille", w=PW, pad=[12, 20, 120, 20], gap=12, fill=SURFACE, r=28, cross="center", x=0, y=PH - 300, absolute=True, fx=SHADOW_HI,
    )
    content = [
        F(chip("Tout", None, True, True), chip("Manger", "utensils", small=True), chip("Enfants", "smile", small=True), chip("Chien", "paw", small=True), d="horizontal", gap=8),
        F(deck_selector(9, True, True), mp, d="horizontal", gap=12, name="sélecteur et carte"),
    ]
    root = phone("M05 · Plan du navire par pont", *content, title="Plan du navire", back="", overlay=[sheet])
    # la barre d'onglets passe au-dessus de la feuille
    tb = [k for k in root["children"] if k["name"] == "barre d'onglets"][0]
    root["children"].remove(tb)
    root["children"].append(tb)
    return root


def m06_lieu():
    res = mcard(
        F(icon_tile("paw", 48, NAVY, YELLOW, 14), F(T("Toilettes pour chiens", 19, 800, NAVY), T("Pont 7 · d'après le panneau du bord", 13, 500, MUTED), gap=3), d="horizontal", gap=12, cross="center"),
        F(ship_profile(330, 80, 7, 0.55), name="profil"),
        F(tag("4 ponts plus bas que vous", NAVY, SUBTLE, "layers"), tag("Par l'escalier central", NAVY, SUBTLE, "stairs"), d="horizontal", gap=6, wrap=True, sh="fill"),
        F(button("Y aller", "primary", icon="nav", full=True, size="s"), button("Partager", "soft", icon="share", size="s"), d="horizontal", gap=8, sh="fill"),
        name="résultat",
    )
    other = mcard(T("Aussi pour votre chien", 14, 700, NAVY),
                  *[F(ICON(i, 18, NAVY), T(t, 14, 500, NAVY), d="horizontal", gap=10, cross="center") for i, t in [("paw", "Chenil (selon le navire)"), ("sun", "Pont extérieur")]],
                  name="autres lieux")
    return phone("M06 · Recherche d'un lieu",
                 F(ICON("search", 20, NAVY), T("chien", 16, 600, NAVY), ICON("x", 18, MUTED), d="horizontal", gap=10, pad=[14, 16, 14, 16], r=14, fill=SURFACE, sh="fill", cross="center", stroke=NAVY, sw=1.5, name="recherche"),
                 res, other, title="Rechercher", back="")


def m07_assistant():
    msgs = F(
        F(F(T("Où puis-je promener mon chien ?", 15, 600, SURFACE), pad=[12, 14, 12, 14], r=16, fill=NAVY), d="horizontal", sh="fill", main="max"),
        F(icon_tile("sparkles", 32, NAVY, YELLOW, 16),
          F(TW("Les toilettes pour chiens sont au pont 7. Vous êtes au pont 11 : descendez l'escalier central.", 15, 500, NAVY, lh="145%"),
            F(icon_tile("paw", 36, NAVY, SUBTLE, 10), F(TW("Toilettes pour chiens", 14, 700, NAVY, lh="130%"), T("Pont 7", 12, 500, MUTED), gap=2, sh="fill"), button("Y aller", "primary", size="s"),
              d="horizontal", gap=10, cross="center", pad=10, r=12, fill=BG, sh="fill", name="carte lieu"),
            gap=10, pad=14, r=16, fill=SURFACE, sh="fill", fx=SHADOW, name="bulle"), d="horizontal", gap=10, sh="fill"),
        gap=14, sh="fill", name="conversation",
    )
    note = F(ICON("wifi_off", 14, SUCCESS), TW("Réponses calculées sur votre téléphone à partir du plan, sans réseau.", 12, 600, SUCCESS), d="horizontal", gap=6, sh="fill", name="note hors ligne")
    sugg = F(chip("Où est le restaurant ?", small=True), chip("Toilettes", small=True), chip("Mon point de rassemblement", small=True), d="horizontal", gap=8, wrap=True, sh="fill")
    mic = F(F(ICON("mic", 30, NAVY), w=72, h=72, r=36, fill=YELLOW, main="center", cross="center", fx=SHADOW_HI), T("Touchez pour parler", 12, 600, MUTED), gap=6, cross="center", sh="fill", name="micro")
    return phone("M07 · Assistant à bord (texte ou voix)", msgs, note, sugg, mic, title="Assistant", back="")


def m08_matin():
    notif = F(F(icon_tile("ship", 36, NAVY, YELLOW, 10), F(T("Arrivée à Bastia vers 7:30", 14, 700, "#111111"), T("Les garages ouvrent bientôt. Votre voiture : pont 3, zone 3E.", 13, 500, "#333333", fill_w=True), gap=2, sh="fill"), d="horizontal", gap=10, sh="fill"),
              pad=14, r=20, fill="#FFFFFFEB", sh="fill", fx=SHADOW, name="notification")
    return phone("M08 · Le matin : retour à la voiture", notif,
                 mcard(T("Bonjour !", 24, 800, NAVY), TW("Libérez votre cabine avant l'arrivée. Votre chemin vers la voiture est prêt.", 15, 500, MUTED, lh="145%"), name="message"),
                 mcard(BOX(iso_stack(338, 300, 11, True, False, car_deck=3), w=338, h=300, clip=False), name="ponts"),
                 big_action("car", "Retour à ma voiture", "Pont 3 · zone 3E · poisson vert", True),
                 title="À bord")


def m09_securite():
    return phone("M09 · Sécurité : mon point de rassemblement",
                 mcard(F(icon_tile("shield", 48, SURFACE, "#B42318", 14), F(T("En cas d'alerte", 20, 800, NAVY), T("Suivez toujours les consignes de l'équipage.", 13, 600, MUTED), gap=3), d="horizontal", gap=12, cross="center"),
                       name="alerte"),
                 mcard(F(T("Votre point de rassemblement", 15, 700, NAVY), example_tag(), gap=6),
                       T("Point B · pont 8", 26, 800, NAVY),
                       BOX(deck_plan(338, 240, vertical=True, selected=1170, route=[(0.38, 0.38), (0.38, 0.3), (0.585, 0.3)], show_numbers=False), w=338, h=240, clip=False),
                       TW("Le même chemin est affiché sur les panneaux du bord (parcours de fuite principal et secondaire).", 13, 500, MUTED, lh="140%"),
                       name="point"),
                 title="Sécurité", back="")


def m10_accessibilite():
    def toggle(icon, label, sub, on):
        return F(ICON(icon, 22, NAVY), F(T(label, 16, 700, NAVY), T(sub, 13, 500, MUTED, fill_w=True), gap=2, sh="fill"),
                 F(CIRCLE(22, SURFACE, x=(26 if on else 3), y=3), w=52, h=28, r=14, fill=SUCCESS if on else "#C5CADB", name="interrupteur"),
                 d="horizontal", gap=12, cross="center", sh="fill", pad=14, r=16, fill=SURFACE, fx=SHADOW, name=f"réglage {label}")
    # les pastilles d'interrupteur sont en position absolue dans leur rail
    t = [toggle("wheelchair", "Itinéraires sans marches", "Ascenseurs et rampes uniquement", True),
         toggle("text", "Texte agrandi", "Toute l'application", True),
         toggle("volume", "Lire les étapes à voix haute", "Avec le haut-parleur ou un casque", False),
         toggle("eye", "Contraste renforcé", "Couleurs plus marquées", False)]
    for tg in t:
        rail = tg["children"][2]
        rail["children"][0]["props"]["absolute"] = True
    return phone("M10 · Accessibilité", T("Adaptez le guidage", 26, 800, NAVY), TW("Ces réglages viennent de votre réservation (mobilité réduite) et restent modifiables.", 15, 500, MUTED, lh="145%"),
                 *t, title="Accessibilité", back="")


def m11_checkin_mobile():
    c = mcard(
        BOX(IMG("ho4", 338, 150, 12), F(T("Meilleur compromis", 11, 700, NAVY), pad=[4, 8, 4, 8], r=6, fill=YELLOW, x=10, y=10, absolute=True), w=338, h=150, r=12),
        F(F(T("Cabine 1170", 22, 800, NAVY), T("Pont 11 · partie arrière · intérieure", 13, 600, MUTED), gap=2), tag("Pont 11", NAVY, SUBTLE), d="horizontal", sh="fill", main="spaceBetween"),
        ship_profile(338, 70, 11, 0.28),
        *[F(ICON("check", 16, SUCCESS), T(t, 13, 500, NAVY), d="horizontal", gap=8, cross="center") for t in ["Loin de l'espace public : plus calme", "Escalier vers votre garage tout proche"]],
        F(button("Choisir", "primary", full=True, size="s"), button("Autres", "soft", size="s"), d="horizontal", gap=8, sh="fill"),
        name="proposition",
    )
    return phone("M11 · Enregistrement sur mobile (même module)", F(T("ÉTAPE 3 · INSTALLATIONS", 11, 700, MUTED, letterSpacing="6%"), T("Trois cabines pour vous", 22, 800, NAVY), gap=4),
                 F(T("1 / 3", 12, 700, MUTED), F(*[RECT(8 if i else 22, 8, NAVY if i == 0 else LINE, 4) for i in range(3)], d="horizontal", gap=6), d="horizontal", sh="fill", main="spaceBetween", cross="center"),
                 c, chat_input("Une question sur les cabines ?"), title="Enregistrement", back="", tabbar=False)


def m12_ar():
    arrows = []
    for i, (x, y, s) in enumerate([(176, 560, 1.0), (186, 470, 0.75), (193, 405, 0.55)]):
        w = 60 * s
        arrows.append(VEC(f"M {x:.1f} {y:.1f} l {w/2:.1f} {-w*0.6:.1f} l {w/2:.1f} {w*0.6:.1f} l {-w*0.25:.1f} 0 l {-w*0.25:.1f} {-w*0.3:.1f} l {-w*0.25:.1f} {w*0.3:.1f} Z",
                          fill=YELLOW, stroke=NAVY, sw=2, name=f"flèche AR {i+1}", opacity=1 - i * 0.15))
    cam = BOX(IMG("coursive", PW, PH, 0, "caméra : coursive"), RECT(PW, PH, "#0000002E", 0, x=0, y=0), *arrows,
              F(ICON("bed", 18, NAVY), T("Cabine 1170 · tout droit puis à gauche", 14, 700, NAVY), d="horizontal", gap=8, cross="center", pad=[10, 14, 10, 14], r=999, fill=YELLOW, x=50, y=150, absolute=True, name="étiquette AR"),
              w=PW, h=PH, x=0, y=0, absolute=True, name="vue caméra AR")
    info = F(F(tag("Piste production", WARN, WARN_BG, "info"), T("Démarre au scan d'un QR code (ancre connue), puis suit le téléphone sur quelques dizaines de mètres.", 13, 600, NAVY, fill_w=True, lineHeight="140%"), gap=8, sh="fill"),
             pad=16, r=20, fill="#FFFFFFF0", w=370, x=16, y=PH - 150, absolute=True, fx=SHADOW_HI, name="explication")
    return F(cam, status_bar(True), app_header("Guidage AR", "", True, None), info, name="M12 · Réalité augmentée (piste)", w=PW, h=PH, fill="#000000", clip=True)


# ─────────────────────────── Assemblage ───────────────────────────


def sha(p):
    return hashlib.sha256(Path(p).read_bytes()).hexdigest()


def main():
    tmp = Path(tempfile.mkdtemp(prefix="maquettes-"))
    images = {
        "ho4": RACINE / "references/01-officiel-cabines/cabineHO4.jpg",
        "ho4b": RACINE / "references/01-officiel-cabines/cabine1HO4.jpg",
        "cc4": RACINE / "references/01-officiel-cabines/cabineCC4.jpg",
        "lux": RACINE / "references/01-officiel-cabines/cabineLUX.jpg",
        "rendu": APP / "design/modele-3d/rendus/mega-serena-trois-quarts.png",
        "panneau": APP / "docs/fournis/photo-panneau-mega-serena-pont-9.jpg",
        "coursive": RACINE / "references/03-photos-commons/interior-of-mega-victoria-ship-1988/MV_Corridor_Deck_6_06_2023.jpg",
    }
    video = APP / "docs/fournis/checkin_cabine.mp4"
    if video.exists():
        frame = tmp / "existant.png"
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", "9", "-i", str(video), "-frames:v", "1", "-vf", "scale=1840:-1", str(frame)], check=True)
        images["existant"] = frame

    steps = [{"command": "text.loadFont", "params": {"path": str(POLICES / f"Montserrat-{w}.ttf")}} for w in (400, 500, 600, 700, 800)]
    steps.append({"command": "page.rename", "params": {"name": "0 · Ressources"}})
    x = 0
    for k, p in images.items():
        if not Path(p).exists():
            print(f"image absente, remplacée par un aplat : {p}", file=sys.stderr)
            continue
        IMAGES[k] = sha(p)
        steps.append({"command": "image.place", "params": {"path": str(p), "x": x, "y": 0, "name": k}})
        x += 2000

    def add_page(name, screens, cols, gw, gh, gapx, gapy, title, sub):
        steps.append({"command": "page.add", "params": {"name": name}})
        steps.append({"command": "page.select", "params": {"index": len([s for s in steps if s["command"] == "page.add"])}})
        steps.append({"command": "node.create", "params": {"type": "text", "x": 0, "y": -220, "text": title,
                                                           "props": {"fontFamily": "Montserrat", "fontWeight": 800, "fontSize": 64, "fill": NAVY}}})
        steps.append({"command": "node.create", "params": {"type": "text", "x": 0, "y": -120, "text": sub, "width": cols * (gw + gapx) - gapx,
                                                           "props": {"fontFamily": "Montserrat", "fontWeight": 500, "fontSize": 24, "fill": MUTED, "textAutoResize": "height", "lineHeight": "150%"}}})
        for i, scr in enumerate(screens):
            scr["x"] = (i % cols) * (gw + gapx)
            scr["y"] = (i // cols) * (gh + gapy)
            steps.append({"command": "node.create", "params": scr})

    note_web = ("Le choix de cabine dans le tunnel GWT existant, réservation reprise de la vidéo Corsica Ferries. "
                "Prototype de hackathon, non officiel. Les éléments marqués « Données d'exemple » restent à calculer à partir des plans.")
    add_page("1 · Enregistrement web", [w00_existant(), w01_accueil(), w02_types(), w03_assistant(), w04_propositions(), w05_plan2d(), w06_iso(), w07_3d(), w08_fiche(), w09_confirmation(), w10_integration()],
             3, 1440, 900, 120, 200, "Enregistrement web · choisir sa cabine", note_web)
    note_mob = ("Le module « À bord » dans l'app mobile existante (React Native, webview), utilisable hors connexion. "
                "Prototype de hackathon, non officiel. Contenus des ponts : panneau photographié à bord et plan de l'app.")
    add_page("2 · Mobile à bord", [m01_accueil(), m02_scan(), m03_itineraire(), m04_arrivee(), m05_plan(), m06_lieu(), m07_assistant(), m08_matin(), m09_securite(), m10_accessibilite(), m11_checkin_mobile(), m12_ar()],
             6, PW, PH, 80, 160, "À bord · se repérer et se déplacer", note_mob)
    steps.append({"command": "page.select", "params": {"index": 1}})

    script = tmp / "maquettes.jsonl"
    script.write_text("\n".join(json.dumps(s, ensure_ascii=False) for s in steps), encoding="utf-8")
    r = subprocess.run(["figcraft-cli", "run", str(script), "--out", str(SORTIE)], capture_output=True, text=True)
    for line in r.stdout.splitlines():
        if '"ok":false' in line:
            print(line[:600], file=sys.stderr)
    if r.returncode != 0:
        print(r.stderr[-2000:], file=sys.stderr)
        sys.exit(1)
    print(f"écrit : {SORTIE}")



def exporter():
    """Un PNG par écran : rendus/web (1x) et rendus/mobile (2x)."""
    for page, dossier, echelle in [("1 · Enregistrement web", "web", "1"), ("2 · Mobile à bord", "mobile", "2")]:
        out = RENDUS / dossier
        out.mkdir(parents=True, exist_ok=True)
        for f in out.glob("*.png"):
            f.unlink()
        subprocess.run(["figcraft-cli", "export", str(SORTIE), "-o", str(out), "--page", page, "--format", "png", "--scale", echelle],
                       check=True, capture_output=True)
    print(f"rendus : {RENDUS}")


# ─────────────────────────── Liens de prototype ───────────────────────────
# (écran de départ, calque cliquable, écran d'arrivée ou "back")
LIENS_WEB = [
    ("W00", None, "W01"),
    ("W01", "bouton Trouver ma cabine", "W03"), ("W01", "bouton Ouvrir le plan", "W05"), ("W01", "bouton Tout voir", "W02"),
    ("W02", "suivant", "W03"), ("W02", "vignette Avec hublot", "W05"),
    ("W03", "bouton Voir mes propositions", "W04"),
    ("W04", "bouton Choisir", "W08"), ("W04", "bouton Voir sur le plan", "W05"), ("W04", "bouton Modifier mes envies", "W03"),
    ("W05", "vue Ponts empilés", "W06"), ("W05", "vue 3D", "W07"), ("W05", "infobulle", "W08"), ("W05", "vue Liste", "W04"),
    ("W06", "vue Plan 2D", "W05"), ("W06", "vue 3D", "W07"), ("W06", "vue Liste", "W04"),
    ("W07", "vue Plan 2D", "W05"), ("W07", "vue Ponts empilés", "W06"), ("W07", "vue Liste", "W04"),
    ("W08", "bouton Valider la cabine 1170", "W09"),
    ("W09", "bouton Étape précédente", "W08"), ("W09", "bouton Étape suivante", "W10"),
]
LIENS_MOBILE = [
    ("M01", "action Aller à ma cabine", "M02"), ("M01", "action Où est ma voiture", "M08"), ("M01", "action Ouvrir ma cabine", "M04"), ("M01", "recherche", "M06"),
    ("M02", "bouton Aller à ma cabine 1170", "M03"),
    ("M03", "consigne", "M04"), ("M03", "chip Sans marches", "M10"),
    ("M04", "sécurité", "M09"),
    ("M06", "bouton Y aller", "M03"),
    ("M07", "bouton Y aller", "M03"),
    ("M08", "action Retour à ma voiture", "M03"),
    ("M11", "bouton Choisir", "M01"),
] + [(f"M{i:02d}", "bouton retour", "back") for i in range(2, 13)] \
  + [(f"M{i:02d}", "onglet À bord", "M01") for i in range(3, 11)] \
  + [(f"M{i:02d}", "menu", "M07") for i in (1, 3, 4, 5, 6, 8, 9, 10)]


def run_lignes(lignes, *extra):
    script = Path(tempfile.mkdtemp(prefix="liens-")) / "s.jsonl"
    script.write_text("\n".join(json.dumps(x, ensure_ascii=False) for x in lignes), encoding="utf-8")
    r = subprocess.run(["figcraft-cli", "run", str(script), "--in", str(SORTIE), *extra], capture_output=True, text=True)
    return [json.loads(l) for l in r.stdout.splitlines() if l.startswith("{")]


def relier():
    pages = {1: ("W", LIENS_WEB, "Enregistrement web"), 2: ("M", LIENS_MOBILE, "À bord")}
    actions = []
    for index, (pref, liens, flux) in pages.items():
        codes = sorted({a for a, _, _ in liens} | {d for _, _, d in liens if d != "back"})
        res = run_lignes([{"command": "page.select", "params": {"index": index}}] +
                         [{"command": "node.find", "params": {"name": f"{c} ·", "type": "FRAME", "limit": 1}} for c in codes])
        ecran = {c: r["result"]["ids"][0] for c, r in zip(codes, res[1:]) if r.get("ok") and r["result"]["ids"]}
        cibles = [(a, calque, d) for a, calque, d in liens if calque]
        res = run_lignes([{"command": "page.select", "params": {"index": index}}] +
                         [{"command": "node.find", "params": {"root": ecran[a], "name": calque, "limit": 1}} for a, calque, _ in cibles])
        trouve = {}
        for (a, calque, d), r in zip(cibles, res[1:]):
            if r.get("ok") and r["result"]["ids"]:
                trouve[(a, calque)] = r["result"]["ids"][0]
            else:
                print(f"lien ignoré, calque introuvable : {a} / {calque}", file=sys.stderr)
        actions.append({"command": "page.select", "params": {"index": index}})
        for a, calque, d in liens:
            src = ecran[a] if calque is None else trouve.get((a, calque))
            if src is None:
                continue
            if d == "back":
                actions.append({"command": "proto.interaction.add", "params": {"id": src, "trigger": {"type": "onClick"}, "action": {"type": "back"}}})
            else:
                actions.append({"command": "proto.interaction.add", "params": {"id": src, "trigger": {"type": "onClick"},
                                "action": {"type": "navigate", "dest": ecran[d]}, "transition": {"type": "smartAnimate"}, "durationMs": 300, "easing": "easeOut"}})
        actions.append({"command": "proto.flow.add", "params": {"start": ecran[f"{pref}00" if pref == "W" else "M01"], "name": flux}})
    actions.append({"command": "page.select", "params": {"index": 1}})
    res = run_lignes(actions, "--out", str(SORTIE), "--in-place")
    ko = [r for r in res if not r.get("ok")]
    n = sum(1 for a in actions if a["command"] == "proto.interaction.add")
    print(f"liens de prototype : {n} ajoutés, {len(ko)} en erreur")
    for r in ko[:5]:
        print(json.dumps(r, ensure_ascii=False)[:400], file=sys.stderr)


if __name__ == "__main__":
    main()
    relier()
    exporter()
