"""Vectorise le plan général (GA) pont par pont : cloisons, portes, îlots de mobilier, salles.

    uv run --with opencv-python-headless --with numpy --with scikit-image python vectoriser.py <dossier_png_ga> <ponts...>

Méthode :
1. Encre « imprimée » par double seuil : on part des cœurs très sombres (luminance < 75) et on les étend aux pixels
   moyennement sombres qui les touchent. Les annotations manuscrites (cercles 7A…11F et leurs traits de rappel),
   plus claires, disparaissent ; les aplats de couleur (halls orange, espaces verts) ne sont pas de l'encre.
2. Le réseau principal de traits (composantes connexes étendues) donne les cloisons ; les petites composantes
   isolées sont des îlots : mobilier dessiné, textes, symboles.
3. Squelette du réseau → graphe → polylignes. Les arcs de cercle de rayon 0,5 à 1,15 m sont des battants de porte :
   on en déduit la charnière, la largeur et le sens, et on retire l'arc et le vantail des cloisons.
4. Les salles sont les zones blanches fermées une fois les baies de porte refermées par un trait virtuel.

Sortie : ../donnees/plan-pont-N.json et des images de contrôle dans le dossier de travail (3e argument optionnel).
Repère : x en mètres depuis le couple 0, y vers bâbord (haut du plan), échelle 18,93 px/m.
"""
import json, math, sys
from pathlib import Path
import numpy as np
import cv2
from skimage.morphology import skeletonize

ICI = Path(__file__).resolve().parent
S = 18.93
CAL = {7: ("p-2.png", 492, 2234), 8: ("p-2.png", 492, 1631), 9: ("p-2.png", 492, 1027), 10: ("p-2.png", 492, 424),
       11: ("p-1.png", 490, 2667), 12: ("p-1.png", 490, 1970), 6: ("p-2.png", 492, 2846)}
X_MIN, X_MAX, Y_MIN, Y_MAX = -14.0, 166.0, -16.0, 16.0


def recadrer(img, X0, YC):
    bx0, by0 = int(round(X0 + X_MIN * S)), int(round(YC - Y_MAX * S))
    bx1, by1 = int(round(X0 + X_MAX * S)), int(round(YC - Y_MIN * S))
    return img[by0:by1, bx0:bx1].copy(), bx0, by0


def encre(c):
    hsv = cv2.cvtColor(c, cv2.COLOR_BGR2HSV)
    lum = cv2.cvtColor(c, cv2.COLOR_BGR2GRAY).astype(int)
    m = (((lum < 150) & (hsv[..., 1] < 110)) | (lum < 75)).astype(np.uint8)
    # on retire les grosses taches pleines (points de feutre au bout des traits de rappel), gardées à part
    d = cv2.distanceTransform(m, cv2.DIST_L2, 3)
    taches = (d >= 4.5).astype(np.uint8)
    taches = cv2.dilate(taches, np.ones((11, 11), np.uint8)) & m
    return m, taches


