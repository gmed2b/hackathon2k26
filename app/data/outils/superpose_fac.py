# /// script
# requires-python = ">=3.10"
# dependencies = ["ezdxf>=1.1", "opencv-python-headless>=4.8", "numpy>=1.24"]
# ///
"""Superpose le dessin CAO (batiment-fac.dxf) sur la photo redressée de chaque étage.

Sert à vérifier le relevé à l'œil : murs en rouge, portes en jaune, contours des espaces
en vert, escaliers en bleu, ascenseur en magenta, repères QR en orange.

    uv run app/data/outils/superpose_fac.py
    → app/data/fac/cao/rendus/superposition-{RDC,R1,R2}.jpg
"""
from __future__ import annotations

from pathlib import Path

import json

import cv2
import ezdxf
import numpy as np

from releve_cao_fac import METRES_PAR_PIXEL, ORIGINE_PX, RECALAGE

ICI = Path(__file__).resolve().parent
CAO = ICI.parent / "fac" / "cao"
LARGEUR_SORTIE = 1600

COULEURS = {  # BGR
    "MURS": (40, 40, 220),
    "PORTES": (0, 200, 255),
    "ESPACES": (40, 170, 40),
    "ESCALIERS": (220, 90, 20),
    "ASCENSEUR": (200, 40, 200),
    "REPERES": (0, 120, 255),
}


def vers_px(niv: str, x: float, y: float) -> tuple[float, float]:
    """Mètres du dessin → pixels de la photo redressée de l'étage (inverse de vers_m)."""
    k, tx, ty = RECALAGE[niv]
    X = x / METRES_PAR_PIXEL + ORIGINE_PX[0]
    Y = -y / METRES_PAR_PIXEL + ORIGINE_PX[1]
    return (X - tx) / k, (Y - ty) / k


def main() -> None:
    plan_v2 = CAO.parent.parent.parent / "navires" / "FAC" / "sources" / "batiment-v2.json"
    plan = json.loads(plan_v2.read_text()) if plan_v2.exists() else None
    doc = ezdxf.readfile(CAO / "batiment-fac.dxf")
    msp = doc.modelspace()
    (CAO / "rendus").mkdir(exist_ok=True)
    for niv in RECALAGE:
        img = cv2.imread(str(CAO / "fonds" / f"{niv}-redresse.jpg"))
        img = (img * 0.55 + 255 * 0.45).astype(np.uint8)  # fond éclairci
        voile = img.copy()

        def pts(seq):
            return np.array([vers_px(niv, p[0], p[1]) for p in seq], np.int32)

        entites = [(e, e.dxf.layer[len(niv) + 1:]) for e in msp if e.dxf.layer.startswith(niv + "-")]
        for e, nom in entites:  # 1er passage : murs en aplat semi-transparent
            if nom == "MURS" and e.dxftype() == "LWPOLYLINE":
                cv2.fillPoly(voile, [pts([(v[0], v[1]) for v in e.get_points("xy")])], COULEURS["MURS"])
        img = cv2.addWeighted(voile, 0.5, img, 0.5, 0)
        for e, nom in entites:  # 2e passage : traits
            c = COULEURS.get(nom)
            if c is None or nom == "MURS":
                continue
            if e.dxftype() == "LWPOLYLINE":
                cv2.polylines(img, [pts([(v[0], v[1]) for v in e.get_points("xy")])], True, c, 5 if nom == "ESPACES" else 4)
            elif e.dxftype() == "LINE" and nom == "PORTES":
                a = vers_px(niv, e.dxf.start.x, e.dxf.start.y)
                b = vers_px(niv, e.dxf.end.x, e.dxf.end.y)
                cv2.line(img, tuple(map(int, a)), tuple(map(int, b)), c, 12)
            elif e.dxftype() == "CIRCLE":
                ctr = vers_px(niv, e.dxf.center.x, e.dxf.center.y)
                cv2.circle(img, tuple(map(int, ctr)), 18, c, -1)
        if plan:  # graphe de circulation de batiment-v2.json (plan : y vers le sud, échelle corrigée)
            k = plan["echelle"]["correction"]
            nd = {n["id"]: n for n in plan["noeuds"]}

            def npx(n):
                return tuple(int(v) for v in vers_px(niv, n["x"] / k, -n["y"] / k))
            for l in plan["liaisons"]:
                a, b = nd[l["de"]], nd[l["a"]]
                if a["niveau"] == niv and b["niveau"] == niv:
                    cv2.line(img, npx(a), npx(b), (160, 60, 0) if l["mode"] == "marche" else (0, 0, 0), 3)
            for n in nd.values():
                if n["niveau"] == niv:
                    cv2.circle(img, npx(n), 9 if n["type"] != "lieu" else 16, (120, 0, 120) if n["type"] == "lieu" else (160, 60, 0), -1)
        h, w = img.shape[:2]
        petit = cv2.resize(img, (LARGEUR_SORTIE, int(h * LARGEUR_SORTIE / w)), interpolation=cv2.INTER_AREA)
        sortie = CAO / "rendus" / f"superposition-{niv}.jpg"
        cv2.imwrite(str(sortie), petit, [cv2.IMWRITE_JPEG_QUALITY, 82])
        print(f"{sortie.relative_to(ICI.parent.parent)} écrit")


if __name__ == "__main__":
    main()
