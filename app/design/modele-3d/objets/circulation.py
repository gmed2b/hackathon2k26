"""Circulations du Mega Serena : escaliers, ascenseur, portes, rambardes et mains courantes.

Objets :
- escalier_droit : volée droite de hall (limons caissons, marches revêtues à nez alu antidérapant,
  garde-corps verre ou barreaux, mains courantes inox des deux côtés) ; le nombre de marches est calculé
  pour franchir « hauteur » dans la profondeur donnée (loi de Blondel 2h + g ≈ 0,63) ;
- escalier_deux_volees : escalier à demi-tour avec palier intermédiaire (halls d'escalier du navire) ;
- escalier_exterieur : escalier de pont en acier galvanisé, marches caillebotis, raide, rampes tubulaires ;
- ascenseur : gaine fermée (habillage stratifié) ou vitrée (montants inox), cabine, portes palières inox
  à ouverture centrale, boîte à boutons d'appel, afficheur d'étage ;
- porte_simple, porte_double : bloc-porte (huisserie, chambranles, battant, paumelles, béquilles) ;
- porte_vitree_auto : porte coulissante automatique 4 vantaux (2 mobiles, 2 fixes) sous caisson moteur ;
- porte_coupe_feu : porte acier peinte à hublot, ferme-porte, barre anti-panique, 1 ou 2 vantaux ;
- porte_etanche : porte étanche de cloison (cadre à hiloire, seuil haut, vantail à volant et tringles) ;
- rambarde : garde-corps intérieur (verre sur poteaux inox ou barreaux), main courante en teck ;
- garde_corps_exterieur : garde-corps de pont (chandeliers tubulaires, filières tubes ou câbles) ;
- main_courante_murale : main courante tubulaire sur consoles murales, retours au mur.

Conventions : origine au centre de l'empreinte au sol, Z = 0 au sol, face avant vers -Y, mètres.
Tout tient dans [-largeur/2, largeur/2] x [-profondeur/2, profondeur/2] (portes fermées). Les escaliers
montent vers +Y : on se présente au pied (côté -Y), l'étage supérieur commence en y = +profondeur/2
(pour l'escalier à deux volées, l'arrivée revient côté -Y, sur la moitié gauche).
Les portes s'ouvrent vers +Y (porte étanche : vers -Y) ; ouvertes, leur vantail sort de l'empreinte.
Les objets à longueur variable répètent des travées (≤ 1,2 à 1,5 m) au lieu de s'étirer.

Cotes de référence : hauteur de marche 0,15 à 0,19 m (passagers), giron 0,27 m, nez débordant de 25 mm,
emmarchement ≥ 1,2 m, main courante à 0,90 m au-dessus du nez de marche (Ø 42 mm), garde-corps 1,00 m
(1,10 m en extérieur), vides ≤ 0,11 m entre barreaux, lisses de pont ≤ 0,23 m du sol puis ≤ 0,38 m
d'écart (SOLAS / ILLC), portes de passage 0,80 x 2,04 m, cabine d'ascenseur 1,10 x 1,40 m (EN 81-70),
passage de porte palière 0,90 x 2,10 m, boutons à 0,90-1,10 m.
"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import math
from mathutils import Vector
from construction import Piece, rot_z, translation

ANGLE_LISSE = 40.0

# ------------------------------------------------------------------ cotes communes des escaliers
NEZ = 0.025      # débord du nez de marche sur la contremarche
EP_REV = 0.012   # épaisseur du revêtement de marche
EP_CM = 0.006    # épaisseur du revêtement de contremarche
LIMON = 0.06     # épaisseur du limon caisson
H_MC = 0.90      # axe de main courante au-dessus de la ligne de foulée (nez de marche)
R_MC = 0.021     # rayon de main courante (Ø 42 mm)


# ------------------------------------------------------------------ outils géométriques
def _coudes(points, rayon=0.06, seg=4):
    """Polyligne 3D dont chaque angle est remplacé par un coude (courbe de Bézier tangente aux deux segments)."""
    P = [Vector(q) for q in points]
    res = [P[0]]
    for i in range(1, len(P) - 1):
        A, B, C = P[i - 1], P[i], P[i + 1]
        d1, d2 = A - B, C - B
        l1, l2 = d1.length, d2.length
        if l1 < 1e-6 or l2 < 1e-6:
            continue
        d1.normalize(); d2.normalize()
        if d1.dot(d2) < -0.9995:  # points alignés
            res.append(B)
            continue
        t = min(rayon, 0.45 * l1, 0.45 * l2)
        T1, T2 = B + d1 * t, B + d2 * t
        for k in range(seg + 1):
            u = k / seg
            res.append((1 - u) ** 2 * T1 + 2 * (1 - u) * u * B + u * u * T2)
    res.append(P[-1])
    return res


def _rect_arrondi(cx, cy, l, h, r, seg=4):
    """Rectangle (l x h) à coins arrondis de rayon r, sens trigonométrique, 4 x (seg + 1) points,
    en commençant par le coin bas-droit : deux contours de mêmes paramètres se correspondent point à point."""
    r = min(r, 0.499 * l, 0.499 * h)
    pts = []
    for k, (sx, sy) in enumerate(((1, -1), (1, 1), (-1, 1), (-1, -1))):
        ccx, ccy = cx + sx * (l / 2 - r), cy + sy * (h / 2 - r)
        a0 = -math.pi / 2 + k * math.pi / 2
        for j in range(seg + 1):
            a = a0 + (math.pi / 2) * j / seg
            pts.append((ccx + r * math.cos(a), ccy + r * math.sin(a)))
    return pts


def _cadre_plan(p, ext, inte, y0, y1, mat, lisse=True):
    """Plaque d'épaisseur y0..y1 dans le plan XZ, contour extérieur ext et trou inte [(x, z), ...]
    (mêmes nombres de points, en correspondance) : cadres de porte, hublots, hiloires."""
    def sec(c, y):
        return [(x, y, z) for x, z in c]
    p.loft([sec(inte, y0), sec(ext, y0), sec(ext, y1), sec(inte, y1), sec(inte, y0)], mat,
           ferme=True, capuchons=False, lisse=lisse)


def _plaque_xz(p, contour, y0, y1, mat, lisse=True):
    """Plaque pleine de contour [(x, z), ...] entre y0 et y1 (vantaux arrondis, vitrages de hublot)."""
    p.loft([[(x, y0, z) for x, z in contour], [(x, y1, z) for x, z in contour]], mat,
           ferme=True, capuchons=True, lisse=lisse)


def _decoupage(H, giron, g_max, h_min=0.15, h_max=0.20, blondel=0.63, h_conf=0.19):
    """Nombre de contremarches n, hauteur h et giron g pour franchir H.
    g_max(n) = giron maximal que permet la place disponible pour n contremarches."""
    meilleur = None
    for n in range(max(2, math.ceil(H / h_max)), max(3, math.floor(H / h_min)) + 1):
        h = H / n
        g = min(giron, g_max(n))
        if g < 0.08:
            continue
        cout = abs(2 * h + g - blondel) + 2.0 * max(0.0, 0.24 - g) + 5.0 * max(0.0, h - h_conf) + 0.5 * abs(g - giron)
        if meilleur is None or cout < meilleur[0]:
            meilleur = (cout, n, h, g)
    if meilleur is None:  # place très insuffisante : on garde la pente la plus raide admise
        n = max(2, math.ceil(H / h_max))
        return n, H / n, max(0.08, g_max(n))
    return meilleur[1:]


# ------------------------------------------------------------------ volée droite (repère local)
def _volee(n, h, g, Lx, arr, revetement, structure, nosing="aluminium", garde_corps="verre",
           cotes=(-1, 1)):
    """Volée droite en repère local : x dans [-Lx/2, Lx/2] (limons compris), première contremarche en y = 0,
    montée vers +Y, n contremarches de hauteur h, n - 1 marches de giron g, puis une bande d'arrivée de
    longueur arr au niveau n·h (nez de palier compris). Garde-corps sur les côtés listés dans cotes (-1 = gauche).
    Renvoie (piece, mains_courantes) : axe de chaque main courante {côté: [(x, y, z), ...]}."""
    p = Piece("volée")
    s = h / g
    xe = Lx / 2 - LIMON                       # face intérieure des limons
    y_fin = (n - 1) * g + arr
    y_k = (n - 1) * g - NEZ                   # nez d'arrivée (cassure de la ligne de foulée)
    t_v = 0.13 / math.cos(math.atan(s))       # épaisseur de paillasse ramenée à la verticale

    def z_nez(y):                              # ligne de foulée : passe par tous les nez de marche
        return h + (min(y, y_k) + NEZ) * s

    # --- noyau porteur en dents de scie (vu en sous-face), revêtements posés dessus
    prof = [(EP_CM, 0.0)]
    for i in range(1, n):
        prof += [((i - 1) * g + EP_CM, i * h - EP_REV), (i * g + EP_CM, i * h - EP_REV)]
    prof += [((n - 1) * g + EP_CM, n * h - EP_REV), (y_fin, n * h - EP_REV)]
    zb = min((y_fin - EP_CM) * s - t_v, n * h - EP_REV - 0.14)
    prof += [(y_fin, zb), (EP_CM + t_v / s, 0.0)]
    p.extrusion_profil(prof, -xe, xe, structure)

    # --- contremarches, marches, nez antidérapants
    for i in range(1, n + 1):
        yr = (i - 1) * g
        z_haut = i * h - EP_REV
        p.boite(-xe, yr, (i - 1) * h, xe, yr + EP_CM, z_haut, revetement)
        yn = yr - NEZ                           # avant du nez de la marche i (ou du palier d'arrivée)
        y_bout = i * g + EP_CM if i < n else y_fin
        if y_bout > yn + 0.056:
            p.boite(-xe, yn + 0.055, i * h - EP_REV, xe, y_bout, i * h, revetement)
        z = i * h
        p.extrusion_profil([(yn, z - 0.035), (yn + 0.013, z - 0.035), (yn + 0.013, z - EP_REV),
                            (yn + 0.055, z - EP_REV), (yn + 0.055, z), (yn, z)],
                           -xe, xe, nosing, biseau=0.003, segments=1)
        p.boite(-xe + 0.03, yn + 0.017, z - 0.002, xe - 0.03, yn + 0.041, z + 0.0012, "caoutchouc_noir")

    # --- limons caissons (de part et d'autre), garde-corps et mains courantes
    ya = -NEZ - 0.03

    def z_lim_haut(y):
        return z_nez(y) + 0.05

    def z_lim_bas(y):
        return min((y - EP_CM) * s - t_v - 0.04, n * h - 0.32)

    y0b = EP_CM + (t_v + 0.04) / s
    limon = [(ya, 0.0), (y0b, 0.0), (y_fin, z_lim_bas(y_fin)), (y_fin, z_lim_haut(y_fin)),
             (y_k, z_lim_haut(y_k)), (ya, z_lim_haut(ya))]
    mains = {}
    yg0, yg1 = -NEZ, y_fin - 0.03
    for c in (-1, 1):
        x0, x1 = sorted((c * xe, c * Lx / 2))
        p.extrusion_profil(limon, x0, x1, structure, biseau=0.006, segments=1)
        if c not in cotes:
            continue
        xc = c * (Lx / 2 - LIMON / 2)
        if garde_corps == "verre":
            # panneaux de verre feuilleté ≤ 1,25 m encastrés dans le limon, joints de 12 mm
            k = max(1, math.ceil((yg1 - yg0) / 1.25))
            pas = (yg1 - yg0) / k
            for j in range(k):
                a, b = yg0 + j * pas + (0.006 if j else 0), yg0 + (j + 1) * pas - (0.006 if j < k - 1 else 0)
                ys = [a] + ([y_k] if a < y_k < b else []) + [b]
                poly = [(y, z_lim_haut(y) - 0.04) for y in ys] + [(y, z_nez(y) + H_MC - R_MC - 0.004) for y in reversed(ys)]
                p.extrusion_profil(poly, xc - 0.008, xc + 0.008, "verre")
        else:
            # barreaux inox Ø 18, vide ≤ 0,11 m
            k = max(2, math.ceil((yg1 - yg0 - 0.06) / 0.105))
            for j in range(k + 1):
                y = yg0 + 0.03 + (yg1 - yg0 - 0.06) * j / k
                p.cylindre(xc, y, z_lim_haut(y) - 0.005, z_nez(y) + H_MC - 0.01, 0.009, "inox_brosse", n=8, capuchons=False)
        # sur verre, la main courante s'arrête au nu des panneaux ; sur barreaux, elle finit en crosse
        yh0, yh1 = (yg0, yg1) if garde_corps == "verre" else (yg0, yg1 - 0.09)
        mains[c] = [(xc, yh0, z_nez(yh0) + H_MC), (xc, y_k, z_nez(y_k) + H_MC), (xc, yh1, z_nez(yh1) + H_MC)]
    return p, mains


def _main_courante(p, pts, mat, crosse_debut=True, crosse_fin=True, rayon=0.08, transfo=None):
    """Tube Ø 42 le long de pts, terminé par des crosses tournées vers le bas (pas d'extrémité accrochante)."""
    P = [Vector(q) for q in pts]
    if transfo is not None:
        P = [transfo @ q for q in P]
    if crosse_debut:
        d = (P[0] - P[1]); d.z = 0
        d = d.normalized() * 0.06 if d.length > 1e-6 else Vector((0, 0, 0))
        P = [P[0] + d + Vector((0, 0, -0.13)), P[0] + d + Vector((0, 0, -0.02))] + P
    if crosse_fin:
        d = (P[-1] - P[-2]); d.z = 0
        d = d.normalized() * 0.06 if d.length > 1e-6 else Vector((0, 0, 0))
        P = P + [P[-1] + d + Vector((0, 0, -0.02)), P[-1] + d + Vector((0, 0, -0.13))]
    p.tube(_coudes(P, rayon, 5), R_MC, mat, n=12)


# ------------------------------------------------------------------ escalier droit
def creer_escalier_droit(largeur=1.40, profondeur=None, hauteur=2.75, giron=0.27, garde_corps="verre",
                         revetement="moquette_bleue", structure="peinture_blanche", main_courante="inox_brosse"):
    """Volée droite montant vers +Y. profondeur=None : calculée (marches + crosse de main courante) ;
    sinon le giron est réduit (puis la hauteur de marche augmentée) pour tenir dans la profondeur."""
    W, H, arr = largeur, hauteur, 0.06
    devant = 0.10  # place au pied pour la crosse de main courante
    if profondeur is None:
        n, h, g = _decoupage(H, giron, lambda n: giron)
        P = (n - 1) * g + arr + NEZ + devant
    else:
        P = profondeur
        n, h, g = _decoupage(H, giron, lambda n: (P - arr - NEZ - devant) / (n - 1))
    p = Piece("Escalier droit", ANGLE_LISSE)
    vol, mains = _volee(n, h, g, W, arr, revetement, structure, garde_corps=garde_corps)
    T = translation(0, P / 2 - arr - (n - 1) * g, 0)
    p.ajouter(vol, T)
    crosse = garde_corps != "verre"
    for c, pts in mains.items():
        _main_courante(p, pts, main_courante, crosse, crosse, transfo=T)
    o = p.objet(nom=f"Escalier_droit_{n}x{h * 100:.1f}")
    o["marches"] = n
    o["hauteur_marche"] = round(h, 4)
    o["giron"] = round(g, 4)
    return o



# ------------------------------------------------------------------ escalier à deux volées (demi-tour)
def creer_escalier_deux_volees(largeur=2.80, profondeur=None, hauteur=2.75, giron=0.27, jour=0.20,
                               garde_corps="verre", revetement="moquette_bleue", structure="peinture_blanche",
                               main_courante="inox_brosse", poteaux=True):
    """Demi-tour : 1re volée à droite (x > 0) montant vers +Y jusqu'au palier du fond, 2e volée à gauche
    redescendant vers -Y ; l'arrivée à l'étage se fait en y = -profondeur/2 sur la moitié gauche."""
    W, H = largeur, hauteur
    Lx = (W - jour) / 2                         # largeur d'une volée, limons compris
    L_pal = max(1.20, Lx)                       # palier au moins aussi profond que l'emmarchement
    arr1, devant = 0.06, 0.10
    if profondeur is None:
        n, h, g = _decoupage(H, giron, lambda n: giron)
        P = L_pal + arr1 + NEZ + devant + (math.ceil(n / 2) - 1) * g
    else:
        P = profondeur
        n, h, g = _decoupage(H, giron, lambda n: (P - L_pal - arr1 - NEZ - devant) / (math.ceil(n / 2) - 1))
    n1 = math.ceil(n / 2); n2 = n - n1
    z_pal = n1 * h
    y_pal = P / 2 - L_pal                        # bord avant du palier
    arr2 = y_pal - (n2 - 1) * g + P / 2          # bande d'arrivée de la 2e volée jusqu'à y = -P/2
    xc = jour / 2 + Lx / 2
    p = Piece("Escalier deux volées", ANGLE_LISSE)

    v1, m1 = _volee(n1, h, g, Lx, arr1, revetement, structure, garde_corps=garde_corps)
    T1 = translation(xc, y_pal - arr1 - (n1 - 1) * g, 0)
    p.ajouter(v1, T1)
    v2, m2 = _volee(n2, h, g, Lx, arr2, revetement, structure, garde_corps=garde_corps)
    T2 = translation(-xc, y_pal, z_pal) @ rot_z(180)
    p.ajouter(v2, T2)

    # --- palier : dalle, revêtement, limons de rive sur trois côtés
    p.boite(-W / 2 + LIMON, y_pal, z_pal - 0.26, W / 2 - LIMON, P / 2 - LIMON, z_pal - EP_REV, structure)
    p.boite(-W / 2 + LIMON, y_pal, z_pal - EP_REV, W / 2 - LIMON, P / 2 - LIMON, z_pal, revetement)
    zr0, zr1 = z_pal - 0.32, z_pal + 0.05
    for c in (-1, 1):
        x0, x1 = sorted((c * (W / 2 - LIMON), c * W / 2))
        p.boite(x0, y_pal + (0.0 if c > 0 else NEZ + 0.03), zr0, x1, P / 2 - LIMON, zr1, structure, biseau=0.006, segments=1)
    p.boite(-W / 2, P / 2 - LIMON, zr0, W / 2, P / 2, zr1, structure, biseau=0.006, segments=1)
    if poteaux:  # deux poteaux sous les angles du palier
        for c in (-1, 1):
            p.cylindre(c * (W / 2 - 0.12), P / 2 - 0.12, 0.0, zr0 + 0.01, 0.045, structure, n=16, biseau=0.006, segments=1)
            p.cylindre(c * (W / 2 - 0.12), P / 2 - 0.12, 0.0, 0.012, 0.09, structure, n=16)

    # --- garde-corps du palier (côtés extérieurs et fond)
    z_mc = z_pal + H_MC + NEZ * h / g
    xg = W / 2 - LIMON / 2
    yg = P / 2 - LIMON / 2
    segments = [((xg, y_pal - 0.03), (xg, yg)), ((xg, yg), (-xg, yg)), ((-xg, yg), (-xg, y_pal + NEZ + 0.03))]
    for (xa, ya), (xb, yb) in segments:
        L = math.hypot(xb - xa, yb - ya)
        k = max(1, math.ceil((L - 0.06) / 1.25))
        for j in range(k):
            t0 = (0.03 + j * (L - 0.06) / k + (0.006 if j else 0)) / L
            t1 = (0.03 + (j + 1) * (L - 0.06) / k - (0.006 if j < k - 1 else 0)) / L
            a = (xa + (xb - xa) * t0, ya + (yb - ya) * t0)
            b = (xa + (xb - xa) * t1, ya + (yb - ya) * t1)
            if garde_corps == "verre":
                if abs(xb - xa) < 1e-6:
                    p.boite(xa - 0.008, min(a[1], b[1]), zr1 - 0.04, xa + 0.008, max(a[1], b[1]), z_mc - R_MC - 0.004, "verre")
                else:
                    p.boite(min(a[0], b[0]), ya - 0.008, zr1 - 0.04, max(a[0], b[0]), ya + 0.008, z_mc - R_MC - 0.004, "verre")
        if garde_corps != "verre":
            kb = max(2, math.ceil((L - 0.06) / 0.105))
            for j in range(kb + 1):
                t = (0.03 + (L - 0.06) * j / kb) / L
                p.cylindre(xa + (xb - xa) * t, ya + (yb - ya) * t, zr1 - 0.005, z_mc - 0.01, 0.009, "inox_brosse", n=8, capuchons=False)

    # --- mains courantes continues : extérieure (volée 1, palier, volée 2) et intérieure (retour sur le jour)
    def monde(T, pts):
        return [T @ Vector(q) for q in pts]
    ext = monde(T1, m1[1]) + [Vector((xg, yg, z_mc)), Vector((-xg, yg, z_mc))] + monde(T2, m2[1])
    crosse = garde_corps != "verre"
    _main_courante(p, ext, main_courante, crosse, crosse, rayon=0.12)
    a1, a2 = monde(T1, m1[-1]), monde(T2, m2[-1])
    y_ret = y_pal + 0.06
    inte = a1 + [Vector((a1[-1].x, y_ret, a1[-1].z)), Vector((a2[0].x, y_ret, a2[0].z))] + a2
    _main_courante(p, inte, main_courante, crosse, crosse, rayon=0.10)

    o = p.objet(nom=f"Escalier_deux_volees_{n}x{h * 100:.1f}")
    o["marches"] = n
    o["hauteur_marche"] = round(h, 4)
    o["giron"] = round(g, 4)
    o["palier_z"] = round(z_pal, 3)
    return o


# ------------------------------------------------------------------ escalier extérieur (acier galvanisé)
def _caillebotis(p, xt, ya, yb, z, mat="acier_galva", nez="peinture_jaune"):
    """Marche en caillebotis pressé : cornière de nez (bande jaune), flasques, barres porteuses, entretoises."""
    p.boite(-xt, ya, z - 0.032, xt, ya + 0.035, z, mat, biseau=0.002, segments=1)
    p.boite(-xt + 0.01, ya + 0.004, z - 0.0005, xt - 0.01, ya + 0.031, z + 0.0015, nez)
    p.boite(-xt, yb - 0.005, z - 0.03, xt, yb, z, mat)
    for c in (-1, 1):
        x0, x1 = sorted((c * xt, c * (xt - 0.005)))
        p.boite(x0, ya, z - 0.04, x1, yb, z, mat)
    m = max(1, int((yb - ya - 0.045) / 0.031))
    for j in range(1, m + 1):
        y = ya + 0.035 + j * (yb - ya - 0.04) / (m + 1)
        p.boite(-xt + 0.005, y - 0.002, z - 0.03, xt - 0.005, y + 0.002, z, mat)
    k = max(2, int(2 * xt / 0.10))
    for j in range(1, k):
        x = -xt + 2 * xt * j / k
        p.boite(x - 0.003, ya + 0.035, z - 0.006, x + 0.003, yb - 0.005, z, mat)


def creer_escalier_exterieur(largeur=0.90, profondeur=None, hauteur=2.75, giron=0.20, structure="acier_galva"):
    """Escalier de pont raide (≈ 45-50°) : limons en plat, marches caillebotis à contremarches ouvertes,
    rampes tubulaires Ø 42 à lisse intermédiaire des deux côtés. Monte vers +Y, arrivée en y = +profondeur/2."""
    W, H, arr = largeur, hauteur, 0.10
    if profondeur is None:
        n, h, g = _decoupage(H, giron, lambda n: giron, 0.17, 0.25, 0.65, 0.235)
        P = (n - 1) * g + arr + 0.10
    else:
        P = profondeur
        n, h, g = _decoupage(H, giron, lambda n: (P - arr - 0.10) / (n - 1), 0.17, 0.25, 0.65, 0.235)
    s = h / g
    y0 = P / 2 - arr - (n - 1) * g             # première contremarche (vide) en repère global
    p = Piece("Escalier extérieur", ANGLE_LISSE)
    xs = W / 2 - 0.043                           # face extérieure des limons
    xt = xs - 0.012                              # face intérieure des limons = bout des marches

    def L(y):                                    # ligne des nez de marche
        return h + (y - y0 + 0.025) * s
    for i in range(1, n):
        _caillebotis(p, xt, y0 + (i - 1) * g - 0.025, y0 + i * g, i * h)
    _caillebotis(p, xt, y0 + (n - 1) * g - 0.025, P / 2, n * h)   # marche palière d'arrivée

    # limons en plat de 12 mm, pied coupé au sol, tête arasée au niveau du pont supérieur
    yf = y0 - 0.08
    yb0 = y0 - 0.025 + (0.24 - h) / s
    yc = (n * h - h - 0.06) / s + y0 - 0.025
    limon = [(yf, 0.0), (max(yb0, yf + 0.05), 0.0), (P / 2, L(P / 2) - 0.24), (P / 2, n * h), (yc, n * h), (yf, L(yf) + 0.06)]
    for c in (-1, 1):
        x0, x1 = sorted((c * xt, c * xs))
        p.extrusion_profil(limon, x0, x1, structure, biseau=0.002, segments=1)
        p.boite(x0 - (0.04 if c < 0 else 0), yf, 0.0, x1 + (0.04 if c > 0 else 0), yf + 0.14, 0.01, structure)

    # rampes : poteau de départ, main courante et lisse parallèles à la pente, retour vertical au pont
    xr = W / 2 - 0.0215
    ya, yb = yf + 0.03, P / 2 - 0.03
    for c in (-1, 1):
        x = c * xr
        for hauteur_l, r in ((0.95, 0.0213), (0.50, 0.0169)):
            yk = (n * h + 0.05 - h) / s + y0 - 0.025   # la pente rejoint l'horizontale du pont supérieur
            pts = [(x, ya, 0.0 if r > 0.02 else 0.35), (x, ya, L(ya) + hauteur_l), (x, yk, n * h + hauteur_l + 0.05),
                   (x, yb, n * h + hauteur_l + 0.05), (x, yb, n * h + (0.0 if r > 0.02 else 0.35))]
            if r < 0.02:
                pts = pts[1:-1]
            p.tube(_coudes(pts, 0.09, 4), r, structure, n=10)
        # poteaux intermédiaires boulonnés sur le limon (≤ 1,1 m)
        k = max(1, math.ceil((yb - ya) / 1.1))
        for j in range(1, k):
            y = ya + (yb - ya) * j / k
            zt = min(L(y) + 0.95, n * h + 1.0)
            p.cylindre(x, y, L(y) - 0.20, zt, 0.0169, structure, n=10)
        p.boite(x - 0.04 if c > 0 else -W / 2, ya - 0.04, 0.0, W / 2 if c > 0 else x + 0.04, ya + 0.04, 0.008, structure)
    o = p.objet(nom=f"Escalier_exterieur_{n}x{h * 100:.1f}")
    o["marches"] = n
    o["hauteur_marche"] = round(h, 4)
    o["giron"] = round(g, 4)
    return o


# ------------------------------------------------------------------ ascenseur
def creer_ascenseur(largeur=1.90, profondeur=2.10, hauteur=2.75, gaine="fermee", ouverture=0.0, cabine=True,
                    habillage="stratifie_gris", inox="inox_brosse"):
    """Un niveau de gaine d'ascenseur (de Z = 0 à hauteur, empilable pont par pont), façade palière côté -Y :
    chambranle inox, portes palières à ouverture centrale (ouverture de 0 à 1), boîte à boutons d'appel
    sur le jambage droit, afficheur d'étage dans la traverse. gaine = "fermee" (panneaux stratifiés) ou
    "vitree" (montants et lisses inox, verre feuilleté, cabine panoramique et rails de guidage visibles).
    cabine=True : la cabine (1,10 x 1,40 m utiles pour 8 à 13 personnes) est arrêtée à ce niveau."""
    W, P, H = largeur, profondeur, hauteur
    vit = gaine == "vitree"
    p = Piece("Ascenseur", ANGLE_LISSE)
    wp = min(0.90, W - 0.70)     # passage libre de porte palière
    hp = min(2.10, H - 0.40)     # hauteur de passage
    ef = 0.10                    # épaisseur de façade palière
    yf = -P / 2                  # nu avant (plaques de boutons, afficheur)
    ych = yf + 0.008             # nu avant du chambranle
    ypn = yf + 0.016             # nu avant des panneaux de façade
    cl = 0.10                    # largeur du chambranle
    e = 0.05                     # parois de gaine
    m = 0.08                     # montants de la gaine vitrée
    ouv = max(0.0, min(1.0, ouverture)) * (wp / 2)

    # --- chambranle inox et seuil
    for c in (-1, 1):
        x0, x1 = sorted((c * wp / 2, c * (wp / 2 + cl)))
        p.boite(x0, ych, 0.0, x1, yf + ef, hp, inox, biseau=0.004, segments=2)
    p.boite(-wp / 2 - cl, ych, hp, wp / 2 + cl, yf + ef, hp + cl, inox, biseau=0.004, segments=2)
    p.boite(-wp / 2 - 0.04, ypn, 0.0, wp / 2 + 0.04, yf + ef + 0.075, 0.006, "aluminium")
    p.boite(-wp / 2 - 0.02, yf + ef + 0.012, 0.0, wp / 2 + 0.02, yf + ef + 0.024, 0.0068, "plastique_noir")

    # --- façade palière et parois
    if not vit:
        for c in (-1, 1):
            x0, x1 = sorted((c * (wp / 2 + cl), c * W / 2))
            p.boite(x0, ypn, 0.0, x1, yf + ef, H, habillage)
            x0, x1 = sorted((c * (W / 2 - e), c * W / 2))
            p.boite(x0, yf + ef, 0.0, x1, P / 2 - e, H, habillage)
        p.boite(-wp / 2 - cl, ypn, hp + cl, wp / 2 + cl, yf + ef, H, habillage)
        p.boite(-W / 2, P / 2 - e, 0.0, W / 2, P / 2, H, habillage)
        for c in (-1, 1):  # plinthes inox de façade
            x0, x1 = sorted((c * (wp / 2 + cl), c * W / 2))
            p.boite(x0, yf + 0.010, 0.0, x1, ypn, 0.10, inox)
    else:
        # montants d'angle, montants intermédiaires, lisses basses et hautes, verre feuilleté
        coins = [(-W / 2, yf), (W / 2 - m, yf), (-W / 2, P / 2 - m), (W / 2 - m, P / 2 - m)]
        for x0, y0 in coins:
            p.boite(x0, max(y0, ych), 0.0, x0 + m, y0 + m, H, inox, biseau=0.004, segments=1)
        if P > 1.6:
            for c in (-1, 1):
                x0 = c * W / 2 - (m if c > 0 else 0)
                p.boite(x0, -0.03, 0.0, x0 + m, 0.03, H, inox, biseau=0.004, segments=1)
        if W > 1.6:
            p.boite(-0.03, P / 2 - m, 0.0, 0.03, P / 2, H, inox, biseau=0.004, segments=1)
        for z0, z1 in ((0.0, 0.10), (H - 0.10, H)):
            for c in (-1, 1):
                x0 = c * W / 2 - (m if c > 0 else 0)
                p.boite(x0, yf + m, z0, x0 + m, P / 2 - m, z1, inox, biseau=0.004, segments=1)
                xa, xb = sorted((c * (wp / 2 + cl), c * (W / 2 - m)))
                p.boite(xa, ych, z0, xb, ych + m - 0.008, z1, inox, biseau=0.004, segments=1)
            p.boite(-W / 2 + m, P / 2 - m, z0, W / 2 - m, P / 2, z1, inox, biseau=0.004, segments=1)
        p.boite(-wp / 2 - cl, ych, H - 0.10, wp / 2 + cl, ych + m - 0.008, H, inox, biseau=0.004, segments=1)
        for c in (-1, 1):
            x = c * (W / 2 - m / 2)
            p.boite(x - 0.006, yf + m, 0.10, x + 0.006, P / 2 - m, H - 0.10, "verre")
            xa, xb = sorted((c * (wp / 2 + cl), c * (W / 2 - m)))
            p.boite(xa, yf + 0.034, 0.10, xb, yf + 0.046, H - 0.10, "verre")
        p.boite(-W / 2 + m, P / 2 - m / 2 - 0.006, 0.10, W / 2 - m, P / 2 - m / 2 + 0.006, H - 0.10, "verre")
        p.boite(-wp / 2 - cl, yf + 0.034, hp + cl, wp / 2 + cl, yf + 0.046, H - 0.10, "verre")

    # --- portes palières (deux vantaux inox à ouverture centrale, en retrait derrière le chambranle)
    yp0, yp1 = yf + ef + 0.004, yf + ef + 0.034
    for c in (-1, 1):
        xa, xb = sorted((c * 0.001, c * (wp / 2 + 0.03)))
        p.boite(xa + c * ouv, yp0, 0.007, xb + c * ouv, yp1, hp + 0.02, inox, biseau=0.003, segments=1)

    # --- boîte à boutons d'appel (montée / descente) sur le jambage droit, afficheur dans la traverse
    xb = wp / 2 + cl / 2
    p.boite(xb - 0.035, yf + 0.002, 0.92, xb + 0.035, ych, 1.18, inox, biseau=0.003, segments=1)
    for z in (1.01, 1.09):
        p.cylindre_axe((xb, yf + 0.003, z), (xb, yf + 0.0005, z), 0.018, inox, n=16)
        p.cylindre_axe((xb, yf + 0.0006, z), (xb, yf, z), 0.011, "emissif_blanc", n=12)
    p.boite(-0.16, yf + 0.003, hp + 0.022, 0.16, ych, hp + 0.078, "metal_noir", biseau=0.002, segments=1)
    p.boite(-0.12, yf + 0.0015, hp + 0.032, 0.12, yf + 0.003, hp + 0.068, "ecran_bleu")

    # --- cabine arrêtée au niveau
    if cabine:
        cw = min(1.25, W - 0.45)
        cy0 = yf + ef + 0.045
        cy1 = min(cy0 + 1.55, P / 2 - (m if vit else e) - 0.04)
        ch = min(2.35, H - 0.25)
        ep = 0.03
        paroi = "verre" if vit else "stratifie_blanc"
        p.boite(-cw / 2, cy0, 0.0, cw / 2, cy1, 0.012, "granit_noir")
        # façade de cabine et portes de cabine (suivent les portes palières)
        for c in (-1, 1):
            xa, xb = sorted((c * wp / 2, c * cw / 2))
            p.boite(xa, cy0 + 0.028, 0.012, xb, cy0 + 0.028 + ep, ch, inox)
            xa, xb = sorted((c * 0.001, c * (wp / 2 + 0.025)))
            p.boite(xa + c * ouv, cy0, 0.014, xb + c * ouv, cy0 + 0.025, hp + 0.01, inox, biseau=0.003, segments=1)
        p.boite(-wp / 2, cy0 + 0.028, hp + 0.01, wp / 2, cy0 + 0.028 + ep, ch, inox)
        # parois latérales et fond
        for c in (-1, 1):
            xa, xb = sorted((c * (cw / 2 - ep), c * cw / 2))
            p.boite(xa, cy0 + 0.028 + ep, 0.012, xb, cy1 - ep, ch, paroi)
        p.boite(-cw / 2, cy1 - ep, 0.012, cw / 2, cy1, ch, paroi)
        if vit:  # montants d'angle, plinthe et bandeau inox de la cabine panoramique
            for x0 in (-cw / 2, cw / 2 - 0.04):
                p.boite(x0, cy1 - 0.04, 0.012, x0 + 0.04, cy1, ch, inox, biseau=0.003, segments=1)
            for c in (-1, 1):
                xa, xb = sorted((c * (cw / 2 - 0.035), c * (cw / 2 + 0.003)))
                p.boite(xa, cy0 + 0.058, 0.012, xb, cy1 + 0.003, 0.16, inox)
                p.boite(xa, cy0 + 0.058, ch - 0.12, xb, cy1 + 0.003, ch, inox)
            p.boite(-cw / 2 - 0.003, cy1 - 0.035, 0.012, cw / 2 + 0.003, cy1 + 0.003, 0.16, inox)
            p.boite(-cw / 2 - 0.003, cy1 - 0.035, ch - 0.12, cw / 2 + 0.003, cy1 + 0.003, ch, inox)
        else:     # miroir du fond
            p.boite(-cw / 2 + 0.12, cy1 - ep - 0.006, 0.95, cw / 2 - 0.12, cy1 - ep, 2.05, "miroir")
        # main courante de fond sur consoles, plafond lumineux, toit de cabine
        ym = cy1 - ep - 0.05
        p.tube(_coudes([(-cw / 2 + 0.15, cy1 - ep, 0.90), (-cw / 2 + 0.15, ym, 0.90), (cw / 2 - 0.15, ym, 0.90),
                        (cw / 2 - 0.15, cy1 - ep, 0.90)], 0.04, 4), 0.016, inox, n=10)
        p.boite(-cw / 2, cy0 + 0.028, ch - 0.03, cw / 2, cy1, ch, "stratifie_blanc")
        p.boite(-cw / 2 + 0.15, cy0 + 0.2, ch - 0.034, cw / 2 - 0.15, cy1 - 0.15, ch - 0.03, "emissif_blanc")
        p.boite(-cw / 2 - 0.01, cy0, ch, cw / 2 + 0.01, cy1 + 0.01, ch + 0.08, "metal_peint_gris", biseau=0.01, segments=1)
        # tableau de commande intérieur (côté droit, près de la porte)
        xt = cw / 2 - ep
        p.boite(xt - 0.008, cy0 + 0.14, 0.85, xt, cy0 + 0.30, 1.35, inox, biseau=0.002, segments=1)
        for k in range(4):
            for j in range(2):
                zb, yb = 0.95 + 0.08 * k, cy0 + 0.185 + 0.07 * j
                p.cylindre_axe((xt - 0.008, yb, zb), (xt - 0.011, yb, zb), 0.011, "emissif_blanc", n=10)
        if vit:  # rails de guidage en T de part et d'autre de la cabine
            yr = (cy0 + cy1) / 2
            for c in (-1, 1):
                x0, x1 = sorted((c * (cw / 2 + 0.05), c * (cw / 2 + 0.065)))
                p.boite(x0, yr - 0.004, 0.0, x1 + c * 0.05 if c > 0 else x1, yr + 0.004, H, "metal_noir")
                p.boite(x0, yr - 0.035, 0.0, x1, yr + 0.035, H, "metal_noir")
    return p.objet(nom="Ascenseur_vitre" if vit else "Ascenseur")


# ------------------------------------------------------------------ portes : outils communs
def _cercle(cx, cz, r, nb):
    """Cercle de nb points dans le plan XZ, réparti comme _rect_arrondi (un quart par coin, sens trigonométrique)."""
    return [(cx + r * math.cos(-math.pi / 2 + (k + 0.5) * 2 * math.pi / nb),
             cz + r * math.sin(-math.pi / 2 + (k + 0.5) * 2 * math.pi / nb)) for k in range(nb)]


def _bequille(b, xr, y_face, sens, zh, sg, mat):
    """Béquille sur rosace : sens = -1 pour la face avant (-Y), +1 pour la face arrière ; sg = côté des paumelles."""
    b.cylindre_axe((xr, y_face, zh), (xr, y_face + sens * 0.009, zh), 0.026, mat, n=16)
    b.cylindre_axe((xr, y_face, zh - 0.16), (xr, y_face + sens * 0.006, zh - 0.16), 0.019, mat, n=12)
    pts = [(xr, y_face + sens * 0.008, zh), (xr, y_face + sens * 0.058, zh), (xr - sg * 0.125, y_face + sens * 0.064, zh)]
    b.tube(_coudes(pts, 0.022, 4), 0.0095, mat, n=10)


def _barre_tirage(b, xr, y_face, sens, mat, z0=0.80, z1=1.40):
    pts = [(xr, y_face, z0), (xr, y_face + sens * 0.065, z0), (xr, y_face + sens * 0.065, z1), (xr, y_face, z1)]
    b.tube(_coudes(pts, 0.035, 4), 0.016, mat, n=12)


def _battant(x_ch, x_lib, z0, z1, y0, y1, mat, poignee="bequille", vitrage=False, hublot=None,
             plaque=False, quincaillerie="inox_brosse"):
    """Vantail fermé entre x_ch (paumelles) et x_lib (serrure), faces y0 (avant, -Y) et y1 (arrière, +Y).
    vitrage : cadre à montants de 0,12 m et verre ; hublot : "rond" ou "rect" (plaque percée, cadre inox).
    Renvoie une Piece à faire pivoter autour de l'axe des paumelles."""
    b = Piece("vantail")
    sg = 1 if x_lib > x_ch else -1
    xa, xb = sorted((x_ch, x_lib))
    w, ym = xb - xa, (y0 + y1) / 2
    if vitrage:
        mo, th, tb = 0.12, 0.12, 0.25
        b.boite(xa, y0, z0, xa + mo, y1, z1, mat, biseau=0.003, segments=2)
        b.boite(xb - mo, y0, z0, xb, y1, z1, mat, biseau=0.003, segments=2)
        b.boite(xa + mo, y0, z0, xb - mo, y1, z0 + tb, mat, biseau=0.003, segments=2)
        b.boite(xa + mo, y0, z1 - th, xb - mo, y1, z1, mat, biseau=0.003, segments=2)
        b.boite(xa + mo, ym - 0.004, z0 + tb, xb - mo, ym + 0.004, z1 - th, "verre")
        for yb0, yb1 in ((y0 + 0.006, y0 + 0.016), (y1 - 0.016, y1 - 0.006)):  # parcloses
            b.boite(xa + mo - 0.012, yb0, z0 + tb - 0.012, xb - mo + 0.012, yb1, z0 + tb, mat)
            b.boite(xa + mo - 0.012, yb0, z1 - th, xb - mo + 0.012, yb1, z1 - th + 0.012, mat)
            b.boite(xa + mo - 0.012, yb0, z0 + tb, xa + mo, yb1, z1 - th, mat)
            b.boite(xb - mo, yb0, z0 + tb, xb - mo + 0.012, yb1, z1 - th, mat)
    elif hublot:
        cx, cz = (xa + xb) / 2, min(1.50, z1 - 0.40)
        ext = _rect_arrondi(cx, (z0 + z1) / 2, w, z1 - z0, 0.004, seg=5)
        if hublot == "rond":
            trou = _cercle(cx, cz, 0.15, len(ext))
            bord = _cercle(cx, cz, 0.19, len(ext))
        else:
            hl, hh = min(0.30, w - 0.30), 0.50
            trou = _rect_arrondi(cx, cz, hl, hh, 0.04, seg=5)
            bord = _rect_arrondi(cx, cz, hl + 0.08, hh + 0.08, 0.08, seg=5)
        _cadre_plan(b, ext, trou, y0, y1, mat, lisse=False)
        _cadre_plan(b, bord, trou, y0 - 0.005, y1 + 0.005, quincaillerie)
        _plaque_xz(b, trou, ym - 0.004, ym + 0.004, "verre")
    else:
        b.boite(xa, y0, z0, xb, y1, z1, mat, biseau=0.003, segments=2)
    if plaque:  # plaques de propreté inox
        b.boite(xa + 0.02, y0 - 0.0015, z0 + 0.02, xb - 0.02, y0, z0 + 0.27, quincaillerie)
        b.boite(xa + 0.02, y1, z0 + 0.02, xb - 0.02, y1 + 0.0015, z0 + 0.27, quincaillerie)
    xr = x_lib - sg * 0.065
    if poignee == "bequille":
        _bequille(b, xr, y0, -1, 1.05, sg, quincaillerie)
        _bequille(b, xr, y1, 1, 1.05, sg, quincaillerie)
    elif poignee == "barre":
        _barre_tirage(b, x_lib - sg * 0.09, y0, -1, quincaillerie)
        _barre_tirage(b, x_lib - sg * 0.09, y1, 1, quincaillerie)
    return b


def _paumelles(p, x, y, hauteurs, mat="inox_brosse"):
    for z in hauteurs:
        p.cylindre(x, y, z - 0.05, z + 0.05, 0.008, mat, n=10, biseau=0.002, segments=1)


def _bati_porte(p, L, P, Hh, mat, a=0.065, t=0.012, fj=0.028):
    """Huisserie (ébrasement) et chambranles sur les deux faces. Renvoie (xi, Hi) : demi-largeur et hauteur du passage."""
    xi, Hi = L / 2 - a, Hh - a
    for y0, y1 in ((-P / 2, -P / 2 + t), (P / 2 - t, P / 2)):
        for c in (-1, 1):
            x0, x1 = sorted((c * xi, c * L / 2))
            p.boite(x0, y0, 0.0, x1, y1, Hi, mat, biseau=0.003, segments=1)
        p.boite(-L / 2, y0, Hi, L / 2, y1, Hh, mat, biseau=0.003, segments=1)
    for c in (-1, 1):
        x0, x1 = sorted((c * xi, c * (xi + fj)))
        p.boite(x0, -P / 2 + t, 0.0, x1, P / 2 - t, Hi + fj, mat)
    p.boite(-xi, -P / 2 + t, Hi, xi, P / 2 - t, Hi + fj, mat)
    return xi, Hi


def _porte_battante(nom, L, P_hors_tout, Hh, ouverture, deux, finition, bati, quincaillerie, poignee, vitrage):
    """P_hors_tout comprend la saillie des poignées : le bâti (cloison + chambranles) fait P_hors_tout - 2 x saillie."""
    p = Piece(nom, ANGLE_LISSE)
    saillie = 0.085 if poignee == "barre" else 0.075
    P = max(0.07, P_hors_tout - 2 * saillie)
    xi, Hi = _bati_porte(p, L, P, Hh, bati)
    t = 0.012
    y1 = P / 2 - t - 0.004                     # face arrière du vantail (côté paumelles)
    y0 = y1 - 0.040
    y_ax = P / 2 - 0.009                       # axe des paumelles : le vantail ouvert dégage le chambranle
    # arrêts de porte (feuillure rapportée) côté avant
    for c in (-1, 1):
        x0, x1 = sorted((c * (xi - 0.012), c * xi))
        p.boite(x0, y0 - 0.014, 0.0, x1, y0, Hi, bati)
    p.boite(-xi, y0 - 0.014, Hi - 0.012, xi, y0, Hi, bati)
    z1 = Hi - 0.003
    if deux:
        vantaux = [(-xi + 0.002, -0.0015), (xi - 0.002, 0.0015)]
    else:
        vantaux = [(-xi + 0.002, xi - 0.003)]
    for x_ch, x_lib in vantaux:
        sg = 1 if x_lib > x_ch else -1
        b = _battant(x_ch, x_lib, 0.008, z1, y0, y1, finition, poignee=poignee, vitrage=vitrage,
                     plaque=vitrage, quincaillerie=quincaillerie)
        p.ajouter(b, rot_z(sg * ouverture, (x_ch, y_ax, 0)))
        _paumelles(p, x_ch, y_ax, (0.25, (z1 + 0.25) / 2 + 0.1, z1 - 0.25), quincaillerie)
    return p


# ------------------------------------------------------------------ portes battantes
def creer_porte_simple(largeur=0.93, profondeur=0.27, hauteur=2.105, ouverture=0.0, finition="bois_moyen",
                       bati="peinture_blanche", quincaillerie="inox_brosse", vitrage=False):
    """Bloc-porte à un vantail (0,80 x 2,04 m pour largeur 0,93 et hauteur 2,105) : chambranles sur les deux faces,
    huisserie, arrêts, 3 paumelles à gauche (vu de -Y), béquilles inox sur rosaces. ouverture en degrés,
    vers +Y. profondeur = hors tout, béquilles comprises : le bâti fait profondeur - 0,15 m
    (0,27 → cloison de 96 mm + 2 chambranles de 12 mm)."""
    p = _porte_battante("Porte simple", largeur, profondeur, hauteur, ouverture, False, finition, bati,
                        quincaillerie, "bequille", vitrage)
    return p.objet(nom="Porte_simple")


def creer_porte_double(largeur=1.66, profondeur=0.29, hauteur=2.105, ouverture=0.0, finition="bois_moyen",
                       bati="peinture_blanche", quincaillerie="inox_brosse", vitrage=True):
    """Porte à deux vantaux égaux (salons, restaurants) : vantaux vitrés à parcloses, barres de tirage
    verticales inox, plaques de propreté ; ouverture en degrés (les deux vantaux, vers +Y).
    profondeur = hors tout, barres comprises : le bâti fait profondeur - 0,17 m (vitrage=False : - 0,15 m)."""
    p = _porte_battante("Porte double", largeur, profondeur, hauteur, ouverture, True, finition, bati,
                        quincaillerie, "barre" if vitrage else "bequille", vitrage)
    return p.objet(nom="Porte_double")


def creer_porte_coupe_feu(largeur=1.00, profondeur=0.22, hauteur=2.15, ouverture=0.0, battants=1,
                          couleur="metal_peint_gris", hublot="rond", quincaillerie="inox_brosse"):
    """Porte coupe-feu (classe A) en acier peint : huisserie acier pleine profondeur, vantail de 55 mm à hublot
    (rond Ø 300 ou rectangulaire), barre anti-panique côté poussée (-Y), béquille côté tirage, ferme-porte
    à glissière, plaques de propreté. battants = 1 ou 2 ; ouverture en degrés vers +Y."""
    L, P, Hh = largeur, profondeur, hauteur
    p = Piece("Porte coupe-feu", ANGLE_LISSE)
    f = 0.05
    xi, Hi = L / 2 - f, Hh - f
    for c in (-1, 1):  # huisserie acier à feuillure
        x0, x1 = sorted((c * xi, c * L / 2))
        p.boite(x0, -P / 2, 0.0, x1, P / 2, Hi, couleur, biseau=0.003, segments=1)
    p.boite(-L / 2, -P / 2, Hi, L / 2, P / 2, Hh, couleur, biseau=0.003, segments=1)
    y1 = P / 2 - 0.075
    y0 = y1 - 0.055
    y_ax = y1 + 0.012
    for c in (-1, 1):
        x0, x1 = sorted((c * (xi - 0.015), c * xi))
        p.boite(x0, y0 - 0.016, 0.0, x1, y0, Hi, couleur)
    p.boite(-xi, y0 - 0.016, Hi - 0.015, xi, y0, Hi, couleur)
    z1 = Hi - 0.004
    vantaux = [(-xi + 0.003, xi - 0.003)] if battants == 1 else [(-xi + 0.003, -0.002), (xi - 0.003, 0.002)]
    for x_ch, x_lib in vantaux:
        sg = 1 if x_lib > x_ch else -1
        b = _battant(x_ch, x_lib, 0.006, z1, y0, y1, couleur, poignee=None, hublot=hublot, plaque=True,
                     quincaillerie=quincaillerie)
        w = abs(x_lib - x_ch)
        # barre anti-panique côté poussée (-Y) : deux boîtiers et barre horizontale
        xa, xb = x_ch + sg * 0.07, x_lib - sg * 0.07
        for xx in (xa, xb):
            b.boite(xx - 0.04, y0 - 0.075, 0.955, xx + 0.04, y0, 1.045, "metal_noir", biseau=0.008, segments=2)
        b.cylindre_axe((xa, y0 - 0.06, 1.0), (xb, y0 - 0.06, 1.0), 0.018, quincaillerie, n=12)
        # béquille côté tirage (+Y)
        _bequille(b, x_lib - sg * 0.065, y1, 1, 1.05, sg, quincaillerie)
        # ferme-porte côté tirage, en haut près des paumelles
        xc0, xc1 = sorted((x_ch + sg * 0.06, x_ch + sg * min(0.33, w * 0.45)))
        b.boite(xc0, y1, z1 - 0.11, xc1, y1 + 0.05, z1 - 0.04, "metal_peint_gris" if couleur != "metal_peint_gris" else "aluminium",
                biseau=0.008, segments=2)
        T = rot_z(sg * ouverture, (x_ch, y_ax, 0))
        p.ajouter(b, T)
        _paumelles(p, x_ch, y_ax, (0.25, (z1 + 0.25) / 2 + 0.1, z1 - 0.25), quincaillerie)
        # glissière sous la traverse et bras du ferme-porte
        xr0, xr1 = sorted((x_ch + sg * 0.25, x_ch + sg * min(0.70, w - 0.05)))
        yr = y1 + 0.028
        p.boite(xr0, yr - 0.012, Hi - 0.028, xr1, yr + 0.012, Hi, "aluminium", biseau=0.003, segments=1)
        piv = T @ Vector((x_ch + sg * 0.30, y1 + 0.03, Hi - 0.035))
        Lb = 0.26
        dy = yr - piv.y
        dx = math.sqrt(max(0.0, Lb * Lb - dy * dy))
        sx = max(xr0 + 0.02, min(xr1 - 0.02, piv.x + sg * dx))
        p.cylindre_axe(piv, (sx, yr, Hi - 0.035), 0.007, quincaillerie, n=8)
    return p.objet(nom="Porte_coupe_feu" + ("_double" if battants == 2 else ""))


def creer_porte_vitree_auto(largeur=2.60, profondeur=0.22, hauteur=2.60, ouverture=0.0, cadre="aluminium"):
    """Porte automatique coulissante 4 vantaux (2 fixes en arrière, 2 mobiles en avant), passage 1,20 m
    pour 2,60 m de large, caisson moteur avec radar ; ouverture de 0 (fermée) à 1 (vantaux effacés)."""
    L, P, H = largeur, profondeur, hauteur
    p = Piece("Porte vitrée automatique", ANGLE_LISSE)
    hp = min(2.20, H - 0.30)
    po = 0.06
    Li = L - 2 * po
    ym, yfx = -P / 2 + 0.05, -P / 2 + 0.10      # axes des rails mobile et fixe
    # poteaux et caisson moteur
    for c in (-1, 1):
        x0, x1 = sorted((c * Li / 2, c * L / 2))
        p.boite(x0, -P / 2 + 0.02, 0.0, x1, -P / 2 + 0.14, hp, cadre, biseau=0.004, segments=1)
    p.boite(-L / 2, -P / 2 + 0.01, hp, L / 2, -P / 2 + 0.20, H, cadre, biseau=0.01, segments=2)
    p.boite(-L / 2 + 0.03, -P / 2 + 0.004, hp + 0.035, L / 2 - 0.03, -P / 2 + 0.011, H - 0.035, "metal_noir")
    p.boite(-0.09, -P / 2, hp + 0.05, 0.09, -P / 2 + 0.006, hp + 0.12, "plastique_noir", biseau=0.004, segments=1)
    p.cylindre_axe((0.12, -P / 2 + 0.004, hp + 0.085), (0.12, -P / 2, hp + 0.085), 0.008, "emissif_blanc", n=8)

    def vantail(x0, x1, yc):
        mo, tr, tb = 0.045, 0.06, 0.10
        e = 0.0175
        p.boite(x0, yc - e, 0.008, x0 + mo, yc + e, hp - 0.004, cadre, biseau=0.003, segments=1)
        p.boite(x1 - mo, yc - e, 0.008, x1, yc + e, hp - 0.004, cadre, biseau=0.003, segments=1)
        p.boite(x0 + mo, yc - e, 0.008, x1 - mo, yc + e, 0.008 + tb, cadre, biseau=0.003, segments=1)
        p.boite(x0 + mo, yc - e, hp - 0.004 - tr, x1 - mo, yc + e, hp - 0.004, cadre, biseau=0.003, segments=1)
        p.boite(x0 + mo, yc - 0.005, 0.008 + tb, x1 - mo, yc + 0.005, hp - 0.004 - tr, "verre")
        for z in (0.95, 1.50):  # bandes de repérage sur le verre (vitrophanie)
            p.boite(x0 + mo, yc - 0.0058, z, x1 - mo, yc + 0.0058, z + 0.05, "marquage_blanc")

    lw = Li / 4 + 0.02
    d = max(0.0, min(1.0, ouverture)) * (Li / 4 - 0.02)
    for c in (-1, 1):
        xa, xb = sorted((c * Li / 2, c * (Li / 2 - lw)))
        vantail(xa, xb, yfx)                                   # vantail fixe
        xa, xb = sorted((c * 0.002, c * lw))
        vantail(xa + c * d, xb + c * d, ym)                    # vantail mobile
    return p.objet(nom="Porte_vitree_auto")


def creer_porte_etanche(largeur=1.10, profondeur=0.36, hauteur=2.00, ouverture=0.0, seuil=0.30,
                        couleur="metal_peint_blanc", volant="peinture_rouge"):
    """Porte étanche à charnières de cloison de compartimentage : plaque de cadre (plan y = 0), hiloire
    de 140 mm, ouverture à coins arrondis (0,70 x 1,50 m) au-dessus d'un seuil de 0,30 m, vantail à joint
    caoutchouc, volant central commandant quatre tringles à taquets, deux charnières lourdes à gauche.
    ouverture en degrés, vers -Y (côté volant)."""
    L, P, H = largeur, profondeur, hauteur
    p = Piece("Porte étanche", ANGLE_LISSE)
    wo, ho = min(0.80, L - 0.40), min(1.60, H - seuil - 0.20)
    r = 0.16
    cz = seuil + ho / 2
    seg = 5
    # plaque de cadre (renfort de cloison) percée, hiloire autour de l'ouverture
    ext = _rect_arrondi(0.0, H / 2, L, H, 0.01, seg)
    trou = _rect_arrondi(0.0, cz, wo, ho, r, seg)
    _cadre_plan(p, ext, trou, -0.006, 0.006, couleur, lisse=False)
    _cadre_plan(p, _rect_arrondi(0.0, cz, wo + 0.024, ho + 0.024, r + 0.012, seg), trou, -0.07, 0.07, couleur)
    # vantail : plaque, joint, raidisseurs, volant, tringles et taquets
    b = Piece("vantail étanche")
    wl, hl = wo + 0.12, ho + 0.12
    yb, yv = -0.082, -0.094                      # face arrière (joint) et face avant du vantail
    _plaque_xz(b, _rect_arrondi(0.0, cz, wl, hl, r + 0.06, seg), yv, yb, couleur)
    _cadre_plan(b, _rect_arrondi(0.0, cz, wo + 0.08, ho + 0.08, r + 0.04, seg),
                _rect_arrondi(0.0, cz, wo + 0.0, ho + 0.0, r, seg), yb, yb + 0.012, "caoutchouc_noir")
    for x in (-wo / 4, wo / 4):                  # raidisseurs (plats) côté cloison, dans l'ouverture
        b.boite(x - 0.006, yb, cz - ho / 2 + 0.12, x + 0.006, yb + 0.06, cz + ho / 2 - 0.12, couleur)
    hub = (0.0, yv - 0.05, cz)
    b.cylindre_axe((0.0, yv, cz), (0.0, yv - 0.065, cz), 0.05, couleur, n=16)
    b.cylindre_axe((0.0, yv - 0.065, cz), (0.0, yv - 0.075, cz), 0.035, "metal_noir", n=16)
    yw = yv - 0.06
    cercle = [(0.17 * math.cos(2 * math.pi * k / 24), yw, cz + 0.17 * math.sin(2 * math.pi * k / 24)) for k in range(24)]
    b.tube(cercle, 0.013, volant, n=10, ferme=True)
    for k in range(4):
        a = math.pi / 4 + k * math.pi / 2
        b.cylindre_axe((0.045 * math.cos(a), yw, cz + 0.045 * math.sin(a)), (0.165 * math.cos(a), yw, cz + 0.165 * math.sin(a)),
                       0.01, volant, n=8)
    taquets = [(0.0, cz + hl / 2 - 0.035), (0.0, cz - hl / 2 + 0.035), (wl / 2 - 0.035, cz), (-wl / 2 + 0.035, cz)]
    for xt, zt in taquets:
        b.cylindre_axe((0.0, yv - 0.022, cz), (xt, yv - 0.022, zt), 0.011, "acier_galva", n=8)
        b.boite(xt - 0.03, yv - 0.04, zt - 0.03, xt + 0.03, yv, zt + 0.03, "acier_galva", biseau=0.006, segments=1)
        # guide de tringle à mi-course
        xm, zm = xt * 0.6, cz + (zt - cz) * 0.6
        b.boite(xm - 0.025, yv - 0.035, zm - 0.025, xm + 0.025, yv, zm + 0.025, couleur, biseau=0.004, segments=1)
    # coins de serrage soudés sur la plaque de cadre, en face des taquets
    for xt, zt in taquets:
        dx, dz = (xt, 0.0) if abs(xt) > 1e-6 else (0.0, zt - cz)
        n = math.hypot(dx, dz)
        xo, zo = xt + 0.07 * dx / n, zt + 0.07 * dz / n
        p.boite(xo - 0.035, -0.05, zo - 0.035, xo + 0.035, -0.006, zo + 0.035, couleur, biseau=0.006, segments=1)
    # charnières lourdes (côté gauche) : nœud fixe, bras de vantail, chape sur la plaque
    x_ax, y_ax = -wl / 2 - 0.05, -0.115
    for zc in (cz - ho / 2 + 0.20, cz + ho / 2 - 0.20):
        p.cylindre(x_ax, y_ax, zc - 0.07, zc + 0.07, 0.024, couleur, n=16, biseau=0.004, segments=1)
        p.boite(x_ax - 0.03, y_ax, zc - 0.10, x_ax + 0.03, -0.006, zc - 0.07, couleur, biseau=0.004, segments=1)
        p.boite(x_ax - 0.03, y_ax, zc + 0.07, x_ax + 0.03, -0.006, zc + 0.10, couleur, biseau=0.004, segments=1)
        b.boite(x_ax, y_ax - 0.015, zc - 0.035, -wl / 2 + 0.10, yv, zc + 0.035, couleur, biseau=0.005, segments=1)
    p.ajouter(b, rot_z(-ouverture, (x_ax, y_ax, 0)))
    return p.objet(nom="Porte_etanche")


# ------------------------------------------------------------------ garde-corps et mains courantes
def _travees(L, pas_max, marge):
    """Abscisses des poteaux : travées égales ≤ pas_max, poteaux d'extrémité à marge du bout."""
    n = max(1, math.ceil((L - 2 * marge) / pas_max))
    return [-L / 2 + marge + (L - 2 * marge) * k / n for k in range(n + 1)]


def creer_rambarde(largeur=3.0, profondeur=0.10, hauteur=1.05, remplissage="verre", main_courante="bois_teck",
                   poteaux="inox_brosse"):
    """Garde-corps intérieur (mezzanines, trémies d'escalier, balcons d'atrium) de longueur largeur (0,6 à 12 m) :
    poteaux inox Ø 42 sur platines tous les 1,2 m au plus, remplissage en verre feuilleté tenu par pinces
    ou en barreaux Ø 16 (vide ≤ 0,11 m) entre lisses, main courante en teck (70 x 45) sur sous-lisse inox."""
    L, P, H = largeur, profondeur, hauteur
    p = Piece("Rambarde", ANGLE_LISSE)
    xs = _travees(L, 1.2, 0.05)
    z_sl = H - 0.045                               # dessous de la main courante
    # main courante en teck, profil arrondi, bouts arrondis
    prof = _rect_arrondi(0.0, H - 0.0225, min(0.07, P - 0.004), 0.045, 0.016, seg=3)
    p.extrusion_profil(prof, -L / 2, L / 2, main_courante, biseau=0.008, segments=2)
    p.boite(-L / 2 + 0.02, -0.0125, z_sl - 0.010, L / 2 - 0.02, 0.0125, z_sl, poteaux)
    dp = min(0.10, P - 0.004)
    for x in xs:
        p.cylindre(x, 0.0, 0.008, z_sl - 0.01, 0.021, poteaux, n=12)
        p.boite(x - 0.05, -dp / 2, 0.0, x + 0.05, dp / 2, 0.008, poteaux, biseau=0.002, segments=1)
        p.cylindre(x, 0.0, 0.008, 0.035, 0.03, poteaux, n=12)          # cache-platine
    for xa, xb in zip(xs, xs[1:]):
        if remplissage == "verre":
            g0, g1 = xa + 0.045, xb - 0.045
            p.boite(g0, -0.0088, 0.06, g1, 0.0088, z_sl - 0.06, "verre")
            for xp, sens in ((xa, 1), (xb, -1)):
                for z in (0.22, z_sl - 0.22):   # pinces à verre
                    x0, x1 = sorted((xp + sens * 0.018, xp + sens * 0.065))
                    p.boite(x0, -0.016, z - 0.025, x1, 0.016, z + 0.025, poteaux, biseau=0.004, segments=1)
        else:
            p.boite(xa, -0.0125, 0.09, xb, 0.0125, 0.10, poteaux)          # lisse basse
            k = max(1, math.ceil((xb - xa - 0.042) / 0.11))
            for j in range(1, k):
                x = xa + (xb - xa) * j / k
                p.cylindre(x, 0.0, 0.10, z_sl - 0.01, 0.008, poteaux, n=8, capuchons=False)
    return p.objet(nom=f"Rambarde_{L:.2f}m")


def creer_garde_corps_exterieur(largeur=3.0, profondeur=0.15, hauteur=1.10, filieres="tubes", nb_filieres=3,
                                main_courante="tube", materiau="metal_peint_blanc"):
    """Garde-corps de pont extérieur (règles SOLAS / ILLC) : chandeliers tubulaires Ø 48 sur goussets soudés
    tous les 1,5 m au plus, lisse haute tube Ø 48 (ou teck : main_courante="teck"), filières tubes Ø 27 ou
    câbles inox (filieres="cables" avec ridoirs), la plus basse à 0,23 m du pont et ≤ 0,38 m d'écart."""
    L, P, H = largeur, profondeur, hauteur
    p = Piece("Garde-corps extérieur", ANGLE_LISSE)
    dp = min(0.12, P - 0.004)
    xs = _travees(L, 1.5, max(0.03, dp / 2 + 0.003))
    teck = main_courante == "teck"
    z_haut = H - (0.025 if teck else 0.0242)
    z_chand = H - 0.05 if teck else z_haut
    nb = max(nb_filieres, math.ceil((z_haut - 0.23) / 0.38))
    zf = [0.23 + j * (z_haut - 0.23) / nb for j in range(nb)]
    for x in xs:
        p.cylindre(x, 0.0, 0.0, z_chand, 0.0242, materiau, n=12)
        p.boite(x - dp / 2, -dp / 2, 0.0, x + dp / 2, dp / 2, 0.010, materiau, biseau=0.003, segments=1)
        # goussets soudés de part et d'autre du chandelier
        p.prisme([(x - 0.004, -dp / 2 + 0.01), (x + 0.004, -dp / 2 + 0.01), (x + 0.004, -0.024), (x - 0.004, -0.024)],
                 0.010, 0.012, materiau)
        for sens in (-1, 1):
            y0, y1 = sorted((sens * 0.022, sens * (dp / 2 - 0.01)))
            p.extrusion_profil([(y0, 0.010), (y1, 0.010), (y1, 0.02), (y0, 0.16)] if sens > 0 else
                               [(y0, 0.010), (y1, 0.010), (y1, 0.16), (y0, 0.02)], x - 0.004, x + 0.004, materiau)
    if teck:
        prof = _rect_arrondi(0.0, H - 0.025, min(0.08, P - 0.004), 0.05, 0.018, seg=3)
        p.extrusion_profil(prof, -L / 2, L / 2, "bois_teck", biseau=0.008, segments=2)
        p.boite(-L / 2 + 0.02, -0.02, H - 0.058, L / 2 - 0.02, 0.02, H - 0.05, materiau)
    else:
        p.cylindre_axe((-L / 2, 0.0, z_haut), (L / 2, 0.0, z_haut), 0.0242, materiau, n=12)
    for z in zf:
        if filieres == "cables":
            p.cylindre_axe((xs[0], 0.0, z), (xs[-1], 0.0, z), 0.005, "inox_brosse", n=6)
            for xp, sens in ((xs[0], 1), (xs[-1], -1)):  # ridoirs aux extrémités
                xa = xp + sens * 0.06
                p.cylindre_axe((xa, 0.0, z), (xa + sens * 0.11, 0.0, z), 0.009, "inox_brosse", n=8)
        else:
            p.cylindre_axe((xs[0], 0.0, z), (xs[-1], 0.0, z), 0.0135, materiau, n=10)
    return p.objet(nom=f"Garde_corps_exterieur_{L:.2f}m")


def creer_main_courante_murale(largeur=2.0, profondeur=0.09, hauteur=0.90, materiau="inox_brosse", retours=True):
    """Main courante Ø 42 fixée au mur (le mur est en y = +profondeur/2) sur consoles coudées tous les 1,0 m
    au plus, axe à hauteur du sol (0,90 m), 40 mm de vide entre tube et mur, retours au mur aux extrémités."""
    L, P, H = largeur, profondeur, hauteur
    p = Piece("Main courante murale", ANGLE_LISSE)
    ym = P / 2
    yr = ym - 0.04 - 0.006 - R_MC                  # axe du tube
    xs = _travees(L, 1.0, 0.18)
    zc = H - 0.075
    for x in xs:
        p.cylindre_axe((x, ym, zc), (x, ym - 0.008, zc), 0.032, materiau, n=16)
        p.tube(_coudes([(x, ym - 0.008, zc), (x, yr, zc), (x, yr, H - R_MC + 0.004)], 0.03, 4), 0.0075, materiau, n=8)
    if retours:
        x0, x1 = -L / 2 + 0.035, L / 2 - 0.035
        pts = [(x0, ym - 0.008, H), (x0, yr, H), (x1, yr, H), (x1, ym - 0.008, H)]
        p.tube(_coudes(pts, 0.05, 6), R_MC, materiau, n=12)
        for x in (x0, x1):
            p.cylindre_axe((x, ym, H), (x, ym - 0.008, H), 0.034, materiau, n=16)
    else:
        p.cylindre_axe((-L / 2, yr, H), (L / 2, yr, H), R_MC, materiau, n=12)
    return p.objet(nom=f"Main_courante_murale_{L:.2f}m")

CATALOGUE = {
    "escalier_droit": creer_escalier_droit,
    "escalier_deux_volees": creer_escalier_deux_volees,
    "escalier_exterieur": creer_escalier_exterieur,
    "ascenseur": creer_ascenseur,
    "porte_simple": creer_porte_simple,
    "porte_double": creer_porte_double,
    "porte_vitree_auto": creer_porte_vitree_auto,
    "porte_coupe_feu": creer_porte_coupe_feu,
    "porte_etanche": creer_porte_etanche,
    "rambarde": creer_rambarde,
    "garde_corps_exterieur": creer_garde_corps_exterieur,
    "main_courante_murale": creer_main_courante_murale,
}

VARIANTES = [
    ("escalier_droit", {}),
    ("escalier_droit", {"hauteur": 2.2, "profondeur": 3.2, "garde_corps": "barreaux", "revetement": "lino_gris",
                        "structure": "inox_brosse"}),
    ("escalier_deux_volees", {}),
    ("escalier_exterieur", {}),
    ("ascenseur", {}),
    ("ascenseur", {"gaine": "vitree", "ouverture": 1.0}),
    ("porte_simple", {}),
    ("porte_simple", {"ouverture": 60.0, "finition": "stratifie_blanc", "bati": "inox_brosse"}),
    ("porte_double", {"ouverture": 35.0}),
    ("porte_vitree_auto", {}),
    ("porte_vitree_auto", {"ouverture": 1.0}),
    ("porte_coupe_feu", {}),
    ("porte_coupe_feu", {"battants": 2, "largeur": 1.60, "ouverture": 30.0, "couleur": "peinture_rouge", "hublot": "rect"}),
    ("porte_etanche", {}),
    ("porte_etanche", {"ouverture": 75.0}),
    ("rambarde", {}),
    ("rambarde", {"largeur": 0.6}),
    ("rambarde", {"largeur": 2.4, "remplissage": "barreaux"}),
    ("garde_corps_exterieur", {}),
    ("garde_corps_exterieur", {"largeur": 2.0, "filieres": "cables", "main_courante": "teck"}),
    ("main_courante_murale", {}),
    ("main_courante_murale", {"largeur": 1.2, "materiau": "bois_teck", "retours": False}),
]