def graphe_squelette(sk):
    """Graphe d'un squelette binaire : renvoie la liste des polylignes (listes de (ligne, colonne)).

    Les pixels de degré différent de 2 (extrémités, carrefours) sont regroupés en amas-nœuds ; chaque chemin
    de pixels de degré 2 entre deux amas devient une polyligne, prolongée jusqu'au centre des amas qu'elle touche.
    """
    sk = (sk > 0).astype(np.uint8)
    H, W = sk.shape
    k = np.ones((3, 3), np.float32); k[1, 1] = 0
    deg = np.rint(cv2.filter2D(sk.astype(np.float32), -1, k, borderType=cv2.BORDER_CONSTANT)).astype(np.int32) * sk
    noeud = ((sk > 0) & (deg != 2)).astype(np.uint8)
    nn, lab_n, _, cen_n = cv2.connectedComponentsWithStats(noeud, connectivity=8)
    arete = ((sk > 0) & (noeud == 0)).astype(np.uint8)
    na, lab_a = cv2.connectedComponents(arete, connectivity=8)
    vois = [(-1, -1), (-1, 0), (-1, 1), (0, -1), (0, 1), (1, -1), (1, 0), (1, 1)]
    # pixels de chaque arête
    rs, cs = np.nonzero(arete)
    ids = lab_a[rs, cs]
    ordre = np.argsort(ids, kind="stable")
    rs, cs, ids = rs[ordre], cs[ordre], ids[ordre]
    bornes = np.searchsorted(ids, np.arange(1, na + 1))
    bornes = list(bornes) + [len(ids)]
    polys = []
    for a in range(1, na):
        pr, pc = rs[bornes[a - 1]:bornes[a]], cs[bornes[a - 1]:bornes[a]]
        pts = set(zip(pr.tolist(), pc.tolist()))
        if not pts:
            continue
        def voisins(p):
            return [(p[0] + u, p[1] + v) for u, v in vois if (p[0] + u, p[1] + v) in pts]
        bouts = [p for p in pts if len(voisins(p)) <= 1]
        depart = bouts[0] if bouts else next(iter(pts))
        chemin = [depart]
        vu = {depart}
        cur = depart
        while True:
            nx = [q for q in voisins(cur) if q not in vu]
            if not nx:
                break
            # préférer les voisins 4-connexes pour suivre la ligne sans sauter
            nx.sort(key=lambda q: abs(q[0] - cur[0]) + abs(q[1] - cur[1]))
            cur = nx[0]
            chemin.append(cur)
            vu.add(cur)
        # rattacher aux amas-nœuds voisins des deux extrémités
        def noeud_voisin(p):
            for u, v in vois:
                rr, cc = p[0] + u, p[1] + v
                if 0 <= rr < H and 0 <= cc < W and lab_n[rr, cc]:
                    cx, cy = cen_n[lab_n[rr, cc]]
                    return (int(round(cy)), int(round(cx)))
            return None
        n0, n1 = noeud_voisin(chemin[0]), noeud_voisin(chemin[-1])
        if n0:
            chemin.insert(0, n0)
        if n1:
            chemin.append(n1)
        if not bouts and len(chemin) > 3:
            chemin.append(chemin[0])
        polys.append(chemin)
    return polys


def cercle(pts):
    """Ajustement algébrique d'un cercle (Kåsa) : centre (x, y), rayon, résidu RMS."""
    x, y = pts[:, 0].astype(float), pts[:, 1].astype(float)
    A = np.c_[2 * x, 2 * y, np.ones_like(x)]
    b = x ** 2 + y ** 2
    sol, *_ = np.linalg.lstsq(A, b, rcond=None)
    cx, cy = sol[0], sol[1]
    r = math.sqrt(max(sol[2] + cx ** 2 + cy ** 2, 0))
    res = np.sqrt(np.mean((np.hypot(x - cx, y - cy) - r) ** 2))
    return cx, cy, r, res


def decouper_arcs(polys):
    """Cherche les arcs de porte (rayon 0,5 à 1,15 m, balayage 55 à 115°) à l'intérieur des polylignes.

    À 1:200, l'arc d'une porte est souvent soudé au mur ou au vantail dans le squelette : on le cherche par
    fenêtre glissante (rapport longueur / corde d'un arc, puis ajustement de cercle) et on coupe la polyligne
    autour. Renvoie (nouvelles polylignes, indices des arcs dans cette liste, cercles des arcs).
    """
    sortie, arcs, cercles = [], [], {}
    for q in polys:
        n = len(q)
        if n < 12:
            sortie.append(q)
            continue
        cum = np.concatenate([[0.0], np.cumsum(np.hypot(np.diff(q[:, 0]), np.diff(q[:, 1])))])
        trouves = []
        i = 0
        while i <= n - 12:
            meilleur = None
            for j in range(i + 11, min(n, i + 50), 2):
                L = cum[j] - cum[i]
                ch = math.hypot(q[j][0] - q[i][0], q[j][1] - q[i][1])
                if ch < 1:
                    continue
                ratio = L / ch
                if ratio > 1.3:
                    break
                if ratio < 1.035:
                    continue
                cx, cy, r, res = cercle(q[i:j + 1])
                if not (0.5 * S <= r <= 1.15 * S) or res > 1.0:
                    continue
                a0 = math.atan2(q[i][1] - cy, q[i][0] - cx); a1 = math.atan2(q[j][1] - cy, q[j][0] - cx)
                bal = abs((a1 - a0 + math.pi) % (2 * math.pi) - math.pi)
                if math.radians(55) <= bal <= math.radians(115):
                    meilleur = (j, cx, cy, r)
            if meilleur:
                trouves.append((i, meilleur[0], meilleur[1:]))
                i = meilleur[0]
            else:
                i += 2
        if not trouves:
            sortie.append(q)
            continue
        debut = 0
        for i, j, cer in trouves:
            if i - debut >= 2:
                sortie.append(q[debut:i + 1])
            arcs.append(len(sortie)); cercles[len(sortie)] = cer
            sortie.append(q[i:j + 1])
            debut = j
        if n - 1 - debut >= 2:
            sortie.append(q[debut:])
    return sortie, arcs, cercles


