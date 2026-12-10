"""Prépare les textures de plan (un JPG par pont, cadré en mètres) et les zones colorées du plan officiel.

Entrée : le PDF du plan général (GA) rendu en PNG à 400 dpi (pdftoppm -r 400 -png plan.pdf p).
Sortie : textures/plan-pont-N.jpg et donnees/zones-ga.json.
Repère : x en mètres depuis le couple 0 (perpendiculaire arrière), y vers bâbord (haut du plan), échelle 18,93 px/m.
"""
import json, sys
from pathlib import Path
import numpy as np
from PIL import Image
Image.MAX_IMAGE_PIXELS = None
ICI = Path(__file__).resolve().parent.parent
PNG = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("/private/tmp/claude-501/s/888228995677/scratchpad/ga")
S = 18.93
CAL = {  # pont: (page, X0 px du couple 0, Y px de l'axe)
    7: ("p-2.png", 492, 2234), 8: ("p-2.png", 492, 1631), 9: ("p-2.png", 492, 1027),
    10: ("p-2.png", 492, 424), 11: ("p-1.png", 490, 2667), 12: ("p-1.png", 490, 1970),
}
CADRE = (-14.0, 166.0, -16.0, 16.0)  # x0, x1, y0, y1 en mètres
pages = {}
zones = {}
for pont, (page, X0, YC) in CAL.items():
    if page not in pages:
        pages[page] = Image.open(PNG / page).convert("RGB")
    im = pages[page]
    x0, x1, y0, y1 = CADRE
    box = (int(X0 + x0 * S), int(YC - y1 * S), int(X0 + x1 * S), int(YC - y0 * S))
    crop = im.crop(box)
    crop.save(ICI / "textures" / f"plan-pont-{pont}.jpg", quality=88)
    # zones colorées : orange (escaliers, halls) et vert (espaces publics), composantes connexes
    a = np.asarray(crop).astype(int)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    masques = {
        "hall_escalier": (r > 215) & (g > 160) & (g < 215) & (b > 100) & (b < 175) & (r - b > 60),
        "espace_public": (g > 170) & (r < 200) & (b < 190) & (g - r > 15) & (g - b > 15),
    }
    zones[pont] = []
    for nom, m in masques.items():
        # composantes connexes simples par remplissage sur une grille réduite (pas de dépendance scipy)
        k = 6
        h, w = m.shape[0] // k, m.shape[1] // k
        small = m[: h * k, : w * k].reshape(h, k, w, k).mean((1, 3)) > 0.35
        vu = np.zeros_like(small)
        for i in range(h):
            for j in range(w):
                if small[i, j] and not vu[i, j]:
                    pile, pts = [(i, j)], []
                    vu[i, j] = True
                    while pile:
                        p, q = pile.pop(); pts.append((p, q))
                        for dp, dq in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                            u, v = p + dp, q + dq
                            if 0 <= u < h and 0 <= v < w and small[u, v] and not vu[u, v]:
                                vu[u, v] = True; pile.append((u, v))
                    if len(pts) * (k / S) ** 2 < 6:  # moins de 6 m² : ignoré
                        continue
                    ii = [p for p, _ in pts]; jj = [q for _, q in pts]
                    zones[pont].append({
                        "type": nom, "surface_m2": round(len(pts) * (k / S) ** 2, 1),
                        "x0": round(x0 + min(jj) * k / S, 2), "x1": round(x0 + (max(jj) + 1) * k / S, 2),
                        "y0": round(y1 - (max(ii) + 1) * k / S, 2), "y1": round(y1 - min(ii) * k / S, 2),
                    })
    print(pont, {n: sum(1 for z in zones[pont] if z["type"] == n) for n in masques})
(ICI / "donnees" / "zones-ga.json").write_text(json.dumps(zones, indent=1))
