"""Redressement des photos des plans d'évacuation de la fac (RDC, R+1, R+2).

Les photos (iPhone, 4032×3024, orientation EXIF « tournée de 90° ») sont prises de face,
avec une légère inclinaison. On :
  1. applique l'orientation EXIF : le plan est alors à l'endroit (étiquette « RDC », « R+1 »,
     « R+2 » lisible en bas à droite), nord en haut (coursive et escaliers extérieurs en haut) ;
  2. détecte les segments du dessin (LSD d'OpenCV), sépare les quasi-horizontaux et les
     quasi-verticaux, et estime leurs deux points de fuite (moindres carrés robustes) ;
  3. avec la focale de l'iPhone 15 Pro (objectif principal, 24 mm équivalent), en déduit
     l'orientation du plan de l'affiche par rapport à l'appareil, et calcule l'homographie
     d'une vue de face (rotation synthétique de la caméra) : les murs deviennent
     horizontaux/verticaux et les angles droits sont rétablis.

Inclinaisons trouvées : 0,5° à 1,4° ; résidus angulaires médians 0,003 à 0,008 rad
(la feuille n'est pas parfaitement plane : quelques pixels de courbure subsistent).

Sorties (dans ../fac/cao/fonds/) :
  <niveau>-redresse.jpg      photo redressée, utilisée comme fond dans CADCraft
  homographies.json          homographie de chaque étage (photo orientée → image redressée)

Lancer :  uv run --with opencv-python-headless --with numpy python redresse_fac.py
"""

from __future__ import annotations

import json
from pathlib import Path

import cv2
import numpy as np

ICI = Path(__file__).resolve().parent
PHOTOS = ICI.parent / "fac" / "photos-plans"
SORTIE = ICI.parent / "fac" / "cao" / "fonds"

PHOTO = {"RDC": "plan-rdc.jpg", "R1": "plan-r1.jpg", "R2": "plan-r2.jpg"}
# Focale en pixels : 24 mm équivalent 24×36, rapportés à la diagonale de l'image 4032×3024
FOCALE_PX = 24 * np.hypot(3024, 4032) / np.hypot(36, 24)


def orientee(chemin: Path) -> np.ndarray:
    """Photo à l'endroit : OpenCV applique l'orientation EXIF par défaut."""
    im = cv2.imread(str(chemin), cv2.IMREAD_COLOR)
    if im.shape[0] < im.shape[1]:  # sécurité : si l'EXIF n'a pas été appliqué
        im = cv2.rotate(im, cv2.ROTATE_90_CLOCKWISE)
    return im


def point_de_fuite(segs: np.ndarray, longueurs: np.ndarray) -> np.ndarray:
    p1 = np.c_[segs[:, :2], np.ones(len(segs))]
    p2 = np.c_[segs[:, 2:], np.ones(len(segs))]
    droites = np.cross(p1, p2)
    droites /= np.linalg.norm(droites[:, :2], axis=1)[:, None]
    poids = longueurs.copy()
    milieux = (segs[:, :2] + segs[:, 2:]) / 2
    dirs = segs[:, 2:] - segs[:, :2]
    for _ in range(10):
        vp = np.linalg.svd(droites * np.sqrt(poids)[:, None])[2][-1]
        d = vp[:2] / vp[2] - milieux if abs(vp[2]) > 1e-9 else np.tile(vp[:2], (len(segs), 1))
        sin = np.abs(d[:, 0] * dirs[:, 1] - d[:, 1] * dirs[:, 0]) / (np.linalg.norm(d, axis=1) * np.linalg.norm(dirs, axis=1))
        poids = longueurs / (1 + (sin / 0.003) ** 2)
    return vp


def homographie(im: np.ndarray) -> tuple[np.ndarray, float]:
    g = cv2.cvtColor(im, cv2.COLOR_BGR2GRAY)
    h, w = g.shape
    segs = cv2.createLineSegmentDetector().detect(g)[0].reshape(-1, 4)
    L = np.hypot(segs[:, 2] - segs[:, 0], segs[:, 3] - segs[:, 1])
    segs, L = segs[L > 80], L[L > 80]
    ang = np.degrees(np.arctan2(segs[:, 3] - segs[:, 1], segs[:, 2] - segs[:, 0])) % 180
    horiz = (ang < 8) | (ang > 172)
    vert = np.abs(ang - 90) < 8
    vh = point_de_fuite(segs[horiz], L[horiz])
    vv = point_de_fuite(segs[vert], L[vert])
    K = np.array([[FOCALE_PX, 0, w / 2], [0, FOCALE_PX, h / 2], [0, 0, 1]])
    Ki = np.linalg.inv(K)
    d1 = Ki @ vh
    d1 /= np.linalg.norm(d1)
    d2 = Ki @ vv
    d2 /= np.linalg.norm(d2)
    if d1[0] < 0:
        d1 = -d1
    if d2[1] < 0:
        d2 = -d2
    x = d1
    y = d2 - (d2 @ x) * x
    y /= np.linalg.norm(y)
    z = np.cross(x, y)
    H = K @ np.vstack([x, y, z]) @ Ki
    coins = H @ np.array([[0, 0, 1], [w, 0, 1], [w, h, 1], [0, h, 1]], float).T
    coins = coins[:2] / coins[2]
    T = np.array([[1, 0, -coins[0].min()], [0, 1, -coins[1].min()], [0, 0, 1]])
    inclinaison = float(np.degrees(np.arccos(abs(z[2]))))
    return T @ H, inclinaison


def main() -> None:
    SORTIE.mkdir(parents=True, exist_ok=True)
    res = {}
    for niv, nom in PHOTO.items():
        im = orientee(PHOTOS / nom)
        H, inc = homographie(im)
        h, w = im.shape[:2]
        c = H @ np.array([[0, 0, 1], [w, 0, 1], [w, h, 1], [0, h, 1]], float).T
        c = c[:2] / c[2]
        W, Hh = int(c[0].max()), int(c[1].max())
        r = cv2.warpPerspective(im, H, (W, Hh), flags=cv2.INTER_CUBIC, borderValue=(255, 255, 255))
        cv2.imwrite(str(SORTIE / f"{niv}-redresse.jpg"), r, [cv2.IMWRITE_JPEG_QUALITY, 88])
        res[niv] = {"photo": nom, "homographie": H.tolist(), "taille": [W, Hh], "inclinaison_deg": round(inc, 2)}
        print(f"{niv} : {nom} → {niv}-redresse.jpg ({W}×{Hh}), inclinaison {inc:.2f}°")
    (SORTIE / "homographies.json").write_text(json.dumps(res, indent=1, ensure_ascii=False))


if __name__ == "__main__":
    main()
