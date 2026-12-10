"""OCR de TOUS les textes du plan GA (noms de salles, numéros, mentions), pont par pont, en mètres.

    uv run --with pillow python ocr_textes.py <dossier_png_ga> <ponts...>
Sortie : ../donnees/textes-pont-N.json  [{t, x, y, l, h, c}] (centre en mètres, largeur, hauteur, confiance).
"""
import json, subprocess, sys, tempfile
from pathlib import Path
from PIL import Image
Image.MAX_IMAGE_PIXELS = None
ICI = Path(__file__).resolve().parent
S = 18.93
CAL = {7: ("p-2.png", 492, 2234), 8: ("p-2.png", 492, 1631), 9: ("p-2.png", 492, 1027), 10: ("p-2.png", 492, 424),
       11: ("p-1.png", 490, 2667), 12: ("p-1.png", 490, 1970), 6: ("p-2.png", 492, 2846)}
GA = Path(sys.argv[1])
T, OV, UP = 520, 140, 3
for p in map(int, sys.argv[2:]):
    page, X0, YC = CAL[p]
    im = Image.open(GA / page).convert("RGB")
    bx0, by0 = int(round(X0 - 14 * S)), int(round(YC - 16 * S))
    crop = im.crop((bx0, by0, int(round(X0 + 166 * S)), int(round(YC + 16 * S))))
    W, H = crop.size
    hits = []
    with tempfile.TemporaryDirectory() as d:
        x = 0
        while x < W:
            y = 0
            while y < H:
                w, h = min(T, W - x), min(T, H - y)
                tuile = Path(d) / "t.png"
                crop.crop((x, y, x + w, y + h)).resize((w * UP, h * UP), Image.LANCZOS).save(tuile)
                out = subprocess.run([str(ICI / "ocr_bin"), str(tuile), "0", "0", str(w * UP), str(h * UP)], capture_output=True, text=True).stdout
                for ligne in out.splitlines():
                    try:
                        o = json.loads(ligne)
                    except Exception:
                        continue
                    if not o["t"].strip():
                        continue
                    hits.append({"t": o["t"].strip(), "px": x + o["x"] / UP, "py": y + o["y"] / UP, "pw": o["w"] / UP, "ph": o["h"] / UP, "c": o["c"]})
                y += T - OV
            x += T - OV
    # dédoublonnage des tuiles qui se recouvrent : on garde la boîte la plus confiante parmi celles qui se chevauchent beaucoup
    hits.sort(key=lambda o: -o["c"] * len(o["t"]))
    gardes = []
    for o in hits:
        ok = True
        for g in gardes:
            ix = max(0, min(o["px"] + o["pw"], g["px"] + g["pw"]) - max(o["px"], g["px"]))
            iy = max(0, min(o["py"] + o["ph"], g["py"] + g["ph"]) - max(o["py"], g["py"]))
            if ix * iy > 0.5 * min(o["pw"] * o["ph"], g["pw"] * g["ph"]):
                ok = False
                break
        if ok:
            gardes.append(o)
    res = [{"t": o["t"], "x": round((bx0 + o["px"] + o["pw"] / 2 - X0) / S, 2), "y": round((YC - (by0 + o["py"] + o["ph"] / 2)) / S, 2),
            "l": round(o["pw"] / S, 2), "h": round(o["ph"] / S, 2), "c": round(o["c"], 2)} for o in gardes]
    res.sort(key=lambda o: (o["x"], -o["y"]))
    (ICI.parent / "donnees" / f"textes-pont-{p}.json").write_text(json.dumps(res, ensure_ascii=False, indent=0))
    print(p, len(res), "textes")