def longueur(p):
    return float(np.sum(np.hypot(np.diff(p[:, 0]), np.diff(p[:, 1]))))


def traiter(p, GA, travail):
    page, X0, YC = CAL[p]
    img = cv2.imread(str(GA / page))
    c, bx0, by0 = recadrer(img, X0, YC)
    Hc, Wc = c.shape[:2]

    def m_x(col):
        return round(float(bx0 + col - X0) / S, 3)

    def m_y(row):
        return round(float(YC - (by0 + row)) / S, 3)

    ink, taches = encre(c)
    ink_net = ink & (1 - taches)
    # composantes : réseau (grandes) / îlots (petites)
    n, lab, st, cen = cv2.connectedComponentsWithStats(ink_net, 8)
    reseau = np.zeros_like(ink_net)
    ilots = []
    for i in range(1, n):
        x, y, w, h, a = st[i]
        if max(w, h) > 3.2 * S or a > 1500:
            reseau[lab == i] = 1
        elif a >= 6:
            ilots.append(i)

    # emprise du navire : tout ce qui n'est pas relié au bord de l'image, sans les excroissances fines
    # le trait de coque est parfois imprimé plus clair que les cloisons : masque tolérant, épaissi, pour fermer l'emprise
    hsv0 = cv2.cvtColor(c, cv2.COLOR_BGR2HSV)
    lum0 = cv2.cvtColor(c, cv2.COLOR_BGR2GRAY).astype(int)
    tolerant = (((lum0 < 195) & (hsv0[..., 1] < 70)) | (ink > 0)).astype(np.uint8)
    libre = (1 - cv2.dilate(tolerant, np.ones((7, 7), np.uint8))).astype(np.uint8)
    nb, labb, stb, _ = cv2.connectedComponentsWithStats(libre, 4)
    dehors = np.zeros_like(libre)
    for i in range(1, nb):
        x, y, w, h, a = stb[i]
        if x == 0 or y == 0 or x + w >= Wc or y + h >= Hc:
            dehors[labb == i] = 1
    navire = (1 - dehors).astype(np.uint8)
    navire = cv2.morphologyEx(navire, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (15, 15)))
    nc, labc, stc, _ = cv2.connectedComponentsWithStats(navire, 8)
    if nc > 1:
        navire = (labc == 1 + int(np.argmax(stc[1:, 4]))).astype(np.uint8)
    cnts, _ = cv2.findContours(navire, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    cnt = max(cnts, key=cv2.contourArea)
    contour = [[m_x(x_), m_y(y_)] for x_, y_ in cv2.approxPolyDP(cnt, 1.5, True).reshape(-1, 2)]
    dans = cv2.dilate(navire, np.ones((7, 7), np.uint8))
    reseau = reseau & dans

    # squelette du réseau et polylignes
    sk = skeletonize(reseau > 0)
    polys = [np.array([(c_, r_) for r_, c_ in ch], float) for ch in graphe_squelette(sk)]  # (x, y) pixels
    # élagage des ergots courts qui pendent (texte collé aux cloisons)
    from collections import Counter
    ext = Counter()
    for q in polys:
        ext[tuple(q[0])] += 1; ext[tuple(q[-1])] += 1
    garde = []
    for q in polys:
        L = longueur(q)
        pendant = ext[tuple(q[0])] == 1 or ext[tuple(q[-1])] == 1
        if pendant and L < 0.3 * S:
            continue
        if L < 2:
            continue
        garde.append(q)
    polys = garde

    # portes : arcs de cercle
    polys, candidats, cercles = decouper_arcs(polys)
    portes, arcs_idx = [], set()
    for i in candidats:
        q = polys[i]
        cx, cy, r = cercles[i]
        a0 = math.atan2(q[0][1] - cy, q[0][0] - cx); a1 = math.atan2(q[-1][1] - cy, q[-1][0] - cx)
        balayage = abs((a1 - a0 + math.pi) % (2 * math.pi) - math.pi)
        arcs_idx.add(i)
        # vantail : l'extrémité de l'arc reliée à la charnière par un trait d'encre
        def encre_le_long(p0, p1):
            n_ = max(2, int(math.hypot(p1[0] - p0[0], p1[1] - p0[1])))
            v = 0
            for t in np.linspace(0.15, 0.85, n_):
                xx, yy = int(round(p0[0] + t * (p1[0] - p0[0]))), int(round(p0[1] + t * (p1[1] - p0[1])))
                if 0 <= yy < Hc and 0 <= xx < Wc and cv2.dilate(ink_net[max(0, yy - 1):yy + 2, max(0, xx - 1):xx + 2], None).any():
                    v += 1
            return v / n_
        # une table ronde est un cercle complet : l'encre continue au-delà de l'arc
        # (plus longue suite continue d'encre sur le cercle, en dehors de l'arc et de ses abords)
        mi = a0 + ((a1 - a0 + math.pi) % (2 * math.pi) - math.pi) / 2
        suite, plus_longue, vus = 0, 0, 0
        for t in mi + math.pi + np.linspace(-math.pi + balayage / 2 + 0.5, math.pi - balayage / 2 - 0.5, 60):
            xx, yy = int(round(cx + r * math.cos(t))), int(round(cy + r * math.sin(t)))
            vus += 1
            if 1 <= yy < Hc - 1 and 1 <= xx < Wc - 1 and ink_net[yy - 1:yy + 2, xx - 1:xx + 2].any():
                suite += 1; plus_longue = max(plus_longue, suite)
            else:
                suite = 0
        if vus and plus_longue / vus > 0.4:
            arcs_idx.discard(i)
            continue
        e0, e1 = q[0], q[-1]
        f0, f1 = encre_le_long((cx, cy), e0), encre_le_long((cx, cy), e1)
        vantail, jambage = (e0, e1) if f0 >= f1 else (e1, e0)
        portes.append({"charniere": [m_x(cx), m_y(cy)], "vantail": [m_x(vantail[0]), m_y(vantail[1])],
                       "jambage": [m_x(jambage[0]), m_y(jambage[1])], "largeur": round(r / S, 2),
                       "certitude": round(max(f0, f1), 2), "_px": (cx, cy, vantail, jambage)})
    # vantaux : petites polylignes droites charnière → extrémité de l'arc, à retirer des cloisons
    vantaux_idx = set()
    for d in portes:
        cx, cy, v, _ = d["_px"]
        for i, q in enumerate(polys):
            if i in arcs_idx:
                continue
            L = longueur(q)
            if L > 1.3 * math.hypot(v[0] - cx, v[1] - cy) + 3:
                continue
            ok = all(abs((v[0] - cx) * (py - cy) - (v[1] - cy) * (px - cx)) / max(1e-6, math.hypot(v[0] - cx, v[1] - cy)) < 2.2
                     and -3 <= ((px - cx) * (v[0] - cx) + (py - cy) * (v[1] - cy)) / max(1e-6, math.hypot(v[0] - cx, v[1] - cy)) <= math.hypot(v[0] - cx, v[1] - cy) + 3
                     for px, py in q[:: max(1, len(q) // 8)])
            if ok:
                vantaux_idx.add(i)

    # cloisons : polylignes restantes simplifiées, redressées à l'horizontale / verticale quand elles en sont proches
    murs = []
    dist = cv2.distanceTransform(reseau, cv2.DIST_L2, 3)
    for i, q in enumerate(polys):
        if i in arcs_idx or i in vantaux_idx:
            continue
        ap = cv2.approxPolyDP(q.astype(np.float32).reshape(-1, 1, 2), 1.4, False).reshape(-1, 2)
        pts = []
        for x_, y_ in ap:
            pts.append([m_x(x_), m_y(y_)])
        # redressement des segments presque axiaux
        for k in range(len(pts) - 1):
            (xa, ya), (xb, yb) = pts[k], pts[k + 1]
            ang = math.degrees(math.atan2(yb - ya, xb - xa)) % 180
            if min(ang, 180 - ang) < 3:
                ym = round((ya + yb) / 2, 3); pts[k][1] = ym; pts[k + 1][1] = ym
            elif abs(ang - 90) < 3:
                xm = round((xa + xb) / 2, 3); pts[k][0] = xm; pts[k + 1][0] = xm
        Lm = sum(math.hypot(pts[k + 1][0] - pts[k][0], pts[k + 1][1] - pts[k][1]) for k in range(len(pts) - 1))
        if Lm < 0.12:
            continue
        # épaisseur du trait (indique cloison simple ou paroi de structure)
        ech = [dist[int(y_), int(x_)] for x_, y_ in q[:: max(1, len(q) // 12)] if 0 <= int(y_) < Hc and 0 <= int(x_) < Wc]
        murs.append({"pts": pts, "trait_m": round(2 * float(np.median(ech)) / S, 3) if ech else 0.1})

    # îlots (mobilier, textes, symboles)
    sortie_ilots = []
    for i in ilots:
        x, y, w, h, a = st[i]
        if not dans[int(cen[i][1]), int(cen[i][0])]:
            continue
        sub = (lab[y:y + h, x:x + w] == i).astype(np.uint8)
        cnts, hier = cv2.findContours(sub, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE)
        plein = np.zeros_like(sub)
        cv2.drawContours(plein, cnts, -1, 1, -1)
        trous = sum(1 for k in range(len(cnts)) if hier[0][k][3] >= 0 and cv2.contourArea(cnts[k]) > 6)
        pts = np.argwhere(plein > 0)[:, ::-1].astype(np.float32)
        (rcx, rcy), (rw, rh), ang = cv2.minAreaRect(pts)
        sortie_ilots.append({"id": len(sortie_ilots), "cx": m_x(x + rcx), "cy": m_y(y + rcy), "l": round(float(rw) / S, 2), "p": round(float(rh) / S, 2),
                             "angle": round(-float(ang), 1), "encre": int(a), "plein_m2": round(float(plein.sum()) / S ** 2, 3), "trous": trous,
                             "bx": [m_x(x), m_y(y + h), m_x(x + w), m_y(y)]})

    # salles : zones blanches fermées une fois les baies refermées
    ferme = reseau.copy()
    for i in arcs_idx | vantaux_idx:
        for x_, y_ in polys[i].astype(int):
            cv2.circle(ferme, (int(x_), int(y_)), 2, 0, -1)
    ferme = np.maximum(ferme, (reseau & cv2.dilate(sk.astype(np.uint8), np.ones((3, 3), np.uint8))))
    for d in portes:
        cx, cy, _, j = d["_px"]
        cv2.line(ferme, (int(round(cx)), int(round(cy))), (int(round(j[0])), int(round(j[1]))), 1, 3)
    ferme = cv2.morphologyEx(ferme, cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8))
    # tout ce qui est hors du contour du pont est plein, et le contour lui-même fait paroi (trait de coque clair)
    coque = np.zeros_like(ferme)
    cv2.drawContours(coque, [cnt], -1, 1, -1)
    ferme[coque == 0] = 1
    cv2.drawContours(ferme, [cnt], -1, 1, 3)
    vide = (1 - ferme).astype(np.uint8)
    n2, lab2, st2, _ = cv2.connectedComponentsWithStats(vide, 4)      # pour les petites cellules (assises, tables…)
    # pour les salles, on referme aussi les baies de moins de 0,9 m le long des murs droits : à cette échelle
    # beaucoup d'arcs de porte de cabine ne sont pas détectables, et la cabine fuirait dans la coursive
    kh = cv2.getStructuringElement(cv2.MORPH_RECT, (17, 1)); kv = cv2.getStructuringElement(cv2.MORPH_RECT, (1, 17))
    ferme_s = np.maximum(cv2.morphologyEx(ferme, cv2.MORPH_CLOSE, kh), cv2.morphologyEx(ferme, cv2.MORPH_CLOSE, kv))
    vide_s = (1 - ferme_s).astype(np.uint8)
    n2s, lab2s, st2s, _ = cv2.connectedComponentsWithStats(vide_s, 4)
    if travail:
        cv2.imwrite(str(Path(travail) / f"vide-{p}.png"), vide_s * 255)
    hsv = cv2.cvtColor(c, cv2.COLOR_BGR2HSV)
    regions = []
    lab_regions = np.zeros(lab2.shape, np.int32)
    for i in range(1, n2s):
        x, y, w, h, a = st2s[i]
        if a < 1.0 * S * S or x == 0 or y == 0 or x + w >= Wc or y + h >= Hc:
            continue
        sub = (lab2s[y:y + h, x:x + w] == i).astype(np.uint8)
        cnts, _ = cv2.findContours(sub, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        cnt = max(cnts, key=cv2.contourArea)
        ap = cv2.approxPolyDP(cnt, 1.2, True).reshape(-1, 2)
        dt = cv2.distanceTransform(sub, cv2.DIST_L2, 5)
        ry, rx = np.unravel_index(np.argmax(dt), dt.shape)
        pix = c[y:y + h, x:x + w][sub > 0]
        hs = hsv[y:y + h, x:x + w][sub > 0]
        b, g, r = np.median(pix, 0)
        sat = np.median(hs[:, 1])
        if sat < 25:
            teinte = "blanc"
        elif g > r + 10 and g > b + 10:
            teinte = "vert"
        elif r > 200 and 150 < g < 215 and b < 175:
            teinte = "orange"
        elif r > 200 and g > 200 and b < 140:
            teinte = "jaune"
        elif b > g + 15 and r > g + 10:
            teinte = "violet"
        elif r > g + 30 and b > g:
            teinte = "rose"
        else:
            teinte = "autre"
        rid = len(regions) + 1
        lab_regions[lab2s == i] = rid
        regions.append({"id": rid, "aire_m2": round(a / S ** 2, 2), "teinte": teinte,
                        "repere": [m_x(x + rx), m_y(y + ry)],
                        "poly": [[m_x(x + px), m_y(y + py)] for px, py in ap]})
    # enclaves : une « salle » sans porte entourée à plus de 85 % par une seule autre salle est un meuble ou un îlot
    # dessiné (comptoir, table, canapé, jardinière…), pas une pièce : ses traits ne font pas cloison
    noyau = np.ones((3, 3), np.uint8)
    pts_portes = [(d["_px"][0], d["_px"][1]) for d in portes] + [tuple(d["_px"][3]) for d in portes]
    for rg in regions:
        if rg["aire_m2"] > 40:
            continue
        m_ = (lab_regions == rg["id"]).astype(np.uint8)
        ys, xs = np.nonzero(m_)
        y0_, y1_, x0_, x1_ = max(0, ys.min() - 12), ys.max() + 13, max(0, xs.min() - 12), xs.max() + 13
        sub = m_[y0_:y1_, x0_:x1_]
        anneau = cv2.dilate(sub, noyau, iterations=9) - cv2.dilate(sub, noyau, iterations=4)
        vals = lab_regions[y0_:y1_, x0_:x1_][anneau > 0]
        vals = np.where(coque[y0_:y1_, x0_:x1_][anneau > 0] == 0, -1, vals)
        vals = vals[vals != 0]
        if len(vals) < 10:
            continue
        ids, nb_ = np.unique(vals, return_counts=True)
        k = int(np.argmax(nb_))
        if ids[k] <= 0 or nb_[k] / len(vals) < 0.85:
            continue
        proche = cv2.dilate(sub, noyau, iterations=8)
        porte = any(0 <= int(py) - y0_ < proche.shape[0] and 0 <= int(px) - x0_ < proche.shape[1] and proche[int(py) - y0_, int(px) - x0_]
                    for px, py in pts_portes)
        if porte:
            continue
        rg["enclave_dans"] = int(ids[k])
    parent_de = {rg["id"]: rg["enclave_dans"] for rg in regions if "enclave_dans" in rg}

    # classement des traits : une cloison sépare deux salles (ou une salle et l'extérieur) ;
    # un trait bordé des deux côtés par la même salle ou par de petites cellules est du mobilier, un escalier, un texte
    reg = lab_regions.copy()
    for rid, par in parent_de.items():
        while par in parent_de:
            par = parent_de[par]
        reg[lab_regions == rid] = par
    # petites cellules (assises, tables…) : étiquette -2 ; un trait qui borde une cellule est du mobilier
    tailles = st2[:, 4]
    est_cellule = (tailles >= 0.05 * S * S) & (tailles < 1.0 * S * S)
    est_cellule[0] = False
    reg[(reg == 0) & est_cellule[lab2]] = -2
    reg[coque == 0] = -1
    # zones colorées du plan (salons, halls) : pleines de mobilier, on y applique la règle stricte salle / salle
    colore = cv2.dilate((cv2.medianBlur(hsv[..., 1], 5) > 35).astype(np.uint8), np.ones((5, 5), np.uint8))
    def etiquette(x_, y_):
        xi, yi = int(round(x_)), int(round(y_))
        if 0 <= yi < Hc and 0 <= xi < Wc:
            return int(reg[yi, xi])
        return -1
    for mur in murs:
        P = [((x_ - X_MIN) * S, (Y_MAX - y_) * S) for x_, y_ in mur["pts"]]
        separe = masse = 0
        total = 0
        L_droit = 0.0
        cotes_g, cotes_d = Counter(), Counter()
        for (xa, ya), (xb, yb) in zip(P, P[1:]):
            L = math.hypot(xb - xa, yb - ya)
            if L < 1:
                continue
            ang = math.degrees(math.atan2(yb - ya, xb - xa)) % 90
            if min(ang, 90 - ang) < 4:
                L_droit += L
            nx_, ny_ = -(yb - ya) / L, (xb - xa) / L
            for t in np.linspace(0.2, 0.8, max(1, int(L / 6))):
                mx, my = xa + t * (xb - xa), ya + t * (yb - ya)
                total += 1
                vu_masse = False
                strict = bool(colore[min(Hc - 1, max(0, int(my))), min(Wc - 1, max(0, int(mx)))])
                cotes_g[etiquette(mx + nx_ * 7, my + ny_ * 7)] += 1
                cotes_d[etiquette(mx - nx_ * 7, my - ny_ * 7)] += 1
                for dd in (4, 7):
                    g, d_ = etiquette(mx + nx_ * dd, my + ny_ * dd), etiquette(mx - nx_ * dd, my - ny_ * dd)
                    if -2 in (g, d_):
                        continue
                    if g == 0 and d_ == 0:
                        vu_masse = not strict
                        continue
                    if strict and 0 in (g, d_):
                        continue
                    if g != d_:
                        separe += 1
                        break
                else:
                    masse += vu_masse
        # une cloison sépare deux salles (ou une salle et une masse refermée, ou l'extérieur) ; un long trait droit
        # pris dans une masse refermée (entrée de cabine, bloc sanitaire) est aussi une cloison
        # salles de part et d'autre (identifiants de région ; -1 extérieur, 0 masse, -2 mobilier)
        mur["cotes"] = [cotes_g.most_common(1)[0][0] if cotes_g else 0, cotes_d.most_common(1)[0][0] if cotes_d else 0]
        mur["type"] = "cloison" if total and (separe / total >= 0.34 or (masse / total >= 0.6 and L_droit >= 1.0 * S)) else "interieur"
    # petites cellules fermées (assises, plateaux de table, lits, transats…) avec la salle qui les contient
    cellules = []
    for i in range(1, n2):
        x, y, w, h, a = st2[i]
        if not (0.05 * S * S <= a < 1.0 * S * S) or x == 0 or y == 0 or x + w >= Wc or y + h >= Hc:
            continue
        sub = (lab2[y:y + h, x:x + w] == i).astype(np.uint8)
        pts = np.argwhere(sub > 0)[:, ::-1].astype(np.float32)
        (rcx, rcy), (rw, rh), ang = cv2.minAreaRect(pts)
        y0_, x0_ = max(0, y - 6), max(0, x - 6)
        anneau = lab_regions[y0_:y + h + 6, x0_:x + w + 6]
        vals = anneau[anneau > 0]
        parent = int(np.bincount(vals).argmax()) if len(vals) else 0
        circ = float(a) / max(1.0, math.pi * (max(rw, rh) / 2) ** 2)
        cellules.append({"cx": m_x(x + rcx), "cy": m_y(y + rcy), "l": round(float(rw) / S, 2), "p": round(float(rh) / S, 2),
                         "angle": round(-float(ang), 1), "aire_m2": round(float(a) / S ** 2, 3), "rondeur": round(circ, 2), "salle": parent})
    segs = []
    for mur in murs:
        if mur["type"] == "cloison":
            segs += list(zip(mur["pts"], mur["pts"][1:]))
    # (le contour de coque n'est pas un appui : les arcs qui s'y accrochent sont des symboles de fenêtre)
    def dist_seg(pt, a_, b_):
        ax, ay = a_; bx, by = b_; px, py = pt
        dx, dy = bx - ax, by - ay
        L2 = dx * dx + dy * dy
        t = 0 if L2 == 0 else max(0, min(1, ((px - ax) * dx + (py - ay) * dy) / L2))
        return math.hypot(px - ax - t * dx, py - ay - t * dy)
    def dist_min(pt, paires):
        if not paires:
            return 9.0
        A = np.array([q[0] for q in paires], float); B = np.array([q[1] for q in paires], float)
        D = B - A
        L2 = np.maximum((D ** 2).sum(1), 1e-12)
        t = np.clip(((np.array(pt) - A) * D).sum(1) / L2, 0, 1)
        P = A + D * t[:, None]
        return float(np.sqrt(((P - np.array(pt)) ** 2).sum(1)).min())
    aretes_c = list(zip(contour, contour[1:] + contour[:1]))
    gardees = []
    for d in portes:
        dh = dist_min(d["charniere"], segs)
        dc = dist_min(d["charniere"], aretes_c)
        if dh <= 0.35 and dc > 0.6:
            d.pop("_px")
            gardees.append(d)
    portes = gardees
    res = {"pont": p, "echelle_px_m": S, "cadre_m": [X_MIN, X_MAX, Y_MIN, Y_MAX], "contour": contour,
           "murs": murs, "portes": portes, "ilots": sortie_ilots, "cellules": cellules, "regions": regions}
    (ICI.parent / "donnees" / f"plan-pont-{p}.json").write_text(json.dumps(res, ensure_ascii=False, separators=(",", ":")))

    # images de contrôle
    if travail:
        vis = (c * 0.45 + 255 * 0.55).astype(np.uint8)
        for m in murs:
            P = np.array([[(x_ - X_MIN) * S, (Y_MAX - y_) * S] for x_, y_ in m["pts"]], np.int32)
            cv2.polylines(vis, [P], False, (40, 40, 220) if m["type"] == "cloison" else (150, 150, 150), 2 if m["type"] == "cloison" else 1)
        for ce in cellules:
            cv2.circle(vis, (int((ce["cx"] - X_MIN) * S), int((Y_MAX - ce["cy"]) * S)), 2, (0, 140, 255), -1)
        for d in portes:
            h_ = ((d["charniere"][0] - X_MIN) * S, (Y_MAX - d["charniere"][1]) * S)
            v_ = ((d["vantail"][0] - X_MIN) * S, (Y_MAX - d["vantail"][1]) * S)
            j_ = ((d["jambage"][0] - X_MIN) * S, (Y_MAX - d["jambage"][1]) * S)
            cv2.line(vis, tuple(map(int, h_)), tuple(map(int, v_)), (0, 160, 0), 2)
            cv2.line(vis, tuple(map(int, h_)), tuple(map(int, j_)), (220, 120, 0), 2)
        for il in sortie_ilots:
            x0_, y1_, x1_, y0_ = il["bx"]
            cv2.rectangle(vis, (int((x0_ - X_MIN) * S), int((Y_MAX - y0_) * S)), (int((x1_ - X_MIN) * S), int((Y_MAX - y1_) * S)), (200, 0, 200), 1)
        P = np.array([[(x_ - X_MIN) * S, (Y_MAX - y_) * S] for x_, y_ in contour], np.int32)
        cv2.polylines(vis, [P], True, (200, 120, 0), 1)
        cv2.imwrite(str(Path(travail) / f"vect-{p}.png"), vis)
        # carte des salles numérotées, couleurs aléatoires
        rng = np.random.default_rng(1)
        col = rng.integers(60, 230, (len(regions) + 1, 3)); col[0] = 255
        carte = col[lab_regions].astype(np.uint8)
        carte[reseau > 0] = 0
        for rg in regions:
            x_, y_ = int((rg["repere"][0] - X_MIN) * S), int((Y_MAX - rg["repere"][1]) * S)
            cv2.putText(carte, str(rg["id"]), (x_ - 8, y_ + 4), cv2.FONT_HERSHEY_SIMPLEX, 0.38, (0, 0, 0), 1, cv2.LINE_AA)
        cv2.imwrite(str(Path(travail) / f"salles-{p}.png"), carte)
    print(f"pont {p} : {sum(1 for m in murs if m['type'] == 'cloison')} cloisons / {len(murs)} traits, {len(cellules)} cellules, ({sum(len(m['pts']) - 1 for m in murs)} segments), {len(portes)} portes, "
          f"{len(sortie_ilots)} îlots, {len(regions)} salles, contour {len(contour)} sommets")


if __name__ == "__main__":
    GA = Path(sys.argv[1])
    ponts = [int(a) for a in sys.argv[2:] if a.isdigit()]
    travail = next((a for a in sys.argv[2:] if not a.isdigit()), None)
    for p in ponts:
        traiter(p, GA, travail)
