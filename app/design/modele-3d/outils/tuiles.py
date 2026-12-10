"""Tuiles de lecture pour les agents : le plan GA agrandi avec une grille métrique, et la carte des salles numérotées.

    uv run --with opencv-python-headless --with numpy python tuiles.py <dossier_png_ga> <dossier_sortie> <ponts...>

Une tuile couvre 30 m de long (recouvrement 4 m) sur toute la largeur du pont (y de -16 à +16 m), agrandie 2,4 fois.
Grille : un trait fin par mètre, un trait marqué et coté tous les 5 m (x en haut et en bas, y à gauche et à droite).
"""
import json, sys
from pathlib import Path
import numpy as np
import cv2

ICI = Path(__file__).resolve().parent
S = 18.93
CAL = {7: ("p-2.png", 492, 2234), 8: ("p-2.png", 492, 1631), 9: ("p-2.png", 492, 1027), 10: ("p-2.png", 492, 424),
       11: ("p-1.png", 490, 2667), 12: ("p-1.png", 490, 1970), 6: ("p-2.png", 492, 2846)}
LONG, RECOUV, K = 30.0, 4.0, 2.4
Y0, Y1 = -16.0, 16.0


def tuiles_x():
    x, out = -14.0, []
    while x < 166:
        out.append((x, min(x + LONG, 166.0)))
        x += LONG - RECOUV
    return out


def grille(img, x0, x1):
    h, w = img.shape[:2]
    px = lambda x: int(round((x - x0) * S * K))
    py = lambda y: int(round((Y1 - y) * S * K))
    for xm in range(int(np.ceil(x0)), int(x1) + 1):
        fort = xm % 5 == 0
        cv2.line(img, (px(xm), 0), (px(xm), h), (0, 150, 255) if fort else (215, 215, 215), 1)
        if fort:
            for yy in (14, h - 6):
                cv2.putText(img, f"x{xm}", (px(xm) + 2, yy), cv2.FONT_HERSHEY_SIMPLEX, 0.45, (0, 90, 220), 1, cv2.LINE_AA)
    for ym in range(int(Y0), int(Y1) + 1):
        fort = ym % 5 == 0
        cv2.line(img, (0, py(ym)), (w, py(ym)), (0, 150, 255) if fort else (215, 215, 215), 1)
        if fort:
            for xx in (2, w - 44):
                cv2.putText(img, f"y{ym:+d}", (xx, py(ym) - 3), cv2.FONT_HERSHEY_SIMPLEX, 0.45, (0, 90, 220), 1, cv2.LINE_AA)
    return img


def main():
    GA, sortie = Path(sys.argv[1]), Path(sys.argv[2])
    sortie.mkdir(parents=True, exist_ok=True)
    index = []
    for p in map(int, sys.argv[3:]):
        page, X0, YC = CAL[p]
        img = cv2.imread(str(GA / page))
        plan = json.loads((ICI.parent / "donnees" / f"plan-pont-{p}.json").read_text())
        for k, (x0, x1) in enumerate(tuiles_x()):
            c = img[int(round(YC - Y1 * S)):int(round(YC - Y0 * S)), int(round(X0 + x0 * S)):int(round(X0 + x1 * S))]
            big = cv2.resize(c, None, fx=K, fy=K, interpolation=cv2.INTER_CUBIC)
            base = big.copy()
            f_plan = sortie / f"pont-{p}-t{k}-plan.png"
            cv2.imwrite(str(f_plan), grille(big, x0, x1))
            # carte des salles : contours colorés et numéros au point repère
            sal = (base * 0.55 + 255 * 0.45).astype(np.uint8)
            for r in plan["regions"]:
                rx, ry = r["repere"]
                if not (x0 - 1 <= rx <= x1 + 1):
                    continue
                P = np.array([[(x - x0) * S * K, (Y1 - y) * S * K] for x, y in r["poly"]], np.int32)
                col = tuple(int(v) for v in np.random.default_rng(r["id"]).integers(40, 200, 3))
                cv2.polylines(sal, [P], True, col, 2)
                tx, ty = int((rx - x0) * S * K), int((Y1 - ry) * S * K)
                cv2.putText(sal, f"S{r['id']}", (tx - 12, ty + 5), cv2.FONT_HERSHEY_SIMPLEX, 0.5, (255, 255, 255), 3, cv2.LINE_AA)
                cv2.putText(sal, f"S{r['id']}", (tx - 12, ty + 5), cv2.FONT_HERSHEY_SIMPLEX, 0.5, col, 1, cv2.LINE_AA)
            f_sal = sortie / f"pont-{p}-t{k}-salles.png"
            cv2.imwrite(str(f_sal), grille(sal, x0, x1))
            index.append({"pont": p, "tuile": k, "x0": x0, "x1": x1, "plan": str(f_plan), "salles": str(f_sal)})
    (sortie / "index.json").write_text(json.dumps(index, indent=1))
    print(len(index), "tuiles")


if __name__ == "__main__":
    main()
